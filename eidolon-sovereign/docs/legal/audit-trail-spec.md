# EIDOLON Sovereign - Audit Trail Specification

## Overview

This document specifies the audit trail implementation for EIDOLON to ensure compliance with regulatory requirements (GDPR, SOC 2, HIPAA) and enable security forensics.

---

## Audit Requirements

### Regulatory Compliance

| Regulation | Requirements | Implementation |
|------------|--------------|----------------|
| **GDPR** | Track personal data access and modifications | User activity logs, consent records |
| **SOC 2** | System access logging, change management | Admin actions, config changes |
| **HIPAA** | Access to PHI must be logged | Biometric data access logs |
| **PCI DSS** | Cardholder data access logging | (N/A - no payment data) |

### Retention Periods

| Log Type | Retention | Justification |
|----------|-----------|---------------|
| Security Events | 2 years | SOC 2, incident investigation |
| User Activity | 90 days | GDPR compliance, user rights |
| Admin Actions | 5 years | Change management, compliance |
| API Access | 30 days | Performance analysis |
| Error Logs | 14 days | Debugging |

---

## Audit Event Categories

### 1. Authentication Events

```json
{
  "event_type": "authentication",
  "event_subtype": "login_success",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "actor": {
    "user_id": "usr_123456",
    "email": "user@example.com",
    "ip_address": "192.168.1.100",
    "user_agent": "Mozilla/5.0...",
    "geo_location": {
      "country": "US",
      "region": "CA",
      "city": "San Francisco"
    }
  },
  "resource": {
    "type": "session",
    "id": "sess_789012"
  },
  "metadata": {
    "auth_method": "password",
    "mfa_used": true,
    "session_duration": 3600
  },
  "request_id": "req_abc123",
  "correlation_id": "corr_xyz789"
}
```

**Events tracked:**
- `login_success` - Successful login
- `login_failure` - Failed login attempt
- `logout` - User logout
- `token_refresh` - JWT token refresh
- `password_reset_requested` - Password reset initiated
- `password_reset_completed` - Password successfully reset
- `mfa_enabled` - MFA enabled by user
- `mfa_disabled` - MFA disabled by user
- `session_expired` - Session timeout

### 2. Authorization Events

```json
{
  "event_type": "authorization",
  "event_subtype": "access_denied",
  "timestamp": "2024-01-15T10:31:00.000Z",
  "actor": {
    "user_id": "usr_123456",
    "roles": ["user"],
    "permissions": ["read:own_data"]
  },
  "resource": {
    "type": "biometric_session",
    "id": "bio_456789",
    "owner_id": "usr_999999"
  },
  "action": "read",
  "decision": "denied",
  "reason": "Resource belongs to different user",
  "policy_evaluated": "biometric_access_policy",
  "request_id": "req_def456"
}
```

**Events tracked:**
- `access_granted` - Access permitted
- `access_denied` - Access rejected
- `permission_changed` - User permissions modified
- `role_assigned` - Role added to user
- `role_revoked` - Role removed from user

### 3. Data Access Events

```json
{
  "event_type": "data_access",
  "event_subtype": "biometric_read",
  "timestamp": "2024-01-15T10:32:00.000Z",
  "actor": {
    "user_id": "usr_123456",
    "service": null
  },
  "resource": {
    "type": "biometric_session",
    "id": "bio_456789",
    "data_category": "cursor_tracking",
    "sensitivity": "high"
  },
  "action": "read",
  "records_affected": 1,
  "fields_accessed": ["cursor_positions", "hesitation_data"],
  "purpose": "user_dashboard_view",
  "legal_basis": "consent",
  "request_id": "req_ghi789"
}
```

**Events tracked:**
- `biometric_read` - Reading biometric data
- `biometric_write` - Writing biometric data
- `biometric_delete` - Deleting biometric data
- `pattern_read` - Reading pattern data
- `user_profile_read` - Reading user profile
- `user_profile_update` - Updating user profile
- `export_requested` - Data export (GDPR)
- `deletion_requested` - Data deletion (GDPR)

