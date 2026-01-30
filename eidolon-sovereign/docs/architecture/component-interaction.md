# EIDOLON Sovereign - Component Interaction Guide

This document details how components interact within the EIDOLON system.

---

## Frontend Component Interactions

### System Initialization Sequence

```
┌────────────────┐
│     main.js    │
│  (Entry Point) │
└───────┬────────┘
        │ 1. Initialize
        ▼
┌────────────────────────┐
│  GenesisVoidController │
│    (Orchestrator)      │
└───────┬────────────────┘
        │ 2. Create engines
        ├──────────────────────────────────────┐
        │                                      │
        ▼                                      ▼
┌──────────────────┐              ┌───────────────────────┐
│ GhostTrackingCore │              │ GPUAccelerationOrch   │
│   (Biometrics)   │              │    (Compute)          │
└────────┬─────────┘              └───────────┬───────────┘
         │                                    │
         │ 3. Register                        │ 3. Detect backend
         │    listeners                       │    (WebGPU/WebGL/CPU)
         │                                    │
         └──────────────┬─────────────────────┘
                        │
                        ▼
        ┌───────────────────────────┐
        │ PatternCrystallization    │
        │ Orchestrator (Patterns)   │
        └───────────────────────────┘
```

### Real-Time Event Flow

```
User Input                    Event Bus                     Components
────────────                  ─────────                     ──────────

Mouse Move ──────────────────> cursor:move ───────────────> GhostTrackingCore
                                  │
                                  └──────────────────────> BiometricAggregator
                                                               │
                                                               ▼
                              biometric:update <────────── Calculate velocity,
                                  │                        acceleration
                                  │
                                  └──────────────────────> HesitationAlgorithm
                                                               │
                                                               ▼
                              hesitation:detected <─────── Detect micro-pauses
                                  │
                                  │
                                  ▼
                              ┌─────────────────────────────────────┐
                              │         Decision Point              │
                              │  Is stillness > 1.2 seconds?        │
                              └─────────────────────────────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    │ No                        │ Yes
                    ▼                           ▼
             Continue tracking          stillness:detected
                                              │
                                              └──────────> PatternCrystallization
                                                                │
                                                                ▼
                              pattern:nucleating <────────── Start nucleation
                                  │
                                  └──────────────────────> GPU Orchestrator
                                                                │
                                                                ▼
                                                          Run compute shaders
                                                                │
                              pattern:progress <───────────────┘
                                  │
                                  └──────────────────────> Renderer
```

### Pattern Crystallization State Machine

```
                              ┌─────────────────┐
                              │    LISTENING    │◄────────────────────────┐
                              │   (No stillness)│                         │
                              └────────┬────────┘                         │
                                       │                                  │
                                       │ stillness > 1200ms               │
                                       ▼                                  │
                              ┌─────────────────┐                         │
                              │   NUCLEATING    │                         │
                              │   (0-20%)       │                         │
                              └────────┬────────┘                         │
                                       │                                  │
                                       │ progress > 20%                   │
                                       ▼                                  │
                              ┌─────────────────┐                         │
                              │    GROWING      │───────────────────────┐ │
                              │   (20-60%)      │       movement        │ │
                              └────────┬────────┘       detected        │ │
                                       │                    │           │ │
                                       │ progress > 60%     │           │ │
                                       ▼                    │           │ │
                              ┌─────────────────┐           │           │ │
                              │  STABILIZING    │───────────┤           │ │
                              │   (60-90%)      │           │           │ │
                              └────────┬────────┘           │           │ │
                                       │                    │           │ │
                                       │ progress > 90%     │           │ │
                                       ▼                    │           │ │
                              ┌─────────────────┐           │           │ │
                              │   MANIFESTED    │───────────┤           │ │
                              │   (90-100%)     │           │           │ │
                              └────────┬────────┘           │           │ │
                                       │                    │           │ │
                                       │ movement           ▼           │ │
                                       │               ┌─────────────┐  │ │
                                       └──────────────>│  DISSOLVING │──┘ │
                                                       └──────┬──────┘    │
                                                              │           │
                                                              │ complete  │
                                                              └───────────┘
```

