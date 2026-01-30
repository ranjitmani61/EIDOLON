# EIDOLON Sovereign - AWS Cost Management Guide
# ==============================================
# Strategies and tools for optimizing cloud costs

## Cost Overview

### Monthly Cost Breakdown (Estimated)

| Service | Dev | Staging | Production | Notes |
|---------|-----|---------|------------|-------|
| EKS Control Plane | $73 | $73 | $73 | Per cluster |
| EC2 (General Nodes) | $150 | $400 | $1,200 | t3.large/m5.large |
| EC2 (GPU Nodes) | $0 | $200 | $800 | g4dn.xlarge (spot) |
| RDS PostgreSQL | $30 | $50 | $400 | db.t3.medium - db.r5.xlarge |
| ElastiCache Redis | $15 | $30 | $200 | cache.t3.small - cache.r5.large |
| MSK (Kafka) | $0 | $0 | $600 | Production only |
| OpenSearch | $0 | $100 | $500 | Production only |
| S3 Storage | $5 | $10 | $50 | Backups + assets |
| Data Transfer | $10 | $50 | $200 | Varies with traffic |
| CloudWatch | $10 | $20 | $50 | Logs + metrics |
| **Total** | **$293** | **$933** | **$4,073** | |

---

## Cost Optimization Strategies

### 1. Compute Optimization

#### Spot Instances for Non-Critical Workloads

```yaml
# EKS managed node group with spot instances
eks_managed_node_groups = {
  spot-workers = {
    name = "spot-workers"
    
    instance_types = ["m5.large", "m5.xlarge", "m5a.large", "m5a.xlarge"]
    capacity_type  = "SPOT"
    
    min_size     = 2
    max_size     = 10
    desired_size = 4
    
    labels = {
      "node-type" = "spot"
    }
    
    taints = [
      {
        key    = "spot"
        value  = "true"
        effect = "NO_SCHEDULE"
      }
    ]
  }
}
```

**Tolerations for spot-safe workloads**:
```yaml
tolerations:
  - key: "spot"
    operator: "Equal"
    value: "true"
    effect: "NoSchedule"
affinity:
  nodeAffinity:
    preferredDuringSchedulingIgnoredDuringExecution:
      - weight: 100
        preference:
          matchExpressions:
            - key: node-type
              operator: In
              values:
                - spot
```

**Estimated Savings**: 60-70% on compute costs

#### Right-Sizing Recommendations

```bash
#!/bin/bash
# Analyze pod resource usage for right-sizing

# Get actual resource usage
kubectl top pods -n eidolon-prod --containers | \
    awk 'NR>1 {
        pod=$1; container=$2; cpu=$3; mem=$4;
        gsub(/m/,"",cpu); gsub(/Mi/,"",mem);
        printf "%s\t%s\t%s\t%s\n", pod, container, cpu, mem
    }' | sort -k3 -n -r

# Compare with requests
kubectl get pods -n eidolon-prod -o custom-columns=\
NAME:.metadata.name,\
CONTAINER:.spec.containers[*].name,\
CPU_REQUEST:.spec.containers[*].resources.requests.cpu,\
MEM_REQUEST:.spec.containers[*].resources.requests.memory
```

#### Karpenter for Dynamic Scaling

```yaml
# Karpenter provisioner for cost-optimized scaling
apiVersion: karpenter.sh/v1alpha5
kind: Provisioner
metadata:
  name: eidolon-default
spec:
  requirements:
    - key: karpenter.sh/capacity-type
      operator: In
      values: ["spot", "on-demand"]
    - key: kubernetes.io/arch
      operator: In
      values: ["amd64"]
    - key: node.kubernetes.io/instance-type
      operator: In
      values: 
        - t3.medium
        - t3.large
        - t3.xlarge
        - m5.large
        - m5.xlarge
  limits:
    resources:
      cpu: 100
      memory: 200Gi
  providerRef:
    name: default
  ttlSecondsAfterEmpty: 300
  ttlSecondsUntilExpired: 604800  # 7 days
```

---

### 2. Database Optimization

#### RDS Reserved Instances

