#!/usr/bin/env python3
"""
EIDOLON Cache Manager
Intelligent caching system for neural models, embeddings, and processed data
"""

import json
import logging
import time
import hashlib
import pickle
from typing import Dict, Any, Optional, List, Tuple, Union, Callable
from dataclasses import dataclass, asdict
from datetime import datetime, timedelta
from enum import Enum
from functools import wraps, lru_cache
import asyncio
import threading

import redis
from redis.cluster import RedisCluster
import numpy as np
import msgpack
from cryptography.fernet import Fernet
import zstandard as zstd
import xxhash
from prometheus_client import Counter, Histogram, Gauge, Summary
import torch
import faiss

# ===== METRICS =====
CACHE_HITS = Counter('eidolon_cache_hits', 'Number of cache hits', ['cache_layer', 'cache_type'])
CACHE_MISSES = Counter('eidolon_cache_misses', 'Number of cache misses', ['cache_layer', 'cache_type'])
CACHE_EVICTIONS = Counter('eidolon_cache_evictions', 'Number of cache evictions', ['eviction_reason'])
CACHE_SIZE = Gauge('eidolon_cache_size_bytes', 'Cache size in bytes', ['cache_layer'])
CACHE_ENTRIES = Gauge('eidolon_cache_entries', 'Number of cache entries', ['cache_layer'])
CACHE_LATENCY = Histogram('eidolon_cache_latency_seconds', 'Cache operation latency', ['operation'])
MODEL_LOAD_LATENCY = Histogram('eidolon_model_load_seconds', 'Model loading latency', ['model_type'])

# ===== CACHE MODELS =====
class CacheType(str, Enum):
    """Types of cache entries"""
    NEURAL_MODEL = "neural_model"
    EMBEDDING = "embedding"
    FEATURE_VECTOR = "feature_vector"
    INTENT_PATTERN = "intent_pattern"
    COGNITIVE_STATE = "cognitive_state"
    COLLECTIVE_PATTERN = "collective_pattern"
    PREPROCESSED_DATA = "preprocessed_data"
    MODEL_PARAMS = "model_params"

class CachePolicy(str, Enum):
    """Cache eviction policies"""
    LRU = "lru"  # Least Recently Used
    LFU = "lfu"  # Least Frequently Used
    ARC = "arc"  # Adaptive Replacement Cache
    MRU = "mru"  # Most Recently Used
    RANDOM = "random"
    TTL = "ttl"  # Time To Live

class CacheLayer(str, Enum):
    """Cache layers in hierarchy"""
    L1 = "l1"  # In-memory, per-process
    L2 = "l2"  # Shared memory (Redis)
    L3 = "l3"  # Disk/SSD (fallback)

class CompressionLevel(str, Enum):
    """Compression levels for cache entries"""
    NONE = "none"
    FAST = "fast"
    DEFAULT = "default"
    HIGH = "high"
    MAX = "max"

@dataclass
class CacheEntry:
    """Cache entry metadata"""
    key: str
    value_hash: str
    cache_type: CacheType
    size_bytes: int
    created_at: float
    last_accessed: float
    access_count: int
    ttl_seconds: Optional[int]
    compression: CompressionLevel
    priority: int  # Higher priority = less likely to be evicted
    version: str
    dependencies: List[str]  # Other cache keys this depends on
    
    def is_expired(self) -> bool:
        """Check if entry is expired"""
        if self.ttl_seconds is None:
            return False
        return time.time() - self.created_at > self.ttl_seconds
    
    def should_evict(self, max_age: Optional[float] = None) -> bool:
        """Check if entry should be evicted"""
        if self.is_expired():
            return True
        
        if max_age and (time.time() - self.last_accessed) > max_age:
            return True
        
        return False

@dataclass
class CacheStats:
    """Cache statistics"""
    hits: int
    misses: int
    evictions: int
    total_size_bytes: int
    entry_count: int
    hit_ratio: float
    avg_load_time_ms: float
    memory_usage_percent: float
    timestamp: float

