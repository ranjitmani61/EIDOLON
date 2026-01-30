# EIDOLON SOVEREIGN - Disaster Recovery Plan

## Overview

This document outlines the disaster recovery (DR) procedures for EIDOLON SOVEREIGN, ensuring business continuity and minimal data loss during catastrophic events.

---

## 1. Recovery Objectives

### Recovery Time Objective (RTO)

| Service Tier | Target RTO | Maximum Acceptable |
|--------------|------------|-------------------|
| Critical (API, WebSocket) | 15 minutes | 30 minutes |
| High (Database, Redis) | 30 minutes | 1 hour |
| Medium (Analytics, Logs) | 2 hours | 4 hours |
| Low (Dev tools, Monitoring) | 4 hours | 8 hours |

### Recovery Point Objective (RPO)

| Data Type | Target RPO | Backup Frequency |
|-----------|------------|-----------------|
| User biometric data | 0 (real-time) | Streaming replication |
| Session state | 1 minute | Redis AOF |
| Analytics data | 15 minutes | Incremental backup |
| Configuration | 1 hour | Git versioned |
| Logs | 24 hours | Daily archive |

---

## 2. Disaster Scenarios

### Scenario A: Single Node Failure

**Impact**: Minimal - handled by Kubernetes auto-healing
**Detection**: Automated via health checks
**Response**: Automatic pod rescheduling

```bash
# Verify pod health
kubectl get pods -n eidolon-production

# Force reschedule if needed
kubectl delete pod <pod-name> -n eidolon-production
```

### Scenario B: Availability Zone Failure

**Impact**: Moderate - 1/3 capacity loss
**Detection**: CloudWatch/Prometheus alerts
**Response**: Traffic failover to healthy AZs

```bash
# Check AZ distribution
kubectl get nodes -o wide | awk '{print $7}'

# Verify HPA scaling
kubectl get hpa -n eidolon-production
```

### Scenario C: Region Failure

**Impact**: Critical - full service outage
**Detection**: External monitoring (UptimeRobot, Pingdom)
**Response**: DNS failover to DR region

```bash
# Initiate DR failover
./scripts/dr-failover.sh --target-region us-west-2

# Update DNS
aws route53 change-resource-record-sets \
  --hosted-zone-id $HOSTED_ZONE_ID \
  --change-batch file://dns-failover.json
```

### Scenario D: Database Corruption

**Impact**: Critical - data integrity compromised
**Detection**: PostgreSQL integrity checks, application errors
**Response**: Point-in-time recovery

```bash
# Stop application writes
kubectl scale deployment neural-processor --replicas=0 -n eidolon-production

# Restore from backup
./scripts/restore-database.sh --timestamp "2026-01-30T10:00:00Z"

# Validate data integrity
psql -h $DB_HOST -U eidolon -c "SELECT eidolon_verify_integrity();"

# Resume operations
kubectl scale deployment neural-processor --replicas=3 -n eidolon-production
```

### Scenario E: Security Breach

**Impact**: Critical - potential data exposure
**Detection**: Falco alerts, anomaly detection
**Response**: Incident response protocol

```bash
# Isolate affected systems
kubectl cordon <affected-node>
kubectl drain <affected-node> --force

# Rotate all credentials
./scripts/rotate-all-credentials.sh

# Notify security team
./scripts/security-incident-alert.sh --severity critical
```

---

## 3. Backup Infrastructure

### Primary Backups (AWS)

```yaml
# backup-config.yaml
backups:
  postgresql:
    type: automated
    schedule: "0 */6 * * *"  # Every 6 hours
    retention: 30  # days
    storage:
      primary: s3://eidolon-backups-primary
      secondary: s3://eidolon-backups-dr
    encryption: AES-256-GCM
    
  redis:
    type: rdb_snapshot
    schedule: "*/15 * * * *"  # Every 15 minutes
    retention: 7
    storage: s3://eidolon-backups-primary/redis
    
  elasticsearch:
    type: snapshot
    schedule: "0 2 * * *"  # Daily at 2 AM
    retention: 14
    repository: eidolon-es-snapshots
    
  configuration:
    type: git
    repository: github.com/eidolon/config-backup
    branch: main
    encryption: sops
```

### Cross-Region Replication

```bash
# S3 replication configuration
aws s3api put-bucket-replication \
  --bucket eidolon-backups-primary \
  --replication-configuration '{
    "Role": "arn:aws:iam::ACCOUNT:role/s3-replication-role",
    "Rules": [{
      "Status": "Enabled",
      "Priority": 1,
      "DeleteMarkerReplication": { "Status": "Enabled" },
      "Filter": { "Prefix": "" },
      "Destination": {
        "Bucket": "arn:aws:s3:::eidolon-backups-dr",
        "ReplicationTime": { "Status": "Enabled", "Time": { "Minutes": 15 } },
        "Metrics": { "Status": "Enabled", "EventThreshold": { "Minutes": 15 } }
      }
    }]
  }'
```

---

## 4. DR Region Setup

### Infrastructure Requirements

