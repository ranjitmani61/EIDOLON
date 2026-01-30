# EIDOLON Sovereign - Incident Response Runbook
# =============================================
# Standard operating procedures for production incidents

## Incident Severity Levels

| Severity | Definition | Response Time | Examples |
|----------|------------|---------------|----------|
| **SEV1** | Complete outage, all users affected | 15 minutes | Full system down, data breach |
| **SEV2** | Major degradation, most users affected | 30 minutes | API errors >50%, WebSocket down |
| **SEV3** | Partial degradation, some users affected | 1 hour | Elevated latency, minor feature broken |
| **SEV4** | Minor issue, minimal impact | 4 hours | Cosmetic bugs, documentation errors |

---

## Incident Commander Checklist

### Upon Being Paged

1. [ ] Acknowledge the page within SLA
2. [ ] Join #incident-response Slack channel
3. [ ] Create incident channel: #inc-YYYYMMDD-brief-description
4. [ ] Start incident document from template
5. [ ] Assess severity and adjust if needed
6. [ ] Page additional responders as needed
7. [ ] Begin investigation

### During Incident

1. [ ] Provide status updates every 15 minutes
2. [ ] Document all actions taken
3. [ ] Communicate externally if user-facing
4. [ ] Escalate if not making progress
5. [ ] Consider rollback vs. fix-forward

### After Resolution

1. [ ] Verify full recovery
2. [ ] Update status page
3. [ ] Send all-clear notification
4. [ ] Schedule post-mortem within 48 hours
5. [ ] Update incident document

---

## Common Incident Runbooks

### 1. High API Latency (> 500ms p95)

**Symptoms**: Slow page loads, timeouts, elevated error rates

**Immediate Actions**:
```bash
# Check API pod status
kubectl get pods -n eidolon-prod -l component=backend

# Check pod resource usage
kubectl top pods -n eidolon-prod -l component=backend

# Check for recent deployments
kubectl rollout history deployment/eidolon-backend -n eidolon-prod

# Check database connections
kubectl exec -it $(kubectl get pod -l component=backend -o jsonpath='{.items[0].metadata.name}' -n eidolon-prod) -n eidolon-prod -- \
    psql -c "SELECT count(*) FROM pg_stat_activity WHERE state = 'active';"
```

**Investigation**:
```bash
# Check API logs for errors
kubectl logs -l component=backend -n eidolon-prod --tail=500 | grep -E "(ERROR|WARN|timeout)"

# Check Prometheus metrics
# Query: histogram_quantile(0.95, rate(http_request_duration_seconds_bucket{job="backend"}[5m]))

# Check downstream dependencies
curl -w "@curl-format.txt" -o /dev/null -s http://postgres-service:5432/health
curl -w "@curl-format.txt" -o /dev/null -s http://redis-service:6379/health
```

**Mitigation Options**:
```bash
# Scale up backend pods
kubectl scale deployment eidolon-backend --replicas=6 -n eidolon-prod

# Restart problematic pods
kubectl rollout restart deployment/eidolon-backend -n eidolon-prod

# Rollback if recent deployment
kubectl rollout undo deployment/eidolon-backend -n eidolon-prod

# Enable circuit breaker
kubectl set env deployment/eidolon-backend CIRCUIT_BREAKER_ENABLED=true -n eidolon-prod
```

---

### 2. Database Connection Exhaustion

**Symptoms**: "connection refused" errors, timeouts, slow queries

**Immediate Actions**:
```bash
# Check active connections
psql -h postgres-service -U eidolon -c "
SELECT datname, usename, application_name, state, COUNT(*) 
FROM pg_stat_activity 
GROUP BY datname, usename, application_name, state 
ORDER BY COUNT(*) DESC;"

# Check for long-running queries
psql -h postgres-service -U eidolon -c "
SELECT pid, now() - pg_stat_activity.query_start AS duration, query, state
FROM pg_stat_activity
WHERE state != 'idle' 
AND (now() - pg_stat_activity.query_start) > interval '1 minute'
ORDER BY duration DESC;"
```

