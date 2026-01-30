# EIDOLON Sovereign - Developer Onboarding Guide

## Welcome to EIDOLON! 🌌

This guide will help you get started with EIDOLON development in under 30 minutes.

---

## Quick Overview

**EIDOLON** is a cognitive interface that responds to user intent before explicit action. Key concepts:

- **Blank Void Interface**: No buttons or menus - pure white canvas
- **Intent Inference**: Predicts user needs from biometric signals
- **Pattern Crystallization**: Abstract patterns emerge from stillness
- **Privacy-First**: All biometric processing happens client-side

### Architecture at a Glance

```
┌─────────────────┐     WebSocket      ┌─────────────────┐
│    Frontend     │◄──────────────────►│     Backend     │
│   (Vite + JS)   │                    │    (FastAPI)    │
│   Port: 3000    │                    │   Port: 8000    │
└─────────────────┘                    └─────────────────┘
        │                                      │
        │ Tracks biometrics                    │ Neural processing
        │ Renders patterns                     │ Data persistence
        │ GPU acceleration                     │ WebSocket relay
        ▼                                      ▼
┌─────────────────┐                    ┌─────────────────┐
│  User Browser   │                    │   PostgreSQL    │
│  WebGPU/WebGL   │                    │   Redis/Kafka   │
└─────────────────┘                    └─────────────────┘
```

---

## Step 1: Clone & Setup (5 minutes)

```bash
# Clone repository
git clone https://github.com/eidolon/eidolon.git
cd eidolon/eidolon-sovereign

# Check Node.js version (need 18+)
node --version

# Check Python version (need 3.11+)
python --version
```

---

## Step 2: Backend Setup (10 minutes)

```bash
# Navigate to backend
cd backend

# Create virtual environment
python -m venv .venv

# Activate (Windows)
.venv\Scripts\activate
# Activate (Mac/Linux)
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Create environment file
cp .env.example .env

# Edit .env file with your settings
# At minimum, set:
# JWT_SECRET=<generate with: openssl rand -base64 32>
```

### Start Backend

```bash
cd neural-processor/api-gateway/fastapi-server
python start_server.py
```

**Verify**: Open http://localhost:8000/docs - you should see Swagger UI.

---

## Step 3: Frontend Setup (5 minutes)

Open a **new terminal**:

```bash
# Navigate to frontend
cd eidolon-sovereign/FRONTEND

# Install dependencies
npm install

# Create environment file (optional)
cp .env.example .env

# Start development server
npm run dev
```

**Verify**: Open http://localhost:3000 - you should see the white void.

---

## Step 4: Test the Experience (5 minutes)

1. Open http://localhost:3000 in Chrome (WebGPU support)
2. Move your cursor around the white void
3. **Stop moving** for 1.2 seconds
4. Watch patterns crystallize from the void
5. Move again - patterns dissolve

### Debug Console

Open browser DevTools (F12) and run:

```javascript
// Check system status
window.__EIDOLON__.status()

// View biometric data
window.__EIDOLON__.biometrics()

// Force pattern crystallization
window.__EIDOLON__.forceCrystallize()
```

---

## Project Structure

```
eidolon-sovereign/
├── FRONTEND/                    # JavaScript frontend
│   ├── src/
│   │   ├── entry-points/
│   │   │   └── main.js         # Application entry
│   │   ├── genesis-void/
│   │   │   ├── genesis-void-controller.js    # Master orchestrator
│   │   │   └── cognitive-engines/
│   │   │       ├── gpu-acceleration-orchestrator.js
│   │   │       ├── pattern-crystallization-orchestrator.js
│   │   │       └── neuro-tracker/
│   │   │           ├── ghost-tracking-core.js
│   │   │           └── hesitation-algorithm.js
│   │   └── utils/
│   └── tests/
│
├── backend/                     # Python backend
│   ├── neural-processor/
│   │   ├── api-gateway/
│   │   │   └── fastapi-server/
│   │   │       ├── main.py     # FastAPI app
│   │   │       ├── routes/     # API endpoints
│   │   │       └── middleware/ # Auth, rate limit
│   │   ├── websocket-server/   # WebSocket handlers
│   │   └── cuda-core/          # GPU processing
│   └── tests/
│
├── infrastructure/              # DevOps
│   ├── docker/
│   ├── kubernetes/
│   └── terraform/
│
└── docs/                        # Documentation
```