# ===== INTELLIGENT CACHE MANAGER =====
class IntelligentCacheManager:
    """Multi-layer intelligent cache with predictive prefetching"""
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.logger = logging.getLogger(f"{__name__}.cache")
        
        # Redis cluster connection
        self.redis_cluster = None
        self._init_redis()
        
        # In-memory L1 cache (LRU)
        self.l1_cache = {}
        self.l1_order = []  # For LRU tracking
        self.l1_max_size = config.get('l1_max_size_mb', 100) * 1024 * 1024
        self.l1_current_size = 0
        
        # Cache policies
        self.policy = CachePolicy(config.get('cache_policy', 'lru'))
        self.compression_enabled = config.get('compression', True)
        
        # Compression
        if self.compression_enabled:
            self.compressor = zstd.ZstdCompressor(level=3)
            self.decompressor = zstd.ZstdDecompressor()
        
        # Encryption
        self.encryption_enabled = config.get('encryption', True)
        if self.encryption_enabled:
            self.cipher = Fernet(config.get('encryption_key', Fernet.generate_key()))
        
        # Statistics
        self.stats = {
            'hits': {'l1': 0, 'l2': 0},
            'misses': {'l1': 0, 'l2': 0},
            'evictions': 0,
            'prefetches': 0
        }
        
        # Predictive prefetching model
        self.access_patterns = {}
        self.prefetch_threshold = config.get('prefetch_threshold', 0.7)
        
        # Cleanup thread
        self.cleanup_thread = threading.Thread(target=self._cleanup_loop, daemon=True)
        self.cleanup_thread.start()
        
        # Metrics updater
        self._start_metrics_updater()
        
        self.logger.info(f"Intelligent Cache Manager initialized (policy: {self.policy})")
    
    def _init_redis(self):
        """Initialize Redis cluster connection"""
        try:
            redis_config = self.config.get('redis', {})
            
            if not redis_config:
                self.logger.warning("No Redis configuration, using in-memory only")
                return
            
            startup_nodes = [
                {'host': node['host'], 'port': node['port']}
                for node in redis_config.get('nodes', [])
            ]
            
            self.redis_cluster = RedisCluster(
                startup_nodes=startup_nodes,
                decode_responses=False,
                skip_full_coverage_check=True,
                socket_keepalive=True,
                retry_on_timeout=True,
                max_connections=redis_config.get('max_connections', 20)
            )
            
            # Test connection
            self.redis_cluster.ping()
            self.logger.info("Redis cluster connected for L2 cache")
            
        except Exception as e:
            self.logger.error(f"Failed to connect to Redis: {e}")
            self.redis_cluster = None
    
    def _start_metrics_updater(self):
        """Start periodic metrics update"""
        async def update_metrics():
            while True:
                try:
                    # Update L1 cache metrics
                    CACHE_SIZE.labels(cache_layer='l1').set(self.l1_current_size)
                    CACHE_ENTRIES.labels(cache_layer='l1').set(len(self.l1_cache))
                    
                    # Update L2 cache metrics if Redis is available
                    if self.redis_cluster:
                        try:
                            info = self.redis_cluster.info('memory')
                            used_memory = info.get('used_memory', 0)
                            CACHE_SIZE.labels(cache_layer='l2').set(used_memory)
                            
                            # Count keys with cache prefix
                            keys = self.redis_cluster.keys('cache:*')
                            CACHE_ENTRIES.labels(cache_layer='l2').set(len(keys))
                        except Exception as e:
                            self.logger.warning(f"Failed to get Redis metrics: {e}")
                    
                    await asyncio.sleep(30)
                    
                except Exception as e:
                    self.logger.error(f"Metrics update error: {e}")
                    await asyncio.sleep(60)
        
        asyncio.create_task(update_metrics())
    
    def _cleanup_loop(self):
        """Background cleanup thread"""
        while True:
            try:
                # Clean expired entries from L1 cache
                self._cleanup_expired_l1()
                
                # Clean expired entries from L2 cache (Redis)
                if self.redis_cluster:
                    self._cleanup_expired_l2()
                
                # Adjust cache size if needed
                self._enforce_cache_limits()
                
                time.sleep(60)  # Run every minute
                
            except Exception as e:
                self.logger.error(f"Cleanup loop error: {e}")
                time.sleep(300)  # Wait longer on error
    
    def _cleanup_expired_l1(self):
        """Remove expired entries from L1 cache"""
        expired_keys = []
        
        for key, entry in list(self.l1_cache.items()):
            if isinstance(entry, tuple) and len(entry) == 2:
                cache_entry, value = entry
                if cache_entry.is_expired():
                    expired_keys.append(key)
        
        for key in expired_keys:
            self._evict_from_l1(key, reason="expired")
    
    def _cleanup_expired_l2(self):
        """Remove expired entries from L2 cache (Redis)"""
        try:
            # Redis handles TTL automatically
            # We just need to clean up metadata
            pattern = "cache_meta:*"
            keys = self.redis_cluster.scan_iter(match=pattern, count=1000)
            
            for key in keys:
                meta_data = self.redis_cluster.get(key)
                if meta_data:
                    entry = pickle.loads(meta_data)
                    if entry.is_expired():
                        # Delete both data and metadata
                        data_key = key.replace('cache_meta:', 'cache:')
                        self.redis_cluster.delete(data_key)
                        self.redis_cluster.delete(key)
                        CACHE_EVICTIONS.labels(eviction_reason="expired").inc()
                        
        except Exception as e:
            self.logger.warning(f"L2 cleanup error: {e}")
    
    def _enforce_cache_limits(self):
        """Enforce cache size limits using configured policy"""
        if self.l1_current_size <= self.l1_max_size:
            return
        
        # Need to evict entries
        excess_bytes = self.l1_current_size - self.l1_max_size
        
        if self.policy == CachePolicy.LRU:
            self._evict_lru(excess_bytes)
        elif self.policy == CachePolicy.LFU:
            self._evict_lfu(excess_bytes)
        elif self.policy == CachePolicy.RANDOM:
            self._evict_random(excess_bytes)
    
    def _evict_lru(self, target_bytes: int):
        """Evict Least Recently Used entries"""
        evicted_bytes = 0
        
        while self.l1_order and evicted_bytes < target_bytes:
            key = self.l1_order.pop(0)  # Get oldest
            if key in self.l1_cache:
                entry, value = self.l1_cache[key]
                evicted_bytes += entry.size_bytes
                del self.l1_cache[key]
                CACHE_EVICTIONS.labels(eviction_reason="lru").inc()
                self.logger.debug(f"Evicted LRU entry: {key} ({entry.size_bytes} bytes)")
    
    def _evict_lfu(self, target_bytes: int):
        """Evict Least Frequently Used entries"""
        # Sort by access count
        sorted_entries = sorted(
            self.l1_cache.items(),
            key=lambda x: x[1][0].access_count if isinstance(x[1], tuple) else 0
        )
        
        evicted_bytes = 0
        for key, cache_data in sorted_entries:
            if evicted_bytes >= target_bytes:
                break
            
            if isinstance(cache_data, tuple):
                entry, value = cache_data
                evicted_bytes += entry.size_bytes
                del self.l1_cache[key]
                CACHE_EVICTIONS.labels(eviction_reason="lfu").inc()
                self.logger.debug(f"Evicted LFU entry: {key} ({entry.size_bytes} bytes)")
    
    def _evict_random(self, target_bytes: int):
        """Evict random entries"""
        import random
        
        keys = list(self.l1_cache.keys())
        random.shuffle(keys)
        
        evicted_bytes = 0
        for key in keys:
            if evicted_bytes >= target_bytes:
                break
            
            if key in self.l1_cache:
                entry, value = self.l1_cache[key]
                if isinstance(entry, CacheEntry):
                    evicted_bytes += entry.size_bytes
                    del self.l1_cache[key]
                    CACHE_EVICTIONS.labels(eviction_reason="random").inc()
    
    def _evict_from_l1(self, key: str, reason: str = "manual"):
        """Evict specific key from L1 cache"""
        if key in self.l1_cache:
            entry, value = self.l1_cache[key]
            self.l1_current_size -= entry.size_bytes
            
            # Remove from LRU order
            if key in self.l1_order:
                self.l1_order.remove(key)
            
            del self.l1_cache[key]
            CACHE_EVICTIONS.labels(eviction_reason=reason).inc()
    
    def _generate_cache_key(self, 
                          cache_type: CacheType, 
                          identifier: str, 
                          version: str = "v1") -> str:
        """Generate deterministic cache key"""
        key_string = f"{cache_type.value}:{identifier}:{version}"
        
        # Use xxHash for fast hashing
        hash_obj = xxhash.xxh64(key_string)
        return f"cache:{hash_obj.hexdigest()}"
    
    def _generate_meta_key(self, cache_key: str) -> str:
        """Generate metadata key from cache key"""
        return cache_key.replace('cache:', 'cache_meta:')
    
    def _serialize_value(self, value: Any, compression: CompressionLevel) -> Tuple[bytes, CompressionLevel]:
        """Serialize and compress cache value"""
        start_time = time.time()
        
        # Serialize based on type
        if isinstance(value, np.ndarray):
            serialized = value.tobytes()
        elif isinstance(value, torch.Tensor):
            serialized = pickle.dumps(value.cpu())
        elif isinstance(value, faiss.Index):
            # FAISS indexes need special handling
            serialized = faiss.serialize_index(value)
        else:
            serialized = pickle.dumps(value)
        
        # Compress if enabled
        if self.compression_enabled and compression != CompressionLevel.NONE:
            try:
                if compression == CompressionLevel.FAST:
                    compressed = self.compressor.compress(serialized, level=1)
                elif compression == CompressionLevel.HIGH:
                    compressed = self.compressor.compress(serialized, level=10)
                elif compression == CompressionLevel.MAX:
                    compressed = self.compressor.compress(serialized, level=22)
                else:  # DEFAULT
                    compressed = self.compressor.compress(serialized)
                
                # Only use compression if it actually reduces size
                if len(compressed) < len(serialized) * 0.9:  # At least 10% reduction
                    CACHE_LATENCY.labels(operation='compression').observe(time.time() - start_time)
                    return compressed, compression
            
            except Exception as e:
                self.logger.warning(f"Compression failed: {e}")
        
        CACHE_LATENCY.labels(operation='serialization').observe(time.time() - start_time)
        return serialized, CompressionLevel.NONE
    
    def _deserialize_value(self, 
                          data: bytes, 
                          original_type: CacheType,
                          compression: CompressionLevel) -> Any:
        """Deserialize and decompress cache value"""
        start_time = time.time()
        
        # Decompress if needed
        if compression != CompressionLevel.NONE and self.compression_enabled:
            try:
                data = self.decompressor.decompress(data)
            except Exception as e:
                self.logger.error(f"Decompression failed: {e}")
                raise
        
        # Deserialize based on expected type
        if original_type == CacheType.EMBEDDING or original_type == CacheType.FEATURE_VECTOR:
            # Assume numpy array
            value = np.frombuffer(data, dtype=np.float32)
        elif original_type == CacheType.NEURAL_MODEL:
            # PyTorch model
            value = pickle.loads(data)
        elif original_type == CacheType.MODEL_PARAMS:
            # Model parameters
            value = pickle.loads(data)
        else:
            # Generic pickle
            value = pickle.loads(data)
        
        CACHE_LATENCY.labels(operation='deserialization').observe(time.time() - start_time)
        return value
    
    def _update_access_pattern(self, key: str, cache_type: CacheType):
        """Update access patterns for predictive prefetching"""
        if key not in self.access_patterns:
            self.access_patterns[key] = {
                'access_times': [],
                'cache_type': cache_type,
                'last_accessed': time.time()
            }
        
        pattern = self.access_patterns[key]
        pattern['access_times'].append(time.time())
        pattern['last_accessed'] = time.time()
        
        # Keep only last 100 accesses
        if len(pattern['access_times']) > 100:
            pattern['access_times'] = pattern['access_times'][-100:]
    
    def _predict_next_access(self, key: str) -> List[str]:
        """Predict which keys will be accessed next"""
        # Simple implementation: return keys of same type accessed around same time
        current_type = self.access_patterns.get(key, {}).get('cache_type')
        
        if not current_type:
            return []
        
        # Find keys of same type accessed within 5 minutes of this key
        predicted = []
        current_time = time.time()
        
        for other_key, pattern in self.access_patterns.items():
            if other_key == key:
                continue
            
            if pattern['cache_type'] == current_type:
                time_diff = abs(current_time - pattern['last_accessed'])
                if time_diff < 300:  # 5 minutes
                    predicted.append(other_key)
        
        return predicted
    
    def get(self, 
           cache_type: CacheType,
           identifier: str,
           version: str = "v1",
           ttl_seconds: Optional[int] = None,
           priority: int = 1) -> Optional[Any]:
        """Get value from cache (tries L1, then L2)"""
        start_time = time.time()
        cache_key = self._generate_cache_key(cache_type, identifier, version)
        
        # Track access pattern
        self._update_access_pattern(cache_key, cache_type)
        
        # Try L1 cache first
        if cache_key in self.l1_cache:
            entry, value = self.l1_cache[cache_key]
            
            # Check if expired
            if entry.is_expired():
                self._evict_from_l1(cache_key, reason="expired")
            else:
                # Update LRU order
                if cache_key in self.l1_order:
                    self.l1_order.remove(cache_key)
                self.l1_order.append(cache_key)
                
                # Update entry metadata
                entry.last_accessed = time.time()
                entry.access_count += 1
                
                CACHE_HITS.labels(cache_layer='l1', cache_type=cache_type.value).inc()
                self.stats['hits']['l1'] += 1
                CACHE_LATENCY.labels(operation='get_l1').observe(time.time() - start_time)
                
                # Trigger prefetching
                self._prefetch_related(cache_key)
                
                return value
        
        CACHE_MISSES.labels(cache_layer='l1', cache_type=cache_type.value).inc()
        self.stats['misses']['l1'] += 1
        
        # Try L2 cache (Redis)
        if self.redis_cluster:
            l2_start = time.time()
            try:
                # Get metadata first
                meta_key = self._generate_meta_key(cache_key)
                meta_data = self.redis_cluster.get(meta_key)
                
                if meta_data:
                    entry = pickle.loads(meta_data)
                    
                    if entry.is_expired():
                        # Clean up expired entry
                        self.redis_cluster.delete(cache_key)
                        self.redis_cluster.delete(meta_key)
                    else:
                        # Get actual data
                        encrypted_data = self.redis_cluster.get(cache_key)
                        
                        if encrypted_data:
                            # Decrypt if enabled
                            if self.encryption_enabled:
                                data = self.cipher.decrypt(encrypted_data)
                            else:
                                data = encrypted_data
                            
                            # Deserialize
                            value = self._deserialize_value(data, cache_type, entry.compression)
                            
                            # Update metadata
                            entry.last_accessed = time.time()
                            entry.access_count += 1
                            self.redis_cluster.set(
                                meta_key,
                                pickle.dumps(entry),
                                ex=entry.ttl_seconds or 3600
                            )
                            
                            # Store in L1 cache for future access
                            self._set_l1(cache_key, entry, value)
                            
                            CACHE_HITS.labels(cache_layer='l2', cache_type=cache_type.value).inc()
                            self.stats['hits']['l2'] += 1
                            CACHE_LATENCY.labels(operation='get_l2').observe(time.time() - l2_start)
                            CACHE_LATENCY.labels(operation='get_total').observe(time.time() - start_time)
                            
                            # Trigger prefetching
                            self._prefetch_related(cache_key)
                            
                            return value
                
                CACHE_MISSES.labels(cache_layer='l2', cache_type=cache_type.value).inc()
                self.stats['misses']['l2'] += 1
                
            except Exception as e:
                self.logger.error(f"L2 cache get error: {e}")
                CACHE_MISSES.labels(cache_layer='l2', cache_type=cache_type.value).inc()
        
        CACHE_LATENCY.labels(operation='get_total').observe(time.time() - start_time)
        return None
    
    def _set_l1(self, key: str, entry: CacheEntry, value: Any):
        """Set value in L1 cache"""
        # Check if we need to make space
        if self.l1_current_size + entry.size_bytes > self.l1_max_size:
            self._enforce_cache_limits()
        
        # Add to cache
        self.l1_cache[key] = (entry, value)
        self.l1_current_size += entry.size_bytes
        
        # Update LRU order
        if key in self.l1_order:
            self.l1_order.remove(key)
        self.l1_order.append(key)
    
    def set(self, 
           cache_type: CacheType,
           identifier: str,
           value: Any,
           version: str = "v1",
           ttl_seconds: Optional[int] = None,
           compression: CompressionLevel = CompressionLevel.DEFAULT,
           priority: int = 1,
           dependencies: Optional[List[str]] = None) -> bool:
        """Set value in cache (both L1 and L2)"""
        start_time = time.time()
        cache_key = self._generate_cache_key(cache_type, identifier, version)
        
        # Serialize and compress
        serialized, actual_compression = self._serialize_value(value, compression)
        
        # Calculate hash for integrity checking
        value_hash = hashlib.sha256(serialized).hexdigest()
        
        # Create cache entry
        entry = CacheEntry(
            key=cache_key,
            value_hash=value_hash,
            cache_type=cache_type,
            size_bytes=len(serialized),
            created_at=time.time(),
            last_accessed=time.time(),
            access_count=0,
            ttl_seconds=ttl_seconds,
            compression=actual_compression,
            priority=priority,
            version=version,
            dependencies=dependencies or []
        )
        
        # Store in L1 cache
        self._set_l1(cache_key, entry, value)
        
        # Store in L2 cache (Redis) if available
        if self.redis_cluster:
            try:
                # Encrypt if enabled
                if self.encryption_enabled:
                    data_to_store = self.cipher.encrypt(serialized)
                else:
                    data_to_store = serialized
                
                # Store data
                self.redis_cluster.set(
                    cache_key,
                    data_to_store,
                    ex=ttl_seconds
                )
                
                # Store metadata
                meta_key = self._generate_meta_key(cache_key)
                self.redis_cluster.set(
                    meta_key,
                    pickle.dumps(entry),
                    ex=ttl_seconds
                )
                
            except Exception as e:
                self.logger.error(f"Failed to store in L2 cache: {e}")
        
        CACHE_LATENCY.labels(operation='set').observe(time.time() - start_time)
        return True
    
    def _prefetch_related(self, key: str):
        """Prefetch related cache entries based on access patterns"""
        related_keys = self._predict_next_access(key)
        
        for related_key in related_keys[:3]:  # Prefetch up to 3 related keys
            # Extract info from key
            parts = related_key.split(':')
            if len(parts) >= 3:
                cache_type_str = parts[0].replace('cache_', '')
                identifier = parts[1]
                
                try:
                    cache_type = CacheType(cache_type_str)
                    
                    # Async prefetch
                    asyncio.create_task(self._async_prefetch(cache_type, identifier))
                    self.stats['prefetches'] += 1
                    
                except ValueError:
                    pass  # Invalid cache type
    
    async def _async_prefetch(self, cache_type: CacheType, identifier: str):
        """Asynchronously prefetch a cache entry"""
        try:
            # Just trigger a get to load into L1 cache
            self.get(cache_type, identifier, version="v1")
        except Exception as e:
            self.logger.debug(f"Prefetch failed for {identifier}: {e}")
    
    def invalidate(self, 
                  cache_type: Optional[CacheType] = None,
                  identifier: Optional[str] = None,
                  version: Optional[str] = None,
                  pattern: Optional[str] = None) -> int:
        """Invalidate cache entries matching criteria"""
        invalidated_count = 0
        
        if pattern:
            # Invalidate by pattern (Redis only)
            if self.redis_cluster:
                try:
                    keys = self.redis_cluster.scan_iter(match=pattern, count=1000)
                    for key in keys:
                        self.redis_cluster.delete(key)
                        invalidated_count += 1
                except Exception as e:
                    self.logger.error(f"Pattern invalidation error: {e}")
        else:
            # Generate key if possible
            if cache_type and identifier:
                cache_key = self._generate_cache_key(cache_type, identifier, version or "v1")
                
                # Invalidate from L1
                if cache_key in self.l1_cache:
                    self._evict_from_l1(cache_key, reason="invalidation")
                    invalidated_count += 1
                
                # Invalidate from L2
                if self.redis_cluster:
                    try:
                        self.redis_cluster.delete(cache_key)
                        meta_key = self._generate_meta_key(cache_key)
                        self.redis_cluster.delete(meta_key)
                        invalidated_count += 1
                    except Exception as e:
                        self.logger.error(f"L2 invalidation error: {e}")
        
        return invalidated_count
    
    def invalidate_dependencies(self, dependencies: List[str]) -> int:
        """Invalidate all cache entries that depend on given keys"""
        invalidated_count = 0
        
        # Check L1 cache
        for key, (entry, value) in list(self.l1_cache.items()):
            if any(dep in entry.dependencies for dep in dependencies):
                self._evict_from_l1(key, reason="dependency_invalidation")
                invalidated_count += 1
        
        # Check L2 cache (would need to scan all entries)
        # This is expensive, so use sparingly
        
        return invalidated_count
    
    def get_stats(self) -> CacheStats:
        """Get cache statistics"""
        total_hits = sum(self.stats['hits'].values())
        total_misses = sum(self.stats['misses'].values())
        total_requests = total_hits + total_misses
        
        hit_ratio = total_hits / total_requests if total_requests > 0 else 0
        
        return CacheStats(
            hits=total_hits,
            misses=total_misses,
            evictions=self.stats['evictions'],
            total_size_bytes=self.l1_current_size,
            entry_count=len(self.l1_cache),
            hit_ratio=hit_ratio,
            avg_load_time_ms=0,  # Would need to track
            memory_usage_percent=(self.l1_current_size / self.l1_max_size) * 100,
            timestamp=time.time()
        )
    
    def cache_decorator(self, 
                       cache_type: CacheType,
                       ttl_seconds: Optional[int] = None,
                       compression: CompressionLevel = CompressionLevel.DEFAULT):
        """Decorator for automatic function result caching"""
        def decorator(func):
            @wraps(func)
            def wrapper(*args, **kwargs):
                # Generate cache key from function name and arguments
                key_parts = [func.__module__, func.__name__]
                key_parts.extend(str(arg) for arg in args)
                key_parts.extend(f"{k}={v}" for k, v in sorted(kwargs.items()))
                
                identifier = hashlib.md5(':'.join(key_parts).encode()).hexdigest()
                
                # Try to get from cache
                cached_result = self.get(cache_type, identifier, ttl_seconds=ttl_seconds)
                
                if cached_result is not None:
                    return cached_result
                
                # Compute result
                result = func(*args, **kwargs)
                
                # Store in cache
                self.set(
                    cache_type=cache_type,
                    identifier=identifier,
                    value=result,
                    ttl_seconds=ttl_seconds,
                    compression=compression
                )
                
                return result
            return wrapper
        return decorator

