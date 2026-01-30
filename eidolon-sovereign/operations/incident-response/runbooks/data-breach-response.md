# EIDOLON SOVEREIGN - Data Breach Response Runbook

## ⚠️ CLASSIFICATION: CONFIDENTIAL

This runbook contains sensitive security procedures. Handle according to data classification policy.

---

## 1. Initial Detection and Triage

### 1.1 Breach Indicators

**High Confidence Indicators:**
- Unauthorized data access logs
- Exfiltration patterns in network traffic
- Customer reports of compromised credentials
- Ransomware/malware detection
- Unauthorized API key usage
- Database query anomalies

**Medium Confidence Indicators:**
- Unusual login patterns
- Failed authentication spikes
- Privilege escalation attempts
- New admin accounts created
- Configuration changes by unknown actors

### 1.2 Immediate Actions (First 15 Minutes)

```bash
#!/bin/bash
# BREACH RESPONSE - PHASE 1: CONTAINMENT
# Run immediately upon breach confirmation

# 1. Activate incident response
echo "🚨 ACTIVATING BREACH RESPONSE PROTOCOL"

# 2. Page security team
curl -X POST "https://api.pagerduty.com/incidents" \
  -H "Authorization: Token token=$PAGERDUTY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "incident": {
      "type": "incident",
      "title": "SECURITY BREACH - IMMEDIATE RESPONSE REQUIRED",
      "service": {"type": "service_reference", "id": "SECURITY_SERVICE_ID"},
      "urgency": "high",
      "body": {"type": "incident_body", "details": "Potential data breach detected. All hands required."}
    }
  }'

# 3. Create secure incident channel
# Use out-of-band communication if primary systems compromised

# 4. Document timestamp
echo "Breach response initiated at: $(date -u +"%Y-%m-%dT%H:%M:%SZ")"
```

### 1.3 Triage Checklist

```markdown
## Breach Triage Form

**Date/Time Detected:** _______________
**Detected By:** _______________
**Initial Indicator:** _______________

### Scope Assessment
- [ ] Which systems affected?
- [ ] What data potentially exposed?
- [ ] How many records/users affected?
- [ ] Is breach ongoing or contained?
- [ ] Attack vector identified?

### Data Classification
- [ ] PII (names, emails, addresses)
- [ ] Financial data (payment info)
- [ ] Biometric data
- [ ] Authentication credentials
- [ ] Healthcare data
- [ ] Other sensitive data: _______________

### Geographic Impact
- [ ] EU residents affected (GDPR)
- [ ] California residents (CCPA)
- [ ] Other jurisdictions: _______________
```

---

## 2. Containment Procedures

### 2.1 Network Containment

```bash
#!/bin/bash
# NETWORK ISOLATION SCRIPT
# Execute with caution - may cause service disruption

COMPROMISED_HOSTS="$1"  # Comma-separated list

# 1. Isolate compromised hosts
for host in $(echo $COMPROMISED_HOSTS | tr ',' '\n'); do
    echo "Isolating host: $host"
    
    # Add to quarantine security group (AWS)
    aws ec2 modify-instance-attribute \
        --instance-id $host \
        --groups sg-quarantine
    
    # Block in network policy (Kubernetes)
    kubectl apply -f - <<EOF
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: quarantine-$host
  namespace: production
spec:
  podSelector:
    matchLabels:
      hostname: $host
  policyTypes:
  - Ingress
  - Egress
  ingress: []  # Block all ingress
  egress:
  - to:
    - ipBlock:
        cidr: 10.0.0.0/8  # Allow only internal for forensics
EOF
done

# 2. Rotate all API keys
echo "Rotating API keys..."
aws secretsmanager rotate-secret --secret-id eidolon/api-keys

# 3. Invalidate all sessions
echo "Invalidating sessions..."
redis-cli -h $REDIS_HOST FLUSHDB

# 4. Enable enhanced logging
echo "Enabling enhanced audit logging..."
kubectl set env deployment/neural-processor AUDIT_LEVEL=maximum
```

### 2.2 Account Containment