---

## Key Concepts

### 1. Genesis Void Controller

The master orchestrator that coordinates all frontend systems:

```javascript
// src/genesis-void/genesis-void-controller.js

class GenesisVoidController {
  constructor() {
    this.gpuOrchestrator = new GPUAccelerationOrchestrator();
    this.patternOrchestrator = new PatternCrystallizationOrchestrator();
    this.ghostTracker = new GhostTrackingCore();
    this.hesitationAlgorithm = new HesitationAlgorithm();
  }
  
  // Handles user input and coordinates responses
  async processFrame(timestamp) {
    const biometrics = this.ghostTracker.getBiometrics();
    const hesitation = this.hesitationAlgorithm.analyze(biometrics);
    
    if (hesitation.isStill) {
      this.patternOrchestrator.crystallize(hesitation.position);
    } else {
      this.patternOrchestrator.dissolve();
    }
  }
}
```

### 2. Pattern Crystallization

Patterns grow through 4 stages:

| Stage | Progress | Duration | Visual |
|-------|----------|----------|--------|
| Nucleation | 0-20% | 400ms | Seeds appear |
| Growth | 20-60% | 800ms | Patterns expand |
| Stabilization | 60-90% | 600ms | Solidify |
| Manifestation | 90-100% | 200ms | Full realization |

### 3. GPU Acceleration

Automatic fallback chain:
1. **WebGPU** (fastest) - Chrome 113+
2. **WebGL** (fallback) - All browsers
3. **CPU** (guaranteed) - Web Workers

```javascript
// Check current backend
window.__EIDOLON__.config().gpuBackend
// "webgpu" | "webgl" | "cpu"
```

### 4. Biometric Signals

The system tracks these signals:

| Signal | Description | Used For |
|--------|-------------|----------|
| Cursor Position | X, Y coordinates | Attention focus |
| Velocity | Speed in px/s | Intent strength |
| Acceleration | Change in speed | Decision moments |
| Stillness | Time without movement | Cognitive focus |
| Hesitation | Micro-pauses | Uncertainty detection |

---

## Common Development Tasks

### Add a New API Endpoint

```python
# backend/neural-processor/api-gateway/fastapi-server/routes/cognitive_endpoints.py

from fastapi import APIRouter, Depends

router = APIRouter(prefix="/api/v1/cognitive", tags=["cognitive"])

@router.post("/analyze")
async def analyze_pattern(
    data: PatternData,
    current_user: User = Depends(get_current_user),
):
    """Analyze a pattern from biometric data."""
    result = await pattern_service.analyze(data)
    return {"status": "success", "analysis": result}
```

### Add a New Pattern Type

```javascript
// src/genesis-void/cognitive-engines/pattern-crystallization-orchestrator.js

// 1. Add pattern generator function
_generateMyPattern(seed, progress, bounds) {
  const pattern = {
    type: 'my-pattern',
    particles: [],
    connections: [],
  };
  
  // Generate particles based on progress (0-1)
  const count = Math.floor(progress * 100);
  for (let i = 0; i < count; i++) {
    pattern.particles.push({
      x: seed.x + Math.random() * 200 - 100,
      y: seed.y + Math.random() * 200 - 100,
      radius: 2 + progress * 3,
      alpha: progress,
    });
  }
  
  return pattern;
}

// 2. Register in PATTERN_TYPES constant
const PATTERN_TYPES = ['quantum', 'voronoi', 'neural', 'fractal', 'my-pattern'];
```

### Add a Test

```python
# backend/tests/unit/test_my_feature.py

import pytest
from eidolon.services.my_service import MyService

class TestMyFeature:
    @pytest.fixture
    def service(self):
        return MyService()
    
    def test_basic_functionality(self, service):
        result = service.process({"key": "value"})
        assert result.status == "success"
    
    @pytest.mark.asyncio
    async def test_async_operation(self, service):
        result = await service.async_process({"key": "value"})
        assert result is not None
```

