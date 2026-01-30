# EIDOLON SOVEREIGN - On-Call Escalation Policy

## Overview

This document defines the escalation procedures for incidents affecting EIDOLON services. All team members must be familiar with these procedures before joining the on-call rotation.

---

## 1. Severity Levels

### SEV1 - Critical

**Definition:** Complete service outage or data breach affecting all users

**Examples:**
- Production API returning 5xx for >5 minutes
- Database completely unavailable
- Security breach detected
- Data loss confirmed

**Response Time:** 5 minutes
**Resolution Target:** 1 hour

### SEV2 - Major

**Definition:** Significant degradation affecting >25% of users

**Examples:**
- Pattern crystallization not working
- WebSocket connections dropping >50%
- Authentication failures >10%
- Single availability zone failure

**Response Time:** 15 minutes
**Resolution Target:** 4 hours

### SEV3 - Minor

**Definition:** Limited impact, workarounds available

**Examples:**
- Elevated latency (>500ms p95)
- Non-critical feature broken
- Single service pod restarts
- Monitoring gaps

**Response Time:** 1 hour
**Resolution Target:** 24 hours

### SEV4 - Low

**Definition:** Minimal impact, cosmetic issues

**Examples:**
- Minor UI bugs
- Documentation errors
- Non-production environment issues
- Performance optimization opportunities

**Response Time:** Next business day
**Resolution Target:** 1 week

---

## 2. Escalation Matrix

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        ESCALATION TIMELINE                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  0 min     5 min      15 min     30 min     1 hour     2 hours         │
│    │         │          │          │          │          │              │
│    ▼         ▼          ▼          ▼          ▼          ▼              │
│                                                                         │
│  SEV1:  On-call → Team Lead → Eng Manager → VP Eng → CEO               │
│           └─────────┴───────────┴───────────┴─────────┘                │
│                                                                         │
│  SEV2:  On-call ────→ Team Lead ────────→ Eng Manager                  │
│                                                                         │
│  SEV3:  On-call ──────────────────────→ Team Lead (if needed)          │
│                                                                         │
│  SEV4:  Ticket created, addressed in normal sprint                      │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Contact Information

### Primary On-Call (24/7)

| Week | Primary | Backup |
|------|---------|--------|
| 1 | Engineer A | Engineer B |
| 2 | Engineer B | Engineer C |
| 3 | Engineer C | Engineer D |
| 4 | Engineer D | Engineer A |

**PagerDuty Schedule:** `EIDOLON-Primary-OnCall`

### Escalation Contacts

| Role | Contact Method | Response Time |
|------|---------------|---------------|
| On-Call Engineer | PagerDuty | 5 min |
| Backup On-Call | PagerDuty | 10 min |
| Platform Team Lead | Phone + Slack | 15 min |
| Engineering Manager | Phone + Slack | 30 min |
| VP Engineering | Phone | 1 hour |
| CEO | Phone | 2 hours (SEV1 only) |

### Specialist Contacts

| Area | Contact | When to Escalate |
|------|---------|------------------|
| Database | DBA Team | Any DB issues |
| Security | Security Team | Any security incident |
| ML/Neural | ML Team | Model performance issues |
| Frontend | Frontend Lead | UI/UX critical bugs |
| Infrastructure | Platform Team | Cloud/K8s issues |

---

## 4. Escalation Procedures

### 4.1 Automatic Escalation (PagerDuty)

```yaml
# PagerDuty escalation policy
escalation_policy:
  name: "EIDOLON Production"
  rules:
    - level: 1
      delay: 5
      targets:
        - type: user
          id: primary_oncall
    - level: 2
      delay: 10
      targets:
        - type: user
          id: backup_oncall
    - level: 3
      delay: 15
      targets:
        - type: schedule
          id: team_leads
    - level: 4
      delay: 30
      targets:
        - type: user
          id: engineering_manager
    - level: 5
      delay: 60
      targets:
        - type: user
          id: vp_engineering
```

### 4.2 Manual Escalation

When to manually escalate:
- Incident scope is larger than initially assessed
- Required expertise is not available
- Incident duration exceeds target resolution time
- Customer/business impact is high
- Regulatory/compliance implications

**How to escalate:**
1. Page the next level via PagerDuty
2. Call directly if no response in 5 minutes
3. Document escalation in incident channel
4. Update status page if customer-facing

