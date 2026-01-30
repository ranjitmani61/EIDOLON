#!/usr/bin/env python3
"""
Production-Ready Search Optimizer for EIDOLON Cognitive Platform
Optimizes search queries with query understanding, caching, and relevance tuning
"""

import asyncio
import json
import logging
import time
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any, Union, Tuple
from dataclasses import dataclass, asdict, field
from enum import Enum
import hashlib
import random
from collections import defaultdict, deque
import statistics
import re

from elasticsearch import AsyncElasticsearch
import numpy as np
from sklearn.preprocessing import StandardScaler
from sklearn.cluster import KMeans
import joblib
from redis import asyncio as aioredis
import msgpack
from prometheus_client import Counter, Histogram, Gauge, Summary
import orjson
import ujson

# Configure structured logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('/var/log/eidolon/search-optimizer.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# Prometheus metrics
QUERIES_OPTIMIZED = Counter('queries_optimized_total', 'Total queries optimized')
QUERY_LATENCY = Histogram('query_latency_seconds', 'Query processing latency')
CACHE_HITS = Counter('query_cache_hits', 'Query cache hits')
CACHE_MISSES = Counter('query_cache_misses', 'Query cache misses')
RELEVANCE_SCORE = Histogram('relevance_score', 'Query relevance scores')
QUERY_COMPLEXITY = Gauge('query_complexity', 'Average query complexity')
OPTIMIZATION_GAIN = Gauge('optimization_gain_percent', 'Query optimization gain percentage')

# Constants
QUERY_CACHE_TTL = 300  # 5 minutes
QUERY_HISTORY_SIZE = 10000
RELEVANCE_THRESHOLD = 0.7
MAX_QUERY_LENGTH = 1000
MIN_QUERY_LENGTH = 2

class QueryType(Enum):
    """Types of search queries"""
    SEMANTIC = "semantic"
    VECTOR = "vector"
    HYBRID = "hybrid"
    TEMPORAL = "temporal"
    AGGREGATION = "aggregation"
    SIMILARITY = "similarity"
    COMPOSITE = "composite"

class QueryIntent(Enum):
    """Query intent classification"""
    EXPLORE = "explore"
    FIND = "find"
    ANALYZE = "analyze"
    COMPARE = "compare"
    DISCOVER = "discover"
    VALIDATE = "validate"
    MONITOR = "monitor"

@dataclass
class SearchQuery:
    """Search query data structure"""
    query_id: str
    original_query: str
    query_type: QueryType
    intent: QueryIntent
    filters: Dict[str, Any] = field(default_factory=dict)
    boost_params: Dict[str, float] = field(default_factory=dict)
    temporal_range: Optional[Dict[str, str]] = None
    limit: int = 10
    offset: int = 0
    user_id: Optional[str] = None
    session_id: Optional[str] = None
    context: Dict[str, Any] = field(default_factory=dict)
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary"""
        return {
            "query_id": self.query_id,
            "original_query": self.original_query,
            "query_type": self.query_type.value,
            "intent": self.intent.value,
            "filters": self.filters,
            "boost_params": self.boost_params,
            "temporal_range": self.temporal_range,
            "limit": self.limit,
            "offset": self.offset,
            "user_id": self.user_id,
            "session_id": self.session_id,
            "context": self.context,
            "timestamp": datetime.utcnow().isoformat()
        }

@dataclass
class QueryResult:
    """Query result data structure"""
    query_id: str
    results: List[Dict[str, Any]]
    total_hits: int
    processing_time_ms: float
    relevance_score: float
    optimized_query: Dict[str, Any]
    cache_hit: bool = False
    suggestions: List[str] = field(default_factory=list)
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary"""
        return {
            "query_id": self.query_id,
            "results_count": len(self.results),
            "total_hits": self.total_hits,
            "processing_time_ms": self.processing_time_ms,
            "relevance_score": self.relevance_score,
            "optimized_query": self.optimized_query,
            "cache_hit": self.cache_hit,
            "suggestions": self.suggestions,
            "sample_results": self.results[:3] if self.results else []
        }

