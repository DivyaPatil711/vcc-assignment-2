const express = require('express');
const router = express.Router();
const axios = require('axios');
const rateLimit = require('express-rate-limit');
const { authenticate } = require('../middleware/authenticate');
const logger = require('../utils/logger');

const OMDB_BASE = 'https://www.omdbapi.com';
const OMDB_KEY = process.env.OMDB_API_KEY;

// Rate limit OMDB proxy calls
const omdbLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 min
  max: 60,
  message: { error: 'Too many movie requests, slow down.' },
});

function omdbError(res, msg) {
  return res.status(502).json({ error: 'OMDB error', message: msg });
}

// ── GET /api/movies/search?q=&type=&page= ─────────────
router.get('/search', authenticate, omdbLimiter, async (req, res) => {
  const { q, type = '', page = 1 } = req.query;
  if (!q || q.trim().length < 1) {
    return res.status(400).json({ error: 'Query parameter q is required' });
  }
  if (!OMDB_KEY) {
    return res.status(503).json({ error: 'OMDB API key not configured on server' });
  }

  try {
    const params = {
      apikey: OMDB_KEY,
      s: q.trim(),
      page: Math.min(Math.max(parseInt(page) || 1, 1), 100),
      ...(type && { type }),
    };

    const { data } = await axios.get(OMDB_BASE, { params, timeout: 8000 });

    if (data.Response === 'False') {
      return res.json({ results: [], total: 0, page: parseInt(page), message: data.Error });
    }

    res.json({
      results: data.Search || [],
      total: parseInt(data.totalResults) || 0,
      page: parseInt(page),
      totalPages: Math.ceil((parseInt(data.totalResults) || 0) / 10),
    });
  } catch (error) {
    logger.error('OMDB search error:', error.message);
    omdbError(res, error.message);
  }
});

// ── GET /api/movies/:imdbId ───────────────────────────
router.get('/:imdbId', authenticate, omdbLimiter, async (req, res) => {
  const { imdbId } = req.params;
  if (!OMDB_KEY) {
    return res.status(503).json({ error: 'OMDB API key not configured on server' });
  }
  if (!/^tt\d{7,8}$/.test(imdbId)) {
    return res.status(400).json({ error: 'Invalid IMDB ID format' });
  }

  try {
    const { data } = await axios.get(OMDB_BASE, {
      params: { apikey: OMDB_KEY, i: imdbId, plot: 'full' },
      timeout: 8000,
    });

    if (data.Response === 'False') {
      return res.status(404).json({ error: data.Error || 'Movie not found' });
    }

    // Normalize and clean up the response
    res.json({
      imdbID: data.imdbID,
      Title: data.Title,
      Year: data.Year,
      Released: data.Released,
      Runtime: data.Runtime,
      Genre: data.Genre,
      Director: data.Director,
      Writer: data.Writer,
      Actors: data.Actors,
      Plot: data.Plot,
      Language: data.Language,
      Country: data.Country,
      Awards: data.Awards,
      Poster: data.Poster !== 'N/A' ? data.Poster : null,
      Ratings: data.Ratings || [],
      imdbRating: data.imdbRating !== 'N/A' ? data.imdbRating : null,
      imdbVotes: data.imdbVotes !== 'N/A' ? data.imdbVotes : null,
      Type: data.Type,
      totalSeasons: data.totalSeasons,
      Rated: data.Rated !== 'N/A' ? data.Rated : null,
    });
  } catch (error) {
    logger.error(`OMDB detail error (${imdbId}):`, error.message);
    omdbError(res, error.message);
  }
});

// ── GET /api/movies/title/:title ──────────────────────
// Search by exact title (used by AI recommendations)
router.get('/title/:title', authenticate, omdbLimiter, async (req, res) => {
  const { title } = req.params;
  const { year } = req.query;
  if (!OMDB_KEY) {
    return res.status(503).json({ error: 'OMDB API key not configured on server' });
  }

  try {
    const params = {
      apikey: OMDB_KEY,
      t: decodeURIComponent(title),
      plot: 'short',
      ...(year && { y: year }),
    };

    const { data } = await axios.get(OMDB_BASE, { params, timeout: 8000 });

    if (data.Response === 'False') {
      return res.status(404).json({ error: data.Error });
    }

    res.json({
      imdbID: data.imdbID,
      Title: data.Title,
      Year: data.Year,
      Runtime: data.Runtime,
      Genre: data.Genre,
      Poster: data.Poster !== 'N/A' ? data.Poster : null,
      imdbRating: data.imdbRating !== 'N/A' ? data.imdbRating : null,
      Plot: data.Plot,
      Type: data.Type,
    });
  } catch (error) {
    logger.error('OMDB title search error:', error.message);
    omdbError(res, error.message);
  }
});

module.exports = router;