```javascript
// FRONTEND/tests/unit/my-feature.test.js

import { describe, it, expect, beforeEach } from 'vitest';
import { MyFeature } from '../../src/features/my-feature.js';

describe('MyFeature', () => {
  let feature;
  
  beforeEach(() => {
    feature = new MyFeature();
  });
  
  it('should process data correctly', () => {
    const result = feature.process({ key: 'value' });
    expect(result.status).toBe('success');
  });
});
```

---

## Running Tests

```bash
# Backend tests
cd backend
pytest                          # All tests
pytest tests/unit               # Unit tests only
pytest -v --cov=eidolon        # With coverage

# Frontend tests
cd FRONTEND
npm test                        # All tests
npm run test:unit              # Unit tests
npm run test:e2e               # E2E tests
npm run test:coverage          # With coverage
```

---

## Debugging Tips

### Backend Debugging

```bash
# Run with debug logging
LOG_LEVEL=DEBUG python start_server.py

# Or set in .env
# LOG_LEVEL=DEBUG

# View structured logs
tail -f logs/eidolon.log | jq .
```

### Frontend Debugging

```javascript
// Enable debug mode
localStorage.setItem('EIDOLON_DEBUG', 'true');
location.reload();

// Now see detailed logs in console
// [EIDOLON:GhostTracker] Position: {x: 500, y: 300}
// [EIDOLON:Hesitation] Stillness detected: 1234ms
// [EIDOLON:Pattern] Crystallizing at stage: growth
```

### WebSocket Debugging

```javascript
// Monitor WebSocket traffic
window.__EIDOLON__.ws.debug = true;

// Manual connection test
const ws = new WebSocket('ws://localhost:8000/ws/cognitive');
ws.onmessage = (e) => console.log('Received:', JSON.parse(e.data));
ws.send(JSON.stringify({ type: 'auth', token: 'your-jwt-token' }));
```

---

## Code Style

### Python
- Formatter: Black
- Linter: Ruff
- Type hints required

### JavaScript
- Formatter: Prettier
- Linter: ESLint
- JSDoc required for public APIs

```bash
# Run formatters
npm run format        # Frontend
black .               # Backend
ruff check --fix .    # Backend

# Pre-commit runs automatically
git commit -m "feat: add feature"
# → Runs formatters and linters
```

---

## Getting Help

### Resources

- **Documentation**: `docs/` folder
- **API Reference**: http://localhost:8000/docs
- **Architecture**: [system-overview.md](../architecture/system-overview.md)
- **Code Style**: [code-style-guide.md](./code-style-guide.md)

### Communication

- **Discord**: #dev-help channel
- **GitHub Issues**: For bugs and features
- **Office Hours**: Thursdays 2-3 PM UTC

### Common Issues

**Port already in use:**
```bash
# Find process using port
lsof -i :3000  # Mac/Linux
netstat -ano | findstr :3000  # Windows

# Kill process
kill -9 <PID>  # Mac/Linux
taskkill /PID <PID> /F  # Windows
```

**WebSocket connection failed:**
- Check backend is running on port 8000
- Verify JWT token is valid
- Check CORS settings in backend

**Patterns not appearing:**
- Ensure stillness > 1200ms
- Check browser console for errors
- Verify GPU backend: `window.__EIDOLON__.config().gpuBackend`

---

## Your First Contribution

1. Find an issue labeled `good first issue`
2. Comment "I'd like to work on this"
3. Fork and create a branch: `feature/123-description`
4. Make changes and add tests
5. Run `npm test` and `pytest`
6. Submit a Pull Request

See [contribution-guidelines.md](./contribution-guidelines.md) for details.

---

## Congratulations! 🎉

You're now ready to contribute to EIDOLON. Start with exploring the codebase and picking up a `good first issue`.

**Remember**: EIDOLON doesn't have traditional UI. Users don't click — they *intend*. Code should feel psychic, not mechanical.

> "I command you to build what doesn't exist"

Welcome to the team! 🌌
