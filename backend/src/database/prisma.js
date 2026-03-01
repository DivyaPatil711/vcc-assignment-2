const { PrismaClient } = require('@prisma/client');
const logger = require('../utils/logger');

// Prevent multiple Prisma Client instances in development (hot reloading)
const globalForPrisma = global;

const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development'
      ? ['query', 'warn', 'error']
      : ['warn', 'error'],
    errorFormat: 'pretty',
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

// Graceful shutdown
process.on('beforeExit', async () => {
  await prisma.$disconnect();
  logger.info('Prisma disconnected on exit');
});

// Test connection on startup
prisma.$connect()
  .then(() => logger.info('✅ PostgreSQL connected via Prisma'))
  .catch((err) => {
    logger.error('❌ PostgreSQL connection failed:', err.message);
    logger.error('Check your DATABASE_URL in .env');
    process.exit(1);
  });

module.exports = prisma;
