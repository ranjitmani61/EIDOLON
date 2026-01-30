# EIDOLON Sovereign - Database Backup Procedures
# ===============================================
# Comprehensive backup and recovery procedures for production systems

## Overview

This document outlines the backup procedures for all EIDOLON data stores:
- PostgreSQL/TimescaleDB (primary database)
- Redis (cache and sessions)
- Elasticsearch (search and analytics)
- S3 (object storage)

## Backup Strategy

### Retention Policy

| Data Type | Full Backup | Incremental | Retention | Off-site |
|-----------|-------------|-------------|-----------|----------|
| PostgreSQL | Daily 2AM UTC | Hourly WAL | 30 days | Yes |
| Redis | Every 6 hours | N/A | 7 days | Yes |
| Elasticsearch | Daily 3AM UTC | N/A | 14 days | Yes |
| S3 Objects | Cross-region | Real-time | 365 days | Yes |

### RPO/RTO Targets

- **Recovery Point Objective (RPO)**: < 1 hour
- **Recovery Time Objective (RTO)**: < 4 hours

---

## PostgreSQL Backup Procedures

### Automated Daily Backup Script

```bash
#!/bin/bash
# File: /opt/eidolon/scripts/backup-postgres.sh

set -euo pipefail

# Configuration
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/backups/postgres"
S3_BUCKET="s3://eidolon-backups/postgres"
DB_HOST="${POSTGRES_HOST:-localhost}"
DB_PORT="${POSTGRES_PORT:-5432}"
DB_NAME="${POSTGRES_DB:-eidolon}"
DB_USER="${POSTGRES_USER:-eidolon}"
RETENTION_DAYS=30

# Create backup directory
mkdir -p "${BACKUP_DIR}"

# Full database dump with compression
echo "[$(date)] Starting PostgreSQL backup..."
PGPASSWORD="${POSTGRES_PASSWORD}" pg_dump \
    -h "${DB_HOST}" \
    -p "${DB_PORT}" \
    -U "${DB_USER}" \
    -d "${DB_NAME}" \
    -F c \
    -Z 9 \
    -v \
    -f "${BACKUP_DIR}/eidolon_${TIMESTAMP}.dump"

# Calculate checksum
sha256sum "${BACKUP_DIR}/eidolon_${TIMESTAMP}.dump" > "${BACKUP_DIR}/eidolon_${TIMESTAMP}.sha256"

# Upload to S3
echo "[$(date)] Uploading to S3..."
aws s3 cp "${BACKUP_DIR}/eidolon_${TIMESTAMP}.dump" "${S3_BUCKET}/${TIMESTAMP}/" --sse AES256
aws s3 cp "${BACKUP_DIR}/eidolon_${TIMESTAMP}.sha256" "${S3_BUCKET}/${TIMESTAMP}/" --sse AES256

# Cleanup old local backups
echo "[$(date)] Cleaning up old backups..."
find "${BACKUP_DIR}" -name "*.dump" -mtime +${RETENTION_DAYS} -delete
find "${BACKUP_DIR}" -name "*.sha256" -mtime +${RETENTION_DAYS} -delete

# Verify backup
echo "[$(date)] Verifying backup..."
pg_restore --list "${BACKUP_DIR}/eidolon_${TIMESTAMP}.dump" > /dev/null 2>&1
if [ $? -eq 0 ]; then
    echo "[$(date)] Backup verification successful"
else
    echo "[$(date)] ERROR: Backup verification failed!"
    exit 1
fi

echo "[$(date)] PostgreSQL backup completed successfully"
```

### WAL Archiving (Continuous Backup)

```bash
# postgresql.conf settings for WAL archiving
archive_mode = on
archive_command = 'aws s3 cp %p s3://eidolon-backups/wal/%f --sse AES256'
wal_level = replica
max_wal_senders = 5
wal_keep_size = 1GB
```

### Point-in-Time Recovery (PITR)

```bash
#!/bin/bash
# File: /opt/eidolon/scripts/postgres-pitr.sh
# Restore to a specific point in time

TARGET_TIME="${1:?Usage: $0 <target_time> e.g., '2024-01-15 14:30:00 UTC'}"
RESTORE_DIR="/restore/postgres"
WAL_DIR="${RESTORE_DIR}/wal"

echo "Starting PITR to: ${TARGET_TIME}"

# Download base backup
LATEST_BACKUP=$(aws s3 ls s3://eidolon-backups/postgres/ --recursive | sort | tail -1 | awk '{print $4}')
aws s3 cp "s3://eidolon-backups/${LATEST_BACKUP}" "${RESTORE_DIR}/base.dump"

# Download WAL files
aws s3 sync s3://eidolon-backups/wal/ "${WAL_DIR}/"

# Create recovery.signal for PITR
cat > "${RESTORE_DIR}/recovery.signal" << EOF
# Recovery configuration
restore_command = 'cp ${WAL_DIR}/%f %p'
recovery_target_time = '${TARGET_TIME}'
recovery_target_action = 'promote'
EOF

echo "PITR setup complete. Start PostgreSQL with data_directory=${RESTORE_DIR}"
```

