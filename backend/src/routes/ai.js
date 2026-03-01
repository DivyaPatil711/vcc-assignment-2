const express    = require('express');
const router     = express.Router();
const rateLimit  = require('express-rate-limit');
const { Ollama } = require('ollama');
const prisma     = require('../database/prisma');
const { authenticate } = require('../middleware/authenticate');
const logger     = require('../utils/logger');

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: parseInt(process.env.AI_RATE_LIMIT_MAX) || 20,
  message: { error: 'Too many AI requests. Please wait a moment.' },
});

// ── Build Ollama client ────────────────────────────────────
// Uses OLLAMA_API_KEY env var, with per-user overrides for model only.
// Host always points to Ollama Cloud.
function getOllamaClient() {
  return new Ollama({
    host: process.env.OLLAMA_HOST || 'https://ollama.com',
    headers: {
      Authorization: `Bearer ${process.env.OLLAMA_API_KEY}`,
    },
  });
}

async function getUserModel(userId) {
  const user = await prisma.user.findUnique({
    where:  { id: userId },
    select: { ollamaModel: true },
  });
  return process.env.OLLAMA_DEFAULT_MODEL || 'gpt-oss:120b-cloud';
}

// ── Shared chat helper (non-streaming, returns full text) ──
async function chat(model, systemPrompt, userPrompt) {
  const ollama = getOllamaClient();
  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  messages.push({ role: 'user', content: userPrompt });

  const response = await ollama.chat({
    model,
    messages,
    stream: false,
    options: { temperature: 0.8, num_predict: 2048 },
  });
  return response.message?.content || '';
}

// ── POST /api/ai/analyze-taste ─────────────────────────────
router.post('/analyze-taste', authenticate, aiLimiter, async (req, res) => {
  try {
    const model = await getUserModel(req.user.id);

    const watched = await prisma.watchedItem.findMany({
      where:   { userId: req.user.id },
      orderBy: { watchedAt: 'desc' },
      take:    50,
    });

    if (watched.length < 2)
      return res.status(400).json({ error: 'Watch at least 2 titles to generate a taste profile.' });

    const summary = watched.map(m =>
      `• "${m.title}" (${m.year || '?'}) | Genre: ${m.genre || 'Unknown'} | IMDB: ${m.imdbRating || 'N/A'} | My Rating: ${m.rating || 'N/A'}/5 | Review: "${m.review || 'No review'}"`
    ).join('\n');

    const text = await chat(
      model,
      'You are a world-class cinema taste analyst. Be specific, insightful, and reference the actual watch history.',
      `Based on this person's watched movies/series with their personal ratings and reviews, build a deep taste profile.

WATCHED LIST:
${summary}

Respond with:
1. Three paragraphs describing their cinematic taste (preferred genres, narrative styles, emotional themes, directors/actors they'd enjoy)
2. On a new line: "TAGS:" followed by 10-15 comma-separated taste tags`
    );

    const parts      = text.split(/TAGS:/i);
    const profileText = parts[0].trim();
    const tags        = parts[1]
      ? parts[1].trim().split(',').map(t => t.trim()).filter(Boolean).slice(0, 15)
      : [];

    const tasteProfile = {
      text:          profileText,
      tags,
      generatedAt:   new Date().toISOString(),
      basedOnCount:  watched.length,
      model,
    };

    await prisma.user.update({
      where: { id: req.user.id },
      data:  { tasteProfile },
    });

    logger.info(`Taste profile generated for user ${req.user.id} (${model})`);
    res.json({ tasteProfile });

  } catch (e) {
    logger.error('POST /ai/analyze-taste:', e.message);
    if (e.status === 401)
      return res.status(401).json({ error: 'Invalid Ollama API key', message: 'Check OLLAMA_API_KEY in .env' });
    res.status(500).json({ error: 'AI analysis failed', message: e.message });
  }
});

