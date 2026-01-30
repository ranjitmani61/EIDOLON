# EIDOLON Sovereign - System Architecture Overview

## Introduction

EIDOLON Sovereign is a cognitive interface system that infers user intent from biometric signals rather than explicit UI interactions. This document provides a comprehensive overview of the system architecture.

---

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              EIDOLON SOVEREIGN                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                         CLIENT LAYER                                 │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌────────────┐  │   │
│  │  │   Genesis   │  │    GPU      │  │  Biometric  │  │  Pattern   │  │   │
│  │  │    Void     │  │ Accelerator │  │   Tracker   │  │ Crystallize│  │   │
│  │  │ Controller  │  │ Orchestrator│  │    Core     │  │ Orchestrate│  │   │
│  │  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘  └──────┬─────┘  │   │
│  │         │                │                │                │        │   │
│  │         └────────────────┴────────┬───────┴────────────────┘        │   │
│  │                                   │                                  │   │
│  │                          ┌────────▼────────┐                        │   │
│  │                          │   Event Bus     │                        │   │
│  │                          │    (mitt)       │                        │   │
│  │                          └────────┬────────┘                        │   │
│  │                                   │                                  │   │
│  │                          ┌────────▼────────┐                        │   │
│  │                          │   WebSocket     │                        │   │
│  │                          │    Client       │                        │   │
│  │                          └────────┬────────┘                        │   │
│  └───────────────────────────────────┼─────────────────────────────────┘   │
│                                      │                                      │
│                              ━━━━━━━━▼━━━━━━━━                              │
│                              │   HTTP/WS      │                             │
│                              │   Protocol     │                             │
│                              ━━━━━━━━┬━━━━━━━━                              │
│                                      │                                      │
│  ┌───────────────────────────────────┼─────────────────────────────────┐   │
│  │                       SERVICE LAYER                                  │   │
│  │                                   │                                  │   │
│  │          ┌────────────────────────┼────────────────────────┐        │   │
│  │          │                        │                        │        │   │
│  │  ┌───────▼───────┐  ┌─────────────▼─────────────┐  ┌──────▼──────┐ │   │
│  │  │  FastAPI      │  │     WebSocket Server      │  │  Auth       │ │   │
│  │  │  Gateway      │  │   (Cognitive Streaming)   │  │  Service    │ │   │
│  │  └───────┬───────┘  └─────────────┬─────────────┘  └──────┬──────┘ │   │
│  │          │                        │                        │        │   │
│  │          └────────────────────────┼────────────────────────┘        │   │
│  │                                   │                                  │   │
│  │                          ┌────────▼────────┐                        │   │
│  │                          │  Neural Core    │                        │   │
│  │                          │ (Intent Engine) │                        │   │
│  │                          └────────┬────────┘                        │   │
│  │                                   │                                  │   │
│  └───────────────────────────────────┼─────────────────────────────────┘   │
│                                      │                                      │
│  ┌───────────────────────────────────┼─────────────────────────────────┐   │
│  │                        DATA LAYER                                    │   │
│  │          ┌────────────────────────┼────────────────────────┐        │   │
│  │          │                        │                        │        │   │
│  │  ┌───────▼───────┐  ┌─────────────▼─────────────┐  ┌──────▼──────┐ │   │
│  │  │  PostgreSQL   │  │        Redis              │  │  Kafka      │ │   │
│  │  │  (TimescaleDB)│  │       (Cache)             │  │  (Streams)  │ │   │
│  │  └───────────────┘  └───────────────────────────┘  └─────────────┘ │   │
│  │                                                                      │   │
│  │                          ┌─────────────────┐                        │   │
│  │                          │  Elasticsearch  │                        │   │
│  │                          │ (Pattern Index) │                        │   │
│  │                          └─────────────────┘                        │   │
│  │                                                                      │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Core Principles

### 1. Intent Inference Over Explicit UI
Traditional interfaces require users to declare intent through clicks, taps, and keyboard input. EIDOLON infers intent from biometric signals:
- Cursor velocity and acceleration
- Stillness duration and patterns
- Hesitation micropatterns
- Cognitive load indicators

