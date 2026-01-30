# EIDOLON SOVEREIGN - Restore Procedures

## Overview

This document provides step-by-step procedures for restoring EIDOLON services from backups after data loss, corruption, or disaster recovery scenarios.

---

## 1. Pre-Restoration Checklist

Before initiating any restore operation:

- [ ] **Identify the scope** of data loss (which services, time range)
- [ ] **Verify backup availability** in the target time range
- [ ] **Notify stakeholders** (engineering, product, customer success)
- [ ] **Create incident ticket** for tracking
- [ ] **Stop affected services** to prevent further data inconsistency
- [ ] **Document current state** (screenshots, logs, metrics)

---

## 2. PostgreSQL Database Restoration

### 2.1 Point-in-Time Recovery (PITR)

```bash
#!/bin/bash
# restore-postgres-pitr.sh

set -euo pipefail

TARGET_TIME="${1:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}"
BACKUP_BUCKET="s3://eidolon-backups-primary/postgres"
RESTORE_DIR="/var/lib/postgresql/restore"

echo "=== EIDOLON PostgreSQL PITR Restore ==="
echo "Target time: $TARGET_TIME"

# 1. Stop the application
echo "Stopping neural-processor..."
kubectl scale deployment neural-processor --replicas=0 -n eidolon-production

# 2. Find the closest base backup
echo "Finding base backup..."
BASE_BACKUP=$(aws s3 ls "$BACKUP_BUCKET/base/" | \
  awk '{print $4}' | \
  sort -r | \
  while read backup; do
    backup_time=$(echo "$backup" | sed 's/backup_\(.*\)\.tar.gz/\1/')
    if [[ "$backup_time" < "$TARGET_TIME" ]]; then
      echo "$backup"
      break
    fi
  done)

echo "Using base backup: $BASE_BACKUP"

# 3. Download and extract base backup
mkdir -p "$RESTORE_DIR"
aws s3 cp "$BACKUP_BUCKET/base/$BASE_BACKUP" "$RESTORE_DIR/"
tar -xzf "$RESTORE_DIR/$BASE_BACKUP" -C "$RESTORE_DIR/"

# 4. Create recovery.conf
cat > "$RESTORE_DIR/data/recovery.conf" << EOF
restore_command = 'aws s3 cp s3://eidolon-backups-primary/postgres/wal/%f %p'
recovery_target_time = '$TARGET_TIME'
recovery_target_action = 'promote'
EOF

# 5. Stop current PostgreSQL and swap data directories
echo "Swapping data directories..."
systemctl stop postgresql
mv /var/lib/postgresql/data /var/lib/postgresql/data.old
mv "$RESTORE_DIR/data" /var/lib/postgresql/data
chown -R postgres:postgres /var/lib/postgresql/data

# 6. Start PostgreSQL in recovery mode
echo "Starting PostgreSQL recovery..."
systemctl start postgresql

# 7. Wait for recovery to complete
while pg_isready -q; do
  recovery_status=$(psql -U postgres -tAc "SELECT pg_is_in_recovery();")
  if [[ "$recovery_status" == "f" ]]; then
    echo "Recovery complete!"
    break
  fi
  echo "Recovery in progress..."
  sleep 10
done

# 8. Verify data integrity
echo "Verifying data integrity..."
psql -U eidolon -d eidolon -c "SELECT eidolon_verify_integrity();"

# 9. Restart application
echo "Restarting neural-processor..."
kubectl scale deployment neural-processor --replicas=3 -n eidolon-production

echo "=== Restore complete ==="
```

### 2.2 Full Backup Restore

```bash
#!/bin/bash
# restore-postgres-full.sh

BACKUP_FILE="${1:?Usage: $0 <backup_file>}"

echo "=== Restoring from full backup: $BACKUP_FILE ==="

# 1. Stop application
kubectl scale deployment neural-processor --replicas=0 -n eidolon-production

# 2. Download backup if S3 path
if [[ "$BACKUP_FILE" == s3://* ]]; then
  aws s3 cp "$BACKUP_FILE" /tmp/restore.sql.gz
  BACKUP_FILE="/tmp/restore.sql.gz"
fi

# 3. Decompress if needed
if [[ "$BACKUP_FILE" == *.gz ]]; then
  gunzip -c "$BACKUP_FILE" > /tmp/restore.sql
  BACKUP_FILE="/tmp/restore.sql"
fi

# 4. Drop and recreate database
psql -U postgres << EOF
SELECT pg_terminate_backend(pid) FROM pg_stat_activity 
WHERE datname = 'eidolon' AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS eidolon;
CREATE DATABASE eidolon OWNER eidolon;
EOF

# 5. Restore
psql -U eidolon -d eidolon < "$BACKUP_FILE"

# 6. Run migrations (ensure schema is current)
cd /app/backend
alembic upgrade head

# 7. Restart application
kubectl scale deployment neural-processor --replicas=3 -n eidolon-production

echo "=== Full restore complete ==="
```

