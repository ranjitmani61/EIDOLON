# EIDOLON SOVEREIGN - Performance Degradation Runbook

## Overview

This runbook covers diagnosis and remediation of performance issues affecting the EIDOLON platform. Use this guide when experiencing slow response times, high latency, or degraded user experience.

---

## 1. Quick Diagnosis Checklist

### Symptoms Matrix

| Symptom | Likely Cause | Quick Check |
|---------|--------------|-------------|
| All requests slow | Database/Redis | Check DB connections |
| Pattern crystallization slow | GPU/WebGPU | Check GPU metrics |
| WebSocket lag | Network/Backend pods | Check pod resources |
| Intermittent timeouts | DNS/Load balancer | Check health checks |
| High p99, normal p50 | Garbage collection | Check JVM/Python memory |
| Geographic-specific | CDN/Regional | Check regional metrics |

### Initial Triage (First 5 Minutes)

```bash
#!/bin/bash
# QUICK PERFORMANCE TRIAGE

echo "=== EIDOLON Performance Triage ==="
echo "Timestamp: $(date -u)"

# 1. Check overall service health
echo -e "\n--- Service Health ---"
kubectl get pods -n production -o wide | grep -E "(neural|frontend)"

# 2. Check resource usage
echo -e "\n--- Resource Usage ---"
kubectl top pods -n production --sort-by=cpu | head -10

# 3. Check recent error rates
echo -e "\n--- Error Rates (last 5 min) ---"
curl -s "http://prometheus:9090/api/v1/query?query=rate(http_requests_total{status=~\"5..\"}[5m])" | jq '.data.result'

# 4. Check latency
echo -e "\n--- P95 Latency ---"
curl -s "http://prometheus:9090/api/v1/query?query=histogram_quantile(0.95,rate(http_request_duration_seconds_bucket[5m]))" | jq '.data.result'

# 5. Check database connections
echo -e "\n--- Database Connections ---"
kubectl exec -n production deployment/neural-processor -- \
    python -c "import asyncpg; print(asyncpg.connect('postgresql://...').get_settings())" 2>/dev/null || echo "DB check failed"

# 6. Check Redis
echo -e "\n--- Redis Status ---"
kubectl exec -n production deployment/redis-master -- redis-cli info | grep -E "(connected_clients|used_memory|instantaneous)"
```

---

## 2. API Latency Issues

### 2.1 Diagnosis

```bash
# Check API response times by endpoint
curl -s "http://prometheus:9090/api/v1/query?query=histogram_quantile(0.95,rate(http_request_duration_seconds_bucket{handler!=\"\"}[5m]))" | \
    jq -r '.data.result[] | "\(.metric.handler): \(.value[1])s"' | sort -t: -k2 -rn

# Check slow queries in logs
kubectl logs -n production deployment/neural-processor --since=10m | \
    grep -E "slow_query|duration.*[0-9]{4,}ms" | tail -20

# Check request queue depth
curl -s "http://prometheus:9090/api/v1/query?query=neural_processor_request_queue_size"
```

### 2.2 Common Causes and Fixes

#### Database Connection Pool Exhaustion

**Symptoms:**
- Connection timeouts
- "too many connections" errors
- Requests queuing

**Diagnosis:**
```sql
-- Check active connections
SELECT count(*), state, wait_event_type 
FROM pg_stat_activity 
WHERE datname = 'eidolon'
GROUP BY state, wait_event_type;

-- Check connection age
SELECT pid, now() - backend_start as connection_age, state, query
FROM pg_stat_activity
WHERE datname = 'eidolon'
ORDER BY connection_age DESC
LIMIT 10;

-- Check for blocked queries
SELECT blocked_locks.pid AS blocked_pid,
       blocking_locks.pid AS blocking_pid,
       blocked_activity.query AS blocked_query
FROM pg_locks blocked_locks
JOIN pg_stat_activity blocked_activity ON blocked_locks.pid = blocked_activity.pid
JOIN pg_locks blocking_locks ON blocking_locks.locktype = blocked_locks.locktype
WHERE NOT blocked_locks.granted;
```