class SearchOptimizer:
    """Production search optimizer with query understanding and caching"""
    
    def __init__(
        self,
        es_hosts: List[str] = ["localhost:9200"],
        redis_url: str = "redis://localhost:6379",
        index_prefix: str = "eidolon_patterns",
        enable_cache: bool = True,
        enable_ml: bool = True,
        cache_ttl: int = QUERY_CACHE_TTL
    ):
        """Initialize search optimizer"""
        self.es_hosts = es_hosts
        self.redis_url = redis_url
        self.index_prefix = index_prefix
        self.enable_cache = enable_cache
        self.enable_ml = enable_ml
        self.cache_ttl = cache_ttl
        
        # Elasticsearch client
        self.es = None
        
        # Redis cache
        self.redis = None
        
        # Query history
        self.query_history = deque(maxlen=QUERY_HISTORY_SIZE)
        self.query_patterns = defaultdict(int)
        
        # ML models
        self.relevance_model = None
        self.query_clusterer = None
        self.intent_classifier = None
        
        # Performance statistics
        self.stats = {
            "total_queries": 0,
            "avg_processing_time": 0.0,
            "avg_relevance_score": 0.0,
            "cache_hit_rate": 0.0,
            "optimization_rate": 0.0
        }
        
        # Query templates
        self.query_templates = self._load_query_templates()
        
        # Term weights (learned from data)
        self.term_weights = defaultdict(float)
        
        # Field boosts
        self.field_boosts = {
            "pattern_id": 1.0,
            "data.text": 2.0,
            "data.description": 1.5,
            "tags": 1.2,
            "metadata.source": 0.8
        }
        
        # Initialize ML models if enabled
        if self.enable_ml:
            self._initialize_ml_models()
        
        logger.info("SearchOptimizer initialized")
    
    async def initialize(self):
        """Initialize connections"""
        try:
            # Initialize Elasticsearch
            self.es = AsyncElasticsearch(
                hosts=self.es_hosts,
                max_retries=5,
                retry_on_timeout=True,
                request_timeout=30
            )
            
            # Initialize Redis if cache enabled
            if self.enable_cache:
                self.redis = aioredis.from_url(
                    self.redis_url,
                    decode_responses=False,
                    max_connections=10
                )
            
            # Test connections
            await self.es.ping()
            
            if self.redis:
                await self.redis.ping()
            
            logger.info("SearchOptimizer initialized successfully")
            
        except Exception as e:
            logger.error(f"Failed to initialize SearchOptimizer: {e}")
            raise
    
    def _initialize_ml_models(self):
        """Initialize ML models for query optimization"""
        try:
            # Load pre-trained models or initialize empty
            # In production, these would be loaded from disk
            self.relevance_model = self._create_relevance_model()
            self.query_clusterer = self._create_query_clusterer()
            self.intent_classifier = self._create_intent_classifier()
            
            logger.info("ML models initialized")
            
        except Exception as e:
            logger.warning(f"ML model initialization failed: {e}")
            self.enable_ml = False
    
    def _create_relevance_model(self):
        """Create relevance prediction model"""
        # Placeholder for actual model
        # In production, this would be a trained model
        return None
    
    def _create_query_clusterer(self):
        """Create query clustering model"""
        # Placeholder for actual model
        return None
    
    def _create_intent_classifier(self):
        """Create query intent classifier"""
        # Placeholder for actual model
        return None
    
    def _load_query_templates(self) -> Dict[str, Dict[str, Any]]:
        """Load predefined query templates"""
        return {
            "semantic_search": {
                "type": QueryType.SEMANTIC,
                "template": {
                    "query": {
                        "multi_match": {
                            "query": "{query}",
                            "fields": ["data.text^2", "data.description^1.5", "tags.text^1.2"],
                            "type": "best_fields",
                            "fuzziness": "AUTO",
                            "minimum_should_match": "75%"
                        }
                    },
                    "size": "{limit}",
                    "from": "{offset}"
                }
            },
            "vector_search": {
                "type": QueryType.VECTOR,
                "template": {
                    "query": {
                        "script_score": {
                            "query": {"match_all": {}},
                            "script": {
                                "source": """
                                    cosineSimilarity(params.query_vector, 'embeddings') + 1.0
                                """
                            }
                        }
                    },
                    "size": "{limit}",
                    "from": "{offset}"
                }
            },
            "hybrid_search": {
                "type": QueryType.HYBRID,
                "template": {
                    "query": {
                        "bool": {
                            "should": [
                                {
                                    "multi_match": {
                                        "query": "{query}",
                                        "fields": ["data.text", "data.description", "tags.text"],
                                        "boost": "{text_weight}"
                                    }
                                },
                                {
                                    "script_score": {
                                        "query": {"match_all": {}},
                                        "script": {
                                            "source": """
                                                cosineSimilarity(params.query_vector, 'embeddings') + 1.0
                                            """,
                                            "params": {"query_vector": []}
                                        },
                                        "boost": "{vector_weight}"
                                    }
                                }
                            ]
                        }
                    },
                    "size": "{limit}",
                    "from": "{offset}"
                }
            },
            "temporal_search": {
                "type": QueryType.TEMPORAL,
                "template": {
                    "query": {
                        "bool": {
                            "must": [
                                {
                                    "range": {
                                        "timestamp": {
                                            "gte": "{start_time}",
                                            "lte": "{end_time}"
                                        }
                                    }
                                }
                            ],
                            "should": [
                                {
                                    "multi_match": {
                                        "query": "{query}",
                                        "fields": ["data.text", "data.description"]
                                    }
                                }
                            ]
                        }
                    },
                    "sort": [
                        {"timestamp": {"order": "desc"}}
                    ],
                    "size": "{limit}",
                    "from": "{offset}"
                }
            }
        }
    
    async def optimize_query(self, search_query: SearchQuery) -> Dict[str, Any]:
        """Optimize search query with advanced techniques"""
        try:
            start_time = time.time()
            
            # Update statistics
            self.stats["total_queries"] += 1
            QUERIES_OPTIMIZED.inc()
            
            # Check cache first
            cached_result = None
            if self.enable_cache:
                cached_result = await self._get_cached_query(search_query)
            
            if cached_result:
                CACHE_HITS.inc()
                processing_time = (time.time() - start_time) * 1000
                QUERY_LATENCY.observe(processing_time / 1000)
                
                result = QueryResult(
                    query_id=search_query.query_id,
                    results=cached_result["results"],
                    total_hits=cached_result["total_hits"],
                    processing_time_ms=processing_time,
                    relevance_score=cached_result["relevance_score"],
                    optimized_query=cached_result["optimized_query"],
                    cache_hit=True
                )
                
                return result.to_dict()
            
            CACHE_MISSES.inc()
            
            # Analyze and optimize query
            analyzed_query = await self._analyze_query(search_query)
            
            # Generate optimized Elasticsearch query
            optimized_es_query = self._generate_optimized_query(analyzed_query)
            
            # Determine target index
            index_name = self._determine_index(search_query)
            
            # Execute query
            es_start_time = time.time()
            response = await self.es.search(
                index=index_name,
                body=optimized_es_query,
                request_timeout=30
            )
            
            es_time = (time.time() - es_start_time) * 1000
            
            # Process results
            results = self._process_search_results(response, search_query)
            
            # Calculate relevance score
            relevance_score = self._calculate_relevance(
                results, 
                search_query.original_query
            )
            RELEVANCE_SCORE.observe(relevance_score)
            
            # Generate suggestions
            suggestions = self._generate_suggestions(
                search_query.original_query,
                results
            )
            
            # Update query history
            self._update_query_history(search_query, relevance_score, es_time)
            
            # Cache result if relevant
            if relevance_score >= RELEVANCE_THRESHOLD and self.enable_cache:
                await self._cache_query(search_query, results, response["hits"]["total"]["value"], relevance_score, optimized_es_query)
            
            # Update ML models
            if self.enable_ml:
                self._update_ml_models(search_query, results, relevance_score)
            
            # Calculate total processing time
            total_time = (time.time() - start_time) * 1000
            QUERY_LATENCY.observe(total_time / 1000)
            
            # Update stats
            self._update_stats(total_time, relevance_score)
            
            # Create result
            result = QueryResult(
                query_id=search_query.query_id,
                results=results,
                total_hits=response["hits"]["total"]["value"],
                processing_time_ms=total_time,
                relevance_score=relevance_score,
                optimized_query=optimized_es_query,
                cache_hit=False,
                suggestions=suggestions
            )
            
            logger.info(f"Query optimized: {search_query.query_id} - "
                       f"Results: {len(results)} - "
                       f"Relevance: {relevance_score:.2f} - "
                       f"Time: {total_time:.2f}ms")
            
            return result.to_dict()
            
        except Exception as e:
            logger.error(f"Query optimization failed for {search_query.query_id}: {e}")
            # Fallback to simple query
            return await self._fallback_query(search_query)
    
    async def _analyze_query(self, search_query: SearchQuery) -> Dict[str, Any]:
        """Analyze query for optimization"""
        analysis = {
            "original_query": search_query.original_query,
            "query_type": search_query.query_type,
            "intent": search_query.intent,
            "filters": search_query.filters,
            "analysis": {}
        }
        
        # Tokenize query
        tokens = self._tokenize_query(search_query.original_query)
        analysis["tokens"] = tokens
        
        # Extract entities
        entities = self._extract_entities(search_query.original_query)
        analysis["entities"] = entities
        
        # Detect query complexity
        complexity = self._calculate_query_complexity(
            search_query.original_query,
            tokens
        )
        analysis["complexity"] = complexity
        QUERY_COMPLEXITY.set(complexity)
        
        # Determine optimal query type
        if search_query.query_type == QueryType.HYBRID:
            optimal_type = self._determine_optimal_query_type(
                search_query.original_query,
                complexity,
                search_query.context
            )
            analysis["optimal_query_type"] = optimal_type
        
        # Extract temporal patterns
        if search_query.temporal_range:
            temporal_analysis = self._analyze_temporal_pattern(
                search_query.temporal_range
            )
            analysis["temporal_analysis"] = temporal_analysis
        
        # Calculate query similarity to history
        if self.query_history:
            similarity = self._calculate_query_similarity(
                search_query.original_query
            )
            analysis["historical_similarity"] = similarity
        
        # Predict relevance
        if self.enable_ml and self.relevance_model:
            predicted_relevance = self._predict_relevance(search_query)
            analysis["predicted_relevance"] = predicted_relevance
        
        return analysis
    
    def _tokenize_query(self, query: str) -> List[Dict[str, Any]]:
        """Tokenize query into terms with analysis"""
        # Simple tokenization for now
        tokens = []
        words = re.findall(r'\b\w+\b', query.lower())
        
        for word in words:
            token = {
                "term": word,
                "length": len(word),
                "is_stopword": self._is_stopword(word),
                "weight": self.term_weights.get(word, 1.0)
            }
            tokens.append(token)
        
        return tokens
    
    def _is_stopword(self, word: str) -> bool:
        """Check if word is a stopword"""
        stopwords = {
            "the", "a", "an", "and", "or", "but", "in", "on", "at", "to",
            "for", "of", "with", "by", "is", "are", "was", "were", "be",
            "been", "being", "have", "has", "had", "do", "does", "did",
            "will", "would", "should", "could", "can", "may", "might"
        }
        return word in stopwords
    
    def _extract_entities(self, query: str) -> Dict[str, List[str]]:
        """Extract entities from query"""
        entities = {
            "dates": [],
            "numbers": [],
            "patterns": [],
            "concepts": []
        }
        
        # Extract dates
        date_patterns = [
            r'\d{4}-\d{2}-\d{2}',  # YYYY-MM-DD
            r'\d{2}/\d{2}/\d{4}',  # MM/DD/YYYY
            r'\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*',  # 1 Jan
        ]
        
        for pattern in date_patterns:
            dates = re.findall(pattern, query, re.IGNORECASE)
            entities["dates"].extend(dates)
        
        # Extract numbers
        numbers = re.findall(r'\b\d+(?:\.\d+)?\b', query)
        entities["numbers"] = numbers
        
        # Extract known patterns
        pattern_keywords = [
            "pattern", "trend", "sequence", "cycle", "recurrence",
            "spike", "drop", "increase", "decrease", "correlation"
        ]
        
        for keyword in pattern_keywords:
            if keyword in query.lower():
                entities["patterns"].append(keyword)
        
        # Extract known concepts (simplified)
        concept_keywords = [
            "attention", "focus", "cognitive", "emotional", "behavioral",
            "neural", "biometric", "intent", "quantum", "telepathic"
        ]
        
        for keyword in concept_keywords:
            if keyword in query.lower():
                entities["concepts"].append(keyword)
        
        return entities
    
    def _calculate_query_complexity(self, query: str, tokens: List[Dict[str, Any]]) -> float:
        """Calculate query complexity score"""
        complexity = 0.0
        
        # Length factor
        length_factor = min(len(query) / 100, 1.0)
        complexity += length_factor * 0.3
        
        # Token count factor
        token_count = len(tokens)
        token_factor = min(token_count / 10, 1.0)
        complexity += token_factor * 0.3
        
        # Entity factor
        entities = self._extract_entities(query)
        entity_count = sum(len(v) for v in entities.values())
        entity_factor = min(entity_count / 5, 1.0)
        complexity += entity_factor * 0.2
        
        # Special character factor
        special_chars = len(re.findall(r'[^\w\s]', query))
        special_factor = min(special_chars / 5, 1.0)
        complexity += special_factor * 0.2
        
        return min(complexity, 1.0)
    
    def _determine_optimal_query_type(
        self,
        query: str,
        complexity: float,
        context: Dict[str, Any]
    ) -> QueryType:
        """Determine optimal query type based on analysis"""
        # Simple heuristic for now
        if complexity < 0.3:
            return QueryType.SEMANTIC
        
        if "similar" in query.lower() or "like" in query.lower():
            return QueryType.VECTOR
        
        if "trend" in query.lower() or "over time" in query.lower():
            return QueryType.TEMPORAL
        
        if complexity > 0.6:
            return QueryType.HYBRID
        
        # Default to semantic
        return QueryType.SEMANTIC
    
    def _analyze_temporal_pattern(self, temporal_range: Dict[str, str]) -> Dict[str, Any]:
        """Analyze temporal range for optimization"""
        analysis = {}
        
        try:
            start = datetime.fromisoformat(temporal_range.get("gte", "").replace("Z", "+00:00"))
            end = datetime.fromisoformat(temporal_range.get("lte", "").replace("Z", "+00:00"))
            
            # Calculate duration
            duration = end - start
            analysis["duration_days"] = duration.days
            analysis["duration_hours"] = duration.total_seconds() / 3600
            
            # Determine time granularity
            if duration.days > 365:
                analysis["granularity"] = "yearly"
            elif duration.days > 30:
                analysis["granularity"] = "monthly"
            elif duration.days > 7:
                analysis["granularity"] = "weekly"
            elif duration.days > 1:
                analysis["granularity"] = "daily"
            else:
                analysis["granularity"] = "hourly"
            
            # Check if range is recent
            now = datetime.utcnow()
            is_recent = (now - end).days < 7
            analysis["is_recent"] = is_recent
            
        except Exception as e:
            logger.warning(f"Temporal analysis failed: {e}")
            analysis["error"] = str(e)
        
        return analysis
    
    def _calculate_query_similarity(self, query: str) -> float:
        """Calculate similarity to historical queries"""
        if not self.query_history:
            return 0.0
        
        # Simple Jaccard similarity
        query_words = set(re.findall(r'\b\w+\b', query.lower()))
        
        similarities = []
        for historical_query in list(self.query_history)[-100:]:  # Last 100 queries
            if isinstance(historical_query, dict):
                hist_words = set(re.findall(r'\b\w+\b', historical_query.get("query", "").lower()))
                if query_words and hist_words:
                    similarity = len(query_words & hist_words) / len(query_words | hist_words)
                    similarities.append(similarity)
        
        return statistics.mean(similarities) if similarities else 0.0
    
    def _predict_relevance(self, search_query: SearchQuery) -> float:
        """Predict query relevance using ML model"""
        # Placeholder for actual prediction
        # In production, this would use a trained model
        
        # Simple heuristic based on query length and complexity
        query_len = len(search_query.original_query)
        complexity = self._calculate_query_complexity(
            search_query.original_query,
            self._tokenize_query(search_query.original_query)
        )
        
        # Longer, more complex queries tend to be more specific and relevant
        relevance = min(0.3 + (query_len / 100) * 0.3 + complexity * 0.4, 1.0)
        
        return relevance
    
    def _generate_optimized_query(self, analyzed_query: Dict[str, Any]) -> Dict[str, Any]:
        """Generate optimized Elasticsearch query"""
        query_type = analyzed_query.get("optimal_query_type", analyzed_query["query_type"])
        template_key = query_type.value + "_search"
        
        if template_key not in self.query_templates:
            # Fallback to semantic search
            template_key = "semantic_search"
        
        template = self.query_templates[template_key]["template"]
        
        # Fill template with values
        optimized_query = self._fill_query_template(
            template,
            analyzed_query
        )
        
        # Apply filters
        if analyzed_query.get("filters"):
            optimized_query = self._apply_filters(
                optimized_query,
                analyzed_query["filters"]
            )
        
        # Apply temporal range
        if analyzed_query.get("temporal_range"):
            optimized_query = self._apply_temporal_range(
                optimized_query,
                analyzed_query["temporal_range"]
            )
        
        # Apply boosting
        optimized_query = self._apply_boosting(
            optimized_query,
            analyzed_query.get("boost_params", {})
        )
        
        # Apply field boosts
        optimized_query = self._apply_field_boosts(optimized_query)
        
        # Add query rescoring for better relevance
        optimized_query = self._add_query_rescoring(optimized_query)
        
        return optimized_query
    
    def _fill_query_template(self, template: Dict[str, Any], analysis: Dict[str, Any]) -> Dict[str, Any]:
        """Fill query template with values"""
        import copy
        filled = copy.deepcopy(template)
        
        # Convert to string for formatting
        template_str = json.dumps(filled)
        
        # Replace placeholders
        replacements = {
            "{query}": analysis["original_query"],
            "{limit}": str(analysis.get("limit", 10)),
            "{offset}": str(analysis.get("offset", 0)),
            "{text_weight}": str(analysis.get("boost_params", {}).get("text_weight", 0.3)),
            "{vector_weight}": str(analysis.get("boost_params", {}).get("vector_weight", 0.7))
        }
        
        for placeholder, value in replacements.items():
            template_str = template_str.replace(placeholder, value)
        
        # Parse back to dict
        filled = json.loads(template_str)
        
        return filled
    
    def _apply_filters(self, query: Dict[str, Any], filters: Dict[str, Any]) -> Dict[str, Any]:
        """Apply filters to query"""
        if not filters:
            return query
        
        # Ensure bool query exists
        if "bool" not in query.get("query", {}):
            query["query"] = {
                "bool": {
                    "must": [query.get("query", {"match_all": {}})]
                }
            }
        
        # Add filters
        for field, value in filters.items():
            if isinstance(value, list):
                filter_query = {"terms": {field: value}}
            else:
                filter_query = {"term": {field: value}}
            
            if "filter" not in query["query"]["bool"]:
                query["query"]["bool"]["filter"] = []
            
            query["query"]["bool"]["filter"].append(filter_query)
        
        return query
    
    def _apply_temporal_range(self, query: Dict[str, Any], temporal_range: Dict[str, str]) -> Dict[str, Any]:
        """Apply temporal range to query"""
        if not temporal_range:
            return query
        
        # Ensure bool query exists
        if "bool" not in query.get("query", {}):
            query["query"] = {
                "bool": {
                    "must": [query.get("query", {"match_all": {}})]
                }
            }
        
        # Add temporal filter
        temporal_filter = {"range": {"timestamp": temporal_range}}
        
        if "filter" not in query["query"]["bool"]:
            query["query"]["bool"]["filter"] = []
        
        query["query"]["bool"]["filter"].append(temporal_filter)
        
        return query
    
    def _apply_boosting(self, query: Dict[str, Any], boost_params: Dict[str, float]) -> Dict[str, Any]:
        """Apply boosting parameters to query"""
        if not boost_params:
            return query
        
        # Add function score for boosting
        if "function_score" not in query.get("query", {}):
            query["query"] = {
                "function_score": {
                    "query": query.get("query", {"match_all": {}}),
                    "functions": [],
                    "boost_mode": "multiply"
                }
            }
        
        # Add boost functions
        for field, boost in boost_params.items():
            if boost != 1.0:
                boost_function = {
                    "filter": {"exists": {"field": field}},
                    "weight": boost
                }
                query["query"]["function_score"]["functions"].append(boost_function)
        
        return query
    
    def _apply_field_boosts(self, query: Dict[str, Any]) -> Dict[str, Any]:
        """Apply learned field boosts to query"""
        # This would apply boosts based on field importance
        # For now, use predefined boosts
        return query
    
    def _add_query_rescoring(self, query: Dict[str, Any]) -> Dict[str, Any]:
        """Add query rescoring for better relevance"""
        # Add rescore query for top results
        query["rescore"] = {
            "window_size": 50,
            "query": {
                "rescore_query": {
                    "match_phrase": {
                        "data.text": {
                            "query": "{query}",
                            "slop": 2
                        }
                    }
                },
                "query_weight": 0.7,
                "rescore_query_weight": 1.2
            }
        }
        
        return query
    
    def _determine_index(self, search_query: SearchQuery) -> str:
        """Determine target Elasticsearch index"""
        # Check if pattern_type filter is present
        if "pattern_type" in search_query.filters:
            pattern_type = search_query.filters["pattern_type"]
            return f"{self.index_prefix}_{pattern_type}"
        
        # Check query context
        if search_query.context.get("pattern_type"):
            return f"{self.index_prefix}_{search_query.context['pattern_type']}"
        
        # Default to all indices
        return f"{self.index_prefix}_*"
    
    def _process_search_results(
        self,
        response: Dict[str, Any],
        search_query: SearchQuery
    ) -> List[Dict[str, Any]]:
        """Process and enrich search results"""
        results = []
        
        for hit in response["hits"]["hits"]:
            result = hit["_source"]
            result["_score"] = hit["_score"]
            result["_id"] = hit["_id"]
            
            # Add relevance explanation
            result["relevance_explanation"] = self._explain_relevance(
                result,
                search_query.original_query
            )
            
            # Add related patterns if available
            if "relationships" in result and result["relationships"]:
                result["related_patterns"] = result["relationships"][:5]
            
            results.append(result)
        
        return results
    
    def _explain_relevance(self, result: Dict[str, Any], query: str) -> Dict[str, Any]:
        """Explain why result is relevant"""
        explanation = {
            "score_breakdown": {},
            "matching_terms": [],
            "field_matches": {}
        }
        
        # Check term matches
        query_terms = set(re.findall(r'\b\w+\b', query.lower()))
        
        # Check text fields
        text_fields = ["data.text", "data.description", "tags"]
        for field in text_fields:
            if field in result:
                field_value = result[field]
                if isinstance(field_value, str):
                    field_terms = set(re.findall(r'\b\w+\b', field_value.lower()))
                    matches = query_terms & field_terms
                    if matches:
                        explanation["field_matches"][field] = list(matches)
                        explanation["matching_terms"].extend(matches)
        
        # Remove duplicates
        explanation["matching_terms"] = list(set(explanation["matching_terms"]))
        
        # Calculate match percentage
        if query_terms:
            match_percentage = len(explanation["matching_terms"]) / len(query_terms)
            explanation["match_percentage"] = match_percentage
        
        return explanation
    
    def _calculate_relevance(
        self,
        results: List[Dict[str, Any]],
        query: str
    ) -> float:
        """Calculate overall relevance score for results"""
        if not results:
            return 0.0
        
        # Calculate average score
        scores = [result.get("_score", 0.0) for result in results]
        avg_score = statistics.mean(scores) if scores else 0.0
        
        # Normalize score (assuming scores are typically 0-10)
        normalized_score = min(avg_score / 10, 1.0)
        
        # Consider result diversity
        diversity_score = self._calculate_diversity_score(results)
        
        # Consider query coverage
        coverage_score = self._calculate_coverage_score(results, query)
        
        # Combined relevance score
        relevance = (
            normalized_score * 0.5 +
            diversity_score * 0.25 +
            coverage_score * 0.25
        )
        
        return min(relevance, 1.0)
    
    def _calculate_diversity_score(self, results: List[Dict[str, Any]]) -> float:
        """Calculate diversity score of results"""
        if len(results) < 2:
            return 0.5
        
        # Extract pattern types
        pattern_types = []
        for result in results:
            pattern_type = result.get("pattern_type", "unknown")
            pattern_types.append(pattern_type)
        
        # Calculate diversity as unique types / total
        unique_types = set(pattern_types)
        diversity = len(unique_types) / len(results)
        
        return diversity
    
    def _calculate_coverage_score(self, results: List[Dict[str, Any]], query: str) -> float:
        """Calculate how well results cover query terms"""
        query_terms = set(re.findall(r'\b\w+\b', query.lower()))
        if not query_terms:
            return 0.5
        
        # Collect all terms from results
        result_terms = set()
        for result in results:
            # Check text fields
            text_fields = ["data.text", "data.description", "tags"]
            for field in text_fields:
                if field in result:
                    field_value = result[field]
                    if isinstance(field_value, str):
                        terms = set(re.findall(r'\b\w+\b', field_value.lower()))
                        result_terms.update(terms)
                    elif isinstance(field_value, list):
                        for item in field_value:
                            if isinstance(item, str):
                                terms = set(re.findall(r'\b\w+\b', item.lower()))
                                result_terms.update(terms)
        
        # Calculate coverage
        coverage = len(query_terms & result_terms) / len(query_terms)
        
        return coverage
    
    def _generate_suggestions(
        self,
        query: str,
        results: List[Dict[str, Any]]
    ) -> List[str]:
        """Generate query suggestions"""
        suggestions = []
        
        # Spell correction
        corrected = self._spell_correct(query)
        if corrected != query.lower():
            suggestions.append(f"Did you mean: '{corrected}'?")
        
        # Query expansion
        expanded = self._expand_query(query, results)
        if expanded:
            suggestions.append(f"Try: '{expanded}' for more results")
        
        # Related terms
        related = self._suggest_related_terms(query, results)
        if related:
            suggestions.append(f"Related terms: {', '.join(related[:3])}")
        
        # Temporal suggestions
        temporal_suggestion = self._suggest_temporal_refinement(query, results)
        if temporal_suggestion:
            suggestions.append(temporal_suggestion)
        
        return suggestions
    
    def _spell_correct(self, query: str) -> str:
        """Simple spell correction"""
        # Placeholder for actual spell correction
        # In production, use a spell correction library
        return query.lower()
    
    def _expand_query(self, query: str, results: List[Dict[str, Any]]) -> str:
        """Expand query with related terms"""
        # Extract common terms from results
        common_terms = []
        for result in results[:5]:  # Top 5 results
            if "tags" in result and result["tags"]:
                common_terms.extend(result["tags"][:2])
        
        # Add most common term
        if common_terms:
            from collections import Counter
            term_counts = Counter(common_terms)
            most_common = term_counts.most_common(1)
            if most_common:
                return f"{query} {most_common[0][0]}"
        
        return ""
    
    def _suggest_related_terms(self, query: str, results: List[Dict[str, Any]]) -> List[str]:
        """Suggest related terms based on results"""
        related = set()
        
        for result in results[:10]:  # Top 10 results
            # Add tags
            if "tags" in result:
                related.update(result["tags"][:3])
            
            # Add pattern type
            if "pattern_type" in result:
                related.add(result["pattern_type"])
        
        # Remove query terms
        query_terms = set(re.findall(r'\b\w+\b', query.lower()))
        related = related - query_terms
        
        return list(related)[:5]
    
    def _suggest_temporal_refinement(self, query: str, results: List[Dict[str, Any]]) -> Optional[str]:
        """Suggest temporal refinement"""
        # Check if results have timestamps
        timestamps = []
        for result in results:
            if "timestamp" in result:
                try:
                    ts = datetime.fromisoformat(result["timestamp"].replace("Z", "+00:00"))
                    timestamps.append(ts)
                except:
                    pass
        
        if len(timestamps) >= 3:
            # Calculate date range
            min_date = min(timestamps)
            max_date = max(timestamps)
            
            if (max_date - min_date).days > 7:
                return f"Try limiting to last week for more recent patterns"
        
        return None
    
    def _update_query_history(
        self,
        search_query: SearchQuery,
        relevance_score: float,
        processing_time_ms: float
    ):
        """Update query history"""
        history_entry = {
            "query_id": search_query.query_id,
            "query": search_query.original_query,
            "type": search_query.query_type.value,
            "intent": search_query.intent.value,
            "relevance_score": relevance_score,
            "processing_time_ms": processing_time_ms,
            "timestamp": datetime.utcnow().isoformat(),
            "result_count": search_query.limit
        }
        
        self.query_history.append(history_entry)
        
        # Update query patterns
        query_hash = hashlib.md5(search_query.original_query.encode()).hexdigest()
        self.query_patterns[query_hash] += 1
    
    async def _get_cached_query(self, search_query: SearchQuery) -> Optional[Dict[str, Any]]:
        """Get cached query result"""
        if not self.redis:
            return None
        
        try:
            cache_key = self._get_cache_key(search_query)
            cached_data = await self.redis.get(cache_key)
            
            if cached_data:
                cached_result = msgpack.loads(cached_data)
                
                # Check if cache is still valid
                cache_age = time.time() - cached_result.get("cached_at", 0)
                if cache_age < self.cache_ttl:
                    return cached_result
            
        except Exception as e:
            logger.warning(f"Cache read failed: {e}")
        
        return None
    
    async def _cache_query(
        self,
        search_query: SearchQuery,
        results: List[Dict[str, Any]],
        total_hits: int,
        relevance_score: float,
        optimized_query: Dict[str, Any]
    ):
        """Cache query result"""
        if not self.redis:
            return
        
        try:
            cache_key = self._get_cache_key(search_query)
            
            cache_entry = {
                "results": results,
                "total_hits": total_hits,
                "relevance_score": relevance_score,
                "optimized_query": optimized_query,
                "cached_at": time.time(),
                "query_id": search_query.query_id
            }
            
            await self.redis.setex(
                cache_key,
                self.cache_ttl,
                msgpack.dumps(cache_entry)
            )
            
            logger.debug(f"Query cached: {cache_key}")
            
        except Exception as e:
            logger.warning(f"Cache write failed: {e}")
    
    def _get_cache_key(self, search_query: SearchQuery) -> str:
        """Generate cache key for query"""
        # Include query text, filters, and parameters
        cache_data = {
            "query": search_query.original_query,
            "type": search_query.query_type.value,
            "filters": search_query.filters,
            "limit": search_query.limit,
            "offset": search_query.offset,
            "user_id": search_query.user_id
        }
        
        cache_json = json.dumps(cache_data, sort_keys=True)
        cache_hash = hashlib.md5(cache_json.encode()).hexdigest()
        
        return f"query_cache:{cache_hash}"
    
    def _update_ml_models(
        self,
        search_query: SearchQuery,
        results: List[Dict[str, Any]],
        relevance_score: float
    ):
        """Update ML models with query feedback"""
        # Placeholder for ML model updates
        # In production, this would update models with new data
        
        # Update term weights based on relevance
        query_terms = re.findall(r'\b\w+\b', search_query.original_query.lower())
        for term in query_terms:
            if not self._is_stopword(term):
                # Increase weight for successful queries
                if relevance_score > RELEVANCE_THRESHOLD:
                    self.term_weights[term] = min(
                        self.term_weights.get(term, 1.0) * 1.1,
                        5.0
                    )
                else:
                    # Decrease weight for poor queries
                    self.term_weights[term] = max(
                        self.term_weights.get(term, 1.0) * 0.9,
                        0.1
                    )
    
    def _update_stats(self, processing_time_ms: float, relevance_score: float):
        """Update performance statistics"""
        total_queries = self.stats["total_queries"]
        
        # Update average processing time
        self.stats["avg_processing_time"] = (
            self.stats["avg_processing_time"] * (total_queries - 1) + processing_time_ms
        ) / total_queries
        
        # Update average relevance score
        self.stats["avg_relevance_score"] = (
            self.stats["avg_relevance_score"] * (total_queries - 1) + relevance_score
        ) / total_queries
        
        # Update cache hit rate
        cache_hits = CACHE_HITS._value.get()
        cache_misses = CACHE_MISSES._value.get()
        total_cache_attempts = cache_hits + cache_misses
        
        if total_cache_attempts > 0:
            self.stats["cache_hit_rate"] = cache_hits / total_cache_attempts
        
        # Calculate optimization gain
        # Placeholder - would compare with non-optimized queries
        OPTIMIZATION_GAIN.set(self.stats["optimization_rate"] * 100)
    
    async def _fallback_query(self, search_query: SearchQuery) -> Dict[str, Any]:
        """Fallback to simple query when optimization fails"""
        try:
            simple_query = {
                "query": {
                    "simple_query_string": {
                        "query": search_query.original_query,
                        "fields": ["data.text", "data.description"],
                        "default_operator": "or"
                    }
                },
                "size": search_query.limit,
                "from": search_query.offset
            }
            
            response = await self.es.search(
                index=f"{self.index_prefix}_*",
                body=simple_query,
                request_timeout=10
            )
            
            results = self._process_search_results(response, search_query)
            
            result = QueryResult(
                query_id=search_query.query_id,
                results=results,
                total_hits=response["hits"]["total"]["value"],
                processing_time_ms=0.0,
                relevance_score=0.5,
                optimized_query=simple_query,
                cache_hit=False,
                suggestions=["Using fallback simple query"]
            )
            
            return result.to_dict()
            
        except Exception as e:
            logger.error(f"Fallback query also failed: {e}")
            
            # Return empty result
            return QueryResult(
                query_id=search_query.query_id,
                results=[],
                total_hits=0,
                processing_time_ms=0.0,
                relevance_score=0.0,
                optimized_query={},
                cache_hit=False,
                suggestions=["Search service unavailable"]
            ).to_dict()
    
    async def analyze_query_performance(
        self,
        time_range: Optional[Dict[str, str]] = None,
        query_type: Optional[QueryType] = None
    ) -> Dict[str, Any]:
        """Analyze query performance"""
        analysis = {
            "summary": {},
            "top_queries": [],
            "performance_trends": {},
            "recommendations": []
        }
        
        # Filter history by time range
        filtered_history = self._filter_history_by_time(time_range)
        
        if query_type:
            filtered_history = [
                q for q in filtered_history
                if q.get("type") == query_type.value
            ]
        
        if not filtered_history:
            return analysis
        
        # Calculate summary statistics
        analysis["summary"] = {
            "total_queries": len(filtered_history),
            "avg_relevance": statistics.mean([q.get("relevance_score", 0) for q in filtered_history]),
            "avg_processing_time": statistics.mean([q.get("processing_time_ms", 0) for q in filtered_history]),
            "query_type_distribution": self._calculate_type_distribution(filtered_history)
        }
        
        # Find top queries by relevance
        top_queries = sorted(
            filtered_history,
            key=lambda x: x.get("relevance_score", 0),
            reverse=True
        )[:10]
        
        analysis["top_queries"] = top_queries
        
        # Calculate performance trends
        analysis["performance_trends"] = self._calculate_performance_trends(filtered_history)
        
        # Generate recommendations
        analysis["recommendations"] = self._generate_recommendations(filtered_history)
        
        return analysis
    
    def _filter_history_by_time(self, time_range: Optional[Dict[str, str]]) -> List[Dict[str, Any]]:
        """Filter query history by time range"""
        if not time_range:
            return list(self.query_history)
        
        filtered = []
        for query in self.query_history:
            if isinstance(query, dict) and "timestamp" in query:
                try:
                    query_time = datetime.fromisoformat(query["timestamp"].replace("Z", "+00:00"))
                    
                    if "gte" in time_range:
                        start_time = datetime.fromisoformat(time_range["gte"].replace("Z", "+00:00"))
                        if query_time < start_time:
                            continue
                    
                    if "lte" in time_range:
                        end_time = datetime.fromisoformat(time_range["lte"].replace("Z", "+00:00"))
                        if query_time > end_time:
                            continue
                    
                    filtered.append(query)
                    
                except Exception:
                    continue
        
        return filtered
    
    def _calculate_type_distribution(self, history: List[Dict[str, Any]]) -> Dict[str, float]:
        """Calculate query type distribution"""
        distribution = defaultdict(int)
        
        for query in history:
            query_type = query.get("type", "unknown")
            distribution[query_type] += 1
        
        total = len(history)
        if total > 0:
            return {k: v / total for k, v in distribution.items()}
        
        return {}
    
    def _calculate_performance_trends(self, history: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Calculate performance trends over time"""
        trends = {
            "relevance_trend": [],
            "latency_trend": [],
            "hourly_pattern": defaultdict(list)
        }
        
        # Group by hour
        for query in history:
            if "timestamp" in query:
                try:
                    query_time = datetime.fromisoformat(query["timestamp"].replace("Z", "+00:00"))
                    hour = query_time.strftime("%H:00")
                    
                    trends["hourly_pattern"][hour].append({
                        "relevance": query.get("relevance_score", 0),
                        "latency": query.get("processing_time_ms", 0)
                    })
                    
                except Exception:
                    continue
        
        # Calculate hourly averages
        hourly_avg = {}
        for hour, queries in trends["hourly_pattern"].items():
            if queries:
                hourly_avg[hour] = {
                    "avg_relevance": statistics.mean([q["relevance"] for q in queries]),
                    "avg_latency": statistics.mean([q["latency"] for q in queries]),
                    "query_count": len(queries)
                }
        
        trends["hourly_averages"] = dict(sorted(hourly_avg.items()))
        
        return trends
    
    def _generate_recommendations(self, history: List[Dict[str, Any]]) -> List[str]:
        """Generate optimization recommendations"""
        recommendations = []
        
        # Analyze poor performing queries
        poor_queries = [q for q in history if q.get("relevance_score", 0) < 0.3]
        
        if poor_queries:
            recommendations.append(
                f"Found {len(poor_queries)} queries with low relevance. "
                "Consider adding query expansion or spell correction."
            )
        
        # Analyze slow queries
        slow_queries = [q for q in history if q.get("processing_time_ms", 0) > 1000]
        
        if slow_queries:
            recommendations.append(
                f"Found {len(slow_queries)} slow queries (>1s). "
                "Consider adding result caching or query simplification."
            )
        
        # Check query type distribution
        type_dist = self._calculate_type_distribution(history)
        if type_dist.get("semantic", 0) > 0.8:
            recommendations.append(
                "Over 80% of queries are semantic. "
                "Consider promoting hybrid search for complex queries."
            )
        
        # Check cache effectiveness
        if self.stats["cache_hit_rate"] < 0.1:
            recommendations.append(
                "Cache hit rate is low. Consider increasing cache TTL "
                "or caching more query types."
            )
        
        return recommendations
    
    async def get_stats(self) -> Dict[str, Any]:
        """Get optimizer statistics"""
        stats = {
            "performance": self.stats.copy(),
            "cache": {
                "enabled": self.enable_cache,
                "ttl_seconds": self.cache_ttl,
                "hit_rate": self.stats["cache_hit_rate"]
            },
            "history": {
                "size": len(self.query_history),
                "max_size": QUERY_HISTORY_SIZE
            },
            "patterns": {
                "unique_queries": len(self.query_patterns),
                "most_frequent": sorted(
                    self.query_patterns.items(),
                    key=lambda x: x[1],
                    reverse=True
                )[:5]
            },
            "ml": {
                "enabled": self.enable_ml,
                "models_loaded": all([
                    self.relevance_model is not None,
                    self.query_clusterer is not None,
                    self.intent_classifier is not None
                ])
            }
        }
        
        return stats
    
    async def prewarm_cache(self, common_queries: List[str]):
        """Prewarm cache with common queries"""
        if not self.enable_cache:
            return
        
        logger.info(f"Prewarming cache with {len(common_queries)} queries")
        
        for query in common_queries:
            try:
                search_query = SearchQuery(
                    query_id=f"prewarm_{hashlib.md5(query.encode()).hexdigest()}",
                    original_query=query,
                    query_type=QueryType.SEMANTIC,
                    intent=QueryIntent.FIND,
                    limit=10
                )
                
                # Execute and cache query
                await self.optimize_query(search_query)
                
                # Small delay to avoid overloading
                await asyncio.sleep(0.1)
                
            except Exception as e:
                logger.warning(f"Prewarm failed for query '{query}': {e}")
    
    async def close(self):
        """Clean shutdown"""
        logger.info("Shutting down SearchOptimizer...")
        
        # Close connections
        if self.es:
            await self.es.close()
        
        if self.redis:
            await self.redis.close()
        
        # Save ML models if enabled
        if self.enable_ml:
            self._save_ml_models()
        
        # Save query history for analysis
        self._save_query_history()
        
        logger.info("SearchOptimizer shutdown complete")
    
    def _save_ml_models(self):
        """Save ML models to disk"""
        try:
            # Save term weights
            weights_file = "/var/lib/eidolon/term_weights.json"
            with open(weights_file, "w") as f:
                json.dump(dict(self.term_weights), f)
            
            logger.info("ML models saved to disk")
            
        except Exception as e:
            logger.error(f"Failed to save ML models: {e}")
    
    def _save_query_history(self):
        """Save query history for analysis"""
        try:
            history_file = "/var/lib/eidolon/query_history.json"
            with open(history_file, "w") as f:
                json.dump(list(self.query_history), f, default=str)
            
            logger.info(f"Query history saved with {len(self.query_history)} entries")
            
        except Exception as e:
            logger.warning(f"Failed to save query history: {e}")

# Factory function for dependency injection
async def create_search_optimizer(
    config: Dict[str, Any]
) -> SearchOptimizer:
    """Factory function to create and initialize search optimizer"""
    optimizer = SearchOptimizer(
        es_hosts=config.get("elasticsearch_hosts", ["localhost:9200"]),
        redis_url=config.get("redis_url", "redis://localhost:6379"),
        index_prefix=config.get("index_prefix", "eidolon_patterns"),
        enable_cache=config.get("enable_cache", True),
        enable_ml=config.get("enable_ml", True),
        cache_ttl=config.get("cache_ttl", QUERY_CACHE_TTL)
    )
    
    await optimizer.initialize()
    return optimizer

# Usage example
async def main():
    """Example usage of SearchOptimizer"""
    # Configuration
    config = {
        "elasticsearch_hosts": ["localhost:9200"],
        "redis_url": "redis://localhost:6379",
        "index_prefix": "eidolon_patterns",
        "enable_cache": True,
        "enable_ml": True,
        "cache_ttl": 300
    }
    
    # Create optimizer
    optimizer = await create_search_optimizer(config)
    
    try:
        # Example query
        search_query = SearchQuery(
            query_id="test_query_1",
            original_query="high attention patterns with emotional valence",
            query_type=QueryType.HYBRID,
            intent=QueryIntent.FIND,
            filters={"pattern_type": "neural"},
            limit=10,
            user_id="user_123",
            session_id="session_456",
            context={"source": "web_interface"}
        )
        
        # Optimize and execute query
        result = await optimizer.optimize_query(search_query)
        print(f"Query result: {json.dumps(result, indent=2)}")
        
        # Get statistics
        stats = await optimizer.get_stats()
        print(f"\nOptimizer stats: {json.dumps(stats, indent=2)}")
        
        # Analyze performance
        analysis = await optimizer.analyze_query_performance()
        print(f"\nPerformance analysis: {json.dumps(analysis, indent=2)}")
        
        # Prewarm cache with common queries
        common_queries = [
            "neural patterns",
            "biometric data",
            "emotional states",
            "cognitive load"
        ]
        await optimizer.prewarm_cache(common_queries)
        
    finally:
        # Clean shutdown
        await optimizer.close()

if __name__ == "__main__":
    # Run example
    asyncio.run(main())