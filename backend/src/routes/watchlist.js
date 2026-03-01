const express   = require('express');
const router    = express.Router();
const prisma    = require('../database/prisma');
const { authenticate } = require('../middleware/authenticate');
const { normalizeWatchlistItem } = require('../utils/normalize');
const logger    = require('../utils/logger');

// GET /api/watchlist
router.get('/', authenticate, async (req, res) => {
  try {
    const rows = await prisma.watchlistItem.findMany({
      where:   { userId: req.user.id },
      orderBy: { addedAt: 'desc' },
    });
    const items = rows.map(normalizeWatchlistItem);
    res.json({ items, count: items.length });
  } catch (e) {
    logger.error('GET /watchlist:', e);
    res.status(500).json({ error: 'Failed to fetch watchlist' });
  }
});

// POST /api/watchlist
// Accepts OMDB-style fields: imdbID, Title, Year, Type, Poster, Genre, imdbRating
router.post('/', authenticate, async (req, res) => {
  try {
    const { imdbID, Title, Year, Type, Poster, Genre, imdbRating } = req.body;
    if (!imdbID || !Title) {
      return res.status(400).json({ error: 'imdbID and Title are required' });
    }

    // Block if already in watched list
    const alreadyWatched = await prisma.watchedItem.findUnique({
      where: { userId_imdbId: { userId: req.user.id, imdbId: imdbID } },
    });
    if (alreadyWatched) {
      return res.status(409).json({ error: 'Already in watched list' });
    }

    const row = await prisma.watchlistItem.upsert({
      where:  { userId_imdbId: { userId: req.user.id, imdbId: imdbID } },
      update: {},
      create: {
        userId:     req.user.id,
        imdbId:     imdbID,
        title:      Title.trim(),
        year:       Year        || null,
        type:       (Type       || 'movie').toLowerCase(),
        poster:     Poster      || null,
        genre:      Genre       || null,
        imdbRating: imdbRating  || null,
      },
    });

    res.status(201).json({ message: 'Added to watchlist', item: normalizeWatchlistItem(row) });
  } catch (e) {
    if (e.code === 'P2002') return res.status(409).json({ error: 'Already in watchlist' });
    logger.error('POST /watchlist:', e);
    res.status(500).json({ error: 'Failed to add to watchlist' });
  }
});

// DELETE /api/watchlist/:imdbId
router.delete('/:imdbId', authenticate, async (req, res) => {
  try {
    await prisma.watchlistItem.delete({
      where: { userId_imdbId: { userId: req.user.id, imdbId: req.params.imdbId } },
    });
    res.json({ message: 'Removed from watchlist', imdbID: req.params.imdbId });
  } catch (e) {
    if (e.code === 'P2025') return res.status(404).json({ error: 'Item not in watchlist' });
    logger.error('DELETE /watchlist:', e);
    res.status(500).json({ error: 'Failed to remove' });
  }
});

// GET /api/watchlist/check/:imdbId
router.get('/check/:imdbId', authenticate, async (req, res) => {
  try {
    const item = await prisma.watchlistItem.findUnique({
      where: { userId_imdbId: { userId: req.user.id, imdbId: req.params.imdbId } },
    });
    res.json({ inWatchlist: !!item });
  } catch {
    res.status(500).json({ error: 'Failed to check' });
  }
});

module.exports = router;