### 4. Administrative Events

```json
{
  "event_type": "admin_action",
  "event_subtype": "config_change",
  "timestamp": "2024-01-15T10:33:00.000Z",
  "actor": {
    "user_id": "admin_001",
    "roles": ["admin", "sre"],
    "ip_address": "10.0.1.50"
  },
  "resource": {
    "type": "system_config",
    "path": "/api/rate_limits"
  },
  "action": "update",
  "changes": {
    "before": {"rate_limit": 100, "window": 60},
    "after": {"rate_limit": 200, "window": 60}
  },
  "reason": "Increased rate limit for product launch",
  "ticket_reference": "JIRA-1234",
  "approved_by": "admin_002",
  "request_id": "req_jkl012"
}
```

**Events tracked:**
- `config_change` - System configuration modified
- `user_created` - Admin creates user
- `user_disabled` - Admin disables user
- `user_deleted` - Admin deletes user
- `api_key_created` - API key generated
- `api_key_revoked` - API key revoked
- `deployment_started` - New version deployed
- `deployment_completed` - Deployment finished
- `rollback_initiated` - Rollback started

### 5. Security Events

```json
{
  "event_type": "security",
  "event_subtype": "brute_force_detected",
  "timestamp": "2024-01-15T10:34:00.000Z",
  "source_ip": "203.0.113.50",
  "target": {
    "type": "user_account",
    "email": "victim@example.com"
  },
  "details": {
    "attempts": 15,
    "window_seconds": 60,
    "blocked": true,
    "block_duration_seconds": 3600
  },
  "severity": "high",
  "action_taken": "ip_blocked",
  "alert_sent": true,
  "request_id": "req_mno345"
}
```

**Events tracked:**
- `brute_force_detected` - Multiple failed logins
- `rate_limit_exceeded` - Rate limit triggered
- `suspicious_activity` - Anomalous behavior
- `vulnerability_scan_detected` - Scanner activity
- `sql_injection_attempt` - SQL injection blocked
- `xss_attempt` - XSS attack blocked
- `unauthorized_api_access` - Invalid API key
- `certificate_expired` - TLS cert expiry

---

## Data Schema

### PostgreSQL Tables

```sql
-- Main audit log table
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type VARCHAR(50) NOT NULL,
    event_subtype VARCHAR(100) NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Actor information
    actor_user_id VARCHAR(50),
    actor_service VARCHAR(100),
    actor_ip_address INET,
    actor_user_agent TEXT,
    actor_geo_country VARCHAR(2),
    actor_geo_region VARCHAR(100),
    actor_geo_city VARCHAR(100),
    
    -- Resource information
    resource_type VARCHAR(50),
    resource_id VARCHAR(100),
    resource_owner_id VARCHAR(50),
    
    -- Event details
    action VARCHAR(50),
    decision VARCHAR(20),
    reason TEXT,
    
    -- Change tracking
    changes_before JSONB,
    changes_after JSONB,
    
    -- Metadata
    metadata JSONB,
    request_id VARCHAR(100),
    correlation_id VARCHAR(100),
    
    -- Indexing
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_audit_logs_timestamp ON audit_logs (timestamp DESC);
CREATE INDEX idx_audit_logs_event_type ON audit_logs (event_type, event_subtype);
CREATE INDEX idx_audit_logs_actor_user_id ON audit_logs (actor_user_id);
CREATE INDEX idx_audit_logs_resource ON audit_logs (resource_type, resource_id);
CREATE INDEX idx_audit_logs_request_id ON audit_logs (request_id);

-- Convert to TimescaleDB hypertable for efficient time-series queries
SELECT create_hypertable('audit_logs', 'timestamp');

-- Set up compression (for data older than 7 days)
ALTER TABLE audit_logs SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'event_type'
);

SELECT add_compression_policy('audit_logs', INTERVAL '7 days');

-- Set up retention (auto-delete based on event_type)
-- Security events: 2 years
-- User activity: 90 days
CREATE OR REPLACE FUNCTION audit_retention_policy()
RETURNS TRIGGER AS $$
BEGIN
    -- Delete old logs based on event type
    DELETE FROM audit_logs 
    WHERE 
        (event_type = 'data_access' AND timestamp < NOW() - INTERVAL '90 days')
        OR (event_type = 'authentication' AND timestamp < NOW() - INTERVAL '90 days')
        OR (event_type = 'security' AND timestamp < NOW() - INTERVAL '2 years')
        OR (event_type = 'admin_action' AND timestamp < NOW() - INTERVAL '5 years');
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;
```