```python
#!/usr/bin/env python3
"""
Account containment script for security incidents.
Disables potentially compromised accounts while preserving evidence.
"""

import asyncio
import json
from datetime import datetime
from typing import List
import asyncpg
import aioredis

async def contain_accounts(
    compromised_user_ids: List[str],
    db_url: str,
    redis_url: str
):
    """
    Contain compromised accounts without destroying evidence.
    """
    timestamp = datetime.utcnow().isoformat()
    
    # Connect to databases
    db = await asyncpg.connect(db_url)
    redis = await aioredis.from_url(redis_url)
    
    containment_log = []
    
    for user_id in compromised_user_ids:
        try:
            # 1. Capture current state (evidence)
            user_state = await db.fetchrow(
                "SELECT * FROM users WHERE id = $1",
                user_id
            )
            
            # Log original state
            containment_log.append({
                "user_id": user_id,
                "timestamp": timestamp,
                "action": "state_captured",
                "original_state": dict(user_state) if user_state else None
            })
            
            # 2. Disable account (soft disable, preserve data)
            await db.execute("""
                UPDATE users 
                SET 
                    account_status = 'security_hold',
                    security_hold_reason = 'breach_investigation',
                    security_hold_timestamp = $2,
                    original_status = account_status
                WHERE id = $1
            """, user_id, timestamp)
            
            # 3. Invalidate all sessions
            session_keys = await redis.keys(f"session:{user_id}:*")
            if session_keys:
                await redis.delete(*session_keys)
            
            # 4. Invalidate all tokens
            await redis.sadd(f"revoked_tokens:{user_id}", "*")
            await redis.expire(f"revoked_tokens:{user_id}", 86400 * 30)  # 30 days
            
            # 5. Block new authentication
            await redis.set(
                f"auth_blocked:{user_id}",
                json.dumps({
                    "reason": "security_investigation",
                    "timestamp": timestamp
                }),
                ex=86400 * 30  # 30 days
            )
            
            containment_log.append({
                "user_id": user_id,
                "timestamp": timestamp,
                "action": "account_contained",
                "sessions_invalidated": len(session_keys)
            })
            
            print(f"✓ Contained account: {user_id}")
            
        except Exception as e:
            containment_log.append({
                "user_id": user_id,
                "timestamp": timestamp,
                "action": "containment_failed",
                "error": str(e)
            })
            print(f"✗ Failed to contain: {user_id} - {e}")
    
    # Save containment log
    log_path = f"/var/log/security/containment_{timestamp}.json"
    with open(log_path, 'w') as f:
        json.dump(containment_log, f, indent=2, default=str)
    
    await db.close()
    await redis.close()
    
    return containment_log


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) < 2:
        print("Usage: contain_accounts.py user_id1,user_id2,...")
        sys.exit(1)
    
    user_ids = sys.argv[1].split(',')
    
    asyncio.run(contain_accounts(
        user_ids,
        db_url="postgresql://...",
        redis_url="redis://..."
    ))
```

### 2.3 Data Containment

```sql
-- DATA CONTAINMENT PROCEDURES
-- Execute as security DBA only

-- 1. Create forensic snapshot before any changes
CREATE TABLE forensic_snapshot_YYYYMMDD AS 
SELECT * FROM users WHERE id IN (SELECT user_id FROM compromised_accounts);

CREATE TABLE forensic_audit_YYYYMMDD AS
SELECT * FROM audit_log 
WHERE timestamp >= NOW() - INTERVAL '30 days'
AND user_id IN (SELECT user_id FROM compromised_accounts);

-- 2. Mark data as under investigation
UPDATE users 
SET data_status = 'investigation_hold'
WHERE id IN (SELECT user_id FROM compromised_accounts);

-- 3. Prevent deletion during investigation
CREATE POLICY investigation_hold_policy ON users
FOR DELETE
USING (data_status != 'investigation_hold');

-- 4. Enhanced audit logging
ALTER TABLE users ENABLE TRIGGER audit_all_changes;
```

---

## 3. Evidence Preservation

### 3.1 Log Collection

