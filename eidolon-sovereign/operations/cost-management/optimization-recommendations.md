# EIDOLON SOVEREIGN - Cost Optimization Recommendations

## Executive Summary

This document outlines cost optimization strategies for EIDOLON infrastructure across AWS services. Implementing these recommendations can reduce monthly costs by 30-50%.

---

## 1. Compute Optimization

### 1.1 EC2/EKS Node Rightsizing

**Current State:**
- Neural processor nodes: m5.4xlarge (16 vCPU, 64GB RAM)
- Average CPU utilization: 35%
- Average memory utilization: 45%

**Recommendations:**

| Current | Recommended | Monthly Savings |
|---------|-------------|-----------------|
| m5.4xlarge x 5 | m5.2xlarge x 5 | $1,200 |
| c5.2xlarge x 3 | c5.xlarge x 4 | $400 |

**Implementation:**
```bash
# Update EKS node group
aws eks update-nodegroup-config \
  --cluster-name eidolon-production \
  --nodegroup-name neural-processors \
  --scaling-config minSize=3,maxSize=8,desiredSize=5

# Update instance types in Terraform
# infrastructure/terraform/prod/main.tf
```

### 1.2 Spot Instances for Non-Critical Workloads

**Eligible workloads:**
- Development/staging environments (100% spot)
- Batch processing jobs (80% spot)
- Non-production testing (100% spot)

**Potential Savings:** 60-70% on eligible workloads

```yaml
# Kubernetes spot instance node group
apiVersion: eksctl.io/v1alpha5
kind: ClusterConfig
metadata:
  name: eidolon-production
nodeGroups:
  - name: spot-workers
    instanceTypes:
      - m5.large
      - m5a.large
      - m5d.large
    spot: true
    minSize: 2
    maxSize: 10
    labels:
      lifecycle: spot
    taints:
      - key: spot
        value: "true"
        effect: NoSchedule
```

### 1.3 Reserved Instances / Savings Plans

**Recommended Commitments:**

| Service | Commitment | Term | Savings |
|---------|------------|------|---------|
| EC2 Compute | $5,000/month | 1 year | 35% |
| RDS PostgreSQL | db.r6g.xlarge | 1 year | 40% |
| ElastiCache Redis | cache.r6g.large | 1 year | 38% |

**Total Annual Savings:** ~$25,000

---

## 2. Database Optimization

### 2.1 RDS Right-Sizing

**Current:** db.r6g.2xlarge ($1,200/month)
**Recommended:** db.r6g.xlarge ($600/month)

**Analysis:**
- Current CPU: 25% average, 60% peak
- Current Memory: 40% average
- IOPS: 3,000 average (provisioned 10,000)

**Action Items:**
1. Reduce IOPS to 5,000 (saves $200/month)
2. Downgrade to xlarge during off-peak (saves $600/month)
3. Implement read replicas for read-heavy queries

### 2.2 Storage Optimization

```sql
-- Identify large tables that can be partitioned
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname || '.' || tablename)) as size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname || '.' || tablename) DESC
LIMIT 10;

-- Implement table partitioning for biometric_data
CREATE TABLE biometric_data_partitioned (
    id BIGINT,
    user_id UUID,
    timestamp TIMESTAMPTZ,
    data JSONB
) PARTITION BY RANGE (timestamp);

-- Create monthly partitions
CREATE TABLE biometric_data_2026_01 PARTITION OF biometric_data_partitioned
    FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
```

### 2.3 Data Lifecycle Management

**Retention Policy:**

| Data Type | Hot (SSD) | Warm (S3 IA) | Archive (Glacier) |
|-----------|-----------|--------------|-------------------|
| Biometric | 30 days | 90 days | 1 year |
| Patterns | 90 days | 1 year | 3 years |
| Logs | 7 days | 30 days | 90 days |
| Analytics | 90 days | 1 year | 5 years |

**Savings:** $500/month in storage costs

---

## 3. Caching Optimization

### 3.1 Redis Cluster Right-Sizing

**Current:** 3 x cache.r6g.xlarge ($900/month)
**Recommended:** 3 x cache.r6g.large ($450/month)

**Justification:**
- Memory utilization: 35%
- Hit rate: 95%
- No performance impact expected

### 3.2 CloudFront CDN Optimization

**Current monthly cost:** $800
**Optimizations:**
1. Increase cache TTL for static assets (85% → 95% hit rate)
2. Enable Brotli compression
3. Use Regional Edge Caches

**Expected savings:** $200/month

---

## 4. Networking Optimization

### 4.1 Data Transfer Reduction

**Current egress:** 5TB/month ($450)

**Optimizations:**
1. Enable VPC endpoints for S3, ECR, CloudWatch
2. Compress API responses (gzip/brotli)
3. Use CloudFront for API caching

```bash
# Create VPC endpoints
aws ec2 create-vpc-endpoint \
  --vpc-id vpc-xxx \
  --service-name com.amazonaws.us-east-1.s3 \
  --route-table-ids rtb-xxx

aws ec2 create-vpc-endpoint \
  --vpc-id vpc-xxx \
  --service-name com.amazonaws.us-east-1.ecr.api \
  --vpc-endpoint-type Interface \
  --subnet-ids subnet-xxx
```

