# EIDOLON Sovereign - Scaling Guide

## Overview

This guide covers horizontal and vertical scaling strategies for EIDOLON to handle varying load levels.

---

## Scaling Architecture

```
                    ┌─────────────────────────────────────┐
                    │           Load Balancer             │
                    │    (AWS ALB / Nginx Ingress)        │
                    └─────────────┬───────────────────────┘
                                  │
          ┌───────────────────────┼───────────────────────┐
          │                       │                       │
          ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│  Frontend Pod   │    │  Frontend Pod   │    │  Frontend Pod   │
│    (Nginx)      │    │    (Nginx)      │    │    (Nginx)      │
│   1 CPU / 1GB   │    │   1 CPU / 1GB   │    │   1 CPU / 1GB   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
          │                       │                       │
          └───────────────────────┼───────────────────────┘
                                  │
          ┌───────────────────────┼───────────────────────┐
          │                       │                       │
          ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│  Backend Pod    │    │  Backend Pod    │    │  Backend Pod    │
│   (FastAPI)     │    │   (FastAPI)     │    │   (FastAPI)     │
│  4 CPU / 8GB    │    │  4 CPU / 8GB    │    │  4 CPU / 8GB    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
          │                       │                       │
          └───────────────────────┼───────────────────────┘
                                  │
          ┌───────────────────────┼───────────────────────┐
          │                       │                       │
          ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   PostgreSQL    │    │     Redis       │    │     Kafka       │
│   (Primary)     │    │   (Cluster)     │    │   (Cluster)     │
└────────┬────────┘    └─────────────────┘    └─────────────────┘
         │
         ▼
┌─────────────────┐
│   PostgreSQL    │
│   (Replica)     │
└─────────────────┘
```

---

## Horizontal Pod Autoscaling (HPA)

### Backend HPA Configuration

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: eidolon-backend-hpa
  namespace: eidolon-prod
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: eidolon-backend
  minReplicas: 3
  maxReplicas: 50
  metrics:
    # CPU-based scaling
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    
    # Memory-based scaling
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
    
    # Custom metric: requests per second
    - type: Pods
      pods:
        metric:
          name: http_requests_per_second
        target:
          type: AverageValue
          averageValue: "100"
    
    # Custom metric: WebSocket connections
    - type: Pods
      pods:
        metric:
          name: websocket_connections
        target:
          type: AverageValue
          averageValue: "500"
  
  # Scaling behavior
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 0
      policies:
        - type: Percent
          value: 100
          periodSeconds: 15
        - type: Pods
          value: 4
          periodSeconds: 15
      selectPolicy: Max
    
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
        - type: Percent
          value: 10
          periodSeconds: 60
      selectPolicy: Min
```

### Frontend HPA Configuration

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: eidolon-frontend-hpa
  namespace: eidolon-prod
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: eidolon-frontend
  minReplicas: 3
  maxReplicas: 20
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 80
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
```

### WebSocket Server HPA

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: eidolon-websocket-hpa
  namespace: eidolon-prod
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: eidolon-websocket
  minReplicas: 2
  maxReplicas: 30
  metrics:
    - type: Pods
      pods:
        metric:
          name: websocket_active_connections
        target:
          type: AverageValue
          averageValue: "1000"
```

---

## Vertical Pod Autoscaling (VPA)

### VPA Configuration

```yaml
apiVersion: autoscaling.k8s.io/v1
kind: VerticalPodAutoscaler
metadata:
  name: eidolon-backend-vpa
  namespace: eidolon-prod
spec:
  targetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: eidolon-backend
  updatePolicy:
    updateMode: "Auto"  # Auto, Recreate, Initial, Off
  resourcePolicy:
    containerPolicies:
      - containerName: backend
        minAllowed:
          cpu: "500m"
          memory: "512Mi"
        maxAllowed:
          cpu: "8"
          memory: "16Gi"
        controlledResources: ["cpu", "memory"]
