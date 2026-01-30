#!/usr/bin/env python3
"""
EIDOLON Session Store
Distributed Redis session management for cognitive state persistence
"""

import json
import logging
import time
import uuid
import hashlib
from typing import Dict, Any, Optional, List, Tuple
from dataclasses import dataclass, asdict, field
from datetime import datetime, timedelta
from enum import Enum
from functools import lru_cache
import asyncio

import redis
from redis import RedisError, ConnectionError, TimeoutError
from redis.cluster import RedisCluster, ClusterNode
from redis.retry import Retry
from redis.backoff import ExponentialBackoff
import msgpack
from cryptography.fernet import Fernet
import zstandard as zstd
from prometheus_client import Counter, Histogram, Gauge, Summary
import orjson

# ===== METRICS =====
SESSION_CREATIONS = Counter('eidolon_sessions_created', 'Number of sessions created')
SESSION_READS = Counter('eidolon_sessions_read', 'Number of session reads', ['operation'])
SESSION_UPDATES = Counter('eidolon_sessions_updated', 'Number of session updates')
SESSION_DELETES = Counter('eidolon_sessions_deleted', 'Number of sessions deleted')
SESSION_EXPIRATIONS = Counter('eidolon_sessions_expired', 'Number of sessions expired')
REDIS_OPERATION_LATENCY = Histogram('eidolon_redis_operation_latency_seconds',
                                    'Redis operation latency',
                                    ['operation', 'shard'],
                                    buckets=[0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1.0, 2.0])
ACTIVE_SESSIONS = Gauge('eidolon_active_sessions', 'Number of active sessions')
SESSION_MEMORY_USAGE = Gauge('eidolon_session_memory_bytes', 'Total session memory usage')
REDIS_CONNECTION_STATUS = Gauge('eidolon_redis_connections', 'Redis connection status', ['node'])

# ===== SESSION MODELS =====
class SessionStatus(str, Enum):
    """Session lifecycle status"""
    INITIALIZING = "initializing"
    ACTIVE = "active"
    SUSPENDED = "suspended"
    MIGRATING = "migrating"
    TERMINATING = "terminating"
    EXPIRED = "expired"

class SessionType(str, Enum):
    """Types of cognitive sessions"""
    COGNITIVE_EXPLORATION = "cognitive_exploration"
    EMOTIONAL_RESONANCE = "emotional_resonance"
    DEEP_FOCUS = "deep_focus"
    CREATIVE_FLOW = "creative_flow"
    ANALYTICAL_THINKING = "analytical_thinking"
    COLLECTIVE_SYNC = "collective_sync"

class CompressionType(str, Enum):
    """Data compression methods"""
    NONE = "none"
    ZSTD = "zstd"
    LZ4 = "lz4"
    GZIP = "gzip"

@dataclass
class SessionMetadata:
    """Session metadata for indexing and search"""
    created_at: float
    last_accessed: float
    access_count: int
    data_size_bytes: int
    compression_ratio: float
    shard_id: str
    node_ip: str
    version: int = 1

@dataclass
class CognitiveSession:
    """Complete cognitive session with biometric data"""
    session_id: str
    user_anonymous_id: str  # Hashed, non-PII identifier
    session_type: SessionType
    status: SessionStatus
    biometric_data: List[Dict[str, Any]] = field(default_factory=list)
    intent_history: List[Dict[str, Any]] = field(default_factory=list)
    cognitive_states: List[Dict[str, Any]] = field(default_factory=list)
    pattern_clusters: List[Dict[str, Any]] = field(default_factory=list)
    metadata: SessionMetadata = None
    encryption_key: Optional[str] = None  # Per-session encryption key
    ttl_seconds: int = 3600  # Default 1 hour TTL
    
    def __post_init__(self):
        if self.metadata is None:
            self.metadata = SessionMetadata(
                created_at=time.time(),
                last_accessed=time.time(),
                access_count=0,
                data_size_bytes=0,
                compression_ratio=1.0,
                shard_id="",
                node_ip=""
            )

