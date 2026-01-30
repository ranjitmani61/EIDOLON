#!/usr/bin/env python3
"""
EIDOLON Redis Cluster Client
High-performance Redis cluster client for real-time biometric caching,
session management, and pub/sub message distribution
"""

import asyncio
import logging
import json
import pickle
import zlib
from typing import Dict, List, Optional, Any, Union, Set
from dataclasses import dataclass
from datetime import timedelta
from enum import Enum
import redis
from redis.cluster import RedisCluster, ClusterNode
from redis import asyncio as aioredis
from redis.exceptions import (
    RedisError,
    ConnectionError,
    TimeoutError,
    ResponseError
)
import msgpack
from prometheus_client import Counter, Histogram, Gauge

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Metrics
REDIS_OPERATIONS = Counter('redis_operations_total', 'Total Redis operations', ['operation', 'status'])
REDIS_LATENCY = Histogram('redis_operation_latency_seconds', 'Redis operation latency', ['operation'])
REDIS_POOL_SIZE = Gauge('redis_connection_pool_size', 'Redis connection pool size')
CACHE_HITS = Counter('redis_cache_hits_total', 'Total cache hits')
CACHE_MISSES = Counter('redis_cache_misses_total', 'Total cache misses')

class SerializationMethod(str, Enum):
    """Data serialization methods"""
    JSON = "json"
    MSGPACK = "msgpack"
    PICKLE = "pickle"