```bash
#!/bin/bash
# FORENSIC LOG COLLECTION
# Collects logs for legal/forensic analysis

INCIDENT_ID="$1"
OUTPUT_DIR="/mnt/secure/forensics/$INCIDENT_ID"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

mkdir -p "$OUTPUT_DIR"
chmod 700 "$OUTPUT_DIR"

echo "Collecting forensic evidence for incident: $INCIDENT_ID"

# 1. Application logs
echo "Collecting application logs..."
kubectl logs -l app=neural-processor --all-containers --since=72h \
    > "$OUTPUT_DIR/app_logs_$TIMESTAMP.log"

kubectl logs -l app=frontend --all-containers --since=72h \
    > "$OUTPUT_DIR/frontend_logs_$TIMESTAMP.log"

# 2. Audit logs
echo "Collecting audit logs..."
aws logs filter-log-events \
    --log-group-name /eidolon/audit \
    --start-time $(($(date +%s) - 259200))000 \
    --output json > "$OUTPUT_DIR/audit_logs_$TIMESTAMP.json"

# 3. Database query logs
echo "Collecting database logs..."
aws rds download-db-log-file-portion \
    --db-instance-identifier eidolon-production \
    --log-file-name postgresql.log \
    --output text > "$OUTPUT_DIR/db_logs_$TIMESTAMP.log"

# 4. Network flow logs
echo "Collecting network flow logs..."
aws logs filter-log-events \
    --log-group-name /aws/vpc/flowlogs \
    --start-time $(($(date +%s) - 259200))000 \
    --output json > "$OUTPUT_DIR/flow_logs_$TIMESTAMP.json"

# 5. AWS CloudTrail (API calls)
echo "Collecting CloudTrail logs..."
aws cloudtrail lookup-events \
    --start-time $(date -d '3 days ago' --iso-8601) \
    --output json > "$OUTPUT_DIR/cloudtrail_$TIMESTAMP.json"

# 6. Kubernetes events
echo "Collecting Kubernetes events..."
kubectl get events -A --sort-by='.lastTimestamp' \
    > "$OUTPUT_DIR/k8s_events_$TIMESTAMP.log"

# 7. Calculate hashes for integrity
echo "Calculating evidence hashes..."
find "$OUTPUT_DIR" -type f -exec sha256sum {} \; \
    > "$OUTPUT_DIR/evidence_hashes.sha256"

# 8. Create tamper-evident archive
echo "Creating sealed evidence archive..."
tar -cvf "$OUTPUT_DIR.tar" "$OUTPUT_DIR"
sha256sum "$OUTPUT_DIR.tar" > "$OUTPUT_DIR.tar.sha256"

# 9. Upload to secure evidence storage
aws s3 cp "$OUTPUT_DIR.tar" \
    "s3://eidolon-security-evidence/$INCIDENT_ID/" \
    --sse aws:kms \
    --sse-kms-key-id alias/evidence-encryption

echo "Evidence collection complete: $OUTPUT_DIR.tar"
echo "Hash: $(cat $OUTPUT_DIR.tar.sha256)"
```

### 3.2 Memory Forensics

```bash
#!/bin/bash
# MEMORY DUMP COLLECTION (for compromised hosts)
# Requires root access and forensic tools

HOST_IP="$1"
INCIDENT_ID="$2"
OUTPUT_DIR="/mnt/secure/forensics/$INCIDENT_ID/memory"

mkdir -p "$OUTPUT_DIR"

# SSH to compromised host and dump memory
ssh -o StrictHostKeyChecking=no root@$HOST_IP << 'REMOTE_SCRIPT'
# Install LiME if not present
if ! lsmod | grep -q lime; then
    apt-get install -y lime-forensics-dkms
fi

# Create memory dump
insmod /lib/modules/$(uname -r)/updates/dkms/lime.ko \
    "path=/tmp/memory.lime format=lime"
REMOTE_SCRIPT

# Transfer memory dump
scp root@$HOST_IP:/tmp/memory.lime "$OUTPUT_DIR/memory_$HOST_IP.lime"

# Calculate hash
sha256sum "$OUTPUT_DIR/memory_$HOST_IP.lime" > "$OUTPUT_DIR/memory_$HOST_IP.lime.sha256"

echo "Memory dump collected for $HOST_IP"
```

---

## 4. Notification Requirements

### 4.1 Notification Timeline

| Jurisdiction | Authority | Deadline | Trigger |
|--------------|-----------|----------|---------|
| GDPR (EU) | Supervisory Authority | 72 hours | Personal data breach |
| GDPR (EU) | Data Subjects | Without undue delay | High risk to rights |
| CCPA (CA) | California AG | Expeditiously | >500 CA residents |
| CCPA (CA) | Affected Persons | Expeditiously | Personal info breach |
| HIPAA (US) | HHS | 60 days | PHI breach >500 |
| PCI-DSS | Card Brands | 24-72 hours | Payment data |

### 4.2 Notification Templates

#### Regulatory Notification (GDPR)

```markdown
# Data Breach Notification to Supervisory Authority

**Organization:** EIDOLON Sovereign Ltd.
**DPO Contact:** dpo@eidolon.dev
**Date of Notification:** [DATE]

## 1. Nature of Breach
[Description of breach, categories of data, approximate number of records]

## 2. Categories of Data Subjects
- Registered users
- [Other categories]

## 3. Categories of Personal Data
- Email addresses
- Biometric patterns (derived, not raw)
- [Other categories]

## 4. Approximate Number of Data Subjects
[Number] individuals

## 5. Contact Point
Name: [DPO Name]
Email: dpo@eidolon.dev
Phone: [Phone]

## 6. Consequences of Breach
[Likely consequences]

## 7. Measures Taken
- [Containment actions]
- [Remediation steps]
- [Prevention measures]

## 8. Additional Information
[Any additional relevant information]
```

