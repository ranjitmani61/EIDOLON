# EIDOLON SOVEREIGN - AI Coding Agent Instructions

**Project**: Digital organism that renders traditional interfaces obsolete through cognitive symbiosis  
**Architecture**: JavaScript frontend (Vite) + Python backend (FastAPI) + Real-time WebSocket + GPU acceleration  
**Philosophy**: "I command you to build what doesn't exist" — Intent inference over explicit UI

---

## 🎯 Core Concept

EIDOLON is NOT a traditional web app. It's a **cognitive interface** that:
- Has NO buttons, menus, or navigation
- Uses a **blank white void** that "listens" to user stillness
- Infers intent from **cursor hesitation, velocity, and attention patterns**
- Crystallizes **abstract patterns** (quantum, neural, fractal) when user pauses (>1.2s)
- All biometric processing happens **client-side** (privacy-first)

**User experience**: User sees white void → moves cursor → system tracks → user pauses → patterns emerge from void → movement dissolves patterns.

---

## 🏗️ Architecture (Big Picture)

### System Boundaries

```
┌─────────────────────────────────────────────────────────────┐
│  FRONTEND (Port 3000)                                       │
│  ├─ GenesisVoidController (master orchestrator)            │
│  ├─ GhostTrackingCore (cursor tracking)                    │
│  ├─ HesitationAlgorithm (uncertainty detection)            │
│  ├─ PatternCrystallizationOrchestrator (visual patterns)   │
│  └─ GPUAccelerationOrchestrator (WebGPU/WebGL/CPU)         │
└─────────────────────────────────────────────────────────────┘
                          ↕ WebSocket
┌─────────────────────────────────────────────────────────────┐
│  BACKEND (Port 8000)                                        │
│  ├─ FastAPI Gateway (REST + metrics)                       │
│  ├─ WebSocket Server (real-time biometrics)                │
│  ├─ CUDA Neural Core (GPU inference)                       │
│  └─ Redis/PostgreSQL/Kafka (data pipeline)                 │
└─────────────────────────────────────────────────────────────┘
```

### Critical File Locations

**Frontend Entry Point**: `eidolon-sovereign/FRONTEND/src/entry-points/main.js`  
**Master Controller**: `eidolon-sovereign/FRONTEND/src/genesis-void/genesis-void-controller.js`  
**Backend Entry Point**: `eidolon-sovereign/backend/neural-processor/api-gateway/fastapi-server/main.py`  
**Backend Starter**: `eidolon-sovereign/backend/neural-processor/api-gateway/fastapi-server/start_server.py`

---

## 🚀 Development Workflow

### Starting the System

**Frontend (Vite Dev Server)**:
```bash
cd "eidolon-sovereign/FRONTEND"
npm install  # First time only
npm run dev  # → http://localhost:3000
```

**Backend (FastAPI)**:
```bash
cd "eidolon-sovereign/backend"
python -m venv .venv  # First time only
.venv\Scripts\activate  # Windows
source .venv/bin/activate  # Linux/Mac
pip install -r requirements.txt  # First time only

cd neural-processor/api-gateway/fastapi-server
python start_server.py  # → http://localhost:8000
```

**Verify Backend**: `http://localhost:8000/docs` (Swagger UI)  
**Verify Health**: `http://localhost:8000/health`

### Build for Production

```bash
# Frontend
cd "eidolon-sovereign/FRONTEND"
npm run build  # → dist/ folder

# Backend (no build needed, Python runs directly)
```

### Running Tests

```bash
# Frontend
cd "eidolon-sovereign/FRONTEND"
npm test                    # Unit tests (Vitest)
npm run test:e2e            # End-to-end tests (Playwright)

# Backend
cd "eidolon-sovereign/backend"
pytest tests/               # All tests
pytest tests/unit/          # Unit tests only
pytest tests/integration/   # Integration tests
```

---

## 🧠 Frontend Architecture

### Component Hierarchy

`GenesisVoidController` (orchestrator)  
├─ `GhostTrackingCore` → tracks cursor with "quantum uncertainty"  
├─ `HesitationAlgorithm` → detects micro-pauses and cognitive friction  
├─ `PatternCrystallizationOrchestrator` → 4-stage pattern growth  
│   ├─ Nucleation (0-20%) → seeds appear  
│   ├─ Growth (20-60%) → patterns expand  
│   ├─ Stabilization (60-90%) → solidify  
│   └─ Manifestation (90-100%) → full realization  
└─ `GPUAccelerationOrchestrator` → auto-selects WebGPU → WebGL → CPU

### Event System (mitt)

All engines emit events via `mitt` (tiny event bus):
- `stillness:detected` → User paused for >1.2s
- `movement:detected` → User moved cursor
- `pattern:nucleating` → Pattern starting (stage 1)
- `pattern:manifested` → Pattern fully realized (stage 4)
- `hesitation:spike` → User uncertainty detected

