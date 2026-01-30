#!/usr/bin/env python3
"""
EIDOLON Custom Metrics
Prometheus metrics exporter for cognitive system monitoring
"""

import time
import logging
import threading
from typing import Dict, Any, List, Optional, Callable
from dataclasses import dataclass, asdict
from datetime import datetime, timedelta
from enum import Enum
from collections import defaultdict, deque
import asyncio

from prometheus_client import (
    Counter, Histogram, Gauge, Summary, Enum as PromEnum,
    Info, start_http_server, generate_latest, CONTENT_TYPE_LATEST,
    CollectorRegistry, push_to_gateway, pushadd_to_gateway, delete_from_gateway
)
from prometheus_client.exposition import basic_auth_handler
import psutil
import GPUtil
import numpy as np
import redis
from redis.cluster import RedisCluster
import msgpack

# ===== METRIC REGISTRY =====
class EIDOLONMetrics:
    """Central registry for all EIDOLON metrics"""
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.logger = logging.getLogger(f"{__name__}.metrics")
        
        # Create custom registry
        self.registry = CollectorRegistry()
        
        # System metrics
        self._init_system_metrics()
        
        # Cognitive metrics
        self._init_cognitive_metrics()
        
        # Pipeline metrics
        self._init_pipeline_metrics()
        
        # GPU metrics
        self._init_gpu_metrics()
        
        # Redis metrics
        self._init_redis_metrics()
        
        # Kafka metrics
        self._init_kafka_metrics()
        
        # Start metrics server
        self._start_metrics_server()
        
        # Start metrics pusher (for push gateway)
        self._start_metrics_pusher()
        
        self.logger.info("EIDOLON Metrics initialized")
    
    def _init_system_metrics(self):
        """Initialize system-level metrics"""
        # CPU and Memory
        self.cpu_usage = Gauge(
            'eidolon_cpu_usage_percent',
            'CPU usage percentage',
            ['process', 'core_type'],
            registry=self.registry
        )
        
        self.memory_usage = Gauge(
            'eidolon_memory_usage_bytes',
            'Memory usage in bytes',
            ['process', 'memory_type'],
            registry=self.registry
        )
        
        self.disk_io = Counter(
            'eidolon_disk_io_bytes_total',
            'Disk I/O bytes',
            ['device', 'direction'],
            registry=self.registry
        )
        
        self.network_io = Counter(
            'eidolon_network_io_bytes_total',
            'Network I/O bytes',
            ['interface', 'direction'],
            registry=self.registry
        )
        
        # Process metrics
        self.process_uptime = Gauge(
            'eidolon_process_uptime_seconds',
            'Process uptime in seconds',
            ['process_name', 'pid'],
            registry=self.registry
        )
        
        self.process_threads = Gauge(
            'eidolon_process_threads',
            'Number of threads per process',
            ['process_name'],
            registry=self.registry
        )
        
        # System load
        self.system_load = Gauge(
            'eidolon_system_load',
            'System load average',
            ['period'],
            registry=self.registry
        )
    
    def _init_cognitive_metrics(self):
        """Initialize cognitive and intent metrics"""
        # User engagement
        self.active_users = Gauge(
            'eidolon_active_users',
            'Number of active users',
            registry=self.registry
        )
        
        self.user_engagement_score = Gauge(
            'eidolon_user_engagement_score',
            'User engagement score (0-1)',
            ['session_id', 'user_type'],
            registry=self.registry
        )
        
        self.user_attention_span = Histogram(
            'eidolon_user_attention_span_seconds',
            'User attention span in seconds',
            ['session_type'],
            buckets=[1, 5, 15, 30, 60, 120, 300, 600, 1800, 3600],
            registry=self.registry
        )
        
        # Intent metrics
        self.intent_detections = Counter(
            'eidolon_intent_detections_total',
            'Number of intent detections',
            ['intent_type', 'confidence_level'],
            registry=self.registry
        )
        
        self.intent_processing_time = Histogram(
            'eidolon_intent_processing_seconds',
            'Intent processing time',
            ['intent_type'],
            buckets=[0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1.0, 2.0, 5.0],
            registry=self.registry
        )
        
        # Cognitive state metrics
        self.cognitive_state_changes = Counter(
            'eidolon_cognitive_state_changes_total',
            'Cognitive state changes',
            ['from_state', 'to_state'],
            registry=self.registry
        )
        
        self.cognitive_load = Gauge(
            'eidolon_cognitive_load',
            'Cognitive load (0-1)',
            ['session_id', 'load_type'],
            registry=self.registry
        )
        
        # Biometric metrics
        self.biometric_data_points = Counter(
            'eidolon_biometric_data_points_total',
            'Number of biometric data points processed',
            ['sensor_type', 'data_quality'],
            registry=self.registry
        )
        
        self.biometric_latency = Histogram(
            'eidolon_biometric_latency_seconds',
            'Biometric data processing latency',
            ['sensor_type'],
            buckets=[0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1.0],
            registry=self.registry
        )
        
        # Collective intelligence metrics
        self.collective_coherence = Gauge(
            'eidolon_collective_coherence',
            'Collective cognitive coherence (0-1)',
            registry=self.registry
        )
        
        self.collective_synchronization = Gauge(
            'eidolon_collective_synchronization',
            'Collective synchronization level (0-1)',
            registry=self.registry
        )
    
    def _init_pipeline_metrics(self):
        """Initialize data pipeline metrics"""
        # Kafka metrics
        self.kafka_messages_consumed = Counter(
            'eidolon_kafka_messages_consumed_total',
            'Kafka messages consumed',
            ['topic', 'consumer_group'],
            registry=self.registry
        )
        
        self.kafka_messages_produced = Counter(
            'eidolon_kafka_messages_produced_total',
            'Kafka messages produced',
            ['topic', 'producer_id'],
            registry=self.registry
        )
        
        self.kafka_lag = Gauge(
            'eidolon_kafka_consumer_lag',
            'Kafka consumer lag',
            ['topic', 'partition', 'consumer_group'],
            registry=self.registry
        )
        
        # Redis metrics
        self.redis_operations = Counter(
            'eidolon_redis_operations_total',
            'Redis operations',
            ['operation', 'node', 'status'],
            registry=self.registry
        )
        
        self.redis_latency = Histogram(
            'eidolon_redis_latency_seconds',
            'Redis operation latency',
            ['operation'],
            buckets=[0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1.0],
            registry=self.registry
        )
        
        # Processing pipeline metrics
        self.pipeline_throughput = Gauge(
            'eidolon_pipeline_throughput',
            'Pipeline throughput (events/second)',
            ['pipeline_stage'],
            registry=self.registry
        )
        
        self.pipeline_queue_depth = Gauge(
            'eidolon_pipeline_queue_depth',
            'Pipeline queue depth',
            ['queue_name'],
            registry=self.registry
        )
        
        self.pipeline_errors = Counter(
            'eidolon_pipeline_errors_total',
            'Pipeline processing errors',
            ['pipeline_stage', 'error_type'],
            registry=self.registry
        )
    
    def _init_gpu_metrics(self):
        """Initialize GPU metrics"""
        self.gpu_utilization = Gauge(
            'eidolon_gpu_utilization_percent',
            'GPU utilization percentage',
            ['gpu_id', 'gpu_name'],
            registry=self.registry
        )
        
        self.gpu_memory_usage = Gauge(
            'eidolon_gpu_memory_usage_bytes',
            'GPU memory usage',
            ['gpu_id', 'memory_type'],
            registry=self.registry
        )
        
        self.gpu_temperature = Gauge(
            'eidolon_gpu_temperature_celsius',
            'GPU temperature in Celsius',
            ['gpu_id'],
            registry=self.registry
        )
        
        self.gpu_power_usage = Gauge(
            'eidolon_gpu_power_usage_watts',
            'GPU power usage in watts',
            ['gpu_id'],
            registry=self.registry
        )
        
        # Neural model metrics
        self.model_inference_time = Histogram(
            'eidolon_model_inference_seconds',
            'Neural model inference time',
            ['model_name', 'model_type'],
            buckets=[0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1.0, 2.0, 5.0],
            registry=self.registry
        )
        
        self.model_memory_usage = Gauge(
            'eidolon_model_memory_usage_bytes',
            'Neural model memory usage',
            ['model_name'],
            registry=self.registry
        )
    
    def _init_redis_metrics(self):
        """Initialize Redis cluster metrics"""
        self.redis_memory_usage = Gauge(
            'eidolon_redis_memory_usage_bytes',
            'Redis memory usage',
            ['node_id', 'memory_type'],
            registry=self.registry
        )
        
        self.redis_connected_clients = Gauge(
            'eidolon_redis_connected_clients',
            'Redis connected clients',
            ['node_id'],
            registry=self.registry
        )
        
        self.redis_keyspace_hits = Counter(
            'eidolon_redis_keyspace_hits_total',
            'Redis keyspace hits',
            ['node_id'],
            registry=self.registry
        )
        
        self.redis_keyspace_misses = Counter(
            'eidolon_redis_keyspace_misses_total',
            'Redis keyspace misses',
            ['node_id'],
            registry=self.registry
        )
        
        self.redis_cpu_usage = Gauge(
            'eidolon_redis_cpu_usage_percent',
            'Redis CPU usage',
            ['node_id'],
            registry=self.registry
        )
    
    def _init_kafka_metrics(self):
        """Initialize Kafka cluster metrics"""
        self.kafka_broker_status = Gauge(
            'eidolon_kafka_broker_status',
            'Kafka broker status (1=up, 0=down)',
            ['broker_id'],
            registry=self.registry
        )
        
        self.kafka_topic_size = Gauge(
            'eidolon_kafka_topic_size_bytes',
            'Kafka topic size in bytes',
            ['topic'],
            registry=self.registry
        )
        
        self.kafka_partition_leader = Gauge(
            'eidolon_kafka_partition_leader',
            'Kafka partition leader',
            ['topic', 'partition'],
            registry=self.registry
        )
    
    def _start_metrics_server(self):
        """Start Prometheus metrics HTTP server"""
        try:
            port = self.config.get('metrics_port', 9090)
            start_http_server(port, registry=self.registry)
            self.logger.info(f"Metrics server started on port {port}")
        except Exception as e:
            self.logger.error(f"Failed to start metrics server: {e}")
    
    def _start_metrics_pusher(self):
        """Start metrics push to gateway"""
        push_gateway = self.config.get('push_gateway_url')
        if not push_gateway:
            return
        
        async def push_metrics():
            while True:
                try:
                    # Push metrics to gateway
                    push_to_gateway(
                        push_gateway,
                        job='eidolon_monitoring',
                        registry=self.registry,
                        handler=self._auth_handler()
                    )
                    await asyncio.sleep(15)  # Push every 15 seconds
                except Exception as e:
                    self.logger.error(f"Failed to push metrics: {e}")
                    await asyncio.sleep(60)
        
        asyncio.create_task(push_metrics())
    
    def _auth_handler(self):
        """Create authentication handler for push gateway"""
        username = self.config.get('push_gateway_username')
        password = self.config.get('push_gateway_password')
        
        if username and password:
            def handler(url, method, timeout, headers, data):
                return basic_auth_handler(
                    url, method, timeout, headers, data,
                    username, password
                )
            return handler
        return None

