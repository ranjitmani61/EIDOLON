# EIDOLON Sovereign - Database Restore Procedures
# ===============================================
# Step-by-step recovery procedures for all data stores

## Pre-Restore Checklist

Before starting any restore operation:

- [ ] Identify the backup to restore (timestamp, location)
- [ ] Verify backup integrity (checksums)
- [ ] Notify stakeholders (expected downtime)
- [ ] Prepare rollback plan
- [ ] Document current state
- [ ] Scale down application pods (if needed)

---

## PostgreSQL Restore Procedures

### Option 1: Full Database Restore (Complete Recovery)

**Use when**: Complete database corruption or loss

```bash
#!/bin/bash
# Full PostgreSQL restore from backup

# Variables
BACKUP_S3_PATH="${1:?Usage: $0 <s3_backup_path>}"
RESTORE_DB_NAME="${2:-eidolon}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "=== EIDOLON PostgreSQL Full Restore ==="
echo "Source: ${BACKUP_S3_PATH}"
echo "Target: ${RESTORE_DB_NAME}"
echo ""

# Step 1: Download backup from S3
echo "[Step 1/7] Downloading backup from S3..."
BACKUP_FILE="/tmp/restore_${TIMESTAMP}.dump"
aws s3 cp "${BACKUP_S3_PATH}" "${BACKUP_FILE}"

# Step 2: Verify backup integrity
echo "[Step 2/7] Verifying backup integrity..."
EXPECTED_SHA=$(aws s3 cp "${BACKUP_S3_PATH%.dump}.sha256" - | cut -d' ' -f1)
ACTUAL_SHA=$(sha256sum "${BACKUP_FILE}" | cut -d' ' -f1)
if [ "${EXPECTED_SHA}" != "${ACTUAL_SHA}" ]; then
    echo "ERROR: Checksum mismatch!"
    exit 1
fi
echo "Checksum verified ✓"

# Step 3: Create backup of current database (just in case)
echo "[Step 3/7] Creating backup of current database..."
pg_dump -h "${POSTGRES_HOST}" -U "${POSTGRES_USER}" -d "${RESTORE_DB_NAME}" \
    -F c -Z 9 -f "/tmp/pre_restore_backup_${TIMESTAMP}.dump"

# Step 4: Terminate existing connections
echo "[Step 4/7] Terminating existing connections..."
psql -h "${POSTGRES_HOST}" -U "${POSTGRES_USER}" -d postgres -c "
SELECT pg_terminate_backend(pid) 
FROM pg_stat_activity 
WHERE datname = '${RESTORE_DB_NAME}' AND pid <> pg_backend_pid();"

# Step 5: Drop and recreate database
echo "[Step 5/7] Recreating database..."
psql -h "${POSTGRES_HOST}" -U "${POSTGRES_USER}" -d postgres -c "DROP DATABASE IF EXISTS ${RESTORE_DB_NAME};"
psql -h "${POSTGRES_HOST}" -U "${POSTGRES_USER}" -d postgres -c "CREATE DATABASE ${RESTORE_DB_NAME};"

# Step 6: Restore from backup
echo "[Step 6/7] Restoring from backup..."
pg_restore -h "${POSTGRES_HOST}" -U "${POSTGRES_USER}" -d "${RESTORE_DB_NAME}" \
    --no-owner --no-privileges --verbose "${BACKUP_FILE}"

# Step 7: Verify restore
echo "[Step 7/7] Verifying restore..."
TABLE_COUNT=$(psql -h "${POSTGRES_HOST}" -U "${POSTGRES_USER}" -d "${RESTORE_DB_NAME}" -t -c "
SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';")
echo "Tables restored: ${TABLE_COUNT}"

# Cleanup
rm -f "${BACKUP_FILE}"

echo ""
echo "=== Restore Complete ==="
echo "Database '${RESTORE_DB_NAME}' restored from ${BACKUP_S3_PATH}"
```

### Option 2: Point-in-Time Recovery (PITR)

**Use when**: Accidental data deletion or corruption at a known time