```hcl
# terraform/dr/main.tf
module "eidolon_dr" {
  source = "../modules/eidolon-cluster"
  
  region            = "us-west-2"
  environment       = "dr"
  cluster_name      = "eidolon-dr"
  
  # Scaled down for cost savings (scaled up during failover)
  min_nodes         = 1
  max_nodes         = 10
  desired_nodes     = 1
  
  # Enable warm standby
  warm_standby      = true
  database_replica  = true
  redis_replica     = true
  
  # DR-specific settings
  rds_multi_az      = true
  elasticache_replicas = 1
}
```

### Database Replication

```sql
-- Primary region: Enable logical replication
ALTER SYSTEM SET wal_level = 'logical';
ALTER SYSTEM SET max_wal_senders = 10;
ALTER SYSTEM SET max_replication_slots = 10;

-- Create replication slot
SELECT pg_create_logical_replication_slot('eidolon_dr_slot', 'pgoutput');

-- Create publication
CREATE PUBLICATION eidolon_dr_pub FOR ALL TABLES;
```

```sql
-- DR region: Create subscription
CREATE SUBSCRIPTION eidolon_dr_sub
  CONNECTION 'host=primary-db.eidolon.internal port=5432 dbname=eidolon user=replicator password=xxx'
  PUBLICATION eidolon_dr_pub
  WITH (copy_data = true, synchronous_commit = 'off');
```

---

## 5. Failover Procedures

### Automated Failover

```python
#!/usr/bin/env python3
# scripts/automated-failover.py

import boto3
import subprocess
import time
from datetime import datetime

class DisasterRecovery:
    def __init__(self):
        self.route53 = boto3.client('route53')
        self.rds = boto3.client('rds')
        self.eks = boto3.client('eks')
        
    def check_primary_health(self) -> bool:
        """Check if primary region is healthy."""
        try:
            response = subprocess.run(
                ['curl', '-s', '-o', '/dev/null', '-w', '%{http_code}', 
                 'https://api.eidolon.io/health'],
                capture_output=True,
                timeout=10
            )
            return response.stdout.decode() == '200'
        except Exception:
            return False
    
    def promote_dr_database(self):
        """Promote DR database replica to primary."""
        print(f"[{datetime.now()}] Promoting DR database...")
        
        self.rds.promote_read_replica(
            DBInstanceIdentifier='eidolon-db-dr'
        )
        
        # Wait for promotion
        waiter = self.rds.get_waiter('db_instance_available')
        waiter.wait(DBInstanceIdentifier='eidolon-db-dr')
        
        print(f"[{datetime.now()}] DR database promoted successfully")
    
    def update_dns(self):
        """Update DNS to point to DR region."""
        print(f"[{datetime.now()}] Updating DNS records...")
        
        self.route53.change_resource_record_sets(
            HostedZoneId='Z1234567890',
            ChangeBatch={
                'Changes': [{
                    'Action': 'UPSERT',
                    'ResourceRecordSet': {
                        'Name': 'api.eidolon.io',
                        'Type': 'A',
                        'AliasTarget': {
                            'HostedZoneId': 'Z2FDTNDATAQYW2',  # DR ALB
                            'DNSName': 'eidolon-dr-alb.us-west-2.elb.amazonaws.com',
                            'EvaluateTargetHealth': True
                        }
                    }
                }]
            }
        )
        
        print(f"[{datetime.now()}] DNS updated to DR region")
    
    def scale_dr_cluster(self):
        """Scale up DR cluster to handle production traffic."""
        print(f"[{datetime.now()}] Scaling DR cluster...")
        
        subprocess.run([
            'kubectl', '--context', 'eidolon-dr',
            'scale', 'deployment', 'neural-processor',
            '--replicas=5', '-n', 'eidolon-production'
        ])
        
        subprocess.run([
            'kubectl', '--context', 'eidolon-dr',
            'scale', 'deployment', 'frontend',
            '--replicas=3', '-n', 'eidolon-production'
        ])
        
        print(f"[{datetime.now()}] DR cluster scaled successfully")
    
    def execute_failover(self):
        """Execute full failover to DR region."""
        print(f"[{datetime.now()}] Starting DR failover...")
        
        # 1. Promote database
        self.promote_dr_database()
        
        # 2. Scale DR cluster
        self.scale_dr_cluster()
        
        # 3. Update DNS
        self.update_dns()
        
        # 4. Verify services
        time.sleep(60)  # Wait for DNS propagation
        
        if self.check_dr_health():
            print(f"[{datetime.now()}] DR failover completed successfully!")
            self.send_notification("DR failover completed", "success")
        else:
            print(f"[{datetime.now()}] DR failover completed but health check failed!")
            self.send_notification("DR failover completed with issues", "warning")
    
    def check_dr_health(self) -> bool:
        """Verify DR region is serving traffic."""
        try:
            response = subprocess.run(
                ['curl', '-s', '-o', '/dev/null', '-w', '%{http_code}', 
                 'https://dr-api.eidolon.io/health'],
                capture_output=True,
                timeout=10
            )
            return response.stdout.decode() == '200'
        except Exception:
            return False
    
    def send_notification(self, message: str, severity: str):
        """Send notification to ops team."""
        # Implementation for Slack/PagerDuty/email
        pass


if __name__ == '__main__':
    dr = DisasterRecovery()
    
    # Check if failover is needed
    for attempt in range(3):
        if dr.check_primary_health():
            print("Primary region healthy, no failover needed")
            exit(0)
        time.sleep(30)
    
    # Primary unhealthy for 90 seconds, initiate failover
    dr.execute_failover()
```