# ===== REDIS CLUSTER MANAGER =====
class RedisClusterManager:
    """Manages Redis cluster connections with failover support"""
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.logger = logging.getLogger(f"{__name__}.cluster")
        
        # Primary and replica connections
        self.primary_cluster = None
        self.replica_clusters = []
        self.cluster_nodes = []
        
        # Connection pools for thread safety
        self.connection_pools = {}
        
        # Compression
        self.compressor = zstd.ZstdCompressor(level=3)
        self.decompressor = zstd.ZstdDecompressor()
        
        # Encryption
        self.master_cipher = Fernet(config.get('encryption_key', Fernet.generate_key()))
        
        # Retry configuration
        self.retry_backoff = ExponentialBackoff(
            initial=0.1,
            max=10.0,
            exponent=2.0
        )
        self.retry = Retry(self.retry_backoff, retries=5)
        
        # Initialize cluster connections
        self._initialize_clusters()
        
        # Health monitoring
        self._start_health_monitor()
        
        self.logger.info("Redis Cluster Manager initialized")
    
    def _initialize_clusters(self):
        """Initialize Redis cluster connections"""
        cluster_configs = self.config.get('redis_clusters', [])
        
        if not cluster_configs:
            # Single cluster configuration
            self._connect_single_cluster(self.config)
        else:
            # Multiple clusters for sharding
            for cluster_cfg in cluster_configs:
                try:
                    cluster = self._create_cluster_connection(cluster_cfg)
                    self.cluster_nodes.append(cluster)
                    
                    if cluster_cfg.get('role') == 'primary':
                        self.primary_cluster = cluster
                    else:
                        self.replica_clusters.append(cluster)
                        
                    self.logger.info(f"Connected to Redis cluster: {cluster_cfg.get('name', 'unknown')}")
                    
                except Exception as e:
                    self.logger.error(f"Failed to connect to Redis cluster: {e}")
        
        # If no clusters connected, create a mock for development
        if not self.primary_cluster and not self.cluster_nodes:
            self.logger.warning("No Redis clusters connected, using mock mode")
            self._create_mock_cluster()
    
    def _create_cluster_connection(self, config: Dict[str, Any]) -> RedisCluster:
        """Create a Redis cluster connection"""
        startup_nodes = [
            ClusterNode(
                host=node['host'],
                port=node['port'],
                server_type='primary' if node.get('primary') else 'replica'
            )
            for node in config.get('nodes', [])
        ]
        
        return RedisCluster(
            startup_nodes=startup_nodes,
            max_connections=config.get('max_connections', 50),
            max_connections_per_node=config.get('max_connections_per_node', 10),
            retry=self.retry,
            retry_on_timeout=True,
            socket_timeout=config.get('socket_timeout', 10),
            socket_connect_timeout=config.get('connect_timeout', 5),
            socket_keepalive=True,
            skip_full_coverage_check=False,
            decode_responses=False,  # We handle serialization ourselves
            ssl=config.get('ssl', False),
            ssl_cert_reqs=config.get('ssl_cert_reqs', 'required'),
            ssl_ca_certs=config.get('ssl_ca_certs'),
            ssl_keyfile=config.get('ssl_keyfile'),
            ssl_certfile=config.get('ssl_certfile'),
            read_from_replicas=config.get('read_from_replicas', False),
            cluster_error_retry_attempts=3,
            connection_pool_class=None
        )
    
    def _create_mock_cluster(self):
        """Create a mock Redis cluster for development"""
        class MockRedisCluster:
            def __init__(self):
                self.data = {}
                self.ttl = {}
            
            def get(self, key):
                return self.data.get(key)
            
            def set(self, key, value, ex=None, px=None, nx=False, xx=False):
                self.data[key] = value
                if ex:
                    self.ttl[key] = time.time() + ex
                return True
            
            def delete(self, key):
                if key in self.data:
                    del self.data[key]
                if key in self.ttl:
                    del self.ttl[key]
                return 1
            
            def exists(self, key):
                return 1 if key in self.data else 0
            
            def expire(self, key, time):
                if key in self.data:
                    self.ttl[key] = time.time() + time
                    return True
                return False
            
            def keys(self, pattern):
                import fnmatch
                return [k for k in self.data.keys() if fnmatch.fnmatch(k, pattern)]
            
            def pipeline(self):
                class MockPipeline:
                    def __init__(self, parent):
                        self.parent = parent
                        self.commands = []
                    
                    def get(self, key):
                        self.commands.append(('get', key))
                        return self
                    
                    def set(self, key, value, ex=None):
                        self.commands.append(('set', key, value, ex))
                        return self
                    
                    def execute(self):
                        results = []
                        for cmd in self.commands:
                            if cmd[0] == 'get':
                                results.append(self.parent.get(cmd[1]))
                            elif cmd[0] == 'set':
                                results.append(self.parent.set(cmd[1], cmd[2], cmd[3] if len(cmd) > 3 else None))
                        return results
                
                return MockPipeline(self)
        
        self.primary_cluster = MockRedisCluster()
        self.cluster_nodes = [self.primary_cluster]
    
    def _start_health_monitor(self):
        """Start periodic health monitoring of Redis clusters"""
        async def monitor():
            while True:
                try:
                    for idx, cluster in enumerate(self.cluster_nodes):
                        try:
                            # Check connection
                            cluster.ping()
                            REDIS_CONNECTION_STATUS.labels(node=f"node_{idx}").set(1)
                        except Exception as e:
                            self.logger.warning(f"Redis cluster {idx} health check failed: {e}")
                            REDIS_CONNECTION_STATUS.labels(node=f"node_{idx}").set(0)
                    
                    await asyncio.sleep(30)
                except Exception as e:
                    self.logger.error(f"Health monitor error: {e}")
                    await asyncio.sleep(60)
        
        # Run in background
        asyncio.create_task(monitor())
    
    def get_session_shard(self, session_id: str) -> RedisCluster:
        """Determine which shard a session belongs to"""
        if not self.cluster_nodes:
            return self.primary_cluster
        
        # Consistent hashing for session distribution
        hash_value = int(hashlib.md5(session_id.encode()).hexdigest(), 16)
        shard_index = hash_value % len(self.cluster_nodes)
        
        return self.cluster_nodes[shard_index]
    
    def get_replica_for_read(self, session_id: str) -> RedisCluster:
        """Get a replica for read operations (if available)"""
        # For now, use the primary shard
        # In production, you could implement read replica routing logic
        return self.get_session_shard(session_id)
    
    def compress_data(self, data: bytes, method: CompressionType = CompressionType.ZSTD) -> Tuple[bytes, CompressionType]:
        """Compress session data"""
        if method == CompressionType.NONE or len(data) < 100:
            return data, CompressionType.NONE
        
        try:
            if method == CompressionType.ZSTD:
                compressed = self.compressor.compress(data)
                return compressed, CompressionType.ZSTD
            else:
                # Fall back to no compression
                return data, CompressionType.NONE
        except Exception as e:
            self.logger.warning(f"Compression failed: {e}, using uncompressed")
            return data, CompressionType.NONE
    
    def decompress_data(self, data: bytes, method: CompressionType) -> bytes:
        """Decompress session data"""
        if method == CompressionType.NONE:
            return data
        
        try:
            if method == CompressionType.ZSTD:
                return self.decompressor.decompress(data)
            else:
                # Unsupported compression method
                raise ValueError(f"Unsupported compression method: {method}")
        except Exception as e:
            self.logger.error(f"Decompression failed: {e}")
            raise
    
    def encrypt_session_data(self, data: bytes, session_key: Optional[str] = None) -> bytes:
        """Encrypt session data"""
        try:
            if session_key:
                # Use session-specific key
                cipher = Fernet(session_key.encode())
                return cipher.encrypt(data)
            else:
                # Use master key
                return self.master_cipher.encrypt(data)
        except Exception as e:
            self.logger.error(f"Encryption failed: {e}")
            raise
    
    def decrypt_session_data(self, data: bytes, session_key: Optional[str] = None) -> bytes:
        """Decrypt session data"""
        try:
            if session_key:
                cipher = Fernet(session_key.encode())
                return cipher.decrypt(data)
            else:
                return self.master_cipher.decrypt(data)
        except Exception as e:
            self.logger.error(f"Decryption failed: {e}")
            raise