**Fix:**
```bash
# Increase pool size (temporary)
kubectl set env deployment/neural-processor DATABASE_POOL_SIZE=50

# Restart stuck connections
kubectl exec -n production deployment/neural-processor -- \
    python -c "
import asyncpg
import asyncio

async def reset_pool():
    pool = await asyncpg.create_pool('postgresql://...', min_size=5, max_size=50)
    await pool.close()
    print('Pool reset complete')

asyncio.run(reset_pool())
"

# Scale backend to distribute load
kubectl scale deployment/neural-processor --replicas=6
```

#### Redis Memory Pressure

**Symptoms:**
- Cache misses increasing
- Eviction warnings
- Session timeouts

**Diagnosis:**
```bash
# Check memory usage
kubectl exec -n production deployment/redis-master -- redis-cli info memory

# Check eviction policy
kubectl exec -n production deployment/redis-master -- redis-cli config get maxmemory-policy

# Check hot keys
kubectl exec -n production deployment/redis-master -- redis-cli --hotkeys
```

**Fix:**
```bash
# Increase memory limit
kubectl patch deployment redis-master -p '{"spec":{"template":{"spec":{"containers":[{"name":"redis","resources":{"limits":{"memory":"8Gi"}}}]}}}}'

# Clear non-essential caches
kubectl exec -n production deployment/redis-master -- redis-cli FLUSHDB ASYNC

# Enable LRU eviction
kubectl exec -n production deployment/redis-master -- redis-cli config set maxmemory-policy allkeys-lru
```

---

## 3. GPU/Neural Processing Issues

### 3.1 Diagnosis

```bash
# Check GPU utilization
kubectl exec -n production deployment/neural-processor -- nvidia-smi --query-gpu=utilization.gpu,utilization.memory,memory.used,memory.total --format=csv

# Check CUDA errors in logs
kubectl logs -n production deployment/neural-processor --since=10m | grep -iE "(cuda|gpu|tensor|out of memory)"

# Check inference latency
curl -s "http://prometheus:9090/api/v1/query?query=neural_inference_duration_seconds{quantile=\"0.95\"}"
```

### 3.2 Common Causes and Fixes

#### GPU Memory Exhaustion

**Symptoms:**
- CUDA out of memory errors
- Inference failures
- Model loading failures

**Fix:**
```python
#!/usr/bin/env python3
"""
GPU memory management for EIDOLON neural processor.
"""

import torch
import gc

def clear_gpu_memory():
    """Aggressively clear GPU memory."""
    # Clear PyTorch cache
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
        torch.cuda.synchronize()
    
    # Force garbage collection
    gc.collect()
    
    # Log memory status
    if torch.cuda.is_available():
        allocated = torch.cuda.memory_allocated() / 1024**3
        reserved = torch.cuda.memory_reserved() / 1024**3
        print(f"GPU Memory - Allocated: {allocated:.2f}GB, Reserved: {reserved:.2f}GB")

def optimize_batch_size(current_batch: int, target_memory_pct: float = 0.8) -> int:
    """Dynamically adjust batch size based on available GPU memory."""
    if not torch.cuda.is_available():
        return current_batch
    
    total_memory = torch.cuda.get_device_properties(0).total_memory
    allocated = torch.cuda.memory_allocated()
    available = total_memory - allocated
    
    # Calculate optimal batch size
    memory_per_sample = allocated / max(current_batch, 1)
    target_memory = total_memory * target_memory_pct
    optimal_batch = int(target_memory / memory_per_sample) if memory_per_sample > 0 else current_batch
    
    return max(1, min(optimal_batch, current_batch * 2))  # Don't increase too quickly
```

```bash
# Restart with memory optimization
kubectl set env deployment/neural-processor \
    PYTORCH_CUDA_ALLOC_CONF=max_split_size_mb:512 \
    CUDA_MEMORY_FRACTION=0.8

# Rolling restart to clear GPU memory
kubectl rollout restart deployment/neural-processor
```

#### Model Loading Slow

**Fix:**
```bash
# Enable model caching
kubectl set env deployment/neural-processor \
    MODEL_CACHE_PATH=/models/cache \
    ENABLE_MODEL_WARMUP=true

# Pre-warm models on startup
kubectl exec -n production deployment/neural-processor -- \
    python -c "from neural_core import warmup_models; warmup_models()"
```

---

## 4. WebSocket Performance

### 4.1 Diagnosis

