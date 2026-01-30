# EIDOLON SOVEREIGN - On-Call Rotation Schedule

## Overview

This document defines the on-call rotation schedule, shift handoff procedures, and guidelines for maintaining healthy on-call practices.

---

## 1. Rotation Structure

### Primary Rotation: Platform Team

**Rotation Length:** 1 week (Monday 09:00 UTC to Monday 09:00 UTC)
**Team Size:** 6 engineers
**Coverage:** 24/7/365

```
┌──────────────────────────────────────────────────────────────┐
│                    2026 ROTATION CALENDAR                    │
├──────────────────────────────────────────────────────────────┤
│  Week    Dates              Primary         Backup           │
├──────────────────────────────────────────────────────────────┤
│  W1      Jan 6-12           Alice           Bob              │
│  W2      Jan 13-19          Bob             Charlie          │
│  W3      Jan 20-26          Charlie         Diana            │
│  W4      Jan 27 - Feb 2     Diana           Eve              │
│  W5      Feb 3-9            Eve             Frank            │
│  W6      Feb 10-16          Frank           Alice            │
│  W7      Feb 17-23          Alice           Bob              │
│  ...     (rotation repeats)                                  │
└──────────────────────────────────────────────────────────────┘
```

### Secondary Rotation: Specialist Teams

#### Database On-Call
**Rotation Length:** 2 weeks
**Team Size:** 3 DBAs
**Escalation Only:** Called when platform team needs DB expertise

#### Security On-Call
**Rotation Length:** 1 week
**Team Size:** 4 security engineers
**Scope:** Security incidents, compliance issues

#### ML/Neural On-Call
**Rotation Length:** 2 weeks
**Team Size:** 3 ML engineers
**Scope:** Model performance, inference issues

---

## 2. Shift Schedule

### Weekly Breakdown

```yaml
on_call_week:
  start: "Monday 09:00 UTC"
  end: "Monday 09:00 UTC (next week)"
  
  shifts:
    weekday:
      business_hours:
        time: "09:00 - 18:00 UTC"
        expectation: "Immediate response (5 min)"
        location: "Office or remote (laptop available)"
      
      evening:
        time: "18:00 - 23:00 UTC"
        expectation: "Response within 15 min"
        location: "Mobile, can be out"
      
      night:
        time: "23:00 - 09:00 UTC"
        expectation: "Response within 15 min"
        location: "Phone nearby, can be asleep"
    
    weekend:
      time: "All day"
      expectation: "Response within 15 min"
      location: "Phone nearby, laptop accessible within 30 min"
```

### Response Time Requirements

| Time Period | SEV1 | SEV2 | SEV3 |
|-------------|------|------|------|
| Business Hours | 5 min | 15 min | 1 hour |
| Evening/Weekend | 10 min | 30 min | 2 hours |
| Night (23:00-07:00) | 15 min | 45 min | Next morning |

---

## 3. Handoff Procedures

### Pre-Handoff Checklist (Outgoing On-Call)

**24 Hours Before:**
- [ ] Review active incidents
- [ ] Document ongoing issues
- [ ] Check pending alerts
- [ ] Prepare handoff notes

**At Handoff:**
- [ ] Join handoff call (30 min sync)
- [ ] Walk through active items
- [ ] Transfer PagerDuty primary
- [ ] Update Slack status
- [ ] Send handoff email

### Handoff Email Template

```markdown
Subject: On-Call Handoff: [DATE] - [Outgoing] → [Incoming]

## Active Issues
- [Issue 1]: Status, next steps
- [Issue 2]: Status, next steps

## Recent Incidents (Past Week)
- [INC-001]: Resolved, post-mortem pending
- [INC-002]: Resolved, no follow-up needed

## Scheduled Maintenance
- [Date/Time]: [Description]

## Alerts to Watch
- [Alert Name]: Has been noisy, consider tuning
- [Alert Name]: New, threshold may need adjustment

## Notes
- [Any context for incoming on-call]

## Contacts
- Outgoing: [Phone] - Available for questions until [Date]
```

### Handoff Meeting Agenda (30 min)

```
0:00 - 0:05  Quick status check
0:05 - 0:15  Walk through active issues
0:15 - 0:20  Review upcoming maintenance
0:20 - 0:25  Discuss noisy alerts
0:25 - 0:30  Questions and handoff completion
```

---

## 4. Coverage During Absences

### Planned Absence

**Request Process:**
1. Submit PTO request at least 2 weeks in advance
2. Find coverage (swap with another rotation member)
3. Update PagerDuty schedule
4. Notify team in #oncall-coordination

**Swap Request Template:**
```
@team On-call swap request:
- My week: [Week X dates]
- Need coverage: [Your name]
- Swapping with: [Their name]
- Their week: [Week Y dates]
- Reason: [PTO/Conference/etc.]

Please confirm: @[swap partner]
```

### Unplanned Absence

**Emergency Procedure:**
1. Immediately page backup on-call
2. Notify team lead
3. Team lead reassigns coverage
4. Update PagerDuty within 1 hour

### Holiday Coverage

```yaml
holiday_schedule:
  major_holidays:
    - "New Year's Day"
    - "Memorial Day"
    - "Independence Day"
    - "Labor Day"
    - "Thanksgiving"
    - "Christmas"
  
  policy:
    compensation: "1.5x comp time"
    voluntary: "Holiday coverage is voluntary first"
    assignment: "If no volunteers, least recent holiday worker assigned"
    advance_notice: "2 weeks minimum"
```

