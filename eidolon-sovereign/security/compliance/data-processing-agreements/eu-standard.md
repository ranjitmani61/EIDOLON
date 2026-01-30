# EIDOLON SOVEREIGN - EU Standard Data Processing Agreement

## General Data Protection Regulation (GDPR) Compliance

**Agreement Version:** 2.0
**Effective Date:** January 1, 2026
**Last Updated:** January 30, 2026
**Document Reference:** EIDOLON-DPA-EU-2026

---

## PART A: GENERAL CLAUSES

### 1. Purpose and Scope

This Data Processing Agreement ("DPA") governs the processing of personal data by EIDOLON Sovereign ("Processor" or "Data Processor") on behalf of its customers ("Controller" or "Data Controller") in accordance with:

- Regulation (EU) 2016/679 (General Data Protection Regulation - "GDPR")
- Applicable EU Member State data protection laws
- Standard Contractual Clauses (Commission Implementing Decision (EU) 2021/914)

This DPA is incorporated into and forms part of the Terms of Service between EIDOLON Sovereign and the Controller.

### 2. Definitions

**"Personal Data"**: Any information relating to an identified or identifiable natural person ('data subject').

**"Processing"**: Any operation performed on personal data, whether or not by automated means.

**"Data Subject"**: An identified or identifiable natural person whose personal data is processed.

**"Sub-processor"**: Any processor engaged by EIDOLON Sovereign to process personal data on behalf of the Controller.

**"Supervisory Authority"**: An independent public authority established by an EU Member State pursuant to Article 51 GDPR.

**"Personal Data Breach"**: A breach of security leading to accidental or unlawful destruction, loss, alteration, unauthorized disclosure of, or access to, personal data.

**"Special Categories of Personal Data"**: Personal data revealing racial or ethnic origin, political opinions, religious or philosophical beliefs, trade union membership, genetic data, biometric data for identification, health data, or data concerning sex life or sexual orientation.

---

## PART B: DATA PROCESSING TERMS

### 3. Roles and Responsibilities

#### 3.1 Controller Responsibilities

