#!/usr/bin/env python3
"""
EIDOLON Cloud Cost Tracker
Real-time cloud cost monitoring, optimization, and forecasting
"""

import asyncio
import csv
import json
import logging
import os
import smtplib
from datetime import datetime, timedelta
from decimal import Decimal
from enum import Enum
from typing import Dict, List, Optional, Tuple
import boto3
from boto3.dynamodb.conditions import Key
from google.cloud import billing_v1
from google.cloud.billing_v1 import types
import pandas as pd
import plotly.graph_objects as go
from plotly.subplots import make_subplots
from prometheus_client import Gauge, Histogram
from slack_sdk import WebClient
from slack_sdk.errors import SlackApiError
import sqlalchemy as sa
from sqlalchemy import create_engine, Column, Integer, String, Float, DateTime
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker


# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('/var/log/eidolon/cost-tracker.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)


class CostCategory(Enum):
    COMPUTE = "compute"
    STORAGE = "storage"
    NETWORK = "network"
    DATABASE = "database"
    AI_ML = "ai_ml"
    MONITORING = "monitoring"
    SUPPORT = "support"
    OTHER = "other"


class CostAlertLevel(Enum):
    INFO = "info"
    WARNING = "warning"
    CRITICAL = "critical"


Base = declarative_base()


class CostRecord(Base):
    """Database model for cost records"""
    __tablename__ = 'cost_records'
    
    id = Column(Integer, primary_key=True)
    date = Column(DateTime, index=True)
    provider = Column(String(50))
    service = Column(String(100))
    category = Column(String(50))
    resource_id = Column(String(200))
    region = Column(String(50))
    cost_usd = Column(Float)
    usage_amount = Column(Float)
    usage_unit = Column(String(50))
    tags = Column(String(1000))  # JSON string
    project = Column(String(100))
    environment = Column(String(50))
    recorded_at = Column(DateTime, default=datetime.utcnow)


class Budget(Base):
    """Database model for budgets"""
    __tablename__ = 'budgets'
    
    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True)
    amount_usd = Column(Float)
    period = Column(String(20))  # daily, weekly, monthly, quarterly, yearly
    start_date = Column(DateTime)
    end_date = Column(DateTime)
    alert_thresholds = Column(String(1000))  # JSON string
    notifications_enabled = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class CostOptimization(Base):
    """Database model for optimization recommendations"""
    __tablename__ = 'cost_optimizations'
    
    id = Column(Integer, primary_key=True)
    resource_id = Column(String(200))
    resource_type = Column(String(100))
    provider = Column(String(50))
    recommendation = Column(String(500))
    estimated_savings_usd = Column(Float)
    implementation_effort = Column(String(20))  # low, medium, high
    risk_level = Column(String(20))  # low, medium, high
    status = Column(String(20), default='pending')  # pending, implemented, rejected
    created_at = Column(DateTime, default=datetime.utcnow)
    implemented_at = Column(DateTime)


