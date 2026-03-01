require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const logger = require('./utils/logger');

const authRoutes      = require('./routes/auth');
const moviesRoutes    = require('./routes/movies');
const watchlistRoutes = require('./routes/watchlist');
const watchedRoutes   = require('./routes/watched');
const reviewRoutes    = require('./routes/reviews');
const aiRoutes        = require('./routes/ai');

const app  = express();
const PORT = process.env.PORT || 5000;

app.use(helmet({ crossOriginEmbedderPolicy: false, contentSecurityPolicy: false }));

const allowedOrigins = ['http://localhost:5173','http://localhost:3000','http://localhost:4173'];
if (process.env.FRONTEND_URL) allowedOrigins.push(process.env.FRONTEND_URL);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    if (origin.endsWith('.run.app')) return cb(null, true);
    if (allowedOrigins.includes(origin)) return cb(null, true);
    return cb(new Error(`CORS blocked: ${origin}`));
  },
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(process.env.NODE_ENV === 'development'
  ? morgan('dev')
  : morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } })
);
app.use('/api/', rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX) || 200,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many requests.' },
}));

app.get('/health', (req, res) => res.status(200).json({
  status: 'ok', timestamp: new Date().toISOString(),
  database: 'PostgreSQL (Prisma)', auth: 'JWT', env: process.env.NODE_ENV,
}));

app.use('/api/auth',      authRoutes);
app.use('/api/movies',    moviesRoutes);
app.use('/api/watchlist', watchlistRoutes);
app.use('/api/watched',   watchedRoutes);
app.use('/api/reviews',   reviewRoutes);
app.use('/api/ai',        aiRoutes);

app.use((req, res) => res.status(404).json({ error: 'Route not found', path: req.path }));
app.use((err, req, res, next) => {
  logger.error(`${err.status || 500} — ${err.message}`);
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  logger.info(`🎬 CineVault API  →  http://0.0.0.0:${PORT}`);
  logger.info(`🗄️  Database       →  PostgreSQL (Prisma)`);
  logger.info(`🔐 Auth           →  JWT`);
  logger.info(`📦 Environment    →  ${process.env.NODE_ENV}`);
});

module.exports = app;
