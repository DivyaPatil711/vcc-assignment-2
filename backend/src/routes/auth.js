const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const prisma = require('../database/prisma');
const { authenticate } = require('../middleware/authenticate');
const {
  generateAccessToken,
  generateRefreshToken,
  getRefreshTokenExpiry,
  verifyAccessToken,
} = require('../utils/jwt');
const logger = require('../utils/logger');

const router = express.Router();

// ── Validation rules ───────────────────────────────────────
const registerRules = [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('displayName').trim().isLength({ min: 2, max: 60 }).withMessage('Name must be 2-60 characters'),
];

const loginRules = [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
];

function validationErrors(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: 'Validation failed', details: errors.array() });
  }
  return null;
}

// ── POST /api/auth/register ────────────────────────────────
router.post('/register', registerRules, async (req, res) => {
  const err = validationErrors(req, res);
  if (err) return;

  try {
    const { email, password, displayName } = req.body;

    // Check if email already taken
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);

    // Create user
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName: displayName.trim(),
      },
      select: { id: true, email: true, displayName: true, createdAt: true },
    });

    // Generate tokens
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken();
    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: getRefreshTokenExpiry(),
      },
    });

    logger.info(`New user registered: ${user.email}`);

    res.status(201).json({
      message: 'Account created',
      accessToken,
      refreshToken,
      user: { id: user.id, email: user.email, displayName: user.displayName },
    });
  } catch (error) {
    logger.error('POST /auth/register error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// ── POST /api/auth/login ───────────────────────────────────
router.post('/login', loginRules, async (req, res) => {
  const err = validationErrors(req, res);
  if (err) return;

  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Generate tokens
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken();
    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: getRefreshTokenExpiry(),
      },
    });

    // Clean up old refresh tokens for this user (keep last 5)
    const oldTokens = await prisma.refreshToken.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      skip: 5,
      select: { id: true },
    });
    if (oldTokens.length) {
      await prisma.refreshToken.deleteMany({
        where: { id: { in: oldTokens.map(t => t.id) } },
      });
    }

    logger.info(`User logged in: ${user.email}`);

    res.json({
      message: 'Login successful',
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        photoUrl: user.photoUrl,
      },
    });
  } catch (error) {
    logger.error('POST /auth/login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// ── POST /api/auth/refresh ─────────────────────────────────
// Exchange refresh token for a new access token
router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    return res.status(400).json({ error: 'Refresh token required' });
  }

  try {
    const stored = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });

    if (!stored) {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }

    if (stored.expiresAt < new Date()) {
      await prisma.refreshToken.delete({ where: { id: stored.id } });
      return res.status(401).json({ error: 'Refresh token expired. Please log in again.' });
    }

    // Rotate the refresh token (old one deleted, new one issued)
    const newRefreshToken = generateRefreshToken();
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { token: newRefreshToken, expiresAt: getRefreshTokenExpiry() },
    });

    const accessToken = generateAccessToken(stored.user);

    res.json({ accessToken, refreshToken: newRefreshToken });
  } catch (error) {
    logger.error('POST /auth/refresh error:', error);
    res.status(500).json({ error: 'Token refresh failed' });
  }
});

// ── POST /api/auth/logout ──────────────────────────────────
router.post('/logout', async (req, res) => {
  const { refreshToken } = req.body;
  if (refreshToken) {
    await prisma.refreshToken.deleteMany({ where: { token: refreshToken } }).catch(() => {});
  }
  res.json({ message: 'Logged out' });
});

// ── POST /api/auth/logout-all ──────────────────────────────
// Invalidate all sessions for this user
router.post('/logout-all', authenticate, async (req, res) => {
  try {
    await prisma.refreshToken.deleteMany({ where: { userId: req.user.id } });
    res.json({ message: 'All sessions logged out' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to logout all sessions' });
  }
});

// ── GET /api/auth/profile ──────────────────────────────────
router.get('/profile', authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        displayName: true,
        photoUrl: true,
        ollamaUrl: true,
        ollamaModel: true,
        tasteProfile: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (error) {
    logger.error('GET /auth/profile error:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// ── PUT /api/auth/profile ──────────────────────────────────
router.put('/profile', authenticate, async (req, res) => {
  try {
    const { displayName, ollamaUrl, ollamaModel } = req.body;

    const data = { updatedAt: new Date() };
    if (displayName) data.displayName = displayName.trim().slice(0, 60);
    if (ollamaUrl) data.ollamaUrl = ollamaUrl.trim();
    if (ollamaModel) data.ollamaModel = ollamaModel.trim();

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data,
      select: { id: true, email: true, displayName: true, ollamaUrl: true, ollamaModel: true },
    });

    res.json({ message: 'Profile updated', user: updated });
  } catch (error) {
    logger.error('PUT /auth/profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// ── PUT /api/auth/change-password ─────────────────────────
router.put('/change-password', authenticate, [
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 8 }),
], async (req, res) => {
  const err = validationErrors(req, res);
  if (err) return;

  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user?.passwordHash) return res.status(400).json({ error: 'No password set' });

    const valid = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });

    const newHash = await bcrypt.hash(req.body.newPassword, 12);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: newHash } });

    // Invalidate all refresh tokens (force re-login everywhere)
    await prisma.refreshToken.deleteMany({ where: { userId: user.id } });

    res.json({ message: 'Password changed. Please log in again.' });
  } catch (error) {
    logger.error('PUT /auth/change-password error:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// ── DELETE /api/auth/account ───────────────────────────────
router.delete('/account', authenticate, async (req, res) => {
  try {
    // Cascading deletes handle watchlist, watched, refresh_tokens
    await prisma.user.delete({ where: { id: req.user.id } });
    res.json({ message: 'Account and all data permanently deleted' });
  } catch (error) {
    logger.error('DELETE /auth/account error:', error);
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

module.exports = router;