#### Customer Notification

```markdown
Subject: Important Security Notice from EIDOLON

Dear [Customer Name],

We are writing to inform you of a security incident that may have affected your EIDOLON account.

## What Happened
On [DATE], we detected [brief description of incident]. We immediately took action to secure our systems and investigate the scope of the incident.

## What Information Was Involved
Based on our investigation, the following information may have been accessed:
- [List of data types]

## What We Are Doing
- [Actions taken]
- [Ongoing measures]
- [Preventive steps]

## What You Can Do
1. Change your password at [link]
2. Enable two-factor authentication
3. Monitor your accounts for suspicious activity
4. [Other recommendations]

## For More Information
- Security FAQ: [link]
- Support: security@eidolon.dev
- Phone: [number]

We sincerely apologize for any concern this may cause.

Sincerely,
[Name]
Chief Security Officer
EIDOLON Sovereign
```

### 4.3 Notification Automation

```python
#!/usr/bin/env python3
"""
Automated breach notification system.
Handles regulatory deadlines and customer communications.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import Enum
from typing import List, Optional
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

class Jurisdiction(Enum):
    GDPR_EU = "gdpr_eu"
    CCPA_CA = "ccpa_ca"
    HIPAA_US = "hipaa_us"
    PCI_DSS = "pci_dss"

@dataclass
class BreachNotification:
    incident_id: str
    detected_at: datetime
    jurisdiction: Jurisdiction
    affected_count: int
    data_categories: List[str]
    
    @property
    def deadline(self) -> datetime:
        deadlines = {
            Jurisdiction.GDPR_EU: timedelta(hours=72),
            Jurisdiction.CCPA_CA: timedelta(days=3),
            Jurisdiction.HIPAA_US: timedelta(days=60),
            Jurisdiction.PCI_DSS: timedelta(hours=72),
        }
        return self.detected_at + deadlines[self.jurisdiction]
    
    @property
    def hours_remaining(self) -> float:
        delta = self.deadline - datetime.utcnow()
        return delta.total_seconds() / 3600

class NotificationManager:
    def __init__(self, smtp_config: dict):
        self.smtp = smtp_config
        self.notifications_sent = []
    
    def check_deadlines(self, notifications: List[BreachNotification]):
        """Check and alert on approaching deadlines."""
        for notif in notifications:
            if notif.hours_remaining <= 24:
                self.send_deadline_alert(notif)
    
    def send_deadline_alert(self, notification: BreachNotification):
        """Send urgent deadline alert to legal/security teams."""
        subject = f"⚠️ BREACH NOTIFICATION DEADLINE: {notification.hours_remaining:.1f} hours"
        body = f"""
URGENT: Regulatory notification deadline approaching

Incident: {notification.incident_id}
Jurisdiction: {notification.jurisdiction.value}
Deadline: {notification.deadline.isoformat()}
Hours Remaining: {notification.hours_remaining:.1f}
Affected Count: {notification.affected_count}
Data Categories: {', '.join(notification.data_categories)}

ACTION REQUIRED: Complete and submit regulatory notification immediately.
        """
        
        self._send_email(
            to=["legal@eidolon.dev", "security@eidolon.dev", "ceo@eidolon.dev"],
            subject=subject,
            body=body,
            priority="high"
        )
    
    def send_customer_notifications(
        self,
        incident_id: str,
        affected_users: List[dict],
        template: str
    ):
        """Send breach notifications to affected customers."""
        for user in affected_users:
            personalized = template.format(
                name=user.get('name', 'Valued Customer'),
                email=user['email'],
                affected_data=', '.join(user.get('affected_data', []))
            )
            
            self._send_email(
                to=[user['email']],
                subject="Important Security Notice from EIDOLON",
                body=personalized
            )
            
            self.notifications_sent.append({
                "incident_id": incident_id,
                "user_id": user['id'],
                "sent_at": datetime.utcnow().isoformat()
            })
    
    def _send_email(
        self,
        to: List[str],
        subject: str,
        body: str,
        priority: str = "normal"
    ):
        msg = MIMEMultipart()
        msg['Subject'] = subject
        msg['From'] = self.smtp['from']
        msg['To'] = ', '.join(to)
        
        if priority == "high":
            msg['X-Priority'] = '1'
        
        msg.attach(MIMEText(body, 'plain'))
        
        with smtplib.SMTP(self.smtp['host'], self.smtp['port']) as server:
            server.starttls()
            server.login(self.smtp['user'], self.smtp['password'])
            server.send_message(msg)
```

