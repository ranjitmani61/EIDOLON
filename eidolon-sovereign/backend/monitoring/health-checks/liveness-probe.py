# ⚡ BACKEND/monitoring/health-checks/liveness-probe.py
from fastapi import APIRouter, HTTPException
import psutil
import torch
import json
from datetime import datetime
from typing import Dict, Any
import logging
import asyncio

router = APIRouter()
logger = logging.getLogger(__name__)

class HealthProbe:
    def __init__(self):
        self.start_time = datetime.utcnow()
        self.health_status = {
            'overall': 'healthy',
            'components': {},
            'last_check': None
        }
        
    async def check_system_health(self) -> Dict[str, Any]:
        """Perform comprehensive health check"""
        checks = await asyncio.gather(
            self._check_cuda(),
            self._check_memory(),
            self._check_disk(),
            self._check_network(),
            self._check_database(),
            self._check_kafka()
        )
        
        components = {}
        overall_healthy = True
        
        for check in checks:
            components.update(check)
            if not all(status['status'] == 'healthy' for status in check.values()):
                overall_healthy = False
        
        self.health_status = {
            'overall': 'healthy' if overall_healthy else 'unhealthy',
            'components': components,
            'uptime_seconds': (datetime.utcnow() - self.start_time).total_seconds(),
            'last_check': datetime.utcnow().isoformat(),
            'system_time': datetime.utcnow().isoformat()
        }
        
        return self.health_status
    
    async def _check_cuda(self) -> Dict[str, Dict]:
        """Check CUDA/GPU availability"""
        try:
            cuda_available = torch.cuda.is_available()
            
            if cuda_available:
                gpu_count = torch.cuda.device_count()
                gpu_info = []
                
                for i in range(gpu_count):
                    props = torch.cuda.get_device_properties(i)
                    gpu_info.append({
                        'name': props.name,
                        'memory_total_gb': props.total_memory / 1024**3,
                        'memory_allocated_gb': torch.cuda.memory_allocated(i) / 1024**3,
                        'memory_reserved_gb': torch.cuda.memory_reserved(i) / 1024**3
                    })
                
                return {
                    'cuda': {
                        'status': 'healthy',
                        'details': {
                            'available': True,
                            'gpu_count': gpu_count,
                            'gpus': gpu_info
                        }
                    }
                }
            else:
                return {
                    'cuda': {
                        'status': 'degraded',
                        'details': {
                            'available': False,
                            'message': 'Running in CPU mode'
                        }
                    }
                }
                
        except Exception as e:
            return {
                'cuda': {
                    'status': 'unhealthy',
                    'details': {
                        'error': str(e)
                    }
                }
            }
    
    async def _check_memory(self) -> Dict[str, Dict]:
        """Check system memory"""
        try:
            memory = psutil.virtual_memory()
            swap = psutil.swap_memory()
            
            return {
                'memory': {
                    'status': 'healthy' if memory.percent < 90 else 'warning',
                    'details': {
                        'ram_total_gb': memory.total / 1024**3,
                        'ram_used_gb': memory.used / 1024**3,
                        'ram_used_percent': memory.percent,
                        'swap_used_percent': swap.percent
                    }
                }
            }
        except Exception as e:
            return {
                'memory': {
                    'status': 'unhealthy',
                    'details': {
                        'error': str(e)
                    }
                }
            }
    
    async def _check_disk(self) -> Dict[str, Dict]:
        """Check disk space"""
        try:
            disk = psutil.disk_usage('/')
            
            return {
                'disk': {
                    'status': 'healthy' if disk.percent < 85 else 'warning',
                    'details': {
                        'total_gb': disk.total / 1024**3,
                        'used_gb': disk.used / 1024**3,
                        'used_percent': disk.percent,
                        'free_gb': disk.free / 1024**3
                    }
                }
            }
        except Exception as e:
            return {
                'disk': {
                    'status': 'unhealthy',
                    'details': {
                        'error': str(e)
                    }
                }
            }
    
    async def _check_network(self) -> Dict[str, Dict]:
        """Check network connectivity"""
        try:
            import socket
            import urllib.request
            import urllib.error
            
            # Check internet connectivity
            try:
                urllib.request.urlopen('https://google.com', timeout=5)
                internet = True
            except:
                internet = False
            
            # Check local network
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.settimeout(5)
            local_network = sock.connect_ex(('localhost', 8000)) == 0
            sock.close()
            
            return {
                'network': {
                    'status': 'healthy' if internet and local_network else 'warning',
                    'details': {
                        'internet': internet,
                        'local_network': local_network,
                        'hostname': socket.gethostname()
                    }
                }
            }
        except Exception as e:
            return {
                'network': {
                    'status': 'unhealthy',
                    'details': {
                        'error': str(e)
                    }
                }
            }
    
    async def _check_database(self) -> Dict[str, Dict]:
        """Check database connectivity"""
        # This would check PostgreSQL connection
        # Placeholder implementation
        return {
            'database': {
                'status': 'healthy',
                'details': {
                    'connected': True,
                    'message': 'Placeholder - implement actual DB check'
                }
            }
        }
    
    async def _check_kafka(self) -> Dict[str, Dict]:
        """Check Kafka connectivity"""
        # This would check Kafka connection
        # Placeholder implementation
        return {
            'kafka': {
                'status': 'healthy',
                'details': {
                    'connected': True,
                    'message': 'Placeholder - implement actual Kafka check'
                }
            }
        }

