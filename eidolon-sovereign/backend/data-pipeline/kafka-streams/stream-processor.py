#!/usr/bin/env python3
"""
EIDOLON Stream Processor
Real-time processing of intent inferences for cognitive state aggregation
"""

import asyncio
import json
import logging
import time
import uuid
from typing import Dict, List, Any, Optional, Set, Tuple
from dataclasses import dataclass, asdict
from datetime import datetime, timedelta
from collections import defaultdict, deque
from enum import Enum

import numpy as np
from confluent_kafka import Consumer, Producer, KafkaError
from cryptography.fernet import Fernet
import msgpack
import redis
from redis.commands.search.field import TextField, NumericField, TagField
from redis.commands.search.indexDefinition import IndexDefinition, IndexType
import faiss
from scipy.cluster.hierarchy import linkage, fcluster
from scipy.spatial.distance import pdist
from prometheus_client import Counter, Histogram, Gauge, Summary
import psutil
import pandas as pd

# ===== METRICS =====
COGNITIVE_STATES_PROCESSED = Counter('eidolon_cognitive_states_processed',
                                     'Number of cognitive states processed')
STATE_TRANSITIONS = Counter('eidolon_state_transitions',
                            'Cognitive state transitions',
                            ['from_state', 'to_state'])
CLUSTER_FORMATIONS = Counter('eidolon_cluster_formations',
                             'Pattern clusters formed',
                             ['cluster_type'])
REALTIME_LATENCY = Histogram('eidolon_realtime_latency_ms',
                             'End-to-end processing latency in ms',
                             buckets=[1, 5, 10, 25, 50, 100, 250, 500, 1000])
ACTIVE_COLLECTIVE_STATES = Gauge('eidolon_active_collective_states',
                                 'Number of active collective cognitive states')

# ===== COGNITIVE STATE MODELS =====
class CognitiveState(str, Enum):
    """Aggregated cognitive states from intent patterns"""
    # Individual states
    DEEP_FOCUS = "deep_focus"
    CREATIVE_FLOW = "creative_flow"
    ANALYTICAL_THINKING = "analytical_thinking"
    EXPLORATORY_CURIOSITY = "exploratory_curiosity"
    EMOTIONAL_ENGAGEMENT = "emotional_engagement"
    COGNITIVE_LOAD = "cognitive_load"
    MENTAL_FATIGUE = "mental_fatigue"
    INSIGHT_PROCESSING = "insight_processing"
    
    # Collective states
    COLLECTIVE_FLOW = "collective_flow"
    GROUP_SYNCHRONIZATION = "group_synchronization"
    EMERGENT_PATTERN = "emergent_pattern"
    COGNITIVE_RESONANCE = "cognitive_resonance"

class PatternType(str, Enum):
    """Types of detected patterns"""
    INDIVIDUAL = "individual"
    COLLECTIVE = "collective"
    TEMPORAL = "temporal"
    CROSS_MODAL = "cross_modal"
    EMERGENT = "emergent"

@dataclass
class PatternCluster:
    """Cluster of similar intent patterns"""
    cluster_id: str
    pattern_type: PatternType
    centroid: List[float]  # 128-dim vector
    members: List[str]  # Session IDs
    confidence: float
    metadata: Dict[str, Any]
    created_at: float
    last_updated: float

@dataclass
class CognitiveStateUpdate:
    """Real-time cognitive state update"""
    timestamp_ns: int
    session_id: Optional[str]  # None for collective states
    state: CognitiveState
    confidence: float
    duration_ms: int  # How long this state has persisted
    transitions_from: List[CognitiveState]
    pattern_clusters: List[PatternCluster]
    global_context: Dict[str, Any]  # Weather, time, global events
    predictive_next_states: List[Tuple[CognitiveState, float]]  # Next states with probabilities

