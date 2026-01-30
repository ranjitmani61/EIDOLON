#!/usr/bin/env python3
"""
EIDOLON Resource Allocator v1.0
Intelligent resource allocation with predictive scaling and cost optimization
"""

import asyncio
import json
import logging
import math
import random
import time
from collections import deque
from dataclasses import dataclass, asdict
from datetime import datetime, timedelta
from enum import Enum
from typing import Dict, List, Optional, Tuple, Any
import numpy as np
from scipy import stats
from kubernetes import client, config
from kubernetes.client.rest import ApiException
import boto3
import google.cloud.compute_v1 as compute_v1
from azure.mgmt.compute import ComputeManagementClient
from azure.identity import DefaultAzureCredential
from prometheus_client import Gauge, Histogram


class ResourceType(Enum):
    CPU = "cpu"
    MEMORY = "memory"
    GPU = "gpu"
    STORAGE = "storage"
    NETWORK = "network"


class AllocationStrategy(Enum):
    PREDICTIVE = "predictive"
    REACTIVE = "reactive"
    COST_OPTIMIZED = "cost_optimized"
    PERFORMANCE_OPTIMIZED = "performance_optimized"


@dataclass
class ResourceRequest:
    resource_type: ResourceType
    quantity: float
    priority: int  # 1-10, higher is more urgent
    deadline: Optional[float]  # Unix timestamp
    requirements: Dict[str, Any]
    request_id: str


@dataclass
class ResourceAllocation:
    request_id: str
    resource_type: ResourceType
    allocated_quantity: float
    node_id: str
    cost_per_hour: float
    start_time: float
    end_time: Optional[float]
    efficiency_score: float