# ===== METRICS COLLECTOR =====
class SystemMetricsCollector:
    """Collects system metrics for EIDOLON"""
    
    def __init__(self, metrics: EIDOLONMetrics):
        self.metrics = metrics
        self.logger = logging.getLogger(f"{__name__}.collector")
        self.process_name = 'eidolon'
        
        # Track previous values for delta calculations
        self.prev_disk_io = {}
        self.prev_network_io = {}
        
        # Start collection
        self._start_collection()
    
    def _start_collection(self):
        """Start periodic metrics collection"""
        async def collect():
            while True:
                try:
                    self._collect_system_metrics()
                    self._collect_process_metrics()
                    self._collect_gpu_metrics()
                    await asyncio.sleep(5)  # Collect every 5 seconds
                except Exception as e:
                    self.logger.error(f"Metrics collection error: {e}")
                    await asyncio.sleep(30)
        
        asyncio.create_task(collect())
    
    def _collect_system_metrics(self):
        """Collect system-level metrics"""
        try:
            # CPU usage
            cpu_percent = psutil.cpu_percent(interval=1, percpu=True)
            for i, percent in enumerate(cpu_percent):
                self.metrics.cpu_usage.labels(
                    process='system',
                    core_type=f'core_{i}'
                ).set(percent)
            
            # Load average
            load_avg = psutil.getloadavg()
            for i, load in enumerate(load_avg):
                self.metrics.system_load.labels(
                    period=f'{i+1}m'
                ).set(load)
            
            # Memory
            memory = psutil.virtual_memory()
            self.metrics.memory_usage.labels(
                process='system',
                memory_type='used'
            ).set(memory.used)
            
            self.metrics.memory_usage.labels(
                process='system',
                memory_type='available'
            ).set(memory.available)
            
            # Disk I/O
            disk_io = psutil.disk_io_counters(perdisk=True)
            for device, counters in disk_io.items():
                # Read bytes
                if device in self.prev_disk_io:
                    read_delta = counters.read_bytes - self.prev_disk_io[device].read_bytes
                    self.metrics.disk_io.labels(
                        device=device,
                        direction='read'
                    ).inc(read_delta)
                
                # Write bytes
                if device in self.prev_disk_io:
                    write_delta = counters.write_bytes - self.prev_disk_io[device].write_bytes
                    self.metrics.disk_io.labels(
                        device=device,
                        direction='write'
                    ).inc(write_delta)
                
                self.prev_disk_io[device] = counters
            
            # Network I/O
            net_io = psutil.net_io_counters(pernic=True)
            for interface, counters in net_io.items():
                # Skip loopback
                if interface == 'lo':
                    continue
                
                # Bytes sent
                if interface in self.prev_network_io:
                    sent_delta = counters.bytes_sent - self.prev_network_io[interface].bytes_sent
                    self.metrics.network_io.labels(
                        interface=interface,
                        direction='sent'
                    ).inc(sent_delta)
                
                # Bytes received
                if interface in self.prev_network_io:
                    recv_delta = counters.bytes_recv - self.prev_network_io[interface].bytes_recv
                    self.metrics.network_io.labels(
                        interface=interface,
                        direction='received'
                    ).inc(recv_delta)
                
                self.prev_network_io[interface] = counters
                
        except Exception as e:
            self.logger.error(f"System metrics collection error: {e}")
    
    def _collect_process_metrics(self):
        """Collect process-specific metrics"""
        try:
            # Find EIDOLON processes
            for proc in psutil.process_iter(['pid', 'name', 'cmdline']):
                try:
                    # Check if it's an EIDOLON process
                    if 'eidolon' in proc.info['name'].lower() or \
                       any('eidolon' in cmd.lower() for cmd in proc.info['cmdline'] or []):
                        
                        process_name = proc.info['name']
                        pid = proc.info['pid']
                        
                        # Get process details
                        with proc.oneshot():
                            # Uptime
                            create_time = proc.create_time()
                            uptime = time.time() - create_time
                            self.metrics.process_uptime.labels(
                                process_name=process_name,
                                pid=pid
                            ).set(uptime)
                            
                            # Thread count
                            thread_count = proc.num_threads()
                            self.metrics.process_threads.labels(
                                process_name=process_name
                            ).set(thread_count)
                            
                            # CPU usage for this process
                            cpu_percent = proc.cpu_percent(interval=0.1)
                            self.metrics.cpu_usage.labels(
                                process=process_name,
                                core_type='process_total'
                            ).set(cpu_percent)
                            
                            # Memory usage
                            memory_info = proc.memory_info()
                            self.metrics.memory_usage.labels(
                                process=process_name,
                                memory_type='rss'
                            ).set(memory_info.rss)
                            
                            self.metrics.memory_usage.labels(
                                process=process_name,
                                memory_type='vms'
                            ).set(memory_info.vms)
                            
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    continue
                    
        except Exception as e:
            self.logger.error(f"Process metrics collection error: {e}")
    
    def _collect_gpu_metrics(self):
        """Collect GPU metrics if available"""
        try:
            gpus = GPUtil.getGPUs()
            
            for i, gpu in enumerate(gpus):
                gpu_id = str(gpu.id)
                gpu_name = gpu.name.replace(' ', '_').lower()
                
                # Utilization
                self.metrics.gpu_utilization.labels(
                    gpu_id=gpu_id,
                    gpu_name=gpu_name
                ).set(gpu.load * 100)
                
                # Memory usage
                self.metrics.gpu_memory_usage.labels(
                    gpu_id=gpu_id,
                    memory_type='used'
                ).set(gpu.memoryUsed * 1024 * 1024)  # Convert MB to bytes
                
                self.metrics.gpu_memory_usage.labels(
                    gpu_id=gpu_id,
                    memory_type='total'
                ).set(gpu.memoryTotal * 1024 * 1024)
                
                # Temperature
                self.metrics.gpu_temperature.labels(
                    gpu_id=gpu_id
                ).set(gpu.temperature)
                
                # Power usage
                if hasattr(gpu, 'powerDraw'):
                    self.metrics.gpu_power_usage.labels(
                        gpu_id=gpu_id
                    ).set(gpu.powerDraw)
                    
        except Exception as e:
            # GPU metrics are optional
            pass