class RedisClusterClient:
    """
    Production Redis Cluster Client for EIDOLON
    Supports: caching, pub/sub, streams, sorted sets, hyperloglog
    """
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.startup_nodes = config.get('startup_nodes', [
            ClusterNode("localhost", 7000),
            ClusterNode("localhost", 7001),
            ClusterNode("localhost", 7002)
        ])
        self.max_connections = config.get('max_connections', 50)
        self.max_connections_per_node = config.get('max_connections_per_node', 50)
        self.socket_timeout = config.get('socket_timeout', 5.0)
        self.socket_keepalive = config.get('socket_keepalive', True)
        self.decode_responses = config.get('decode_responses', False)
        self.serialization = SerializationMethod(config.get('serialization', 'msgpack'))
        
        # Cluster clients
        self.sync_client: Optional[RedisCluster] = None
        self.async_client: Optional[aioredis.RedisCluster] = None
        
        # Pub/Sub
        self.pubsub = None
        self.subscriptions: Set[str] = set()
        
        logger.info(f"RedisClusterClient initialized with {len(self.startup_nodes)} nodes")
    
    async def connect(self):
        """Initialize Redis cluster connections"""
        try:
            # Synchronous client for blocking operations
            self.sync_client = RedisCluster(
                startup_nodes=self.startup_nodes,
                max_connections=self.max_connections,
                max_connections_per_node=self.max_connections_per_node,
                socket_timeout=self.socket_timeout,
                socket_keepalive=self.socket_keepalive,
                decode_responses=self.decode_responses
            )
            
            # Asynchronous client for non-blocking operations
            self.async_client = await aioredis.RedisCluster.from_url(
                f"redis://{self.startup_nodes[0].host}:{self.startup_nodes[0].port}",
                max_connections=self.max_connections,
                decode_responses=self.decode_responses
            )
            
            # Test connection
            await self.async_client.ping()
            
            # Update pool size metric
            REDIS_POOL_SIZE.set(self.max_connections)
            
            logger.info("Redis cluster connected successfully")
            
        except Exception as e:
            logger.error(f"Failed to connect to Redis cluster: {e}")
            raise
    
    async def disconnect(self):
        """Close Redis connections"""
        try:
            if self.async_client:
                await self.async_client.close()
            if self.sync_client:
                self.sync_client.close()
            logger.info("Redis cluster disconnected")
        except Exception as e:
            logger.error(f"Error disconnecting Redis: {e}")
    
    def _serialize(self, data: Any) -> bytes:
        """Serialize data based on configured method"""
        try:
            if self.serialization == SerializationMethod.JSON:
                return json.dumps(data).encode('utf-8')
            elif self.serialization == SerializationMethod.MSGPACK:
                return msgpack.packb(data, use_bin_type=True)
            elif self.serialization == SerializationMethod.PICKLE:
                return pickle.dumps(data)
            else:
                return str(data).encode('utf-8')
        except Exception as e:
            logger.error(f"Serialization error: {e}")
            raise
    
    def _deserialize(self, data: bytes) -> Any:
        """Deserialize data based on configured method"""
        try:
            if self.serialization == SerializationMethod.JSON:
                return json.loads(data.decode('utf-8'))
            elif self.serialization == SerializationMethod.MSGPACK:
                return msgpack.unpackb(data, raw=False)
            elif self.serialization == SerializationMethod.PICKLE:
                return pickle.loads(data)
            else:
                return data.decode('utf-8')
        except Exception as e:
            logger.error(f"Deserialization error: {e}")
            raise
    
    # === CACHING OPERATIONS ===
    
    async def set(self, key: str, value: Any, ttl: Optional[int] = None, compress: bool = False) -> bool:
        """Set key-value with optional TTL and compression"""
        try:
            with REDIS_LATENCY.labels(operation='set').time():
                serialized = self._serialize(value)
                
                if compress:
                    serialized = zlib.compress(serialized)
                
                if ttl:
                    result = await self.async_client.setex(key, ttl, serialized)
                else:
                    result = await self.async_client.set(key, serialized)
                
                REDIS_OPERATIONS.labels(operation='set', status='success').inc()
                return result
        except Exception as e:
            REDIS_OPERATIONS.labels(operation='set', status='error').inc()
            logger.error(f"Redis SET error for key {key}: {e}")
            return False
    
    async def get(self, key: str, decompress: bool = False) -> Optional[Any]:
        """Get value by key with optional decompression"""
        try:
            with REDIS_LATENCY.labels(operation='get').time():
                value = await self.async_client.get(key)
                
                if value is None:
                    CACHE_MISSES.inc()
                    return None
                
                CACHE_HITS.inc()
                
                if decompress:
                    value = zlib.decompress(value)
                
                result = self._deserialize(value)
                REDIS_OPERATIONS.labels(operation='get', status='success').inc()
                return result
        except Exception as e:
            REDIS_OPERATIONS.labels(operation='get', status='error').inc()
            logger.error(f"Redis GET error for key {key}: {e}")
            return None
    
    async def delete(self, *keys: str) -> int:
        """Delete one or more keys"""
        try:
            with REDIS_LATENCY.labels(operation='delete').time():
                result = await self.async_client.delete(*keys)
                REDIS_OPERATIONS.labels(operation='delete', status='success').inc()
                return result
        except Exception as e:
            REDIS_OPERATIONS.labels(operation='delete', status='error').inc()
            logger.error(f"Redis DELETE error: {e}")
            return 0
    
    async def exists(self, *keys: str) -> int:
        """Check if keys exist"""
        try:
            return await self.async_client.exists(*keys)
        except Exception as e:
            logger.error(f"Redis EXISTS error: {e}")
            return 0
    
    async def expire(self, key: str, seconds: int) -> bool:
        """Set expiration on key"""
        try:
            return await self.async_client.expire(key, seconds)
        except Exception as e:
            logger.error(f"Redis EXPIRE error for key {key}: {e}")
            return False
    
    async def ttl(self, key: str) -> int:
        """Get TTL for key"""
        try:
            return await self.async_client.ttl(key)
        except Exception as e:
            logger.error(f"Redis TTL error for key {key}: {e}")
            return -2
    
    # === HASH OPERATIONS (for session data) ===
    
    async def hset(self, name: str, key: str, value: Any) -> int:
        """Set hash field"""
        try:
            serialized = self._serialize(value)
            return await self.async_client.hset(name, key, serialized)
        except Exception as e:
            logger.error(f"Redis HSET error: {e}")
            return 0
    
    async def hget(self, name: str, key: str) -> Optional[Any]:
        """Get hash field"""
        try:
            value = await self.async_client.hget(name, key)
            return self._deserialize(value) if value else None
        except Exception as e:
            logger.error(f"Redis HGET error: {e}")
            return None
    
    async def hgetall(self, name: str) -> Dict[str, Any]:
        """Get all hash fields"""
        try:
            data = await self.async_client.hgetall(name)
            return {k.decode(): self._deserialize(v) for k, v in data.items()}
        except Exception as e:
            logger.error(f"Redis HGETALL error: {e}")
            return {}
    
    async def hdel(self, name: str, *keys: str) -> int:
        """Delete hash fields"""
        try:
            return await self.async_client.hdel(name, *keys)
        except Exception as e:
            logger.error(f"Redis HDEL error: {e}")
            return 0
    
    # === LIST OPERATIONS (for queues) ===
    
    async def lpush(self, name: str, *values: Any) -> int:
        """Push values to list head"""
        try:
            serialized = [self._serialize(v) for v in values]
            return await self.async_client.lpush(name, *serialized)
        except Exception as e:
            logger.error(f"Redis LPUSH error: {e}")
            return 0
    
    async def rpush(self, name: str, *values: Any) -> int:
        """Push values to list tail"""
        try:
            serialized = [self._serialize(v) for v in values]
            return await self.async_client.rpush(name, *serialized)
        except Exception as e:
            logger.error(f"Redis RPUSH error: {e}")
            return 0
    
    async def lpop(self, name: str) -> Optional[Any]:
        """Pop value from list head"""
        try:
            value = await self.async_client.lpop(name)
            return self._deserialize(value) if value else None
        except Exception as e:
            logger.error(f"Redis LPOP error: {e}")
            return None
    
    async def rpop(self, name: str) -> Optional[Any]:
        """Pop value from list tail"""
        try:
            value = await self.async_client.rpop(name)
            return self._deserialize(value) if value else None
        except Exception as e:
            logger.error(f"Redis RPOP error: {e}")
            return None
    
    async def lrange(self, name: str, start: int, end: int) -> List[Any]:
        """Get list range"""
        try:
            values = await self.async_client.lrange(name, start, end)
            return [self._deserialize(v) for v in values]
        except Exception as e:
            logger.error(f"Redis LRANGE error: {e}")
            return []
    
    # === SORTED SET OPERATIONS (for leaderboards, time-series) ===
    
    async def zadd(self, name: str, mapping: Dict[Any, float]) -> int:
        """Add members to sorted set"""
        try:
            serialized_mapping = {self._serialize(k): v for k, v in mapping.items()}
            return await self.async_client.zadd(name, serialized_mapping)
        except Exception as e:
            logger.error(f"Redis ZADD error: {e}")
            return 0
    
    async def zrange(self, name: str, start: int, end: int, withscores: bool = False) -> List:
        """Get sorted set range"""
        try:
            values = await self.async_client.zrange(name, start, end, withscores=withscores)
            if withscores:
                return [(self._deserialize(v), score) for v, score in values]
            return [self._deserialize(v) for v in values]
        except Exception as e:
            logger.error(f"Redis ZRANGE error: {e}")
            return []
    
    async def zrem(self, name: str, *values: Any) -> int:
        """Remove members from sorted set"""
        try:
            serialized = [self._serialize(v) for v in values]
            return await self.async_client.zrem(name, *serialized)
        except Exception as e:
            logger.error(f"Redis ZREM error: {e}")
            return 0
    
    # === PUB/SUB OPERATIONS ===
    
    async def publish(self, channel: str, message: Any) -> int:
        """Publish message to channel"""
        try:
            serialized = self._serialize(message)
            return await self.async_client.publish(channel, serialized)
        except Exception as e:
            logger.error(f"Redis PUBLISH error: {e}")
            return 0
    
    async def subscribe(self, *channels: str):
        """Subscribe to channels"""
        try:
            if not self.pubsub:
                self.pubsub = self.async_client.pubsub()
            
            await self.pubsub.subscribe(*channels)
            self.subscriptions.update(channels)
            logger.info(f"Subscribed to channels: {channels}")
        except Exception as e:
            logger.error(f"Redis SUBSCRIBE error: {e}")
    
    async def unsubscribe(self, *channels: str):
        """Unsubscribe from channels"""
        try:
            if self.pubsub:
                await self.pubsub.unsubscribe(*channels)
                self.subscriptions.difference_update(channels)
                logger.info(f"Unsubscribed from channels: {channels}")
        except Exception as e:
            logger.error(f"Redis UNSUBSCRIBE error: {e}")
    
    async def listen(self):
        """Listen for pub/sub messages"""
        try:
            if not self.pubsub:
                raise RuntimeError("Not subscribed to any channels")
            
            async for message in self.pubsub.listen():
                if message['type'] == 'message':
                    yield {
                        'channel': message['channel'].decode() if isinstance(message['channel'], bytes) else message['channel'],
                        'data': self._deserialize(message['data'])
                    }
        except Exception as e:
            logger.error(f"Redis LISTEN error: {e}")
    
    # === UTILITY OPERATIONS ===
    
    async def ping(self) -> bool:
        """Test connection"""
        try:
            return await self.async_client.ping()
        except Exception as e:
            logger.error(f"Redis PING error: {e}")
            return False
    
    async def flushdb(self):
        """Clear current database (use with caution!)"""
        try:
            return await self.async_client.flushdb()
        except Exception as e:
            logger.error(f"Redis FLUSHDB error: {e}")
            return False
    
    async def info(self, section: str = "all") -> Dict:
        """Get Redis info"""
        try:
            return await self.async_client.info(section)
        except Exception as e:
            logger.error(f"Redis INFO error: {e}")
            return {}
    
    async def get_cluster_info(self) -> Dict:
        """Get cluster topology information"""
        try:
            info = await self.async_client.cluster_info()
            nodes = await self.async_client.cluster_nodes()
            
            return {
                'cluster_state': info.get('cluster_state'),
                'cluster_slots_assigned': info.get('cluster_slots_assigned'),
                'cluster_known_nodes': info.get('cluster_known_nodes'),
                'nodes': nodes
            }
        except Exception as e:
            logger.error(f"Error getting cluster info: {e}")
            return {}

# Example usage
async def main():
    """Example usage of RedisClusterClient"""
    config = {
        'startup_nodes': [
            ClusterNode("localhost", 7000),
            ClusterNode("localhost", 7001),
            ClusterNode("localhost", 7002)
        ],
        'max_connections': 50,
        'serialization': 'msgpack'
    }
    
    client = RedisClusterClient(config)
    await client.connect()
    
    try:
        # Test caching
        await client.set('test:key', {'data': 'value'}, ttl=60)
        result = await client.get('test:key')
        print(f"Cached data: {result}")
        
        # Test pub/sub
        await client.subscribe('test:channel')
        await client.publish('test:channel', {'event': 'test'})
        
        # Get cluster info
        cluster_info = await client.get_cluster_info()
        print(f"Cluster info: {cluster_info}")
        
    finally:
        await client.disconnect()

if __name__ == "__main__":
    asyncio.run(main())
