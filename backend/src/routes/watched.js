const express   = require('express');
const router    = express.Router();
const prisma    = require('../database/prisma');
const { authenticate } = require('../middleware/authenticate');
const { normalizeWatchedItem } = require('../utils/normalize');
const logger    = require('../utils/logger');

// GET /api/watched
router.get('/', authenticate, async (req, res) => {
  try {
    const { sortBy = 'watchedAt', order = 'desc', limit = '100' } = req.query;
    // Map OMDB-style sort keys → Prisma field names
    const sortMap  = { watchedAt: 'watchedAt', Title: 'title', rating: 'rating', imdbRating: 'imdbRating' };
    const orderField = sortMap[sortBy] || 'watchedAt';

    const rows = await prisma.watchedItem.findMany({
      where:   { userId: req.user.id },
      orderBy: { [orderField]: order === 'asc' ? 'asc' : 'desc' },
      take:    Math.min(parseInt(limit) || 100, 500),
    });

    const items = rows.map(normalizeWatchedItem);
    res.json({ items, count: items.length });
  } catch (e) {
    logger.error('GET /watched:', e);
    res.status(500).json({ error: 'Failed to fetch watched list' });
  }
});

// POST /api/watched — accepts OMDB-style fields
router.post('/', authenticate, async (req, res) => {
  try {
    const {
      imdbID, Title, Year, Type, Poster, Genre, imdbRating,
      Plot, Director, Actors,
      rating = 0, review = ''
    } = req.body;

    if (!imdbID || !Title) {
      return res.status(400).json({ error: 'imdbID and Title are required' });
    }

    const [watched] = await prisma.$transaction([
      prisma.watchedItem.upsert({
        where:  { userId_imdbId: { userId: req.user.id, imdbId: imdbID } },
        update: { watchedAt: new Date() },
        create: {
          userId:          req.user.id,
          imdbId:          imdbID,
          title:           Title.trim(),
          year:            Year        || null,
          type:            (Type       || 'movie').toLowerCase(),
          poster:          Poster      || null,
          genre:           Genre       || null,
          imdbRating:      imdbRating  || null,
          plot:            Plot        || null,
          director:        Director    || null,
          actors:          Actors      || null,
          rating:          Math.min(Math.max(parseInt(rating) || 0, 0), 5),
          review:          (review || '').trim().slice(0, 2000),
          reviewUpdatedAt: review ? new Date() : null,
        },
      }),
      // Remove from watchlist atomically
      prisma.watchlistItem.deleteMany({
        where: { userId: req.user.id, imdbId: imdbID },
      }),
    ]);

    res.status(201).json({ message: 'Added to watched list', item: normalizeWatchedItem(watched) });
  } catch (e) {
    logger.error('POST /watched:', e);
    res.status(500).json({ error: 'Failed to add to watched list' });
  }
});

// DELETE /api/watched/:imdbId
router.delete('/:imdbId', authenticate, async (req, res) => {
  try {
    await prisma.watchedItem.delete({
      where: { userId_imdbId: { userId: req.user.id, imdbId: req.params.imdbId } },
    });
    res.json({ message: 'Removed from watched list', imdbID: req.params.imdbId });
  } catch (e) {
    if (e.code === 'P2025') return res.status(404).json({ error: 'Not in watched list' });
    logger.error('DELETE /watched:', e);
    res.status(500).json({ error: 'Failed to remove' });
  }
});

// GET /api/watched/stats
router.get('/stats', authenticate, async (req, res) => {
  try {
    const [watched, watchlistCount] = await Promise.all([
      prisma.watchedItem.findMany({ where: { userId: req.user.id } }),
      prisma.watchlistItem.count({ where: { userId: req.user.id } }),
    ]);

    // Genre breakdown (using lowercase DB field)
    const genreCount = {};
    watched.forEach(m => {
      if (m.genre) m.genre.split(', ').forEach(g => { genreCount[g] = (genreCount[g] || 0) + 1; });
    });

    const topGenres = Object.entries(genreCount)
      .sort((a, b) => b[1] - a[1]).slice(0, 10)
      .map(([genre, count]) => ({ genre, count }));

    const withRatings = watched.filter(m => m.rating > 0);
    const avgRating   = withRatings.length
      ? (withRatings.reduce((s, m) => s + m.rating, 0) / withRatings.length).toFixed(1)
      : null;

    res.json({
      watchedCount:   watched.length,
      watchlistCount,
      moviesWatched:  watched.filter(m => m.type === 'movie').length,   // lowercase DB field
      seriesWatched:  watched.filter(m => m.type === 'series').length,
      reviewedCount:  watched.filter(m => m.review && m.review.length > 0).length,
      averageRating:  avgRating,
      topGenres,
    });
  } catch (e) {
    logger.error('GET /watched/stats:', e);
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

module.exports = router;