# ===== COGNITIVE METRICS TRACKER =====
class CognitiveMetricsTracker:
    """Tracks cognitive metrics in real-time"""
    
    def __init__(self, metrics: EIDOLONMetrics, redis_config: Dict[str, Any]):
        self.metrics = metrics
        self.redis_config = redis_config
        self.redis_client = None
        self.logger = logging.getLogger(f"{__name__}.cognitive_tracker")
        
        # Session tracking
        self.active_sessions = set()
        self.session_metrics = {}
        
        # Initialize Redis connection
        self._init_redis()
        
        # Start tracking
        self._start_tracking()
    
    def _init_redis(self):
        """Initialize Redis connection for session tracking"""
        try:
            self.redis_client = redis.Redis(
                host=self.redis_config.get('host', 'localhost'),
                port=self.redis_config.get('port', 6379),
                decode_responses=False
            )
            self.redis_client.ping()
        except Exception as e:
            self.logger.error(f"Failed to connect to Redis: {e}")
    
    def _start_tracking(self):
        """Start cognitive metrics tracking"""
        async def track():
            while True:
                try:
                    # Update active users
                    self._update_active_users()
                    
                    # Update cognitive load metrics
                    self._update_cognitive_load()
                    
                    # Update collective metrics
                    self._update_collective_metrics()
                    
                    await asyncio.sleep(10)  # Update every 10 seconds
                    
                except Exception as e:
                    self.logger.error(f"Cognitive tracking error: {e}")
                    await asyncio.sleep(30)
        
        asyncio.create_task(track())
    
    def _update_active_users(self):
        """Update active users metric"""
        if not self.redis_client:
            return
        
        try:
            # Count active sessions (sessions updated in last 5 minutes)
            pattern = "session:*"
            keys = self.redis_client.scan_iter(match=pattern, count=1000)
            
            active_count = 0
            current_time = time.time()
            
            for key in keys:
                try:
                    # Get session metadata
                    meta_key = key.replace('session:', 'session_meta:')
                    meta_data = self.redis_client.get(meta_key)
                    
                    if meta_data:
                        meta_dict = msgpack.unpackb(meta_data, raw=False)
                        last_accessed = meta_dict.get('last_accessed', 0)
                        
                        # Consider active if accessed in last 5 minutes
                        if current_time - last_accessed < 300:
                            active_count += 1
                            
                except Exception:
                    continue
            
            self.metrics.active_users.set(active_count)
            
        except Exception as e:
            self.logger.error(f"Active users update error: {e}")
    
    def _update_cognitive_load(self):
        """Update cognitive load metrics"""
        if not self.redis_client:
            return
        
        try:
            # Get recent cognitive states
            pattern = "cognitive_state:*"
            keys = self.redis_client.scan_iter(match=pattern, count=100)
            
            total_load = 0
            count = 0
            
            for key in keys:
                try:
                    state_data = self.redis_client.get(key)
                    if state_data:
                        state_dict = msgpack.unpackb(state_data, raw=False)
                        
                        # Extract cognitive load if available
                        load = state_dict.get('cognitive_load', 0.5)
                        session_id = state_dict.get('session_id', 'unknown')
                        
                        total_load += load
                        count += 1
                        
                        # Set individual session load
                        self.metrics.cognitive_load.labels(
                            session_id=session_id,
                            load_type='current'
                        ).set(load)
                        
                except Exception:
                    continue
            
            # Set average cognitive load
            if count > 0:
                avg_load = total_load / count
                self.metrics.cognitive_load.labels(
                    session_id='average',
                    load_type='system'
                ).set(avg_load)
                
        except Exception as e:
            self.logger.error(f"Cognitive load update error: {e}")
    
    def _update_collective_metrics(self):
        """Update collective intelligence metrics"""
        if not self.redis_client:
            return
        
        try:
            # Get recent collective states
            pattern = "collective:*"
            keys = self.redis_client.scan_iter(match=pattern, count=10)
            
            coherence_sum = 0
            sync_sum = 0
            count = 0
            
            for key in keys:
                try:
                    state_data = self.redis_client.get(key)
                    if state_data:
                        state_dict = msgpack.unpackb(state_data, raw=False)
                        
                        coherence = state_dict.get('coherence_score', 0.0)
                        sync_level = state_dict.get('synchronization_level', 0.0)
                        
                        coherence_sum += coherence
                        sync_sum += sync_level
                        count += 1
                        
                except Exception:
                    continue
            
            # Update metrics
            if count > 0:
                self.metrics.collective_coherence.set(coherence_sum / count)
                self.metrics.collective_synchronization.set(sync_sum / count)
                
        except Exception as e:
            self.logger.error(f"Collective metrics update error: {e}")
    
    def record_intent_detection(self, 
                               intent_type: str, 
                               confidence: float,
                               processing_time: float):
        """Record intent detection metrics"""
        # Determine confidence level
        if confidence > 0.8:
            confidence_level = 'high'
        elif confidence > 0.5:
            confidence_level = 'medium'
        else:
            confidence_level = 'low'
        
        # Increment counter
        self.metrics.intent_detections.labels(
            intent_type=intent_type,
            confidence_level=confidence_level
        ).inc()
        
        # Record processing time
        self.metrics.intent_processing_time.labels(
            intent_type=intent_type
        ).observe(processing_time)
    
    def record_cognitive_state_change(self, 
                                     from_state: str, 
                                     to_state: str):
        """Record cognitive state change"""
        self.metrics.cognitive_state_changes.labels(
            from_state=from_state,
            to_state=to_state
        ).inc()
    
    def record_biometric_data(self, 
                             sensor_type: str, 
                             data_quality: str,
                             latency: float):
        """Record biometric data metrics"""
        self.metrics.biometric_data_points.labels(
            sensor_type=sensor_type,
            data_quality=data_quality
        ).inc()
        
        self.metrics.biometric_latency.labels(
            sensor_type=sensor_type
        ).observe(latency)