// ── POST /api/ai/recommendations ──────────────────────────
router.post('/recommendations', authenticate, aiLimiter, async (req, res) => {
  try {
    const model = await getUserModel(req.user.id);

    const [user, watched, watchlist] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.user.id }, select: { tasteProfile: true } }),
      prisma.watchedItem.findMany({ where: { userId: req.user.id }, select: { title: true, genre: true, rating: true } }),
      prisma.watchlistItem.findMany({ where: { userId: req.user.id }, select: { title: true } }),
    ]);

    const taste       = user?.tasteProfile;
    const tasteText   = taste?.text || 'Varied taste — infer from genre data.';
    const tasteTags   = taste?.tags?.join(', ') || 'varied tastes';

    const genreCount  = {};
    watched.forEach(m => { if (m.genre) m.genre.split(', ').forEach(g => { genreCount[g] = (genreCount[g] || 0) + 1; }); });
    const topGenres    = Object.entries(genreCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([g]) => g).join(', ');
    const watchedList  = watched.map(m => m.title).join(', ') || 'None';
    const watchlistList= watchlist.map(m => m.title).join(', ') || 'None';

    const raw = await chat(
      model,
      'You are an elite film curator. Follow the output format exactly.',
      `Generate EXACTLY 10 personalized movie/series recommendations.

VIEWER PROFILE: ${tasteText}
Taste Tags: ${tasteTags}
Top Genres: ${topGenres || 'Various'}
DO NOT recommend (already watched): ${watchedList}
AVOID if possible (already queued): ${watchlistList}

Rules:
- Include at least 3 international/foreign language films
- Mix movies and series
- Output ONLY the 10 lines, nothing else

Format each line EXACTLY as:
TITLE | YEAR | TYPE | REASON

(TYPE is "movie" or "series")`
    );

    const recs = raw
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.includes('|') && l.split('|').length >= 3)
      .slice(0, 10)
      .map(line => {
        const [title, year, type, reason] = line.split('|').map(p => p.trim());
        return { title, year, type: (type || 'movie').toLowerCase(), reason };
      })
      .filter(r => r.title);

    res.json({ recommendations: recs, count: recs.length });

  } catch (e) {
    logger.error('POST /ai/recommendations:', e.message);
    if (e.status === 401)
      return res.status(401).json({ error: 'Invalid Ollama API key' });
    res.status(500).json({ error: 'Recommendations failed', message: e.message });
  }
});

// ── POST /api/ai/random-pick ───────────────────────────────
router.post('/random-pick', authenticate, aiLimiter, async (req, res) => {
  try {
    const { filters = {} } = req.body;
    const { type, genre, minYear, maxYear, mood } = filters;
    const model = await getUserModel(req.user.id);

    const [user, watched] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.user.id }, select: { tasteProfile: true } }),
      prisma.watchedItem.findMany({ where: { userId: req.user.id }, select: { title: true } }),
    ]);

    const tasteText     = user?.tasteProfile?.text?.substring(0, 400) || 'varied taste';
    const watchedTitles = watched.map(m => m.title).join(', ') || 'None';
    const filterStr     = [
      type    && `Type: ${type}`,
      genre   && `Genre: ${genre}`,
      minYear && `Year from: ${minYear}`,
      maxYear && `Year until: ${maxYear}`,
      mood    && `Mood: ${mood}`,
    ].filter(Boolean).join(', ');

    const raw = await chat(
      model,
      'You are a personal movie concierge. Follow the output format exactly, nothing else.',
      `Suggest ONE specific movie or TV series for tonight.

Viewer taste: ${tasteText}
${filterStr ? `Filters: ${filterStr}` : 'No specific filters'}
Already watched (do not suggest): ${watchedTitles}

Respond in EXACTLY this format:
TITLE: [exact title]
YEAR: [year]
TYPE: [movie or series]
GENRE: [primary genres]
REASON: [one sentence why to watch this tonight]`
    );

    const extract = key => {
      const m = raw.match(new RegExp(`${key}:\\s*(.+)`, 'i'));
      return m ? m[1].trim() : '';
    };

    res.json({
      suggestion: {
        title:  extract('TITLE'),
        year:   extract('YEAR'),
        type:   extract('TYPE').toLowerCase() || 'movie',
        genre:  extract('GENRE'),
        reason: extract('REASON'),
      },
    });

  } catch (e) {
    logger.error('POST /ai/random-pick:', e.message);
    if (e.status === 401)
      return res.status(401).json({ error: 'Invalid Ollama API key' });
    res.status(500).json({ error: 'AI random pick failed', message: e.message });
  }
});

// ── GET /api/ai/status ─────────────────────────────────────
router.get('/status', authenticate, async (req, res) => {
  try {
    const ollama = getOllamaClient();
    const model  = await getUserModel(req.user.id);
    const list   = await ollama.list();                    // GET /api/tags equivalent

    res.json({
      connected:       true,
      host:            process.env.OLLAMA_HOST || 'https://ollama.com',
      currentModel:    model,
      availableModels: (list.models || []).map(m => m.name),
    });
  } catch (e) {
    const isAuthErr = e.status === 401 || e.message?.includes('401');
    res.json({
      connected: false,
      error:     isAuthErr ? 'Invalid Ollama API key' : 'Cannot connect to Ollama Cloud',
      message:   isAuthErr
        ? 'Check OLLAMA_API_KEY in your .env file'
        : e.message,
    });
  }
});

module.exports = router;
