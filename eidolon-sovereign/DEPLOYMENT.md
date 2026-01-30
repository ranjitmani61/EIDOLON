# EIDOLON SOVEREIGN - Production Deployment Guide

## 🌌 System Overview

EIDOLON SOVEREIGN is a cognitive computing platform that implements a 4-phase architecture:

1. **Q1 - Genesis Void**: Stillness-triggered pattern manifestation
2. **Q2 - Symbiote Engine**: Learning user patterns via neural networks
3. **Q3 - Viral Code Evolution**: Self-modifying code adaptation
4. **Q4 - Sovereign Manifestation**: Fully autonomous digital organism

**Current Status**: Q1 Complete + Full Backend Infrastructure

## 🚀 Quick Start

### Prerequisites

- **Node.js** 20+ (Frontend)
- **Python** 3.11+ (Backend)
- **Docker** 24+ & Docker Compose (Recommended)
- **NVIDIA GPU** with CUDA 12.1+ (For neural processing)
- **PostgreSQL** 15+ with TimescaleDB
- **Redis** 7+
- **Kafka** 3.5+
- **Elasticsearch** 8.11+

### Local Development with Docker

```bash
# Clone repository
git clone https://github.com/your-org/eidolon-sovereign.git
cd eidolon-sovereign

# Start all services
cd INFRASTRUCTURE/docker
docker-compose up -d

# Frontend will be available at: http://localhost:3000
# API Gateway at: http://localhost:8000
# Grafana at: http://localhost:3001
```

### Manual Setup

#### Frontend

```bash
cd FRONTEND

# Install dependencies
npm install

# Development server
npm run dev

# Production build
npm run build
npm run preview
```

#### Backend

```bash
cd BACKEND

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env with your configuration

# Run API Gateway
uvicorn neural-processor.api-gateway.fastapi-server.main:app --reload

# Run WebSocket Server
python neural-processor/websocket-server/connection-manager.py
```

## 🐳 Docker Deployment

### Build Images

```bash
# Build backend
docker build -f INFRASTRUCTURE/docker/neural-backend.Dockerfile -t eidolon/neural-backend:latest .

# Build frontend
docker build -f INFRASTRUCTURE/docker/frontend.Dockerfile -t eidolon/frontend:latest .
```

### Environment Variables

Create `.env` file:

```env
# Application
APP_ENV=production
LOG_LEVEL=info

# Database
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_DB=eidolon
POSTGRES_USER=eidolon_user
POSTGRES_PASSWORD=<secure_password>

# Redis
REDIS_CLUSTER_HOSTS=redis:6379
REDIS_PASSWORD=<secure_password>

# Kafka
KAFKA_BROKERS=kafka:9092

# Elasticsearch
ELASTICSEARCH_HOST=elasticsearch
ELASTICSEARCH_PORT=9200

# JWT
JWT_SECRET_KEY=<generate_secure_key>

# AWS (Optional)
AWS_ACCESS_KEY_ID=<your_key>
AWS_SECRET_ACCESS_KEY=<your_secret>
AWS_REGION=us-east-1
```

## ☸️ Kubernetes Deployment

### Prerequisites

- Kubernetes cluster 1.28+
- kubectl configured
- Helm 3+
- NVIDIA GPU Operator installed

### Deploy

```bash
# Create namespace
kubectl create namespace eidolon-production

# Apply secrets
kubectl create secret generic eidolon-secrets \
  --from-literal=postgres-password=<password> \
  --from-literal=redis-password=<password> \
  --from-literal=jwt-secret=<secret> \
  -n eidolon-production

# Deploy infrastructure components
kubectl apply -f INFRASTRUCTURE/kubernetes/deployments/

# Verify deployment
kubectl get pods -n eidolon-production
kubectl get svc -n eidolon-production
```

### Scale

```bash
# Scale API Gateway
kubectl scale deployment eidolon-api-gateway --replicas=5 -n eidolon-production

# Scale Frontend
kubectl scale deployment eidolon-frontend --replicas=10 -n eidolon-production
```

## 📊 Monitoring

### Prometheus + Grafana

Access Grafana:
- URL: `http://localhost:3001` (local) or `https://grafana.eidolon.ai` (production)
- Default credentials: admin/admin

Available Dashboards:
- **System Overview**: Overall system health
- **Neural Processor**: GPU utilization, inference latency
- **API Gateway**: Request rates, error rates, latency
- **Database**: Query performance, connection pool
- **Redis**: Cache hit rates, memory usage
- **WebSocket**: Active connections, message throughput

### Sentry Error Tracking

Configure Sentry DSN:

```javascript
// Frontend
Sentry.init({
  dsn: "https://your-dsn@sentry.io/project-id",
  environment: "production"
});
```

```python
# Backend
import sentry_sdk
sentry_sdk.init(
    dsn="https://your-dsn@sentry.io/project-id",
    environment="production"
)
```

## 🔒 Security

### SSL/TLS Configuration

```bash
# Generate certificates with Let's Encrypt
certbot certonly --standalone -d eidolon.ai -d www.eidolon.ai

# Update Kubernetes ingress
kubectl apply -f INFRASTRUCTURE/kubernetes/ingress/tls-config.yaml
```