**Savings:** $150/month

### 4.2 NAT Gateway Optimization

**Current:** 3 NAT Gateways ($150/month + data processing)

**Options:**
1. Use NAT instances for dev/staging ($50/month)
2. Implement NAT Gateway sharing across AZs

---

## 5. Observability Cost Optimization

### 5.1 CloudWatch Logs

**Current cost:** $400/month

**Optimizations:**
1. Reduce log retention (30 days → 14 days for non-essential)
2. Filter out health check logs
3. Use log sampling for high-volume endpoints

```yaml
# Fluentd log filtering
<filter kubernetes.**>
  @type grep
  <exclude>
    key log
    pattern /health|readiness|liveness/
  </exclude>
</filter>

# Sample high-volume logs
<filter kubernetes.biometric.**>
  @type sample
  sample_rate 10  # Keep 10%
</filter>
```

**Savings:** $200/month

### 5.2 Prometheus/Grafana Self-Hosted

**Current (managed):** $300/month
**Self-hosted estimate:** $100/month (EC2 + EBS)

---

## 6. Environment-Specific Recommendations

### 6.1 Development Environment

- Use spot instances exclusively
- Scale to zero outside business hours
- Share RDS instance (smaller, multi-tenant)

```bash
# Auto-scale dev to zero at night
aws autoscaling put-scheduled-action \
  --auto-scaling-group-name eidolon-dev-asg \
  --scheduled-action-name scale-down-night \
  --recurrence "0 22 * * MON-FRI" \
  --min-size 0 --max-size 0 --desired-capacity 0

aws autoscaling put-scheduled-action \
  --auto-scaling-group-name eidolon-dev-asg \
  --scheduled-action-name scale-up-morning \
  --recurrence "0 8 * * MON-FRI" \
  --min-size 1 --max-size 3 --desired-capacity 2
```

**Savings:** $800/month

### 6.2 Staging Environment

- Use 50% spot instances
- Smaller instance types
- Shared Elasticsearch cluster

**Savings:** $500/month

---

## 7. Implementation Roadmap

### Phase 1: Quick Wins (Week 1-2)

| Action | Savings | Risk |
|--------|---------|------|
| Reduce log retention | $200/mo | Low |
| Enable compression | $100/mo | Low |
| VPC endpoints | $150/mo | Low |
| Dev scheduling | $400/mo | Low |

**Total Phase 1:** $850/month

### Phase 2: Infrastructure Changes (Week 3-4)

| Action | Savings | Risk |
|--------|---------|------|
| RDS right-sizing | $600/mo | Medium |
| Redis right-sizing | $450/mo | Medium |
| Node right-sizing | $1,200/mo | Medium |

**Total Phase 2:** $2,250/month

### Phase 3: Architecture Optimization (Month 2)

| Action | Savings | Risk |
|--------|---------|------|
| Spot instances (prod) | $1,000/mo | High |
| Reserved capacity | $1,500/mo | Low |
| Data lifecycle | $500/mo | Medium |

**Total Phase 3:** $3,000/month

---

## 8. Cost Monitoring

### 8.1 AWS Cost Explorer Alerts

```bash
# Create budget alert
aws budgets create-budget \
  --account-id $ACCOUNT_ID \
  --budget '{
    "BudgetName": "EIDOLON-Monthly",
    "BudgetLimit": {"Amount": "15000", "Unit": "USD"},
    "TimeUnit": "MONTHLY",
    "BudgetType": "COST"
  }' \
  --notifications-with-subscribers '[{
    "Notification": {
      "NotificationType": "ACTUAL",
      "ComparisonOperator": "GREATER_THAN",
      "Threshold": 80
    },
    "Subscribers": [{
      "SubscriptionType": "EMAIL",
      "Address": "platform@eidolon.io"
    }]
  }]'
```

### 8.2 Cost Allocation Tags

Required tags for all resources:
- `Environment`: production/staging/development
- `Service`: frontend/neural-processor/database
- `Team`: platform/ml/frontend
- `CostCenter`: eng-001

---

## 9. Summary

| Category | Current | Optimized | Monthly Savings |
|----------|---------|-----------|-----------------|
| Compute | $8,000 | $5,000 | $3,000 |
| Database | $2,000 | $1,200 | $800 |
| Caching | $1,200 | $600 | $600 |
| Network | $800 | $500 | $300 |
| Observability | $700 | $400 | $300 |
| **Total** | **$12,700** | **$7,700** | **$5,000** |

**Annual Savings:** ~$60,000 (39% reduction)

---

## 10. Next Steps

1. Review recommendations with engineering team
2. Create tickets for Phase 1 implementation
3. Schedule maintenance windows for Phase 2
4. Conduct capacity planning for Phase 3
5. Set up cost monitoring dashboards

---

*Generated: 2026-01-30*
*Review quarterly for updated recommendations*