---

## 5. Compensation and Recovery

### On-Call Pay

| Component | Compensation |
|-----------|--------------|
| Weekly stipend | $500/week |
| Page response (outside business hours) | $50/page |
| Incident work (>1 hour) | Hourly rate * 1.5 |
| Holiday coverage | Weekly stipend * 1.5 |

### Recovery Time

```yaml
recovery_policy:
  after_night_incident:
    duration: ">2 hours between 23:00-06:00"
    recovery: "Late start (up to 4 hours) next day"
  
  after_weekend_incident:
    duration: ">4 hours total"
    recovery: "Half day off following week"
  
  high_page_week:
    threshold: ">10 pages"
    recovery: "Skip next rotation (swap with someone)"
```

---

## 6. Alert Management

### Alert Thresholds by Time

```yaml
# PagerDuty service configuration
alert_urgency:
  high_urgency:
    - SEV1 all times
    - SEV2 business hours
  
  low_urgency:
    - SEV2 nights
    - SEV3 all times
    - SEV4 (no page, ticket only)

notification_rules:
  high_urgency:
    - method: "push"
    - method: "phone"
      delay: 3  # minutes
    
  low_urgency:
    - method: "push"
    - method: "email"
      delay: 5
```

### Do Not Disturb (DND) Windows

```yaml
dnd_policy:
  enabled: true
  
  automatic_dnd:
    time: "02:00 - 06:00 local time"
    behavior: "Low-urgency alerts suppressed until morning"
    exception: "SEV1 always pages"
  
  manual_dnd:
    max_duration: "4 hours"
    requires: "Backup acknowledgment"
    approval: "Auto-approved for night hours"
```

---

## 7. Rotation Health Metrics

### Tracked Metrics

| Metric | Target | Red Flag |
|--------|--------|----------|
| Pages per week | <15 | >25 |
| Night pages per week | <3 | >5 |
| Mean time to acknowledge | <10 min | >20 min |
| False positive rate | <20% | >40% |
| Rotation burnout score | <30 | >50 |

### Monthly Review

```markdown
# On-Call Health Review: [Month]

## Statistics
- Total pages: X
- After-hours pages: Y
- Average acknowledgment time: Z min
- False positive rate: W%

## Top Alerting Services
1. [Service A]: N pages
2. [Service B]: M pages

## Action Items
- [ ] Tune [Alert X] threshold
- [ ] Add runbook for [Alert Y]
- [ ] Investigate flaky [Alert Z]

## Team Feedback
- [Collected via survey]
```

---

## 8. Training Requirements

### Before First Rotation

- [ ] Complete incident response training
- [ ] Shadow on-call for 1 full week
- [ ] Pass runbook quiz (80% minimum)
- [ ] Set up all required tools
- [ ] Test PagerDuty notifications
- [ ] Complete access verification

### Ongoing Training

| Frequency | Training |
|-----------|----------|
| Quarterly | Game day / fire drill |
| Bi-annually | New tool training |
| Annually | Incident response certification |
| As needed | New service onboarding |

### Shadow Schedule

```
Week 1: Observe (no pages, watch primary respond)
Week 2: Assisted (primary coaches through pages)
Week 3: Supervised (handle pages, primary reviews)
Week 4: Solo (full rotation with backup available)
```

---

## 9. Tools Configuration

### PagerDuty Setup

```yaml
# Personal PagerDuty configuration
notification_rules:
  - type: push_notification
    delay: 0
  - type: phone_call
    delay: 3
  - type: sms
    delay: 5

contact_methods:
  - type: phone
    number: "+1-XXX-XXX-XXXX"
  - type: email
    address: "oncall@example.com"
  - type: push
    device: "iPhone/Android"
```

### Slack Integration

```
/pd oncall           - Show current on-call
/pd ack              - Acknowledge incident
/pd escalate         - Escalate to next level
/pd snooze 30m       - Snooze for 30 minutes
```

---

## 10. Schedule Changes

### Requesting Changes

**Method:** Submit via PagerDuty or #oncall-coordination

**Allowed Changes:**
- Swaps between team members
- Shift splitting (with approval)
- Temporary coverage

**Approval Required:**
- Adding someone new to rotation
- Removing someone from rotation
- Changing rotation length
- Holiday schedule changes

### Schedule Freeze Periods

No schedule changes during:
- Major product launches (2 weeks before/after)
- Black Friday / Cyber Monday
- Year-end freeze (Dec 20 - Jan 5)
- During active SEV1 incidents

---

## 11. Emergency Contacts

### If You Cannot Respond

1. **First:** Page backup via PagerDuty
2. **Second:** Call backup directly
3. **Third:** Post in #incident-emergency
4. **Fourth:** Call team lead

### 24/7 Escalation Line

**Phone:** +1-888-EIDOLON (emergency only)
**Text:** Same number
**Email:** emergency@eidolon.dev

---

## 12. Policy Updates

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-01-01 | Initial policy |
| 1.1 | 2026-01-15 | Added compensation section |
| 1.2 | 2026-01-30 | Updated DND policy |

**Next Review:** 2026-04-01

---

*"On-call is a team responsibility. Support each other, escalate when needed, and prioritize your well-being."*
