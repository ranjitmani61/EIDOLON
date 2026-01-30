# EIDOLON Sovereign - Deployment Guide

## Overview

This guide covers deploying EIDOLON to production environments using Docker Compose or Kubernetes.

---

## Prerequisites

### System Requirements

| Component | Minimum | Recommended |
|-----------|---------|-------------|
| CPU | 4 cores | 8+ cores |
| RAM | 8 GB | 16+ GB |
| Storage | 50 GB SSD | 200+ GB NVMe |
| GPU | - | NVIDIA RTX 3070+ |

### Software Requirements

- Docker 24.0+ and Docker Compose 2.20+
- Kubernetes 1.28+ (for K8s deployment)
- kubectl 1.28+
- Helm 3.12+
- Terraform 1.5+ (for infrastructure provisioning)
- AWS CLI 2.x (for AWS deployments)

### Access Requirements

- Container registry credentials
- Cloud provider credentials (AWS/GCP/Azure)
- Domain with DNS access
- TLS certificates (or cert-manager)

---

## Deployment Options

### Option 1: Docker Compose (Staging/Small Production)

```bash
cd eidolon-sovereign/infrastructure/docker

# Create environment file
cp .env.example .env
vim .env  # Edit configuration

# Pull images
docker compose pull

# Start all services
docker compose up -d

# Check status
docker compose ps

# View logs
docker compose logs -f backend
```

#### Docker Compose Environment Variables

```bash
# .env file
NODE_ENV=production
APP_ENV=production

# Secrets (generate with: openssl rand -base64 32)
JWT_SECRET=<your-jwt-secret>
ENCRYPTION_KEY=<your-fernet-key>

# Database
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_DB=eidolon
POSTGRES_USER=eidolon
POSTGRES_PASSWORD=<strong-password>

# Redis
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=<strong-password>

# Kafka
KAFKA_BROKERS=kafka:9092

# URLs
API_URL=https://api.eidolon.dev
WS_URL=wss://ws.eidolon.dev
FRONTEND_URL=https://eidolon.dev

# Monitoring
SENTRY_DSN=https://<key>@sentry.io/<project>
```

### Option 2: Kubernetes (Production)

#### Step 1: Provision Infrastructure

```bash
cd eidolon-sovereign/infrastructure/terraform/prod

# Initialize Terraform
terraform init

# Review plan
terraform plan -out=tfplan

# Apply infrastructure
terraform apply tfplan

# Get kubeconfig
aws eks update-kubeconfig --name eidolon-prod --region us-west-2
```

#### Step 2: Install Prerequisites

```bash
# Add Helm repos
helm repo add jetstack https://charts.jetstack.io
helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update

# Install cert-manager
helm install cert-manager jetstack/cert-manager \
  --namespace cert-manager \
  --create-namespace \
  --set installCRDs=true

# Install nginx ingress
helm install ingress-nginx ingress-nginx/ingress-nginx \
  --namespace ingress-nginx \
  --create-namespace \
  --set controller.metrics.enabled=true

# Install Prometheus stack
helm install prometheus prometheus-community/kube-prometheus-stack \
  --namespace monitoring \
  --create-namespace
```

#### Step 3: Deploy EIDOLON

```bash
cd eidolon-sovereign/infrastructure/kubernetes

# Create namespace
kubectl apply -f namespaces/namespaces.yaml

# Deploy secrets (from AWS Secrets Manager or Vault)
./scripts/deploy-secrets.sh prod

# Deploy configmaps
kubectl apply -f configmaps/configmaps.yaml

# Deploy services
kubectl apply -f services/services.yaml

# Deploy applications
kubectl apply -f deployments/deployments.yaml

# Deploy ingress
kubectl apply -f ingress/ingress.yaml

# Deploy autoscaling
kubectl apply -f hpa/hpa.yaml
kubectl apply -f pdb/pdb.yaml
```

#### Step 4: Verify Deployment

```bash
# Check all pods
kubectl get pods -n eidolon-prod

# Check services
kubectl get svc -n eidolon-prod

# Check ingress
kubectl get ingress -n eidolon-prod

# Test health endpoint
curl https://api.eidolon.dev/health

# Check logs
kubectl logs -f deployment/eidolon-backend -n eidolon-prod
```

