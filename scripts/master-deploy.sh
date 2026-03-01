#!/bin/bash
# ═══════════════════════════════════════════════════════════
# master-deploy.sh — CineVault Complete GCP Deployment
# All fixes included:
#   ✓ Patches logger.js (stdout only, no file writes in prod)
#   ✓ Patches index.js (0.0.0.0 binding + CORS for *.run.app)
#   ✓ Patches Dockerfile (openssl for Prisma on Alpine)
#   ✓ PORT not set in env vars (reserved by Cloud Run)
#   ✓ --cpu-boost flag (correct name)
# Project: vm-autoscale-security | Region: asia-south1
# ═══════════════════════════════════════════════════════════

PROJECT_ID="vm-autoscale-security"
REGION="asia-south1"
DB_INSTANCE_NAME="cinevault-db"
DB_NAME="cinevault"
DB_USER="cinevault_user"
DB_PASSWORD=""
BACKEND_SERVICE="cinevault-api"
FRONTEND_SERVICE="cinevault-frontend"
BACKEND_SA="cinevault-backend-sa"
SA_EMAIL="${BACKEND_SA}@${PROJECT_ID}.iam.gserviceaccount.com"
USER_EMAIL="dkp7112000@gmail.com"
OMDB_KEY=""
OLLAMA_KEY=""
AR_REPO="cinevault-repo"
AR_HOST="${REGION}-docker.pkg.dev"
BACKEND_IMAGE="${AR_HOST}/${PROJECT_ID}/${AR_REPO}/${BACKEND_SERVICE}:latest"
FRONTEND_IMAGE="${AR_HOST}/${PROJECT_ID}/${AR_REPO}/${FRONTEND_SERVICE}:latest"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; BLUE='\033[0;34m'; NC='\033[0m'
log()  { echo -e "\n${GREEN}  [✓]${NC} $1"; }
warn() { echo -e "${YELLOW}  [~]${NC} $1 (already exists — skipped)"; }
err()  { echo -e "\n${RED}  [✗] ERROR: $1${NC}"; exit 1; }
step() { echo -e "\n${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
         echo -e "${BLUE}  $1${NC}"
         echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"; }

sa_create() {
  local NAME=$1 DISPLAY=$2 DESC=$3
  local EMAIL="${NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
  if gcloud iam service-accounts describe $EMAIL --quiet 2>/dev/null; then
    warn "Service account: $NAME"
  else
    gcloud iam service-accounts create $NAME \
      --display-name="$DISPLAY" --description="$DESC" --quiet
    log "Service account created: $NAME"
  fi
}API

grant_role() {
  gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="$1" --role="$2" --quiet 2>/dev/null
}

secret_upsert() {
  local NAME=$1 VALUE=$2
  if gcloud secrets describe $NAME --quiet 2>/dev/null; then
    echo -n "$VALUE" | gcloud secrets versions add $NAME --data-file=- --quiet
    warn "Secret: $NAME (version updated)"
  else
    echo -n "$VALUE" | gcloud secrets create $NAME --data-file=- --quiet
    log "Secret created: $NAME"
  fi
}

fw_create() {
  local NAME=$1; shift
  if gcloud compute firewall-rules describe "$NAME" --quiet 2>/dev/null; then
    warn "Firewall: $NAME"
  else
    gcloud compute firewall-rules create "$NAME" "$@" --quiet
    log "Firewall created: $NAME"
  fi
}

echo ""
echo -e "${GREEN}╔══════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║   CineVault — Complete GCP Deployment    ║${NC}"
echo -e "${GREEN}║   Project: vm-autoscale-security         ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════╝${NC}"
echo ""

# ══════════════════════════════════════════════════════════
step "STEP 1/11 — Project & APIs"
# ══════════════════════════════════════════════════════════
gcloud config set project $PROJECT_ID --quiet
gcloud auth application-default set-quota-project $PROJECT_ID --quiet 2>/dev/null || true

gcloud services enable \
  run.googleapis.com \
  sqladmin.googleapis.com \
  secretmanager.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com \
  iam.googleapis.com \
  compute.googleapis.com \
  cloudresourcemanager.googleapis.com --quiet
log "APIs enabled"

# ══════════════════════════════════════════════════════════
step "STEP 2/11 — IAM Service Accounts (4 accounts)"
# ══════════════════════════════════════════════════════════
sa_create "cinevault-backend-sa" "CineVault Backend Runtime" "Runs the API on Cloud Run"
for ROLE in roles/cloudsql.client roles/secretmanager.secretAccessor \
            roles/logging.logWriter roles/monitoring.metricWriter; do
  grant_role "serviceAccount:${SA_EMAIL}" "$ROLE"
done
log "Backend SA roles assigned"

sa_create "cinevault-viewer-sa" "CineVault Read-Only Viewer" "Read-only access"
VIEWER_SA="cinevault-viewer-sa@${PROJECT_ID}.iam.gserviceaccount.com"
grant_role "serviceAccount:${VIEWER_SA}" "roles/viewer"
grant_role "serviceAccount:${VIEWER_SA}" "roles/logging.viewer"
log "Viewer SA roles assigned"

sa_create "cinevault-devops-sa" "CineVault DevOps CI/CD" "CI/CD pipeline"
DEVOPS_SA="cinevault-devops-sa@${PROJECT_ID}.iam.gserviceaccount.com"
for ROLE in roles/run.admin roles/storage.admin roles/iam.serviceAccountUser; do
  grant_role "serviceAccount:${DEVOPS_SA}" "$ROLE"
done
log "DevOps SA roles assigned"

sa_create "cinevault-db-admin-sa" "CineVault DB Admin" "Database migrations"
DBA_SA="cinevault-db-admin-sa@${PROJECT_ID}.iam.gserviceaccount.com"
grant_role "serviceAccount:${DBA_SA}" "roles/cloudsql.admin"
log "DB Admin SA roles assigned"

gcloud iam service-accounts add-iam-policy-binding $SA_EMAIL \
  --member="user:${USER_EMAIL}" \
  --role="roles/iam.serviceAccountUser" --quiet
log "actAs permission granted to $USER_EMAIL"

# ══════════════════════════════════════════════════════════
step "STEP 3/11 — Firewall Rules (6 rules)"
# ══════════════════════════════════════════════════════════
ADMIN_IP="$(curl -s --max-time 5 ifconfig.me)/32"
echo "  Admin IP: $ADMIN_IP"

fw_create fw-allow-https \
  --network=default --direction=INGRESS --priority=1000 \
  --action=ALLOW --rules=tcp:443 --source-ranges=0.0.0.0/0 \
  --target-tags=cinevault-app --description="Allow HTTPS"

fw_create fw-allow-http-redirect \
  --network=default --direction=INGRESS --priority=1000 \
  --action=ALLOW --rules=tcp:80 --source-ranges=0.0.0.0/0 \
  --target-tags=cinevault-app --description="Allow HTTP redirects"

fw_create fw-allow-ssh-admin-only \
  --network=default --direction=INGRESS --priority=900 \
  --action=ALLOW --rules=tcp:22 --source-ranges=$ADMIN_IP \
  --description="SSH admin only"

fw_create fw-allow-internal-vpc \
  --network=default --direction=INGRESS --priority=800 \
  --action=ALLOW --rules=tcp:5432,tcp:5000 --source-ranges=10.0.0.0/8 \
  --description="Internal VPC"

fw_create fw-deny-backend-direct \
  --network=default --direction=INGRESS --priority=700 \
  --action=DENY --rules=tcp:5000 --source-ranges=0.0.0.0/0 \
  --description="Block direct backend access"

fw_create fw-deny-postgres-public \
  --network=default --direction=INGRESS --priority=700 \
  --action=DENY --rules=tcp:5432 --source-ranges=0.0.0.0/0 \
  --description="Block public Postgres"

# ══════════════════════════════════════════════════════════
step "STEP 4/11 — Cloud Armor WAF"
# ══════════════════════════════════════════════════════════
if gcloud compute security-policies describe cinevault-waf --quiet 2>/dev/null; then
  warn "Cloud Armor: cinevault-waf"
else
  gcloud compute security-policies create cinevault-waf \
    --description="CineVault WAF — rate limiting" --quiet
  gcloud compute security-policies rules create 2147483647 \
    --security-policy=cinevault-waf --action=allow \
    --expression="true" --description="Default allow" --quiet
  gcloud compute security-policies rules create 1000 \
    --security-policy=cinevault-waf --expression="true" \
    --action=rate-based-ban \
    --rate-limit-threshold-count=100 \
    --rate-limit-threshold-interval-sec=60 \
    --conform-action=allow \
    --exceed-action=deny-429 \
    --ban-duration-sec=300 \
    --description="Rate limit 100 req/min" --quiet
  log "Cloud Armor WAF created"
fi

# ══════════════════════════════════════════════════════════
step "STEP 5/11 — Artifact Registry"
# ══════════════════════════════════════════════════════════
if gcloud artifacts repositories describe $AR_REPO \
   --location=$REGION --quiet 2>/dev/null; then
  warn "Artifact Registry: $AR_REPO"
else
  gcloud artifacts repositories create $AR_REPO \
    --repository-format=docker \
    --location=$REGION \
    --description="CineVault Docker images" --quiet
  log "Artifact Registry repo created"
fi

# ══════════════════════════════════════════════════════════
step "STEP 6/11 — Cloud SQL PostgreSQL"
# ══════════════════════════════════════════════════════════
if gcloud sql instances describe $DB_INSTANCE_NAME --quiet 2>/dev/null; then
  DB_IP=$(gcloud sql instances describe $DB_INSTANCE_NAME \
    --format='value(ipAddresses[0].ipAddress)')
  warn "Cloud SQL: $DB_INSTANCE_NAME ($DB_IP)"
else
  log "Creating Cloud SQL PostgreSQL 15 (5-10 min)..."
  gcloud sql instances create $DB_INSTANCE_NAME \
    --database-version=POSTGRES_15 \
    --cpu=2 --memory=4GB \
    --region=$REGION \
    --storage-type=SSD --storage-size=20GB \
    --storage-auto-increase \
    --authorized-networks=0.0.0.0/0 --quiet
  gcloud sql databases create $DB_NAME \
    --instance=$DB_INSTANCE_NAME --quiet
  gcloud sql users create $DB_USER \
    --instance=$DB_INSTANCE_NAME \
    --password="$DB_PASSWORD" --quiet
  DB_IP=$(gcloud sql instances describe $DB_INSTANCE_NAME \
    --format='value(ipAddresses[0].ipAddress)')
  log "Cloud SQL ready: $DB_IP"
fi

DB_URL="postgresql://${DB_USER}:${DB_PASSWORD}@${DB_IP}:5432/${DB_NAME}?sslmode=require"

# ══════════════════════════════════════════════════════════
step "STEP 7/11 — Secrets"
# ══════════════════════════════════════════════════════════
JWT_SECRET=$(openssl rand -hex 64)
secret_upsert "cinevault-db-url"     "$DB_URL"
secret_upsert "cinevault-jwt-secret" "$JWT_SECRET"
secret_upsert "cinevault-omdb-key"   "$OMDB_KEY"
secret_upsert "cinevault-ollama-key" "$OLLAMA_KEY"
log "All 4 secrets stored"

# ══════════════════════════════════════════════════════════
step "STEP 8/11 — Patch Source Files & Build Backend"
# ══════════════════════════════════════════════════════════
[ ! -f "../backend/Dockerfile" ] && \
  err "../backend/Dockerfile not found! Run this script from the scripts/ folder."

# ── Patch 1: Dockerfile — openssl for Prisma on Alpine ───
cat > ../backend/Dockerfile << 'DOCKERFILE'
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
DOCKERFILE
log "Dockerfile patched (OpenSSL added for Prisma)"

# ── Patch 2: logger.js — no file writes in production ────
cat > ../backend/src/utils/logger.js << 'LOGGER'
const { createLogger, format, transports } = require('winston');
const { combine, timestamp, colorize, printf, errors } = format;

const isProd = process.env.NODE_ENV === 'production';

const logFormat = printf(({ level, message, timestamp, stack }) => {
  return `${timestamp} [${level}]: ${stack || message}`;
});

const logger = createLogger({
  level: isProd ? 'info' : 'debug',
  format: combine(
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    errors({ stack: true }),
    logFormat
  ),
  transports: isProd
    // Production: stdout only — Cloud Run captures this automatically.
    // NEVER write to files; container user has no filesystem write access.
    ? [
        new transports.Console({
          format: combine(
            timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
            errors({ stack: true }),
            logFormat
          ),
        }),
      ]
    // Development: console + local log files
    : [
        new transports.Console({
          format: combine(colorize(), timestamp({ format: 'HH:mm:ss' }), logFormat),
        }),
        new transports.File({ filename: 'logs/error.log', level: 'error' }),
        new transports.File({ filename: 'logs/combined.log' }),
      ],
});

module.exports = logger;
LOGGER
log "logger.js patched (stdout only in production — no file writes)"

# ── Patch 3: index.js — 0.0.0.0 + CORS for *.run.app ────
cat > ../backend/src/index.js << 'INDEXJS'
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

// ── Security ──────────────────────────────────────────────
app.use(helmet({ crossOriginEmbedderPolicy: false, contentSecurityPolicy: false }));

// ── CORS ──────────────────────────────────────────────────
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:4173',
];
if (process.env.FRONTEND_URL) allowedOrigins.push(process.env.FRONTEND_URL);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    if (origin.endsWith('.run.app')) return cb(null, true);
    if (allowedOrigins.includes(origin)) return cb(null, true);
    return cb(new Error(`CORS blocked: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ── Body parsing ──────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Logging ───────────────────────────────────────────────
app.use(
  process.env.NODE_ENV === 'development'
    ? morgan('dev')
    : morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } })
);

// ── Rate limiting ─────────────────────────────────────────
app.use('/api/', rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max:      parseInt(process.env.RATE_LIMIT_MAX)        || 200,
  standardHeaders: true,
  legacyHeaders:   false,
  message: { error: 'Too many requests, please try again later.' },
}));

// ── Health check ──────────────────────────────────────────
app.get('/health', (req, res) => {
  res.status(200).json({
    status:    'ok',
    timestamp: new Date().toISOString(),
    database:  'PostgreSQL (Prisma)',
    auth:      'JWT',
    env:       process.env.NODE_ENV,
  });
});

// ── Routes ────────────────────────────────────────────────
app.use('/api/auth',      authRoutes);
app.use('/api/movies',    moviesRoutes);
app.use('/api/watchlist', watchlistRoutes);
app.use('/api/watched',   watchedRoutes);
app.use('/api/reviews',   reviewRoutes);
app.use('/api/ai',        aiRoutes);

// ── 404 ───────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found', path: req.path });
});

// ── Global error handler ──────────────────────────────────
app.use((err, req, res, next) => {
  logger.error(`${err.status || 500} — ${err.message}`);
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
  });
});

// ── Start server ──────────────────────────────────────────
// Bind to 0.0.0.0 — required for Cloud Run to route traffic in
app.listen(PORT, '0.0.0.0', () => {
  logger.info(`🎬 CineVault API  →  http://0.0.0.0:${PORT}`);
  logger.info(`🗄️  Database       →  PostgreSQL (Prisma)`);
  logger.info(`🔐 Auth           →  JWT`);
  logger.info(`📦 Environment    →  ${process.env.NODE_ENV}`);
});