```hcl
# Purchase 1-year reserved capacity
# For production db.r5.xlarge
# On-Demand: ~$0.48/hour = $350/month
# 1-year Reserved: ~$0.30/hour = $219/month
# Savings: ~37%
```

**Recommendation Matrix**:

| Environment | Instance Type | Pricing | Reason |
|-------------|--------------|---------|--------|
| Dev | db.t3.micro | On-Demand | Low usage, can stop |
| Staging | db.t3.medium | On-Demand | Intermittent use |
| Production | db.r5.xlarge | 1-Year Reserved | 24/7, predictable |

#### Aurora Serverless v2 (Alternative)

```hcl
# For variable workloads, consider Aurora Serverless v2
resource "aws_rds_cluster" "eidolon_serverless" {
  cluster_identifier = "eidolon-serverless"
  engine             = "aurora-postgresql"
  engine_mode        = "provisioned"
  engine_version     = "15.4"
  
  serverlessv2_scaling_configuration {
    min_capacity = 0.5   # Minimum: 0.5 ACU
    max_capacity = 16.0  # Maximum: 16 ACU
  }
  
  # Pause after 5 minutes of inactivity (dev/staging only)
  # scaling_configuration {
  #   auto_pause               = true
  #   seconds_until_auto_pause = 300
  # }
}
```

---

### 3. Storage Optimization

#### S3 Lifecycle Policies

```json
{
  "Rules": [
    {
      "ID": "BackupLifecycle",
      "Status": "Enabled",
      "Filter": {
        "Prefix": "backups/"
      },
      "Transitions": [
        {
          "Days": 30,
          "StorageClass": "STANDARD_IA"
        },
        {
          "Days": 90,
          "StorageClass": "GLACIER"
        }
      ],
      "Expiration": {
        "Days": 365
      }
    },
    {
      "ID": "LogLifecycle",
      "Status": "Enabled",
      "Filter": {
        "Prefix": "logs/"
      },
      "Transitions": [
        {
          "Days": 7,
          "StorageClass": "STANDARD_IA"
        }
      ],
      "Expiration": {
        "Days": 30
      }
    }
  ]
}
```

#### S3 Intelligent-Tiering

```hcl
resource "aws_s3_bucket_intelligent_tiering_configuration" "eidolon" {
  bucket = aws_s3_bucket.eidolon_data.id
  name   = "eidolon-tiering"

  tiering {
    access_tier = "ARCHIVE_ACCESS"
    days        = 90
  }

  tiering {
    access_tier = "DEEP_ARCHIVE_ACCESS"
    days        = 180
  }
}
```

---

### 4. Network Optimization

#### NAT Gateway Cost Reduction

```hcl
# Option 1: Single NAT Gateway (dev/staging)
# Cost: ~$32/month + data processing
single_nat_gateway = true

# Option 2: NAT Instance (very low traffic)
resource "aws_instance" "nat" {
  ami                    = "ami-xxxxxxxx"  # NAT AMI
  instance_type          = "t3.micro"
  source_dest_check      = false
  subnet_id              = module.vpc.public_subnets[0]
}
# Cost: ~$8/month

# Option 3: VPC Endpoints for AWS services
resource "aws_vpc_endpoint" "s3" {
  vpc_id       = module.vpc.vpc_id
  service_name = "com.amazonaws.${var.region}.s3"
  # Eliminates S3 traffic through NAT
}
```

#### Data Transfer Optimization

```yaml
# Use VPC endpoints for AWS services
# Eliminates NAT data processing charges

VPC Endpoints to create:
  - S3 (Gateway - Free)
  - ECR (Interface - ~$7/month)
  - CloudWatch Logs (Interface - ~$7/month)
  - Secrets Manager (Interface - ~$7/month)
```

---

### 5. Monitoring & Visibility

#### AWS Cost Explorer Tags

```hcl
# Ensure all resources are tagged
default_tags {
  tags = {
    Project     = "EIDOLON"
    Environment = var.environment
    Component   = var.component
    CostCenter  = "engineering"
    Owner       = "devops-team"
  }
}
```

#### Budget Alerts