---

## Configuration

### Application Configuration

```yaml
# configmaps/app-config.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: eidolon-config
  namespace: eidolon-prod
data:
  APP_ENV: "production"
  LOG_LEVEL: "INFO"
  
  # API Settings
  API_HOST: "0.0.0.0"
  API_PORT: "8000"
  API_WORKERS: "4"
  
  # WebSocket Settings
  WS_HOST: "0.0.0.0"
  WS_PORT: "8001"
  WS_HEARTBEAT_INTERVAL: "30"
  
  # Database
  DB_POOL_SIZE: "20"
  DB_MAX_OVERFLOW: "10"
  
  # Redis
  REDIS_POOL_SIZE: "10"
  
  # Rate Limiting
  RATE_LIMIT_REQUESTS: "100"
  RATE_LIMIT_WINDOW: "60"
  
  # CORS
  CORS_ORIGINS: "https://eidolon.dev,https://www.eidolon.dev"
  
  # Feature Flags
  ENABLE_GPU_ACCELERATION: "true"
  ENABLE_BIOMETRIC_COLLECTION: "true"
  ENABLE_ANALYTICS: "true"
```

### Secrets Management

```bash
# Create secrets from environment
kubectl create secret generic eidolon-secrets \
  --from-literal=JWT_SECRET=$(openssl rand -base64 32) \
  --from-literal=ENCRYPTION_KEY=$(python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())") \
  --from-literal=POSTGRES_PASSWORD=$(openssl rand -base64 24) \
  --from-literal=REDIS_PASSWORD=$(openssl rand -base64 24) \
  --namespace=eidolon-prod

# Or from AWS Secrets Manager
aws secretsmanager get-secret-value \
  --secret-id eidolon/prod/app-secrets \
  --query SecretString --output text | \
  kubectl create secret generic eidolon-secrets \
  --from-literal=- \
  --namespace=eidolon-prod
```

### TLS Certificates

```yaml
# certificates/tls-cert.yaml
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: eidolon-tls
  namespace: eidolon-prod
spec:
  secretName: eidolon-tls-secret
  issuerRef:
    name: letsencrypt-prod
    kind: ClusterIssuer
  dnsNames:
    - eidolon.dev
    - www.eidolon.dev
    - api.eidolon.dev
    - ws.eidolon.dev
```

---

## Database Setup

### PostgreSQL Initialization

```sql
-- Run on first deployment
-- scripts/init-db.sql

-- Create database
CREATE DATABASE eidolon;

-- Create user
CREATE USER eidolon_app WITH PASSWORD '<password>';
GRANT ALL PRIVILEGES ON DATABASE eidolon TO eidolon_app;

-- Enable TimescaleDB
CREATE EXTENSION IF NOT EXISTS timescaledb;

-- Create schemas
CREATE SCHEMA IF NOT EXISTS biometric;
CREATE SCHEMA IF NOT EXISTS cognitive;
CREATE SCHEMA IF NOT EXISTS analytics;

-- Grant schema access
GRANT USAGE ON SCHEMA biometric TO eidolon_app;
GRANT USAGE ON SCHEMA cognitive TO eidolon_app;
GRANT USAGE ON SCHEMA analytics TO eidolon_app;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA biometric TO eidolon_app;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA cognitive TO eidolon_app;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA analytics TO eidolon_app;
```

### Database Migrations

```bash
# Run migrations
kubectl exec -it deployment/eidolon-backend -n eidolon-prod -- \
  python -m alembic upgrade head

# Check migration status
kubectl exec -it deployment/eidolon-backend -n eidolon-prod -- \
  python -m alembic current
```

---

## Monitoring Setup

### Prometheus ServiceMonitor

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: eidolon-backend
  namespace: monitoring
  labels:
    release: prometheus
spec:
  selector:
    matchLabels:
      app: eidolon-backend
  namespaceSelector:
    matchNames:
      - eidolon-prod
  endpoints:
    - port: metrics
      interval: 15s
      path: /metrics
```

### Grafana Dashboards

```bash
# Import EIDOLON dashboards
kubectl create configmap eidolon-dashboards \
  --from-file=dashboards/ \
  --namespace=monitoring