```bash
#!/bin/bash
# PostgreSQL Point-in-Time Recovery

TARGET_TIME="${1:?Usage: $0 '<YYYY-MM-DD HH:MM:SS UTC>'}"
DATA_DIR="/var/lib/postgresql/15/main"
RECOVERY_DIR="/var/lib/postgresql/15/recovery"
WAL_ARCHIVE="s3://eidolon-backups/wal"

echo "=== EIDOLON PostgreSQL PITR ==="
echo "Target Time: ${TARGET_TIME}"
echo ""

# Step 1: Stop PostgreSQL
echo "[Step 1/6] Stopping PostgreSQL..."
systemctl stop postgresql

# Step 2: Backup current data directory
echo "[Step 2/6] Backing up current data..."
mv "${DATA_DIR}" "${DATA_DIR}.backup.$(date +%Y%m%d_%H%M%S)"

# Step 3: Find and restore base backup
echo "[Step 3/6] Restoring base backup..."
LATEST_BASE=$(aws s3 ls s3://eidolon-backups/postgres/ --recursive | sort | tail -1 | awk '{print $4}')
mkdir -p "${DATA_DIR}"
aws s3 cp "s3://eidolon-backups/${LATEST_BASE}" - | pg_restore -D "${DATA_DIR}"

# Step 4: Configure recovery
echo "[Step 4/6] Configuring recovery..."
cat > "${DATA_DIR}/postgresql.auto.conf" << EOF
restore_command = 'aws s3 cp ${WAL_ARCHIVE}/%f %p'
recovery_target_time = '${TARGET_TIME}'
recovery_target_action = 'promote'
recovery_target_inclusive = true
EOF

touch "${DATA_DIR}/recovery.signal"
chown -R postgres:postgres "${DATA_DIR}"

# Step 5: Start PostgreSQL in recovery mode
echo "[Step 5/6] Starting PostgreSQL recovery..."
systemctl start postgresql

# Wait for recovery to complete
while [ -f "${DATA_DIR}/recovery.signal" ]; do
    echo "Recovery in progress..."
    sleep 10
done

# Step 6: Verify recovery
echo "[Step 6/6] Verifying recovery..."
psql -U postgres -c "SELECT pg_is_in_recovery();"

echo ""
echo "=== PITR Complete ==="
```

### Option 3: Table-Level Recovery

**Use when**: Specific table(s) need restoration

```bash
#!/bin/bash
# Restore specific tables from backup

BACKUP_FILE="${1:?Usage: $0 <backup_file> <table1> [table2] ...}"
shift
TABLES=("$@")

echo "=== Table-Level Restore ==="
echo "Tables to restore: ${TABLES[*]}"

# Create temp database
TEMP_DB="eidolon_restore_$(date +%s)"
createdb "${TEMP_DB}"

# Restore entire backup to temp database
pg_restore -d "${TEMP_DB}" --no-owner "${BACKUP_FILE}"

# For each table, copy data
for TABLE in "${TABLES[@]}"; do
    echo "Restoring table: ${TABLE}"
    
    # Clear existing data
    psql -d eidolon -c "TRUNCATE TABLE ${TABLE} CASCADE;"
    
    # Copy from temp database
    psql -d eidolon -c "
    INSERT INTO ${TABLE}
    SELECT * FROM dblink('dbname=${TEMP_DB}', 'SELECT * FROM ${TABLE}')
    AS t(${TABLE}_columns);"  # Note: needs proper column definition
done

# Cleanup
dropdb "${TEMP_DB}"

echo "=== Table Restore Complete ==="
```

---

## Redis Restore Procedures

### Option 1: Full RDB Restore

```bash
#!/bin/bash
# Full Redis restore from RDB backup

RDB_S3_PATH="${1:?Usage: $0 <s3_rdb_path>}"

echo "=== EIDOLON Redis Full Restore ==="
echo "Source: ${RDB_S3_PATH}"

# Step 1: Download RDB file
echo "[Step 1/5] Downloading RDB file..."
aws s3 cp "${RDB_S3_PATH}" /tmp/restore.rdb.gz
gunzip /tmp/restore.rdb.gz

# Step 2: Stop Redis
echo "[Step 2/5] Stopping Redis..."
redis-cli SHUTDOWN NOSAVE || systemctl stop redis

# Step 3: Replace RDB file
echo "[Step 3/5] Replacing RDB file..."
REDIS_DIR=$(redis-cli CONFIG GET dir 2>/dev/null | tail -1 || echo "/var/lib/redis")
mv /tmp/restore.rdb "${REDIS_DIR}/dump.rdb"
chown redis:redis "${REDIS_DIR}/dump.rdb"

# Step 4: Start Redis
echo "[Step 4/5] Starting Redis..."
systemctl start redis

# Step 5: Verify restore
echo "[Step 5/5] Verifying restore..."
sleep 2
KEY_COUNT=$(redis-cli DBSIZE | grep -oP '\d+')
echo "Keys in database: ${KEY_COUNT}"

echo "=== Redis Restore Complete ==="
```