module.exports = app;
INDEXJS
log "index.js patched (0.0.0.0 binding + CORS for *.run.app)"

# ── Build ─────────────────────────────────────────────────
log "Submitting backend to Cloud Build..."
gcloud builds submit ../backend \
  --tag=$BACKEND_IMAGE \
  --project=$PROJECT_ID \
  --quiet
log "Backend image built and pushed"

# ══════════════════════════════════════════════════════════
step "STEP 9/11 — Deploy Backend to Cloud Run"
# ══════════════════════════════════════════════════════════
log "Deploying backend (auto-scaling: min=1, max=10)..."

gcloud run deploy $BACKEND_SERVICE \
  --image=$BACKEND_IMAGE \
  --region=$REGION \
  --platform=managed \
  --port=5000 \
  --min-instances=1 \
  --max-instances=10 \
  --cpu=1 \
  --memory=512Mi \
  --concurrency=100 \
  --timeout=300 \
  --cpu-boost \
  --service-account=$SA_EMAIL \
  --update-secrets=DATABASE_URL=cinevault-db-url:latest,JWT_SECRET=cinevault-jwt-secret:latest,OMDB_API_KEY=cinevault-omdb-key:latest,OLLAMA_API_KEY=cinevault-ollama-key:latest \
  --set-env-vars=NODE_ENV=production,OLLAMA_HOST=https://ollama.com,OLLAMA_DEFAULT_MODEL=llama3.2 \
  --allow-unauthenticated \
  --ingress=all \
  --quiet

