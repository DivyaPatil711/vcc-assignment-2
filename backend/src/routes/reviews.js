const express   = require('express');
const router    = express.Router();
const prisma    = require('../database/prisma');
const { authenticate } = require('../middleware/authenticate');
const { normalizeWatchedItem } = require('../utils/normalize');
const logger    = require('../utils/logger');

// PUT /api/reviews/:imdbId
router.put('/:imdbId', authenticate, async (req, res) => {
  try {
    const { rating, review } = req.body;
    const { imdbId } = req.params;

    if (rating !== undefined && (rating < 0 || rating > 5))
      return res.status(400).json({ error: 'Rating must be 0–5' });

    const existing = await prisma.watchedItem.findUnique({
      where: { userId_imdbId: { userId: req.user.id, imdbId } },
    });
    if (!existing) return res.status(404).json({ error: 'Mark as watched first' });

    const data = { reviewUpdatedAt: new Date() };
    if (rating  !== undefined) data.rating = Math.min(Math.max(parseInt(rating) || 0, 0), 5);
    if (review  !== undefined) data.review = review.trim().slice(0, 2000);

    const updated = await prisma.watchedItem.update({
      where: { userId_imdbId: { userId: req.user.id, imdbId } },
      data,
    });

    res.json({ message: 'Review updated', item: normalizeWatchedItem(updated) });
  } catch (e) {
    logger.error('PUT /reviews:', e);
    res.status(500).json({ error: 'Failed to update review' });
  }
});

// GET /api/reviews/:imdbId
router.get('/:imdbId', authenticate, async (req, res) => {
  try {
    const item = await prisma.watchedItem.findUnique({
      where:  { userId_imdbId: { userId: req.user.id, imdbId: req.params.imdbId } },
      select: { imdbId: true, rating: true, review: true, reviewUpdatedAt: true },
    });
    if (!item) return res.status(404).json({ error: 'Not in watched list' });
    // Return imdbID (capital) for frontend consistency
    res.json({ imdbID: item.imdbId, rating: item.rating, review: item.review, reviewUpdatedAt: item.reviewUpdatedAt });
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch review' });
  }
});

// DELETE /api/reviews/:imdbId — clear rating + review, keep in watched
router.delete('/:imdbId', authenticate, async (req, res) => {
  try {
    await prisma.watchedItem.update({
      where: { userId_imdbId: { userId: req.user.id, imdbId: req.params.imdbId } },
      data:  { rating: 0, review: '', reviewUpdatedAt: new Date() },
    });
    res.json({ message: 'Review cleared' });
  } catch (e) {
    if (e.code === 'P2025') return res.status(404).json({ error: 'Not in watched list' });
    res.status(500).json({ error: 'Failed to clear review' });
  }
});

module.exports = router;
