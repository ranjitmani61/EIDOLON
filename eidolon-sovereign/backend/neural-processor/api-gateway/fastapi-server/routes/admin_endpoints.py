#!/usr/bin/env python3
"""
Admin Endpoints
Administrative routes for system management, monitoring, and control
"""

import asyncio
import logging
from typing import Dict, Any, Optional, List
from datetime import datetime, timedelta
import psutil

try:
    import GPUtil
    GPU_AVAILABLE = True
except ImportError:
    GPU_AVAILABLE = False
    logging.warning("GPUtil not available - GPU monitoring disabled")

from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks
from pydantic import BaseModel, Field
from prometheus_client import Counter, Gauge

from middleware.auth_middleware import require_auth, require_role, TokenPayload

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Metrics
ADMIN_ACTIONS = Counter('admin_actions_total', 'Admin actions performed', ['action', 'status'])
SYSTEM_CPU = Gauge('system_cpu_percent', 'System CPU usage')
SYSTEM_MEMORY = Gauge('system_memory_percent', 'System memory usage')
SYSTEM_GPU_MEMORY = Gauge('system_gpu_memory_mb', 'GPU memory usage', ['gpu_id'])

router = APIRouter(prefix="/admin", tags=["Admin"])

# ===== REQUEST MODELS =====

class SystemCommand(BaseModel):
    """System command request"""
    command: str = Field(..., description="Command to execute")
    parameters: Optional[Dict[str, Any]] = Field(None, description="Command parameters")
    force: bool = Field(False, description="Force execution without confirmation")

class CacheControl(BaseModel):
    """Cache control request"""
    action: str = Field(..., description="Action: clear, warm, invalidate")
    cache_type: Optional[str] = Field(None, description="Type: redis, local, all")
    pattern: Optional[str] = Field(None, description="Key pattern to match")

class ModelControl(BaseModel):
    """Neural model control"""
    action: str = Field(..., description="Action: load, unload, reload, optimize")
    model_name: str = Field(..., description="Model name")
    parameters: Optional[Dict[str, Any]] = Field(None, description="Model parameters")

# ===== RESPONSE MODELS =====

class SystemHealth(BaseModel):
    """System health response"""
    status: str = Field(..., description="Overall status")
    timestamp: datetime = Field(..., description="Check timestamp")
    uptime_seconds: float = Field(..., description="System uptime")
    cpu_usage: float = Field(..., description="CPU usage percentage")
    memory_usage: float = Field(..., description="Memory usage percentage")
    disk_usage: Dict[str, float] = Field(..., description="Disk usage by mount")
    gpu_stats: List[Dict[str, Any]] = Field(..., description="GPU statistics")
    services: Dict[str, str] = Field(..., description="Service statuses")

class SystemMetrics(BaseModel):
    """Detailed system metrics"""
    cpu: Dict[str, Any] = Field(..., description="CPU metrics")
    memory: Dict[str, Any] = Field(..., description="Memory metrics")
    disk: Dict[str, Any] = Field(..., description="Disk metrics")
    network: Dict[str, Any] = Field(..., description="Network metrics")
    gpu: List[Dict[str, Any]] = Field(..., description="GPU metrics")
    processes: List[Dict[str, Any]] = Field(..., description="Top processes")

class UserStats(BaseModel):
    """User statistics"""
    total_users: int = Field(..., description="Total registered users")
    active_users_24h: int = Field(..., description="Active users in last 24h")
    active_users_7d: int = Field(..., description="Active users in last 7 days")
    new_users_24h: int = Field(..., description="New users in last 24h")
    top_users: List[Dict[str, Any]] = Field(..., description="Top users by activity")

# ===== ENDPOINTS =====