### 4.3 Executive Escalation (SEV1 Only)

Trigger executive escalation when:
- Complete outage >30 minutes
- Data breach confirmed
- Regulatory notification required
- Major customer impact (enterprise accounts)
- PR/media involvement likely

**Executive notification includes:**
- Incident summary (1-2 sentences)
- Current impact (users affected, revenue impact)
- ETA to resolution
- Actions being taken
- Support needed from leadership

---

## 5. Communication Templates

### Initial Page Response

```
🚨 ACKNOWLEDGED - [INCIDENT-####]
- Severity: SEV[X]
- Investigating: [brief description]
- ETA for update: [X] minutes
- Incident channel: #incident-[date]-[name]
```

### Escalation Request

```
📢 ESCALATING - [INCIDENT-####]
- Current severity: SEV[X]
- Escalating to: [Name/Role]
- Reason: [brief reason]
- Help needed: [specific ask]
```

### Status Update (Every 15-30 min)

```
📊 UPDATE - [INCIDENT-####] - [HH:MM UTC]

Status: [Investigating/Identified/Monitoring/Resolved]
Impact: [X% users affected, Y services impacted]
Current action: [what's being done]
Next update: [time]
```

### Resolution Notice

```
✅ RESOLVED - [INCIDENT-####]

Duration: [X hours Y minutes]
Root cause: [brief description]
Resolution: [what fixed it]
Follow-up: [post-mortem scheduled for DATE]
```

---

## 6. Responsibilities by Role

### On-Call Engineer

- [ ] Acknowledge page within 5 minutes
- [ ] Create incident channel
- [ ] Assess severity and impact
- [ ] Begin initial troubleshooting
- [ ] Escalate if needed
- [ ] Provide regular updates
- [ ] Document actions taken
- [ ] Hand off if shift ends

### Incident Commander (SEV1/SEV2)

- [ ] Own overall incident response
- [ ] Coordinate responders
- [ ] Manage communications
- [ ] Make escalation decisions
- [ ] Interface with stakeholders
- [ ] Ensure documentation
- [ ] Schedule post-mortem

### Subject Matter Expert

- [ ] Provide technical expertise
- [ ] Execute remediation steps
- [ ] Advise on impact and risks
- [ ] Document technical details
- [ ] Participate in post-mortem

### Communications Lead (SEV1)

- [ ] Update status page
- [ ] Draft customer communications
- [ ] Coordinate with support team
- [ ] Handle press inquiries
- [ ] Internal stakeholder updates

---

## 7. Tools and Access

### Required Access

All on-call engineers must have:
- [ ] PagerDuty account configured
- [ ] VPN access tested
- [ ] AWS console access (read + specific write)
- [ ] Kubernetes cluster access
- [ ] Database read access
- [ ] Grafana/Prometheus access
- [ ] Log aggregation access
- [ ] Status page admin access

### Runbook Locations

| System | Runbook |
|--------|---------|
| API Issues | `operations/incident-response/runbooks/api-issues.md` |
| Database | `operations/incident-response/runbooks/database.md` |
| Performance | `operations/incident-response/runbooks/performance-degradation.md` |
| Security | `operations/incident-response/runbooks/data-breach-response.md` |

---

## 8. Post-Incident

### Post-Mortem Timeline

| Severity | Post-Mortem Due | Attendees |
|----------|-----------------|-----------|
| SEV1 | 48 hours | All responders + leadership |
| SEV2 | 1 week | Responders + team leads |
| SEV3 | 2 weeks | Responders |
| SEV4 | Optional | As needed |

### Post-Mortem Template

```markdown
# Incident Post-Mortem: [INCIDENT-####]

## Summary
[1-2 sentence description]

## Timeline
- HH:MM - [Event]
- HH:MM - [Event]

## Root Cause
[Detailed technical explanation]

## Impact
- Users affected: X
- Duration: Y hours
- Revenue impact: $Z

## What Went Well
- [Item]

## What Could Be Improved
- [Item]

## Action Items
- [ ] [Action] - Owner - Due Date

## Lessons Learned
- [Lesson]
```

---

## 9. Policy Updates

This policy is reviewed quarterly. Last update: 2026-01-30

Changes require approval from:
- VP Engineering
- Platform Team Lead
- Security Team Lead

---

*"An escalation is not a failure—it's a feature of robust incident response."*