```

### Recommended VPA Settings by Component

| Component | Min CPU | Max CPU | Min Memory | Max Memory |
|-----------|---------|---------|------------|------------|
| Frontend | 100m | 2 | 128Mi | 2Gi |
| Backend | 500m | 8 | 512Mi | 16Gi |
| WebSocket | 250m | 4 | 256Mi | 8Gi |
| Neural Processor | 1 | 16 | 2Gi | 32Gi |
| Stream Processor | 500m | 8 | 1Gi | 16Gi |

---

## Database Scaling

### PostgreSQL Read Replicas

```hcl
# Terraform configuration for RDS read replicas
resource "aws_db_instance" "eidolon_replica" {
  count = var.read_replica_count  # 0-5 based on load
  
  identifier             = "eidolon-prod-replica-${count.index + 1}"
  replicate_source_db    = aws_db_instance.eidolon.identifier
  instance_class         = "db.r6g.xlarge"
  
  # Performance settings
  storage_type           = "gp3"
  iops                   = 12000
  storage_throughput     = 500
  
  # Availability
  multi_az               = false  # Replicas are single-AZ
  
  # Enhanced monitoring
  monitoring_interval    = 60
  monitoring_role_arn    = aws_iam_role.rds_monitoring.arn
  
  # Performance Insights
  performance_insights_enabled = true
  performance_insights_retention_period = 7
  
  tags = {
    Name = "eidolon-prod-replica-${count.index + 1}"
    Role = "read-replica"
  }
}

# Application configuration for read replicas
# connection_string = "postgresql://user:pass@primary/db?target_session_attrs=read-write"
# read_connection_string = "postgresql://user:pass@replica1,replica2/db?target_session_attrs=read-only"
```

### PostgreSQL Connection Pooling (PgBouncer)

```yaml
# PgBouncer deployment
apiVersion: apps/v1
kind: Deployment
metadata:
  name: pgbouncer
  namespace: eidolon-prod
spec:
  replicas: 2
  selector:
    matchLabels:
      app: pgbouncer
  template:
    spec:
      containers:
        - name: pgbouncer
          image: pgbouncer/pgbouncer:1.21.0
          ports:
            - containerPort: 6432
          env:
            - name: DATABASES_HOST
              value: "postgres-primary.eidolon-prod.svc"
            - name: DATABASES_PORT
              value: "5432"
            - name: DATABASES_USER
              valueFrom:
                secretKeyRef:
                  name: postgres-credentials
                  key: username
            - name: DATABASES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: postgres-credentials
                  key: password
            - name: PGBOUNCER_POOL_MODE
              value: "transaction"
            - name: PGBOUNCER_MAX_CLIENT_CONN
              value: "10000"
            - name: PGBOUNCER_DEFAULT_POOL_SIZE
              value: "100"
            - name: PGBOUNCER_MIN_POOL_SIZE
              value: "10"
            - name: PGBOUNCER_RESERVE_POOL_SIZE
              value: "25"
```

### Redis Cluster Scaling

```bash
# Add Redis shards
redis-cli --cluster add-node \
  new-node:6379 \
  existing-node:6379 \
  --cluster-slave

# Rebalance slots
redis-cli --cluster rebalance existing-node:6379 \
  --cluster-use-empty-masters

# Check cluster status
redis-cli --cluster check existing-node:6379
```

---

## Kafka Scaling

### Adding Kafka Brokers

```bash
# Increase broker count in Terraform
variable "kafka_broker_count" {
  default = 6  # Increase from 3
}

# After applying, rebalance partitions
kafka-reassign-partitions.sh \
  --bootstrap-server kafka:9092 \
  --reassignment-json-file reassignment.json \
  --execute

# Monitor reassignment
kafka-reassign-partitions.sh \
  --bootstrap-server kafka:9092 \
  --reassignment-json-file reassignment.json \
  --verify
```

### Partition Scaling

```bash
# Increase partitions for a topic
kafka-topics.sh \
  --bootstrap-server kafka:9092 \
  --alter \
  --topic eidolon-biometric-events \
  --partitions 24  # Increase from 12

