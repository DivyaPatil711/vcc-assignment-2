const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '30d';

if (!JWT_SECRET) {
  console.error('❌ JWT_SECRET is not set in environment variables!');
  console.error('Generate one with: node -e "console.log(require(\'crypto\').randomBytes(64).toString(\'hex\'))"');
  process.exit(1);
}

/**
 * Generate an access token (short-lived, 7 days)
 */
function generateAccessToken(payload) {
  return jwt.sign(
    {
      sub: payload.id,
      email: payload.email,
      displayName: payload.displayName,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN, issuer: 'cinevault' }
  );
}

/**
 * Generate a refresh token (long-lived, opaque random string)
 */
function generateRefreshToken() {
  return crypto.randomBytes(64).toString('hex');
}

/**
 * Calculate refresh token expiry date
 */
function getRefreshTokenExpiry() {
  const days = parseInt(JWT_REFRESH_EXPIRES_IN) || 30;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

/**
 * Verify an access token — returns decoded payload or throws
 */
function verifyAccessToken(token) {
  return jwt.verify(token, JWT_SECRET, { issuer: 'cinevault' });
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  getRefreshTokenExpiry,
  verifyAccessToken,
};