# ===== SPECIALIZED CACHES =====
class ModelCache(IntelligentCacheManager):
    """Specialized cache for neural network models"""
    
    def __init__(self, config: Dict[str, Any]):
        super().__init__(config)
        self.model_registry = {}  # Model metadata registry
        
    def cache_model(self, 
                   model_name: str,
                   model: Any,
                   model_type: str = "pytorch",
                   metadata: Optional[Dict[str, Any]] = None) -> bool:
        """Cache a neural network model"""
        start_time = time.time()
        
        # Store in registry
        self.model_registry[model_name] = {
            'model_type': model_type,
            'cached_at': time.time(),
            'size_bytes': 0,  # Will be updated after serialization
            'metadata': metadata or {},
            'version': '1.0'
        }
        
        # Cache the model
        success = self.set(
            cache_type=CacheType.NEURAL_MODEL,
            identifier=model_name,
            value=model,
            ttl_seconds=86400,  # 24 hours
            compression=CompressionLevel.HIGH,
            priority=10  # High priority for models
        )
        
        MODEL_LOAD_LATENCY.labels(model_type=model_type).observe(time.time() - start_time)
        return success
    
    def load_model(self, model_name: str, device: str = 'cpu') -> Optional[Any]:
        """Load a cached model"""
        model = self.get(
            cache_type=CacheType.NEURAL_MODEL,
            identifier=model_name
        )
        
        if model is not None and hasattr(model, 'to'):
            # Move to specified device if it's a PyTorch model
            model = model.to(device)
        
        return model