```hcl
resource "aws_budgets_budget" "eidolon_monthly" {
  name              = "eidolon-monthly-budget"
  budget_type       = "COST"
  limit_amount      = "5000"
  limit_unit        = "USD"
  time_period_start = "2024-01-01_00:00"
  time_unit         = "MONTHLY"

  cost_filter {
    name   = "TagKeyValue"
    values = ["user:Project$EIDOLON"]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = ["devops@eidolon.dev"]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = ["devops@eidolon.dev", "finance@eidolon.dev"]
  }
}
```

#### Kubecost Integration

```yaml
# Deploy Kubecost for Kubernetes cost visibility
helm repo add kubecost https://kubecost.github.io/cost-analyzer/
helm install kubecost kubecost/cost-analyzer \
  --namespace kubecost \
  --create-namespace \
  --set kubecostToken="YOUR_TOKEN" \
  --set prometheus.server.retention=7d
```

---

### 6. Development Environment Optimization

#### Scheduled Scaling (Non-Production)

```yaml
# Scale down dev/staging outside business hours
apiVersion: batch/v1
kind: CronJob
metadata:
  name: scale-down-dev
  namespace: eidolon-dev
spec:
  schedule: "0 20 * * 1-5"  # 8 PM weekdays
  jobTemplate:
    spec:
      template:
        spec:
          containers:
            - name: kubectl
              image: bitnami/kubectl:latest
              command:
                - /bin/sh
                - -c
                - |
                  kubectl scale deployment --all --replicas=0 -n eidolon-dev
          restartPolicy: OnFailure

---
apiVersion: batch/v1
kind: CronJob
metadata:
  name: scale-up-dev
  namespace: eidolon-dev
spec:
  schedule: "0 8 * * 1-5"  # 8 AM weekdays
  jobTemplate:
    spec:
      template:
        spec:
          containers:
            - name: kubectl
              image: bitnami/kubectl:latest
              command:
                - /bin/sh
                - -c
                - |
                  kubectl scale deployment eidolon-backend --replicas=1 -n eidolon-dev
                  kubectl scale deployment eidolon-frontend --replicas=1 -n eidolon-dev
          restartPolicy: OnFailure
```

#### RDS Auto-Stop (Dev)

```python
# Lambda function to stop dev RDS during off-hours
import boto3

def lambda_handler(event, context):
    rds = boto3.client('rds')
    
    # Stop dev database at night
    rds.stop_db_instance(DBInstanceIdentifier='eidolon-dev-postgres')
    
    return {'statusCode': 200}
```

---

## Cost Monitoring Dashboard

### Key Metrics to Track

```promql
# Daily AWS cost (from cost exporter)
aws_billing_estimated_charges{service_name="Total"} 

# Compute cost per pod
sum by (pod) (
  container_cpu_usage_seconds_total * on (node) group_left(instance_type)
  node_info{job="node-exporter"} * instance_hourly_cost
)

# Storage cost
sum(kubelet_volume_stats_capacity_bytes) / 1024 / 1024 / 1024 * 0.10  # $0.10/GB-month

# Data transfer estimate
sum(rate(container_network_transmit_bytes_total[24h])) * 86400 / 1024 / 1024 / 1024 * 0.09
```

### Weekly Cost Review Checklist

- [ ] Review Cost Explorer for anomalies
- [ ] Check unused EBS volumes
- [ ] Verify no orphaned load balancers
- [ ] Review Reserved Instance utilization
- [ ] Check Spot Instance interruption rate
- [ ] Validate right-sizing recommendations
- [ ] Review data transfer costs

---

## Cost Optimization Roadmap

| Quarter | Initiative | Expected Savings |
|---------|------------|------------------|
| Q1 | Implement Spot instances | $500/month |
| Q1 | Right-size dev/staging | $200/month |
| Q2 | Purchase Reserved Instances | $300/month |
| Q2 | Implement S3 lifecycle policies | $50/month |
| Q3 | Deploy Karpenter | $400/month |
| Q3 | VPC Endpoints | $100/month |
| Q4 | Migrate to Graviton (ARM) | $200/month |

**Total Annual Savings Target**: ~$21,000 (35% reduction)