**Mitigation**:
```bash
# Kill long-running queries (careful!)
psql -h postgres-service -U eidolon -c "
SELECT pg_terminate_backend(pid) 
FROM pg_stat_activity 
WHERE state = 'active' 
AND (now() - pg_stat_activity.query_start) > interval '10 minutes'
AND query NOT LIKE 'pg_stat_activity%';"

# Restart backend to release connections
kubectl rollout restart deployment/eidolon-backend -n eidolon-prod

# Increase connection pool (temporary)
kubectl set env deployment/eidolon-backend DB_POOL_SIZE=30 -n eidolon-prod
```

---

### 3. Redis Memory Pressure

**Symptoms**: Evictions, slow operations, OOM errors

**Immediate Actions**:
```bash
# Check memory usage
redis-cli -h redis-service INFO memory | grep -E "(used_memory_human|maxmemory_human|mem_fragmentation)"

# Check key count and size
redis-cli -h redis-service INFO keyspace

# Find large keys
redis-cli -h redis-service --bigkeys
```

**Mitigation**:
```bash
# Flush cache (if safe)
redis-cli -h redis-service FLUSHDB ASYNC

# Trigger memory defragmentation
redis-cli -h redis-service CONFIG SET activedefrag yes

# Reduce TTL for session keys
kubectl set env deployment/eidolon-backend SESSION_TTL=1800 -n eidolon-prod
```

---

### 4. WebSocket Connection Drops

**Symptoms**: Users disconnected, real-time features not working

**Immediate Actions**:
```bash
# Check WebSocket pod status
kubectl get pods -n eidolon-prod -l component=websocket

# Check connection count
kubectl exec -it $(kubectl get pod -l component=websocket -o jsonpath='{.items[0].metadata.name}' -n eidolon-prod) -n eidolon-prod -- \
    curl -s localhost:8001/metrics | grep websocket_connections

# Check for OOM kills
kubectl describe pods -l component=websocket -n eidolon-prod | grep -A5 "Last State"
```

**Mitigation**:
```bash
# Scale WebSocket servers
kubectl scale deployment eidolon-websocket --replicas=4 -n eidolon-prod

# Restart with higher memory
kubectl set resources deployment/eidolon-websocket --limits=memory=2Gi -n eidolon-prod

# Check ingress configuration
kubectl describe ingress eidolon-websocket-ingress -n eidolon-prod
```

---

### 5. GPU Neural Processor Failure

**Symptoms**: Pattern generation not working, inference timeouts

**Immediate Actions**:
```bash
# Check GPU pod status
kubectl get pods -n eidolon-prod -l component=neural-processor

# Check GPU availability
kubectl exec -it $(kubectl get pod -l component=neural-processor -o jsonpath='{.items[0].metadata.name}' -n eidolon-prod) -n eidolon-prod -- nvidia-smi

# Check CUDA errors
kubectl logs -l component=neural-processor -n eidolon-prod --tail=200 | grep -i "cuda\|gpu\|memory"
```

**Mitigation**:
```bash
# Restart neural processor
kubectl rollout restart deployment/eidolon-neural -n eidolon-prod

# Fallback to CPU processing (if configured)
kubectl set env deployment/eidolon-backend NEURAL_BACKEND=cpu -n eidolon-prod

# Check GPU node health
kubectl describe node $(kubectl get pods -l component=neural-processor -o jsonpath='{.items[0].spec.nodeName}' -n eidolon-prod)
```

---

### 6. Elasticsearch Cluster Red

**Symptoms**: Search not working, indexing failures

**Immediate Actions**:
```bash
# Check cluster health
curl -s "http://elasticsearch-service:9200/_cluster/health?pretty"

# Check node status
curl -s "http://elasticsearch-service:9200/_cat/nodes?v"

# Check unassigned shards
curl -s "http://elasticsearch-service:9200/_cat/shards?v&h=index,shard,prirep,state,unassigned.reason" | grep UNASSIGNED
```