### Elasticsearch Index Template

```json
{
  "index_patterns": ["audit-logs-*"],
  "settings": {
    "number_of_shards": 3,
    "number_of_replicas": 1,
    "index.lifecycle.name": "audit-logs-policy",
    "index.lifecycle.rollover_alias": "audit-logs"
  },
  "mappings": {
    "properties": {
      "event_type": { "type": "keyword" },
      "event_subtype": { "type": "keyword" },
      "timestamp": { "type": "date" },
      "actor": {
        "properties": {
          "user_id": { "type": "keyword" },
          "service": { "type": "keyword" },
          "ip_address": { "type": "ip" },
          "user_agent": { "type": "text" },
          "geo_location": { "type": "geo_point" }
        }
      },
      "resource": {
        "properties": {
          "type": { "type": "keyword" },
          "id": { "type": "keyword" },
          "owner_id": { "type": "keyword" }
        }
      },
      "action": { "type": "keyword" },
      "decision": { "type": "keyword" },
      "changes": { "type": "object", "enabled": false },
      "metadata": { "type": "object", "enabled": false },
      "request_id": { "type": "keyword" },
      "correlation_id": { "type": "keyword" }
    }
  }
}
```

---

## Implementation

### Python Audit Logger

```python
# audit/logger.py
import json
import uuid
from datetime import datetime
from typing import Any, Dict, Optional
from dataclasses import dataclass, asdict
from enum import Enum

import asyncpg
from elasticsearch import AsyncElasticsearch

class EventType(str, Enum):
    AUTHENTICATION = "authentication"
    AUTHORIZATION = "authorization"
    DATA_ACCESS = "data_access"
    ADMIN_ACTION = "admin_action"
    SECURITY = "security"

@dataclass
class AuditEvent:
    event_type: EventType
    event_subtype: str
    actor_user_id: Optional[str] = None
    actor_service: Optional[str] = None
    actor_ip_address: Optional[str] = None
    actor_user_agent: Optional[str] = None
    resource_type: Optional[str] = None
    resource_id: Optional[str] = None
    resource_owner_id: Optional[str] = None
    action: Optional[str] = None
    decision: Optional[str] = None
    reason: Optional[str] = None
    changes_before: Optional[Dict] = None
    changes_after: Optional[Dict] = None
    metadata: Optional[Dict] = None
    request_id: Optional[str] = None
    correlation_id: Optional[str] = None

class AuditLogger:
    """
    Centralized audit logging service.
    
    Writes to both PostgreSQL (source of truth) and 
    Elasticsearch (fast querying).
    """
    
    def __init__(
        self,
        pg_pool: asyncpg.Pool,
        es_client: Optional[AsyncElasticsearch] = None,
    ):
        self.pg_pool = pg_pool
        self.es_client = es_client
    
    async def log(self, event: AuditEvent) -> str:
        """
        Log an audit event.
        
        Returns the event ID.
        """
        event_id = str(uuid.uuid4())
        timestamp = datetime.utcnow()
        
        # Write to PostgreSQL
        await self._write_to_postgres(event_id, timestamp, event)
        
        # Write to Elasticsearch (async, non-blocking)
        if self.es_client:
            await self._write_to_elasticsearch(event_id, timestamp, event)
        
        return event_id
    
    async def _write_to_postgres(
        self,
        event_id: str,
        timestamp: datetime,
        event: AuditEvent,
    ):
        query = """
            INSERT INTO audit_logs (
                id, event_type, event_subtype, timestamp,
                actor_user_id, actor_service, actor_ip_address, actor_user_agent,
                resource_type, resource_id, resource_owner_id,
                action, decision, reason,
                changes_before, changes_after, metadata,
                request_id, correlation_id
            ) VALUES (
                $1, $2, $3, $4,
                $5, $6, $7, $8,
                $9, $10, $11,
                $12, $13, $14,
                $15, $16, $17,
                $18, $19
            )
        """
        
        await self.pg_pool.execute(
            query,
            event_id,
            event.event_type.value,
            event.event_subtype,
            timestamp,
            event.actor_user_id,
            event.actor_service,
            event.actor_ip_address,
            event.actor_user_agent,
            event.resource_type,
            event.resource_id,
            event.resource_owner_id,
            event.action,
            event.decision,
            event.reason,
            json.dumps(event.changes_before) if event.changes_before else None,
            json.dumps(event.changes_after) if event.changes_after else None,
            json.dumps(event.metadata) if event.metadata else None,
            event.request_id,
            event.correlation_id,
        )
    
    async def _write_to_elasticsearch(
        self,
        event_id: str,
        timestamp: datetime,
        event: AuditEvent,
    ):
        document = {
            "event_id": event_id,
            "event_type": event.event_type.value,
            "event_subtype": event.event_subtype,
            "timestamp": timestamp.isoformat(),
            "actor": {
                "user_id": event.actor_user_id,
                "service": event.actor_service,
                "ip_address": event.actor_ip_address,
                "user_agent": event.actor_user_agent,
            },
            "resource": {
                "type": event.resource_type,
                "id": event.resource_id,
                "owner_id": event.resource_owner_id,
            },
            "action": event.action,
            "decision": event.decision,
            "metadata": event.metadata,
            "request_id": event.request_id,
            "correlation_id": event.correlation_id,
        }
        
        index_name = f"audit-logs-{timestamp.strftime('%Y.%m')}"
        await self.es_client.index(index=index_name, id=event_id, document=document)


# Usage example
async def log_login_success(
    audit_logger: AuditLogger,
    user_id: str,
    ip_address: str,
    user_agent: str,
    request_id: str,
):
    await audit_logger.log(AuditEvent(
        event_type=EventType.AUTHENTICATION,
        event_subtype="login_success",
        actor_user_id=user_id,
        actor_ip_address=ip_address,
        actor_user_agent=user_agent,
        action="login",
        decision="success",
        request_id=request_id,
    ))
```