BACKEND_URL=$(gcloud run services describe $BACKEND_SERVICE \
  --region=$REGION --format='value(status.url)')
[ -z "$BACKEND_URL" ] && err "Backend deploy failed. Check logs:
  https://console.cloud.google.com/run/detail/${REGION}/${BACKEND_SERVICE}/logs?project=${PROJECT_ID}"
log "Backend live: $BACKEND_URL"

# ── DB Migrations ─────────────────────────────────────────
log "Running database migrations..."
gcloud run jobs delete run-migrations --region=$REGION --quiet 2>/dev/null || true
gcloud run jobs create run-migrations \
  --image=$BACKEND_IMAGE \
  --region=$REGION \
  --service-account=$SA_EMAIL \
  --update-secrets=DATABASE_URL=cinevault-db-url:latest \
  --command="npx" \
  --args="prisma,migrate,deploy" \
  --max-retries=3 --quiet
gcloud run jobs execute run-migrations --region=$REGION --wait --quiet
log "Database migrations complete"

# ══════════════════════════════════════════════════════════
step "STEP 10/11 — Build Frontend"
# ══════════════════════════════════════════════════════════
[ ! -f "../frontend/Dockerfile" ] && err "../frontend/Dockerfile not found!"
log "Building frontend with backend URL: $BACKEND_URL"

