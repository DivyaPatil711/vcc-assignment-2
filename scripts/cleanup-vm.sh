#!/bin/bash
# ═══════════════════════════════════════════════════════════
# cleanup-vm.sh — Tear down all CineVault VM infrastructure
# Deletes everything created by master-deploy-vm.sh
# ⚠️  IRREVERSIBLE — all data will be lost
# ═══════════════════════════════════════════════════════════

PROJECT_ID="vm-autoscale-security"
REGION="asia-south1"
ZONE="${REGION}-a"

ppppp

del() {
  # Usage: del "description" "check-cmd" "delete-cmd"
  local DESC=$1 CHECK=$2 DELETE=$3
  if eval "$CHECK" --quiet 2>/dev/null; then
    eval "$DELETE" --quiet 2>/dev/null && log "Deleted: $DESC" || echo "  ⚠️  Failed to delete: $DESC"
  else
    warn "$DESC"
  fi
}

echo ""
echo -e "${RED}╔══════════════════════════════════════════════╗${NC}"
echo -e "${RED}║   CineVault VM Infrastructure — CLEANUP      ║${NC}"
echo -e "${RED}║   Project: vm-autoscale-security             ║${NC}"
echo -e "${RED}╚══════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${YELLOW}  ⚠️  This will delete ALL CineVault infrastructure.${NC}"
echo -e "${YELLOW}  ⚠️  The Cloud SQL database and all its data will be lost.${NC}"
echo ""
read -p "  Type 'DELETE' to confirm: " CONFIRM
[ "$CONFIRM" != "DELETE" ] && echo "Aborted." && exit 0
echo ""

gcloud config set project $PROJECT_ID --quiet

# ══════════════════════════════════════════════════════════
step "1/10 — Load Balancer (Forwarding Rule → Proxy → URL Map)"
# ══════════════════════════════════════════════════════════
del "Forwarding rule: cinevault-lb" \
  "gcloud compute forwarding-rules describe cinevault-lb --global" \
  "gcloud compute forwarding-rules delete cinevault-lb --global"

del "HTTP Proxy: cinevault-http-proxy" \
  "gcloud compute target-http-proxies describe cinevault-http-proxy" \
  "gcloud compute target-http-proxies delete cinevault-http-proxy"

del "URL Map: cinevault-url-map" \
  "gcloud compute url-maps describe cinevault-url-map" \
  "gcloud compute url-maps delete cinevault-url-map"

# ══════════════════════════════════════════════════════════
step "2/10 — Backend Service + Health Check"
# ══════════════════════════════════════════════════════════
del "Backend service: cinevault-backend-svc" \
  "gcloud compute backend-services describe cinevault-backend-svc --global" \
  "gcloud compute backend-services delete cinevault-backend-svc --global"

del "Health check: cinevault-health-check" \
  "gcloud compute health-checks describe cinevault-health-check" \
  "gcloud compute health-checks delete cinevault-health-check"

# ══════════════════════════════════════════════════════════
step "3/10 — Managed Instance Group + Autoscaler"
# ══════════════════════════════════════════════════════════
# Autoscaler is deleted automatically with the MIG
del "MIG: cinevault-mig" \
  "gcloud compute instance-groups managed describe cinevault-mig --zone=$ZONE" \
  "gcloud compute instance-groups managed delete cinevault-mig --zone=$ZONE"

# ══════════════════════════════════════════════════════════
step "4/10 — Instance Template"
# ══════════════════════════════════════════════════════════
del "Instance template: cinevault-template" \
  "gcloud compute instance-templates describe cinevault-template" \
  "gcloud compute instance-templates delete cinevault-template"

# ══════════════════════════════════════════════════════════
step "5/10 — Cloud Armor WAF"
# ══════════════════════════════════════════════════════════
del "Cloud Armor: cinevault-waf" \
  "gcloud compute security-policies describe cinevault-waf" \
  "gcloud compute security-policies delete cinevault-waf"