### FastAPI Middleware

```python
# middleware/audit_middleware.py
from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware

class AuditMiddleware(BaseHTTPMiddleware):
    """Automatically logs API access events."""
    
    def __init__(self, app, audit_logger: AuditLogger):
        super().__init__(app)
        self.audit_logger = audit_logger
    
    async def dispatch(self, request: Request, call_next):
        # Generate request ID
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        
        # Get user info from token
        user_id = getattr(request.state, "user_id", None)
        
        # Process request
        response = await call_next(request)
        
        # Log access (for non-health endpoints)
        if not request.url.path.startswith("/health"):
            await self.audit_logger.log(AuditEvent(
                event_type=EventType.DATA_ACCESS,
                event_subtype="api_access",
                actor_user_id=user_id,
                actor_ip_address=request.client.host,
                actor_user_agent=request.headers.get("User-Agent"),
                resource_type="api_endpoint",
                resource_id=request.url.path,
                action=request.method.lower(),
                decision="success" if response.status_code < 400 else "failure",
                metadata={
                    "status_code": response.status_code,
                    "method": request.method,
                    "path": request.url.path,
                },
                request_id=request_id,
            ))
        
        return response
```

---

## Querying Audit Logs

### Common Queries

```sql
-- All login failures for a user in last 24 hours
SELECT * FROM audit_logs
WHERE event_type = 'authentication'
  AND event_subtype = 'login_failure'
  AND actor_user_id = 'usr_123456'
  AND timestamp > NOW() - INTERVAL '24 hours'
ORDER BY timestamp DESC;

-- All admin actions with changes
SELECT 
    timestamp,
    actor_user_id,
    event_subtype,
    resource_type,
    changes_before,
    changes_after,
    reason
FROM audit_logs
WHERE event_type = 'admin_action'
  AND changes_before IS NOT NULL
  AND timestamp > NOW() - INTERVAL '7 days'
ORDER BY timestamp DESC;

-- Security events by severity
SELECT 
    event_subtype,
    COUNT(*) as count,
    MAX(timestamp) as last_occurrence
FROM audit_logs
WHERE event_type = 'security'
  AND timestamp > NOW() - INTERVAL '24 hours'
GROUP BY event_subtype
ORDER BY count DESC;

-- User's data access history (for GDPR requests)
SELECT 
    timestamp,
    resource_type,
    resource_id,
    action,
    metadata->>'fields_accessed' as fields
FROM audit_logs
WHERE event_type = 'data_access'
  AND actor_user_id = 'usr_123456'
ORDER BY timestamp DESC
LIMIT 1000;
```