### Option 2: Selective Key Restore

```bash
#!/bin/bash
# Restore specific keys from backup

RDB_FILE="${1:?Usage: $0 <rdb_file> <key_pattern>}"
KEY_PATTERN="${2}"

echo "=== Redis Selective Restore ==="
echo "Pattern: ${KEY_PATTERN}"

# Start temporary Redis with backup
TEMP_PORT=6380
redis-server --port ${TEMP_PORT} --dbfilename restore.rdb --dir /tmp &
TEMP_PID=$!
sleep 2

# Copy matching keys
redis-cli -p ${TEMP_PORT} KEYS "${KEY_PATTERN}" | while read key; do
    echo "Restoring key: ${key}"
    TYPE=$(redis-cli -p ${TEMP_PORT} TYPE "${key}" | tail -1)
    
    case ${TYPE} in
        string)
            VALUE=$(redis-cli -p ${TEMP_PORT} GET "${key}")
            redis-cli SET "${key}" "${VALUE}"
            ;;
        hash)
            redis-cli -p ${TEMP_PORT} HGETALL "${key}" | redis-cli HMSET "${key}"
            ;;
        list)
            redis-cli -p ${TEMP_PORT} LRANGE "${key}" 0 -1 | while read item; do
                redis-cli RPUSH "${key}" "${item}"
            done
            ;;
        set)
            redis-cli -p ${TEMP_PORT} SMEMBERS "${key}" | while read member; do
                redis-cli SADD "${key}" "${member}"
            done
            ;;
        zset)
            redis-cli -p ${TEMP_PORT} ZRANGE "${key}" 0 -1 WITHSCORES | while read -r member && read -r score; do
                redis-cli ZADD "${key}" "${score}" "${member}"
            done
            ;;
    esac
done

# Cleanup
kill ${TEMP_PID}

echo "=== Selective Restore Complete ==="
```

---

## Elasticsearch Restore Procedures

### Option 1: Full Snapshot Restore

```bash
#!/bin/bash
# Full Elasticsearch restore from snapshot

SNAPSHOT_NAME="${1:?Usage: $0 <snapshot_name>}"
REPOSITORY="eidolon_backups"
ES_HOST="${ELASTICSEARCH_HOST:-localhost}"
ES_PORT="${ELASTICSEARCH_PORT:-9200}"

echo "=== EIDOLON Elasticsearch Full Restore ==="
echo "Snapshot: ${SNAPSHOT_NAME}"

# Step 1: Verify snapshot exists
echo "[Step 1/5] Verifying snapshot..."
SNAPSHOT_STATUS=$(curl -s "http://${ES_HOST}:${ES_PORT}/_snapshot/${REPOSITORY}/${SNAPSHOT_NAME}" | jq -r '.snapshots[0].state')
if [ "${SNAPSHOT_STATUS}" != "SUCCESS" ]; then
    echo "ERROR: Snapshot not found or invalid"
    exit 1
fi

# Step 2: Close target indices
echo "[Step 2/5] Closing indices..."
curl -X POST "http://${ES_HOST}:${ES_PORT}/eidolon-*/_close?wait_for_active_shards=0"

# Step 3: Delete target indices
echo "[Step 3/5] Deleting existing indices..."
curl -X DELETE "http://${ES_HOST}:${ES_PORT}/eidolon-*"

# Step 4: Restore from snapshot
echo "[Step 4/5] Restoring from snapshot..."
curl -X POST "http://${ES_HOST}:${ES_PORT}/_snapshot/${REPOSITORY}/${SNAPSHOT_NAME}/_restore?wait_for_completion=true" \
    -H 'Content-Type: application/json' -d'
{
  "indices": "eidolon-*",
  "ignore_unavailable": true,
  "include_global_state": false,
  "rename_pattern": "",
  "rename_replacement": "",
  "index_settings": {
    "index.number_of_replicas": 1
  }
}'

# Step 5: Verify restore
echo "[Step 5/5] Verifying restore..."
curl -s "http://${ES_HOST}:${ES_PORT}/_cat/indices/eidolon-*?v"

echo "=== Elasticsearch Restore Complete ==="
```