# ===== SESSION STORE =====
class SessionStore:
    """Distributed session store with Redis cluster backend"""
    
    def __init__(self, cluster_manager: RedisClusterManager):
        self.cluster = cluster_manager
        self.logger = logging.getLogger(f"{__name__}.store")
        
        # Session key patterns
        self.SESSION_PREFIX = "session:"
        self.METADATA_PREFIX = "session_meta:"
        self.INDEX_PREFIX = "session_idx:"
        self.LOCK_PREFIX = "session_lock:"
        
        # Lock configuration
        self.lock_timeout = 10  # seconds
        self.lock_retry_delay = 0.1  # seconds
        
        # Cache for frequent sessions (LRU)
        self.session_cache = {}
        self.cache_max_size = 1000
        
        self.logger.info("Session Store initialized")
    
    def _get_session_key(self, session_id: str) -> str:
        """Generate Redis key for session data"""
        return f"{self.SESSION_PREFIX}{session_id}"
    
    def _get_metadata_key(self, session_id: str) -> str:
        """Generate Redis key for session metadata"""
        return f"{self.METADATA_PREFIX}{session_id}"
    
    def _get_lock_key(self, session_id: str) -> str:
        """Generate Redis key for session lock"""
        return f"{self.LOCK_PREFIX}{session_id}"
    
    def acquire_lock(self, session_id: str, timeout: Optional[float] = None) -> bool:
        """Acquire distributed lock for session"""
        lock_key = self._get_lock_key(session_id)
        redis_client = self.cluster.get_session_shard(session_id)
        
        timeout = timeout or self.lock_timeout
        lock_value = str(uuid.uuid4())
        
        start_time = time.time()
        while time.time() - start_time < timeout:
            try:
                # Try to acquire lock with SET NX PX
                acquired = redis_client.set(
                    lock_key,
                    lock_value,
                    nx=True,
                    px=int(timeout * 1000)  # Convert to milliseconds
                )
                
                if acquired:
                    return True
                
                # Wait and retry
                time.sleep(self.lock_retry_delay)
                
            except Exception as e:
                self.logger.error(f"Failed to acquire lock for {session_id}: {e}")
                return False
        
        return False
    
    def release_lock(self, session_id: str, lock_value: str) -> bool:
        """Release distributed lock using Lua script for atomicity"""
        lock_key = self._get_lock_key(session_id)
        redis_client = self.cluster.get_session_shard(session_id)
        
        # Lua script for atomic lock release
        lua_script = """
        if redis.call("get", KEYS[1]) == ARGV[1] then
            return redis.call("del", KEYS[1])
        else
            return 0
        end
        """
        
        try:
            result = redis_client.eval(lua_script, 1, lock_key, lock_value)
            return bool(result)
        except Exception as e:
            self.logger.error(f"Failed to release lock for {session_id}: {e}")
            return False
    
    def create_session(self, session: CognitiveSession) -> bool:
        """Create a new cognitive session"""
        start_time = time.time()
        session_key = self._get_session_key(session.session_id)
        meta_key = self._get_metadata_key(session.session_id)
        
        redis_client = self.cluster.get_session_shard(session.session_id)
        
        try:
            # Serialize session data
            session_dict = asdict(session)
            
            # Remove encryption key from stored data
            encryption_key = session_dict.pop('encryption_key', None)
            
            # Serialize with msgpack for efficiency
            serialized = msgpack.packb(session_dict, use_bin_type=True)
            
            # Compress
            compressed, compression_method = self.cluster.compress_data(serialized)
            
            # Encrypt with session-specific key if available
            if encryption_key:
                encrypted = self.cluster.encrypt_session_data(compressed, encryption_key)
                encryption_method = "session"
            else:
                encrypted = self.cluster.encrypt_session_data(compressed)
                encryption_method = "master"
            
            # Update metadata
            session.metadata.data_size_bytes = len(encrypted)
            session.metadata.compression_ratio = len(serialized) / max(len(compressed), 1)
            session.metadata.shard_id = str(id(redis_client) % 1000)
            session.metadata.node_ip = getattr(redis_client, 'connection_pool', 'mock')
            
            # Store in Redis pipeline for atomicity
            pipeline = redis_client.pipeline()
            
            # Store session data
            pipeline.set(
                session_key,
                encrypted,
                ex=session.ttl_seconds
            )
            
            # Store metadata separately for fast access
            meta_data = {
                'session_id': session.session_id,
                'user_id': session.user_anonymous_id,
                'session_type': session.session_type.value,
                'status': session.status.value,
                'created_at': session.metadata.created_at,
                'last_accessed': session.metadata.last_accessed,
                'access_count': session.metadata.access_count,
                'data_size': session.metadata.data_size_bytes,
                'compression_method': compression_method.value,
                'encryption_method': encryption_method,
                'ttl': session.ttl_seconds,
                'version': session.metadata.version
            }
            
            pipeline.set(
                meta_key,
                msgpack.packb(meta_data, use_bin_type=True),
                ex=session.ttl_seconds
            )
            
            # Add to indexes
            self._update_indexes(session, pipeline)
            
            # Execute pipeline
            pipeline.execute()
            
            # Update cache
            if len(self.session_cache) < self.cache_max_size:
                self.session_cache[session.session_id] = session
            
            # Update metrics
            latency = time.time() - start_time
            REDIS_OPERATION_LATENCY.labels(
                operation='create_session',
                shard=session.metadata.shard_id
            ).observe(latency)
            
            SESSION_CREATIONS.inc()
            ACTIVE_SESSIONS.inc()
            SESSION_MEMORY_USAGE.inc(len(encrypted))
            
            self.logger.info(f"Created session {session.session_id} ({session.metadata.data_size_bytes} bytes)")
            
            return True
            
        except Exception as e:
            self.logger.error(f"Failed to create session {session.session_id}: {e}")
            return False
    
    def get_session(self, session_id: str, update_access: bool = True) -> Optional[CognitiveSession]:
        """Retrieve a session by ID"""
        start_time = time.time()
        session_key = self._get_session_key(session_id)
        meta_key = self._get_metadata_key(session_id)
        
        # Check cache first
        if session_id in self.session_cache:
            SESSION_READS.labels(operation='cache_hit').inc()
            cached = self.session_cache[session_id]
            
            if update_access:
                cached.metadata.last_accessed = time.time()
                cached.metadata.access_count += 1
            
            return cached
        
        SESSION_READS.labels(operation='redis_read').inc()
        redis_client = self.cluster.get_replica_for_read(session_id)
        
        try:
            # Get metadata first to determine compression/encryption methods
            meta_data = redis_client.get(meta_key)
            if not meta_data:
                self.logger.warning(f"Session {session_id} not found (no metadata)")
                return None
            
            # Parse metadata
            meta_dict = msgpack.unpackb(meta_data, raw=False)
            compression_method = CompressionType(meta_dict.get('compression_method', 'none'))
            encryption_method = meta_dict.get('encryption_method', 'master')
            
            # Get session data
            encrypted_data = redis_client.get(session_key)
            if not encrypted_data:
                self.logger.warning(f"Session {session_id} not found (no data)")
                return None
            
            # Decrypt
            if encryption_method == 'session':
                # Need to get encryption key from somewhere
                # For now, use master key
                decrypted = self.cluster.decrypt_session_data(encrypted_data)
            else:
                decrypted = self.cluster.decrypt_session_data(encrypted_data)
            
            # Decompress
            decompressed = self.cluster.decompress_data(decrypted, compression_method)
            
            # Deserialize
            session_dict = msgpack.unpackb(decompressed, raw=False)
            
            # Reconstruct session object
            session = CognitiveSession(
                session_id=session_dict['session_id'],
                user_anonymous_id=session_dict['user_anonymous_id'],
                session_type=SessionType(session_dict['session_type']),
                status=SessionStatus(session_dict['status']),
                biometric_data=session_dict.get('biometric_data', []),
                intent_history=session_dict.get('intent_history', []),
                cognitive_states=session_dict.get('cognitive_states', []),
                pattern_clusters=session_dict.get('pattern_clusters', []),
                ttl_seconds=session_dict.get('ttl_seconds', 3600),
                encryption_key=session_dict.get('encryption_key')
            )
            
            # Reconstruct metadata
            meta_dict = session_dict.get('metadata', {})
            session.metadata = SessionMetadata(**meta_dict)
            
            # Update access info if requested
            if update_access:
                session.metadata.last_accessed = time.time()
                session.metadata.access_count += 1
                
                # Async update in background
                asyncio.create_task(self._update_access_time(session_id))
            
            # Update cache
            if len(self.session_cache) >= self.cache_max_size:
                # Remove oldest (based on last accessed)
                oldest_key = min(
                    self.session_cache.keys(),
                    key=lambda k: self.session_cache[k].metadata.last_accessed
                )
                del self.session_cache[oldest_key]
            
            self.session_cache[session_id] = session
            
            # Update metrics
            latency = time.time() - start_time
            REDIS_OPERATION_LATENCY.labels(
                operation='get_session',
                shard=session.metadata.shard_id
            ).observe(latency)
            
            return session
            
        except Exception as e:
            self.logger.error(f"Failed to get session {session_id}: {e}")
            return None
    
    async def _update_access_time(self, session_id: str):
        """Update last accessed time asynchronously"""
        try:
            meta_key = self._get_metadata_key(session_id)
            redis_client = self.cluster.get_session_shard(session_id)
            
            # Update metadata
            meta_data = redis_client.get(meta_key)
            if meta_data:
                meta_dict = msgpack.unpackb(meta_data, raw=False)
                meta_dict['last_accessed'] = time.time()
                meta_dict['access_count'] = meta_dict.get('access_count', 0) + 1
                
                # Update TTL
                redis_client.set(
                    meta_key,
                    msgpack.packb(meta_dict, use_bin_type=True),
                    ex=meta_dict.get('ttl', 3600)
                )
        except Exception as e:
            self.logger.warning(f"Failed to update access time for {session_id}: {e}")
    
    def update_session(self, session: CognitiveSession) -> bool:
        """Update an existing session"""
        start_time = time.time()
        
        # Acquire lock to prevent concurrent modifications
        lock_acquired = self.acquire_lock(session.session_id)
        if not lock_acquired:
            self.logger.warning(f"Failed to acquire lock for session {session.session_id}")
            return False
        
        try:
            # Delete old session
            self.delete_session(session.session_id, skip_lock=True)
            
            # Create new session
            result = self.create_session(session)
            
            if result:
                SESSION_UPDATES.inc()
                
                # Update metrics
                latency = time.time() - start_time
                REDIS_OPERATION_LATENCY.labels(
                    operation='update_session',
                    shard=session.metadata.shard_id
                ).observe(latency)
            
            return result
            
        finally:
            # Release lock
            self.release_lock(session.session_id, str(uuid.uuid4()))
    
    def delete_session(self, session_id: str, skip_lock: bool = False) -> bool:
        """Delete a session"""
        start_time = time.time()
        
        if not skip_lock:
            lock_acquired = self.acquire_lock(session_id)
            if not lock_acquired:
                self.logger.warning(f"Failed to acquire lock for session {session_id}")
                return False
        
        session_key = self._get_session_key(session_id)
        meta_key = self._get_metadata_key(session_id)
        
        redis_client = self.cluster.get_session_shard(session_id)
        
        try:
            # Get metadata to update metrics
            meta_data = redis_client.get(meta_key)
            if meta_data:
                meta_dict = msgpack.unpackb(meta_data, raw=False)
                data_size = meta_dict.get('data_size', 0)
                SESSION_MEMORY_USAGE.dec(data_size)
            
            # Delete session and metadata
            pipeline = redis_client.pipeline()
            pipeline.delete(session_key)
            pipeline.delete(meta_key)
            
            # Remove from indexes
            self._remove_from_indexes(session_id, pipeline)
            
            pipeline.execute()
            
            # Remove from cache
            if session_id in self.session_cache:
                del self.session_cache[session_id]
            
            # Update metrics
            latency = time.time() - start_time
            REDIS_OPERATION_LATENCY.labels(
                operation='delete_session',
                shard=getattr(redis_client, 'shard_id', 'unknown')
            ).observe(latency)
            
            SESSION_DELETES.inc()
            ACTIVE_SESSIONS.dec()
            
            self.logger.info(f"Deleted session {session_id}")
            
            return True
            
        except Exception as e:
            self.logger.error(f"Failed to delete session {session_id}: {e}")
            return False
            
        finally:
            if not skip_lock:
                self.release_lock(session_id, str(uuid.uuid4()))
    
    def _update_indexes(self, session: CognitiveSession, pipeline):
        """Update Redis indexes for fast searching"""
        # Index by user
        user_index_key = f"{self.INDEX_PREFIX}user:{session.user_anonymous_id}"
        pipeline.sadd(user_index_key, session.session_id)
        pipeline.expire(user_index_key, session.ttl_seconds)
        
        # Index by session type
        type_index_key = f"{self.INDEX_PREFIX}type:{session.session_type.value}"
        pipeline.sadd(type_index_key, session.session_id)
        pipeline.expire(type_index_key, session.ttl_seconds)
        
        # Index by status
        status_index_key = f"{self.INDEX_PREFIX}status:{session.status.value}"
        pipeline.sadd(status_index_key, session.session_id)
        pipeline.expire(status_index_key, session.ttl_seconds)
        
        # Index by creation time (sorted set)
        time_index_key = f"{self.INDEX_PREFIX}created_at"
        pipeline.zadd(time_index_key, {session.session_id: session.metadata.created_at})
        
        # Trim old entries (keep last 10000)
        pipeline.zremrangebyrank(time_index_key, 0, -10001)
    
    def _remove_from_indexes(self, session_id: str, pipeline):
        """Remove session from all indexes"""
        # We need metadata to know which indexes to remove
        meta_key = self._get_metadata_key(session_id)
        meta_data = pipeline.get(meta_key)
        
        # Execute to get metadata
        results = pipeline.execute()
        meta_data = results[0]
        
        if meta_data:
            meta_dict = msgpack.unpackb(meta_data, raw=False)
            
            # Remove from user index
            user_index_key = f"{self.INDEX_PREFIX}user:{meta_dict['user_id']}"
            pipeline.srem(user_index_key, session_id)
            
            # Remove from type index
            type_index_key = f"{self.INDEX_PREFIX}type:{meta_dict['session_type']}"
            pipeline.srem(type_index_key, session_id)
            
            # Remove from status index
            status_index_key = f"{self.INDEX_PREFIX}status:{meta_dict['status']}"
            pipeline.srem(status_index_key, session_id)
            
            # Remove from time index
            time_index_key = f"{self.INDEX_PREFIX}created_at"
            pipeline.zrem(time_index_key, session_id)
    
    def find_sessions(self, 
                     user_id: Optional[str] = None,
                     session_type: Optional[SessionType] = None,
                     status: Optional[SessionStatus] = None,
                     min_created: Optional[float] = None,
                     max_created: Optional[float] = None,
                     limit: int = 100) -> List[CognitiveSession]:
        """Find sessions matching criteria"""
        try:
            # Determine which indexes to intersect
            index_keys = []
            
            if user_id:
                index_keys.append(f"{self.INDEX_PREFIX}user:{user_id}")
            
            if session_type:
                index_keys.append(f"{self.INDEX_PREFIX}type:{session_type.value}")
            
            if status:
                index_keys.append(f"{self.INDEX_PREFIX}status:{status.value}")
            
            # Get candidate session IDs
            if index_keys:
                # Use first shard for intersection (all indexes should be on same shard for user)
                redis_client = self.cluster.get_session_shard(user_id or list(index_keys)[0])
                
                if len(index_keys) == 1:
                    session_ids = redis_client.smembers(index_keys[0])
                else:
                    # Intersect multiple sets
                    session_ids = redis_client.sinter(*index_keys)
            else:
                # No filters, get from time index
                time_index_key = f"{self.INDEX_PREFIX}created_at"
                redis_client = self.cluster.primary_cluster
                
                if min_created or max_created:
                    # Get range from sorted set
                    min_score = min_created if min_created else '-inf'
                    max_score = max_created if max_created else '+inf'
                    session_ids = redis_client.zrangebyscore(
                        time_index_key,
                        min_score,
                        max_score,
                        0, limit
                    )
                else:
                    # Get latest
                    session_ids = redis_client.zrevrange(time_index_key, 0, limit - 1)
            
            # Convert to list and limit
            session_ids = list(session_ids)[:limit]
            
            # Load sessions
            sessions = []
            for session_id in session_ids:
                session = self.get_session(session_id.decode() if isinstance(session_id, bytes) else session_id,
                                          update_access=False)
                if session:
                    sessions.append(session)
            
            return sessions
            
        except Exception as e:
            self.logger.error(f"Failed to find sessions: {e}")
            return []
    
    def migrate_session(self, session_id: str, target_shard_id: str) -> bool:
        """Migrate session to different shard"""
        try:
            # Get session
            session = self.get_session(session_id, update_access=False)
            if not session:
                return False
            
            # Delete from current shard
            self.delete_session(session_id, skip_lock=True)
            
            # Update metadata with new shard
            session.metadata.shard_id = target_shard_id
            session.status = SessionStatus.MIGRATING
            
            # Create on target shard
            # Note: In production, you'd need to ensure the target Redis client
            # For now, we'll just recreate on current cluster
            
            result = self.create_session(session)
            
            if result:
                session.status = SessionStatus.ACTIVE
                self.update_session(session)
            
            return result
            
        except Exception as e:
            self.logger.error(f"Failed to migrate session {session_id}: {e}")
            return False
    
    def cleanup_expired_sessions(self, batch_size: int = 100) -> int:
        """Clean up expired sessions"""
        try:
            redis_client = self.cluster.primary_cluster
            time_index_key = f"{self.INDEX_PREFIX}created_at"
            
            # Get expired sessions (older than 24 hours)
            cutoff = time.time() - 86400
            expired_ids = redis_client.zrangebyscore(time_index_key, 0, cutoff, 0, batch_size)
            
            deleted_count = 0
            for session_id in expired_ids:
                if self.delete_session(session_id.decode() if isinstance(session_id, bytes) else session_id):
                    deleted_count += 1
                    SESSION_EXPIRATIONS.inc()
            
            self.logger.info(f"Cleaned up {deleted_count} expired sessions")
            return deleted_count
            
        except Exception as e:
            self.logger.error(f"Failed to cleanup expired sessions: {e}")
            return 0

