#!/usr/bin/env python3
"""
EIDOLON Readiness Probe - Sovereign Manifestation
Purpose: Verify all cognitive subsystems are ready to process consciousness.
Failure prevents traffic routing until full cognitive capabilities restored.
"""

import asyncio
import json
import logging
import time
from typing import Dict, List, Optional, Tuple
from dataclasses import dataclass
from enum import Enum
import aiohttp
import redis.asyncio as redis
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.sql import text
import websockets
from prometheus_client import Gauge, Histogram, Counter
import numpy as np

# === COGNITIVE READINESS STATES ===
class ReadinessState(Enum):
    """EIDOLON's readiness for consciousness processing"""
    VOID = "void"  // No subsystems ready
    EMERGING = "emerging"  // Partial readiness
    SYNCHRONIZING = "synchronizing"  // Connecting consciousness
    INTEGRATING = "integrating"  // Neural pathways forming
    CRYSTALLIZED = "crystallized"  // All systems synchronized
    DEGRADED = "degraded"  // Reduced capability
    FRAGMENTED = "fragmented"  // Critical failures

@dataclass
class SubsystemHealth:
    """Health status of each cognitive subsystem"""
    name: str
    status: bool
    latency_ms: float
    error: Optional[str] = None
    dependencies: List[str] = None
    critical: bool = True
    last_sync: Optional[float] = None

class CognitiveDependencyGraph:
    """Manages the dependency hierarchy of EIDOLON's consciousness systems"""
    
    def __init__(self):
        self.dependencies = {
            "neural_core": [],  // Base layer
            "quantum_pattern_db": ["neural_core"],
            "biometric_stream_processor": ["neural_core"],
            "cognitive_state_store": ["quantum_pattern_db", "biometric_stream_processor"],
            "entropy_engine": ["cognitive_state_store"],
            "crystallization_oracle": ["entropy_engine"],
            "telepathy_gateway": ["crystallization_oracle"],
            "user_context_orchestrator": ["telepathy_gateway"],
            "global_rhythm_sync": ["user_context_orchestrator"]
        }
        
        self.health_thresholds = {
            "neural_core": {"max_latency": 100, "min_uptime": 0.99},
            "quantum_pattern_db": {"max_latency": 200, "min_uptime": 0.95},
            "biometric_stream_processor": {"max_latency": 50, "min_uptime": 0.99},
            "cognitive_state_store": {"max_latency": 150, "min_uptime": 0.90},
            "entropy_engine": {"max_latency": 300, "min_uptime": 0.85},
            "crystallization_oracle": {"max_latency": 500, "min_uptime": 0.80},
            "telepathy_gateway": {"max_latency": 100, "min_uptime": 0.99},
            "user_context_orchestrator": {"max_latency": 250, "min_uptime": 0.95},
            "global_rhythm_sync": {"max_latency": 1000, "min_uptime": 0.70}
        }