### 2. Privacy-First Architecture
All raw biometric processing occurs client-side. Only derived, anonymized signals are transmitted:
- No raw cursor coordinates sent to server
- Differential privacy on all metrics
- Client-side encryption before transmission
- Zero-knowledge proofs for authentication

### 3. Graceful Degradation
The system operates across capability tiers:
1. **Full**: WebGPU + WebSocket + All features
2. **Standard**: WebGL + REST fallback
3. **Minimal**: CPU-only + Basic tracking

### 4. Event-Driven Architecture
All components communicate through a central event bus, enabling:
- Loose coupling between modules
- Easy testing and mocking
- Real-time reactivity
- Audit trail generation

---

## Client Architecture

### Genesis Void Controller
The master orchestrator managing all client-side systems.

**Responsibilities:**
- Initialize all cognitive engines
- Coordinate biometric data flow
- Manage rendering pipeline
- Handle state transitions

**Key Methods:**
```javascript
class GenesisVoidController {
  initialize()           // Boot all systems
  destroy()              // Cleanup resources
  getStatus()           // System health
  getBiometrics()       // Current biometric state
}
```

### GPU Acceleration Orchestrator
Manages compute workloads across available hardware.

**Backend Selection Priority:**
1. WebGPU (compute shaders)
2. WebGL 2.0 (texture-based compute)
3. CPU Workers (multi-threaded)

**Responsibilities:**
- Backend capability detection
- Workload distribution
- Memory pressure management
- Performance monitoring

### Pattern Crystallization Orchestrator
Controls the visual pattern emergence system.

**Crystallization Stages:**
| Stage | Progress | Duration | Description |
|-------|----------|----------|-------------|
| Nucleation | 0-20% | 400ms | Seeds appear |
| Growth | 20-60% | 800ms | Patterns expand |
| Stabilization | 60-90% | 600ms | Patterns solidify |
| Manifestation | 90-100% | 200ms | Full realization |

**Pattern Types:**
- Quantum (interference patterns)
- Voronoi (cellular structures)
- Neural (lattice networks)
- Fractal (recursive branching)
- Crystalline (hexagonal)
- Organic (flowing blobs)

### Biometric Tracker Core
Captures and processes biometric signals.

**Tracked Metrics:**
- Position (x, y)
- Velocity (px/s)
- Acceleration (px/s²)
- Stillness duration (ms)
- Hesitation index (0-1)
- Cognitive load (0-1)

---

## Service Architecture

### FastAPI Gateway
Primary HTTP API for RESTful operations.

**Endpoints:**
- `/health` - System health check
- `/status` - Detailed status
- `/cognitive/*` - Cognitive processing
- `/biometric/*` - Biometric data
- `/pattern/*` - Pattern management

**Middleware Stack:**
1. CORS (Origin validation)
2. Rate Limiting (100 req/s)
3. Authentication (JWT)
4. Logging (Structured)
5. Metrics (Prometheus)

### WebSocket Server
Real-time bidirectional communication.

**Features:**
- Authentication on connect
- Heartbeat monitoring (30s)
- Message batching
- Binary protocol support
- Automatic reconnection

### Neural Core
Intent inference engine using ML models.

**Processing Pipeline:**
1. Feature extraction from biometrics
2. Temporal pattern analysis
3. Intent classification
4. Confidence scoring

---

## Data Architecture

### PostgreSQL (TimescaleDB)
Time-series storage for biometric history.

**Tables:**
- `biometric_samples` - Raw samples (hypertable)
- `sessions` - User sessions
- `patterns` - Generated patterns
- `intents` - Inferred intents

### Redis
High-speed caching and pub/sub.

**Namespaces:**
- `session:*` - Session data (TTL: 24h)
- `cache:*` - Query cache (TTL: 5m)
- `rate:*` - Rate limit counters
- `pubsub:*` - Real-time events

### Kafka
Event streaming for analytics.

**Topics:**
- `biometric.raw` - Raw biometric events
- `cognitive.state` - State transitions
- `pattern.lifecycle` - Pattern events
- `analytics.events` - General analytics

### Elasticsearch
Full-text and vector search.

**Indices:**
- `patterns` - Pattern metadata and vectors
- `sessions` - Session logs
- `anomalies` - Detected anomalies

---

## Security Architecture