**Mitigation**:
```bash
# Retry shard allocation
curl -X POST "http://elasticsearch-service:9200/_cluster/reroute?retry_failed=true"

# Reduce replica count temporarily
curl -X PUT "http://elasticsearch-service:9200/eidolon-*/_settings" -H 'Content-Type: application/json' -d'
{
  "index": {
    "number_of_replicas": 0
  }
}'

# Force allocate unassigned primary shards (data loss risk!)
# curl -X POST "http://elasticsearch-service:9200/_cluster/reroute" -H 'Content-Type: application/json' -d'
# {
#   "commands": [{
#     "allocate_stale_primary": {
#       "index": "eidolon-patterns",
#       "shard": 0,
#       "node": "node-1",
#       "accept_data_loss": true
#     }
#   }]
# }'
```

---

### 7. Kafka Consumer Lag

**Symptoms**: Delayed processing, stale data

**Immediate Actions**:
```bash
# Check consumer lag
kafka-consumer-groups.sh --bootstrap-server kafka-service:9092 \
    --group eidolon-stream-processors --describe

# Check broker status
kafka-broker-api-versions.sh --bootstrap-server kafka-service:9092

# Check topic partitions
kafka-topics.sh --bootstrap-server kafka-service:9092 \
    --topic eidolon-biometrics --describe
```

**Mitigation**:
```bash
# Scale stream processors
kubectl scale deployment eidolon-stream-processor --replicas=4 -n eidolon-prod

# Reset consumer offset (data loss!)
# kafka-consumer-groups.sh --bootstrap-server kafka-service:9092 \
#     --group eidolon-stream-processors --topic eidolon-biometrics --reset-offsets --to-latest --execute

# Increase partition count
kafka-topics.sh --bootstrap-server kafka-service:9092 \
    --topic eidolon-biometrics --alter --partitions 12
```

---

## Communication Templates

### Status Page Update (Investigating)

```
[INVESTIGATING] We are currently investigating reports of [SYMPTOM].
Started: [TIME] UTC
Impact: [DESCRIPTION]
We will provide updates every 15 minutes.
```

### Status Page Update (Identified)

```
[IDENTIFIED] We have identified the cause of [SYMPTOM].
Issue: [ROOT CAUSE]
Action: [WHAT WE'RE DOING]
ETA to resolution: [TIME]
```

### Status Page Update (Resolved)

```
[RESOLVED] The incident affecting [SERVICE] has been resolved.
Duration: [START] - [END] UTC ([DURATION])
Impact: [DESCRIPTION]
Root Cause: [BRIEF EXPLANATION]
A detailed post-mortem will be published within 48 hours.
```

---

## Escalation Matrix

| Situation | Escalate To | Via |
|-----------|-------------|-----|
| SEV1 not resolved in 30 min | Engineering Manager | PagerDuty |
| Data breach suspected | Security Team | security@eidolon.dev + PagerDuty |
| Customer-facing extended outage | Customer Success | Slack #cs-alerts |
| Infrastructure provider issue | Cloud Support | AWS Support ticket |
| Need executive decision | VP Engineering | Phone |

---

## Post-Mortem Template

```markdown
# Incident Post-Mortem: [TITLE]

**Date**: [DATE]
**Duration**: [START] - [END] ([DURATION])
**Severity**: [SEV LEVEL]
**Author**: [NAME]

## Summary
[1-2 sentence summary]

## Impact
- Users affected: [NUMBER/PERCENTAGE]
- Revenue impact: [ESTIMATE]
- SLA impact: [DETAILS]

## Timeline
- [TIME] - [EVENT]
- [TIME] - [EVENT]
- ...

## Root Cause
[Detailed explanation]

## Resolution
[What was done to fix it]

## Lessons Learned
### What went well
- 
### What went poorly
- 
### Where we got lucky
- 

## Action Items
| Action | Owner | Due Date |
|--------|-------|----------|
| | | |

## Appendix
- Relevant logs/graphs
- Related incidents
```