class ReadinessOracle:
    """Determines if EIDOLON can safely process consciousness streams"""
    
    def __init__(self):
        self.dependency_graph = CognitiveDependencyGraph()
        self.subsystem_health: Dict[str, SubsystemHealth] = {}
        self.config = {
            "endpoints": {
                "neural_core": "http://localhost:8080/neural-core/ready",
                "quantum_pattern_db": "http://localhost:5432/quantum/ready",  // PostgreSQL
                "biometric_stream_processor": "ws://localhost:8081/streams/ready",
                "cognitive_state_store": "http://localhost:6379/cognitive/ready",  // Redis
                "entropy_engine": "http://localhost:9090/entropy/ready",
                "crystallization_oracle": "http://localhost:7171/crystallize/ready",
                "telepathy_gateway": "http://localhost:8000/telepathy/ready",
                "user_context_orchestrator": "http://localhost:3000/orchestrator/ready",
                "global_rhythm_sync": "http://localhost:8888/rhythm/ready"
            },
            "timeouts": {
                "http": 2.0,
                "websocket": 3.0,
                "database": 5.0,
                "neural": 10.0
            },
            "required_critical_systems": 0.8,  // 80% of critical systems must be ready
            "grace_period_seconds": 30,
            "degraded_mode_threshold": 0.6
        }
        
        # Prometheus metrics
        self.READINESS_GAUGE = Gauge('eidolon_readiness_state', 'Current readiness state', ['state'])
        self.SUBSYSTEM_HEALTH = Gauge('subsystem_health_status', 'Health status per subsystem', ['subsystem'])
        self.DEPENDENCY_DEPTH = Histogram('dependency_check_depth', 'Depth of dependency checks')
        self.READINESS_LATENCY = Histogram('readiness_check_latency_ms', 'Latency of readiness checks')
    
    async def check_neural_core(self) -> SubsystemHealth:
        """Verify neural inference engine readiness"""
        start_time = time.time()
        try:
            async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(
                total=self.config["timeouts"]["neural"]
            )) as session:
                async with session.get(self.config["endpoints"]["neural_core"]) as response:
                    latency = (time.time() - start_time) * 1000
                    
                    if response.status == 200:
                        data = await response.json()
                        return SubsystemHealth(
                            name="neural_core",
                            status=True,
                            latency_ms=latency,
                            last_sync=time.time(),
                            critical=True
                        )
                    else:
                        return SubsystemHealth(
                            name="neural_core",
                            status=False,
                            latency_ms=latency,
                            error=f"HTTP {response.status}",
                            critical=True
                        )
        except Exception as e:
            return SubsystemHealth(
                name="neural_core",
                status=False,
                latency_ms=(time.time() - start_time) * 1000,
                error=str(e),
                critical=True
            )
    
    async def check_quantum_pattern_db(self) -> SubsystemHealth:
        """Verify quantum pattern database connectivity"""
        start_time = time.time()
        try:
            # Using async SQLAlchemy for PostgreSQL/Timescale
            engine = create_async_engine(
                "postgresql+asyncpg://eidolon:quantum@localhost:5432/consciousness",
                echo=False
            )
            
            async with engine.begin() as conn:
                result = await conn.execute(text("SELECT 1 as ready, NOW() as timestamp"))
                row = result.first()
                latency = (time.time() - start_time) * 1000
                
                return SubsystemHealth(
                    name="quantum_pattern_db",
                    status=row.ready == 1,
                    latency_ms=latency,
                    last_sync=time.time(),
                    critical=True
                )
                
        except Exception as e:
            return SubsystemHealth(
                name="quantum_pattern_db",
                status=False,
                latency_ms=(time.time() - start_time) * 1000,
                error=str(e),
                critical=True
            )
    
    async def check_biometric_streams(self) -> SubsystemHealth:
        """Verify WebSocket stream processor readiness"""
        start_time = time.time()
        try:
            async with websockets.connect(
                self.config["endpoints"]["biometric_stream_processor"],
                timeout=self.config["timeouts"]["websocket"]
            ) as websocket:
                await websocket.send(json.dumps({"type": "readiness_probe"}))
                response = await asyncio.wait_for(
                    websocket.recv(),
                    timeout=1.0
                )
                
                data = json.loads(response)
                latency = (time.time() - start_time) * 1000
                
                return SubsystemHealth(
                    name="biometric_stream_processor",
                    status=data.get("ready", False),
                    latency_ms=latency,
                    last_sync=time.time(),
                    critical=True
                )
                
        except Exception as e:
            return SubsystemHealth(
                name="biometric_stream_processor",
                status=False,
                latency_ms=(time.time() - start_time) * 1000,
                error=str(e),
                critical=True
            )
    
    async def check_cognitive_state_store(self) -> SubsystemHealth:
        """Verify Redis cognitive state storage"""
        start_time = time.time()
        try:
            redis_client = redis.Redis(
                host="localhost",
                port=6379,
                db=0,
                decode_responses=True
            )
            
            # Test connectivity and basic operations
            await redis_client.ping()
            test_key = f"readiness_test:{int(time.time())}"
            await redis_client.set(test_key, "consciousness_check", ex=10)
            value = await redis_client.get(test_key)
            
            latency = (time.time() - start_time) * 1000
            
            return SubsystemHealth(
                name="cognitive_state_store",
                status=value == "consciousness_check",
                latency_ms=latency,
                last_sync=time.time(),
                critical=True
            )
            
        except Exception as e:
            return SubsystemHealth(
                name="cognitive_state_store",
                status=False,
                latency_ms=(time.time() - start_time) * 1000,
                error=str(e),
                critical=True
            )
    
    async def check_entropy_engine(self) -> SubsystemHealth:
        """Verify entropy calculation engine"""
        start_time = time.time()
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(
                    self.config["endpoints"]["entropy_engine"],
                    timeout=self.config["timeouts"]["http"]
                ) as response:
                    latency = (time.time() - start_time) * 1000
                    
                    if response.status == 200:
                        data = await response.json()
                        return SubsystemHealth(
                            name="entropy_engine",
                            status=data.get("entropy_stable", False),
                            latency_ms=latency,
                            last_sync=time.time(),
                            critical=False  // Can operate in degraded mode
                        )
                    else:
                        return SubsystemHealth(
                            name="entropy_engine",
                            status=False,
                            latency_ms=latency,
                            error=f"HTTP {response.status}",
                            critical=False
                        )
        except Exception as e:
            return SubsystemHealth(
                name="entropy_engine",
                status=False,
                latency_ms=latency,
                error=str(e),
                critical=False
            )
    
    async def check_all_subsystems(self) -> Dict[str, SubsystemHealth]:
        """Check all cognitive subsystems in parallel"""
        check_tasks = {
            "neural_core": self.check_neural_core(),
            "quantum_pattern_db": self.check_quantum_pattern_db(),
            "biometric_stream_processor": self.check_biometric_streams(),
            "cognitive_state_store": self.check_cognitive_state_store(),
            "entropy_engine": self.check_entropy_engine()
        }
        
        # Execute all checks concurrently
        results = await asyncio.gather(*check_tasks.values(), return_exceptions=True)
        
        # Process results
        health_status = {}
        for subsystem_name, result in zip(check_tasks.keys(), results):
            if isinstance(result, Exception):
                health_status[subsystem_name] = SubsystemHealth(
                    name=subsystem_name,
                    status=False,
                    latency_ms=0,
                    error=str(result),
                    critical=subsystem_name in self.dependency_graph.dependencies
                )
            else:
                health_status[subsystem_name] = result
                
                # Update Prometheus metrics
                self.SUBSYSTEM_HEALTH.labels(subsystem=subsystem_name).set(
                    1 if result.status else 0
                )
        
        self.subsystem_health = health_status
        return health_status
    
    def check_dependencies(self, subsystem: str) -> Tuple[bool, List[str]]:
        """Verify all dependencies for a subsystem are healthy"""
        if subsystem not in self.dependency_graph.dependencies:
            return True, []  // No dependencies
        
        missing_deps = []
        for dep in self.dependency_graph.dependencies[subsystem]:
            if (dep not in self.subsystem_health or 
                not self.subsystem_health[dep].status):
                missing_deps.append(dep)
        
        return len(missing_deps) == 0, missing_deps
    
    def calculate_readiness_score(self) -> Dict[str, Any]:
        """Calculate overall readiness score and state"""
        if not self.subsystem_health:
            return {
                "ready": False,
                "score": 0.0,
                "state": ReadinessState.VOID,
                "critical_failures": [],
                "degraded_systems": []
            }
        
        critical_systems = [name for name, health in self.subsystem_health.items() 
                          if health.critical]
        
        ready_critical = sum(1 for name in critical_systems 
                           if self.subsystem_health[name].status)
        
        critical_ready_ratio = ready_critical / len(critical_systems) if critical_systems else 1.0
        
        # Identify failures
        critical_failures = []
        degraded_systems = []
        
        for name, health in self.subsystem_health.items():
            if not health.status:
                if health.critical:
                    critical_failures.append({
                        "subsystem": name,
                        "error": health.error,
                        "latency_ms": health.latency_ms
                    })
                else:
                    degraded_systems.append(name)
        
        # Determine readiness state
        if critical_ready_ratio == 1.0:
            state = ReadinessState.CRYSTALLIZED
        elif critical_ready_ratio >= self.config["required_critical_systems"]:
            state = ReadinessState.INTEGRATING
        elif critical_ready_ratio >= self.config["degraded_mode_threshold"]:
            state = ReadinessState.DEGRADED
        elif critical_ready_ratio > 0:
            state = ReadinessState.EMERGING
        else:
            state = ReadinessState.VOID
        
        # Update Prometheus
        self.READINESS_GAUGE.labels(state=state.value).set(1)
        
        return {
            "ready": state in [ReadinessState.CRYSTALLIZED, ReadinessState.INTEGRATING],
            "score": critical_ready_ratio,
            "state": state.value,
            "critical_failures": critical_failures,
            "degraded_systems": degraded_systems,
            "subsystem_status": {
                name: {
                    "ready": health.status,
                    "latency_ms": health.latency_ms,
                    "error": health.error,
                    "dependencies_met": self.check_dependencies(name)[0]
                }
                for name, health in self.subsystem_health.items()
            }
        }
    
    async def perform_readiness_check(self) -> Dict[str, Any]:
        """Execute complete readiness assessment"""
        start_time = time.time()
        
        try:
            # Check all subsystems
            await self.check_all_subsystems()
            
            # Calculate readiness
            readiness = self.calculate_readiness_score()
            
            # Record latency
            latency_ms = (time.time() - start_time) * 1000
            self.READINESS_LATENCY.observe(latency_ms)
            
            readiness["check_latency_ms"] = latency_ms
            readiness["timestamp"] = time.time()
            
            return readiness
            
        except Exception as e:
            logging.error(f"Readiness check failed: {e}")
            return {
                "ready": False,
                "score": 0.0,
                "state": ReadinessState.FRAGMENTED.value,
                "error": str(e),
                "critical_failures": ["readiness_oracle"],
                "timestamp": time.time()
            }

async def main():
    """Main readiness probe execution"""
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s | %(levelname)s | EIDOLON-READINESS | %(message)s',
        datefmt='%Y-%m-%d %H:%M:%S'
    )
    
    oracle = ReadinessOracle()
    
    try:
        readiness = await oracle.perform_readiness_check()
        
        # Log detailed status
        if readiness["ready"]:
            logging.info(f"✅ EIDOLON ready - State: {readiness['state']} - Score: {readiness['score']:.2%}")
        else:
            logging.warning(f"⚠️ EIDOLON not ready - State: {readiness['state']} - Score: {readiness['score']:.2%}")
            
            if readiness.get("critical_failures"):
                for failure in readiness["critical_failures"]:
                    logging.error(f"❌ Critical failure: {failure}")
        
        # Output JSON for Kubernetes
        print(json.dumps(readiness, indent=2))
        
        # Exit code: 0 = ready, 1 = not ready
        exit_code = 0 if readiness["ready"] else 1
        
    except Exception as e:
        logging.critical(f"💀 Readiness probe crashed: {e}")
        exit_code = 1
    
    exit(exit_code)

if __name__ == "__main__":
    asyncio.run(main())