# ══════════════════════════════════════════════════════════
step "6/10 — Firewall Rules (7 rules)"
# ══════════════════════════════════════════════════════════
for RULE in \
  fw-allow-https \
  fw-allow-http-redirect \
  fw-allow-ssh-admin-only \
  fw-allow-internal-vpc \
  fw-allow-health-checks \
  fw-deny-backend-direct \
  fw-deny-postgres-public; do
  del "Firewall: $RULE" \
    "gcloud compute firewall-rules describe $RULE" \
    "gcloud compute firewall-rules delete $RULE"
done

# ══════════════════════════════════════════════════════════
step "7/10 — Cloud Run Frontend"
# ══════════════════════════════════════════════════════════
del "Cloud Run: cinevault-frontend" \
  "gcloud run services describe cinevault-frontend --region=$REGION" \
  "gcloud run services delete cinevault-frontend --region=$REGION"

# Also delete the Cloud Run migration job if it exists
del "Cloud Run job: run-migrations" \
  "gcloud run jobs describe run-migrations --region=$REGION" \
  "gcloud run jobs delete run-migrations --region=$REGION"

# ══════════════════════════════════════════════════════════
step "8/10 — Artifact Registry Images + Repo"
# ══════════════════════════════════════════════════════════
echo "  Deleting Docker images..."
gcloud artifacts docker images delete \
  "${REGION}-docker.pkg.dev/${PROJECT_ID}/cinevault-repo/cinevault-api" \
  --delete-tags --quiet 2>/dev/null && log "Deleted: cinevault-api image" || warn "cinevault-api image"

gcloud artifacts docker images delete \
  "${REGION}-docker.pkg.dev/${PROJECT_ID}/cinevault-repo/cinevault-frontend" \
  --delete-tags --quiet 2>/dev/null && log "Deleted: cinevault-frontend image" || warn "cinevault-frontend image"

del "Artifact Registry repo: cinevault-repo" \
  "gcloud artifacts repositories describe cinevault-repo --location=$REGION" \
  "gcloud artifacts repositories delete cinevault-repo --location=$REGION"

# ══════════════════════════════════════════════════════════
step "9/10 — Secrets"
# ══════════════════════════════════════════════════════════
for SECRET in \
  cinevault-db-url \
  cinevault-jwt-secret \
  cinevault-omdb-key \
  cinevault-ollama-key; do
  del "Secret: $SECRET" \
    "gcloud secrets describe $SECRET" \
    "gcloud secrets delete $SECRET"
done

# ══════════════════════════════════════════════════════════
step "10/10 — Cloud SQL + IAM Service Accounts"
# ══════════════════════════════════════════════════════════
echo ""
echo -e "  ${YELLOW}⚠️  Deleting Cloud SQL instance (this takes ~2 min)...${NC}"
del "Cloud SQL: cinevault-db" \
  "gcloud sql instances describe cinevault-db" \
  "gcloud sql instances delete cinevault-db"

echo ""
echo "  Deleting IAM service accounts..."
for SA in \
  cinevault-backend-sa \
  cinevault-viewer-sa \
  cinevault-devops-sa \
  cinevault-db-admin-sa; do
  EMAIL="${SA}@${PROJECT_ID}.iam.gserviceaccount.com"
  if gcloud iam service-accounts describe $EMAIL --quiet 2>/dev/null; then
    gcloud iam service-accounts delete $EMAIL --quiet 2>/dev/null \
      && log "Deleted SA: $SA" \
      || echo "  ⚠️  Failed to delete SA: $SA"
  else
    warn "SA: $SA"
  fi
done

# ══════════════════════════════════════════════════════════
echo ""
echo -e "${GREEN}╔══════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║         Cleanup Complete ✓                   ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════╝${NC}"
echo ""
echo "  Verify nothing is left:"
echo "  VMs:      https://console.cloud.google.com/compute/instances?project=$PROJECT_ID"
echo "  LB:       https://console.cloud.google.com/net-services/loadbalancing/list/loadBalancers?project=$PROJECT_ID"
echo "  SQL:      https://console.cloud.google.com/sql/instances?project=$PROJECT_ID"
echo "  Registry: https://console.cloud.google.com/artifacts?project=$PROJECT_ID"
echo "  Secrets:  https://console.cloud.google.com/security/secret-manager?project=$PROJECT_ID"
echo "  IAM:      https://console.cloud.google.com/iam-admin/serviceaccounts?project=$PROJECT_ID"
echo ""
