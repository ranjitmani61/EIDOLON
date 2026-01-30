"""
Data Pipeline Integration Tests for EIDOLON Sovereign Backend.
Tests Redis, Kafka, Elasticsearch integration and data flow.
"""
import pytest
import asyncio
import json
from datetime import datetime, timedelta
from typing import Dict, Any, List
import os
import sys

# Add parent directories to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))

# ============================================================================
# Test Configuration
# ============================================================================

REDIS_URL = os.getenv("TEST_REDIS_URL", "redis://localhost:6379")
KAFKA_BROKERS = os.getenv("TEST_KAFKA_BROKERS", "localhost:9092")
ELASTICSEARCH_URL = os.getenv("TEST_ELASTICSEARCH_URL", "http://localhost:9200")


# ============================================================================
# Mock Classes for Testing Without Real Services
# ============================================================================

class MockRedisClient:
    """Mock Redis client for testing."""
    
    def __init__(self):
        self._store: Dict[str, Any] = {}
        self._expiry: Dict[str, datetime] = {}
        self._pubsub_messages: List[Dict] = []
    
    async def get(self, key: str) -> Any:
        if key in self._expiry:
            if datetime.utcnow() > self._expiry[key]:
                del self._store[key]
                del self._expiry[key]
                return None
        return self._store.get(key)
    
    async def set(self, key: str, value: Any, ex: int = None) -> bool:
        self._store[key] = value
        if ex:
            self._expiry[key] = datetime.utcnow() + timedelta(seconds=ex)
        return True
    
    async def delete(self, key: str) -> int:
        if key in self._store:
            del self._store[key]
            if key in self._expiry:
                del self._expiry[key]
            return 1
        return 0
    
    async def publish(self, channel: str, message: str) -> int:
        self._pubsub_messages.append({"channel": channel, "message": message})
        return 1
    
    async def ping(self) -> bool:
        return True


class MockKafkaProducer:
    """Mock Kafka producer for testing."""
    
    def __init__(self):
        self._messages: List[Dict] = []
    
    async def send_and_wait(self, topic: str, value: bytes, key: bytes = None):
        self._messages.append({
            "topic": topic,
            "value": value,
            "key": key,
            "timestamp": datetime.utcnow()
        })
        return True
    
    async def start(self):
        pass
    
    async def stop(self):
        pass


class MockElasticsearchClient:
    """Mock Elasticsearch client for testing."""
    
    def __init__(self):
        self._indices: Dict[str, List[Dict]] = {}
    
    async def index(self, index: str, document: Dict, id: str = None):
        if index not in self._indices:
            self._indices[index] = []
        doc = {**document, "_id": id or str(len(self._indices[index]))}
        self._indices[index].append(doc)
        return {"_id": doc["_id"], "result": "created"}
    
    async def search(self, index: str, query: Dict):
        if index not in self._indices:
            return {"hits": {"hits": [], "total": {"value": 0}}}
        
        # Simple mock search - return all documents
        hits = [{"_source": doc, "_id": doc["_id"]} for doc in self._indices[index]]
        return {"hits": {"hits": hits, "total": {"value": len(hits)}}}
    
    async def ping(self):
        return True


# ============================================================================
# Redis Tests
# ============================================================================

