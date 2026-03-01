FROM node:20-alpine AS builder
WORKDIR /app
RUN apk add --no-cache openssl
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci
RUN npx prisma generate
RUN npm prune --omit=dev

FROM node:20-alpine AS runner
WORKDIR /app
RUN apk add --no-cache openssl
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 cinevault
COPY --from=builder --chown=cinevault:nodejs /app/node_modules ./node_modules
COPY --chown=cinevault:nodejs . .
USER cinevault
ENV NODE_ENV=production
EXPOSE 5000
CMD ["node", "src/index.js"]
