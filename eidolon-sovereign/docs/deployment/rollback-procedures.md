# EIDOLON Sovereign - Rollback Procedures

## Overview

This document describes procedures for rolling back EIDOLON deployments when issues are detected.

---

## Rollback Decision Matrix

| Severity | Response Time | Action |
|----------|---------------|--------|
| Critical (P1) | < 5 min | Immediate rollback |
| High (P2) | < 15 min | Rollback if not fixable |
| Medium (P3) | < 1 hour | Investigate, then decide |
| Low (P4) | < 4 hours | Fix forward if possible |

### Rollback Triggers

- Error rate > 5% for 2+ minutes
- 95th percentile latency > 5s for 5+ minutes
- Database connection failures
- Authentication/authorization failures
- Data corruption detected
- Security vulnerability exploited

---

## Kubernetes Rollback

### Quick Rollback (Previous Version)

```bash
# Rollback backend to previous version
kubectl rollout undo deployment/eidolon-backend -n eidolon-prod

# Rollback frontend to previous version
kubectl rollout undo deployment/eidolon-frontend -n eidolon-prod

# Rollback all EIDOLON deployments
for deploy in $(kubectl get deployments -n eidolon-prod -o name); do
  kubectl rollout undo $deploy -n eidolon-prod
done
```

### Rollback to Specific Version

```bash
# View rollout history
kubectl rollout history deployment/eidolon-backend -n eidolon-prod

# Output:
# REVISION  CHANGE-CAUSE
# 1         Initial deployment
# 2         Update to v2.1.0
# 3         Hotfix v2.1.1
# 4         Feature release v2.2.0 (current)

# Rollback to specific revision
kubectl rollout undo deployment/eidolon-backend --to-revision=3 -n eidolon-prod

# Verify rollback
kubectl rollout status deployment/eidolon-backend -n eidolon-prod
```

### Rollback with Image Tag

```bash
# Set specific image version
kubectl set image deployment/eidolon-backend \
  backend=eidolon/backend:v2.1.0 \
  -n eidolon-prod

# Or patch the deployment
kubectl patch deployment eidolon-backend -n eidolon-prod \
  -p '{"spec":{"template":{"spec":{"containers":[{"name":"backend","image":"eidolon/backend:v2.1.0"}]}}}}'
```

### Rollback with Helm

```bash
# View release history
helm history eidolon -n eidolon-prod

# Output:
# REVISION  STATUS      CHART           DESCRIPTION
# 1         superseded  eidolon-1.0.0   Install complete
# 2         superseded  eidolon-1.1.0   Upgrade complete
# 3         deployed    eidolon-1.2.0   Upgrade complete

# Rollback to previous release
helm rollback eidolon -n eidolon-prod

# Rollback to specific revision
helm rollback eidolon 1 -n eidolon-prod

# Verify
helm status eidolon -n eidolon-prod
```

---

## Database Rollback

### Schema Rollback (Alembic)

```bash
# View migration history
kubectl exec -it deployment/eidolon-backend -n eidolon-prod -- \
  python -m alembic history

# Rollback one migration
kubectl exec -it deployment/eidolon-backend -n eidolon-prod -- \
  python -m alembic downgrade -1

# Rollback to specific revision
kubectl exec -it deployment/eidolon-backend -n eidolon-prod -- \
  python -m alembic downgrade abc123def456

# Rollback all migrations (DANGEROUS)
kubectl exec -it deployment/eidolon-backend -n eidolon-prod -- \
  python -m alembic downgrade base
```

### Data Rollback (Point-in-Time Recovery)

```bash
# RDS Point-in-Time Restore
aws rds restore-db-instance-to-point-in-time \
  --source-db-instance-identifier eidolon-prod \
  --target-db-instance-identifier eidolon-prod-recovery \
  --restore-time "2024-01-15T10:30:00Z" \
  --db-instance-class db.r6g.xlarge

# Wait for restore to complete
aws rds wait db-instance-available \
  --db-instance-identifier eidolon-prod-recovery

# Update connection string to use recovered database
kubectl set env deployment/eidolon-backend \
  POSTGRES_HOST=eidolon-prod-recovery.xxxxx.us-west-2.rds.amazonaws.com \
  -n eidolon-prod
```

### Data Rollback (From Backup)