gcloud builds submit ../frontend \
  --config=- \
  --project=$PROJECT_ID \
  --quiet << CLOUDBUILD
steps:
- name: 'gcr.io/cloud-builders/docker'
  args: ['build', '--build-arg', 'VITE_API_URL=${BACKEND_URL}', '-t', '${FRONTEND_IMAGE}', '.']
images: ['${FRONTEND_IMAGE}']
CLOUDBUILD
log "Frontend image built and pushed"

# ══════════════════════════════════════════════════════════
step "STEP 11/11 — Deploy Frontend to Cloud Run"
# ══════════════════════════════════════════════════════════
log "Deploying frontend (auto-scaling: min=0, max=5)..."

gcloud run deploy $FRONTEND_SERVICE \
  --image=$FRONTEND_IMAGE \
  --region=$REGION \
  --platform=managed \
  --port=8080 \
  --min-instances=0 \
  --max-instances=5 \
  --cpu=1 \
  --memory=256Mi \
  --allow-unauthenticated \
  --ingress=all \
  --quiet

FRONTEND_URL=$(gcloud run services describe $FRONTEND_SERVICE \
  --region=$REGION --format='value(status.url)')
[ -z "$FRONTEND_URL" ] && err "Frontend deploy failed."
log "Frontend live: $FRONTEND_URL"