### Elasticsearch Queries

```json
// Failed logins from suspicious IPs
{
  "query": {
    "bool": {
      "must": [
        { "term": { "event_type": "authentication" }},
        { "term": { "event_subtype": "login_failure" }}
      ],
      "filter": [
        { "range": { "timestamp": { "gte": "now-24h" }}}
      ]
    }
  },
  "aggs": {
    "by_ip": {
      "terms": { "field": "actor.ip_address", "size": 20 }
    }
  }
}
```

---

## Alerting

### Prometheus Alert Rules

```yaml
groups:
  - name: audit-alerts
    rules:
      - alert: HighFailedLoginRate
        expr: |
          sum(rate(audit_events_total{event_type="authentication",event_subtype="login_failure"}[5m])) > 1
        for: 2m
        labels:
          severity: warning
        annotations:
          summary: "High rate of failed logins"
      
      - alert: AdminConfigChange
        expr: |
          increase(audit_events_total{event_type="admin_action",event_subtype="config_change"}[5m]) > 0
        for: 0m
        labels:
          severity: info
        annotations:
          summary: "Admin configuration change detected"
      
      - alert: BruteForceAttack
        expr: |
          sum by (actor_ip_address) (
            rate(audit_events_total{event_type="authentication",event_subtype="login_failure"}[1m])
          ) > 0.5
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "Potential brute force attack from {{ $labels.actor_ip_address }}"
```

---

## Compliance Reports

### GDPR Data Access Report

```python
async def generate_gdpr_report(user_id: str, audit_logger: AuditLogger) -> dict:
    """Generate GDPR-compliant data access report for a user."""
    
    query = """
        SELECT 
            timestamp,
            event_subtype,
            resource_type,
            resource_id,
            action,
            actor_service,
            metadata
        FROM audit_logs
        WHERE 
            (actor_user_id = $1 OR resource_owner_id = $1)
            AND event_type = 'data_access'
        ORDER BY timestamp DESC
        LIMIT 10000
    """
    
    records = await audit_logger.pg_pool.fetch(query, user_id)
    
    return {
        "user_id": user_id,
        "generated_at": datetime.utcnow().isoformat(),
        "total_records": len(records),
        "access_log": [
            {
                "timestamp": r["timestamp"].isoformat(),
                "activity": r["event_subtype"],
                "resource": f"{r['resource_type']}/{r['resource_id']}",
                "action": r["action"],
                "accessed_by": r["actor_service"] or "self",
            }
            for r in records
        ]
    }
```

---

## Security Considerations

1. **Immutability**: Audit logs must not be modifiable after creation
2. **Encryption**: Logs encrypted at rest (RDS encryption, ES encryption)
3. **Access Control**: Only security team can access raw audit logs
4. **Integrity**: Hash chains or blockchain anchoring for tamper detection
5. **Retention**: Automatic deletion per retention policy
6. **Privacy**: Minimize PII in logs, anonymize where possible