```bash
# Check WebSocket connection count
curl -s "http://prometheus:9090/api/v1/query?query=websocket_connections_active"

# Check message backlog
curl -s "http://prometheus:9090/api/v1/query?query=websocket_message_queue_size"

# Check connection errors
kubectl logs -n production deployment/websocket-server --since=10m | grep -iE "(error|disconnect|timeout)"
```

### 4.2 Common Causes and Fixes

#### Connection Saturation

**Symptoms:**
- New connections rejected
- High CPU on WebSocket pods
- Message delivery delays

**Fix:**
```bash
# Scale WebSocket servers
kubectl scale deployment/websocket-server --replicas=8

# Adjust connection limits
kubectl set env deployment/websocket-server \
    MAX_CONNECTIONS_PER_POD=5000 \
    CONNECTION_TIMEOUT_SECONDS=30

# Enable connection pooling
kubectl set env deployment/websocket-server \
    ENABLE_CONNECTION_POOLING=true \
    POOL_SIZE=100
```

#### Message Backpressure

**Fix:**
```python
#!/usr/bin/env python3
"""
WebSocket backpressure management.
"""

import asyncio
from collections import deque

class BackpressureManager:
    def __init__(self, max_queue_size: int = 1000, drop_policy: str = "oldest"):
        self.queue = deque(maxlen=max_queue_size)
        self.drop_policy = drop_policy
        self.dropped_count = 0
    
    async def enqueue(self, message: dict) -> bool:
        """Add message with backpressure handling."""
        if len(self.queue) >= self.queue.maxlen:
            if self.drop_policy == "oldest":
                self.queue.popleft()
            elif self.drop_policy == "newest":
                self.dropped_count += 1
                return False
            self.dropped_count += 1
        
        self.queue.append(message)
        return True
    
    async def process_batch(self, batch_size: int = 100) -> list:
        """Process messages in batches for efficiency."""
        batch = []
        for _ in range(min(batch_size, len(self.queue))):
            if self.queue:
                batch.append(self.queue.popleft())
        return batch
```

---

## 5. Frontend Performance

### 5.1 Diagnosis

```bash
# Check CDN hit rates
curl -s "https://api.cloudflare.com/..." | jq '.result.requests.cached'

# Check bundle sizes
ls -la dist/assets/*.js | awk '{print $5, $9}'

# Check client-side errors (from Sentry)
curl -s "https://sentry.io/api/..." | jq '.events | length'
```

### 5.2 Common Causes and Fixes

#### Large Bundle Size

**Fix:**
```javascript
// vite.config.js optimization
export default {
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor': ['three', 'gsap'],
          'patterns': ['./src/genesis-void/cognitive-engines/pattern-crystallization-orchestrator.js'],
          'gpu': ['./src/genesis-void/cognitive-engines/gpu-acceleration-orchestrator.js']
        }
      }
    },
    chunkSizeWarningLimit: 500,
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true
      }
    }
  }
};
```

#### WebGPU/WebGL Fallback Issues

**Fix:**
```javascript
// Force fallback for problematic browsers
const forceWebGLFallback = () => {
  const problematicUA = /Firefox\/[0-9]+/.test(navigator.userAgent);
  const lowMemory = navigator.deviceMemory && navigator.deviceMemory < 4;
  
  if (problematicUA || lowMemory) {
    window.__EIDOLON_FORCE_WEBGL__ = true;
  }
};
```

---

## 6. Database Performance

### 6.1 Diagnosis

```sql
-- Top slow queries
SELECT query, calls, mean_time, total_time
FROM pg_stat_statements
ORDER BY mean_time DESC
LIMIT 10;

-- Table bloat
SELECT schemaname, tablename, 
       pg_size_pretty(pg_total_relation_size(schemaname || '.' || tablename)) as total_size,
       n_dead_tup as dead_tuples
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC
LIMIT 10;

-- Missing indexes
SELECT schemaname, tablename, indexrelname, idx_scan, idx_tup_read, idx_tup_fetch
FROM pg_stat_user_indexes
WHERE idx_scan = 0
AND schemaname NOT IN ('pg_catalog', 'information_schema');

-- Lock contention
SELECT pid, mode, locktype, relation::regclass, granted, query
FROM pg_locks l
JOIN pg_stat_activity a ON l.pid = a.pid
WHERE NOT granted;
```

### 6.2 Common Fixes