# Check topic configuration
kafka-topics.sh \
  --bootstrap-server kafka:9092 \
  --describe \
  --topic eidolon-biometric-events
```

---

## Load Balancer Scaling

### AWS Application Load Balancer

```hcl
# Terraform ALB configuration
resource "aws_lb" "eidolon" {
  name               = "eidolon-prod-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb.id]
  subnets            = var.public_subnet_ids
  
  # Cross-zone load balancing
  enable_cross_zone_load_balancing = true
  
  # Connection settings
  idle_timeout = 60
  
  # Delete protection
  enable_deletion_protection = true
  
  # Access logs
  access_logs {
    bucket  = aws_s3_bucket.alb_logs.id
    prefix  = "eidolon-prod"
    enabled = true
  }
}

# Target group with connection draining
resource "aws_lb_target_group" "backend" {
  name     = "eidolon-backend-tg"
  port     = 8000
  protocol = "HTTP"
  vpc_id   = var.vpc_id
  
  health_check {
    enabled             = true
    healthy_threshold   = 2
    interval            = 15
    matcher             = "200"
    path                = "/health"
    port                = "traffic-port"
    timeout             = 5
    unhealthy_threshold = 3
  }
  
  # Connection draining
  deregistration_delay = 30
  
  # Sticky sessions (for WebSocket)
  stickiness {
    type            = "lb_cookie"
    cookie_duration = 86400
    enabled         = true
  }
}
```

### Nginx Ingress Configuration

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: nginx-configuration
  namespace: ingress-nginx
data:
  # Worker processes
  worker-processes: "auto"
  
  # Connection handling
  worker-connections: "65535"
  
  # Keep-alive
  keep-alive: "75"
  keep-alive-requests: "1000"
  
  # Proxy settings
  proxy-connect-timeout: "15"
  proxy-read-timeout: "600"
  proxy-send-timeout: "600"
  
  # Buffer sizes
  proxy-buffer-size: "16k"
  proxy-buffers-number: "8"
  
  # Rate limiting
  limit-req-status-code: "429"
  limit-conn-status-code: "429"
  
  # Upstream settings
  upstream-keepalive-connections: "320"
  upstream-keepalive-timeout: "60"
  upstream-keepalive-requests: "10000"
```

---

## Scaling Thresholds and Triggers

### Recommended Scaling Thresholds

| Metric | Scale Up | Scale Down | Cooldown |
|--------|----------|------------|----------|
| CPU | > 70% | < 30% | 5 min |
| Memory | > 80% | < 40% | 5 min |
| Requests/sec | > 100/pod | < 20/pod | 3 min |
| WebSocket Connections | > 1000/pod | < 200/pod | 10 min |
| Response Time (p95) | > 500ms | < 100ms | 5 min |

### Custom Metrics Adapter

```yaml
# Prometheus adapter for custom metrics
apiVersion: v1
kind: ConfigMap
metadata:
  name: adapter-config
  namespace: monitoring
data:
  config.yaml: |
    rules:
      - seriesQuery: 'eidolon_http_requests_total{namespace="eidolon-prod"}'
        resources:
          overrides:
            namespace: {resource: "namespace"}
            pod: {resource: "pod"}
        name:
          matches: "^(.*)_total$"
          as: "${1}_per_second"
        metricsQuery: 'sum(rate(<<.Series>>{<<.LabelMatchers>>}[2m])) by (<<.GroupBy>>)'
      
      - seriesQuery: 'eidolon_websocket_connections{namespace="eidolon-prod"}'
        resources:
          overrides:
            namespace: {resource: "namespace"}
            pod: {resource: "pod"}
        name:
          matches: "^(.*)$"
          as: "${1}"
        metricsQuery: 'sum(<<.Series>>{<<.LabelMatchers>>}) by (<<.GroupBy>>)'
```

---

## Capacity Planning

### Traffic Estimation Formula