@router.get("/health", response_model=SystemHealth)
async def get_system_health(token: TokenPayload = require_role(["admin"])):
    """
    Get comprehensive system health status
    
    Requires admin role.
    """
    try:
        # CPU usage
        cpu_percent = psutil.cpu_percent(interval=1)
        SYSTEM_CPU.set(cpu_percent)
        
        # Memory usage
        memory = psutil.virtual_memory()
        memory_percent = memory.percent
        SYSTEM_MEMORY.set(memory_percent)
        
        # Disk usage
        disk_usage = {}
        for partition in psutil.disk_partitions():
            try:
                usage = psutil.disk_usage(partition.mountpoint)
                disk_usage[partition.mountpoint] = usage.percent
            except:
                pass
        
        # GPU stats
        gpu_stats = []
        try:
            gpus = GPUtil.getGPUs()
            for gpu in gpus:
                gpu_stats.append({
                    'id': gpu.id,
                    'name': gpu.name,
                    'load': gpu.load * 100,
                    'memory_used': gpu.memoryUsed,
                    'memory_total': gpu.memoryTotal,
                    'memory_percent': (gpu.memoryUsed / gpu.memoryTotal) * 100,
                    'temperature': gpu.temperature
                })
                SYSTEM_GPU_MEMORY.labels(gpu_id=str(gpu.id)).set(gpu.memoryUsed)
        except:
            gpu_stats = []
        
        # Service statuses (mock - in production, check actual services)
        services = {
            'api_gateway': 'healthy',
            'websocket_server': 'healthy',
            'neural_processor': 'healthy',
            'database': 'healthy',
            'redis': 'healthy',
            'kafka': 'healthy'
        }
        
        # Calculate uptime
        boot_time = psutil.boot_time()
        uptime_seconds = datetime.now().timestamp() - boot_time
        
        # Determine overall status
        status = 'healthy'
        if cpu_percent > 90 or memory_percent > 90:
            status = 'degraded'
        if any(usage > 95 for usage in disk_usage.values()):
            status = 'critical'
        
        ADMIN_ACTIONS.labels(action='health_check', status='success').inc()
        
        return SystemHealth(
            status=status,
            timestamp=datetime.utcnow(),
            uptime_seconds=uptime_seconds,
            cpu_usage=cpu_percent,
            memory_usage=memory_percent,
            disk_usage=disk_usage,
            gpu_stats=gpu_stats,
            services=services
        )
        
    except Exception as e:
        ADMIN_ACTIONS.labels(action='health_check', status='error').inc()
        logger.error(f"Health check error: {e}")
        raise HTTPException(status_code=500, detail=f"Health check failed: {str(e)}")

@router.get("/metrics", response_model=SystemMetrics)
async def get_system_metrics(token: TokenPayload = require_role(["admin"])):
    """Get detailed system metrics"""
    try:
        # CPU metrics
        cpu_metrics = {
            'percent': psutil.cpu_percent(interval=1),
            'count': psutil.cpu_count(),
            'count_logical': psutil.cpu_count(logical=True),
            'per_cpu': psutil.cpu_percent(interval=1, percpu=True),
            'frequency': psutil.cpu_freq()._asdict() if psutil.cpu_freq() else None
        }
        
        # Memory metrics
        memory = psutil.virtual_memory()
        swap = psutil.swap_memory()
        memory_metrics = {
            'total': memory.total,
            'available': memory.available,
            'used': memory.used,
            'percent': memory.percent,
            'swap_total': swap.total,
            'swap_used': swap.used,
            'swap_percent': swap.percent
        }
        
        # Disk metrics
        disk_metrics = {}
        for partition in psutil.disk_partitions():
            try:
                usage = psutil.disk_usage(partition.mountpoint)
                disk_metrics[partition.mountpoint] = {
                    'total': usage.total,
                    'used': usage.used,
                    'free': usage.free,
                    'percent': usage.percent
                }
            except:
                pass
        
        # Network metrics
        net_io = psutil.net_io_counters()
        network_metrics = {
            'bytes_sent': net_io.bytes_sent,
            'bytes_recv': net_io.bytes_recv,
            'packets_sent': net_io.packets_sent,
            'packets_recv': net_io.packets_recv,
            'errin': net_io.errin,
            'errout': net_io.errout
        }
        
        # GPU metrics
        gpu_metrics = []
        try:
            gpus = GPUtil.getGPUs()
            for gpu in gpus:
                gpu_metrics.append({
                    'id': gpu.id,
                    'name': gpu.name,
                    'load': gpu.load * 100,
                    'memory_used': gpu.memoryUsed,
                    'memory_total': gpu.memoryTotal,
                    'temperature': gpu.temperature,
                    'uuid': gpu.uuid
                })
        except:
            pass
        
        # Top processes
        processes = []
        for proc in psutil.process_iter(['pid', 'name', 'cpu_percent', 'memory_percent']):
            try:
                processes.append(proc.info)
            except:
                pass
        processes = sorted(processes, key=lambda x: x.get('cpu_percent', 0), reverse=True)[:10]
        
        return SystemMetrics(
            cpu=cpu_metrics,
            memory=memory_metrics,
            disk=disk_metrics,
            network=network_metrics,
            gpu=gpu_metrics,
            processes=processes
        )
        
    except Exception as e:
        logger.error(f"Metrics error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/cache/control")
