#!/usr/bin/env python3
"""
Production-Ready Pattern Indexer for EIDOLON Cognitive Platform
Indexes cognitive patterns, biometric signals, and intent mappings with vector embeddings
"""

import asyncio
import json
import logging
import time
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any, Union
from dataclasses import dataclass, asdict, field
from enum import Enum
import hashlib
import uuid

from elasticsearch import AsyncElasticsearch, Elasticsearch
from elasticsearch.helpers import async_bulk
import numpy as np
from sentence_transformers import SentenceTransformer
import faiss
from redis import asyncio as aioredis
import msgpack
from prometheus_client import Counter, Histogram, Gauge
import orjson

# Configure structured logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('/var/log/eidolon/pattern-indexer.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# Prometheus metrics
PATTERNS_INDEXED = Counter('patterns_indexed_total', 'Total patterns indexed')
PATTERNS_FAILED = Counter('patterns_indexed_failed', 'Total pattern indexing failures')
INDEXING_LATENCY = Histogram('indexing_latency_seconds', 'Pattern indexing latency')
EMBEDDING_LATENCY = Histogram('embedding_latency_seconds', 'Vector embedding generation latency')
BUFFER_SIZE = Gauge('pattern_buffer_size', 'Current pattern buffer size')
QUEUE_DEPTH = Gauge('indexing_queue_depth', 'Current indexing queue depth')
INDEX_SIZE = Gauge('elasticsearch_index_size_bytes', 'Total index size in bytes')

# Constants
VECTOR_DIMENSION = 384  # Sentence-BERT embedding dimension
MAX_BATCH_SIZE = 1000
INDEXING_INTERVAL = 1.0  # seconds
EMBEDDING_CACHE_TTL = 3600  # 1 hour

class PatternType(Enum):
    """Types of cognitive patterns"""
    NEURAL = "neural"
    BIOMETRIC = "biometric"
    INTENT = "intent"
    EMOTIONAL = "emotional"
    BEHAVIORAL = "behavioral"
    ENVIRONMENTAL = "environmental"
    TELEPATHIC = "telepathic"
    QUANTUM = "quantum"

@dataclass
class CognitivePattern:
    """Cognitive pattern data structure"""
    pattern_id: str
    user_id: str
    session_id: str
    pattern_type: PatternType
    data: Dict[str, Any]
    embeddings: Optional[List[float]] = None
    metadata: Dict[str, Any] = field(default_factory=dict)
    timestamp: datetime = field(default_factory=datetime.utcnow)
    confidence: float = 0.0
    tags: List[str] = field(default_factory=list)
    relationships: List[str] = field(default_factory=list)
    
    def to_elastic(self) -> Dict[str, Any]:
        """Convert to Elasticsearch document format"""
        doc = {
            "_id": self.pattern_id,
            "_source": {
                "pattern_id": self.pattern_id,
                "user_id": self.user_id,
                "session_id": self.session_id,
                "pattern_type": self.pattern_type.value,
                "data": self.data,
                "metadata": self.metadata,
                "timestamp": self.timestamp.isoformat(),
                "confidence": self.confidence,
                "tags": self.tags,
                "relationships": self.relationships,
                "embeddings": self.embeddings if self.embeddings else [],
                "vector_magnitude": np.linalg.norm(self.embeddings) if self.embeddings else 0.0,
                "temporal": {
                    "hour_of_day": self.timestamp.hour,
                    "day_of_week": self.timestamp.weekday(),
                    "month": self.timestamp.month,
                    "season": self._get_season()
                },
                "analytics": {
                    "data_size": len(json.dumps(self.data)),
                    "tag_count": len(self.tags),
                    "relationship_count": len(self.relationships)
                }
            }
        }
        return doc
    
    def _get_season(self) -> str:
        """Get season from timestamp"""
        month = self.timestamp.month
        if month in [12, 1, 2]:
            return "winter"
        elif month in [3, 4, 5]:
            return "spring"
        elif month in [6, 7, 8]:
            return "summer"
        else:
            return "autumn"