# ===== PIPELINE METRICS TRACKER =====
class PipelineMetricsTracker:
    """Tracks pipeline performance metrics"""
    
    def __init__(self, metrics: EIDOLONMetrics, kafka_config: Dict[str, Any]):
        self.metrics = metrics
        self.kafka_config = kafka_config
        self.logger = logging.getLogger(f"{__name__}.pipeline_tracker")
        
        # Pipeline statistics
        self.pipeline_stats = defaultdict(lambda: {
            'messages_processed': 0,
            'processing_times': deque(maxlen=100),
            'last_update': time.time()
        })
        
        # Start tracking
        self._start_tracking()
    
    def _start_tracking(self):
        """Start pipeline metrics tracking"""
        async def track():
            while True:
                try:
                    # Update pipeline throughput
                    self._update_throughput()
                    
                    # Update queue depths
                    self._update_queue_depths()
                    
                    await asyncio.sleep(5)
                    
                except Exception as e:
                    self.logger.error(f"Pipeline tracking error: {e}")
                    await asyncio.sleep(30)
        
        asyncio.create_task(track())
    
    def _update_throughput(self):
        """Update pipeline throughput metrics"""
        current_time = time.time()
        
        for stage, stats in self.pipeline_stats.items():
            time_diff = current_time - stats['last_update']
            
            if time_diff > 0 and stats['messages_processed'] > 0:
                throughput = stats['messages_processed'] / time_diff
                self.metrics.pipeline_throughput.labels(
                    pipeline_stage=stage
                ).set(throughput)
                
                # Reset counters
                stats['messages_processed'] = 0
                stats['last_update'] = current_time
    
    def _update_queue_depths(self):
        """Update queue depth metrics"""
        # This would query actual queues (Redis, Kafka, etc.)
        # For now, we'll simulate or leave empty
        pass
    
    def record_pipeline_message(self, 
                               stage: str, 
                               processing_time: float = None):
        """Record pipeline message processing"""
        stats = self.pipeline_stats[stage]
        stats['messages_processed'] += 1
        
        if processing_time is not None:
            stats['processing_times'].append(processing_time)
    
    def record_pipeline_error(self, stage: str, error_type: str):
        """Record pipeline error"""
        self.metrics.pipeline_errors.labels(
            pipeline_stage=stage,
            error_type=error_type
        ).inc()
    
    def record_redis_operation(self, 
                              operation: str, 
                              node: str, 
                              latency: float,
                              success: bool = True):
        """Record Redis operation"""
        status = 'success' if success else 'error'
        
        self.metrics.redis_operations.labels(
            operation=operation,
            node=node,
            status=status
        ).inc()
        
        if success:
            self.metrics.redis_latency.labels(
                operation=operation
            ).observe(latency)
    
    def record_kafka_message(self, 
                            topic: str, 
                            direction: str,
                            consumer_group: str = None,
                            producer_id: str = None):
        """Record Kafka message"""
        if direction == 'consumed' and consumer_group:
            self.metrics.kafka_messages_consumed.labels(
                topic=topic,
                consumer_group=consumer_group
            ).inc()
        elif direction == 'produced' and producer_id:
            self.metrics.kafka_messages_produced.labels(
                topic=topic,
                producer_id=producer_id
            ).inc()