class EmbeddingCache(IntelligentCacheManager):
    """Specialized cache for embeddings and feature vectors"""
    
    def __init__(self, config: Dict[str, Any]):
        super().__init__(config)
        self.embedding_dimensions = {}
        self.faiss_index = None
        
    def cache_embedding(self, 
                       key: str,
                       embedding: np.ndarray,
                       metadata: Optional[Dict[str, Any]] = None) -> bool:
        """Cache an embedding vector"""
        # Store dimension info
        self.embedding_dimensions[key] = embedding.shape
        
        # Cache the embedding
        return self.set(
            cache_type=CacheType.EMBEDDING,
            identifier=key,
            value=embedding,
            ttl_seconds=3600,  # 1 hour
            compression=CompressionLevel.FAST,
            priority=5
        )
    
    def get_similar_embeddings(self, 
                              query: np.ndarray, 
                              k: int = 10,
                              threshold: float = 0.7) -> List[Tuple[str, float, np.ndarray]]:
        """Find similar embeddings using FAISS index"""
        if self.faiss_index is None:
            self._build_faiss_index()
        
        if self.faiss_index is None or self.faiss_index.ntotal == 0:
            return []
        
        # Normalize query
        faiss.normalize_L2(query.reshape(1, -1))
        
        # Search
        distances, indices = self.faiss_index.search(query.reshape(1, -1), k)
        
        results = []
        for i in range(len(indices[0])):
            idx = indices[0][i]
            distance = distances[0][i]
            
            if distance < threshold:
                # Get embedding key from index mapping
                embedding_key = self._get_key_by_index(idx)
                if embedding_key:
                    embedding = self.get(
                        cache_type=CacheType.EMBEDDING,
                        identifier=embedding_key
                    )
                    
                    if embedding is not None:
                        similarity = 1.0 - distance
                        results.append((embedding_key, similarity, embedding))
        
        return results
    
    def _build_faiss_index(self):
        """Build FAISS index for similarity search"""
        try:
            # Get all embeddings from cache
            embeddings = []
            keys = []
            
            # This is expensive - in production, maintain index incrementally
            for key in list(self.embedding_dimensions.keys()):
                embedding = self.get(CacheType.EMBEDDING, key)
                if embedding is not None:
                    embeddings.append(embedding)
                    keys.append(key)
            
            if not embeddings:
                return
            
            # Create index
            dimension = embeddings[0].shape[0]
            self.faiss_index = faiss.IndexFlatIP(dimension)
            
            # Add to index
            embedding_matrix = np.vstack(embeddings)
            faiss.normalize_L2(embedding_matrix)
            self.faiss_index.add(embedding_matrix)
            
            # Store key mapping
            self.index_to_key = {i: key for i, key in enumerate(keys)}
            
        except Exception as e:
            self.logger.error(f"Failed to build FAISS index: {e}")
    
    def _get_key_by_index(self, idx: int) -> Optional[str]:
        """Get embedding key by FAISS index"""
        return self.index_to_key.get(idx)

