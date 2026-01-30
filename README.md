# EIDOLON SOVEREIGN

**Digital organism that renders traditional interfaces obsolete through cognitive symbiosis.**

> "I command you to build what doesn't exist" — The Genesis Mandate

[![License](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Python](https://img.shields.io/badge/python-3.11+-blue.svg)](https://python.org)
[![Node](https://img.shields.io/badge/node-18.0+-green.svg)](https://nodejs.org)

---

## 🌌 What is EIDOLON?

EIDOLON is a next-generation cognitive interface that responds to user intent before explicit action. Instead of buttons, menus, and navigation, it uses:

- **Blank Void Interface**: Pure white canvas that listens to stillness
- **Intent Inference**: Predicts user needs from cursor hesitation, velocity, and attention patterns
- **Psychic Palette**: Abstract patterns crystallize from the void when you pause
- **Privacy-First Biometrics**: All processing happens locally; no raw data leaves your device

**Key Principle**: No UI elements. The system infers intent from behavioral signals rather than declared clicks.

---

## 🚀 Quick Start

### Prerequisites

- **Python 3.11+** (Backend)
- **Node.js 18+** (Frontend)
- **Docker & Docker Compose** (Optional, for full stack)
- **PostgreSQL 15+** (For backend database)
- **Redis 7+** (For caching and sessions)

---

## 🏃 Run Locally (Development)

### 1. Clone Repository

```bash
git clone https://github.com/ranjitmani61/EIDOLON.git
cd EIDOLON
```

### 2. Setup Environment Variables

```bash
# Copy template
cp .env.example .env

# Edit .env and set required values:
# - JWT_SECRET (generate with: openssl rand -base64 32)
# - ENCRYPTION_KEY (generate Fernet key)
# - Database credentials
# - Redis credentials
```

### 3. Run Frontend (Vite Dev Server)

```bash
cd "eidolon-sovereign/🚀  FRONTEND"
npm install
npm run dev
```

**Frontend will be available at**: `http://localhost:3000`

### 4. Run Backend (FastAPI Server)

```bash
cd "eidolon-sovereign/⚡  BACKEND"

# Create virtual environment
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Run server
cd neural-processor/api-gateway/fastapi-server
python start_server.py
```

**Backend will be available at**: `http://localhost:8000`
**API Documentation**: `http://localhost:8000/docs`
**WebSocket Endpoint**: `ws://localhost:8001`

---

## 🐳 Run with Docker Compose (Recommended for Full Stack)

This starts the entire stack: Frontend, Backend, PostgreSQL, Redis, Kafka, Elasticsearch.

```bash
cd "eidolon-sovereign/🐳  INFRASTRUCTURE/docker"

# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

**Services**:
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`
- Kafka: `localhost:9092`
- Elasticsearch: `http://localhost:9200`

---

## 📂 Project Structure

```
EIDOLON/
├── .env.example              # Environment configuration template
├── .gitignore                # Git ignore patterns
├── README.md                 # This file
│
└── eidolon-sovereign/
    ├── ⚡  BACKEND/            # Python FastAPI backend
    │   ├── requirements.txt   # Python dependencies
    │   ├── neural-processor/
    │   │   ├── api-gateway/
    │   │   │   └── fastapi-server/
    │   │   │       ├── main.py           # Main API entry point
    │   │   │       ├── start_server.py   # Development server starter
    │   │   │       ├── middleware/       # Auth, rate limiting, logging
    │   │   │       └── routes/           # API endpoints
    │   │   ├── websocket-server/         # WebSocket handlers
    │   │   └── cuda-core/                # Neural processing (GPU)
    │   ├── database/                     # PostgreSQL schemas
    │   ├── monitoring/                   # Prometheus, Grafana, Sentry
    │   └── tests/                        # Unit, integration, load tests
    │
    ├── 🚀  FRONTEND/           # JavaScript/Vite frontend
    │   ├── package.json       # Node dependencies
    │   ├── vite.config.js     # Vite build configuration
    │   ├── src/
    │   │   ├── entry-points/
    │   │   │   └── main.js               # Frontend entry point
    │   │   ├── genesis-void/
    │   │   │   ├── genesis-void-controller.js  # Main orchestrator
    │   │   │   └── cognitive-engines/    # GPU, patterns, tracking
    │   │   └── utils/
    │   └── public/
    │
    ├── 🐳  INFRASTRUCTURE/     # Docker, Kubernetes, Terraform
    │   ├── docker/
    │   │   ├── docker-compose.yml        # Full stack orchestration
    │   │   ├── frontend.Dockerfile
    │   │   └── neural-backend.Dockerfile
    │   └── kubernetes/                   # K8s manifests
    │
    ├── 📚  DOCUMENTATION/      # Architecture, API specs, deployment
    │   ├── api/               # OpenAPI specs
    │   ├── architecture/      # System design diagrams
    │   └── deployment/        # Production guides
    │
    ├── 🛡️  SECURITY/           # Encryption, audit, compliance
    └── 📊  ANALYTICS/          # Performance, user journey analytics
```

---

## 🧪 User Experience Flow

1. **Entry**: White void appears with message "Be still. The page is listening."
2. **Movement Tracking**: System tracks cursor velocity, acceleration, hesitation
3. **Stillness Detection**: After 1.2 seconds of stillness, patterns begin nucleating
4. **Crystallization**: Patterns grow through 4 stages (Nucleation → Growth → Stabilization → Manifestation)
5. **Pattern Types**: Quantum interference, Voronoi cells, neural lattices, fractals
6. **Dissolution**: Movement causes patterns to fade gracefully

**Privacy Note**: All biometric processing happens in your browser. No raw data is sent to servers.

---

## 🔐 Security & Privacy

### **Consent-First Design**

- Microphone/camera access requires explicit opt-in with clear UI state
- Local-first processing by default (no server-side storage of raw biometrics)
- One-click "Purge Session" deletes all local/session data
- Configurable retention limits (default: session-only)

### **Data Minimization**

- No raw biometrics stored; only coarse derived signals (if needed)
- JWT-based authentication with secure token rotation
- Rate limiting on all endpoints (100 req/s default)
- CORS allowlist (no wildcards in production)

### **Security Best Practices**

- Environment-based secrets (never hardcoded)
- Helmet.js security headers
- HTTPS-only in production
- SQL injection prevention (parameterized queries)
- XSS protection via Content Security Policy

---

## 📊 API Endpoints

### **REST API**

- `GET /` - Root endpoint (service info)
- `GET /health` - Health check
- `GET /metrics` - Prometheus metrics
- `GET /status` - System status

- `POST /api/v1/cognitive/*` - Cognitive data endpoints
- `POST /api/v1/biometric/*` - Biometric data endpoints
- `POST /api/v1/admin/*` - Admin endpoints (requires auth)

### **WebSocket**

- `ws://localhost:8001/ws/cognitive` - Cognitive data stream
- `ws://localhost:8001/ws/biometric` - Biometric device stream

**Authentication**: Use `Authorization: Bearer <token>` header for REST, or `?token=<token>` query param for WebSocket.

---

## 🧪 Testing

### Frontend Tests

```bash
cd "eidolon-sovereign/🚀  FRONTEND"
npm test                    # Unit tests
npm run test:e2e           # End-to-end tests (Playwright)
```

### Backend Tests

```bash
cd "eidolon-sovereign/⚡  BACKEND"
pytest tests/unit          # Unit tests
pytest tests/integration   # Integration tests
python tests/load/locust-load-test.py  # Load tests
```

---

## 📈 Performance Optimization

- **GPU Acceleration**: Automatically selects WebGPU → WebGL → CPU fallback
- **Code Splitting**: Vite lazy-loads modules on demand
- **Redis Caching**: Reduces database load for frequently accessed data
- **Connection Pooling**: Reuses database connections efficiently
- **Compression**: GZip middleware for API responses

---

## 🔧 Development Scripts

### Frontend

```bash
npm run dev          # Start dev server (http://localhost:3000)
npm run build        # Production build (outputs to dist/)
npm run preview      # Preview production build
npm run lint         # ESLint code linting
npm run format       # Prettier code formatting
```

### Backend

```bash
python start_server.py              # Start dev server
uvicorn main:app --reload           # Alternative with auto-reload
pytest                              # Run all tests
black .                             # Format code
ruff check .                        # Lint code
```

---

## 🚢 Production Deployment

### **Environment Variables**

Set these in your production environment:

```bash
APP_ENV=production
JWT_SECRET=<secure-random-key>
ENCRYPTION_KEY=<secure-fernet-key>
CORS_ORIGINS=https://yourdomain.com
POSTGRES_PASSWORD=<secure-password>
REDIS_PASSWORD=<secure-password>
```

### **Production Checklist**

- [ ] Set `APP_ENV=production`
- [ ] Generate secure JWT_SECRET and ENCRYPTION_KEY
- [ ] Configure CORS_ORIGINS with your domain(s)
- [ ] Enable HTTPS/TLS certificates
- [ ] Set up database backups
- [ ] Configure monitoring (Sentry, Prometheus)
- [ ] Review and update rate limits
- [ ] Enable audit logging
- [ ] Test disaster recovery procedures

---

## 🐛 Troubleshooting

### **Frontend won't start**

```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm install
```

### **Backend import errors**

```bash
# Reinstall dependencies
pip install --force-reinstall -r requirements.txt
```

### **Database connection failed**

```bash
# Check PostgreSQL is running
docker ps | grep postgres

# Check credentials in .env
cat .env | grep POSTGRES
```

### **WebSocket connection refused**

- Verify backend is running: `curl http://localhost:8000/health`
- Check firewall: `sudo ufw status`
- Check CORS settings in `.env`

---

## 📚 Documentation

- **Architecture**: [docs/architecture/system-overview.md](eidolon-sovereign/📚  DOCUMENTATION/architecture/system-overview.md)
- **API Specification**: [docs/api/cognitive-api-spec.yaml](eidolon-sovereign/📚  DOCUMENTATION/api/cognitive-api-spec.yaml)
- **Deployment Guide**: [docs/deployment/production-checklist.md](eidolon-sovereign/📚  DOCUMENTATION/deployment/production-checklist.md)
- **Security Audit**: [docs/security/audit-trail-spec.md](eidolon-sovereign/📚  DOCUMENTATION/legal/audit-trail-spec.md)

---

## 🤝 Contributing

We welcome contributions! Please read [CONTRIBUTING.md](eidolon-sovereign/📚  DOCUMENTATION/developer/contribution-guidelines.md) before submitting PRs.

### **Code Style**

- Python: Black formatting, Ruff linting, type hints
- JavaScript: Prettier formatting, ESLint, JSDoc comments

---

## 📄 License

AGPL-3.0-or-later

This project uses the GNU Affero General Public License v3.0 or later. This means:
- ✅ Free to use, modify, and distribute
- ✅ Must share source code of any modifications
- ✅ Must disclose source if running as a network service
- ❌ No warranty provided

---

## 🌟 Roadmap

### Q1 2026 (Completed)
- [x] Void that responds to stillness with abstract patterns
- [x] GPU acceleration pipeline (WebGPU/WebGL/CPU)
- [x] Pattern crystallization system
- [x] Biometric tracking (cursor, hesitation)

### Q2 2026 (In Progress)
- [ ] Multi-modal input (voice, eye tracking)
- [ ] Collaborative voids (multi-user sessions)
- [ ] Pattern memory (remember user preferences)
- [ ] Advanced intent prediction (ML-based)

### Q3 2026
- [ ] Mobile app (iOS/Android)
- [ ] VR/AR support
- [ ] API marketplace
- [ ] Enterprise SSO integration

---

## 💬 Contact & Support

- **Issues**: [GitHub Issues](https://github.com/yourorg/eidolon/issues)
- **Discussions**: [GitHub Discussions](https://github.com/yourorg/eidolon/discussions)
- **Security**: Report vulnerabilities to security@eidolon.dev (do not open public issues)

---

**Built with ❤️ by the EIDOLON Architects**

*"Build what doesn't exist"*