### Option 2: Index-Level Restore

```bash
#!/bin/bash
# Restore specific index from snapshot

SNAPSHOT_NAME="${1:?Usage: $0 <snapshot_name> <index_name>}"
INDEX_NAME="${2}"
REPOSITORY="eidolon_backups"

echo "=== Elasticsearch Index Restore ==="
echo "Index: ${INDEX_NAME}"

# Delete existing index
curl -X DELETE "http://${ES_HOST}:${ES_PORT}/${INDEX_NAME}"

# Restore specific index
curl -X POST "http://${ES_HOST}:${ES_PORT}/_snapshot/${REPOSITORY}/${SNAPSHOT_NAME}/_restore?wait_for_completion=true" \
    -H 'Content-Type: application/json' -d"
{
  \"indices\": \"${INDEX_NAME}\",
  \"ignore_unavailable\": true,
  \"include_global_state\": false
}"

echo "=== Index Restore Complete ==="
```

---

## Kubernetes Restore Commands

### Restore from K8s Backup CronJob

```bash
# Trigger manual restore job
kubectl create job --from=cronjob/postgres-backup postgres-restore-manual \
    -n eidolon-prod \
    -- /scripts/restore-postgres.sh s3://eidolon-backups/postgres/20240115_020000/

# Watch job progress
kubectl logs -f job/postgres-restore-manual -n eidolon-prod

# Cleanup job
kubectl delete job postgres-restore-manual -n eidolon-prod
```

### Scale Down During Restore

```bash
# Scale down applications
kubectl scale deployment eidolon-backend --replicas=0 -n eidolon-prod
kubectl scale deployment eidolon-frontend --replicas=0 -n eidolon-prod
kubectl scale deployment eidolon-websocket --replicas=0 -n eidolon-prod

# Perform restore...

# Scale back up
kubectl scale deployment eidolon-backend --replicas=3 -n eidolon-prod
kubectl scale deployment eidolon-frontend --replicas=3 -n eidolon-prod
kubectl scale deployment eidolon-websocket --replicas=2 -n eidolon-prod
```

---

## Post-Restore Verification

### Data Integrity Checks

```sql
-- PostgreSQL verification queries
-- Check table row counts
SELECT schemaname, tablename, n_live_tup 
FROM pg_stat_user_tables 
ORDER BY n_live_tup DESC;

-- Check for orphaned records
SELECT COUNT(*) FROM sessions WHERE user_id NOT IN (SELECT id FROM users);

-- Verify recent data
SELECT COUNT(*) FROM biometric_events WHERE created_at > NOW() - INTERVAL '1 hour';
```

### Application Health Checks

```bash
# Verify API health
curl -f http://localhost:8000/health || echo "API unhealthy"

# Verify WebSocket
wscat -c ws://localhost:8001/ws/cognitive

# Verify cache connectivity
redis-cli PING

# Verify search
curl -s "http://localhost:9200/eidolon-patterns/_search?size=0" | jq '.hits.total.value'
```

---

## Rollback Procedures

If restore fails, rollback to previous state:

```bash
#!/bin/bash
# Rollback to pre-restore state

echo "=== ROLLBACK PROCEDURE ==="

# PostgreSQL rollback
if [ -f "/tmp/pre_restore_backup_*.dump" ]; then
    ROLLBACK_FILE=$(ls -t /tmp/pre_restore_backup_*.dump | head -1)
    ./restore-postgres.sh "${ROLLBACK_FILE}"
fi

# Redis rollback (if backup exists)
if [ -f "/backups/redis/pre_restore_*.rdb.gz" ]; then
    ROLLBACK_FILE=$(ls -t /backups/redis/pre_restore_*.rdb.gz | head -1)
    ./restore-redis.sh "${ROLLBACK_FILE}"
fi

echo "=== Rollback Complete ==="
```

---

## Emergency Contacts

| Role | Name | Contact |
|------|------|---------|
| DBA On-Call | Rotating | PagerDuty |
| DevOps Lead | [Name] | Slack #incident |
| Security | [Name] | security@eidolon.dev |