---

## 5. Recovery Procedures

### 5.1 System Recovery

```bash
#!/bin/bash
# POST-BREACH RECOVERY PROCEDURES

# 1. Verify clean state
echo "Running security scan..."
trivy image eidolon/neural-processor:latest
trivy image eidolon/frontend:latest

# 2. Rotate all secrets
echo "Rotating secrets..."
./scripts/rotate-all-secrets.sh

# 3. Deploy from verified clean images
echo "Deploying verified images..."
kubectl set image deployment/neural-processor \
    neural-processor=eidolon/neural-processor:$VERIFIED_TAG

kubectl set image deployment/frontend \
    frontend=eidolon/frontend:$VERIFIED_TAG

# 4. Re-enable services gradually
echo "Enabling services..."
kubectl scale deployment/neural-processor --replicas=1
sleep 60
kubectl scale deployment/neural-processor --replicas=3

# 5. Verify functionality
echo "Running health checks..."
./scripts/full-health-check.sh

# 6. Monitor for anomalies
echo "Enhanced monitoring enabled for 30 days"
kubectl set env deployment/neural-processor SECURITY_MONITORING=enhanced
```

### 5.2 Account Recovery

```python
#!/usr/bin/env python3
"""
Restore accounts after security investigation completes.
"""

async def restore_accounts(
    user_ids: List[str],
    require_password_reset: bool = True,
    require_2fa_setup: bool = True
):
    """Restore accounts with enhanced security requirements."""
    
    for user_id in user_ids:
        # 1. Verify investigation complete
        investigation = await get_investigation_status(user_id)
        if investigation.status != 'cleared':
            print(f"Skipping {user_id}: investigation not complete")
            continue
        
        # 2. Restore account with security requirements
        await db.execute("""
            UPDATE users 
            SET 
                account_status = 'active',
                security_hold_reason = NULL,
                must_reset_password = $2,
                must_setup_2fa = $3,
                restored_at = NOW(),
                restored_by = 'security_team'
            WHERE id = $1
        """, user_id, require_password_reset, require_2fa_setup)
        
        # 3. Send recovery email
        await send_recovery_email(user_id)
        
        # 4. Log restoration
        await audit_log.write({
            "event": "account_restored",
            "user_id": user_id,
            "timestamp": datetime.utcnow()
        })
        
        print(f"✓ Restored account: {user_id}")
```

---

## 6. Post-Incident

### 6.1 Post-Mortem Requirements

```markdown
# Security Incident Post-Mortem Template

**Incident ID:** SEC-YYYY-XXX
**Date:** [Date]
**Severity:** [Critical/High/Medium]
**Classification:** [Confidential]

## Executive Summary
[1-2 paragraph summary for leadership]

## Timeline
| Time (UTC) | Event |
|------------|-------|
| YYYY-MM-DD HH:MM | [Event] |

## Root Cause Analysis
### Technical Root Cause
[Detailed technical explanation]

### Contributing Factors
1. [Factor 1]
2. [Factor 2]

## Impact Assessment
- Users affected: X
- Data exposed: [categories]
- Financial impact: $X
- Reputational impact: [assessment]

## Response Evaluation
### What Went Well
- [Item]

### What Could Be Improved
- [Item]

## Remediation Actions
| Action | Owner | Due Date | Status |
|--------|-------|----------|--------|
| [Action] | [Name] | [Date] | [Status] |

## Prevention Measures
[Long-term changes to prevent recurrence]

## Lessons Learned
[Key takeaways for the organization]
```

### 6.2 Remediation Tracking

| Category | Actions |
|----------|---------|
| Immediate (24h) | Contain, preserve evidence, initial notification |
| Short-term (1 week) | Complete notifications, patch vulnerabilities |
| Medium-term (1 month) | Implement additional controls, complete forensics |
| Long-term (3+ months) | Architecture improvements, policy updates |

---

## 7. Emergency Contacts

| Role | Contact | Availability |
|------|---------|--------------|
| CISO | [Phone] | 24/7 |
| Legal Counsel | [Phone] | 24/7 during incident |
| External Forensics | [Firm Name] [Phone] | On retainer |
| PR/Communications | [Phone] | 24/7 during incident |
| Insurance | [Broker] [Phone] | Business hours |
| Law Enforcement | Local FBI field office | As needed |

---

*Last Updated: 2026-01-30*
*Classification: CONFIDENTIAL*
*Review Cycle: Quarterly*