```
Required Pods = (Peak RPS × Safety Factor) / (RPS per Pod)

Example:
- Peak RPS: 10,000
- Safety Factor: 1.5
- RPS per Pod: 200

Required Pods = (10,000 × 1.5) / 200 = 75 pods
```

### Resource Estimation

| Users | Backend Pods | WebSocket Pods | DB Connections | Redis Memory |
|-------|--------------|----------------|----------------|--------------|
| 10K | 5 | 3 | 100 | 2 GB |
| 50K | 15 | 10 | 300 | 8 GB |
| 100K | 30 | 20 | 500 | 16 GB |
| 500K | 100 | 75 | 1000 | 64 GB |
| 1M | 200 | 150 | 2000 | 128 GB |

### Cost Estimation (AWS us-west-2)

| Scale | Monthly Cost |
|-------|--------------|
| Small (10K users) | ~$2,000 |
| Medium (50K users) | ~$6,000 |
| Large (100K users) | ~$12,000 |
| Enterprise (500K users) | ~$40,000 |

---

## Scaling Runbooks

### Emergency Scale-Up

```bash
#!/bin/bash
# scripts/emergency-scale-up.sh

echo "🚨 Emergency scale-up initiated"

# Scale backend
kubectl scale deployment eidolon-backend --replicas=30 -n eidolon-prod

# Scale WebSocket
kubectl scale deployment eidolon-websocket --replicas=20 -n eidolon-prod

# Scale frontend
kubectl scale deployment eidolon-frontend --replicas=15 -n eidolon-prod

# Verify
kubectl get pods -n eidolon-prod

echo "✅ Scale-up complete. Monitor metrics."
```

### Scheduled Scale-Up (for anticipated events)

```yaml
# CronJob for scheduled scaling
apiVersion: batch/v1
kind: CronJob
metadata:
  name: scheduled-scale-up
  namespace: eidolon-prod
spec:
  schedule: "0 8 * * 1-5"  # Weekdays at 8 AM
  jobTemplate:
    spec:
      template:
        spec:
          serviceAccountName: scaler
          containers:
            - name: scaler
              image: bitnami/kubectl:latest
              command:
                - /bin/sh
                - -c
                - |
                  kubectl scale deployment eidolon-backend --replicas=20 -n eidolon-prod
                  kubectl scale deployment eidolon-websocket --replicas=15 -n eidolon-prod
          restartPolicy: OnFailure
```

---

## Monitoring Scaling Events

### Prometheus Queries

```promql
# Current replica count
kube_deployment_spec_replicas{deployment=~"eidolon-.*", namespace="eidolon-prod"}

# HPA desired vs actual replicas
kube_horizontalpodautoscaler_status_desired_replicas{namespace="eidolon-prod"}
- kube_horizontalpodautoscaler_status_current_replicas{namespace="eidolon-prod"}

# Scaling events per hour
increase(kube_horizontalpodautoscaler_status_current_replicas{namespace="eidolon-prod"}[1h])

# Time spent at max replicas
sum(rate(kube_horizontalpodautoscaler_status_current_replicas{namespace="eidolon-prod"}[5m]) 
== kube_horizontalpodautoscaler_spec_max_replicas{namespace="eidolon-prod"})
```

### Alerting on Scaling Issues

```yaml
groups:
  - name: scaling-alerts
    rules:
      - alert: HPAAtMaxCapacity
        expr: |
          kube_horizontalpodautoscaler_status_current_replicas 
          == kube_horizontalpodautoscaler_spec_max_replicas
        for: 15m
        labels:
          severity: warning
        annotations:
          summary: "HPA {{ $labels.horizontalpodautoscaler }} at max capacity"
      
      - alert: PodsFailingToScale
        expr: |
          increase(kube_horizontalpodautoscaler_status_current_replicas[10m]) == 0
          and kube_horizontalpodautoscaler_status_desired_replicas 
          > kube_horizontalpodautoscaler_status_current_replicas
        for: 10m
        labels:
          severity: critical
        annotations:
          summary: "Pods not scaling despite demand"
```