---

## Backend Component Interactions

### Request Processing Pipeline

```
Incoming Request
      │
      ▼
┌─────────────────────────────────────────────────────────────────┐
│                        MIDDLEWARE STACK                          │
│                                                                 │
│  ┌───────────┐   ┌───────────┐   ┌───────────┐   ┌───────────┐ │
│  │   CORS    │──>│   Rate    │──>│   Auth    │──>│  Logging  │ │
│  │           │   │  Limiter  │   │  (JWT)    │   │           │ │
│  └───────────┘   └───────────┘   └───────────┘   └───────────┘ │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────────────────────────────────┐
│                         ROUTE HANDLERS                           │
│                                                                 │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────────────┐ │
│  │  /health     │ │  /cognitive  │ │       /biometric         │ │
│  │  /status     │ │  /pattern    │ │       /admin             │ │
│  └──────────────┘ └──────────────┘ └──────────────────────────┘ │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────────────────────────────────┐
│                       SERVICE LAYER                              │
│                                                                 │
│  ┌──────────────────┐  ┌────────────────┐  ┌─────────────────┐ │
│  │ CognitiveService │  │ PatternService │  │ BiometricService│ │
│  │                  │  │                │  │                 │ │
│  │ - analyzeState() │  │ - generate()   │  │ - aggregate()   │ │
│  │ - inferIntent()  │  │ - store()      │  │ - validate()    │ │
│  │ - predictNext()  │  │ - retrieve()   │  │ - anonymize()   │ │
│  └──────────────────┘  └────────────────┘  └─────────────────┘ │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────────────────────────────────┐
│                        DATA LAYER                                │
│                                                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌───────────┐  ┌──────────┐ │
│  │ PostgreSQL  │  │   Redis     │  │   Kafka   │  │Elastic   │ │
│  │             │  │             │  │           │  │Search    │ │
│  └─────────────┘  └─────────────┘  └───────────┘  └──────────┘ │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### WebSocket Connection Lifecycle

```
Client                          Server                      Services
──────                          ──────                      ────────

  │                               │                            │
  │ 1. Connect                    │                            │
  │──────────────────────────────>│                            │
  │                               │                            │
  │                               │ 2. Create connection       │
  │                               │    object                  │
  │                               │                            │
  │ 3. Send auth message          │                            │
  │──────────────────────────────>│                            │
  │                               │                            │
  │                               │ 4. Validate JWT            │
  │                               │───────────────────────────>│
  │                               │                            │
  │                               │ 5. Token valid             │
  │                               │<───────────────────────────│
  │                               │                            │
  │ 6. Auth success               │                            │
  │<──────────────────────────────│                            │
  │                               │                            │
  │ 7. Register in pool           │                            │
  │                               │────────────────────────────│
  │                               │                            │
  │                               │ 8. Start heartbeat         │
  │                               │    timer (30s)             │
  │                               │                            │
  │                  ┌────────────┴────────────┐               │
  │                  │    CONNECTION ACTIVE    │               │
  │                  └────────────┬────────────┘               │
  │                               │                            │
  │ 9. biometric_batch            │                            │
  │──────────────────────────────>│                            │
  │                               │                            │
  │                               │ 10. Process biometrics     │
  │                               │───────────────────────────>│
  │                               │                            │
  │                               │ 11. Cognitive analysis     │
  │                               │<───────────────────────────│
  │                               │                            │
  │ 12. cognitive_state           │                            │
  │<──────────────────────────────│                            │
  │                               │                            │
  │ 13. heartbeat (every 30s)     │                            │
  │<──────────────────────────────│                            │
  │                               │                            │