**Example**: Listen to stillness
```javascript
controller.on('stillness:detected', ({ duration, position }) => {
  console.log(`User still for ${duration}ms at`, position);
});
```

### Biometric Data Flow

1. User moves cursor → `GhostTrackingCore` captures position  
2. Core calculates velocity, acceleration → stores in temporal buffer  
3. `HesitationAlgorithm` analyzes buffer → detects micro-pauses  
4. Hesitation data → `PatternCrystallizationOrchestrator`  
5. If stillness >1.2s → patterns begin nucleating  
6. Patterns rendered via GPU (WebGPU compute shaders)  
7. Optional: biometrics sent to backend via WebSocket (encrypted)

**Privacy**: Raw cursor data NEVER leaves browser. Only coarse derived metrics (if user opts in).

---

## ⚡ Backend Architecture

### Request Flow

```
HTTP → FastAPI main.py → Middleware (auth, rate limit) → Routes → Response
                                                ↓
                                            Prometheus metrics
```

### Key Middleware (Applied in Order)

1. **LoggingMiddleware** → structured logs with request_id  
2. **AuthMiddleware** → JWT validation (requires `Authorization: Bearer <token>`)  
3. **RateLimiter** → 100 req/s default per client IP  
4. **CORSMiddleware** → Explicit allowlist (NO wildcard `*`)

### Critical Routes

- `/health` → Health check (no auth required)  
- `/cognitive/hesitation` → Analyze hesitation patterns (requires auth)  
- `/cognitive/intent` → Predict user intent from biometrics (requires auth)  
- `/biometric/stream` → Real-time biometric streaming (WebSocket, requires auth)  
- `/metrics` → Prometheus metrics (admin only)

### WebSocket Authentication

WebSocket connections MUST send JWT token in first message:
```json
{
  "type": "auth",
  "token": "eyJ0eXAiOiJKV1QiLCJhbGc..."
}
```

Backend validates token → registers connection → sends heartbeat every 30s.

### Environment Variables (REQUIRED)

**Backend** (`eidolon-sovereign/backend/.env`):
```bash
JWT_SECRET_KEY=<generate with: openssl rand -base64 32>
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=eidolon
REDIS_HOST=localhost
REDIS_PORT=6379
```

**Frontend** (`eidolon-sovereign/FRONTEND/.env`):
```bash
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8001
```

---

## 🔧 Project-Specific Conventions

### Naming Patterns

**Frontend**:
- `*-controller.js` → Orchestrators (manage multiple engines)
- `*-core.js` → Core algorithms (single responsibility)
- `*-orchestrator.js` → Multi-component coordinators
- `*-client.js` → API/WebSocket clients

**Backend**:
- `*_endpoints.py` → FastAPI route groups
- `*_middleware.py` → Request interceptors
- `*_service.py` → Business logic
- `*_model.py` → Pydantic schemas

### Code Style