class TestRedisIntegration:
    """Test Redis data pipeline integration."""
    
    @pytest.fixture
    def redis_client(self):
        """Create Redis client (mock or real)."""
        try:
            import redis.asyncio as redis
            return redis.from_url(REDIS_URL)
        except Exception:
            return MockRedisClient()
    
    @pytest.mark.asyncio
    async def test_redis_connection(self, redis_client):
        """Test Redis connection."""
        result = await redis_client.ping()
        assert result is True
    
    @pytest.mark.asyncio
    async def test_session_storage(self, redis_client):
        """Test session data storage in Redis."""
        session_id = "session-test-001"
        session_data = {
            "user_id": "user-123",
            "created_at": datetime.utcnow().isoformat(),
            "biometric_count": 0,
            "cognitive_state": {"load": 0.5}
        }
        
        # Store session
        await redis_client.set(
            f"session:{session_id}",
            json.dumps(session_data),
            ex=3600  # 1 hour expiry
        )
        
        # Retrieve session
        stored = await redis_client.get(f"session:{session_id}")
        assert stored is not None
        
        retrieved = json.loads(stored) if isinstance(stored, (str, bytes)) else stored
        assert retrieved["user_id"] == "user-123"
    
    @pytest.mark.asyncio
    async def test_biometric_cache(self, redis_client):
        """Test biometric data caching."""
        client_id = "client-test-001"
        biometric_data = {
            "velocity": 150.5,
            "acceleration": 12.3,
            "position": {"x": 500, "y": 300},
            "timestamp": datetime.utcnow().isoformat()
        }
        
        # Cache biometric data
        await redis_client.set(
            f"biometric:{client_id}:latest",
            json.dumps(biometric_data),
            ex=60  # 1 minute
        )
        
        # Retrieve
        cached = await redis_client.get(f"biometric:{client_id}:latest")
        assert cached is not None
    
    @pytest.mark.asyncio
    async def test_rate_limit_counter(self, redis_client):
        """Test rate limit counter in Redis."""
        client_ip = "192.168.1.100"
        key = f"rate_limit:{client_ip}"
        
        # Increment counter
        if hasattr(redis_client, 'incr'):
            count = await redis_client.incr(key)
            assert count >= 1
        else:
            # Mock doesn't have incr, simulate with set
            await redis_client.set(key, "1")
            value = await redis_client.get(key)
            assert value is not None
    
    @pytest.mark.asyncio
    async def test_pubsub_messaging(self, redis_client):
        """Test Redis pub/sub for real-time updates."""
        channel = "cognitive:updates"
        message = json.dumps({
            "type": "pattern_crystallized",
            "pattern_id": "pat-001",
            "client_id": "client-001"
        })
        
        # Publish message
        if hasattr(redis_client, 'publish'):
            result = await redis_client.publish(channel, message)
            assert result >= 0  # Number of subscribers


# ============================================================================
# Kafka Tests
# ============================================================================

class TestKafkaIntegration:
    """Test Kafka streaming integration."""
    
    @pytest.fixture
    def kafka_producer(self):
        """Create Kafka producer (mock or real)."""
        try:
            from aiokafka import AIOKafkaProducer
            return AIOKafkaProducer(bootstrap_servers=KAFKA_BROKERS)
        except Exception:
            return MockKafkaProducer()
    
    @pytest.mark.asyncio
    async def test_biometric_stream_publish(self, kafka_producer):
        """Test publishing biometric data to Kafka."""
        await kafka_producer.start()
        
        try:
            biometric_event = {
                "event_type": "biometric_sample",
                "timestamp": datetime.utcnow().isoformat(),
                "client_id": "client-001",
                "data": {
                    "velocity": 120,
                    "acceleration": 10,
                    "hesitation": 0.3
                }
            }
            
            result = await kafka_producer.send_and_wait(
                "eidolon.biometrics",
                value=json.dumps(biometric_event).encode('utf-8'),
                key=b"client-001"
            )
            
            assert result is not None or result is True
        finally:
            await kafka_producer.stop()
    
    @pytest.mark.asyncio
    async def test_cognitive_event_publish(self, kafka_producer):
        """Test publishing cognitive events to Kafka."""
        await kafka_producer.start()
        
        try:
            cognitive_event = {
                "event_type": "pattern_nucleation",
                "timestamp": datetime.utcnow().isoformat(),
                "client_id": "client-002",
                "data": {
                    "pattern_type": "quantum",
                    "intensity": 0.5,
                    "stage": "nucleation"
                }
            }
            
            result = await kafka_producer.send_and_wait(
                "eidolon.cognitive",
                value=json.dumps(cognitive_event).encode('utf-8')
            )
            
            assert result is not None or result is True
        finally:
            await kafka_producer.stop()
    
    @pytest.mark.asyncio
    async def test_intent_event_publish(self, kafka_producer):
        """Test publishing intent prediction events."""
        await kafka_producer.start()
        
        try:
            intent_event = {
                "event_type": "intent_predicted",
                "timestamp": datetime.utcnow().isoformat(),
                "client_id": "client-003",
                "data": {
                    "predicted_intent": "focus",
                    "confidence": 0.85,
                    "biometric_context": {
                        "stillness_duration": 1500,
                        "hesitation_index": 0.2
                    }
                }
            }
            
            result = await kafka_producer.send_and_wait(
                "eidolon.intents",
                value=json.dumps(intent_event).encode('utf-8')
            )
            
            assert result is not None or result is True
        finally:
            await kafka_producer.stop()