---

## 3. Redis Restoration

### 3.1 RDB Snapshot Restore

```bash
#!/bin/bash
# restore-redis.sh

SNAPSHOT_PATH="${1:?Usage: $0 <snapshot_path>}"

echo "=== Restoring Redis from RDB snapshot ==="

# 1. Download snapshot
if [[ "$SNAPSHOT_PATH" == s3://* ]]; then
  aws s3 cp "$SNAPSHOT_PATH" /tmp/dump.rdb
  SNAPSHOT_PATH="/tmp/dump.rdb"
fi

# 2. Stop Redis
kubectl scale deployment redis-master --replicas=0 -n eidolon-production

# 3. Copy RDB to Redis data volume
kubectl cp /tmp/dump.rdb eidolon-production/redis-master-0:/data/dump.rdb

# 4. Restart Redis
kubectl scale deployment redis-master --replicas=1 -n eidolon-production

# 5. Verify
sleep 10
kubectl exec -n eidolon-production redis-master-0 -- redis-cli INFO keyspace

echo "=== Redis restore complete ==="
```

### 3.2 AOF Restore

```bash
#!/bin/bash
# restore-redis-aof.sh

AOF_PATH="${1:?Usage: $0 <aof_path>}"

# Download and verify AOF
aws s3 cp "$AOF_PATH" /tmp/appendonly.aof

# Check AOF integrity
redis-check-aof --fix /tmp/appendonly.aof

# Restore (same process as RDB but with AOF file)
kubectl cp /tmp/appendonly.aof eidolon-production/redis-master-0:/data/appendonly.aof
kubectl rollout restart deployment redis-master -n eidolon-production
```

---

## 4. Elasticsearch Restoration

### 4.1 Snapshot Restore

```bash
#!/bin/bash
# restore-elasticsearch.sh

SNAPSHOT_NAME="${1:?Usage: $0 <snapshot_name>}"
INDICES="${2:-*}"  # Default to all indices

echo "=== Restoring Elasticsearch snapshot: $SNAPSHOT_NAME ==="

ES_HOST="http://elasticsearch-master:9200"

# 1. Close indices to be restored
echo "Closing indices..."
curl -X POST "$ES_HOST/$INDICES/_close?ignore_unavailable=true"

# 2. Restore from snapshot
echo "Restoring snapshot..."
curl -X POST "$ES_HOST/_snapshot/eidolon-snapshots/$SNAPSHOT_NAME/_restore" \
  -H "Content-Type: application/json" \
  -d "{
    \"indices\": \"$INDICES\",
    \"ignore_unavailable\": true,
    \"include_global_state\": false,
    \"include_aliases\": true,
    \"rename_pattern\": \".+\",
    \"rename_replacement\": \"\$0\"
  }"

# 3. Monitor restore progress
echo "Monitoring restore progress..."
while true; do
  status=$(curl -s "$ES_HOST/_recovery?active_only=true" | jq 'length')
  if [[ "$status" == "0" ]]; then
    echo "Restore complete!"
    break
  fi
  echo "Restore in progress: $status shards recovering..."
  sleep 10
done

# 4. Verify index health
curl -s "$ES_HOST/_cluster/health?wait_for_status=green&timeout=5m"

echo "=== Elasticsearch restore complete ==="
```

---

## 5. Full System Restoration

### 5.1 Complete DR Recovery

```bash
#!/bin/bash
# full-system-restore.sh

set -euo pipefail

TARGET_TIME="${1:?Usage: $0 <target_timestamp>}"

echo "============================================"
echo "EIDOLON FULL SYSTEM RESTORE"
echo "Target time: $TARGET_TIME"
echo "============================================"

# 1. Stop all services
echo "[1/8] Stopping all services..."
kubectl scale deployment --all --replicas=0 -n eidolon-production

# 2. Restore PostgreSQL
echo "[2/8] Restoring PostgreSQL..."
./restore-postgres-pitr.sh "$TARGET_TIME"

# 3. Restore Redis
echo "[3/8] Restoring Redis..."
REDIS_SNAPSHOT=$(aws s3 ls s3://eidolon-backups-primary/redis/ | \
  awk '{print $4}' | sort -r | head -1)
./restore-redis.sh "s3://eidolon-backups-primary/redis/$REDIS_SNAPSHOT"

# 4. Restore Elasticsearch
echo "[4/8] Restoring Elasticsearch..."
ES_SNAPSHOT=$(curl -s "http://elasticsearch-master:9200/_snapshot/eidolon-snapshots/_all" | \
  jq -r '.snapshots | sort_by(.start_time) | reverse | .[0].snapshot')
./restore-elasticsearch.sh "$ES_SNAPSHOT"

# 5. Verify data consistency
echo "[5/8] Verifying data consistency..."
./verify-data-consistency.sh

# 6. Restart services
echo "[6/8] Restarting services..."
kubectl scale deployment neural-processor --replicas=3 -n eidolon-production
kubectl scale deployment frontend --replicas=3 -n eidolon-production

# 7. Run health checks
echo "[7/8] Running health checks..."
./health-check.sh --comprehensive

# 8. Notify stakeholders
echo "[8/8] Sending notifications..."
./notify.sh "Full system restore completed. Target time: $TARGET_TIME"

echo "============================================"
echo "RESTORE COMPLETE"
echo "============================================"
```