```sql
-- Add missing indexes
CREATE INDEX CONCURRENTLY idx_biometrics_user_timestamp 
ON biometric_data (user_id, created_at DESC);

CREATE INDEX CONCURRENTLY idx_patterns_type_created 
ON pattern_history (pattern_type, created_at DESC);

-- Vacuum and analyze
VACUUM (VERBOSE, ANALYZE) biometric_data;
VACUUM (VERBOSE, ANALYZE) pattern_history;

-- Reindex bloated indexes
REINDEX INDEX CONCURRENTLY idx_users_email;

-- Kill long-running queries
SELECT pg_terminate_backend(pid) 
FROM pg_stat_activity 
WHERE state = 'active' 
AND query_start < NOW() - INTERVAL '5 minutes'
AND query NOT LIKE '%pg_stat%';
```

---

## 7. Auto-Scaling Triggers

### 7.1 Horizontal Pod Autoscaler Config

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: neural-processor-hpa
  namespace: production
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: neural-processor
  minReplicas: 3
  maxReplicas: 20
  metrics:
  # CPU-based scaling
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  # Memory-based scaling
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
  # Custom metrics - request latency
  - type: Pods
    pods:
      metric:
        name: http_request_duration_seconds_p95
      target:
        type: AverageValue
        averageValue: "200m"  # 200ms target
  # Custom metrics - queue depth
  - type: Pods
    pods:
      metric:
        name: request_queue_depth
      target:
        type: AverageValue
        averageValue: "50"
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 60
      policies:
      - type: Pods
        value: 2
        periodSeconds: 60
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
      - type: Pods
        value: 1
        periodSeconds: 120
```

### 7.2 Emergency Scaling

```bash
#!/bin/bash
# EMERGENCY SCALE-UP SCRIPT

echo "🚨 Emergency scaling initiated"

# 1. Scale all services
kubectl scale deployment/neural-processor --replicas=10
kubectl scale deployment/websocket-server --replicas=8
kubectl scale deployment/frontend --replicas=10

# 2. Disable non-essential features
kubectl set env deployment/neural-processor \
    ENABLE_DETAILED_LOGGING=false \
    ENABLE_PROFILING=false \
    ENABLE_TRACING=false

# 3. Enable aggressive caching
kubectl set env deployment/neural-processor \
    CACHE_TTL_SECONDS=3600 \
    ENABLE_RESPONSE_CACHING=true

# 4. Notify team
curl -X POST "$SLACK_WEBHOOK" \
    -H "Content-type: application/json" \
    -d '{"text":"🚨 Emergency scaling activated - all services scaled up"}'

echo "Emergency scaling complete"
```

---

## 8. Performance Monitoring Queries

### Grafana Dashboard Queries

```promql
# API Latency P95
histogram_quantile(0.95, rate(http_request_duration_seconds_bucket{job="neural-processor"}[5m]))

# Request Rate
rate(http_requests_total{job="neural-processor"}[5m])

# Error Rate
rate(http_requests_total{job="neural-processor",status=~"5.."}[5m]) / rate(http_requests_total{job="neural-processor"}[5m])

# GPU Memory Usage
nvidia_gpu_memory_used_bytes / nvidia_gpu_memory_total_bytes

# Database Connection Pool
pg_stat_activity_count{datname="eidolon"} / pg_settings_max_connections

# Redis Memory
redis_memory_used_bytes / redis_memory_max_bytes

# Pattern Crystallization Latency
histogram_quantile(0.95, rate(pattern_crystallization_duration_seconds_bucket[5m]))
```

---

## 9. Escalation Criteria

| Condition | Action |
|-----------|--------|
| P95 latency > 500ms for 5 min | Alert on-call |
| Error rate > 1% for 5 min | Page on-call |
| Error rate > 5% for 1 min | SEV2 incident |
| Complete service unavailable | SEV1 incident |
| Database connections > 90% | Alert DBA |
| GPU memory > 95% | Restart pods |
| Message queue > 10,000 | Scale WebSocket |

---

## 10. Post-Incident Checklist

After resolving performance issues:

- [ ] Document root cause
- [ ] Update runbook if needed
- [ ] Adjust alert thresholds if false positive
- [ ] Create ticket for permanent fix
- [ ] Schedule capacity review if scaling limit hit
- [ ] Update load test scenarios
- [ ] Communicate resolution to stakeholders

---

*Last Updated: 2026-01-30*
*Review Cycle: Monthly*