@dataclass
class SessionTracker:
    """Track individual session state"""
    session_id: str
    current_state: CognitiveState
    state_start_time: float
    intent_history: deque  # Last N intents
    biometric_patterns: List[List[float]]
    engagement_score: float
    attention_span: int  # Seconds in current state

# ===== STREAM PROCESSING ENGINE =====
class StreamProcessingEngine:
    """Real-time stream processing with pattern detection"""
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.logger = logging.getLogger(__name__)
        
        # Redis for state storage
        self.redis_client = redis.Redis(
            host=config['redis_host'],
            port=config['redis_port'],
            password=config.get('redis_password'),
            decode_responses=False
        )
        
        # Create Redis search index
        self._create_redis_index()
        
        # FAISS for vector similarity
        self.vector_dim = 128
        self.faiss_index = faiss.IndexFlatIP(self.vector_dim)  # Inner product for similarity
        self.vector_to_session = {}  # Map vector index to session ID
        
        # Session tracking
        self.sessions: Dict[str, SessionTracker] = {}
        self.collective_states: List[CognitiveStateUpdate] = []
        
        # Pattern detection windows
        self.pattern_window = deque(maxlen=1000)  # Last 1000 intents
        self.temporal_patterns = defaultdict(list)
        
        # Model for state prediction
        self.state_transition_matrix = self._load_transition_matrix()
        
        # Kafka consumers/producers
        self.intent_consumer = None
        self.state_producer = None
        self.cipher = Fernet(config['encryption_key'])
        
        self.running = False
        
        self.logger.info("Stream processing engine initialized")
    
    def _create_redis_index(self):
        """Create Redis search index for cognitive states"""
        try:
            # Define schema
            schema = (
                TextField("session_id"),
                TagField("cognitive_state"),
                NumericField("confidence"),
                NumericField("timestamp"),
                NumericField("duration_ms"),
                NumericField("engagement_score"),
                TagField("pattern_clusters")
            )
            
            # Create index
            self.redis_client.ft("idx:cognitive_states").create_index(
                schema,
                definition=IndexDefinition(
                    prefix=["cognitive_state:"],
                    index_type=IndexType.HASH
                )
            )
            
        except Exception as e:
            self.logger.warning(f"Redis index may already exist: {e}")
    
    def _load_transition_matrix(self) -> np.ndarray:
        """Load state transition probabilities"""
        states = list(CognitiveState)
        n_states = len(states)
        
        # Base transition matrix (will be updated with real data)
        matrix = np.zeros((n_states, n_states))
        
        # Set reasonable transitions
        for i, state in enumerate(states):
            # Self-transition probability
            matrix[i, i] = 0.7
            
            # Transition to related states
            if state == CognitiveState.DEEP_FOCUS:
                matrix[i, states.index(CognitiveState.COGNITIVE_LOAD)] = 0.2
                matrix[i, states.index(CognitiveState.INSIGHT_PROCESSING)] = 0.1
            elif state == CognitiveState.CREATIVE_FLOW:
                matrix[i, states.index(CognitiveState.EMOTIONAL_ENGAGEMENT)] = 0.3
            elif state == CognitiveState.COGNITIVE_LOAD:
                matrix[i, states.index(CognitiveState.MENTAL_FATIGUE)] = 0.4
                matrix[i, states.index(CognitiveState.DEEP_FOCUS)] = 0.3
            elif state == CognitiveState.INSIGHT_PROCESSING:
                matrix[i, states.index(CognitiveState.EXPLORATORY_CURIOSITY)] = 0.5
                matrix[i, states.index(CognitiveState.CREATIVE_FLOW)] = 0.3
        
        # Normalize rows
        matrix = matrix / matrix.sum(axis=1, keepdims=True)
        
        return matrix
    
    def process_intent(self, intent_data: Dict) -> Optional[CognitiveStateUpdate]:
        """Process incoming intent inference"""
        start_time = time.time_ns()
        
        try:
            session_id = intent_data['session_id']
            primary_intent = CognitiveIntent(intent_data['primary_intent'])
            confidence = intent_data['confidence_score']
            context_embedding = intent_data['context_embedding']
            
            # Update session tracker
            if session_id not in self.sessions:
                self.sessions[session_id] = SessionTracker(
                    session_id=session_id,
                    current_state=self._map_intent_to_state(primary_intent),
                    state_start_time=time.time(),
                    intent_history=deque(maxlen=50),
                    biometric_patterns=[],
                    engagement_score=0.5,
                    attention_span=0
                )
            
            tracker = self.sessions[session_id]
            
            # Add to history
            tracker.intent_history.append({
                'intent': primary_intent,
                'timestamp': intent_data['timestamp_ns'],
                'confidence': confidence,
                'context': context_embedding
            })
            
            # Update biometric patterns
            if 'biometric_pattern' in intent_data:
                tracker.biometric_patterns.append(intent_data['biometric_pattern'])
                if len(tracker.biometric_patterns) > 100:
                    tracker.biometric_patterns.pop(0)
            
            # Detect state transition
            new_state = self._detect_state_transition(tracker, primary_intent, confidence)
            
            # Update engagement score
            tracker.engagement_score = self._calculate_engagement(tracker)
            
            # Update attention span
            if new_state == tracker.current_state:
                tracker.attention_span += 1
            else:
                tracker.attention_span = 1
                tracker.current_state = new_state
                tracker.state_start_time = time.time()
            
            # Detect patterns
            pattern_clusters = self._detect_patterns(tracker)
            
            # Generate state update
            state_update = CognitiveStateUpdate(
                timestamp_ns=time.time_ns(),
                session_id=session_id,
                state=new_state,
                confidence=confidence,
                duration_ms=int((time.time() - tracker.state_start_time) * 1000),
                transitions_from=[tracker.current_state] if tracker.intent_history else [],
                pattern_clusters=pattern_clusters,
                global_context=self._get_global_context(),
                predictive_next_states=self._predict_next_states(new_state)
            )
            
            # Store in Redis
            self._store_state_update(session_id, state_update)
            
            # Update FAISS index
            self._update_vector_index(session_id, context_embedding)
            
            # Detect collective patterns
            collective_states = self._detect_collective_patterns()
            
            latency_ms = (time.time_ns() - start_time) / 1_000_000
            REALTIME_LATENCY.observe(latency_ms)
            COGNITIVE_STATES_PROCESSED.inc()
            
            return state_update
            
        except Exception as e:
            self.logger.error(f"Error processing intent: {e}", exc_info=True)
            return None
    
    def _map_intent_to_state(self, intent: CognitiveIntent) -> CognitiveState:
        """Map individual intent to cognitive state"""
        mapping = {
            CognitiveIntent.DEEP_CURIOSITY: CognitiveState.EXPLORATORY_CURIOSITY,
            CognitiveIntent.FLOW_STATE: CognitiveState.DEEP_FOCUS,
            CognitiveIntent.CREATIVE_SURGE: CognitiveState.CREATIVE_FLOW,
            CognitiveIntent.ANALYTICAL_FOCUS: CognitiveState.ANALYTICAL_THINKING,
            CognitiveIntent.EMOTIONAL_RESONANCE: CognitiveState.EMOTIONAL_ENGAGEMENT,
            CognitiveIntent.COGNITIVE_OVERLOAD: CognitiveState.COGNITIVE_LOAD,
            CognitiveIntent.MENTAL_FATIGUE: CognitiveState.MENTAL_FATIGUE,
            CognitiveIntent.INSIGHT_MOMENT: CognitiveState.INSIGHT_PROCESSING
        }
        return mapping.get(intent, CognitiveState.DEEP_FOCUS)
    
    def _detect_state_transition(self, tracker: SessionTracker, 
                                 new_intent: CognitiveIntent, 
                                 confidence: float) -> CognitiveState:
        """Detect if a state transition should occur"""
        if len(tracker.intent_history) < 3:
            return tracker.current_state
        
        # Analyze intent sequence
        recent_intents = [h['intent'] for h in list(tracker.intent_history)[-5:]]
        
        # Check for pattern changes
        intent_counts = {}
        for intent in recent_intents:
            intent_counts[intent] = intent_counts.get(intent, 0) + 1
        
        dominant_intent = max(intent_counts.items(), key=lambda x: x[1])[0]
        dominant_count = intent_counts[dominant_intent]
        
        # Transition if dominant intent differs from current state
        if dominant_count >= 3 and dominant_intent != new_intent:
            new_state = self._map_intent_to_state(dominant_intent)
            
            # Record transition
            STATE_TRANSITIONS.labels(
                from_state=tracker.current_state.value,
                to_state=new_state.value
            ).inc()
            
            return new_state
        
        return tracker.current_state
    
    def _calculate_engagement(self, tracker: SessionTracker) -> float:
        """Calculate engagement score from biometric patterns"""
        if not tracker.biometric_patterns:
            return 0.5
        
        # Analyze pattern stability
        patterns = np.array(tracker.biometric_patterns[-10:])  # Last 10 patterns
        
        if len(patterns) < 2:
            return 0.5
        
        # Calculate pattern consistency
        variances = np.var(patterns, axis=0)
        consistency = 1.0 / (1.0 + np.mean(variances))
        
        # Calculate intent focus
        recent_intents = [h['intent'] for h in list(tracker.intent_history)[-5:]]
        if recent_intents:
            focus_score = len(set(recent_intents)) / len(recent_intents)
        else:
            focus_score = 0.5
        
        # Combine scores
        engagement = (consistency * 0.6) + (focus_score * 0.4)
        
        return float(np.clip(engagement, 0.0, 1.0))
    
    def _detect_patterns(self, tracker: SessionTracker) -> List[PatternCluster]:
        """Detect patterns in session data"""
        clusters = []
        
        if len(tracker.biometric_patterns) < 10:
            return clusters
        
        # Temporal pattern detection
        patterns = np.array(tracker.biometric_patterns[-50:])
        
        # Hierarchical clustering
        if len(patterns) >= 10:
            try:
                # Calculate distances
                distances = pdist(patterns, metric='euclidean')
                
                # Hierarchical clustering
                Z = linkage(distances, method='ward')
                
                # Form clusters
                clusters_idx = fcluster(Z, t=5, criterion='distance')
                
                # Create PatternCluster objects
                unique_clusters = np.unique(clusters_idx)
                for cluster_id in unique_clusters:
                    member_indices = np.where(clusters_idx == cluster_id)[0]
                    centroid = np.mean(patterns[member_indices], axis=0)
                    
                    cluster = PatternCluster(
                        cluster_id=f"pattern_{tracker.session_id}_{cluster_id}_{int(time.time())}",
                        pattern_type=PatternType.INDIVIDUAL,
                        centroid=centroid.tolist(),
                        members=[tracker.session_id],
                        confidence=len(member_indices) / len(patterns),
                        metadata={
                            "pattern_size": len(member_indices),
                            "pattern_variance": float(np.var(patterns[member_indices])),
                            "detection_method": "hierarchical_clustering"
                        },
                        created_at=time.time(),
                        last_updated=time.time()
                    )
                    
                    clusters.append(cluster)
                    CLUSTER_FORMATIONS.labels(cluster_type="individual").inc()
                    
            except Exception as e:
                self.logger.warning(f"Pattern clustering failed: {e}")
        
        return clusters
    
    def _detect_collective_patterns(self) -> List[CognitiveStateUpdate]:
        """Detect patterns across multiple sessions"""
        collective_updates = []
        
        if len(self.sessions) < 3:
            return collective_updates
        
        # Get current states
        current_states = [(sid, tracker.current_state, tracker.engagement_score) 
                         for sid, tracker in self.sessions.items()]
        
        # Find dominant collective state
        state_counts = {}
        for _, state, engagement in current_states:
            state_counts[state] = state_counts.get(state, 0) + engagement
        
        if state_counts:
            dominant_state = max(state_counts.items(), key=lambda x: x[1])[0]
            total_engagement = sum(state_counts.values())
            confidence = state_counts[dominant_state] / total_engagement
            
            # Check for synchronization
            if len(set([s[1] for s in current_states])) == 1:
                # All users in same state
                collective_state = CognitiveState.COLLECTIVE_FLOW
                confidence *= 1.2  # Boost confidence for synchronization
            elif confidence > 0.6:
                collective_state = CognitiveState.GROUP_SYNCHRONIZATION
            else:
                return collective_updates
            
            # Create collective state update
            collective_update = CognitiveStateUpdate(
                timestamp_ns=time.time_ns(),
                session_id=None,
                state=collective_state,
                confidence=float(confidence),
                duration_ms=30000,  # Collective states persist longer
                transitions_from=list(state_counts.keys()),
                pattern_clusters=self._detect_collective_clusters(),
                global_context=self._get_global_context(),
                predictive_next_states=[]
            )
            
            collective_updates.append(collective_update)
            
            # Update metrics
            ACTIVE_COLLECTIVE_STATES.set(len(collective_updates))
        
        return collective_updates
    
    def _detect_collective_clusters(self) -> List[PatternCluster]:
        """Detect clusters across multiple sessions"""
        clusters = []
        
        if len(self.vector_to_session) < 5:
            return clusters
        
        try:
            # Get all vectors from FAISS index
            vectors = []
            session_ids = []
            
            for i in range(self.faiss_index.ntotal):
                vec = self.faiss_index.reconstruct(i)
                vectors.append(vec)
                session_ids.append(self.vector_to_session.get(i, f"unknown_{i}"))
            
            vectors = np.array(vectors)
            
            # K-means clustering
            n_clusters = min(5, len(vectors) // 3)
            if n_clusters >= 2:
                kmeans = faiss.Kmeans(
                    self.vector_dim,
                    n_clusters,
                    niter=20,
                    verbose=False,
                    gpu=True if faiss.get_num_gpus() > 0 else False
                )
                kmeans.train(vectors)
                
                # Assign clusters
                _, labels = kmeans.index.search(vectors, 1)
                
                # Create pattern clusters
                for cluster_idx in range(n_clusters):
                    member_indices = np.where(labels == cluster_idx)[0]
                    
                    if len(member_indices) >= 2:  # Need at least 2 for a collective pattern
                        member_sessions = [session_ids[i] for i in member_indices]
                        centroid = kmeans.centroids[cluster_idx]
                        
                        cluster = PatternCluster(
                            cluster_id=f"collective_{cluster_idx}_{int(time.time())}",
                            pattern_type=PatternType.COLLECTIVE,
                            centroid=centroid.tolist(),
                            members=member_sessions,
                            confidence=len(member_indices) / len(vectors),
                            metadata={
                                "collective_size": len(member_indices),
                                "cluster_variance": float(np.var(vectors[member_indices])),
                                "detection_method": "kmeans"
                            },
                            created_at=time.time(),
                            last_updated=time.time()
                        )
                        
                        clusters.append(cluster)
                        CLUSTER_FORMATIONS.labels(cluster_type="collective").inc()
                        
        except Exception as e:
            self.logger.warning(f"Collective clustering failed: {e}")
        
        return clusters
    
    def _get_global_context(self) -> Dict[str, Any]:
        """Get global context (time, weather, events)"""
        return {
            "timestamp": datetime.utcnow().isoformat(),
            "hour_of_day": datetime.utcnow().hour,
            "day_of_week": datetime.utcnow().weekday(),
            "active_sessions": len(self.sessions),
            "total_collective_states": len(self.collective_states),
            "system_load": psutil.cpu_percent(),
            "memory_usage": psutil.virtual_memory().percent
        }
    
    def _predict_next_states(self, current_state: CognitiveState) -> List[Tuple[CognitiveState, float]]:
        """Predict next likely cognitive states"""
        states = list(CognitiveState)
        current_idx = states.index(current_state)
        
        # Get transition probabilities
        probabilities = self.state_transition_matrix[current_idx]
        
        # Get top 3 next states
        top_indices = np.argsort(probabilities)[-3:][::-1]
        
        predictions = []
        for idx in top_indices:
            if probabilities[idx] > 0.1:  # Only include meaningful probabilities
                predictions.append((states[idx], float(probabilities[idx])))
        
        return predictions
    
    def _store_state_update(self, session_id: str, update: CognitiveStateUpdate):
        """Store state update in Redis"""
        try:
            key = f"cognitive_state:{session_id}:{update.timestamp_ns}"
            
            # Store as hash
            self.redis_client.hset(key, mapping={
                "session_id": session_id or "collective",
                "state": update.state.value,
                "confidence": str(update.confidence),
                "timestamp": str(update.timestamp_ns),
                "duration_ms": str(update.duration_ms),
                "engagement_score": str(
                    self.sessions[session_id].engagement_score 
                    if session_id in self.sessions else 0.5
                ),
                "pattern_clusters": json.dumps([c.cluster_id for c in update.pattern_clusters]),
                "serialized": msgpack.packb(asdict(update), use_bin_type=True)
            })
            
            # Set expiry (1 hour for individual, 24 hours for collective)
            expiry = 3600 if session_id else 86400
            self.redis_client.expire(key, expiry)
            
        except Exception as e:
            self.logger.error(f"Failed to store state in Redis: {e}")
    
    def _update_vector_index(self, session_id: str, vector: List[float]):
        """Update FAISS vector index"""
        try:
            vec_array = np.array(vector, dtype=np.float32).reshape(1, -1)
            
            # Normalize for inner product similarity
            faiss.normalize_L2(vec_array)
            
            # Add to index
            idx = self.faiss_index.ntotal
            self.faiss_index.add(vec_array)
            self.vector_to_session[idx] = session_id
            
            # Keep index size manageable
            if self.faiss_index.ntotal > 10000:
                # Remove oldest vectors
                to_remove = self.faiss_index.ntotal - 8000
                self.faiss_index.remove_ids(np.arange(to_remove))
                
                # Update mapping
                new_mapping = {}
                for new_idx, old_idx in enumerate(range(to_remove, self.faiss_index.ntotal + to_remove)):
                    if old_idx in self.vector_to_session:
                        new_mapping[new_idx] = self.vector_to_session[old_idx]
                self.vector_to_session = new_mapping
                
        except Exception as e:
            self.logger.warning(f"Failed to update vector index: {e}")

# ===== KAFKA STREAM PROCESSOR =====
class KafkaStreamProcessor:
    """Main Kafka stream processor"""
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.processor = StreamProcessingEngine(config)
        self.consumer = None
        self.producer = None
        self.cipher = Fernet(config['encryption_key'])
        self.running = False
        self.logger = logging.getLogger(__name__)
        
        # Performance tracking
        self.processed_count = 0
        self.start_time = time.time()
        
    def _create_consumer(self) -> Consumer:
        """Create Kafka consumer for intent topic"""
        consumer_config = {
            'bootstrap.servers': self.config['kafka_brokers'],
            'group.id': self.config['consumer_group'],
            'auto.offset.reset': 'latest',
            'enable.auto.commit': False,
            'max.poll.records': 500,
            'fetch.max.bytes': 10485760,
            'session.timeout.ms': 45000,
            'heartbeat.interval.ms': 3000,
            'isolation.level': 'read_committed'
        }
        
        if 'sasl_mechanism' in self.config:
            consumer_config.update({
                'sasl.mechanism': self.config['sasl_mechanism'],
                'sasl.username': self.config['sasl_username'],
                'sasl.password': self.config['sasl_password']
            })
            
        return Consumer(consumer_config)
    
    def _create_producer(self) -> Producer:
        """Create Kafka producer for state updates"""
        producer_config = {
            'bootstrap.servers': self.config['kafka_brokers'],
            'client.id': 'eidolon-stream-processor',
            'acks': 'all',
            'retries': 10,
            'compression.type': 'zstd',
            'batch.size': 131072,
            'linger.ms': 10
        }
        
        if 'sasl_mechanism' in self.config:
            producer_config.update({
                'sasl.mechanism': self.config['sasl_mechanism'],
                'sasl.username': self.config['sasl_username'],
                'sasl.password': self.config['sasl_password']
            })
            
        return Producer(producer_config)
    
    def _produce_state_update(self, update: CognitiveStateUpdate):
        """Produce state update to Kafka"""
        try:
            # Serialize
            update_dict = asdict(update)
            serialized = msgpack.packb(update_dict, use_bin_type=True)
            encrypted = self.cipher.encrypt(serialized)
            
            # Determine topic
            topic = (
                self.config['collective_topic'] 
                if update.session_id is None 
                else self.config['state_topic']
            )
            
            # Produce
            self.producer.produce(
                topic=topic,
                key=(update.session_id or "collective").encode('utf-8'),
                value=encrypted,
                headers=[
                    ('state_type', update.state.value.encode('utf-8')),
                    ('confidence', str(update.confidence).encode('utf-8')),
                    ('timestamp', str(update.timestamp_ns).encode('utf-8'))
                ],
                callback=self._delivery_callback
            )
            
            self.producer.poll(0)
            
        except Exception as e:
            self.logger.error(f"Failed to produce state update: {e}")
    
    def _delivery_callback(self, err, msg):
        """Kafka delivery callback"""
        if err:
            self.logger.error(f"State update delivery failed: {err}")
    
    async def process_stream(self):
        """Main stream processing loop"""
        self.consumer = self._create_consumer()
        self.producer = self._create_producer()
        
        self.consumer.subscribe([self.config['intent_topic']])
        
        self.logger.info(f"Started processing stream from {self.config['intent_topic']}")
        self.running = True
        
        # Cleanup timer
        last_cleanup = time.time()
        
        while self.running:
            try:
                # Poll for messages
                msg = self.consumer.poll(0.1)
                
                if msg is None:
                    # Periodic cleanup
                    if time.time() - last_cleanup > 60:
                        self._cleanup_stale_sessions()
                        last_cleanup = time.time()
                    continue
                
                if msg.error():
                    if msg.error().code() == KafkaError._PARTITION_EOF:
                        continue
                    self.logger.error(f"Consumer error: {msg.error()}")
                    break
                
                # Decrypt and unpack
                decrypted = self.cipher.decrypt(msg.value())
                intent_data = msgpack.unpackb(decrypted, raw=False)
                
                # Process intent
                state_update = self.processor.process_intent(intent_data)
                
                if state_update:
                    # Produce state update
                    self._produce_state_update(state_update)
                    
                    # Also check for collective updates
                    collective_updates = self.processor._detect_collective_patterns()
                    for collective_update in collective_updates:
                        self._produce_state_update(collective_update)
                        self.processor.collective_states.append(collective_update)
                
                # Commit offset
                self.consumer.commit(asynchronous=False)
                
                # Performance logging
                self.processed_count += 1
                if self.processed_count % 1000 == 0:
                    elapsed = time.time() - self.start_time
                    rate = self.processed_count / elapsed
                    self.logger.info(f"Processed {self.processed_count} intents ({rate:.1f}/sec)")
                    
            except KeyboardInterrupt:
                break
            except Exception as e:
                self.logger.error(f"Stream processing error: {e}", exc_info=True)
                await asyncio.sleep(1)
    
    def _cleanup_stale_sessions(self):
        """Remove sessions with no recent activity"""
        current_time = time.time()
        stale_sessions = []
        
        for session_id, tracker in list(self.processor.sessions.items()):
            if current_time - tracker.state_start_time > 300:  # 5 minutes
                stale_sessions.append(session_id)
        
        for session_id in stale_sessions:
            self.logger.info(f"Removing stale session: {session_id}")
            del self.processor.sessions[session_id]
    
    async def start(self):
        """Start stream processor"""
        self.running = True
        await self.process_stream()
    
    async def stop(self):
        """Gracefully stop stream processor"""
        self.running = False
        
        if self.consumer:
            self.consumer.close()
        
        if self.producer:
            self.producer.flush()

# ===== HEALTH AND METRICS =====
async def metrics_reporter(processor: KafkaStreamProcessor):
    """Periodic metrics reporting"""
    while True:
        try:
            # Calculate processing rate
            current_time = time.time()
            elapsed = current_time - processor.start_time
            rate = processor.processed_count / elapsed if elapsed > 0 else 0
            
            # Log metrics
            processor.logger.info(
                f"Metrics - Sessions: {len(processor.processor.sessions)}, "
                f"Rate: {rate:.1f}/sec, "
                f"Collective states: {len(processor.processor.collective_states)}, "
                f"FAISS vectors: {processor.processor.faiss_index.ntotal}"
            )
            
            await asyncio.sleep(30)
            
        except Exception as e:
            processor.logger.error(f"Metrics reporting error: {e}")
            await asyncio.sleep(5)

# ===== MAIN ENTRY POINT =====
async def main():
    """Main entry point for stream processor"""
    
    # Configure logging
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        handlers=[
            logging.FileHandler('/var/log/eidolon/stream-processor.log'),
            logging.StreamHandler()
        ]
    )
    logger = logging.getLogger(__name__)
    
    # Configuration
    config = {
        'kafka_brokers': os.getenv('KAFKA_BROKERS', 'localhost:9092'),
        'intent_topic': os.getenv('KAFKA_INTENT_TOPIC', 'eidolon-intent-inferences'),
        'state_topic': os.getenv('KAFKA_STATE_TOPIC', 'eidolon-cognitive-states'),
        'collective_topic': os.getenv('KAFKA_COLLECTIVE_TOPIC', 'eidolon-collective-states'),
        'consumer_group': os.getenv('CONSUMER_GROUP', 'eidolon-stream-processors'),
        'encryption_key': os.getenv('ENCRYPTION_KEY', Fernet.generate_key()),
        'redis_host': os.getenv('REDIS_HOST', 'localhost'),
        'redis_port': int(os.getenv('REDIS_PORT', '6379')),
        'redis_password': os.getenv('REDIS_PASSWORD'),
        'sasl_mechanism': os.getenv('KAFKA_SASL_MECHANISM'),
        'sasl_username': os.getenv('KAFKA_SASL_USERNAME'),
        'sasl_password': os.getenv('KAFKA_SASL_PASSWORD'),
        'security_protocol': os.getenv('KAFKA_SECURITY_PROTOCOL', 'PLAINTEXT')
    }
    
    logger.info("Starting EIDOLON Stream Processor")
    logger.info(f"Configuration: { {k: v for k, v in config.items() if 'password' not in k} }")
    
    # Initialize processor
    processor = KafkaStreamProcessor(config)
    
    try:
        # Start metrics reporter
        metrics_task = asyncio.create_task(metrics_reporter(processor))
        
        # Start stream processing
        await processor.start()
        
    except KeyboardInterrupt:
        logger.info("Shutdown requested")
    except Exception as e:
        logger.error(f"Fatal error: {e}", exc_info=True)
    finally:
        metrics_task.cancel()
        await processor.stop()
        logger.info("Stream processor stopped")

if __name__ == "__main__":
    import os
    import sys
    sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    
    # Create logs directory
    os.makedirs('/var/log/eidolon', exist_ok=True)
    
    # Run main async loop
    asyncio.run(main())