# ===== FACTORY AND EXPORTS =====
def create_session_store(config: Dict[str, Any]) -> SessionStore:
    """Factory function to create session store"""
    cluster_manager = RedisClusterManager(config)
    return SessionStore(cluster_manager)

# ===== MAIN (for testing) =====
if __name__ == "__main__":
    import sys
    import os
    
    # Configure logging
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
    )
    
    # Test configuration
    test_config = {
        'redis_clusters': [
            {
                'name': 'primary',
                'role': 'primary',
                'nodes': [
                    {'host': 'localhost', 'port': 7000, 'primary': True},
                    {'host': 'localhost', 'port': 7001, 'primary': False}
                ],
                'max_connections': 10
            }
        ],
        'encryption_key': Fernet.generate_key()
    }
    
    try:
        store = create_session_store(test_config)
        
        # Create test session
        session = CognitiveSession(
            session_id="test-session-123",
            user_anonymous_id="user-abc",
            session_type=SessionType.COGNITIVE_EXPLORATION,
            status=SessionStatus.ACTIVE,
            ttl_seconds=300
        )
        
        # Test CRUD operations
        print("Creating session...")
        if store.create_session(session):
            print("✓ Session created")
        
        print("Retrieving session...")
        retrieved = store.get_session("test-session-123")
        if retrieved:
            print(f"✓ Session retrieved: {retrieved.session_type}")
        
        print("Finding sessions...")
        sessions = store.find_sessions(user_id="user-abc")
        print(f"✓ Found {len(sessions)} sessions")
        
        print("Cleaning up...")
        deleted = store.delete_session("test-session-123")
        if deleted:
            print("✓ Session deleted")
        
        print("Cleanup expired sessions...")
        cleaned = store.cleanup_expired_sessions()
        print(f"✓ Cleaned {cleaned} expired sessions")
        
    except Exception as e:
        print(f"Error: {e}")
        sys.exit(1)