The Controller:
- Determines the purposes and means of processing personal data
- Ensures lawful basis for processing under Article 6 GDPR
- Provides data subjects with required information under Articles 13-14 GDPR
- Handles data subject requests (with Processor's assistance)
- Maintains records of processing activities under Article 30 GDPR
- Conducts Data Protection Impact Assessments where required
- Notifies Supervisory Authority of data breaches where required

#### 3.2 Processor Responsibilities

EIDOLON Sovereign as Processor:
- Processes personal data only on documented instructions from Controller
- Ensures personnel authorized to process data are bound by confidentiality
- Implements appropriate technical and organizational security measures
- Assists Controller in responding to data subject requests
- Assists Controller with security, breach notification, and DPIAs
- Deletes or returns personal data upon termination
- Provides information necessary to demonstrate compliance
- Allows and contributes to audits conducted by Controller

### 4. Subject Matter and Details of Processing

#### 4.1 Categories of Data Subjects

- Controller's end users (individuals using EIDOLON services)
- Controller's employees (if applicable)
- Controller's contractors (if applicable)

#### 4.2 Categories of Personal Data

| Category | Description | Special Category |
|----------|-------------|------------------|
| Identifiers | Name, email, user ID, IP address | No |
| Account Data | Username, encrypted password, preferences | No |
| Usage Data | Feature usage, session duration, interaction logs | No |
| Behavioral Patterns | Cursor movement patterns, hesitation data* | No** |
| Technical Data | Device type, browser, OS, screen resolution | No |
| Communication Data | Support tickets, feedback | No |

*Behavioral patterns are derived signals, not raw biometric data.
**Behavioral patterns as processed by EIDOLON do not constitute biometric data under GDPR Article 9 as they are not used for identification purposes.

#### 4.3 Processing Operations

- Collection via EIDOLON interface
- Storage on secure cloud infrastructure
- Analysis for service functionality
- Aggregation for analytics (anonymized)
- Deletion upon request or retention expiry

#### 4.4 Duration of Processing

Processing continues for the duration of the service agreement plus the retention period specified in Section 12.

---

## PART C: SECURITY MEASURES

### 5. Technical and Organizational Measures

EIDOLON Sovereign implements the following measures per Article 32 GDPR:

#### 5.1 Confidentiality

| Measure | Implementation |
|---------|----------------|
| Access Control | Role-based access, multi-factor authentication |
| Encryption at Rest | AES-256 for all stored data |
| Encryption in Transit | TLS 1.3 for all communications |
| Network Security | Firewalls, intrusion detection, VPC isolation |
| Physical Security | SOC 2 Type II certified data centers |

#### 5.2 Integrity

| Measure | Implementation |
|---------|----------------|
| Input Validation | Server-side validation, sanitization |
| Change Management | Version control, code review, testing |
| Audit Logging | Immutable logs, tamper detection |
| Data Validation | Checksums, integrity monitoring |

#### 5.3 Availability

| Measure | Implementation |
|---------|----------------|
| Redundancy | Multi-AZ deployment, auto-failover |
| Backup | Daily encrypted backups, geo-redundant |
| Disaster Recovery | RTO < 4 hours, RPO < 1 hour |
| Monitoring | 24/7 monitoring, automated alerting |

#### 5.4 Resilience

| Measure | Implementation |
|---------|----------------|
| Load Balancing | Auto-scaling, traffic distribution |
| DDoS Protection | Cloud-based DDoS mitigation |
| Incident Response | Documented procedures, trained team |
| Business Continuity | Tested BCP, regular drills |

### 6. Personnel Security

- Background checks for personnel with data access
- Mandatory data protection training
- Confidentiality agreements
- Access revocation upon termination
- Regular security awareness programs

---

## PART D: SUB-PROCESSING

### 7. Sub-processor Engagement

#### 7.1 General Authorization

The Controller grants EIDOLON Sovereign general authorization to engage sub-processors, subject to:
- Notification of new sub-processors
- Objection period of 30 days
- Same data protection obligations as this DPA

#### 7.2 Current Sub-processors

| Sub-processor | Location | Service | Data Processed |
|---------------|----------|---------|----------------|
| Amazon Web Services | EU (Frankfurt) | Infrastructure | All categories |
| Cloudflare | EU | CDN, Security | Technical data |
| Stripe | EU (Ireland) | Payment | Billing data |
| Sentry | EU | Error tracking | Technical data |
| Intercom | EU | Support | Communication data |

#### 7.3 Sub-processor Changes

Controller will be notified via:
- Email to designated contact
- Updates to https://eidolon.dev/legal/sub-processors
- Minimum 30 days before engagement

#### 7.4 Objection Process

If Controller objects to a new sub-processor:
1. Submit written objection within 30 days
2. EIDOLON will work to address concerns
3. If unresolved, Controller may terminate affected services
4. Termination without penalty within 30 days

---

## PART E: DATA SUBJECT RIGHTS

### 8. Assistance with Data Subject Requests

EIDOLON Sovereign will assist Controller with:

| Right | GDPR Article | Assistance Provided |
|-------|--------------|---------------------|
| Access | 15 | Data export tools, response templates |
| Rectification | 16 | Self-service correction, support assistance |
| Erasure | 17 | Deletion tools, verification process |
| Restriction | 18 | Processing suspension capability |
| Portability | 20 | Machine-readable export (JSON) |
| Objection | 21 | Opt-out mechanisms |
| Automated Decisions | 22 | Human review process |

### 9. Response Process

- Controller notifies Processor of data subject request
- Processor responds within 5 business days
- Processor provides requested information/action
- Controller communicates with data subject

If request received directly by Processor:
- Processor redirects to Controller (unless instructed otherwise)
- Processor notifies Controller within 3 business days

---

## PART F: DATA BREACH

### 10. Personal Data Breach Notification

#### 10.1 Processor to Controller Notification

EIDOLON Sovereign will notify Controller of a personal data breach:
- **Timing**: Without undue delay, maximum 48 hours after becoming aware
- **Method**: Email to designated security contact, followed by formal written notice
- **Content**: Nature of breach, categories and number affected, consequences, measures taken

#### 10.2 Notification Content

Initial notification will include (where known):
1. Description of the nature of the breach
2. Name and contact details of DPO/contact point
3. Likely consequences of the breach
4. Measures taken or proposed to address the breach

#### 10.3 Ongoing Communication

- Updates as investigation progresses
- Final incident report within 30 days
- Root cause analysis and remediation plan
- Evidence for Controller's regulatory notifications

#### 10.4 Controller Responsibilities

Controller is responsible for:
- Determining notification to Supervisory Authority (Article 33)
- Determining communication to data subjects (Article 34)
- Maintaining breach register

---

## PART G: INTERNATIONAL TRANSFERS

### 11. Data Transfers Outside EEA

#### 11.1 Default Position

Personal data is stored and processed within the European Economic Area (EEA).

#### 11.2 Transfer Mechanisms (if required)

For any transfers outside EEA, EIDOLON ensures:

| Mechanism | Application |
|-----------|-------------|
| Adequacy Decision | Transfers to approved countries |
| Standard Contractual Clauses | Transfers to US sub-processors |
| Binding Corporate Rules | Intra-group transfers |
| Explicit Consent | Specific, informed consent |

#### 11.3 Supplementary Measures

For transfers relying on SCCs:
- Encryption of data in transit and at rest
- Access controls limiting foreign government access
- Legal challenge commitment for access requests
- Transparency reporting

#### 11.4 Post-Schrems II Compliance

EIDOLON conducts Transfer Impact Assessments for each transfer, evaluating:
- Laws of destination country
- Effectiveness of transfer mechanism
- Supplementary measures required

---

## PART H: DATA RETENTION

### 12. Retention and Deletion

#### 12.1 Retention Periods

| Data Category | Retention Period | Basis |
|---------------|------------------|-------|
| Account Data | Duration of account + 30 days | Service provision |
| Usage Data | 2 years | Legitimate interest |
| Behavioral Patterns | 90 days or session | Service functionality |
| Billing Records | 7 years | Legal obligation |
| Support Data | 5 years | Legitimate interest |
| Audit Logs | 1 year | Security compliance |

#### 12.2 Upon Termination

At Controller's choice (to be communicated within 30 days of termination):

**Option A: Return**
- Personal data exported in standard format
- Deletion after confirmed receipt
- Certification of deletion provided

**Option B: Deletion**
- Secure deletion within 90 days
- Certification of deletion provided
- Backup purge within 180 days

---

## PART I: AUDIT AND COMPLIANCE

### 13. Audit Rights

#### 13.1 Information Provision

EIDOLON Sovereign will provide:
- Current security certifications (SOC 2 Type II, ISO 27001)
- Penetration test summaries
- Compliance reports
- Responses to security questionnaires

#### 13.2 On-site Audits

Controller may conduct or commission audits, subject to:
- 30 days written notice
- Reasonable scope and duration
- Confidentiality obligations
- Cost borne by Controller (unless breach found)

#### 13.3 Audit Frequency

- Documentation review: Annually
- On-site audit: Every 2 years or following significant incident

### 14. Certifications

EIDOLON Sovereign maintains:
- ISO/IEC 27001:2022 (Information Security)
- SOC 2 Type II (Security, Availability, Confidentiality)
- ISO/IEC 27701:2019 (Privacy Information Management)

---

## PART J: LIABILITY AND INDEMNIFICATION

### 15. Liability

#### 15.1 Processor Liability

EIDOLON Sovereign is liable for damages caused by processing that:
- Violates GDPR obligations specific to processors
- Acts outside or contrary to Controller's lawful instructions

#### 15.2 Limitation of Liability

Liability under this DPA is subject to the limitations in the main Terms of Service, except that limitations do not apply to:
- Deliberate breaches of this DPA
- Gross negligence or willful misconduct
- Liability that cannot be limited by law

---

## PART K: GENERAL PROVISIONS

### 16. Governing Law and Jurisdiction

This DPA is governed by the laws of the Republic of Ireland, without regard to conflict of law principles. Disputes shall be submitted to the courts of Dublin, Ireland.

### 17. Data Protection Officer

EIDOLON Sovereign's Data Protection Officer:
- **Name**: [DPO Name]
- **Email**: dpo@eidolon.dev
- **Address**: [DPO Address]

### 18. Amendment

This DPA may be amended by EIDOLON Sovereign to:
- Comply with legal requirements
- Reflect changes in processing activities
- Improve data protection measures

Material changes require 30 days notice and Controller's opportunity to object.

### 19. Severability

If any provision is found invalid, the remaining provisions remain in effect.

### 20. Entire Agreement

This DPA, together with the Terms of Service, constitutes the entire agreement regarding data processing.

---

## ANNEX I: STANDARD CONTRACTUAL CLAUSES

### Module Two: Controller to Processor

The parties agree that the EU Standard Contractual Clauses (Commission Implementing Decision (EU) 2021/914) are incorporated by reference and apply to transfers of personal data outside the EEA.

**Clause 7 (Optional Docking Clause)**: Included
**Clause 9 (Use of Sub-processors)**: Option 2 (General Written Authorization)
**Clause 11 (Redress)**: Option not used
**Clause 17 (Governing Law)**: Ireland
**Clause 18 (Choice of Forum and Jurisdiction)**: Ireland

**Annex I.A - List of Parties**: As defined in the main agreement
**Annex I.B - Description of Transfer**: As defined in Section 4
**Annex I.C - Competent Supervisory Authority**: Irish Data Protection Commission
**Annex II - Technical and Organisational Measures**: As defined in Section 5

---

## ANNEX II: TECHNICAL AND ORGANISATIONAL MEASURES (DETAILED)

[Reference to Section 5, with detailed technical specifications available upon request]

---

## ANNEX III: LIST OF SUB-PROCESSORS

[Reference to Section 7.2, with detailed information available at https://eidolon.dev/legal/sub-processors]

---

## SIGNATURES

This DPA is effective as of the date the Controller accepts the Terms of Service incorporating this DPA.

**For EIDOLON Sovereign:**

Name: _________________________
Title: _________________________
Date: _________________________

**For Controller:**

Name: _________________________
Title: _________________________
Date: _________________________
Organization: _________________________

---

## VERSION HISTORY

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2024-01-01 | Initial release |
| 1.1 | 2024-07-01 | Updated sub-processor list |
| 2.0 | 2026-01-01 | Major revision for GDPR updates, new SCCs |

---

*This EU Data Processing Agreement complies with GDPR requirements and incorporates the European Commission's Standard Contractual Clauses. For questions, contact dpo@eidolon.dev*

**Document ID:** EIDOLON-DPA-EU-2026-v2.0
**Classification:** Legal/Compliance
**Review Cycle:** Annual