async def control_cache(
    request: CacheControl,
    background_tasks: BackgroundTasks = None,
    token: TokenPayload = require_role(["admin"])
):
    """Control cache operations"""
    try:
        result = {'action': request.action, 'status': 'success', 'details': {}}
        
        if request.action == 'clear':
            # Clear cache
            logger.info(f"Clearing cache: {request.cache_type}")
            result['details']['keys_cleared'] = 0  # In production, actually clear cache
            
        elif request.action == 'warm':
            # Warm cache
            logger.info(f"Warming cache: {request.cache_type}")
            result['details']['keys_warmed'] = 0
            
        elif request.action == 'invalidate':
            # Invalidate specific keys
            logger.info(f"Invalidating cache pattern: {request.pattern}")
            result['details']['keys_invalidated'] = 0
        
        else:
            raise HTTPException(status_code=400, detail=f"Unknown action: {request.action}")
        
        ADMIN_ACTIONS.labels(action=f'cache_{request.action}', status='success').inc()
        return result
        
    except Exception as e:
        ADMIN_ACTIONS.labels(action='cache_control', status='error').inc()
        logger.error(f"Cache control error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/model/control")
async def control_model(
    request: ModelControl,
    token: TokenPayload = require_role(["admin"])
):
    """Control neural model operations"""
    try:
        result = {
            'action': request.action,
            'model': request.model_name,
            'status': 'success'
        }
        
        if request.action == 'load':
            logger.info(f"Loading model: {request.model_name}")
            # In production, actually load model
            
        elif request.action == 'unload':
            logger.info(f"Unloading model: {request.model_name}")
            # In production, actually unload model
            
        elif request.action == 'reload':
            logger.info(f"Reloading model: {request.model_name}")
            # In production, actually reload model
            
        elif request.action == 'optimize':
            logger.info(f"Optimizing model: {request.model_name}")
            # In production, actually optimize model (quantization, etc.)
        
        else:
            raise HTTPException(status_code=400, detail=f"Unknown action: {request.action}")
        
        ADMIN_ACTIONS.labels(action=f'model_{request.action}', status='success').inc()
        return result
        
    except Exception as e:
        ADMIN_ACTIONS.labels(action='model_control', status='error').inc()
        logger.error(f"Model control error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/users/stats", response_model=UserStats)
async def get_user_stats(token: TokenPayload = require_role(["admin"])):
    """Get user statistics"""
    try:
        # In production, query actual database
        stats = UserStats(
            total_users=1000,
            active_users_24h=250,
            active_users_7d=500,
            new_users_24h=25,
            top_users=[
                {'user_id': 'user1', 'activity_score': 95},
                {'user_id': 'user2', 'activity_score': 89},
                {'user_id': 'user3', 'activity_score': 85}
            ]
        )
        
        return stats
        
    except Exception as e:
        logger.error(f"User stats error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/system/command")
async def execute_system_command(
    request: SystemCommand,
    token: TokenPayload = require_role(["admin"])
):
    """Execute system command"""
    try:
        # Security check
        allowed_commands = ['restart', 'reload', 'gc', 'optimize']
        if request.command not in allowed_commands:
            raise HTTPException(status_code=403, detail=f"Command not allowed: {request.command}")
        
        logger.info(f"Executing command: {request.command}")
        
        result = {
            'command': request.command,
            'status': 'executed',
            'timestamp': datetime.utcnow().isoformat()
        }
        
        if request.command == 'gc':
            # Trigger garbage collection
            import gc
            collected = gc.collect()
            result['details'] = {'objects_collected': collected}
        
        ADMIN_ACTIONS.labels(action=f'command_{request.command}', status='success').inc()
        return result
        
    except Exception as e:
        ADMIN_ACTIONS.labels(action='system_command', status='error').inc()
        logger.error(f"Command execution error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