---

## Redis Backup Procedures

### RDB Snapshot Script

```bash
#!/bin/bash
# File: /opt/eidolon/scripts/backup-redis.sh

set -euo pipefail

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/backups/redis"
S3_BUCKET="s3://eidolon-backups/redis"
REDIS_HOST="${REDIS_HOST:-localhost}"
REDIS_PORT="${REDIS_PORT:-6379}"

mkdir -p "${BACKUP_DIR}"

echo "[$(date)] Triggering Redis BGSAVE..."
redis-cli -h "${REDIS_HOST}" -p "${REDIS_PORT}" BGSAVE

# Wait for BGSAVE to complete
while [ $(redis-cli -h "${REDIS_HOST}" -p "${REDIS_PORT}" LASTSAVE) == $(redis-cli -h "${REDIS_HOST}" -p "${REDIS_PORT}" LASTSAVE) ]; do
    sleep 1
done

# Copy RDB file
RDB_PATH=$(redis-cli -h "${REDIS_HOST}" -p "${REDIS_PORT}" CONFIG GET dir | tail -1)
cp "${RDB_PATH}/dump.rdb" "${BACKUP_DIR}/redis_${TIMESTAMP}.rdb"

# Compress
gzip "${BACKUP_DIR}/redis_${TIMESTAMP}.rdb"

# Upload to S3
aws s3 cp "${BACKUP_DIR}/redis_${TIMESTAMP}.rdb.gz" "${S3_BUCKET}/${TIMESTAMP}/" --sse AES256

# Cleanup old backups (7 days)
find "${BACKUP_DIR}" -name "*.rdb.gz" -mtime +7 -delete

echo "[$(date)] Redis backup completed"
```

### Redis AOF Backup

```bash
# redis.conf for AOF persistence
appendonly yes
appendfilename "appendonly.aof"
appendfsync everysec
auto-aof-rewrite-percentage 100
auto-aof-rewrite-min-size 64mb
```

---

## Elasticsearch Backup Procedures

### Snapshot Repository Setup

```bash
# Register S3 snapshot repository
curl -X PUT "http://elasticsearch:9200/_snapshot/eidolon_backups" -H 'Content-Type: application/json' -d'
{
  "type": "s3",
  "settings": {
    "bucket": "eidolon-backups",
    "base_path": "elasticsearch",
    "region": "us-west-2",
    "server_side_encryption": true,
    "compress": true
  }
}'
```

### Automated Snapshot Script

```bash
#!/bin/bash
# File: /opt/eidolon/scripts/backup-elasticsearch.sh

set -euo pipefail

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
ES_HOST="${ELASTICSEARCH_HOST:-localhost}"
ES_PORT="${ELASTICSEARCH_PORT:-9200}"
REPOSITORY="eidolon_backups"

echo "[$(date)] Starting Elasticsearch snapshot..."

# Create snapshot
curl -X PUT "http://${ES_HOST}:${ES_PORT}/_snapshot/${REPOSITORY}/snapshot_${TIMESTAMP}?wait_for_completion=true" -H 'Content-Type: application/json' -d'
{
  "indices": "eidolon-*",
  "ignore_unavailable": true,
  "include_global_state": false,
  "metadata": {
    "taken_by": "backup_script",
    "taken_because": "scheduled_daily_backup"
  }
}'

# Verify snapshot
STATUS=$(curl -s "http://${ES_HOST}:${ES_PORT}/_snapshot/${REPOSITORY}/snapshot_${TIMESTAMP}" | jq -r '.snapshots[0].state')
if [ "${STATUS}" != "SUCCESS" ]; then
    echo "[$(date)] ERROR: Snapshot failed with status: ${STATUS}"
    exit 1
fi

# Cleanup old snapshots (14 days)
CUTOFF_DATE=$(date -d '14 days ago' +%Y%m%d)
curl -s "http://${ES_HOST}:${ES_PORT}/_snapshot/${REPOSITORY}/_all" | \
    jq -r '.snapshots[].snapshot' | \
    while read snapshot; do
        SNAP_DATE=$(echo "${snapshot}" | grep -oP '\d{8}')
        if [ "${SNAP_DATE}" -lt "${CUTOFF_DATE}" ]; then
            curl -X DELETE "http://${ES_HOST}:${ES_PORT}/_snapshot/${REPOSITORY}/${snapshot}"
            echo "Deleted old snapshot: ${snapshot}"
        fi
    done

echo "[$(date)] Elasticsearch backup completed"
```

---

## Restore Procedures

### PostgreSQL Restore

```bash
#!/bin/bash
# File: /opt/eidolon/scripts/restore-postgres.sh

BACKUP_FILE="${1:?Usage: $0 <backup_file>}"
DB_NAME="${2:-eidolon_restored}"

echo "Restoring PostgreSQL from: ${BACKUP_FILE}"

# Create new database
createdb -h "${DB_HOST}" -U "${DB_USER}" "${DB_NAME}"

# Restore
pg_restore \
    -h "${DB_HOST}" \
    -p "${DB_PORT}" \
    -U "${DB_USER}" \
    -d "${DB_NAME}" \
    -v \
    --no-owner \
    --no-privileges \
    "${BACKUP_FILE}"

echo "PostgreSQL restore completed to database: ${DB_NAME}"
```