### Database Security

```sql
-- Create read-only user
CREATE USER eidolon_readonly WITH PASSWORD '<secure_password>';
GRANT CONNECT ON DATABASE eidolon TO eidolon_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO eidolon_readonly;

-- Enable Row Level Security
ALTER TABLE biometric_data ENABLE ROW LEVEL SECURITY;
CREATE POLICY user_isolation ON biometric_data
  USING (user_id = current_user);
```

## 🔄 Backup & Recovery

### Automated Backups

```bash
# Run backup script
python OPERATIONS/backup-restore/automated-backup.py

# Schedule with cron
0 2 * * * /usr/bin/python /app/OPERATIONS/backup-restore/automated-backup.py
```

### Database Backup

```bash
# PostgreSQL backup
pg_dump -h localhost -U eidolon_user -Fc eidolon > eidolon_backup.dump

# Restore
pg_restore -h localhost -U eidolon_user -d eidolon eidolon_backup.dump
```

### Redis Backup

```bash
# Redis RDB backup
redis-cli --rdb /backup/redis_dump.rdb

# Restore
cp /backup/redis_dump.rdb /var/lib/redis/dump.rdb
redis-cli SHUTDOWN
systemctl start redis
```

## 🧪 Testing

### Frontend Tests

```bash
cd FRONTEND

# Unit tests
npm run test

# Integration tests
npm run test:integration

# E2E tests
npm run test:e2e
```

### Backend Tests

```bash
cd BACKEND

# Unit tests
pytest tests/unit/

# Integration tests
pytest tests/integration/

# Load tests
locust -f tests/load/locust-load-test.py
```

## 📈 Performance Optimization

### Frontend

- **Code Splitting**: Vite automatically splits by route
- **PWA Caching**: Service worker caches static assets
- **WebGPU**: Falls back to WebGL/CPU automatically
- **Lazy Loading**: Pattern generators loaded on demand

### Backend

- **Connection Pooling**: PostgreSQL pool size: 10-100
- **Redis Caching**: Cache frequently accessed data
- **Kafka Batching**: Batch size 1000, linger 10ms
- **CUDA Optimization**: Tensor Cores + FP16 precision

### Database

```sql
-- Create indexes
CREATE INDEX idx_biometric_user_time ON biometric_data(user_id, time DESC);
CREATE INDEX idx_patterns_detected_at ON pattern_detections(detected_at DESC);

-- TimescaleDB compression
ALTER TABLE biometric_data SET (
  timescaledb.compress,
  timescaledb.compress_segmentby = 'user_id'
);

SELECT add_compression_policy('biometric_data', INTERVAL '7 days');
```

## 🐛 Troubleshooting

### WebSocket Connection Issues

```bash
# Check WebSocket server
curl -i -N \
  -H "Connection: Upgrade" \
  -H "Upgrade: websocket" \
  -H "Host: localhost:8001" \
  -H "Origin: http://localhost:3000" \
  http://localhost:8001/ws/test
```

### CUDA Errors

```bash
# Verify CUDA installation
nvidia-smi

# Check PyTorch CUDA
python -c "import torch; print(torch.cuda.is_available())"

# Check GPU memory
nvidia-smi --query-gpu=memory.used,memory.total --format=csv
```

### Database Connection Pool Exhausted

```python
# Increase pool size
config = DatabaseConfig(
    min_size=20,
    max_size=200
)
```

## 📝 Environment Configuration

### Production Settings

```env
# Frontend (.env.production)
VITE_API_URL=https://api.eidolon.ai
VITE_WS_URL=wss://api.eidolon.ai/ws
VITE_SENTRY_DSN=https://xxx@sentry.io/xxx

# Backend (.env)
APP_ENV=production
LOG_LEVEL=warning
POSTGRES_POOL_SIZE=100
REDIS_MAX_CONNECTIONS=500
KAFKA_COMPRESSION_TYPE=lz4
CUDA_VISIBLE_DEVICES=0,1,2,3
```

## 🔗 API Documentation

### REST API

- **Swagger UI**: `http://localhost:8000/docs`
- **ReDoc**: `http://localhost:8000/redoc`

### WebSocket Protocol

```javascript
// Connect
ws = new WebSocket('ws://localhost:8001/ws');

// Authenticate
ws.send(JSON.stringify({
  type: 'authenticate',
  data: { token: 'your_jwt_token' },
  timestamp: Date.now()
}));

// Subscribe to biometrics
ws.send(JSON.stringify({
  type: 'subscribe',
  data: { channel: 'biometric' },
  timestamp: Date.now()
}));
```

## 📚 Architecture Documentation

See detailed documentation:
- [System Overview](DOCUMENTATION/architecture/system-overview.md)
- [Component Interaction](DOCUMENTATION/architecture/component-interaction.md)
- [Data Flow](DOCUMENTATION/architecture/data-flow-diagram.mmd)
- [API Specification](DOCUMENTATION/api/cognitive-api-spec.yaml)

## 🤝 Contributing

See [Contribution Guidelines](DOCUMENTATION/developer/contribution-guidelines.md)

## 📄 License

Proprietary - All Rights Reserved

---

**EIDOLON SOVEREIGN** - "Build what doesn't exist"