# ══════════════════════════════════════════════════════════
echo ""
echo -e "${GREEN}╔════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║       DEPLOYMENT COMPLETE! 🎉              ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════╝${NC}"
echo ""
echo -e "  🌐 Frontend:  ${GREEN}${FRONTEND_URL}${NC}"
echo -e "  🔧 Backend:   ${GREEN}${BACKEND_URL}${NC}"
echo -e "  🗄️  Database:  ${GREEN}Cloud SQL — ${DB_IP}${NC}"
echo ""
echo "  ─────────── Console Links ───────────"
echo "  Cloud Run:  https://console.cloud.google.com/run?project=$PROJECT_ID"
echo "  Logs:       https://console.cloud.google.com/run/detail/${REGION}/${BACKEND_SERVICE}/logs?project=${PROJECT_ID}"
echo "  SQL:        https://console.cloud.google.com/sql/instances?project=$PROJECT_ID"
echo "  Registry:   https://console.cloud.google.com/artifacts?project=$PROJECT_ID"
echo "  IAM:        https://console.cloud.google.com/iam-admin/iam?project=$PROJECT_ID"
echo "  Firewall:   https://console.cloud.google.com/networking/firewalls/list?project=$PROJECT_ID"
echo "  Secrets:    https://console.cloud.google.com/security/secret-manager?project=$PROJECT_ID"
echo ""
echo "  ─────────── What Was Deployed ───────────"
echo "  ✅ 4 Service Accounts + IAM roles"
echo "  ✅ 6 Firewall Rules"
echo "  ✅ Cloud Armor WAF (100 req/min)"
echo "  ✅ Artifact Registry repo"
echo "  ✅ Cloud SQL PostgreSQL 15"
echo "  ✅ 4 Secrets in Secret Manager"
echo "  ✅ Backend on Cloud Run (auto-scales 1→10)"
echo "  ✅ Frontend on Cloud Run (auto-scales 0→5)"
echo ""