class ResourceAllocator:
    """Intelligent resource allocation with multi-cloud support"""
    
    def __init__(self, config_path: str = "/etc/eidolon/allocator-config.json"):
        self.config = self._load_config(config_path)
        self.allocations = {}
        self.pending_requests = deque()
        self.resource_pool = self._initialize_resource_pool()
        self.history = deque(maxlen=10000)
        
        # Initialize cloud clients
        self.cloud_clients = self._initialize_cloud_clients()
        
        # Initialize Kubernetes client if configured
        if self.config.get("kubernetes_enabled", False):
            try:
                config.load_incluster_config()  # For in-cluster
                self.k8s_client = client.CoreV1Api()
                self.k8s_apps_client = client.AppsV1Api()
            except:
                config.load_kube_config()  # For local development
                self.k8s_client = client.CoreV1Api()
                self.k8s_apps_client = client.AppsV1Api()
        
        # Prometheus metrics
        self.allocation_efficiency = Gauge(
            'eidolon_allocation_efficiency',
            'Resource allocation efficiency score',
            ['resource_type', 'strategy']
        )
        self.allocation_latency = Histogram(
            'eidolon_allocation_latency_ms',
            'Resource allocation latency in milliseconds',
            ['resource_type']
        )
        self.resource_utilization = Gauge(
            'eidolon_resource_utilization_percent',
            'Resource utilization percentage',
            ['resource_type', 'node_id']
        )
        self.cost_per_hour = Gauge(
            'eidolon_resource_cost_per_hour',
            'Resource cost per hour',
            ['resource_type', 'cloud_provider', 'region']
        )
        
        # Machine learning model for prediction
        self.prediction_model = self._initialize_prediction_model()
        
        logger.info("ResourceAllocator initialized")
    
    def _load_config(self, config_path: str) -> Dict:
        """Load configuration with defaults"""
        default_config = {
            "allocation_strategy": "predictive",
            "prediction_window": 300,  # 5 minutes
            "min_efficiency_threshold": 0.7,
            "max_cost_per_hour": 100.0,
            "cloud_providers": ["aws", "gcp", "azure"],
            "kubernetes_enabled": True,
            "auto_scaling_enabled": True,
            "resource_overcommit_factor": 1.1,
            "cost_optimization_weight": 0.6,
            "performance_weight": 0.4,
            "allocation_timeout": 30,  # seconds
            "reallocation_interval": 60,  # seconds
            "historical_data_window": 86400,  # 24 hours
        }
        
        try:
            with open(config_path, 'r') as f:
                user_config = json.load(f)
                default_config.update(user_config)
        except FileNotFoundError:
            logger.warning(f"Config file not found: {config_path}")
        
        return default_config
    
    def _initialize_resource_pool(self) -> Dict:
        """Initialize resource pool from configuration"""
        pool = {
            ResourceType.CPU: {},
            ResourceType.MEMORY: {},
            ResourceType.GPU: {},
            ResourceType.STORAGE: {},
            ResourceType.NETWORK: {}
        }
        
        # Add local resources
        pool[ResourceType.CPU]["local"] = {
            "total": os.cpu_count(),
            "allocated": 0,
            "cost_per_hour": 0.0,
            "efficiency": 1.0
        }
        
        # Add cloud resources from config
        for provider in self.config["cloud_providers"]:
            self._add_cloud_resources(pool, provider)
        
        return pool
    
    def _add_cloud_resources(self, pool: Dict, provider: str):
        """Add cloud provider resources to pool"""
        if provider == "aws":
            # Initialize AWS resources
            ec2 = boto3.client('ec2', region_name='us-east-1')
            instances = ec2.describe_instances(
                Filters=[{'Name': 'instance-state-name', 'Values': ['running']}]
            )
            
            for reservation in instances['Reservations']:
                for instance in reservation['Instances']:
                    instance_id = instance['InstanceId']
                    instance_type = instance['InstanceType']
                    
                    # Get instance details
                    instance_info = ec2.describe_instance_types(
                        InstanceTypes=[instance_type]
                    )['InstanceTypes'][0]
                    
                    # Add to pool
                    pool[ResourceType.CPU][f"aws:{instance_id}"] = {
                        "total": instance_info['VCpuInfo']['DefaultVCpus'],
                        "allocated": 0,
                        "cost_per_hour": self._get_aws_instance_cost(instance_type),
                        "efficiency": 1.0,
                        "metadata": {
                            "provider": "aws",
                            "instance_type": instance_type,
                            "region": 'us-east-1'
                        }
                    }
                    
                    pool[ResourceType.MEMORY][f"aws:{instance_id}"] = {
                        "total": instance_info['MemoryInfo']['SizeInMiB'] * 1024 * 1024,
                        "allocated": 0,
                        "cost_per_hour": 0,  # Included in instance cost
                        "efficiency": 1.0
                    }
        
        elif provider == "gcp":
            # Initialize GCP resources
            # Similar implementation for GCP
            pass
        
        elif provider == "azure":
            # Initialize Azure resources
            # Similar implementation for Azure
            pass
    
    def _initialize_cloud_clients(self) -> Dict:
        """Initialize cloud provider clients"""
        clients = {}
        
        if "aws" in self.config["cloud_providers"]:
            clients["aws"] = {
                "ec2": boto3.client('ec2'),
                "ecs": boto3.client('ecs'),
                "cloudwatch": boto3.client('cloudwatch')
            }
        
        if "gcp" in self.config["cloud_providers"]:
            # Initialize GCP clients
            pass
        
        if "azure" in self.config["cloud_providers"]:
            # Initialize Azure clients
            pass
        
        return clients
    
    def _initialize_prediction_model(self):
        """Initialize ML model for resource prediction"""
        # Simple linear regression model for now
        # In production, use TensorFlow/PyTorch with LSTM/Transformer
        return {
            "cpu": {"coefficients": [], "intercept": 0},
            "memory": {"coefficients": [], "intercept": 0},
            "gpu": {"coefficients": [], "intercept": 0}
        }
    
    async def allocate_resources(self, request: ResourceRequest) -> ResourceAllocation:
        """Allocate resources for a request"""
        start_time = time.time()
        
        try:
            # Choose allocation strategy
            strategy = self._choose_allocation_strategy(request)
            
            # Find optimal resource allocation
            allocation = await self._find_optimal_allocation(request, strategy)
            
            # Validate allocation
            if not self._validate_allocation(allocation):
                raise ValueError(f"Invalid allocation for request {request.request_id}")
            
            # Reserve resources
            await self._reserve_resources(allocation)
            
            # Record allocation
            self.allocations[request.request_id] = allocation
            self.history.append({
                "timestamp": time.time(),
                "request": asdict(request),
                "allocation": asdict(allocation),
                "strategy": strategy.value
            })
            
            # Update metrics
            self.allocation_efficiency.labels(
                resource_type=request.resource_type.value,
                strategy=strategy.value
            ).set(allocation.efficiency_score)
            
            self.allocation_latency.labels(
                resource_type=request.resource_type.value
            ).observe((time.time() - start_time) * 1000)
            
            logger.info(f"Allocated {allocation.allocated_quantity} "
                       f"{request.resource_type.value} for request {request.request_id}")
            
            return allocation
            
        except Exception as e:
            logger.error(f"Failed to allocate resources for request {request.request_id}: {e}")
            raise
    
    def _choose_allocation_strategy(self, request: ResourceRequest) -> AllocationStrategy:
        """Choose optimal allocation strategy based on request and current conditions"""
        
        # Check for deadline
        if request.deadline and request.deadline - time.time() < 30:
            return AllocationStrategy.PERFORMANCE_OPTIMIZED
        
        # Check cost constraints
        if "max_cost" in request.requirements:
            return AllocationStrategy.COST_OPTIMIZED
        
        # Use configured strategy
        strategy_map = {
            "predictive": AllocationStrategy.PREDICTIVE,
            "reactive": AllocationStrategy.REACTIVE,
            "cost_optimized": AllocationStrategy.COST_OPTIMIZED,
            "performance_optimized": AllocationStrategy.PERFORMANCE_OPTIMIZED
        }
        
        return strategy_map.get(
            self.config["allocation_strategy"],
            AllocationStrategy.PREDICTIVE
        )
    
    async def _find_optimal_allocation(self, request: ResourceRequest, 
                                     strategy: AllocationStrategy) -> ResourceAllocation:
        """Find optimal resource allocation based on strategy"""
        
        if strategy == AllocationStrategy.PREDICTIVE:
            return await self._predictive_allocation(request)
        elif strategy == AllocationStrategy.REACTIVE:
            return await self._reactive_allocation(request)
        elif strategy == AllocationStrategy.COST_OPTIMIZED:
            return await self._cost_optimized_allocation(request)
        elif strategy == AllocationStrategy.PERFORMANCE_OPTIMIZED:
            return await self._performance_optimized_allocation(request)
        else:
            return await self._predictive_allocation(request)
    
    async def _predictive_allocation(self, request: ResourceRequest) -> ResourceAllocation:
        """Predictive allocation using ML model"""
        # Predict future resource needs
        predicted_needs = self._predict_resource_needs(request)
        
        # Find nodes with predicted capacity
        candidate_nodes = self._find_nodes_with_capacity(
            request.resource_type,
            predicted_needs,
            consider_future=True
        )
        
        # Score candidates
        scored_nodes = []
        for node_id in candidate_nodes:
            score = self._calculate_allocation_score(
                node_id, request, predicted_needs, AllocationStrategy.PREDICTIVE
            )
            scored_nodes.append((node_id, score))
        
        # Select best node
        if not scored_nodes:
            raise ValueError(f"No suitable nodes found for {request.resource_type.value}")
        
        best_node = max(scored_nodes, key=lambda x: x[1])
        node_id = best_node[0]
        
        # Calculate efficient allocation
        allocated_quantity = min(
            predicted_needs * 1.2,  # Add 20% buffer
            self.resource_pool[request.resource_type][node_id]["total"] * 0.9  # Max 90% utilization
        )
        
        return ResourceAllocation(
            request_id=request.request_id,
            resource_type=request.resource_type,
            allocated_quantity=allocated_quantity,
            node_id=node_id,
            cost_per_hour=self.resource_pool[request.resource_type][node_id]["cost_per_hour"],
            start_time=time.time(),
            end_time=None,
            efficiency_score=best_node[1]
        )
    
    async def _reactive_allocation(self, request: ResourceRequest) -> ResourceAllocation:
        """Reactive allocation based on current availability"""
        # Find nodes with immediate capacity
        candidate_nodes = self._find_nodes_with_capacity(
            request.resource_type,
            request.quantity,
            consider_future=False
        )
        
        if not candidate_nodes:
            # Try to free up resources
            await self._reclaim_resources(request.resource_type, request.quantity)
            candidate_nodes = self._find_nodes_with_capacity(
                request.resource_type,
                request.quantity,
                consider_future=False
            )
        
        if not candidate_nodes:
            # Scale up resources
            new_nodes = await self._scale_up_resources(request.resource_type, request.quantity)
            candidate_nodes.extend(new_nodes)
        
        # Select node with most available capacity
        best_node = max(
            candidate_nodes,
            key=lambda node_id: self._get_available_capacity(node_id, request.resource_type)
        )
        
        return ResourceAllocation(
            request_id=request.request_id,
            resource_type=request.resource_type,
            allocated_quantity=request.quantity,
            node_id=best_node,
            cost_per_hour=self.resource_pool[request.resource_type][best_node]["cost_per_hour"],
            start_time=time.time(),
            end_time=None,
            efficiency_score=self._calculate_efficiency_score(best_node, request)
        )
    
    async def _cost_optimized_allocation(self, request: ResourceRequest) -> ResourceAllocation:
        """Cost-optimized allocation"""
        max_cost = request.requirements.get("max_cost", self.config["max_cost_per_hour"])
        
        # Find all nodes that can satisfy the request
        candidate_nodes = self._find_nodes_with_capacity(
            request.resource_type,
            request.quantity,
            consider_future=False
        )
        
        # Filter by cost
        affordable_nodes = [
            node_id for node_id in candidate_nodes
            if self.resource_pool[request.resource_type][node_id]["cost_per_hour"] <= max_cost
        ]
        
        if not affordable_nodes:
            # Find cheapest node even if it needs scaling
            cheapest_node = min(
                self.resource_pool[request.resource_type].items(),
                key=lambda x: x[1]["cost_per_hour"]
            )[0]
            
            # Scale if necessary
            if self._get_available_capacity(cheapest_node, request.resource_type) < request.quantity:
                await self._scale_up_node(cheapest_node, request.resource_type, request.quantity)
            
            affordable_nodes = [cheapest_node]
        
        # Select cheapest node
        cheapest_node = min(
            affordable_nodes,
            key=lambda node_id: self.resource_pool[request.resource_type][node_id]["cost_per_hour"]
        )
        
        return ResourceAllocation(
            request_id=request.request_id,
            resource_type=request.resource_type,
            allocated_quantity=request.quantity,
            node_id=cheapest_node,
            cost_per_hour=self.resource_pool[request.resource_type][cheapest_node]["cost_per_hour"],
            start_time=time.time(),
            end_time=None,
            efficiency_score=self._calculate_cost_efficiency_score(cheapest_node, request)
        )
    
    async def _performance_optimized_allocation(self, request: ResourceRequest) -> ResourceAllocation:
        """Performance-optimized allocation"""
        # Find nodes with best performance characteristics
        candidate_nodes = self._find_nodes_with_capacity(
            request.resource_type,
            request.quantity,
            consider_future=False
        )
        
        if not candidate_nodes:
            # Create high-performance node
            new_node = await self._create_high_performance_node(request)
            candidate_nodes = [new_node]
        
        # Score nodes based on performance metrics
        scored_nodes = []
        for node_id in candidate_nodes:
            performance_score = self._calculate_performance_score(node_id, request)
            scored_nodes.append((node_id, performance_score))
        
        best_node = max(scored_nodes, key=lambda x: x[1])
        
        # Allocate with performance buffer
        allocated_quantity = request.quantity * 1.5  # 50% performance buffer
        
        return ResourceAllocation(
            request_id=request.request_id,
            resource_type=request.resource_type,
            allocated_quantity=allocated_quantity,
            node_id=best_node[0],
            cost_per_hour=self.resource_pool[request.resource_type][best_node[0]]["cost_per_hour"],
            start_time=time.time(),
            end_time=None,
            efficiency_score=best_node[1]
        )
    
    def _predict_resource_needs(self, request: ResourceRequest) -> float:
        """Predict future resource needs using ML model"""
        # Extract features from request
        features = self._extract_prediction_features(request)
        
        # Get model for resource type
        model = self.prediction_model[request.resource_type.value]
        
        if model["coefficients"] and len(model["coefficients"]) == len(features):
            # Linear prediction
            prediction = np.dot(features, model["coefficients"]) + model["intercept"]
        else:
            # Fallback: use request quantity with trend adjustment
            historical_trend = self._calculate_resource_trend(request.resource_type)
            prediction = request.quantity * (1 + historical_trend)
        
        # Add safety margin
        prediction = prediction * 1.2  # 20% safety margin
        
        return max(prediction, request.quantity)
    
    def _calculate_resource_trend(self, resource_type: ResourceType) -> float:
        """Calculate resource usage trend from history"""
        recent_history = [
            h for h in self.history
            if h["request"]["resource_type"] == resource_type.value
            and h["timestamp"] > time.time() - self.config["historical_data_window"]
        ]
        
        if len(recent_history) < 10:
            return 0.0
        
        # Calculate trend using linear regression
        timestamps = [h["timestamp"] for h in recent_history]
        quantities = [h["request"]["quantity"] for h in recent_history]
        
        if len(set(timestamps)) < 2:
            return 0.0
        
        slope, intercept, r_value, p_value, std_err = stats.linregress(
            timestamps, quantities
        )
        
        return slope / np.mean(quantities) if np.mean(quantities) > 0 else 0.0
    
    def _find_nodes_with_capacity(self, resource_type: ResourceType, 
                                 required_quantity: float, 
                                 consider_future: bool = False) -> List[str]:
        """Find nodes with sufficient capacity"""
        suitable_nodes = []
        
        for node_id, node_info in self.resource_pool[resource_type].items():
            available_capacity = self._get_available_capacity(node_id, resource_type)
            
            if consider_future:
                # Consider predicted future allocations
                predicted_allocations = self._get_predicted_allocations(node_id, resource_type)
                future_available = available_capacity - predicted_allocations
                if future_available >= required_quantity:
                    suitable_nodes.append(node_id)
            else:
                if available_capacity >= required_quantity:
                    suitable_nodes.append(node_id)
        
        return suitable_nodes
    
    def _get_available_capacity(self, node_id: str, resource_type: ResourceType) -> float:
        """Get available capacity for a node"""
        if node_id not in self.resource_pool[resource_type]:
            return 0.0
        
        node_info = self.resource_pool[resource_type][node_id]
        allocated = node_info.get("allocated", 0)
        total = node_info.get("total", 0)
        
        # Apply overcommit factor
        overcommit_factor = self.config.get("resource_overcommit_factor", 1.0)
        effective_total = total * overcommit_factor
        
        return max(0, effective_total - allocated)
    
    def _calculate_allocation_score(self, node_id: str, request: ResourceRequest,
                                  predicted_needs: float, strategy: AllocationStrategy) -> float:
        """Calculate allocation score for a node"""
        weights = {
            "cost": self.config.get("cost_optimization_weight", 0.6),
            "performance": self.config.get("performance_weight", 0.4),
            "efficiency": 0.3,
            "proximity": 0.1
        }
        
        scores = {}
        
        # Cost score (lower is better)
        cost_per_hour = self.resource_pool[request.resource_type][node_id]["cost_per_hour"]
        max_cost = request.requirements.get("max_cost", float('inf'))
        cost_score = 1.0 - min(cost_per_hour / max_cost, 1.0) if max_cost > 0 else 1.0
        
        # Performance score
        performance_score = self._calculate_performance_score(node_id, request)
        
        # Efficiency score
        efficiency_score = self._calculate_efficiency_score(node_id, request)
        
        # Proximity score (for data locality)
        proximity_score = self._calculate_proximity_score(node_id, request)
        
        # Weighted sum
        total_score = (
            weights["cost"] * cost_score +
            weights["performance"] * performance_score +
            weights["efficiency"] * efficiency_score +
            weights["proximity"] * proximity_score
        )
        
        # Adjust for strategy
        if strategy == AllocationStrategy.COST_OPTIMIZED:
            total_score *= (1 + weights["cost"])
        elif strategy == AllocationStrategy.PERFORMANCE_OPTIMIZED:
            total_score *= (1 + weights["performance"])
        
        return total_score
    
    def _calculate_performance_score(self, node_id: str, request: ResourceRequest) -> float:
        """Calculate performance score for a node"""
        # Get node performance metrics
        node_info = self.resource_pool[request.resource_type][node_id]
        
        # Check for GPU-specific performance
        if request.resource_type == ResourceType.GPU:
            gpu_type = node_info.get("metadata", {}).get("gpu_type", "unknown")
            gpu_performance = {
                "v100": 1.0,
                "a100": 1.5,
                "h100": 2.0,
                "rtx4090": 0.8,
                "unknown": 0.5
            }.get(gpu_type, 0.5)
            
            return gpu_performance
        
        # CPU performance based on clock speed and cores
        if request.resource_type == ResourceType.CPU:
            cpu_speed = node_info.get("metadata", {}).get("clock_speed_ghz", 2.0)
            cpu_cores = node_info.get("total", 1)
            return min(cpu_speed * cpu_cores / 100, 1.0)
        
        # Network performance
        if request.resource_type == ResourceType.NETWORK:
            bandwidth = node_info.get("metadata", {}).get("bandwidth_gbps", 1.0)
            return min(bandwidth / 10, 1.0)
        
        return 0.5  # Default score
    
    def _calculate_efficiency_score(self, node_id: str, request: ResourceRequest) -> float:
        """Calculate allocation efficiency score"""
        node_info = self.resource_pool[request.resource_type][node_id]
        
        total = node_info.get("total", 1)
        allocated = node_info.get("allocated", 0)
        requested = request.quantity
        
        # Calculate utilization after allocation
        new_utilization = (allocated + requested) / total if total > 0 else 1.0
        
        # Optimal utilization is around 70-80%
        optimal_range = (0.7, 0.8)
        
        if optimal_range[0] <= new_utilization <= optimal_range[1]:
            return 1.0
        elif new_utilization < optimal_range[0]:
            # Underutilization penalty
            return new_utilization / optimal_range[0]
        else:
            # Overutilization penalty
            return 1.0 - (new_utilization - optimal_range[1]) / (1 - optimal_range[1])
    
    def _calculate_proximity_score(self, node_id: str, request: ResourceRequest) -> float:
        """Calculate data locality/proximity score"""
        # Check if request has data locality requirements
        data_locations = request.requirements.get("data_locations", [])
        
        if not data_locations:
            return 0.5  # Neutral score
        
        # Get node location
        node_location = self.resource_pool[request.resource_type][node_id].get(
            "metadata", {}
        ).get("region", "unknown")
        
        # Calculate proximity
        if node_location in data_locations:
            return 1.0  # Same region
        elif any(loc.startswith(node_location[:2]) for loc in data_locations):
            return 0.7  # Same continent
        else:
            return 0.3  # Different continent
    
    async def _reserve_resources(self, allocation: ResourceAllocation):
        """Reserve resources for an allocation"""
        resource_type = allocation.resource_type
        node_id = allocation.node_id
        
        if node_id not in self.resource_pool[resource_type]:
            raise ValueError(f"Node {node_id} not found for {resource_type.value}")
        
        # Update allocated amount
        self.resource_pool[resource_type][node_id]["allocated"] += allocation.allocated_quantity
        
        # Update utilization metric
        total = self.resource_pool[resource_type][node_id]["total"]
        utilization = (self.resource_pool[resource_type][node_id]["allocated"] / total 
                      if total > 0 else 0)
        
        self.resource_utilization.labels(
            resource_type=resource_type.value,
            node_id=node_id
        ).set(utilization * 100)
    
    async def _reclaim_resources(self, resource_type: ResourceType, required_quantity: float):
        """Reclaim resources by deallocating low-priority allocations"""
        # Find low-priority allocations to reclaim
        low_priority_allocations = [
            (req_id, alloc) for req_id, alloc in self.allocations.items()
            if alloc.resource_type == resource_type
            and self._get_request_priority(req_id) < 5  # Low priority
            and alloc.end_time is None  # Still active
        ]
        
        # Sort by priority (lowest first) and efficiency (lowest first)
        low_priority_allocations.sort(
            key=lambda x: (self._get_request_priority(x[0]), x[1].efficiency_score)
        )
        
        reclaimed = 0
        for req_id, alloc in low_priority_allocations:
            if reclaimed >= required_quantity:
                break
            
            # Deallocate
            await self.deallocate_resources(req_id)
            reclaimed += alloc.allocated_quantity
            
            logger.info(f"Reclaimed {alloc.allocated_quantity} "
                       f"{resource_type.value} from request {req_id}")
    
    async def _scale_up_resources(self, resource_type: ResourceType, 
                                required_quantity: float) -> List[str]:
        """Scale up resources by adding new nodes"""
        new_nodes = []
        
        if "aws" in self.config["cloud_providers"]:
            # Scale up in AWS
            new_node_id = await self._scale_up_aws(resource_type, required_quantity)
            if new_node_id:
                new_nodes.append(new_node_id)
        
        if "gcp" in self.config["cloud_providers"]:
            # Scale up in GCP
            pass
        
        if "azure" in self.config["cloud_providers"]:
            # Scale up in Azure
            pass
        
        return new_nodes
    
    async def _scale_up_aws(self, resource_type: ResourceType, 
                          required_quantity: float) -> Optional[str]:
        """Scale up resources in AWS"""
        ec2 = self.cloud_clients["aws"]["ec2"]
        
        # Choose instance type based on resource needs
        instance_type = self._choose_aws_instance_type(resource_type, required_quantity)
        
        try:
            # Launch new instance
            response = ec2.run_instances(
                ImageId=self.config.get("aws_ami_id", "ami-0c55b159cbfafe1f0"),
                InstanceType=instance_type,
                MinCount=1,
                MaxCount=1,
                KeyName=self.config.get("aws_key_name"),
                SecurityGroupIds=self.config.get("aws_security_groups", []),
                SubnetId=self.config.get("aws_subnet_id"),
                InstanceInitiatedShutdownBehavior='terminate',
                TagSpecifications=[{
                    'ResourceType': 'instance',
                    'Tags': [{'Key': 'Name', 'Value': f'eidolon-{resource_type.value}-{int(time.time())}'}]
                }]
            )
            
            instance_id = response['Instances'][0]['InstanceId']
            node_id = f"aws:{instance_id}"
            
            # Wait for instance to be running
            waiter = ec2.get_waiter('instance_running')
            waiter.wait(InstanceIds=[instance_id])
            
            # Add to resource pool
            instance_info = ec2.describe_instance_types(
                InstanceTypes=[instance_type]
            )['InstanceTypes'][0]
            
            if resource_type == ResourceType.CPU:
                self.resource_pool[ResourceType.CPU][node_id] = {
                    "total": instance_info['VCpuInfo']['DefaultVCpus'],
                    "allocated": 0,
                    "cost_per_hour": self._get_aws_instance_cost(instance_type),
                    "efficiency": 1.0,
                    "metadata": {
                        "provider": "aws",
                        "instance_type": instance_type,
                        "region": 'us-east-1'
                    }
                }
            
            logger.info(f"Scaled up AWS instance {instance_id} of type {instance_type}")
            return node_id
            
        except Exception as e:
            logger.error(f"Failed to scale up AWS resources: {e}")
            return None
    
    def _choose_aws_instance_type(self, resource_type: ResourceType, 
                                required_quantity: float) -> str:
        """Choose appropriate AWS instance type"""
        # This is a simplified version - in production, use AWS pricing API
        # and instance type recommendations
        
        if resource_type == ResourceType.CPU:
            if required_quantity <= 2:
                return "t3.micro"
            elif required_quantity <= 4:
                return "t3.medium"
            elif required_quantity <= 8:
                return "m5.large"
            elif required_quantity <= 16:
                return "m5.xlarge"
            else:
                return "m5.4xlarge"
        
        elif resource_type == ResourceType.GPU:
            if required_quantity <= 1:
                return "g4dn.xlarge"
            elif required_quantity <= 4:
                return "g4dn.4xlarge"
            else:
                return "p3.8xlarge"
        
        return "t3.micro"  # Default
    
    def _get_aws_instance_cost(self, instance_type: str) -> float:
        """Get AWS instance cost per hour"""
        # Simplified pricing - in production, use AWS Pricing API
        pricing = {
            "t3.micro": 0.0104,
            "t3.medium": 0.0416,
            "m5.large": 0.096,
            "m5.xlarge": 0.192,
            "m5.4xlarge": 0.768,
            "g4dn.xlarge": 0.526,
            "g4dn.4xlarge": 1.204,
            "p3.8xlarge": 12.24
        }
        
        return pricing.get(instance_type, 1.0)
    
    async def deallocate_resources(self, request_id: str):
        """Deallocate resources for a request"""
        if request_id not in self.allocations:
            logger.warning(f"No allocation found for request {request_id}")
            return
        
        allocation = self.allocations[request_id]
        
        # Release resources
        node_id = allocation.node_id
        resource_type = allocation.resource_type
        
        if node_id in self.resource_pool[resource_type]:
            self.resource_pool[resource_type][node_id]["allocated"] -= allocation.allocated_quantity
        
        # Mark as ended
        allocation.end_time = time.time()
        
        # Calculate actual efficiency
        actual_efficiency = self._calculate_actual_efficiency(allocation)
        allocation.efficiency_score = actual_efficiency
        
        logger.info(f"Deallocated {allocation.allocated_quantity} "
                   f"{resource_type.value} from request {request_id}")
    
    def _calculate_actual_efficiency(self, allocation: ResourceAllocation) -> float:
        """Calculate actual efficiency of an allocation"""
        # Compare allocated vs used resources
        # In production, get actual usage metrics from monitoring
        
        # For now, return the planned efficiency
        return allocation.efficiency_score
    
    def _validate_allocation(self, allocation: ResourceAllocation) -> bool:
        """Validate allocation meets requirements"""
        # Check if node exists
        if allocation.node_id not in self.resource_pool[allocation.resource_type]:
            return False
        
        # Check if node has capacity
        node_info = self.resource_pool[allocation.resource_type][allocation.node_id]
        allocated = node_info.get("allocated", 0)
        total = node_info.get("total", 0)
        
        if allocated + allocation.allocated_quantity > total * self.config["resource_overcommit_factor"]:
            return False
        
        # Check cost
        if allocation.cost_per_hour > self.config["max_cost_per_hour"]:
            return False
        
        return True
    
    def _get_request_priority(self, request_id: str) -> int:
        """Get priority of a request"""
        # Look up request in history
        for record in self.history:
            if record["request"]["request_id"] == request_id:
                return record["request"].get("priority", 5)
        
        return 5  # Default priority
    
    async def optimize_allocations(self):
        """Continuously optimize resource allocations"""
        while True:
            try:
                # Analyze current allocations
                inefficiencies = self._analyze_allocation_inefficiencies()
                
                # Reallocate if beneficial
                for inefficiency in inefficiencies:
                    if inefficiency["improvement_potential"] > 0.2:  # 20% improvement threshold
                        await self._reallocate_for_efficiency(inefficiency)
                
                # Clean up unused resources
                await self._cleanup_unused_resources()
                
                # Update cost metrics
                self._update_cost_metrics()
                
                await asyncio.sleep(self.config["reallocation_interval"])
                
            except Exception as e:
                logger.error(f"Error in optimization loop: {e}")
                await asyncio.sleep(60)
    
    def _analyze_allocation_inefficiencies(self) -> List[Dict]:
        """Analyze current allocations for inefficiencies"""
        inefficiencies = []
        
        for request_id, allocation in self.allocations.items():
            if allocation.end_time is not None:
                continue  # Skip completed allocations
            
            current_efficiency = allocation.efficiency_score
            
            # Find potentially better allocation
            request = self._reconstruct_request(request_id)
            if not request:
                continue
            
            # Simulate allocation with different strategies
            for strategy in AllocationStrategy:
                simulated_score = self._simulate_allocation_score(
                    request, strategy
                )
                
                if simulated_score > current_efficiency * 1.2:  # 20% better
                    inefficiencies.append({
                        "request_id": request_id,
                        "current_efficiency": current_efficiency,
                        "potential_efficiency": simulated_score,
                        "improvement_potential": simulated_score - current_efficiency,
                        "suggested_strategy": strategy
                    })
        
        return inefficiencies
    
    async def _reallocate_for_efficiency(self, inefficiency: Dict):
        """Reallocate resources for better efficiency"""
        request_id = inefficiency["request_id"]
        
        # Get current allocation
        current_allocation = self.allocations[request_id]
        
        # Deallocate current resources
        await self.deallocate_resources(request_id)
        
        # Reconstruct request
        request = self._reconstruct_request(request_id)
        if not request:
            return
        
        # Reallocate with suggested strategy
        try:
            new_allocation = await self.allocate_resources(request)
            logger.info(f"Reallocated request {request_id} for efficiency "
                       f"improvement: {inefficiency['improvement_potential']:.2f}")
        except Exception as e:
            logger.error(f"Failed to reallocate request {request_id}: {e}")
            # Try to restore original allocation
            await self._reserve_resources(current_allocation)
            self.allocations[request_id] = current_allocation
    
    def _reconstruct_request(self, request_id: str) -> Optional[ResourceRequest]:
        """Reconstruct request from history"""
        for record in self.history:
            if record["request"]["request_id"] == request_id:
                req_data = record["request"]
                return ResourceRequest(
                    resource_type=ResourceType(req_data["resource_type"]),
                    quantity=req_data["quantity"],
                    priority=req_data["priority"],
                    deadline=req_data.get("deadline"),
                    requirements=req_data["requirements"],
                    request_id=req_data["request_id"]
                )
        
        return None
    
    def _simulate_allocation_score(self, request: ResourceRequest, 
                                 strategy: AllocationStrategy) -> float:
        """Simulate allocation score without actually allocating"""
        # Simplified simulation
        # In production, use more sophisticated simulation
        
        base_score = random.uniform(0.5, 0.9)
        
        # Adjust based on strategy
        if strategy == AllocationStrategy.COST_OPTIMIZED:
            return base_score * 1.3
        elif strategy == AllocationStrategy.PERFORMANCE_OPTIMIZED:
            return base_score * 1.2
        else:
            return base_score
    
    async def _cleanup_unused_resources(self):
        """Clean up unused resources to reduce costs"""
        # Check for underutilized nodes
        for resource_type in ResourceType:
            for node_id, node_info in self.resource_pool[resource_type].items():
                utilization = node_info.get("allocated", 0) / node_info.get("total", 1)
                
                if utilization < 0.1:  # Less than 10% utilization
                    # Check if node can be terminated
                    if await self._can_terminate_node(node_id, resource_type):
                        await self._terminate_node(node_id, resource_type)
    
    async def _can_terminate_node(self, node_id: str, resource_type: ResourceType) -> bool:
        """Check if a node can be terminated"""
        # Check if node has any active allocations
        for alloc in self.allocations.values():
            if alloc.node_id == node_id and alloc.end_time is None:
                return False
        
        # Check if node is cloud-managed
        if node_id.startswith("aws:") or node_id.startswith("gcp:") or node_id.startswith("azure:"):
            return True
        
        return False  # Don't terminate local nodes
    
    async def _terminate_node(self, node_id: str, resource_type: ResourceType):
        """Terminate a cloud node"""
        if node_id.startswith("aws:"):
            instance_id = node_id.split(":")[1]
            ec2 = self.cloud_clients["aws"]["ec2"]
            
            try:
                ec2.terminate_instances(InstanceIds=[instance_id])
                logger.info(f"Terminated AWS instance {instance_id}")
                
                # Remove from resource pool
                if node_id in self.resource_pool[resource_type]:
                    del self.resource_pool[resource_type][node_id]
                    
            except Exception as e:
                logger.error(f"Failed to terminate AWS instance {instance_id}: {e}")
    
    def _update_cost_metrics(self):
        """Update cost metrics for Prometheus"""
        for resource_type in ResourceType:
            for node_id, node_info in self.resource_pool[resource_type].items():
                if ":" in node_id:  # Cloud node
                    provider = node_id.split(":")[0]
                    region = node_info.get("metadata", {}).get("region", "unknown")
                    
                    self.cost_per_hour.labels(
                        resource_type=resource_type.value,
                        cloud_provider=provider,
                        region=region
                    ).set(node_info.get("cost_per_hour", 0))
    
    def get_allocation_statistics(self) -> Dict:
        """Get allocation statistics"""
        stats = {
            "total_allocations": len(self.allocations),
            "active_allocations": sum(1 for a in self.allocations.values() if a.end_time is None),
            "resource_utilization": {},
            "cost_per_hour": 0,
            "average_efficiency": 0
        }
        
        # Calculate utilization by resource type
        for resource_type in ResourceType:
            total_capacity = 0
            total_allocated = 0
            
            for node_info in self.resource_pool[resource_type].values():
                total_capacity += node_info.get("total", 0)
                total_allocated += node_info.get("allocated", 0)
            
            if total_capacity > 0:
                stats["resource_utilization"][resource_type.value] = {
                    "utilization_percent": (total_allocated / total_capacity) * 100,
                    "total_capacity": total_capacity,
                    "allocated": total_allocated
                }
        
        # Calculate total cost
        total_cost = 0
        for resource_type in ResourceType:
            for node_info in self.resource_pool[resource_type].values():
                total_cost += node_info.get("cost_per_hour", 0)
        
        stats["cost_per_hour"] = total_cost
        
        # Calculate average efficiency
        efficiencies = [a.efficiency_score for a in self.allocations.values()]
        if efficiencies:
            stats["average_efficiency"] = sum(efficiencies) / len(efficiencies)
        
        return stats


# Main execution
if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description="EIDOLON Resource Allocator")
    parser.add_argument("--config", default="/etc/eidolon/allocator-config.json",
                       help="Path to configuration file")
    parser.add_argument("--mode", choices=["server", "optimize", "stats"],
                       default="server", help="Operation mode")
    
    args = parser.parse_args()
    
    allocator = ResourceAllocator(args.config)
    
    if args.mode == "server":
        # Start allocation server
        # This would typically run as a gRPC or HTTP server
        print("Resource allocation server mode not fully implemented")
        print("Use --mode optimize for optimization loop")
        
    elif args.mode == "optimize":
        # Run optimization loop
        asyncio.run(allocator.optimize_allocations())
        
    elif args.mode == "stats":
        # Print statistics
        stats = allocator.get_allocation_statistics()
        print(json.dumps(stats, indent=2))