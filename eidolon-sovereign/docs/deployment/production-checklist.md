# EIDOLON SOVEREIGN - Production Deployment Checklist

## Pre-Deployment Verification

### 1. Code Quality

- [ ] All tests passing (unit, integration, e2e)
- [ ] Code review approved by 2+ engineers
- [ ] No critical/high severity security issues
- [ ] Lint checks passing (ESLint, Ruff)
- [ ] Type checks passing (TypeScript, mypy)
- [ ] Test coverage ≥80%

### 2. Security Audit

- [ ] Dependency vulnerability scan (Snyk/Dependabot)
- [ ] SAST scan completed (CodeQL, Semgrep)
- [ ] DAST scan completed (OWASP ZAP)
- [ ] Secrets scan (truffleHog, git-secrets)
- [ ] Security headers verified
- [ ] CORS configuration reviewed
- [ ] JWT secret rotation scheduled

### 3. Performance Validation

- [ ] Load test completed (K6)
  - [ ] p95 latency ≤100ms
  - [ ] Error rate ≤0.1%
  - [ ] Throughput ≥1000 RPS
- [ ] Memory profiling completed
- [ ] Database query optimization verified
- [ ] CDN cache configuration tested

### 4. Infrastructure

- [ ] Terraform plan reviewed
- [ ] No resource drift detected
- [ ] Kubernetes manifests validated
- [ ] Container images scanned
- [ ] Resource limits configured
- [ ] HPA thresholds appropriate

---

## Deployment Steps

### Step 1: Pre-Deployment (T-30 min)

```bash
# 1.1 Verify current production health
./scripts/health-check.sh --environment production

# 1.2 Create database backup
./scripts/backup-database.sh --type full --verify

# 1.3 Tag the release
git tag -a v$(date +%Y.%m.%d.%H%M) -m "Production release"
git push origin --tags

# 1.4 Notify team
./scripts/notify.sh "Deployment starting in 30 minutes"
```

### Step 2: Build & Push (T-15 min)

```bash
# 2.1 Build containers
docker build -t eidolon/neural-processor:$VERSION \
  -f infrastructure/docker/neural-backend.Dockerfile .

docker build -t eidolon/frontend:$VERSION \
  -f infrastructure/docker/frontend.Dockerfile .

# 2.2 Push to registry
aws ecr get-login-password | docker login --username AWS --password-stdin $ECR_REGISTRY
docker push $ECR_REGISTRY/neural-processor:$VERSION
docker push $ECR_REGISTRY/frontend:$VERSION

# 2.3 Verify images
aws ecr describe-images --repository-name neural-processor --image-ids imageTag=$VERSION
```

### Step 3: Database Migrations (T-10 min)

```bash
# 3.1 Backup before migration (if not done)
pg_dump -h $DB_HOST -U eidolon eidolon > backup_pre_migration.sql

# 3.2 Run migrations
cd backend
alembic upgrade head

# 3.3 Verify migration
alembic current
psql -h $DB_HOST -U eidolon -c "SELECT version_num FROM alembic_version;"
```

### Step 4: Deploy Application (T-0)

```bash
# 4.1 Update Kubernetes deployments
kubectl set image deployment/neural-processor \
  neural-processor=$ECR_REGISTRY/neural-processor:$VERSION \
  -n eidolon-production

kubectl set image deployment/frontend \
  frontend=$ECR_REGISTRY/frontend:$VERSION \
  -n eidolon-production

# 4.2 Monitor rollout
kubectl rollout status deployment/neural-processor -n eidolon-production --timeout=300s
kubectl rollout status deployment/frontend -n eidolon-production --timeout=300s

# 4.3 Verify pods
kubectl get pods -n eidolon-production
```

### Step 5: Post-Deployment Verification (T+5 min)

```bash
# 5.1 Health checks
curl -s https://api.eidolon.io/health | jq .
curl -s https://eidolon.io/ | head -20

# 5.2 Smoke tests
./scripts/smoke-tests.sh --environment production

# 5.3 Monitor metrics
./scripts/check-metrics.sh --duration 5m

# 5.4 Check error rates
./scripts/check-error-rates.sh --threshold 0.1
```

---

## Rollback Procedure

### Immediate Rollback (within 15 min)

```bash
# Rollback to previous version
kubectl rollout undo deployment/neural-processor -n eidolon-production
kubectl rollout undo deployment/frontend -n eidolon-production

# Verify rollback
kubectl rollout status deployment/neural-processor -n eidolon-production
```

### Database Rollback

```bash
# Only if migration caused issues
alembic downgrade -1

# Or restore from backup
psql -h $DB_HOST -U eidolon eidolon < backup_pre_migration.sql
```

---

## Monitoring Checklist

### First Hour

- [ ] Error rate stable (<0.1%)
- [ ] Latency p95 normal (<100ms)
- [ ] CPU usage normal (<70%)
- [ ] Memory usage normal (<80%)
- [ ] No OOM kills
- [ ] No pod restarts
- [ ] WebSocket connections stable
- [ ] Database connections stable

### First 24 Hours

- [ ] Daily active users normal
- [ ] Conversion rates normal
- [ ] No user complaints
- [ ] No anomalies in logs
- [ ] Backup jobs successful
- [ ] Metrics within baseline

---

## Emergency Contacts

| Role | Contact |
|------|---------|
| On-call Engineer | PagerDuty |
| Platform Lead | [Phone] |
| VP Engineering | [Phone] |

---

## Sign-off

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Release Manager | | | |
| QA Lead | | | |
| Security Lead | | | |
| SRE Lead | | | |

---

*Deployment window: [TIME] - [TIME] UTC*
*Rollback deadline: [TIME] UTC*
