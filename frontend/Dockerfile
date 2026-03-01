# ── Stage 1: Build ──────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

# FIX: call node directly — avoids execute-permission issue
# npm run build / npx both call ./node_modules/.bin/vite (a symlink)
# Docker COPY strips execute bits from symlinks when built on a Windows host
# node node_modules/vite/bin/vite.js bypasses the symlink entirely
RUN node node_modules/vite/bin/vite.js build

# ── Stage 2: Serve with nginx ────────────────────────────
FROM nginx:alpine AS runner

COPY --from=builder /app/dist /usr/share/nginx/html

RUN printf 'server {\n\
    listen 8080;\n\
    root /usr/share/nginx/html;\n\
    index index.html;\n\
    location / {\n\
        try_files $uri $uri/ /index.html;\n\
    }\n\
}\n' > /etc/nginx/conf.d/default.conf

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