# ============================================================================
# Elasticsearch Tests
# ============================================================================

class TestElasticsearchIntegration:
    """Test Elasticsearch pattern indexing integration."""
    
    @pytest.fixture
    def es_client(self):
        """Create Elasticsearch client (mock or real)."""
        try:
            from elasticsearch import AsyncElasticsearch
            return AsyncElasticsearch([ELASTICSEARCH_URL])
        except Exception:
            return MockElasticsearchClient()
    
    @pytest.mark.asyncio
    async def test_es_connection(self, es_client):
        """Test Elasticsearch connection."""
        result = await es_client.ping()
        assert result is True
    
    @pytest.mark.asyncio
    async def test_pattern_indexing(self, es_client):
        """Test indexing pattern data."""
        pattern_doc = {
            "pattern_id": "pat-test-001",
            "pattern_type": "quantum",
            "created_at": datetime.utcnow().isoformat(),
            "client_id": "client-001",
            "biometric_context": {
                "stillness_duration": 2000,
                "hesitation_index": 0.4,
                "cognitive_load": 0.6
            },
            "crystallization": {
                "stage": "manifestation",
                "intensity": 0.95,
                "duration_ms": 2500
            },
            "position": {"x": 500, "y": 300}
        }
        
        result = await es_client.index(
            index="eidolon-patterns",
            document=pattern_doc,
            id=pattern_doc["pattern_id"]
        )
        
        assert result["result"] in ["created", "updated"]
    
    @pytest.mark.asyncio
    async def test_biometric_session_indexing(self, es_client):
        """Test indexing biometric session data."""
        session_doc = {
            "session_id": "session-test-002",
            "client_id": "client-002",
            "started_at": datetime.utcnow().isoformat(),
            "ended_at": None,
            "biometric_summary": {
                "avg_velocity": 135.5,
                "max_velocity": 450.0,
                "avg_hesitation": 0.25,
                "stillness_events": 3,
                "total_duration_ms": 120000
            },
            "patterns_generated": ["pat-001", "pat-002"]
        }
        
        result = await es_client.index(
            index="eidolon-sessions",
            document=session_doc,
            id=session_doc["session_id"]
        )
        
        assert result["result"] in ["created", "updated"]
    
    @pytest.mark.asyncio
    async def test_pattern_search(self, es_client):
        """Test searching for patterns."""
        # Index test data first
        await es_client.index(
            index="eidolon-patterns-test",
            document={
                "pattern_type": "neural",
                "intensity": 0.8,
                "client_id": "client-search-test"
            }
        )
        
        # Search
        query = {
            "query": {
                "match": {
                    "pattern_type": "neural"
                }
            }
        }
        
        result = await es_client.search(
            index="eidolon-patterns-test",
            query=query
        )
        
        assert "hits" in result


# ============================================================================
# Data Pipeline Flow Tests
# ============================================================================