---

## 6. Verification Procedures

### 6.1 Data Integrity Check

```python
#!/usr/bin/env python3
# verify-data-consistency.py

import asyncio
import asyncpg
import redis
from elasticsearch import AsyncElasticsearch

async def verify_postgres():
    """Verify PostgreSQL data integrity."""
    conn = await asyncpg.connect(
        host='localhost',
        database='eidolon',
        user='eidolon',
        password=os.environ['DB_PASSWORD']
    )
    
    # Check row counts
    tables = ['users', 'sessions', 'biometric_data', 'patterns', 'audit_logs']
    counts = {}
    for table in tables:
        count = await conn.fetchval(f'SELECT COUNT(*) FROM {table}')
        counts[table] = count
        print(f"  {table}: {count:,} rows")
    
    # Check for orphaned records
    orphans = await conn.fetchval('''
        SELECT COUNT(*) FROM sessions s 
        LEFT JOIN users u ON s.user_id = u.id 
        WHERE u.id IS NULL
    ''')
    print(f"  Orphaned sessions: {orphans}")
    
    await conn.close()
    return counts

async def verify_redis():
    """Verify Redis data integrity."""
    r = redis.Redis(
        host='localhost',
        port=6379,
        password=os.environ['REDIS_PASSWORD']
    )
    
    info = r.info('keyspace')
    print(f"  Redis keys: {info}")
    
    # Check session count
    sessions = r.keys('session:*')
    print(f"  Active sessions: {len(sessions)}")
    
    return len(sessions)

async def verify_elasticsearch():
    """Verify Elasticsearch data integrity."""
    es = AsyncElasticsearch(['http://localhost:9200'])
    
    # Check index health
    health = await es.cluster.health()
    print(f"  Cluster status: {health['status']}")
    
    # Check document counts
    indices = ['biometric-data', 'patterns', 'audit-logs']
    for index in indices:
        try:
            count = await es.count(index=index)
            print(f"  {index}: {count['count']:,} documents")
        except Exception as e:
            print(f"  {index}: ERROR - {e}")
    
    await es.close()
    return health['status']

async def main():
    print("=== EIDOLON Data Consistency Verification ===\n")
    
    print("PostgreSQL:")
    pg_counts = await verify_postgres()
    
    print("\nRedis:")
    redis_sessions = await verify_redis()
    
    print("\nElasticsearch:")
    es_status = await verify_elasticsearch()
    
    # Summary
    print("\n=== Summary ===")
    if es_status == 'green' and all(c > 0 for c in pg_counts.values()):
        print("✅ All systems verified successfully")
        return 0
    else:
        print("⚠️ Issues detected - manual review required")
        return 1

if __name__ == '__main__':
    import os
    exit(asyncio.run(main()))
```

---

## 7. Post-Restoration Checklist

After completing restoration:

- [ ] **Verify all services are healthy** (`kubectl get pods`)
- [ ] **Check application logs** for errors
- [ ] **Run smoke tests** (`./smoke-tests.sh`)
- [ ] **Verify data integrity** (`./verify-data-consistency.py`)
- [ ] **Check user authentication** works
- [ ] **Test WebSocket connections**
- [ ] **Verify pattern crystallization** functions
- [ ] **Check metrics collection** (Prometheus)
- [ ] **Update status page** if public incident
- [ ] **Document lessons learned** in post-mortem
- [ ] **Schedule backup verification** to prevent recurrence

---

## 8. Emergency Contacts

| Role | Contact |
|------|---------|
| Database Admin | dba@eidolon.io |
| Platform Engineer | platform@eidolon.io |
| On-call SRE | PagerDuty |

---

*Last updated: 2026-01-30*