# ===== METRICS API =====
class MetricsAPI:
    """REST API for metrics queries"""
    
    def __init__(self, metrics: EIDOLONMetrics):
        self.metrics = metrics
        self.logger = logging.getLogger(f"{__name__}.api")
        
        # Historical data storage
        self.historical_metrics = defaultdict(lambda: deque(maxlen=1000))
        
        # Start historical collection
        self._start_historical_collection()
    
    def _start_historical_collection(self):
        """Start collecting historical metrics"""
        async def collect():
            while True:
                try:
                    self._collect_historical()
                    await asyncio.sleep(60)  # Collect every minute
                except Exception as e:
                    self.logger.error(f"Historical collection error: {e}")
                    await asyncio.sleep(300)
        
        asyncio.create_task(collect())
    
    def _collect_historical(self):
        """Collect current metrics for historical tracking"""
        timestamp = time.time()
        
        # Collect key metrics
        metrics_to_collect = [
            ('active_users', self.metrics.active_users),
            ('collective_coherence', self.metrics.collective_coherence),
            ('cognitive_load_avg', lambda: self.metrics.cognitive_load.labels(
                session_id='average', load_type='system')._value.get()),
            ('system_cpu', lambda: self.metrics.cpu_usage.labels(
                process='system', core_type='core_0')._value.get())
        ]
        
        for name, metric in metrics_to_collect:
            try:
                if callable(metric):
                    value = metric()
                else:
                    value = metric._value.get()
                
                self.historical_metrics[name].append({
                    'timestamp': timestamp,
                    'value': value
                })
            except Exception as e:
                self.logger.warning(f"Failed to collect metric {name}: {e}")
    
    def get_metrics_summary(self) -> Dict[str, Any]:
        """Get summary of all metrics"""
        summary = {
            'timestamp': time.time(),
            'system': self._get_system_summary(),
            'cognitive': self._get_cognitive_summary(),
            'pipeline': self._get_pipeline_summary(),
            'gpu': self._get_gpu_summary()
        }
        
        return summary
    
    def _get_system_summary(self) -> Dict[str, Any]:
        """Get system metrics summary"""
        return {
            'cpu_usage': self._get_metric_value('eidolon_cpu_usage_percent', 
                                               {'process': 'system', 'core_type': 'core_0'}),
            'memory_usage_gb': self._get_metric_value('eidolon_memory_usage_bytes',
                                                     {'process': 'system', 'memory_type': 'used'}) / 1e9,
            'active_processes': len([p for p in psutil.process_iter() if 'eidolon' in p.name().lower()])
        }
    
    def _get_cognitive_summary(self) -> Dict[str, Any]:
        """Get cognitive metrics summary"""
        return {
            'active_users': self._get_metric_value('eidolon_active_users'),
            'collective_coherence': self._get_metric_value('eidolon_collective_coherence'),
            'intent_detections': self._get_counter_value('eidolon_intent_detections_total')
        }
    
    def _get_pipeline_summary(self) -> Dict[str, Any]:
        """Get pipeline metrics summary"""
        return {
            'kafka_messages': self._get_counter_value('eidolon_kafka_messages_consumed_total'),
            'redis_operations': self._get_counter_value('eidolon_redis_operations_total'),
            'pipeline_errors': self._get_counter_value('eidolon_pipeline_errors_total')
        }
    
    def _get_gpu_summary(self) -> Dict[str, Any]:
        """Get GPU metrics summary"""
        try:
            gpus = GPUtil.getGPUs()
            if not gpus:
                return {'available': False}
            
            return {
                'available': True,
                'count': len(gpus),
                'utilization': sum(g.load * 100 for g in gpus) / len(gpus),
                'memory_used_gb': sum(g.memoryUsed for g in gpus) / 1024,
                'memory_total_gb': sum(g.memoryTotal for g in gpus) / 1024
            }
        except:
            return {'available': False}
    
    def _get_metric_value(self, metric_name: str, labels: Dict[str, str] = None):
        """Get current value of a metric"""
        # This is a simplified version
        # In production, you would query the metric registry
        return 0.0
    
    def _get_counter_value(self, counter_name: str, labels: Dict[str, str] = None):
        """Get current value of a counter"""
        # This is a simplified version
        return 0
    
    def get_historical_data(self, 
                           metric_name: str, 
                           hours: int = 24) -> List[Dict[str, Any]]:
        """Get historical data for a metric"""
        if metric_name not in self.historical_metrics:
            return []
        
        cutoff = time.time() - (hours * 3600)
        data = self.historical_metrics[metric_name]
        
        return [
            point for point in data
            if point['timestamp'] > cutoff
        ]

