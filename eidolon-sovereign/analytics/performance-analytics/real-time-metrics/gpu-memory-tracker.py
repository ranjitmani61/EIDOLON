#!/usr/bin/env python3
"""
EIDOLON GPU Memory Tracker v1.0
Real-time CUDA/RTX memory monitoring with predictive analytics
"""

import asyncio
import json
import logging
import psutil
import subprocess
import time
from dataclasses import dataclass, asdict
from datetime import datetime
from enum import Enum
from typing import Dict, List, Optional, Tuple
import numpy as np
from prometheus_client import Gauge, Histogram, Counter
from redis import Redis
import pynvml
import torch

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('/var/log/eidolon/gpu-memory.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)


class GPUState(Enum):
    OPTIMAL = "optimal"
    WARNING = "warning"
    CRITICAL = "critical"
    OVERFLOW = "overflow"


@dataclass
class GPUMetric:
    gpu_id: int
    name: str
    total_memory: int  # bytes
    used_memory: int   # bytes
    free_memory: int   # bytes
    utilization: float  # percentage
    temperature: float  # celsius
    power_usage: float  # watts
    memory_clock: int   # MHz
    graphics_clock: int # MHz
    processes: List[Dict]
    timestamp: float
    state: GPUState


class GPUMemoryTracker:
    """Production GPU memory monitoring with CUDA/RTX support"""
    
    def __init__(self, config_path: str = "/etc/eidolon/gpu-config.json"):
        self.config = self._load_config(config_path)
        self.redis = Redis(
            host=self.config["redis_host"],
            port=self.config["redis_port"],
            password=self.config.get("redis_password"),
            decode_responses=True
        )
        
        # Prometheus metrics
        self.gpu_memory_usage = Gauge(
            'eidolon_gpu_memory_usage_bytes',
            'GPU memory usage in bytes',
            ['gpu_id', 'gpu_name']
        )
        self.gpu_utilization = Gauge(
            'eidolon_gpu_utilization_percent',
            'GPU utilization percentage',
            ['gpu_id']
        )
        self.gpu_temperature = Gauge(
            'eidolon_gpu_temperature_celsius',
            'GPU temperature in Celsius',
            ['gpu_id']
        )
        self.gpu_power = Gauge(
            'eidolon_gpu_power_watts',
            'GPU power usage in watts',
            ['gpu_id']
        )
        self.memory_allocations = Counter(
            'eidolon_gpu_memory_allocations',
            'Total GPU memory allocations',
            ['gpu_id']
        )
        
        # Initialize NVML
        try:
            pynvml.nvmlInit()
            self.device_count = pynvml.nvmlDeviceGetCount()
            self.gpu_handles = [
                pynvml.nvmlDeviceGetHandleByIndex(i) 
                for i in range(self.device_count)
            ]
            logger.info(f"Initialized NVML with {self.device_count} GPU(s)")
        except Exception as e:
            logger.error(f"NVML initialization failed: {e}")
            self.device_count = 0
            self.gpu_handles = []
    
    def _load_config(self, config_path: str) -> Dict:
        """Load configuration with defaults"""
        default_config = {
            "monitoring_interval": 1.0,  # seconds
            "warning_threshold": 0.85,   # 85% memory usage
            "critical_threshold": 0.95,  # 95% memory usage
            "predictive_window": 30,     # seconds to predict ahead
            "redis_host": "localhost",
            "redis_port": 6379,
            "alert_cooldown": 60,        # seconds between alerts
            "memory_trend_window": 300,  # seconds for trend analysis
        }
        
        try:
            with open(config_path, 'r') as f:
                user_config = json.load(f)
                default_config.update(user_config)
        except FileNotFoundError:
            logger.warning(f"Config file not found, using defaults: {config_path}")
        
        return default_config
    
    def get_gpu_metrics(self) -> List[GPUMetric]:
        """Collect comprehensive GPU metrics"""
        metrics = []
        
        for gpu_id in range(self.device_count):
            try:
                handle = self.gpu_handles[gpu_id]
                name = pynvml.nvmlDeviceGetName(handle)
                
                # Memory info
                mem_info = pynvml.nvmlDeviceGetMemoryInfo(handle)
                
                # Utilization rates
                util = pynvml.nvmlDeviceGetUtilizationRates(handle)
                
                # Temperature
                temp = pynvml.nvmlDeviceGetTemperature(
                    handle, pynvml.NVML_TEMPERATURE_GPU
                )
                
                # Power usage
                power = pynvml.nvmlDeviceGetPowerUsage(handle) / 1000.0  # Convert to watts
                
                # Clock speeds
                memory_clock = pynvml.nvmlDeviceGetClockInfo(
                    handle, pynvml.NVML_CLOCK_MEM
                )
                graphics_clock = pynvml.nvmlDeviceGetClockInfo(
                    handle, pynvml.NVML_CLOCK_GRAPHICS
                )
                
                # Running processes
                processes = []
                try:
                    procs = pynvml.nvmlDeviceGetComputeRunningProcesses(handle)
                    for proc in procs:
                        try:
                            p = psutil.Process(proc.pid)
                            processes.append({
                                "pid": proc.pid,
                                "name": p.name(),
                                "memory_used": proc.usedGpuMemory,
                                "cpu_percent": p.cpu_percent(),
                                "memory_percent": p.memory_percent()
                            })
                        except:
                            continue
                except:
                    pass
                
                # Determine state
                memory_ratio = mem_info.used / mem_info.total
                if memory_ratio >= self.config["critical_threshold"]:
                    state = GPUState.CRITICAL
                elif memory_ratio >= self.config["warning_threshold"]:
                    state = GPUState.WARNING
                else:
                    state = GPUState.OPTIMAL
                
                metric = GPUMetric(
                    gpu_id=gpu_id,
                    name=name,
                    total_memory=mem_info.total,
                    used_memory=mem_info.used,
                    free_memory=mem_info.free,
                    utilization=util.gpu,
                    temperature=temp,
                    power_usage=power,
                    memory_clock=memory_clock,
                    graphics_clock=graphics_clock,
                    processes=processes,
                    timestamp=time.time(),
                    state=state
                )
                
                metrics.append(metric)
                
                # Update Prometheus metrics
                self.gpu_memory_usage.labels(
                    gpu_id=str(gpu_id), gpu_name=name
                ).set(mem_info.used)
                self.gpu_utilization.labels(gpu_id=str(gpu_id)).set(util.gpu)
                self.gpu_temperature.labels(gpu_id=str(gpu_id)).set(temp)
                self.gpu_power.labels(gpu_id=str(gpu_id)).set(power)
                
            except Exception as e:
                logger.error(f"Error reading GPU {gpu_id}: {e}")
                continue
        
        return metrics
    
    def predict_memory_trend(self, gpu_id: int) -> Dict:
        """Predict future memory usage based on trends"""
        # Get historical data from Redis
        history_key = f"gpu:{gpu_id}:memory_history"
        history = self.redis.lrange(history_key, 0, -1)
        
        if len(history) < 10:
            return {"prediction": 0, "confidence": 0, "trend": "insufficient_data"}
        
        # Convert to numpy array
        memory_values = np.array([float(h) for h in history[-100:]])  # Last 100 samples
        
        # Simple linear regression for trend
        x = np.arange(len(memory_values))
        coeffs = np.polyfit(x, memory_values, 1)
        slope = coeffs[0]
        
        # Predict next window
        prediction_window = self.config["predictive_window"]
        predicted = memory_values[-1] + slope * prediction_window
        
        # Calculate confidence based on R^2
        y_pred = np.polyval(coeffs, x)
        ss_res = np.sum((memory_values - y_pred) ** 2)
        ss_tot = np.sum((memory_values - np.mean(memory_values)) ** 2)
        r_squared = 1 - (ss_res / ss_tot) if ss_tot != 0 else 0
        
        trend = "increasing" if slope > 0.01 else "decreasing" if slope < -0.01 else "stable"
        
        return {
            "predicted_memory_mb": predicted / (1024 * 1024),
            "confidence": r_squared,
            "trend": trend,
            "slope_mb_per_sec": slope / (1024 * 1024),
            "time_to_critical": self._calculate_time_to_critical(
                memory_values[-1], slope, gpu_id
            )
        }
    
    def _calculate_time_to_critical(self, current_memory: float, 
                                  slope: float, gpu_id: int) -> Optional[float]:
        """Calculate time until critical threshold is reached"""
        if slope <= 0:
            return None
        
        handle = self.gpu_handles[gpu_id]
        total_memory = pynvml.nvmlDeviceGetMemoryInfo(handle).total
        critical_threshold = total_memory * self.config["critical_threshold"]
        
        if current_memory >= critical_threshold:
            return 0
        
        time_to_critical = (critical_threshold - current_memory) / slope
        return max(0, time_to_critical)
    
    def analyze_process_patterns(self) -> Dict:
        """Analyze GPU process patterns for optimization opportunities"""
        patterns = {
            "memory_leak_candidates": [],
            "inefficient_processes": [],
            "optimal_allocations": []
        }
        
        metrics = self.get_gpu_metrics()
        
        for metric in metrics:
            for proc in metric.processes:
                # Check for memory leak patterns
                proc_key = f"process:{proc['pid']}:memory_trend"
                proc_history = self.redis.lrange(proc_key, 0, 9)  # Last 10 samples
                
                if len(proc_history) >= 5:
                    memory_trend = [float(m) for m in proc_history]
                    if self._detect_memory_leak(memory_trend):
                        patterns["memory_leak_candidates"].append({
                            "pid": proc["pid"],
                            "name": proc["name"],
                            "gpu_id": metric.gpu_id,
                            "memory_growth_rate": self._calculate_growth_rate(memory_trend)
                        })
                
                # Check for inefficient memory usage
                memory_efficiency = proc["memory_used"] / metric.total_memory
                if memory_efficiency > 0.3 and proc["cpu_percent"] < 5:
                    patterns["inefficient_processes"].append({
                        "pid": proc["pid"],
                        "name": proc["name"],
                        "gpu_id": metric.gpu_id,
                        "memory_efficiency": memory_efficiency,
                        "cpu_utilization": proc["cpu_percent"]
                    })
        
        return patterns
    
    def _detect_memory_leak(self, memory_history: List[float]) -> bool:
        """Detect memory leak pattern using statistical analysis"""
        if len(memory_history) < 5:
            return False
        
        # Calculate rate of change
        changes = np.diff(memory_history)
        
        # Check if consistently increasing
        positive_changes = sum(1 for c in changes if c > 0)
        if positive_changes / len(changes) > 0.8:  # 80% of samples show increase
            # Check if increase is accelerating
            second_derivative = np.diff(changes)
            accelerating = np.mean(second_derivative) > 0 if len(second_derivative) > 0 else False
            return True if accelerating else False
        
        return False
    
    def optimize_memory_allocation(self) -> Dict:
        """Suggest optimal memory allocation strategies"""
        suggestions = {
            "memory_compaction": False,
            "process_migration": [],
            "tensor_offloading": [],
            "mixed_precision": False
        }
        
        metrics = self.get_gpu_metrics()
        
        # Check if memory fragmentation is high
        for metric in metrics:
            fragmentation = self._calculate_fragmentation(metric)
            if fragmentation > 0.3:  # 30% fragmentation threshold
                suggestions["memory_compaction"] = True
            
            # Check for process migration opportunities
            if metric.state == GPUState.CRITICAL:
                underutilized_gpu = self._find_underutilized_gpu(metrics, metric.gpu_id)
                if underutilized_gpu:
                    suggestions["process_migration"].append({
                        "from_gpu": metric.gpu_id,
                        "to_gpu": underutilized_gpu,
                        "processes": [
                            p["pid"] for p in metric.processes 
                            if p["memory_used"] < 1024 * 1024 * 1024  # < 1GB
                        ]
                    })
            
            # Tensor offloading suggestions
            if metric.used_memory > metric.total_memory * 0.8:
                suggestions["tensor_offloading"].append({
                    "gpu_id": metric.gpu_id,
                    "estimated_savings_mb": int((metric.used_memory - metric.total_memory * 0.7) / (1024 * 1024))
                })
            
            # Mixed precision suggestions for PyTorch processes
            pytorch_processes = [p for p in metric.processes if "python" in p["name"].lower()]
            if pytorch_processes and metric.utilization > 80:
                suggestions["mixed_precision"] = True
        
        return suggestions
    
    def _calculate_fragmentation(self, metric: GPUMetric) -> float:
        """Calculate memory fragmentation ratio"""
        if not metric.processes:
            return 0
        
        # Sort processes by memory address (simulated)
        processes_sorted = sorted(metric.processes, key=lambda x: x["memory_used"])
        
        # Calculate gaps between processes (simplified)
        total_memory = metric.total_memory
        used_memory = sum(p["memory_used"] for p in metric.processes)
        
        if used_memory == 0:
            return 0
        
        # Estimate fragmentation based on variance of process sizes
        process_sizes = [p["memory_used"] for p in metric.processes]
        size_variance = np.var(process_sizes) if len(process_sizes) > 1 else 0
        max_possible_variance = (total_memory ** 2) / 12  # Uniform distribution variance
        
        fragmentation = size_variance / max_possible_variance if max_possible_variance > 0 else 0
        return min(fragmentation, 1.0)
    
    def _find_underutilized_gpu(self, metrics: List[GPUMetric], exclude_id: int) -> Optional[int]:
        """Find GPU with lowest utilization"""
        candidate = None
        min_utilization = float('inf')
        
        for metric in metrics:
            if metric.gpu_id == exclude_id:
                continue
            
            if metric.utilization < min_utilization and metric.state != GPUState.CRITICAL:
                min_utilization = metric.utilization
                candidate = metric.gpu_id
        
        return candidate if min_utilization < 50 else None  # Under 50% utilization
    
    async def monitor_continuously(self):
        """Main monitoring loop"""
        logger.info("Starting continuous GPU memory monitoring")
        
        last_alert_time = {}
        
        while True:
            try:
                start_time = time.time()
                
                # Collect metrics
                metrics = self.get_gpu_metrics()
                
                # Store in Redis for historical analysis
                timestamp = int(time.time())
                for metric in metrics:
                    # Store current metrics
                    metric_key = f"gpu:{metric.gpu_id}:metrics:{timestamp}"
                    self.redis.setex(
                        metric_key,
                        3600,  # 1 hour TTL
                        json.dumps(asdict(metric))
                    )
                    
                    # Update history list
                    history_key = f"gpu:{metric.gpu_id}:memory_history"
                    self.redis.lpush(history_key, metric.used_memory)
                    self.redis.ltrim(history_key, 0, 999)  # Keep last 1000 samples
                    
                    # Check for alerts
                    if metric.state in [GPUState.WARNING, GPUState.CRITICAL]:
                        alert_key = f"alert:{metric.gpu_id}:{metric.state.value}"
                        last_alert = last_alert_time.get(alert_key, 0)
                        
                        if time.time() - last_alert > self.config["alert_cooldown"]:
                            await self.send_alert(metric)
                            last_alert_time[alert_key] = time.time()
                
                # Run periodic analysis
                if timestamp % 30 == 0:  # Every 30 seconds
                    patterns = self.analyze_process_patterns()
                    optimizations = self.optimize_memory_allocation()
                    
                    # Store analysis results
                    analysis_key = f"analysis:{timestamp}"
                    self.redis.setex(
                        analysis_key,
                        300,  # 5 minutes TTL
                        json.dumps({
                            "patterns": patterns,
                            "optimizations": optimizations,
                            "timestamp": timestamp
                        })
                    )
                    
                    # Log significant findings
                    if patterns["memory_leak_candidates"]:
                        logger.warning(
                            f"Memory leak candidates detected: {patterns['memory_leak_candidates']}"
                        )
                
                # Calculate sleep time to maintain exact interval
                elapsed = time.time() - start_time
                sleep_time = max(0, self.config["monitoring_interval"] - elapsed)
                await asyncio.sleep(sleep_time)
                
            except Exception as e:
                logger.error(f"Error in monitoring loop: {e}")
                await asyncio.sleep(5)  # Wait before retry
    
    async def send_alert(self, metric: GPUMetric):
        """Send alert for critical/warning state"""
        alert_data = {
            "severity": metric.state.value.upper(),
            "gpu_id": metric.gpu_id,
            "gpu_name": metric.name,
            "memory_used_gb": round(metric.used_memory / (1024**3), 2),
            "memory_total_gb": round(metric.total_memory / (1024**3), 2),
            "utilization_percent": metric.utilization,
            "temperature_c": metric.temperature,
            "process_count": len(metric.processes),
            "timestamp": datetime.now().isoformat(),
            "predictions": self.predict_memory_trend(metric.gpu_id)
        }
        
        # Send to alerting system (e.g., Slack, PagerDuty, etc.)
        # This is a placeholder for actual alerting integration
        logger.warning(f"GPU ALERT: {json.dumps(alert_data, indent=2)}")
        
        # Store alert in Redis
        alert_key = f"alerts:{metric.gpu_id}:{int(time.time())}"
        self.redis.setex(alert_key, 86400, json.dumps(alert_data))  # 24 hour TTL
    
    def generate_report(self, start_time: float, end_time: float) -> Dict:
        """Generate comprehensive GPU usage report"""
        report = {
            "summary": {},
            "gpu_details": [],
            "anomalies": [],
            "recommendations": []
        }
        
        # Collect data for time range
        for gpu_id in range(self.device_count):
            gpu_data = {
                "gpu_id": gpu_id,
                "metrics": [],
                "statistics": {}
            }
            
            # Get metrics from Redis for time range
            pattern = f"gpu:{gpu_id}:metrics:*"
            keys = self.redis.keys(pattern)
            
            timestamps = []
            memory_usage = []
            utilizations = []
            temperatures = []
            
            for key in keys:
                timestamp = int(key.split(":")[-1])
                if start_time <= timestamp <= end_time:
                    data = json.loads(self.redis.get(key))
                    gpu_data["metrics"].append(data)
                    
                    timestamps.append(timestamp)
                    memory_usage.append(data["used_memory"])
                    utilizations.append(data["utilization"])
                    temperatures.append(data["temperature"])
            
            if timestamps:
                # Calculate statistics
                gpu_data["statistics"] = {
                    "avg_memory_usage_gb": np.mean(memory_usage) / (1024**3),
                    "peak_memory_usage_gb": np.max(memory_usage) / (1024**3),
                    "avg_utilization": np.mean(utilizations),
                    "peak_temperature": np.max(temperatures),
                    "uptime_percent": (len(timestamps) * self.config["monitoring_interval"]) / (end_time - start_time) * 100
                }
                
                report["gpu_details"].append(gpu_data)
        
        # Generate summary
        if report["gpu_details"]:
            report["summary"] = {
                "total_gpus": self.device_count,
                "monitoring_period_seconds": end_time - start_time,
                "total_alerts": len(self.redis.keys("alerts:*")),
                "avg_memory_utilization": np.mean([
                    g["statistics"]["avg_memory_usage_gb"] 
                    for g in report["gpu_details"]
                ])
            }
        
        return report


# CLI Interface
if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description="EIDOLON GPU Memory Tracker")
    parser.add_argument("--config", default="/etc/eidolon/gpu-config.json",
                       help="Path to configuration file")
    parser.add_argument("--mode", choices=["monitor", "report", "analyze"],
                       default="monitor", help="Operation mode")
    parser.add_argument("--start-time", type=int,
                       help="Start timestamp for report (Unix timestamp)")
    parser.add_argument("--end-time", type=int,
                       help="End timestamp for report (Unix timestamp)")
    
    args = parser.parse_args()
    
    tracker = GPUMemoryTracker(args.config)
    
    if args.mode == "monitor":
        asyncio.run(tracker.monitor_continuously())
    elif args.mode == "report":
        if not args.start_time or not args.end_time:
            print("Error: --start-time and --end-time required for report mode")
            exit(1)
        report = tracker.generate_report(args.start_time, args.end_time)
        print(json.dumps(report, indent=2))
    elif args.mode == "analyze":
        patterns = tracker.analyze_process_patterns()
        optimizations = tracker.optimize_memory_allocation()
        print("=== Process Patterns ===")
        print(json.dumps(patterns, indent=2))
        print("\n=== Optimization Suggestions ===")
        print(json.dumps(optimizations, indent=2))