health_probe = HealthProbe()

@router.get("/health/liveness")
async def liveness_probe():
    """Liveness probe - is the service running?"""
    try:
        # Basic check - is the process responsive?
        return {
            'status': 'alive',
            'timestamp': datetime.utcnow().isoformat()
        }
    except Exception as e:
        raise HTTPException(status_code=503, detail=str(e))

@router.get("/health/readiness")
async def readiness_probe():
    """Readiness probe - is the service ready to handle requests?"""
    try:
        health = await health_probe.check_system_health()
        
        if health['overall'] == 'healthy':
            return health
        else:
            raise HTTPException(
                status_code=503,
                detail={
                    'status': 'not_ready',
                    'details': health
                }
            )
    except Exception as e:
        raise HTTPException(status_code=503, detail=str(e))

@router.get("/health/metrics")
async def health_metrics():
    """Detailed health metrics"""
    health = await health_probe.check_system_health()
    
    # Add process metrics
    process = psutil.Process()
    process_info = {
        'pid': process.pid,
        'cpu_percent': process.cpu_percent(),
        'memory_percent': process.memory_percent(),
        'threads': process.num_threads(),
        'connections': len(process.connections()),
        'open_files': len(process.open_files())
    }
    
    health['process'] = process_info
    
    return health

@router.get("/health/status")
async def health_status():
    """Simple health status"""
    try:
        health = await health_probe.check_system_health()
        
        return {
            'service': 'eidolon-backend',
            'status': health['overall'],
            'timestamp': datetime.utcnow().isoformat(),
            'uptime_seconds': health['uptime_seconds'],
            'critical_components': {
                name: details['status']
                for name, details in health['components'].items()
            }
        }
    except Exception as e:
        return {
            'service': 'eidolon-backend',
            'status': 'unhealthy',
            'error': str(e),
            'timestamp': datetime.utcnow().isoformat()
        }

# Background health monitoring
async def background_health_monitor():
    """Background task for continuous health monitoring"""
    while True:
        try:
            health = await health_probe.check_system_health()
            
            if health['overall'] != 'healthy':
                logger.warning(f"Health check failed: {health}")
            
            # Log detailed health every 5 minutes
            logger.debug(f"Health status: {health}")
            
        except Exception as e:
            logger.error(f"Health monitor error: {e}")
        
        await asyncio.sleep(60)  # Check every minute