```bash
# List available backups
aws s3 ls s3://eidolon-backups/postgres/ --recursive | tail -20

# Download specific backup
aws s3 cp s3://eidolon-backups/postgres/2024-01-15/eidolon_prod.sql.gz ./

# Decompress
gunzip eidolon_prod.sql.gz

# Connect to database and restore
kubectl exec -it statefulset/postgres -n eidolon-prod -- \
  psql -U postgres -d eidolon < eidolon_prod.sql
```

---

## Configuration Rollback

### ConfigMap Rollback

```bash
# Save current config
kubectl get configmap eidolon-config -n eidolon-prod -o yaml > configmap-backup.yaml

# Apply previous config
kubectl apply -f configmap-previous.yaml

# Restart deployments to pick up changes
kubectl rollout restart deployment/eidolon-backend -n eidolon-prod
```

### Secrets Rollback

```bash
# Restore from AWS Secrets Manager version
aws secretsmanager get-secret-value \
  --secret-id eidolon/prod/app-secrets \
  --version-id "previous-version-id" \
  --query SecretString --output text > secrets.json

# Update Kubernetes secret
kubectl delete secret eidolon-secrets -n eidolon-prod
kubectl create secret generic eidolon-secrets \
  --from-file=secrets.json \
  -n eidolon-prod

# Restart deployments
kubectl rollout restart deployment/eidolon-backend -n eidolon-prod
```

---

## Infrastructure Rollback

### Terraform Rollback

```bash
cd eidolon-sovereign/infrastructure/terraform/prod

# View state history (if using S3 backend with versioning)
aws s3api list-object-versions \
  --bucket eidolon-terraform-state \
  --prefix prod/terraform.tfstate

# Download previous state
aws s3api get-object \
  --bucket eidolon-terraform-state \
  --key prod/terraform.tfstate \
  --version-id "previous-version-id" \
  terraform.tfstate.backup

# Apply previous state
terraform state push terraform.tfstate.backup

# Plan and apply
terraform plan
terraform apply
```

### DNS Rollback

```bash
# If using Route 53
aws route53 change-resource-record-sets \
  --hosted-zone-id Z1234567890 \
  --change-batch '{
    "Changes": [{
      "Action": "UPSERT",
      "ResourceRecordSet": {
        "Name": "api.eidolon.dev",
        "Type": "A",
        "AliasTarget": {
          "HostedZoneId": "Z0987654321",
          "DNSName": "previous-alb.us-west-2.elb.amazonaws.com",
          "EvaluateTargetHealth": true
        }
      }
    }]
  }'
```

---

## Docker Compose Rollback

```bash
cd eidolon-sovereign/infrastructure/docker

# Stop current deployment
docker compose down

# Checkout previous version
git checkout v2.1.0

# Rebuild and restart
docker compose build
docker compose up -d

# Verify
docker compose ps
docker compose logs -f
```

---

## Automated Rollback

### ArgoCD Rollback

```bash
# List application history
argocd app history eidolon-prod

# Rollback to previous version
argocd app rollback eidolon-prod

# Rollback to specific revision
argocd app rollback eidolon-prod 5
```

### Flux Rollback

```yaml
# Revert to previous Git commit
git revert HEAD
git push origin main

# Flux will automatically sync the rollback
flux reconcile kustomization eidolon-prod --with-source
```

### GitHub Actions Rollback

```yaml
# .github/workflows/rollback.yml
name: Emergency Rollback

on:
  workflow_dispatch:
    inputs:
      version:
        description: 'Version to rollback to'
        required: true
        default: 'previous'
      component:
        description: 'Component to rollback'
        required: true
        type: choice
        options:
          - backend
          - frontend
          - all

jobs:
  rollback:
    runs-on: ubuntu-latest
    steps:
      - name: Configure kubectl
        uses: azure/k8s-set-context@v3
        with:
          method: kubeconfig
          kubeconfig: ${{ secrets.KUBECONFIG }}
      
      - name: Rollback Backend
        if: ${{ inputs.component == 'backend' || inputs.component == 'all' }}
        run: |
          if [ "${{ inputs.version }}" == "previous" ]; then
            kubectl rollout undo deployment/eidolon-backend -n eidolon-prod
          else
            kubectl set image deployment/eidolon-backend \
              backend=eidolon/backend:${{ inputs.version }} \
              -n eidolon-prod
          fi
          kubectl rollout status deployment/eidolon-backend -n eidolon-prod
      
      - name: Rollback Frontend
        if: ${{ inputs.component == 'frontend' || inputs.component == 'all' }}
        run: |
          if [ "${{ inputs.version }}" == "previous" ]; then
            kubectl rollout undo deployment/eidolon-frontend -n eidolon-prod
          else
            kubectl set image deployment/eidolon-frontend \
              frontend=eidolon/frontend:${{ inputs.version }} \
              -n eidolon-prod
          fi
          kubectl rollout status deployment/eidolon-frontend -n eidolon-prod
      
      - name: Notify Slack
        uses: slackapi/slack-github-action@v1
        with:
          payload: |
            {
              "text": "🔄 Rollback completed for ${{ inputs.component }} to version ${{ inputs.version }}"
            }
        env:
          SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK }}
```