```

### Data Flow: Biometric to Pattern

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         BIOMETRIC INGESTION                              │
└─────────────────────────────────────────────────────────────────────────┘

  Client                   API                    Stream                Data
────────                ──────────              ──────────            ────────

Biometric ─────────> POST /biometric ─────────> Kafka Topic ─────────> TimescaleDB
 Batch                    │                    biometric.raw            (persist)
                          │                         │
                          │                         │
                          ▼                         ▼
                    Validate &               Stream Processor
                    Anonymize                      │
                          │                        │
                          │               ┌────────┴────────┐
                          │               │                 │
                          │               ▼                 ▼
                          │         Cognitive           Pattern
                          │          Engine             Matcher
                          │               │                 │
                          │               │                 │
                          ▼               ▼                 ▼
                    Redis Cache      Intent              Pattern
                    (session)       Detection           Suggestion
                                         │                 │
                                         │                 │
                                         └────────┬────────┘
                                                  │
                                                  ▼
                                        ┌─────────────────┐
                                        │    Response     │
                                        │                 │
                                        │ - Cognitive     │
                                        │   state         │
                                        │ - Pattern       │
                                        │   suggestion    │
                                        │ - Intent        │
                                        │   confidence    │
                                        └─────────────────┘
                                                  │
                                                  ▼
                                           WebSocket Push
                                           to Client
```

---

## Cross-Cutting Concerns

### Error Propagation

```
┌───────────────────────────────────────────────────────────────┐
│                    ERROR HANDLING FLOW                         │
└───────────────────────────────────────────────────────────────┘

  Component Error                Middleware                Response
  ───────────────               ──────────               ────────────

  ┌─────────────┐
  │ Validation  │
  │   Error     │─────────────────┐
  └─────────────┘                 │
                                  │
  ┌─────────────┐                 │
  │    Auth     │                 │
  │   Error     │─────────────────┤
  └─────────────┘                 │
                                  ▼
  ┌─────────────┐         ┌──────────────┐         ┌──────────────┐
  │   Service   │         │    Error     │         │   Standard   │
  │   Error     │────────>│   Handler    │────────>│   Response   │
  └─────────────┘         │              │         │              │
                          │ - Log error  │         │ { error:     │
  ┌─────────────┐         │ - Categorize │         │   code,      │
  │  Database   │         │ - Sanitize   │         │   message,   │
  │   Error     │────────>│ - Track      │         │   details }  │
  └─────────────┘         └──────────────┘         └──────────────┘
                                  │
                                  │
                                  ▼
                          ┌──────────────┐
                          │   Sentry     │
                          │  (if severe) │
                          └──────────────┘
```

### Caching Strategy

```
┌───────────────────────────────────────────────────────────────┐
│                     CACHE HIERARCHY                            │
└───────────────────────────────────────────────────────────────┘

     Request arrives
           │
           ▼
    ┌─────────────┐
    │  L1: Local  │◄──── Browser localStorage (patterns)
    │   Cache     │       TTL: 1 hour
    └──────┬──────┘
           │ Miss
           ▼
    ┌─────────────┐
    │  L2: Redis  │◄──── Distributed cache (sessions)
    │   Cache     │       TTL: 5 minutes
    └──────┬──────┘
           │ Miss
           ▼
    ┌─────────────┐
    │  L3: Query  │◄──── Database query cache
    │   Cache     │       TTL: 1 minute
    └──────┬──────┘
           │ Miss
           ▼
    ┌─────────────┐
    │  Database   │◄──── PostgreSQL/Elasticsearch
    │   Query     │
    └──────┬──────┘
           │
           ▼
    Populate all caches on return
```

### Metrics Collection