**Frontend (JavaScript)**:
- Use ES6 modules (`import/export`)
- Classes for engines/controllers, functions for utilities
- JSDoc comments for public APIs
- Event-driven architecture (emit events, don't callback)

**Backend (Python)**:
- Async/await everywhere (FastAPI is async)
- Type hints on all functions
- Pydantic models for validation
- Prometheus metrics on critical paths

### Pattern Crystallization Stages (NEVER change)

```javascript
// These stages are IMMUTABLE - tied to visual design
const CRYSTALLIZATION_STAGES = {
  NUCLEATION: { min: 0, max: 20, duration: 400 },      // Seeds appear
  GROWTH: { min: 20, max: 60, duration: 800 },         // Patterns expand
  STABILIZATION: { min: 60, max: 90, duration: 600 },  // Solidify
  MANIFESTATION: { min: 90, max: 100, duration: 200 }  // Full realization
};
```

If you modify these, patterns will look broken.

### GPU Backend Selection (Automatic Fallback)

```javascript
// System auto-selects in this order:
1. WebGPU (if supported) → fastest, latest
2. WebGL 2.0 (fallback) → widely supported
3. CPU (Web Workers) → slowest, guaranteed
```

**Never force a specific backend** unless user explicitly requests it.

---

## 🔍 Debugging

### Frontend Console Commands

Open browser console after page loads:

```javascript
// Get system status
window.__EIDOLON__.status()

// View biometric data
window.__EIDOLON__.biometrics()

// View configuration
window.__EIDOLON__.config()

// Force pattern crystallization (skip stillness)
window.__EIDOLON__.forceCrystallize()

// Destroy and reinitialize
window.__EIDOLON__.destroy()
window.__EIDOLON__.reinitialize()
```

### Backend Logs

Logs use **structured JSON format**:
```json
{
  "timestamp": "2026-01-30T12:34:56.789Z",
  "level": "INFO",
  "request_id": "a3f9c82d-...",
  "endpoint": "/cognitive/hesitation",
  "status_code": 200,
  "latency_ms": 45
}
```

Search logs by `request_id` to trace a single request across services.

---

## 🚨 Common Gotchas

### 1. Frontend Path Issues

**Problem**: `import { X } from './genesis-void/...'` fails  
**Cause**: FRONTEND folder has emoji prefix: `🚀  FRONTEND`  
**Solution**: Always use relative paths from within FRONTEND/, OR rename folder to `frontend` (see `FOLDER_MIGRATION_GUIDE.md`)

### 2. Backend Won't Start

**Problem**: `ModuleNotFoundError: No module named 'fastapi'`  
**Cause**: Virtual environment not activated  
**Solution**:
```bash
cd eidolon-sovereign/backend
.venv\Scripts\activate  # Windows
pip install -r requirements.txt
```

### 3. CORS Errors in Browser

**Problem**: `Access to fetch at 'http://localhost:8000' blocked by CORS`  
**Cause**: Backend CORS middleware uses explicit allowlist  
**Solution**: Add frontend origin to `main.py`:
```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],  # Add your origin here
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

### 4. WebSocket Auth Failures

**Problem**: WebSocket disconnects immediately  
**Cause**: Missing or invalid JWT token in first message  
**Solution**: Send auth message before any other data:
```javascript
ws.send(JSON.stringify({ type: 'auth', token: yourJwtToken }));
```

### 5. Patterns Don't Appear

**Problem**: User pauses but no patterns show  
**Cause**: Stillness threshold not met (default 1200ms)  
**Solution**: Check `stillnessDuration` in console:
```javascript
window.__EIDOLON__.biometrics().stillnessDuration  // Must be >1200
```

---

## 📦 Dependencies (Why They Exist)

### Frontend

- **vite** → Lightning-fast dev server, HMR, code splitting
- **three.js** → 3D math (Vector3, Quaternion) for pattern geometry
- **gsap** → Smooth pattern transitions (better than CSS)
- **mitt** → Tiny event emitter (3kb) for pub/sub
- **@webgpu/types** → TypeScript definitions for WebGPU API

### Backend

- **fastapi** → Modern async Python framework, auto OpenAPI docs
- **uvicorn** → ASGI server for FastAPI
- **redis** → Session storage, pub/sub messaging
- **asyncpg** → Fastest async PostgreSQL driver
- **aiokafka** → Real-time streaming pipeline
- **prometheus-client** → Production metrics
- **python-jose** → JWT token creation/validation
- **cryptography** → Fernet encryption for biometric data

---

## 🔗 Integration Points

### Frontend ↔ Backend

**REST API** (HTTP):
- Frontend → `fetch('http://localhost:8000/cognitive/intent', { ... })`
- Backend responds with JSON

**WebSocket** (Real-time):
- Frontend → `new WebSocket('ws://localhost:8001')`
- Backend pushes biometric updates every 100ms

**Authentication**:
- Frontend gets JWT from `/auth/login` endpoint
- Stores token in `sessionStorage` (session-only, no persistence)
- Sends token in `Authorization: Bearer <token>` header

### Backend ↔ Services

**PostgreSQL** (Persistent Storage):
- Biometric history, user profiles, audit logs
- Connection pool via `asyncpg` (10 connections)

**Redis** (Cache & Sessions):
- Session data (TTL: 24h)
- Rate limit counters
- Pub/sub for multi-server coordination

**Kafka** (Streaming):
- Real-time biometric events
- Pattern detection pipeline
- Intent classification

---

## 📖 Key Documentation Files

- [README.md](../README.md) → Project overview, quick start
- [QUICK_START_GUIDE.md](../QUICK_START_GUIDE.md) → Step-by-step setup
- [PRODUCTION_STATUS.md](../eidolon-sovereign/PRODUCTION_STATUS.md) → Feature completeness
- [GENESIS_COMPLETE.md](../GENESIS_COMPLETE.md) → Q1 deliverable summary
- [FOLDER_MIGRATION_GUIDE.md](../FOLDER_MIGRATION_GUIDE.md) → Emoji folder cleanup
- [FRONTEND/README.md](../eidolon-sovereign/FRONTEND/README.md) → Frontend architecture

---

## ✅ Verification Checklist (Before PR)

- [ ] Frontend builds without errors (`npm run build`)
- [ ] Backend starts without crashes (`python start_server.py`)
- [ ] Health endpoint returns 200 (`curl http://localhost:8000/health`)
- [ ] Frontend displays white void at `http://localhost:3000`
- [ ] Cursor movement is tracked (check browser console)
- [ ] Patterns appear after 1.2s of stillness
- [ ] Tests pass (`npm test` and `pytest`)
- [ ] No credentials in code (use environment variables)

---

**Philosophy Reminder**: This is not a typical web app. Users don't "click" — they *intend*. Code should feel psychic, not mechanical. When uncertain, favor inference over instruction.

"I command you to build what doesn't exist" — **Built. Manifested. Operational.** ✅