### Redis Restore

```bash
#!/bin/bash
# File: /opt/eidolon/scripts/restore-redis.sh

RDB_FILE="${1:?Usage: $0 <rdb_file.gz>}"
REDIS_DIR="/var/lib/redis"

echo "Restoring Redis from: ${RDB_FILE}"

# Stop Redis
systemctl stop redis

# Decompress and copy
gunzip -c "${RDB_FILE}" > "${REDIS_DIR}/dump.rdb"
chown redis:redis "${REDIS_DIR}/dump.rdb"

# Start Redis
systemctl start redis

echo "Redis restore completed"
```

### Elasticsearch Restore

```bash
#!/bin/bash
# File: /opt/eidolon/scripts/restore-elasticsearch.sh

SNAPSHOT_NAME="${1:?Usage: $0 <snapshot_name>}"
REPOSITORY="eidolon_backups"

echo "Restoring Elasticsearch from snapshot: ${SNAPSHOT_NAME}"

# Close indices being restored
curl -X POST "http://${ES_HOST}:${ES_PORT}/eidolon-*/_close"

# Restore
curl -X POST "http://${ES_HOST}:${ES_PORT}/_snapshot/${REPOSITORY}/${SNAPSHOT_NAME}/_restore?wait_for_completion=true" -H 'Content-Type: application/json' -d'
{
  "indices": "eidolon-*",
  "ignore_unavailable": true,
  "include_global_state": false
}'

echo "Elasticsearch restore completed"
```

---

## Kubernetes CronJob Definitions

```yaml
# File: backup-cronjobs.yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: postgres-backup
  namespace: eidolon-prod
spec:
  schedule: "0 2 * * *"  # Daily at 2 AM UTC
  jobTemplate:
    spec:
      template:
        spec:
          containers:
            - name: backup
              image: eidolon/backup-tools:latest
              command: ["/scripts/backup-postgres.sh"]
              envFrom:
                - secretRef:
                    name: database-secrets
          restartPolicy: OnFailure
          
---
apiVersion: batch/v1
kind: CronJob
metadata:
  name: redis-backup
  namespace: eidolon-prod
spec:
  schedule: "0 */6 * * *"  # Every 6 hours
  jobTemplate:
    spec:
      template:
        spec:
          containers:
            - name: backup
              image: eidolon/backup-tools:latest
              command: ["/scripts/backup-redis.sh"]
              envFrom:
                - secretRef:
                    name: redis-secrets
          restartPolicy: OnFailure

---
apiVersion: batch/v1
kind: CronJob
metadata:
  name: elasticsearch-backup
  namespace: eidolon-prod
spec:
  schedule: "0 3 * * *"  # Daily at 3 AM UTC
  jobTemplate:
    spec:
      template:
        spec:
          containers:
            - name: backup
              image: eidolon/backup-tools:latest
              command: ["/scripts/backup-elasticsearch.sh"]
              envFrom:
                - secretRef:
                    name: elasticsearch-secrets
          restartPolicy: OnFailure
```

---

## Monitoring and Alerting

### Backup Monitoring Metrics

```yaml
# Prometheus alerts for backup monitoring
groups:
  - name: backup_alerts
    rules:
      - alert: PostgresBackupMissing
        expr: time() - postgres_backup_last_success_timestamp > 86400
        for: 1h
        labels:
          severity: critical
        annotations:
          summary: "PostgreSQL backup missing"
          description: "No successful PostgreSQL backup in the last 24 hours"
      
      - alert: RedisBackupMissing
        expr: time() - redis_backup_last_success_timestamp > 21600
        for: 30m
        labels:
          severity: warning
        annotations:
          summary: "Redis backup missing"
          description: "No successful Redis backup in the last 6 hours"
      
      - alert: BackupStorageHigh
        expr: backup_storage_used_bytes / backup_storage_total_bytes > 0.85
        for: 15m
        labels:
          severity: warning
        annotations:
          summary: "Backup storage usage high"
          description: "Backup storage usage is above 85%"
```

---

## Disaster Recovery Runbook

### Scenario 1: Single Database Corruption

1. Identify the corruption scope
2. Restore from latest backup to new database
3. Verify data integrity
4. Switch application to restored database
5. Update DNS/connection strings
6. Post-mortem analysis

### Scenario 2: Complete Region Failure

1. Activate DR region
2. Restore all services from cross-region backups
3. Update DNS to DR region
4. Verify all services operational
5. Begin data synchronization for failback

### Scenario 3: Ransomware Attack

1. Isolate affected systems
2. Restore from air-gapped backups
3. Reset all credentials
4. Forensic analysis
5. Gradual service restoration

---

## Compliance and Audit

- All backups are encrypted at rest (AES-256)
- Access to backups requires MFA
- Backup access is logged and audited
- Retention policies comply with GDPR (data minimization)
- Annual backup restore testing required