# ===== FACTORY AND EXPORTS =====
def create_cache_manager(config: Dict[str, Any]) -> IntelligentCacheManager:
    """Factory function to create cache manager"""
    cache_type = config.get('cache_type', 'generic')
    
    if cache_type == 'model':
        return ModelCache(config)
    elif cache_type == 'embedding':
        return EmbeddingCache(config)
    else:
        return IntelligentCacheManager(config)

# Example usage
if __name__ == "__main__":
    import numpy as np
    
    # Configure logging
    logging.basicConfig(level=logging.INFO)
    
    # Create cache manager
    config = {
        'cache_policy': 'lru',
        'l1_max_size_mb': 100,
        'compression': True,
        'encryption': False,  # Disable for testing
        'redis': {
            'nodes': [
                {'host': 'localhost', 'port': 6379}
            ]
        }
    }
    
    cache = create_cache_manager(config)
    
    # Test caching
    test_data = np.random.randn(100, 256).astype(np.float32)
    
    print("Storing embedding in cache...")
    cache.set(
        cache_type=CacheType.EMBEDDING,
        identifier="test_embedding_123",
        value=test_data,
        ttl_seconds=300
    )
    
    print("Retrieving from cache...")
    retrieved = cache.get(
        cache_type=CacheType.EMBEDDING,
        identifier="test_embedding_123"
    )
    
    if retrieved is not None:
        print(f"✓ Retrieved embedding with shape {retrieved.shape}")
    
    # Test decorator
    @cache.cache_decorator(cache_type=CacheType.PREPROCESSED_DATA, ttl_seconds=60)
    def expensive_computation(x: int) -> int:
        print("Computing...")
        time.sleep(1)
        return x * 2
    
    print("\nTesting cache decorator...")
    result1 = expensive_computation(21)  # Will compute
    result2 = expensive_computation(21)  # Will use cache
    
    print(f"Results: {result1}, {result2}")
    
    # Get stats
    stats = cache.get_stats()
    print(f"\nCache stats: {stats.hits} hits, {stats.misses} misses, {stats.hit_ratio:.2%} hit ratio")