### Manual Failover Checklist

- [ ] **Confirm primary outage** (not just monitoring issue)
- [ ] **Notify stakeholders** via incident channel
- [ ] **Verify backup freshness** (`./scripts/check-backup-age.sh`)
- [ ] **Promote DR database** (`./scripts/promote-dr-db.sh`)
- [ ] **Scale DR cluster** (`kubectl scale deployment ... --replicas=5`)
- [ ] **Update DNS** (`./scripts/update-dns-dr.sh`)
- [ ] **Verify services** (health checks, smoke tests)
- [ ] **Monitor for 30 minutes** (watch dashboards)
- [ ] **Update status page** (statuspage.io)
- [ ] **Document incident** (create post-mortem issue)

---

## 6. Failback Procedures

### After Primary Recovery

```bash
#!/bin/bash
# scripts/failback-to-primary.sh

echo "Starting failback to primary region..."

# 1. Verify primary region health
echo "Checking primary region health..."
./scripts/verify-primary-health.sh || exit 1

# 2. Sync data from DR to primary
echo "Syncing data from DR to primary..."
pg_dump -h dr-db.eidolon.internal -U eidolon eidolon | \
  psql -h primary-db.eidolon.internal -U eidolon eidolon

# 3. Verify data integrity
echo "Verifying data integrity..."
./scripts/verify-data-integrity.sh

# 4. Scale up primary
echo "Scaling primary cluster..."
kubectl --context eidolon-primary scale deployment neural-processor --replicas=5

# 5. Gradual traffic shift
echo "Shifting traffic to primary (10%)..."
./scripts/update-dns-weights.sh --primary=10 --dr=90
sleep 300

echo "Shifting traffic to primary (50%)..."
./scripts/update-dns-weights.sh --primary=50 --dr=50
sleep 300

echo "Shifting traffic to primary (100%)..."
./scripts/update-dns-weights.sh --primary=100 --dr=0

# 6. Scale down DR
echo "Scaling down DR cluster..."
kubectl --context eidolon-dr scale deployment neural-processor --replicas=1

echo "Failback completed successfully!"
```

---

## 7. Testing Schedule

### DR Drills

| Drill Type | Frequency | Duration | Scope |
|------------|-----------|----------|-------|
| Tabletop exercise | Monthly | 2 hours | Review procedures |
| Component failover | Quarterly | 4 hours | Single service |
| Full DR test | Annually | 8 hours | Complete failover |
| Chaos engineering | Weekly | 1 hour | Random failures |

### Test Procedures

```bash
# Monthly tabletop
./scripts/dr-tabletop.sh --scenario az-failure

# Quarterly component test
./scripts/dr-component-test.sh --component database --dry-run

# Annual full test (during maintenance window)
./scripts/dr-full-test.sh --notify-customers --maintenance-window
```

---

## 8. Communication Plan

### Escalation Matrix

| Severity | Response Time | Notify | Approval Required |
|----------|---------------|--------|-------------------|
| SEV1 (Critical) | 5 minutes | On-call, VP Eng, CEO | None (auto) |
| SEV2 (Major) | 15 minutes | On-call, Team Lead | Team Lead |
| SEV3 (Minor) | 1 hour | On-call | None |

### Communication Templates

**Initial Alert:**
```
🚨 EIDOLON INCIDENT - [SEV LEVEL]

Status: [Investigating/Identified/Monitoring/Resolved]
Impact: [Description of user impact]
Start Time: [TIMESTAMP]
ETA to Resolution: [TIME or "Investigating"]

Updates every 15 minutes at #incident-channel
Status page: https://status.eidolon.io
```

**Resolution:**
```
✅ EIDOLON INCIDENT RESOLVED

Duration: [X hours Y minutes]
Root Cause: [Brief description]
User Impact: [Number of affected users/requests]
Data Loss: [None / X minutes of data]

Post-mortem scheduled for [DATE]
```

---

## 9. Contact Information

### Emergency Contacts

| Role | Name | Phone | Escalation Time |
|------|------|-------|-----------------|
| On-call Engineer | Rotating | +1-555-0001 | Immediate |
| Engineering Manager | [Name] | +1-555-0002 | 15 min |
| VP Engineering | [Name] | +1-555-0003 | 30 min |
| CEO | [Name] | +1-555-0004 | 1 hour |

### External Contacts

- **AWS Support**: Enterprise Support Portal
- **Cloudflare**: 1-888-99-FLARE
- **PagerDuty**: https://eidolon.pagerduty.com

---

## 10. Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-01-30 | Platform Team | Initial DR plan |

**Next Review Date**: 2026-04-30

---

*This document is critical for business continuity. Ensure all team members have read and understood these procedures.*