class TestDataPipelineFlow:
    """Test end-to-end data pipeline flow."""
    
    @pytest.mark.asyncio
    async def test_biometric_to_pattern_flow(self):
        """Test flow from biometric input to pattern generation."""
        # This tests the conceptual flow
        biometric_input = {
            "cursor": {"x": 500, "y": 300},
            "velocity": 120,
            "timestamp": datetime.utcnow().isoformat()
        }
        
        # Step 1: Validate biometric data
        assert "cursor" in biometric_input
        assert "velocity" in biometric_input
        
        # Step 2: Process for stillness detection
        stillness_threshold = 100  # px/s
        is_still = biometric_input["velocity"] < stillness_threshold
        
        # Step 3: If still, could trigger pattern
        if is_still:
            pattern_config = {
                "trigger": "stillness",
                "position": biometric_input["cursor"],
                "type": "quantum"  # Default pattern
            }
            assert pattern_config is not None
    
    @pytest.mark.asyncio
    async def test_event_routing(self):
        """Test event routing logic."""
        events = [
            {"type": "biometric", "priority": "normal"},
            {"type": "pattern_nucleation", "priority": "high"},
            {"type": "intent_prediction", "priority": "high"},
            {"type": "heartbeat", "priority": "low"}
        ]
        
        # Route by priority
        high_priority = [e for e in events if e["priority"] == "high"]
        normal_priority = [e for e in events if e["priority"] == "normal"]
        low_priority = [e for e in events if e["priority"] == "low"]
        
        assert len(high_priority) == 2
        assert len(normal_priority) == 1
        assert len(low_priority) == 1
    
    @pytest.mark.asyncio
    async def test_data_aggregation(self):
        """Test biometric data aggregation."""
        # Simulate 1 second of biometric samples at 60Hz
        samples = [
            {"velocity": 100 + i, "hesitation": 0.1 + (i * 0.01)}
            for i in range(60)
        ]
        
        # Aggregate
        avg_velocity = sum(s["velocity"] for s in samples) / len(samples)
        avg_hesitation = sum(s["hesitation"] for s in samples) / len(samples)
        max_velocity = max(s["velocity"] for s in samples)
        
        aggregated = {
            "sample_count": len(samples),
            "avg_velocity": avg_velocity,
            "max_velocity": max_velocity,
            "avg_hesitation": avg_hesitation
        }
        
        assert aggregated["sample_count"] == 60
        assert 100 < aggregated["avg_velocity"] < 160
        assert aggregated["max_velocity"] == 159


# ============================================================================
# Data Validation Tests
# ============================================================================

class TestDataValidation:
    """Test data validation in the pipeline."""
    
    def test_biometric_schema_validation(self):
        """Test biometric data schema validation."""
        from pydantic import BaseModel, field_validator
        from typing import Optional
        
        class CursorPosition(BaseModel):
            x: float
            y: float
            
            @field_validator('x', 'y')
            @classmethod
            def validate_position(cls, v):
                if v < 0:
                    raise ValueError("Position cannot be negative")
                return v
        
        class BiometricSample(BaseModel):
            cursor: CursorPosition
            velocity: float
            acceleration: Optional[float] = 0.0
            timestamp: str
            
            @field_validator('velocity')
            @classmethod
            def validate_velocity(cls, v):
                if v < 0:
                    raise ValueError("Velocity cannot be negative")
                return v
        
        # Valid data
        valid = BiometricSample(
            cursor=CursorPosition(x=100, y=200),
            velocity=150,
            timestamp=datetime.utcnow().isoformat()
        )
        assert valid.velocity == 150
        
        # Invalid data
        with pytest.raises(ValueError):
            BiometricSample(
                cursor=CursorPosition(x=-100, y=200),  # Negative position
                velocity=150,
                timestamp=datetime.utcnow().isoformat()
            )
    
    def test_event_type_validation(self):
        """Test event type validation."""
        valid_types = {
            "biometric", "cognitive", "pattern", "intent",
            "session_start", "session_end", "error"
        }
        
        def validate_event_type(event_type: str) -> bool:
            return event_type in valid_types
        
        assert validate_event_type("biometric") is True
        assert validate_event_type("cognitive") is True
        assert validate_event_type("unknown") is False


# ============================================================================
# Run Tests
# ============================================================================

if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