class PatternIndexer:
    """Production pattern indexing service with vector embeddings"""
    
    def __init__(
        self,
        es_hosts: List[str] = ["localhost:9200"],
        redis_url: str = "redis://localhost:6379",
        index_prefix: str = "eidolon_patterns",
        embedding_model: str = "all-MiniLM-L6-v2"
    ):
        """Initialize pattern indexer"""
        self.es_hosts = es_hosts
        self.redis_url = redis_url
        self.index_prefix = index_prefix
        self.embedding_model_name = embedding_model
        
        # Elasticsearch client
        self.es = None
        self.es_sync = None  # Synchronous client for some operations
        
        # Redis cache for embeddings
        self.redis = None
        
        # Embedding model
        self.embedding_model = None
        
        # FAISS index for vector similarity
        self.faiss_index = None
        
        # Buffers and queues
        self.pattern_buffer = []
        self.buffer_lock = asyncio.Lock()
        
        # Index mapping
        self.index_mappings = self._get_index_mappings()
        self.index_settings = self._get_index_settings()
        
        # Performance metrics
        self.stats = {
            "patterns_indexed": 0,
            "patterns_failed": 0,
            "avg_indexing_time": 0.0,
            "total_embeddings_generated": 0
        }
        
        # State flags
        self.is_running = False
        self.index_task = None
        
        logger.info(f"PatternIndexer initialized with index prefix: {index_prefix}")
    
    async def initialize(self):
        """Initialize connections and indices"""
        try:
            # Initialize Elasticsearch async client
            self.es = AsyncElasticsearch(
                hosts=self.es_hosts,
                max_retries=5,
                retry_on_timeout=True,
                request_timeout=30,
                sniff_on_start=True,
                sniff_on_connection_fail=True,
                sniffer_timeout=60
            )
            
            # Initialize synchronous Elasticsearch client
            self.es_sync = Elasticsearch(
                hosts=self.es_hosts,
                max_retries=3,
                retry_on_timeout=True
            )
            
            # Initialize Redis cache
            self.redis = aioredis.from_url(
                self.redis_url,
                decode_responses=False,
                max_connections=20
            )
            
            # Load embedding model
            logger.info(f"Loading embedding model: {self.embedding_model_name}")
            self.embedding_model = SentenceTransformer(self.embedding_model_name)
            
            # Initialize FAISS index
            self._initialize_faiss()
            
            # Create indices
            await self._create_indices()
            
            # Start background indexing task
            self.is_running = True
            self.index_task = asyncio.create_task(self._batch_indexing_loop())
            
            logger.info("PatternIndexer initialized successfully")
            
        except Exception as e:
            logger.error(f"Failed to initialize PatternIndexer: {e}")
            raise
    
    def _initialize_faiss(self):
        """Initialize FAISS vector index"""
        try:
            # Using L2 distance (Euclidean)
            self.faiss_index = faiss.IndexFlatL2(VECTOR_DIMENSION)
            
            # If available, use GPU acceleration
            if hasattr(faiss, 'StandardGpuResources'):
                logger.info("Initializing FAISS with GPU acceleration")
                gpu_resource = faiss.StandardGpuResources()
                self.faiss_index = faiss.index_cpu_to_gpu(gpu_resource, 0, self.faiss_index)
            
            logger.info(f"FAISS index initialized with dimension {VECTOR_DIMENSION}")
            
        except Exception as e:
            logger.warning(f"FAISS initialization failed, falling back to CPU: {e}")
            self.faiss_index = faiss.IndexFlatL2(VECTOR_DIMENSION)
    
    async def _create_indices(self):
        """Create Elasticsearch indices with mappings"""
        indices = [
            f"{self.index_prefix}_neural",
            f"{self.index_prefix}_biometric",
            f"{self.index_prefix}_intent",
            f"{self.index_prefix}_emotional",
            f"{self.index_prefix}_behavioral",
            f"{self.index_prefix}_environmental",
            f"{self.index_prefix}_telepathic",
            f"{self.index_prefix}_quantum"
        ]
        
        for index_name in indices:
            try:
                # Check if index exists
                exists = await self.es.indices.exists(index=index_name)
                
                if not exists:
                    # Create index with mappings and settings
                    await self.es.indices.create(
                        index=index_name,
                        body={
                            "settings": self.index_settings,
                            "mappings": self.index_mappings
                        }
                    )
                    logger.info(f"Created index: {index_name}")
                else:
                    logger.info(f"Index already exists: {index_name}")
                    
                    # Update mappings if needed
                    await self.es.indices.put_mapping(
                        index=index_name,
                        body=self.index_mappings
                    )
                    
            except Exception as e:
                logger.error(f"Failed to create/update index {index_name}: {e}")
    
    def _get_index_mappings(self) -> Dict[str, Any]:
        """Get Elasticsearch index mappings with vector field"""
        return {
            "properties": {
                "pattern_id": {"type": "keyword"},
                "user_id": {"type": "keyword"},
                "session_id": {"type": "keyword"},
                "pattern_type": {"type": "keyword"},
                
                # Text fields for search
                "data": {
                    "type": "object",
                    "dynamic": "true",
                    "properties": {
                        "text": {"type": "text", "analyzer": "english"},
                        "description": {"type": "text", "analyzer": "english"}
                    }
                },
                
                # Vector embeddings
                "embeddings": {
                    "type": "dense_vector",
                    "dims": VECTOR_DIMENSION,
                    "index": True,
                    "similarity": "cosine"
                },
                
                # Numeric fields
                "confidence": {"type": "float"},
                "vector_magnitude": {"type": "float"},
                
                # Temporal fields
                "timestamp": {
                    "type": "date",
                    "format": "strict_date_optional_time||epoch_millis"
                },
                
                # Temporal facets
                "temporal": {
                    "type": "object",
                    "properties": {
                        "hour_of_day": {"type": "integer"},
                        "day_of_week": {"type": "integer"},
                        "month": {"type": "integer"},
                        "season": {"type": "keyword"}
                    }
                },
                
                # Tag fields
                "tags": {
                    "type": "keyword",
                    "fields": {
                        "text": {"type": "text", "analyzer": "english"}
                    }
                },
                
                # Relationships
                "relationships": {"type": "keyword"},
                
                # Metadata
                "metadata": {
                    "type": "object",
                    "dynamic": "true"
                },
                
                # Analytics
                "analytics": {
                    "type": "object",
                    "properties": {
                        "data_size": {"type": "long"},
                        "tag_count": {"type": "integer"},
                        "relationship_count": {"type": "integer"}
                    }
                }
            }
        }
    
    def _get_index_settings(self) -> Dict[str, Any]:
        """Get Elasticsearch index settings"""
        return {
            "index": {
                "number_of_shards": 3,
                "number_of_replicas": 1,
                "refresh_interval": "1s",
                "max_result_window": 10000,
                "analysis": {
                    "analyzer": {
                        "english": {
                            "type": "standard",
                            "stopwords": "_english_"
                        }
                    }
                }
            }
        }
    
    async def index_pattern(self, pattern: CognitivePattern) -> bool:
        """Index a single pattern"""
        try:
            # Generate embeddings if not provided
            if not pattern.embeddings:
                pattern.embeddings = await self._generate_embeddings(pattern)
            
            # Add to buffer for batch processing
            async with self.buffer_lock:
                self.pattern_buffer.append(pattern)
                BUFFER_SIZE.set(len(self.pattern_buffer))
            
            logger.debug(f"Pattern buffered for indexing: {pattern.pattern_id}")
            return True
            
        except Exception as e:
            logger.error(f"Failed to buffer pattern {pattern.pattern_id}: {e}")
            PATTERNS_FAILED.inc()
            return False
    
    async def index_patterns_batch(self, patterns: List[CognitivePattern]) -> Dict[str, Any]:
        """Index multiple patterns in batch"""
        try:
            start_time = time.time()
            
            # Generate embeddings for all patterns
            await self._generate_batch_embeddings(patterns)
            
            # Group patterns by type for indexing
            grouped_patterns = {}
            for pattern in patterns:
                pattern_type = pattern.pattern_type.value
                if pattern_type not in grouped_patterns:
                    grouped_patterns[pattern_type] = []
                grouped_patterns[pattern_type].append(pattern)
            
            # Index each group
            results = {}
            for pattern_type, type_patterns in grouped_patterns.items():
                index_name = f"{self.index_prefix}_{pattern_type}"
                
                # Prepare bulk operations
                operations = []
                for pattern in type_patterns:
                    doc = pattern.to_elastic()
                    operations.append({"_index": index_name, **doc})
                
                # Execute bulk indexing
                if operations:
                    success, failed = await async_bulk(
                        self.es,
                        operations,
                        max_retries=3,
                        initial_backoff=2,
                        max_backoff=10
                    )
                    
                    results[pattern_type] = {
                        "success": success,
                        "failed": failed
                    }
                    
                    # Update FAISS index
                    self._update_faiss_index(type_patterns)
                    
                    # Update stats
                    self.stats["patterns_indexed"] += success
                    PATTERNS_INDEXED.inc(success)
                    if failed:
                        self.stats["patterns_failed"] += len(failed)
                        PATTERNS_FAILED.inc(len(failed))
            
            # Update indexing latency
            latency = time.time() - start_time
            INDEXING_LATENCY.observe(latency)
            
            # Update average indexing time
            total_patterns = len(patterns)
            if total_patterns > 0:
                self.stats["avg_indexing_time"] = (
                    self.stats["avg_indexing_time"] * (self.stats["patterns_indexed"] - total_patterns) + latency
                ) / self.stats["patterns_indexed"]
            
            logger.info(f"Batch indexed {len(patterns)} patterns in {latency:.2f}s")
            
            # Monitor index size
            await self._monitor_index_size()
            
            return results
            
        except Exception as e:
            logger.error(f"Batch indexing failed: {e}")
            PATTERNS_FAILED.inc(len(patterns))
            raise
    
    async def _generate_embeddings(self, pattern: CognitivePattern) -> List[float]:
        """Generate vector embeddings for pattern"""
        try:
            start_time = time.time()
            
            # Create cache key
            cache_key = f"embedding:{self._get_pattern_hash(pattern)}"
            
            # Check cache
            if self.redis:
                cached = await self.redis.get(cache_key)
                if cached:
                    embeddings = msgpack.loads(cached)
                    EMBEDDING_LATENCY.observe(time.time() - start_time)
                    return embeddings
            
            # Prepare text for embedding
            text_to_embed = self._prepare_embedding_text(pattern)
            
            # Generate embedding
            with torch.no_grad():
                embedding = self.embedding_model.encode(
                    text_to_embed,
                    convert_to_tensor=True,
                    show_progress_bar=False
                )
                
                # Convert to list
                embeddings = embedding.cpu().numpy().tolist()
            
            # Cache embedding
            if self.redis:
                await self.redis.setex(
                    cache_key,
                    EMBEDDING_CACHE_TTL,
                    msgpack.dumps(embeddings)
                )
            
            # Update stats
            self.stats["total_embeddings_generated"] += 1
            
            latency = time.time() - start_time
            EMBEDDING_LATENCY.observe(latency)
            
            return embeddings
            
        except Exception as e:
            logger.error(f"Failed to generate embeddings for pattern {pattern.pattern_id}: {e}")
            # Return zero vector as fallback
            return [0.0] * VECTOR_DIMENSION
    
    async def _generate_batch_embeddings(self, patterns: List[CognitivePattern]):
        """Generate embeddings for batch of patterns"""
        try:
            # Prepare texts
            texts = []
            pattern_indices = []
            
            for i, pattern in enumerate(patterns):
                if not pattern.embeddings:
                    texts.append(self._prepare_embedding_text(pattern))
                    pattern_indices.append(i)
            
            if not texts:
                return
            
            # Generate embeddings in batch
            batch_embeddings = self.embedding_model.encode(
                texts,
                convert_to_tensor=True,
                show_progress_bar=False,
                batch_size=32
            )
            
            # Assign embeddings to patterns
            for i, embedding in zip(pattern_indices, batch_embeddings):
                patterns[i].embeddings = embedding.cpu().numpy().tolist()
            
            # Cache embeddings
            if self.redis:
                cache_operations = []
                for idx in pattern_indices:
                    pattern = patterns[idx]
                    cache_key = f"embedding:{self._get_pattern_hash(pattern)}"
                    cache_operations.append(
                        (cache_key, msgpack.dumps(pattern.embeddings))
                    )
                
                # Batch cache set
                pipeline = self.redis.pipeline()
                for key, value in cache_operations:
                    pipeline.setex(key, EMBEDDING_CACHE_TTL, value)
                await pipeline.execute()
            
            # Update stats
            self.stats["total_embeddings_generated"] += len(texts)
            
        except Exception as e:
            logger.error(f"Batch embedding generation failed: {e}")
            # Assign zero vectors as fallback
            for pattern in patterns:
                if not pattern.embeddings:
                    pattern.embeddings = [0.0] * VECTOR_DIMENSION
    
    def _prepare_embedding_text(self, pattern: CognitivePattern) -> str:
        """Prepare text for embedding generation"""
        parts = []
        
        # Add pattern type
        parts.append(f"Pattern type: {pattern.pattern_type.value}")
        
        # Add data summary
        if isinstance(pattern.data, dict):
            # Convert numeric values to descriptive text
            for key, value in pattern.data.items():
                if isinstance(value, (int, float)):
                    parts.append(f"{key}: {value}")
                elif isinstance(value, str):
                    parts.append(f"{key}: {value}")
                elif isinstance(value, list):
                    parts.append(f"{key}: {len(value)} items")
                elif isinstance(value, dict):
                    parts.append(f"{key}: complex structure")
        
        # Add tags
        if pattern.tags:
            parts.append(f"Tags: {', '.join(pattern.tags)}")
        
        # Add metadata
        if pattern.metadata:
            if "description" in pattern.metadata:
                parts.append(f"Description: {pattern.metadata['description']}")
        
        return ". ".join(parts)
    
    def _get_pattern_hash(self, pattern: CognitivePattern) -> str:
        """Create hash for pattern caching"""
        hash_data = {
            "pattern_type": pattern.pattern_type.value,
            "user_id": pattern.user_id,
            "session_id": pattern.session_id,
            "data_hash": hashlib.md5(json.dumps(pattern.data, sort_keys=True).encode()).hexdigest(),
            "tags": sorted(pattern.tags)
        }
        
        return hashlib.md5(json.dumps(hash_data, sort_keys=True).encode()).hexdigest()
    
    def _update_faiss_index(self, patterns: List[CognitivePattern]):
        """Update FAISS vector index with new patterns"""
        try:
            # Extract embeddings
            embeddings = []
            for pattern in patterns:
                if pattern.embeddings and len(pattern.embeddings) == VECTOR_DIMENSION:
                    embeddings.append(pattern.embeddings)
            
            if not embeddings:
                return
            
            # Convert to numpy array
            embeddings_np = np.array(embeddings, dtype=np.float32)
            
            # Add to FAISS index
            self.faiss_index.add(embeddings_np)
            
            logger.debug(f"Updated FAISS index with {len(embeddings)} vectors")
            
        except Exception as e:
            logger.warning(f"FAISS index update failed: {e}")
    
    async def _batch_indexing_loop(self):
        """Background batch indexing loop"""
        logger.info("Starting batch indexing loop")
        
        while self.is_running:
            try:
                # Check buffer size
                async with self.buffer_lock:
                    buffer_size = len(self.pattern_buffer)
                    QUEUE_DEPTH.set(buffer_size)
                    
                    if buffer_size >= MAX_BATCH_SIZE or (buffer_size > 0 and time.time() % 5 < 0.1):
                        # Take patterns from buffer
                        patterns = self.pattern_buffer[:MAX_BATCH_SIZE]
                        self.pattern_buffer = self.pattern_buffer[MAX_BATCH_SIZE:]
                        
                        # Index patterns
                        await self.index_patterns_batch(patterns)
                
                # Sleep for interval
                await asyncio.sleep(INDEXING_INTERVAL)
                
            except asyncio.CancelledError:
                logger.info("Batch indexing loop cancelled")
                break
            except Exception as e:
                logger.error(f"Error in batch indexing loop: {e}")
                await asyncio.sleep(INDEXING_INTERVAL * 2)
    
    async def _monitor_index_size(self):
        """Monitor Elasticsearch index size"""
        try:
            indices = await self.es.indices.stats(index=f"{self.index_prefix}_*")
            
            total_size = 0
            for index_name, index_stats in indices["indices"].items():
                index_size = index_stats["total"]["store"]["size_in_bytes"]
                total_size += index_size
                
                # Set per-index gauge
                INDEX_SIZE.labels(index=index_name).set(index_size)
            
            logger.debug(f"Total index size: {total_size / 1024 / 1024:.2f} MB")
            
        except Exception as e:
            logger.warning(f"Failed to monitor index size: {e}")
    
    async def search_similar_patterns(
        self,
        query: Union[str, List[float]],
        pattern_type: Optional[PatternType] = None,
        user_id: Optional[str] = None,
        min_confidence: float = 0.0,
        limit: int = 10,
        vector_weight: float = 0.7,
        text_weight: float = 0.3
    ) -> List[Dict[str, Any]]:
        """Search for similar patterns using hybrid vector + text search"""
        try:
            # Generate query embedding if text is provided
            if isinstance(query, str):
                query_embedding = await self._generate_embeddings(
                    CognitivePattern(
                        pattern_id="query",
                        user_id=user_id or "system",
                        session_id="search",
                        pattern_type=pattern_type or PatternType.NEURAL,
                        data={"text": query}
                    )
                )
            else:
                query_embedding = query
            
            # Build Elasticsearch query
            search_query = self._build_hybrid_search_query(
                query_embedding=query_embedding,
                text_query=query if isinstance(query, str) else None,
                pattern_type=pattern_type,
                user_id=user_id,
                min_confidence=min_confidence,
                vector_weight=vector_weight,
                text_weight=text_weight
            )
            
            # Determine index
            if pattern_type:
                index_name = f"{self.index_prefix}_{pattern_type.value}"
            else:
                index_name = f"{self.index_prefix}_*"
            
            # Execute search
            response = await self.es.search(
                index=index_name,
                body=search_query,
                size=limit,
                request_timeout=30
            )
            
            # Process results
            results = []
            for hit in response["hits"]["hits"]:
                result = hit["_source"]
                result["_score"] = hit["_score"]
                result["_id"] = hit["_id"]
                results.append(result)
            
            logger.info(f"Found {len(results)} similar patterns")
            return results
            
        except Exception as e:
            logger.error(f"Similar pattern search failed: {e}")
            return []
    
    def _build_hybrid_search_query(
        self,
        query_embedding: List[float],
        text_query: Optional[str] = None,
        pattern_type: Optional[PatternType] = None,
        user_id: Optional[str] = None,
        min_confidence: float = 0.0,
        vector_weight: float = 0.7,
        text_weight: float = 0.3
    ) -> Dict[str, Any]:
        """Build hybrid vector + text search query"""
        
        # Base filter
        filters = []
        
        if pattern_type:
            filters.append({"term": {"pattern_type": pattern_type.value}})
        
        if user_id:
            filters.append({"term": {"user_id": user_id}})
        
        if min_confidence > 0:
            filters.append({"range": {"confidence": {"gte": min_confidence}}})
        
        # Build query
        query = {
            "query": {
                "bool": {
                    "filter": filters,
                    "should": []
                }
            }
        }
        
        # Add vector similarity
        vector_query = {
            "script_score": {
                "query": {"match_all": {}},
                "script": {
                    "source": """
                        double score = cosineSimilarity(params.query_vector, 'embeddings') + 1.0;
                        return score;
                    """,
                    "params": {"query_vector": query_embedding}
                }
            }
        }
        query["query"]["bool"]["should"].append(vector_query)
        
        # Add text search if provided
        if text_query:
            text_query_component = {
                "multi_match": {
                    "query": text_query,
                    "fields": ["data.text", "data.description", "tags.text"],
                    "type": "best_fields",
                    "fuzziness": "AUTO"
                }
            }
            query["query"]["bool"]["should"].append(text_query_component)
        
        # Add boost factors
        if len(query["query"]["bool"]["should"]) == 2:
            query["query"]["bool"]["should"][0]["script_score"]["boost"] = vector_weight
            query["query"]["bool"]["should"][1]["boost"] = text_weight
        
        # Add function score for recency
        query["query"] = {
            "function_score": {
                "query": query["query"],
                "functions": [
                    {
                        "exp": {
                            "timestamp": {
                                "scale": "7d",
                                "decay": 0.5,
                                "offset": "1d"
                            }
                        }
                    }
                ],
                "boost_mode": "multiply"
            }
        }
        
        return query
    
    async def search_faiss_similar(
        self,
        query_embedding: List[float],
        k: int = 10
    ) -> List[Dict[str, Any]]:
        """Search for similar patterns using FAISS"""
        try:
            # Convert to numpy
            query_np = np.array([query_embedding], dtype=np.float32)
            
            # Search FAISS
            distances, indices = self.faiss_index.search(query_np, k)
            
            # Convert indices to pattern IDs (this requires mapping)
            # For now, return distances
            results = []
            for i, (distance, idx) in enumerate(zip(distances[0], indices[0])):
                if idx != -1:  # Valid result
                    results.append({
                        "index": int(idx),
                        "distance": float(distance),
                        "similarity": 1.0 / (1.0 + distance)  # Convert to similarity
                    })
            
            return results
            
        except Exception as e:
            logger.error(f"FAISS search failed: {e}")
            return []
    
    async def analyze_patterns(
        self,
        pattern_type: Optional[PatternType] = None,
        time_range: Optional[Dict[str, str]] = None,
        aggregation_fields: List[str] = None
    ) -> Dict[str, Any]:
        """Analyze patterns with aggregations"""
        try:
            # Build aggregation query
            aggregations = {}
            
            if aggregation_fields:
                for field in aggregation_fields:
                    if field in ["confidence", "vector_magnitude"]:
                        aggregations[f"{field}_stats"] = {
                            "stats": {"field": field}
                        }
                        aggregations[f"{field}_histogram"] = {
                            "histogram": {
                                "field": field,
                                "interval": 0.1
                            }
                        }
            
            # Add temporal aggregations
            aggregations["hourly"] = {
                "date_histogram": {
                    "field": "timestamp",
                    "calendar_interval": "hour",
                    "min_doc_count": 0
                }
            }
            
            aggregations["daily"] = {
                "date_histogram": {
                    "field": "timestamp",
                    "calendar_interval": "day",
                    "min_doc_count": 0
                }
            }
            
            # Build query
            query = {
                "size": 0,  # Only return aggregations
                "aggs": aggregations
            }
            
            # Add time range filter
            if time_range:
                query["query"] = {
                    "range": {
                        "timestamp": time_range
                    }
                }
            
            # Determine index
            if pattern_type:
                index_name = f"{self.index_prefix}_{pattern_type.value}"
            else:
                index_name = f"{self.index_prefix}_*"
            
            # Execute aggregation
            response = await self.es.search(
                index=index_name,
                body=query,
                request_timeout=30
            )
            
            return response["aggregations"]
            
        except Exception as e:
            logger.error(f"Pattern analysis failed: {e}")
            return {}
    
    async def cleanup_old_patterns(
        self,
        retention_days: int = 30,
        pattern_type: Optional[PatternType] = None
    ):
        """Cleanup patterns older than retention period"""
        try:
            cutoff_date = datetime.utcnow() - timedelta(days=retention_days)
            
            # Build delete by query
            delete_query = {
                "query": {
                    "range": {
                        "timestamp": {
                            "lt": cutoff_date.isoformat()
                        }
                    }
                }
            }
            
            # Determine index
            if pattern_type:
                index_name = f"{self.index_prefix}_{pattern_type.value}"
            else:
                index_name = f"{self.index_prefix}_*"
            
            # Delete old patterns
            response = await self.es.delete_by_query(
                index=index_name,
                body=delete_query,
                refresh=True,
                conflicts="proceed"
            )
            
            deleted = response.get("deleted", 0)
            logger.info(f"Deleted {deleted} patterns older than {retention_days} days")
            
            return deleted
            
        except Exception as e:
            logger.error(f"Pattern cleanup failed: {e}")
            return 0
    
    async def get_stats(self) -> Dict[str, Any]:
        """Get indexer statistics"""
        try:
            # Get index stats
            indices = await self.es.indices.stats(index=f"{self.index_prefix}_*")
            
            total_docs = 0
            total_size = 0
            for index_stats in indices["indices"].values():
                total_docs += index_stats["total"]["docs"]["count"]
                total_size += index_stats["total"]["store"]["size_in_bytes"]
            
            # Combine stats
            stats = {
                "indices": {
                    "count": len(indices["indices"]),
                    "total_documents": total_docs,
                    "total_size_bytes": total_size,
                    "total_size_mb": total_size / 1024 / 1024
                },
                "performance": self.stats.copy(),
                "buffer": {
                    "current_size": len(self.pattern_buffer),
                    "max_size": MAX_BATCH_SIZE
                },
                "faiss": {
                    "vectors_indexed": self.faiss_index.ntotal if self.faiss_index else 0,
                    "dimension": VECTOR_DIMENSION
                },
                "cache": {
                    "embedding_cache_ttl": EMBEDDING_CACHE_TTL
                }
            }
            
            return stats
            
        except Exception as e:
            logger.error(f"Failed to get stats: {e}")
            return self.stats.copy()
    
    async def close(self):
        """Clean shutdown"""
        logger.info("Shutting down PatternIndexer...")
        
        self.is_running = False
        
        # Cancel indexing task
        if self.index_task:
            self.index_task.cancel()
            try:
                await self.index_task
            except asyncio.CancelledError:
                pass
        
        # Index remaining patterns in buffer
        if self.pattern_buffer:
            logger.info(f"Indexing remaining {len(self.pattern_buffer)} patterns...")
            await self.index_patterns_batch(self.pattern_buffer)
        
        # Close connections
        if self.es:
            await self.es.close()
        
        if self.redis:
            await self.redis.close()
        
        # Save FAISS index if needed
        if self.faiss_index:
            self._save_faiss_index()
        
        logger.info("PatternIndexer shutdown complete")
    
    def _save_faiss_index(self):
        """Save FAISS index to disk"""
        try:
            if self.faiss_index:
                faiss.write_index(self.faiss_index, "/var/lib/eidolon/faiss_index.bin")
                logger.info("FAISS index saved to disk")
        except Exception as e:
            logger.error(f"Failed to save FAISS index: {e}")
    
    async def health_check(self) -> Dict[str, Any]:
        """Health check for monitoring"""
        try:
            # Check Elasticsearch
            es_health = await self.es.cluster.health()
            
            # Check Redis
            redis_ok = False
            if self.redis:
                try:
                    await self.redis.ping()
                    redis_ok = True
                except:
                    redis_ok = False
            
            # Check embedding model
            model_ok = self.embedding_model is not None
            
            # Check FAISS
            faiss_ok = self.faiss_index is not None
            
            return {
                "status": "healthy" if all([es_health["status"] in ["green", "yellow"], redis_ok, model_ok, faiss_ok]) else "degraded",
                "components": {
                    "elasticsearch": {
                        "status": es_health["status"],
                        "cluster_name": es_health["cluster_name"],
                        "node_count": es_health["number_of_nodes"]
                    },
                    "redis": {
                        "connected": redis_ok
                    },
                    "embedding_model": {
                        "loaded": model_ok,
                        "name": self.embedding_model_name
                    },
                    "faiss": {
                        "initialized": faiss_ok,
                        "vectors_indexed": self.faiss_index.ntotal if faiss_ok else 0
                    },
                    "buffer": {
                        "size": len(self.pattern_buffer),
                        "max_size": MAX_BATCH_SIZE
                    }
                },
                "timestamp": datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logger.error(f"Health check failed: {e}")
            return {
                "status": "unhealthy",
                "error": str(e),
                "timestamp": datetime.utcnow().isoformat()
            }

# Factory function for dependency injection
async def create_pattern_indexer(
    config: Dict[str, Any]
) -> PatternIndexer:
    """Factory function to create and initialize pattern indexer"""
    indexer = PatternIndexer(
        es_hosts=config.get("elasticsearch_hosts", ["localhost:9200"]),
        redis_url=config.get("redis_url", "redis://localhost:6379"),
        index_prefix=config.get("index_prefix", "eidolon_patterns"),
        embedding_model=config.get("embedding_model", "all-MiniLM-L6-v2")
    )
    
    await indexer.initialize()
    return indexer

# Usage example
async def main():
    """Example usage of PatternIndexer"""
    # Configuration
    config = {
        "elasticsearch_hosts": ["localhost:9200"],
        "redis_url": "redis://localhost:6379",
        "index_prefix": "eidolon_patterns",
        "embedding_model": "all-MiniLM-L6-v2"
    }
    
    # Create indexer
    indexer = await create_pattern_indexer(config)
    
    try:
        # Example pattern
        pattern = CognitivePattern(
            pattern_id=str(uuid.uuid4()),
            user_id="user_123",
            session_id="session_456",
            pattern_type=PatternType.NEURAL,
            data={
                "attention": 0.85,
                "focus": 0.92,
                "cognitive_load": 0.45,
                "description": "High focus state with low cognitive load"
            },
            confidence=0.88,
            tags=["focus", "optimal", "neural_peak"],
            metadata={
                "source": "neuro_tracker",
                "device": "eeg_headset_v2"
            }
        )
        
        # Index pattern
        success = await indexer.index_pattern(pattern)
        print(f"Pattern indexed: {success}")
        
        # Wait for batch indexing
        await asyncio.sleep(2)
        
        # Search for similar patterns
        results = await indexer.search_similar_patterns(
            query="high focus low cognitive load",
            pattern_type=PatternType.NEURAL,
            limit=5
        )
        print(f"Found {len(results)} similar patterns")
        
        # Get stats
        stats = await indexer.get_stats()
        print(f"Indexer stats: {json.dumps(stats, indent=2, default=str)}")
        
        # Health check
        health = await indexer.health_check()
        print(f"Health: {health['status']}")
        
    finally:
        # Clean shutdown
        await indexer.close()

if __name__ == "__main__":
    # Import torch for embedding model
    import torch
    
    # Run example
    asyncio.run(main())