```
┌───────────────────────────────────────────────────────────────┐
│                   OBSERVABILITY PIPELINE                       │
└───────────────────────────────────────────────────────────────┘

 Application                 Collectors               Storage/Viz
 ───────────                ──────────               ──────────────

┌────────────┐
│  Frontend  │─────────────────────────────────────────────────────┐
│            │                                                     │
│ - FPS      │                                                     │
│ - Latency  │                                                     │
│ - Errors   │                                                     │
└────────────┘                                                     │
                                                                   │
┌────────────┐         ┌─────────────┐         ┌─────────────┐    │
│  Backend   │────────>│ Prometheus  │────────>│   Grafana   │<───┘
│            │         │             │         │             │
│ - Request  │         │ - Scrape    │         │ - Dashboard │
│   count    │         │   every 15s │         │ - Alerts    │
│ - Latency  │         │ - Store     │         │ - Queries   │
│ - GPU util │         │   30 days   │         │             │
└────────────┘         └─────────────┘         └─────────────┘
       │                                              ▲
       │                                              │
       ▼                                              │
┌────────────┐                                        │
│  Sentry    │────────────────────────────────────────┘
│            │
│ - Errors   │
│ - Traces   │
│ - Releases │
└────────────┘
```

---

## Integration Points

### Frontend ↔ Backend

| Protocol | Use Case | Endpoint |
|----------|----------|----------|
| HTTP | Status checks | GET /health |
| HTTP | Batch biometrics | POST /biometric/batch |
| HTTP | Pattern queries | GET /pattern/{id} |
| WebSocket | Real-time streaming | /ws/cognitive |

### Backend ↔ Data Stores

| Service | Driver | Pool Size | Timeout |
|---------|--------|-----------|---------|
| PostgreSQL | asyncpg | 20 | 5s |
| Redis | redis-py | 50 | 2s |
| Kafka | aiokafka | 10 | 10s |
| Elasticsearch | elasticsearch-py | 10 | 5s |

### External Integrations

| Service | Purpose | Auth |
|---------|---------|------|
| Sentry | Error tracking | DSN |
| Prometheus | Metrics | None (internal) |
| S3/GCS | Backups | IAM credentials |

---

## Sequence Diagrams

### Full Session Lifecycle

```
User        Browser       Frontend        Backend        Database
 │            │             │               │               │
 │  Visit     │             │               │               │
 │───────────>│             │               │               │
 │            │             │               │               │
 │            │ Load app    │               │               │
 │            │────────────>│               │               │
 │            │             │               │               │
 │            │             │ GET /health   │               │
 │            │             │──────────────>│               │
 │            │             │               │               │
 │            │             │ 200 OK        │               │
 │            │             │<──────────────│               │
 │            │             │               │               │
 │            │ Initialize  │               │               │
 │            │<────────────│               │               │
 │            │             │               │               │
 │            │ WS Connect  │               │               │
 │            │────────────>│               │               │
 │            │             │               │               │
 │            │             │ WS Connect    │               │
 │            │             │──────────────>│               │
 │            │             │               │               │
 │            │             │ Auth          │               │
 │            │             │<─────────────>│               │
 │            │             │               │               │
 │  Move      │             │               │               │
 │  cursor    │             │               │               │
 │───────────>│             │               │               │
 │            │             │               │               │
 │            │ mousemove   │               │               │
 │            │────────────>│               │               │
 │            │             │               │               │
 │            │             │ Track         │               │
 │            │             │ biometrics    │               │
 │            │             │               │               │
 │            │             │ WS: batch     │               │
 │            │             │──────────────>│               │
 │            │             │               │               │
 │            │             │               │ Store         │
 │            │             │               │──────────────>│
 │            │             │               │               │
 │            │             │ WS: state     │               │
 │            │             │<──────────────│               │
 │            │             │               │               │
 │  Still     │             │               │               │
 │───────────>│             │               │               │
 │ (1.2s)     │             │               │               │
 │            │             │               │               │
 │            │             │ Detect        │               │
 │            │             │ stillness     │               │
 │            │             │               │               │
 │            │             │ WS: stillness │               │
 │            │             │──────────────>│               │
 │            │             │               │               │
 │            │             │ WS: pattern   │               │
 │            │             │<──────────────│               │
 │            │             │               │               │
 │            │             │ Render        │               │
 │            │             │ pattern       │               │
 │            │             │               │               │
 │            │ Pattern     │               │               │
 │            │<────────────│               │               │
 │            │             │               │               │
 │ See        │             │               │               │
 │ pattern    │             │               │               │
 │<───────────│             │               │               │
 │            │             │               │               │
```