# ===== METRICS EXPORTER =====
class MetricsExporter:
    """Exports metrics in various formats"""
    
    @staticmethod
    def to_prometheus(registry: CollectorRegistry) -> bytes:
        """Export metrics in Prometheus format"""
        return generate_latest(registry)
    
    @staticmethod
    def to_json(metrics_summary: Dict[str, Any]) -> str:
        """Export metrics summary as JSON"""
        import json
        return json.dumps(metrics_summary, indent=2, default=str)
    
    @staticmethod
    def to_influxdb(registry: CollectorRegistry) -> List[Dict[str, Any]]:
        """Convert metrics to InfluxDB line protocol"""
        # This would convert Prometheus metrics to InfluxDB format
        # For now, return empty list
        return []

# ===== MAIN ENTRY POINT =====
def create_metrics_system(config: Dict[str, Any]) -> EIDOLONMetrics:
    """Factory function to create metrics system"""
    metrics = EIDOLONMetrics(config)
    
    # Start collectors
    SystemMetricsCollector(metrics)
    
    # Start cognitive tracker if Redis config available
    redis_config = config.get('redis', {})
    if redis_config:
        CognitiveMetricsTracker(metrics, redis_config)
    
    # Start pipeline tracker if Kafka config available
    kafka_config = config.get('kafka', {})
    if kafka_config:
        PipelineMetricsTracker(metrics, kafka_config)
    
    return metrics

if __name__ == "__main__":
    import yaml
    import sys
    
    # Configure logging
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
    )
    
    # Load configuration
    if len(sys.argv) > 1:
        config_file = sys.argv[1]
        with open(config_file, 'r') as f:
            config = yaml.safe_load(f)
    else:
        config = {
            'metrics_port': 9090,
            'redis': {
                'host': 'localhost',
                'port': 6379
            },
            'kafka': {
                'bootstrap_servers': 'localhost:9092'
            }
        }
    
    # Create metrics system
    metrics = create_metrics_system(config)
    
    # Keep running
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        logging.info("Metrics system shutting down")