### Authentication Flow
```
┌──────────┐    ┌──────────┐    ┌──────────┐
│  Client  │───>│  Gateway │───>│   Auth   │
│          │<───│          │<───│  Service │
└──────────┘    └──────────┘    └──────────┘
     │               │               │
     │ 1. Request    │               │
     │─────────────────────────────>│
     │               │               │
     │ 2. Validate   │               │
     │               │<─────────────>│
     │               │               │
     │ 3. JWT Token  │               │
     │<─────────────────────────────│
     │               │               │
```

### Data Encryption
- **In Transit**: TLS 1.3
- **At Rest**: AES-256-GCM
- **Biometrics**: Fernet symmetric encryption

### Access Control
- Role-based access (RBAC)
- Resource-level permissions
- API key scoping
- Rate limiting per identity

---

## Deployment Architecture

### Container Strategy
```
┌─────────────────────────────────────────────┐
│                  Kubernetes                  │
├─────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────────────┐   │
│  │  Frontend   │  │    Neural Backend   │   │
│  │  (Nginx)    │  │    (FastAPI)        │   │
│  │  Replicas:  │  │    Replicas: 3-10   │   │
│  │  5-20       │  │    GPU: 1           │   │
│  └─────────────┘  └─────────────────────┘   │
│                                             │
│  ┌─────────────┐  ┌─────────────────────┐   │
│  │  Redis      │  │    PostgreSQL       │   │
│  │  Cluster    │  │    Primary/Replica  │   │
│  └─────────────┘  └─────────────────────┘   │
│                                             │
│  ┌─────────────┐  ┌─────────────────────┐   │
│  │  Kafka      │  │    Elasticsearch    │   │
│  │  Cluster    │  │    Cluster          │   │
│  └─────────────┘  └─────────────────────┘   │
│                                             │
└─────────────────────────────────────────────┘
```

### Scaling Strategy
| Component | Min | Max | Metric |
|-----------|-----|-----|--------|
| Frontend | 5 | 20 | CPU > 70% |
| Backend | 3 | 10 | Latency > 100ms |
| WebSocket | 2 | 5 | Connections |

---

## Monitoring Architecture

### Metrics (Prometheus)
- Request latency (p50, p95, p99)
- Error rates
- GPU utilization
- Memory pressure
- WebSocket connections

### Logging (Structured JSON)
```json
{
  "timestamp": "2026-01-30T12:00:00Z",
  "level": "INFO",
  "request_id": "abc123",
  "service": "api-gateway",
  "endpoint": "/cognitive/state",
  "latency_ms": 45
}
```

### Alerting
- Error rate > 1%
- Latency p95 > 200ms
- Memory > 85%
- GPU temp > 80°C

---

## Performance Targets

### Client-Side
| Metric | Target |
|--------|--------|
| FPS | 60 |
| Time to Interactive | < 2s |
| Pattern Latency | < 100ms |
| Memory | < 150MB |

### Server-Side
| Metric | Target |
|--------|--------|
| API Latency (p95) | < 100ms |
| WebSocket Latency | < 50ms |
| Throughput | 10,000 req/s |
| Uptime | 99.9% |

---

## Technology Stack

### Frontend
- **Runtime**: Browser (Chrome, Firefox, Safari)
- **Build**: Vite 5.x
- **Language**: JavaScript (ES2022+)
- **GPU**: WebGPU / WebGL 2.0
- **Events**: mitt

### Backend
- **Runtime**: Python 3.11+
- **Framework**: FastAPI
- **Server**: Uvicorn
- **GPU**: CUDA 12.x (optional)

### Data
- **Primary DB**: PostgreSQL 15 + TimescaleDB
- **Cache**: Redis 7
- **Streaming**: Apache Kafka
- **Search**: Elasticsearch 8.x

### Infrastructure
- **Container**: Docker
- **Orchestration**: Kubernetes
- **IaC**: Terraform
- **Monitoring**: Prometheus + Grafana
- **CI/CD**: GitHub Actions

---

## Future Roadmap

### Q2 2026
- Multi-modal input (voice, eye tracking)
- Collaborative sessions
- Pattern memory

### Q3 2026
- Mobile apps
- VR/AR support
- API marketplace

### Q4 2026
- Federated learning
- Self-evolving patterns
- Enterprise SSO