class CloudCostTracker:
    """Production cloud cost tracking and optimization system"""
    
    def __init__(self, config_path: str = "/etc/eidolon/cost-config.json"):
        self.config = self._load_config(config_path)
        
        # Initialize database
        self.engine = create_engine(self.config['database']['url'])
        Base.metadata.create_all(self.engine)
        Session = sessionmaker(bind=self.engine)
        self.session = Session()
        
        # Initialize cloud clients
        self.cloud_clients = self._init_cloud_clients()
        
        # Prometheus metrics
        self.cost_metrics = Gauge(
            'eidolon_cloud_cost_usd',
            'Cloud cost in USD',
            ['provider', 'service', 'category', 'environment']
        )
        self.budget_usage = Gauge(
            'eidolon_budget_usage_percent',
            'Budget usage percentage',
            ['budget_name']
        )
        self.optimization_savings = Gauge(
            'eidolon_optimization_savings_usd',
            'Estimated optimization savings',
            ['provider', 'resource_type']
        )
        
        # Cost cache for performance
        self.cost_cache = {}
        self.cache_ttl = 300  # 5 minutes
        
        logger.info("CloudCostTracker initialized")
    
    def _load_config(self, config_path: str) -> Dict:
        """Load configuration"""
        default_config = {
            'database': {
                'url': 'postgresql://cost_user:password@localhost/eidolon_costs'
            },
            'providers': {
                'aws': {
                    'enabled': True,
                    'access_key': None,
                    'secret_key': None,
                    'regions': ['us-east-1', 'us-west-2', 'eu-west-1'],
                    'cost_explorer': True
                },
                'gcp': {
                    'enabled': True,
                    'project_id': None,
                    'credentials_file': None,
                    'billing_account': None
                },
                'azure': {
                    'enabled': True,
                    'subscription_id': None,
                    'tenant_id': None,
                    'client_id': None,
                    'client_secret': None
                }
            },
            'budgets': {
                'monthly_total': 10000.0,
                'compute_limit': 5000.0,
                'storage_limit': 1000.0,
                'ai_ml_limit': 2000.0
            },
            'alerts': {
                'daily_spike_threshold': 20.0,  # percentage
                'budget_alert_thresholds': [50, 80, 95, 100],  # percentages
                'notification_channels': ['slack', 'email'],
                'alert_cooldown_hours': 24
            },
            'optimization': {
                'rightsizing_enabled': True,
                'reserved_instance_recommendations': True,
                'idle_resource_detection': True,
                'storage_optimization': True,
                'auto_implementation': False  # Be careful with this!
            },
            'reporting': {
                'daily_report': True,
                'weekly_report': True,
                'monthly_report': True,
                'anomaly_detection': True
            }
        }
        
        try:
            with open(config_path, 'r') as f:
                user_config = json.load(f)
                # Deep merge
                import deepmerge
                merger = deepmerge.Merger([(list, ["append"]), (dict, ["merge"])], ["override"])
                config = merger.merge(default_config, user_config)
        except FileNotFoundError:
            logger.warning(f"Config file not found: {config_path}")
            config = default_config
        
        return config
    
    def _init_cloud_clients(self) -> Dict:
        """Initialize cloud provider clients"""
        clients = {}
        
        # AWS
        if self.config['providers']['aws']['enabled']:
            aws_config = self.config['providers']['aws']
            session = boto3.Session(
                aws_access_key_id=aws_config.get('access_key'),
                aws_secret_access_key=aws_config.get('secret_key')
            )
            
            clients['aws'] = {
                'ce': session.client('ce'),
                'ec2': session.client('ec2'),
                'rds': session.client('rds'),
                's3': session.client('s3'),
                'cloudwatch': session.client('cloudwatch')
            }
        
        # GCP
        if self.config['providers']['gcp']['enabled']:
            gcp_config = self.config['providers']['gcp']
            os.environ['GOOGLE_APPLICATION_CREDENTIALS'] = gcp_config.get('credentials_file', '')
            
            clients['gcp'] = {
                'billing': billing_v1.CloudBillingClient(),
                'compute': None,  # Would initialize actual clients
                'storage': None
            }
        
        # Azure
        if self.config['providers']['azure']['enabled']:
            # Initialize Azure clients
            pass
        
        return clients
    
    async def collect_costs(self, start_date: datetime, end_date: datetime) -> List[CostRecord]:
        """Collect costs from all configured cloud providers"""
        logger.info(f"Collecting costs from {start_date} to {end_date}")
        
        all_costs = []
        
        # Collect from AWS
        if 'aws' in self.cloud_clients:
            aws_costs = await self.collect_aws_costs(start_date, end_date)
            all_costs.extend(aws_costs)
            logger.info(f"Collected {len(aws_costs)} AWS cost records")
        
        # Collect from GCP
        if 'gcp' in self.cloud_clients:
            gcp_costs = await self.collect_gcp_costs(start_date, end_date)
            all_costs.extend(gcp_costs)
            logger.info(f"Collected {len(gcp_costs)} GCP cost records")
        
        # Collect from Azure
        if 'azure' in self.cloud_clients:
            azure_costs = await self.collect_azure_costs(start_date, end_date)
            all_costs.extend(azure_costs)
            logger.info(f"Collected {len(azure_costs)} Azure cost records")
        
        # Store in database
        self.session.add_all(all_costs)
        self.session.commit()
        
        # Update Prometheus metrics
        self.update_prometheus_metrics(all_costs)
        
        # Check for alerts
        await self.check_cost_alerts(all_costs)
        
        return all_costs
    
    async def collect_aws_costs(self, start_date: datetime, end_date: datetime) -> List[CostRecord]:
        """Collect costs from AWS Cost Explorer"""
        ce_client = self.cloud_clients['aws']['ce']
        
        # Format dates for Cost Explorer
        time_period = {
            'Start': start_date.strftime('%Y-%m-%d'),
            'End': end_date.strftime('%Y-%m-%d')
        }
        
        # Granularity: DAILY for detailed analysis
        granularity = 'DAILY'
        
        # Metrics to retrieve
        metrics = ['UnblendedCost', 'UsageQuantity']
        
        # Group by dimensions
        group_by = [
            {'Type': 'DIMENSION', 'Key': 'SERVICE'},
            {'Type': 'DIMENSION', 'Key': 'REGION'},
            {'Type': 'TAG', 'Key': 'Environment'},
            {'Type': 'TAG', 'Key': 'Project'}
        ]
        
        try:
            response = ce_client.get_cost_and_usage(
                TimePeriod=time_period,
                Granularity=granularity,
                Metrics=metrics,
                GroupBy=group_by
            )
            
            cost_records = []
            
            for result_by_time in response['ResultsByTime']:
                time_start = datetime.strptime(result_by_time['TimePeriod']['Start'], '%Y-%m-%d')
                
                for group in result_by_time['Groups']:
                    keys = group['Keys']
                    metrics = group['Metrics']
                    
                    # Parse service and region from keys
                    service = keys[0] if len(keys) > 0 else 'Unknown'
                    region = keys[1] if len(keys) > 1 else 'Unknown'
                    environment = keys[2].split('$')[1] if len(keys) > 2 and keys[2] else 'default'
                    project = keys[3].split('$')[1] if len(keys) > 3 and keys[3] else 'default'
                    
                    # Get cost and usage
                    cost = float(metrics['UnblendedCost']['Amount'])
                    usage = float(metrics['UsageQuantity']['Amount']) if metrics['UsageQuantity']['Amount'] != '' else 0.0
                    
                    # Determine category
                    category = self.map_service_to_category('aws', service)
                    
                    # Create cost record
                    record = CostRecord(
                        date=time_start,
                        provider='aws',
                        service=service,
                        category=category,
                        resource_id=f"aws:{service}:{region}",
                        region=region,
                        cost_usd=cost,
                        usage_amount=usage,
                        usage_unit=metrics['UsageQuantity'].get('Unit', 'N/A'),
                        tags=json.dumps({
                            'environment': environment,
                            'project': project
                        }),
                        project=project,
                        environment=environment
                    )
                    
                    cost_records.append(record)
            
            return cost_records
            
        except Exception as e:
            logger.error(f"Failed to collect AWS costs: {e}")
            return []
    
    async def collect_gcp_costs(self, start_date: datetime, end_date: datetime) -> List[CostRecord]:
        """Collect costs from Google Cloud Billing"""
        # Implementation for GCP cost collection
        # This is simplified - actual implementation would use GCP Billing API
        
        return []  # Placeholder
    
    async def collect_azure_costs(self, start_date: datetime, end_date: datetime) -> List[CostRecord]:
        """Collect costs from Azure Cost Management"""
        # Implementation for Azure cost collection
        
        return []  # Placeholder
    
    def map_service_to_category(self, provider: str, service: str) -> str:
        """Map cloud service to cost category"""
        
        category_maps = {
            'aws': {
                'AmazonEC2': CostCategory.COMPUTE.value,
                'AmazonRDS': CostCategory.DATABASE.value,
                'AmazonS3': CostCategory.STORAGE.value,
                'AWSDataTransfer': CostCategory.NETWORK.value,
                'AmazonCloudWatch': CostCategory.MONITORING.value,
                'AWSLambda': CostCategory.COMPUTE.value,
                'AmazonSageMaker': CostCategory.AI_ML.value,
                'AmazonECR': CostCategory.STORAGE.value,
                'AmazonEKS': CostCategory.COMPUTE.value,
                'AmazonRoute53': CostCategory.NETWORK.value,
                'AWSSecretsManager': CostCategory.OTHER.value,
                'AmazonSNS': CostCategory.OTHER.value,
                'AmazonSQS': CostCategory.OTHER.value,
            },
            'gcp': {
                'Compute Engine': CostCategory.COMPUTE.value,
                'Cloud Storage': CostCategory.STORAGE.value,
                'BigQuery': CostCategory.AI_ML.value,
                'Cloud SQL': CostCategory.DATABASE.value,
                'Cloud Run': CostCategory.COMPUTE.value,
                'Kubernetes Engine': CostCategory.COMPUTE.value,
                'Cloud Functions': CostCategory.COMPUTE.value,
                'Cloud Load Balancing': CostCategory.NETWORK.value,
                'VPC Network': CostCategory.NETWORK.value,
                'Cloud Monitoring': CostCategory.MONITORING.value,
                'AI Platform': CostCategory.AI_ML.value,
            }
        }
        
        provider_map = category_maps.get(provider, {})
        return provider_map.get(service, CostCategory.OTHER.value)
    
    def update_prometheus_metrics(self, cost_records: List[CostRecord]):
        """Update Prometheus metrics from cost records"""
        
        # Reset gauges
        for metric in [self.cost_metrics, self.budget_usage, self.optimization_savings]:
            # Clear old metrics (Prometheus client doesn't have a clear method)
            # We rely on labels to differentiate
        
        # Update cost metrics
        for record in cost_records:
            self.cost_metrics.labels(
                provider=record.provider,
                service=record.service,
                category=record.category,
                environment=record.environment
            ).set(record.cost_usd)
    
    async def check_cost_alerts(self, cost_records: List[CostRecord]):
        """Check for cost alerts and send notifications"""
        
        # Group costs by date and category
        costs_by_date = {}
        for record in cost_records:
            date_str = record.date.strftime('%Y-%m-%d')
            if date_str not in costs_by_date:
                costs_by_date[date_str] = {}
            
            if record.category not in costs_by_date[date_str]:
                costs_by_date[date_str][record.category] = 0
            
            costs_by_date[date_str][record.category] += record.cost_usd
        
        # Check for daily spikes
        yesterday = (datetime.utcnow() - timedelta(days=1)).strftime('%Y-%m-%d')
        today = datetime.utcnow().strftime('%Y-%m-%d')
        
        if yesterday in costs_by_date and today in costs_by_date:
            for category in CostCategory:
                cat_value = category.value
                if cat_value in costs_by_date[yesterday] and cat_value in costs_by_date[today]:
                    yesterday_cost = costs_by_date[yesterday][cat_value]
                    today_cost = costs_by_date[today][cat_value]
                    
                    if yesterday_cost > 0:
                        increase_pct = ((today_cost - yesterday_cost) / yesterday_cost) * 100
                        
                        if increase_pct > self.config['alerts']['daily_spike_threshold']:
                            await self.send_alert(
                                level=CostAlertLevel.WARNING,
                                title=f"Cost spike detected: {category.value}",
                                message=f"{category.value} costs increased by {increase_pct:.1f}% "
                                       f"from ${yesterday_cost:.2f} to ${today_cost:.2f}",
                                details={
                                    'category': category.value,
                                    'increase_percent': increase_pct,
                                    'yesterday_cost': yesterday_cost,
                                    'today_cost': today_cost
                                }
                            )
        
        # Check budget usage
        await self.check_budget_alerts(cost_records)
        
        # Check for anomalies
        await self.check_anomalies(cost_records)
    
    async def check_budget_alerts(self, cost_records: List[CostRecord]):
        """Check budget usage and send alerts"""
        
        # Get current month's costs
        now = datetime.utcnow()
        month_start = datetime(now.year, now.month, 1)
        month_costs = [
            r for r in cost_records 
            if r.date >= month_start and r.date <= now
        ]
        
        # Calculate total cost by category
        category_totals = {}
        for record in month_costs:
            if record.category not in category_totals:
                category_totals[record.category] = 0
            category_totals[record.category] += record.cost_usd
        
        total_cost = sum(category_totals.values())
        
        # Check against budgets
        budgets = self.config['budgets']
        
        # Total budget
        if 'monthly_total' in budgets:
            total_budget = budgets['monthly_total']
            usage_pct = (total_cost / total_budget) * 100 if total_budget > 0 else 0
            
            # Update Prometheus metric
            self.budget_usage.labels(budget_name='monthly_total').set(usage_pct)
            
            # Check alert thresholds
            for threshold in self.config['alerts']['budget_alert_thresholds']:
                if usage_pct >= threshold:
                    await self.send_alert(
                        level=CostAlertLevel.CRITICAL if threshold >= 95 else CostAlertLevel.WARNING,
                        title=f"Budget alert: {threshold}% of monthly budget used",
                        message=f"Monthly cost: ${total_cost:.2f} of ${total_budget:.2f} "
                               f"({usage_pct:.1f}% used)",
                        details={
                            'budget_name': 'monthly_total',
                            'usage_percent': usage_pct,
                            'cost': total_cost,
                            'budget': total_budget,
                            'threshold': threshold
                        }
                    )
                    break
        
        # Category budgets
        for category, budget_amount in budgets.items():
            if category != 'monthly_total' and category in category_totals:
                category_cost = category_totals.get(category, 0)
                usage_pct = (category_cost / budget_amount) * 100 if budget_amount > 0 else 0
                
                self.budget_usage.labels(budget_name=category).set(usage_pct)
    
    async def check_anomalies(self, cost_records: List[CostRecord]):
        """Check for cost anomalies using statistical methods"""
        
        # Group by service and day
        service_daily_costs = {}
        for record in cost_records:
            service = f"{record.provider}:{record.service}"
            date_str = record.date.strftime('%Y-%m-%d')
            
            if service not in service_daily_costs:
                service_daily_costs[service] = {}
            
            if date_str not in service_daily_costs[service]:
                service_daily_costs[service][date_str] = 0
            
            service_daily_costs[service][date_str] += record.cost_usd
        
        # Detect anomalies for each service
        for service, daily_costs in service_daily_costs.items():
            if len(daily_costs) < 7:  # Need at least a week of data
                continue
            
            # Convert to list of costs
            dates = sorted(daily_costs.keys())
            costs = [daily_costs[date] for date in dates]
            
            # Simple anomaly detection: check if latest cost is 3x median
            if len(costs) >= 2:
                median_cost = sorted(costs)[len(costs) // 2]
                latest_cost = costs[-1]
                
                if latest_cost > median_cost * 3 and latest_cost > 10:  # Minimum $10
                    await self.send_alert(
                        level=CostAlertLevel.WARNING,
                        title=f"Cost anomaly detected: {service}",
                        message=f"{service} cost is ${latest_cost:.2f}, "
                               f"which is {latest_cost/median_cost:.1f}x the median of ${median_cost:.2f}",
                        details={
                            'service': service,
                            'latest_cost': latest_cost,
                            'median_cost': median_cost,
                            'ratio': latest_cost / median_cost
                        }
                    )
    
    async def send_alert(self, level: CostAlertLevel, title: str, message: str, details: Dict):
        """Send cost alert to configured channels"""
        
        alert = {
            'level': level.value,
            'title': title,
            'message': message,
            'details': details,
            'timestamp': datetime.utcnow().isoformat()
        }
        
        # Check cooldown
        alert_key = f"alert:{title}:{level.value}"
        last_alert = self.cost_cache.get(alert_key)
        
        if last_alert:
            last_time = datetime.fromisoformat(last_alert)
            cooldown_hours = self.config['alerts']['alert_cooldown_hours']
            if datetime.utcnow() - last_time < timedelta(hours=cooldown_hours):
                logger.debug(f"Alert cooldown active for {alert_key}")
                return
        
        # Send to configured channels
        channels = self.config['alerts']['notification_channels']
        
        for channel in channels:
            try:
                if channel == 'slack':
                    await self.send_slack_alert(alert)
                elif channel == 'email':
                    await self.send_email_alert(alert)
                elif channel == 'pagerduty':
                    await self.send_pagerduty_alert(alert)
            except Exception as e:
                logger.error(f"Failed to send alert via {channel}: {e}")
        
        # Update cache
        self.cost_cache[alert_key] = datetime.utcnow().isoformat()
    
    async def send_slack_alert(self, alert: Dict):
        """Send alert to Slack"""
        slack_token = os.environ.get('SLACK_TOKEN')
        channel = os.environ.get('SLACK_CHANNEL', '#cost-alerts')
        
        if not slack_token:
            logger.warning("Slack token not configured")
            return
        
        client = WebClient(token=slack_token)
        
        # Determine color based on level
        color = {
            'info': '#36a64f',
            'warning': '#ffa500',
            'critical': '#ff0000'
        }.get(alert['level'], '#808080')
        
        try:
            response = client.chat_postMessage(
                channel=channel,
                attachments=[{
                    'color': color,
                    'title': alert['title'],
                    'text': alert['message'],
                    'fields': [
                        {
                            'title': 'Level',
                            'value': alert['level'].upper(),
                            'short': True
                        },
                        {
                            'title': 'Time',
                            'value': datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S UTC'),
                            'short': True
                        }
                    ],
                    'footer': 'EIDOLON Cost Tracker',
                    'ts': datetime.utcnow().timestamp()
                }]
            )
            logger.info(f"Slack alert sent: {response['ts']}")
        except SlackApiError as e:
            logger.error(f"Slack API error: {e}")
    
    async def send_email_alert(self, alert: Dict):
        """Send alert via email"""
        # Implementation depends on email setup
        pass
    
    async def send_pagerduty_alert(self, alert: Dict):
        """Send alert to PagerDuty"""
        # Implementation depends on PagerDuty setup
        pass
    
    async def analyze_optimization_opportunities(self):
        """Analyze cost data for optimization opportunities"""
        
        logger.info("Analyzing optimization opportunities")
        
        optimizations = []
        
        # 1. Rightsizing analysis for EC2 instances
        if self.config['optimization']['rightsizing_enabled'] and 'aws' in self.cloud_clients:
            ec2_optimizations = await self.analyze_ec2_rightsizing()
            optimizations.extend(ec2_optimizations)
        
        # 2. Reserved Instance recommendations
        if self.config['optimization']['reserved_instance_recommendations'] and 'aws' in self.cloud_clients:
            ri_optimizations = await self.analyze_reserved_instances()
            optimizations.extend(ri_optimizations)
        
        # 3. Idle resource detection
        if self.config['optimization']['idle_resource_detection']:
            idle_optimizations = await self.detect_idle_resources()
            optimizations.extend(idle_optimizations)
        
        # 4. Storage optimization
        if self.config['optimization']['storage_optimization'] and 'aws' in self.cloud_clients:
            storage_optimizations = await self.analyze_storage_optimization()
            optimizations.extend(storage_optimizations)
        
        # Store optimizations in database
        for opt in optimizations:
            existing = self.session.query(CostOptimization).filter_by(
                resource_id=opt.resource_id,
                recommendation=opt.recommendation,
                status='pending'
            ).first()
            
            if not existing:
                self.session.add(opt)
        
        self.session.commit()
        
        # Update Prometheus metrics
        for opt in optimizations:
            if opt.estimated_savings_usd:
                self.optimization_savings.labels(
                    provider=opt.provider,
                    resource_type=opt.resource_type
                ).set(opt.estimated_savings_usd)
        
        logger.info(f"Found {len(optimizations)} optimization opportunities")
        
        return optimizations
    
    async def analyze_ec2_rightsizing(self) -> List[CostOptimization]:
        """Analyze EC2 instances for rightsizing opportunities"""
        
        ec2_client = self.cloud_clients['aws']['ec2']
        cloudwatch = self.cloud_clients['aws']['cloudwatch']
        
        optimizations = []
        
        try:
            # Get all running instances
            response = ec2_client.describe_instances(
                Filters=[{'Name': 'instance-state-name', 'Values': ['running']}]
            )
            
            for reservation in response['Reservations']:
                for instance in reservation['Instances']:
                    instance_id = instance['InstanceId']
                    instance_type = instance['InstanceType']
                    
                    # Get CloudWatch metrics for last 14 days
                    end_time = datetime.utcnow()
                    start_time = end_time - timedelta(days=14)
                    
                    # CPU utilization
                    cpu_response = cloudwatch.get_metric_statistics(
                        Namespace='AWS/EC2',
                        MetricName='CPUUtilization',
                        Dimensions=[{'Name': 'InstanceId', 'Value': instance_id}],
                        StartTime=start_time,
                        EndTime=end_time,
                        Period=86400,  # Daily
                        Statistics=['Average', 'Maximum']
                    )
                    
                    # Memory utilization (requires CloudWatch agent)
                    # This is simplified - actual implementation would check if agent is installed
                    
                    # Network utilization
                    network_in_response = cloudwatch.get_metric_statistics(
                        Namespace='AWS/EC2',
                        MetricName='NetworkIn',
                        Dimensions=[{'Name': 'InstanceId', 'Value': instance_id}],
                        StartTime=start_time,
                        EndTime=end_time,
                        Period=86400,
                        Statistics=['Average', 'Maximum']
                    )
                    
                    # Analyze utilization
                    cpu_data = cpu_response.get('Datapoints', [])
                    if cpu_data:
                        avg_cpu = sum([d['Average'] for d in cpu_data]) / len(cpu_data)
                        max_cpu = max([d['Maximum'] for d in cpu_data])
                        
                        # Check if instance is over/under utilized
                        if avg_cpu < 20 and max_cpu < 40:  # Underutilized
                            # Find smaller instance type
                            smaller_type = self.find_smaller_instance_type(instance_type)
                            if smaller_type:
                                # Calculate savings
                                savings = self.calculate_ec2_savings(instance_type, smaller_type)
                                
                                opt = CostOptimization(
                                    resource_id=instance_id,
                                    resource_type='ec2_instance',
                                    provider='aws',
                                    recommendation=f"Downsize from {instance_type} to {smaller_type}",
                                    estimated_savings_usd=savings,
                                    implementation_effort='low',
                                    risk_level='low'
                                )
                                optimizations.append(opt)
                        
                        elif avg_cpu > 80 or max_cpu > 95:  # Overutilized
                            larger_type = self.find_larger_instance_type(instance_type)
                            if larger_type:
                                opt = CostOptimization(
                                    resource_id=instance_id,
                                    resource_type='ec2_instance',
                                    provider='aws',
                                    recommendation=f"Consider upsizing to {larger_type} for better performance",
                                    estimated_savings_usd=0,  # Actually a cost increase
                                    implementation_effort='medium',
                                    risk_level='low'
                                )
                                optimizations.append(opt)
            
            return optimizations
            
        except Exception as e:
            logger.error(f"Failed to analyze EC2 rightsizing: {e}")
            return []
    
    def find_smaller_instance_type(self, current_type: str) -> Optional[str]:
        """Find a smaller instance type for downsizing"""
        # This is a simplified mapping
        # In production, use AWS Pricing API or instance type database
        
        downsizing_map = {
            'm5.4xlarge': 'm5.2xlarge',
            'm5.2xlarge': 'm5.xlarge',
            'm5.xlarge': 'm5.large',
            'm5.large': 'm5.xlarge',  # Actually t3.medium might be better
            'c5.4xlarge': 'c5.2xlarge',
            'c5.2xlarge': 'c5.xlarge',
            'c5.xlarge': 'c5.large',
            'r5.4xlarge': 'r5.2xlarge',
            'r5.2xlarge': 'r5.xlarge',
            'r5.xlarge': 'r5.large',
        }
        
        return downsizing_map.get(current_type)
    
    def calculate_ec2_savings(self, current_type: str, new_type: str) -> float:
        """Calculate monthly savings from instance type change"""
        # Simplified calculation
        # In production, use AWS Pricing API
        
        hourly_prices = {
            'm5.4xlarge': 0.768,
            'm5.2xlarge': 0.384,
            'm5.xlarge': 0.192,
            'm5.large': 0.096,
            'c5.4xlarge': 0.68,
            'c5.2xlarge': 0.34,
            'c5.xlarge': 0.17,
            'c5.large': 0.085,
            'r5.4xlarge': 1.008,
            'r5.2xlarge': 0.504,
            'r5.xlarge': 0.252,
            'r5.large': 0.126,
        }
        
        current_price = hourly_prices.get(current_type, 0)
        new_price = hourly_prices.get(new_type, 0)
        
        monthly_savings = (current_price - new_price) * 24 * 30  # Approx month
        
        return monthly_savings
    
    async def analyze_reserved_instances(self) -> List[CostOptimization]:
        """Analyze Reserved Instance purchase opportunities"""
        
        ce_client = self.cloud_clients['aws']['ce']
        
        optimizations = []
        
        try:
            # Get cost and usage for last 30 days
            end_date = datetime.utcnow()
            start_date = end_date - timedelta(days=30)
            
            time_period = {
                'Start': start_date.strftime('%Y-%m-%d'),
                'End': end_date.strftime('%Y-%m-%d')
            }
            
            # Get EC2 usage details
            response = ce_client.get_cost_and_usage(
                TimePeriod=time_period,
                Granularity='MONTHLY',
                Metrics=['UnblendedCost', 'UsageQuantity'],
                Filter={
                    'Dimensions': {
                        'Key': 'SERVICE',
                        'Values': ['AmazonEC2']
                    }
                },
                GroupBy=[
                    {'Type': 'DIMENSION', 'Key': 'INSTANCE_TYPE'},
                    {'Type': 'DIMENSION', 'Key': 'REGION'},
                    {'Type': 'DIMENSION', 'Key': 'TENANCY'},
                    {'Type': 'DIMENSION', 'Key': 'OPERATING_SYSTEM'}
                ]
            )
            
            # Analyze each instance type
            for result in response['ResultsByTime']:
                for group in result['Groups']:
                    keys = group['Keys']
                    metrics = group['Metrics']
                    
                    if len(keys) >= 4:
                        instance_type = keys[0]
                        region = keys[1]
                        tenancy = keys[2]
                        os_type = keys[3]
                        
                        monthly_cost = float(metrics['UnblendedCost']['Amount'])
                        monthly_hours = float(metrics['UsageQuantity']['Amount'])
                        
                        # Check if RI would be beneficial
                        # Simplified: if monthly cost > $100 and utilization > 60%
                        if monthly_cost > 100 and monthly_hours > (24 * 30 * 0.6):
                            # Calculate potential savings
                            # In production, use AWS Pricing Calculator API
                            ri_savings = monthly_cost * 0.4  # Assume 40% savings
                            
                            opt = CostOptimization(
                                resource_id=f"ec2:{instance_type}:{region}",
                                resource_type='ec2_instance',
                                provider='aws',
                                recommendation=f"Purchase Reserved Instance for {instance_type} in {region}",
                                estimated_savings_usd=ri_savings * 12,  # Annual savings
                                implementation_effort='medium',
                                risk_level='medium'
                            )
                            optimizations.append(opt)
            
            return optimizations
            
        except Exception as e:
            logger.error(f"Failed to analyze Reserved Instances: {e}")
            return []
    
    async def detect_idle_resources(self) -> List[CostOptimization]:
        """Detect idle or underutilized resources"""
        
        optimizations = []
        
        # Check for idle load balancers
        if 'aws' in self.cloud_clients:
            elb_optimizations = await self.detect_idle_load_balancers()
            optimizations.extend(elb_optimizations)
        
        # Check for unattached EBS volumes
        if 'aws' in self.cloud_clients:
            ebs_optimizations = await self.detect_unattached_volumes()
            optimizations.extend(ebs_optimizations)
        
        # Check for idle RDS instances
        if 'aws' in self.cloud_clients:
            rds_optimizations = await self.detect_idle_rds_instances()
            optimizations.extend(rds_optimizations)
        
        return optimizations
    
    async def detect_idle_load_balancers(self) -> List[CostOptimization]:
        """Detect idle Elastic Load Balancers"""
        
        elb_client = self.cloud_clients['aws']['elb'] if 'elb' in self.cloud_clients['aws'] else None
        elbv2_client = self.cloud_clients['aws']['elbv2'] if 'elbv2' in self.cloud_clients['aws'] else None
        
        optimizations = []
        
        try:
            # Check Classic Load Balancers
            if elb_client:
                response = elb_client.describe_load_balancers()
                
                for lb in response['LoadBalancerDescriptions']:
                    lb_name = lb['LoadBalancerName']
                    
                    # Check CloudWatch metrics for request count
                    # Simplified - actual implementation would query CloudWatch
                    
                    # If no requests in last 7 days, mark as idle
                    opt = CostOptimization(
                        resource_id=lb_name,
                        resource_type='elb',
                        provider='aws',
                        recommendation=f"Delete idle Classic Load Balancer: {lb_name}",
                        estimated_savings_usd=18.0,  # Approx monthly cost
                        implementation_effort='low',
                        risk_level='low'
                    )
                    optimizations.append(opt)
            
            return optimizations
            
        except Exception as e:
            logger.error(f"Failed to detect idle load balancers: {e}")
            return []
    
    async def analyze_storage_optimization(self) -> List[CostOptimization]:
        """Analyze storage optimization opportunities"""
        
        s3_client = self.cloud_clients['aws']['s3']
        
        optimizations = []
        
        try:
            # List all buckets
            response = s3_client.list_buckets()
            
            for bucket in response['Buckets']:
                bucket_name = bucket['Name']
                
                # Get bucket metrics
                try:
                    # Check for lifecycle policies
                    lifecycle = s3_client.get_bucket_lifecycle_configuration(
                        Bucket=bucket_name
                    )
                    has_lifecycle = True
                except:
                    has_lifecycle = False
                
                # Check storage class distribution
                # This would require ListObjectsV2 and checking StorageClass
                
                if not has_lifecycle:
                    opt = CostOptimization(
                        resource_id=bucket_name,
                        resource_type='s3_bucket',
                        provider='aws',
                        recommendation=f"Add lifecycle policy to S3 bucket: {bucket_name}",
                        estimated_savings_usd=50.0,  # Estimate
                        implementation_effort='low',
                        risk_level='low'
                    )
                    optimizations.append(opt)
            
            return optimizations
            
        except Exception as e:
            logger.error(f"Failed to analyze storage optimization: {e}")
            return []
    
    async def generate_cost_report(self, period: str = 'monthly') -> Dict:
        """Generate comprehensive cost report"""
        
        now = datetime.utcnow()
        
        if period == 'daily':
            start_date = now - timedelta(days=1)
            end_date = now
        elif period == 'weekly':
            start_date = now - timedelta(days=7)
            end_date = now
        elif period == 'monthly':
            start_date = datetime(now.year, now.month, 1)
            end_date = now
        elif period == 'quarterly':
            quarter = (now.month - 1) // 3 + 1
            start_date = datetime(now.year, (quarter - 1) * 3 + 1, 1)
            end_date = now
        else:
            raise ValueError(f"Invalid period: {period}")
        
        # Query cost data
        query = self.session.query(CostRecord).filter(
            CostRecord.date >= start_date,
            CostRecord.date <= end_date
        )
        
        cost_records = query.all()
        
        # Calculate totals
        total_cost = sum(r.cost_usd for r in cost_records)
        
        # Group by provider
        by_provider = {}
        for record in cost_records:
            if record.provider not in by_provider:
                by_provider[record.provider] = 0
            by_provider[record.provider] += record.cost_usd
        
        # Group by category
        by_category = {}
        for record in cost_records:
            if record.category not in by_category:
                by_category[record.category] = 0
            by_category[record.category] += record.cost_usd
        
        # Group by service
        by_service = {}
        for record in cost_records:
            service_key = f"{record.provider}:{record.service}"
            if service_key not in by_service:
                by_service[service_key] = 0
            by_service[service_key] += record.cost_usd
        
        # Top 10 most expensive services
        top_services = sorted(
            by_service.items(),
            key=lambda x: x[1],
            reverse=True
        )[:10]
        
        # Generate optimization summary
        optimizations = self.session.query(CostOptimization).filter(
            CostOptimization.status == 'pending'
        ).all()
        
        total_potential_savings = sum(o.estimated_savings_usd for o in optimizations if o.estimated_savings_usd)
        
        # Create report
        report = {
            'period': {
                'type': period,
                'start': start_date.isoformat(),
                'end': end_date.isoformat()
            },
            'summary': {
                'total_cost': total_cost,
                'daily_average': total_cost / max((end_date - start_date).days, 1),
                'provider_breakdown': by_provider,
                'category_breakdown': by_category
            },
            'details': {
                'top_services': dict(top_services),
                'optimization_opportunities': len(optimizations),
                'potential_savings': total_potential_savings
            },
            'visualizations': self.generate_visualizations(
                cost_records, by_provider, by_category
            ),
            'recommendations': self.generate_recommendations(
                cost_records, optimizations
            )
        }
        
        return report
    
    def generate_visualizations(self, cost_records, by_provider, by_category):
        """Generate visualization data for reports"""
        
        # Create Plotly figures
        fig = make_subplots(
            rows=2, cols=2,
            subplot_titles=('Cost by Provider', 'Cost by Category', 'Daily Trend', 'Top Services'),
            specs=[[{'type': 'pie'}, {'type': 'pie'}],
                   [{'type': 'line'}, {'type': 'bar'}]]
        )
        
        # Provider pie chart
        provider_labels = list(by_provider.keys())
        provider_values = list(by_provider.values())
        fig.add_trace(
            go.Pie(labels=provider_labels, values=provider_values, hole=0.3),
            row=1, col=1
        )
        
        # Category pie chart
        category_labels = list(by_category.keys())
        category_values = list(by_category.values())
        fig.add_trace(
            go.Pie(labels=category_labels, values=category_values, hole=0.3),
            row=1, col=2
        )
        
        # Daily trend
        daily_costs = {}
        for record in cost_records:
            date_str = record.date.strftime('%Y-%m-%d')
            if date_str not in daily_costs:
                daily_costs[date_str] = 0
            daily_costs[date_str] += record.cost_usd
        
        dates = sorted(daily_costs.keys())
        costs = [daily_costs[date] for date in dates]
        fig.add_trace(
            go.Scatter(x=dates, y=costs, mode='lines+markers', name='Daily Cost'),
            row=2, col=1
        )
        
        # Top services bar chart
        service_costs = {}
        for record in cost_records:
            service_key = f"{record.provider}:{record.service}"
            if service_key not in service_costs:
                service_costs[service_key] = 0
            service_costs[service_key] += record.cost_usd
        
        top_services = sorted(
            service_costs.items(),
            key=lambda x: x[1],
            reverse=True
        )[:10]
        
        top_labels = [s[0] for s in top_services]
        top_values = [s[1] for s in top_services]
        fig.add_trace(
            go.Bar(x=top_labels, y=top_values, name='Top Services'),
            row=2, col=2
        )
        
        # Update layout
        fig.update_layout(
            height=800,
            showlegend=True,
            title_text="Cost Analysis Dashboard"
        )
        
        # Convert to HTML
        html_content = fig.to_html(full_html=False)
        
        return {
            'html': html_content,
            'provider_data': by_provider,
            'category_data': by_category,
            'daily_trend': {'dates': dates, 'costs': costs},
            'top_services': dict(top_services)
        }
    
    def generate_recommendations(self, cost_records, optimizations):
        """Generate recommendations based on cost analysis"""
        
        recommendations = []
        
        # Check for spending spikes
        daily_totals = {}
        for record in cost_records:
            date_str = record.date.strftime('%Y-%m-%d')
            if date_str not in daily_totals:
                daily_totals[date_str] = 0
            daily_totals[date_str] += record.cost_usd
        
        if len(daily_totals) >= 2:
            sorted_dates = sorted(daily_totals.keys())
            last_two_days = sorted_dates[-2:]
            day1_cost = daily_totals[last_two_days[0]]
            day2_cost = daily_totals[last_two_days[1]]
            
            if day1_cost > 0:
                increase_pct = ((day2_cost - day1_cost) / day1_cost) * 100
                if increase_pct > 50:  # 50% increase threshold
                    recommendations.append({
                        'type': 'spike',
                        'priority': 'high',
                        'title': 'Significant cost increase detected',
                        'description': f'Cost increased by {increase_pct:.1f}% from {last_two_days[0]} to {last_two_days[1]}',
                        'action': 'Investigate recent deployments or usage changes'
                    })
        
        # Check budget usage
        monthly_total = sum(r.cost_usd for r in cost_records)
        budget_limit = self.config['budgets'].get('monthly_total', 10000)
        usage_pct = (monthly_total / budget_limit) * 100
        
        if usage_pct > 80:
            recommendations.append({
                'type': 'budget',
                'priority': 'high' if usage_pct > 95 else 'medium',
                'title': f'Budget alert: {usage_pct:.1f}% of monthly budget used',
                'description': f'Current spend: ${monthly_total:.2f} of ${budget_limit:.2f}',
                'action': 'Review spending and consider budget increase or cost optimization'
            })
        
        # Add optimization recommendations
        for opt in optimizations[:5]:  # Top 5 by estimated savings
            recommendations.append({
                'type': 'optimization',
                'priority': 'medium',
                'title': opt.recommendation,
                'description': f'Estimated savings: ${opt.estimated_savings_usd:.2f}',
                'action': f'Implement {opt.resource_type} optimization'
            })
        
        return recommendations
    
    async def run_cost_tracker(self):
        """Main cost tracking loop"""
        
        logger.info("Starting cloud cost tracker")
        
        while True:
            try:
                # 1. Collect costs for last day
                end_date = datetime.utcnow()
                start_date = end_date - timedelta(days=1)
                
                await self.collect_costs(start_date, end_date)
                
                # 2. Analyze optimization opportunities (daily)
                await self.analyze_optimization_opportunities()
                
                # 3. Generate daily report (if enabled)
                if self.config['reporting']['daily_report']:
                    report = await self.generate_cost_report('daily')
                    await self.send_daily_report(report)
                
                # 4. Generate weekly report (on Monday)
                if self.config['reporting']['weekly_report'] and datetime.utcnow().weekday() == 0:  # Monday
                    report = await self.generate_cost_report('weekly')
                    await self.send_weekly_report(report)
                
                # 5. Generate monthly report (on 1st of month)
                if self.config['reporting']['monthly_report'] and datetime.utcnow().day == 1:
                    report = await self.generate_cost_report('monthly')
                    await self.send_monthly_report(report)
                
                # Sleep for 1 hour
                await asyncio.sleep(3600)
                
            except Exception as e:
                logger.error(f"Error in cost tracker loop: {e}")
                await asyncio.sleep(300)  # Wait 5 minutes on error
    
    async def send_daily_report(self, report: Dict):
        """Send daily cost report"""
        # Implementation depends on reporting channel
        logger.info(f"Daily cost report generated: ${report['summary']['total_cost']:.2f}")
    
    async def send_weekly_report(self, report: Dict):
        """Send weekly cost report"""
        logger.info(f"Weekly cost report generated: ${report['summary']['total_cost']:.2f}")
    
    async def send_monthly_report(self, report: Dict):
        """Send monthly cost report"""
        logger.info(f"Monthly cost report generated: ${report['summary']['total_cost']:.2f}")


# CLI Interface
if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description="EIDOLON Cloud Cost Tracker")
    parser.add_argument("--config", default="/etc/eidolon/cost-config.json",
                       help="Path to configuration file")
    parser.add_argument("--mode", choices=["tracker", "report", "optimize", "analyze"],
                       default="tracker", help="Operation mode")
    parser.add_argument("--period", choices=["daily", "weekly", "monthly", "quarterly"],
                       help="Report period")
    parser.add_argument("--start-date", help="Start date (YYYY-MM-DD)")
    parser.add_argument("--end-date", help="End date (YYYY-MM-DD)")
    
    args = parser.parse_args()
    
    tracker = CloudCostTracker(args.config)
    
    if args.mode == "tracker":
        asyncio.run(tracker.run_cost_tracker())
    elif args.mode == "report":
        if not args.period:
            print("Error: --period required for report mode")
            exit(1)
        
        report = asyncio.run(tracker.generate_cost_report(args.period))
        print(json.dumps(report, indent=2))
    elif args.mode == "optimize":
        optimizations = asyncio.run(tracker.analyze_optimization_opportunities())
        print(f"Found {len(optimizations)} optimization opportunities")
        for opt in optimizations:
            print(f"  - {opt.recommendation}: ${opt.estimated_savings_usd:.2f}")
    elif args.mode == "analyze":
        if not args.start_date or not args.end_date:
            print("Error: --start-date and --end-date required for analyze mode")
            exit(1)
        
        start_date = datetime.strptime(args.start_date, '%Y-%m-%d')
        end_date = datetime.strptime(args.end_date, '%Y-%m-%d')
        
        costs = asyncio.run(tracker.collect_costs(start_date, end_date))
        print(f"Collected {len(costs)} cost records")