---

## Rollback Verification

### Health Check Script

```bash
#!/bin/bash
# scripts/verify-rollback.sh

set -e

echo "🔍 Verifying rollback..."

# Check pod status
echo "Checking pods..."
kubectl get pods -n eidolon-prod | grep -v "Running\|Completed" && {
  echo "❌ Some pods are not running"
  exit 1
}

# Check health endpoints
echo "Checking health endpoints..."
HEALTH=$(curl -s https://api.eidolon.dev/health)
if [[ $(echo $HEALTH | jq -r '.status') != "healthy" ]]; then
  echo "❌ Health check failed: $HEALTH"
  exit 1
fi

# Check error rate
echo "Checking error rate..."
ERROR_RATE=$(curl -s "http://prometheus.eidolon-monitoring.svc:9090/api/v1/query?query=sum(rate(eidolon_http_requests_total{status=~\"5..\"}[5m]))/sum(rate(eidolon_http_requests_total[5m]))" | jq -r '.data.result[0].value[1]')
if (( $(echo "$ERROR_RATE > 0.01" | bc -l) )); then
  echo "❌ Error rate too high: $ERROR_RATE"
  exit 1
fi

# Check latency
echo "Checking latency..."
LATENCY=$(curl -s "http://prometheus.eidolon-monitoring.svc:9090/api/v1/query?query=histogram_quantile(0.95,sum(rate(eidolon_http_request_duration_seconds_bucket[5m]))by(le))" | jq -r '.data.result[0].value[1]')
if (( $(echo "$LATENCY > 1.0" | bc -l) )); then
  echo "⚠️ Latency elevated: ${LATENCY}s"
fi

echo "✅ Rollback verified successfully!"
```

### Post-Rollback Checklist

- [ ] All pods running and healthy
- [ ] Health endpoints return 200
- [ ] Error rate < 1%
- [ ] Latency within SLA
- [ ] No database connectivity issues
- [ ] WebSocket connections working
- [ ] Monitoring showing metrics
- [ ] No alerts firing
- [ ] User-facing functionality tested
- [ ] Incident documented

---

## Communication During Rollback

### Incident Channel Updates

```
🔴 INCIDENT: Production rollback initiated
Time: 2024-01-15 14:32 UTC
Component: eidolon-backend
Reason: High error rate (15%) after v2.2.0 deployment
Action: Rolling back to v2.1.1
ETA: 5 minutes
---
🟡 UPDATE: Rollback in progress (2/3 pods updated)
---
🟢 RESOLVED: Rollback complete. Error rate normalized.
Duration: 8 minutes
RCA: To be posted in #incidents-rca within 48h
```

### Status Page Update

```bash
# Update status page
curl -X POST "https://api.statuspage.io/v1/pages/$PAGE_ID/incidents" \
  -H "Authorization: OAuth $STATUSPAGE_API_KEY" \
  -d '{
    "incident": {
      "name": "Degraded API Performance",
      "status": "investigating",
      "body": "We are investigating elevated error rates and have initiated a rollback.",
      "component_ids": ["api"],
      "components": {
        "api": "degraded_performance"
      }
    }
  }'
```

---

## Rollback Runbook

### Step-by-Step Procedure

1. **Identify the issue**
   - Check monitoring dashboards
   - Review error logs
   - Confirm rollback is necessary

2. **Communicate**
   - Post in incident channel
   - Update status page
   - Notify on-call team

3. **Execute rollback**
   ```bash
   kubectl rollout undo deployment/eidolon-backend -n eidolon-prod
   ```

4. **Monitor rollout**
   ```bash
   kubectl rollout status deployment/eidolon-backend -n eidolon-prod
   ```

5. **Verify health**
   ```bash
   ./scripts/verify-rollback.sh
   ```

6. **Update stakeholders**
   - Confirm resolution
   - Update status page
   - Schedule RCA

7. **Document**
   - Create incident report
   - Update runbook if needed
   - Schedule post-mortem