# Restart Grafana to load dashboards
kubectl rollout restart deployment/grafana -n monitoring
```

### Alerting

```yaml
# alerts/eidolon-alerts.yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: eidolon-alerts
  namespace: monitoring
spec:
  groups:
    - name: eidolon.rules
      rules:
        - alert: EidolonHighErrorRate
          expr: |
            sum(rate(eidolon_http_requests_total{status=~"5.."}[5m]))
            / sum(rate(eidolon_http_requests_total[5m])) > 0.05
          for: 5m
          labels:
            severity: critical
          annotations:
            summary: "High error rate in EIDOLON backend"
            description: "Error rate is {{ $value | humanizePercentage }}"
        
        - alert: EidolonHighLatency
          expr: |
            histogram_quantile(0.95, sum(rate(eidolon_http_request_duration_seconds_bucket[5m])) by (le))
            > 2
          for: 5m
          labels:
            severity: warning
          annotations:
            summary: "High latency in EIDOLON API"
            description: "95th percentile latency is {{ $value }}s"
```

---

## Scaling

### Horizontal Pod Autoscaler

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: eidolon-backend-hpa
  namespace: eidolon-prod
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: eidolon-backend
  minReplicas: 3
  maxReplicas: 20
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
        - type: Percent
          value: 10
          periodSeconds: 60
    scaleUp:
      stabilizationWindowSeconds: 0
      policies:
        - type: Percent
          value: 100
          periodSeconds: 15
```

### Manual Scaling

```bash
# Scale backend
kubectl scale deployment/eidolon-backend --replicas=10 -n eidolon-prod

# Scale frontend
kubectl scale deployment/eidolon-frontend --replicas=5 -n eidolon-prod
```

---

## Health Checks

### Readiness Probe

```bash
# Check backend readiness
curl -f http://localhost:8000/health/ready

# Expected response
{
  "status": "healthy",
  "checks": {
    "database": "ok",
    "redis": "ok",
    "kafka": "ok"
  }
}
```

### Liveness Probe

```bash
# Check backend liveness
curl -f http://localhost:8000/health/live

# Expected response
{
  "status": "alive",
  "uptime": 3600
}
```

---

## Troubleshooting

### Common Issues

#### Pods Not Starting

```bash
# Check pod status
kubectl describe pod <pod-name> -n eidolon-prod

# Check logs
kubectl logs <pod-name> -n eidolon-prod --previous

# Check events
kubectl get events -n eidolon-prod --sort-by='.lastTimestamp'
```

#### Database Connection Issues

```bash
# Test database connectivity
kubectl exec -it deployment/eidolon-backend -n eidolon-prod -- \
  python -c "import asyncpg; asyncio.run(asyncpg.connect(...))"

# Check database pod
kubectl logs statefulset/postgres -n eidolon-prod
```

#### High Memory Usage

```bash
# Check memory usage
kubectl top pods -n eidolon-prod

# Get detailed metrics
kubectl exec -it <pod> -n eidolon-prod -- cat /proc/meminfo
```

### Debug Mode

```bash
# Enable debug logging
kubectl set env deployment/eidolon-backend LOG_LEVEL=DEBUG -n eidolon-prod

# Port forward for local debugging
kubectl port-forward svc/eidolon-backend 8000:8000 -n eidolon-prod

# Open shell in container
kubectl exec -it deployment/eidolon-backend -n eidolon-prod -- /bin/sh
```

---

## Rollback

See [Rollback Procedures](./rollback-procedures.md) for detailed rollback instructions.

```bash
# Quick rollback to previous version
kubectl rollout undo deployment/eidolon-backend -n eidolon-prod

# Rollback to specific revision
kubectl rollout undo deployment/eidolon-backend --to-revision=3 -n eidolon-prod
```

---

## Post-Deployment Checklist

- [ ] All pods are running and healthy
- [ ] Health endpoints return 200
- [ ] TLS certificates are valid
- [ ] Monitoring dashboards show data
- [ ] Alerts are configured and tested
- [ ] Database migrations completed
- [ ] WebSocket connections working
- [ ] Rate limiting functional
- [ ] Authentication working
- [ ] Logging to centralized system
- [ ] Backup jobs scheduled
- [ ] DNS records updated
- [ ] CDN configured (if applicable)
