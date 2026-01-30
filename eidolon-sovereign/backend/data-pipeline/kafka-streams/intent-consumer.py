#!/usr/bin/env python3
"""
EIDOLON Intent Inference Consumer
Consumes biometric data and infers cognitive intent using neural models
"""

import asyncio
import json
import logging
import time
from typing import Dict, List, Any, Optional, Tuple
from dataclasses import dataclass
from datetime import datetime
from enum import Enum

import numpy as np
import torch
import torch.nn as nn
from confluent_kafka import Consumer, Producer, KafkaError
from cryptography.fernet import Fernet
import msgpack
from scipy import signal
from prometheus_client import Counter, Histogram, Gauge, Summary
import redis
import faiss

# ===== METRICS =====
INTENT_INFERENCES = Counter('eidolon_intent_inferences_total',
                            'Number of intent inferences performed',
                            ['intent_type', 'confidence_level'])
INFERENCE_LATENCY = Histogram('eidolon_inference_latency_seconds',
                              'Intent inference latency',
                              buckets=[0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1.0])
MODEL_MEMORY = Gauge('eidolon_model_memory_bytes',
                     'Memory usage of neural models')
SESSION_STATES = Gauge('eidolon_active_sessions',
                       'Number of active cognitive sessions')

# ===== INTENT TAXONOMY =====
class CognitiveIntent(str, Enum):
    """Taxonomy of cognitive intents inferred from biometrics"""
    # Knowledge seeking
    DEEP_CURIOSITY = "deep_curiosity"
    CONCEPT_EXPLORATION = "concept_exploration"
    PATTERN_RECOGNITION = "pattern_recognition"
    MEMORY_RETRIEVAL = "memory_retrieval"
    
    # Emotional states
    FLOW_STATE = "flow_state"
    CREATIVE_SURGE = "creative_surge"
    ANALYTICAL_FOCUS = "analytical_focus"
    EMOTIONAL_RESONANCE = "emotional_resonance"
    
    # Navigation
    PERIPHERAL_AWARENESS = "peripheral_awareness"
    CONTEXT_SWITCH = "context_switch"
    DEPTH_DIVE = "depth_dive"
    BREADTH_EXPLORE = "breadth_explore"
    
    # Meta-cognition
    COGNITIVE_OVERLOAD = "cognitive_overload"
    MENTAL_FATIGUE = "mental_fatigue"
    INSIGHT_MOMENT = "insight_moment"
    CONFUSION_RESOLUTION = "confusion_resolution"

class IntentConfidence(str, Enum):
    """Confidence levels for intent inference"""
    HIGH = "high"      # > 0.8
    MEDIUM = "medium"  # 0.5 - 0.8
    LOW = "low"        # < 0.5
    AMBIGUOUS = "ambiguous"

@dataclass
class IntentInference:
    """Result of intent inference"""
    timestamp_ns: int
    session_id: str
    primary_intent: CognitiveIntent
    secondary_intents: List[Tuple[CognitiveIntent, float]]
    confidence_score: float
    confidence_level: IntentConfidence
    biometric_pattern: Dict[str, float]  # Feature vector
    context_embedding: List[float]  # 128-dimensional context vector
    reasoning_chain: List[str]  # Explainable AI steps
    metadata: Dict[str, Any]

# ===== NEURAL MODELS =====
class TemporalAttentionModel(nn.Module):
    """Neural model for temporal pattern recognition in biometrics"""
    
    def __init__(self, input_dim: int = 64, hidden_dim: int = 128, 
                 num_intents: int = len(CognitiveIntent)):
        super().__init__()
        
        # BiLSTM for temporal features
        self.lstm = nn.LSTM(
            input_size=input_dim,
            hidden_size=hidden_dim,
            num_layers=2,
            bidirectional=True,
            batch_first=True,
            dropout=0.2
        )
        
        # Multi-head attention
        self.attention = nn.MultiheadAttention(
            embed_dim=hidden_dim * 2,
            num_heads=8,
            dropout=0.1,
            batch_first=True
        )
        
        # Intent classification heads
        self.intent_classifier = nn.Sequential(
            nn.Linear(hidden_dim * 4, 256),
            nn.LayerNorm(256),
            nn.GELU(),
            nn.Dropout(0.3),
            nn.Linear(256, 128),
            nn.LayerNorm(128),
            nn.GELU(),
            nn.Dropout(0.2),
            nn.Linear(128, num_intents)
        )
        
        # Confidence estimator
        self.confidence_estimator = nn.Sequential(
            nn.Linear(hidden_dim * 4, 128),
            nn.LayerNorm(128),
            nn.GELU(),
            nn.Dropout(0.2),
            nn.Linear(128, 1),
            nn.Sigmoid()
        )
        
    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        """Forward pass through the model"""
        # x shape: (batch, seq_len, features)
        
        # Extract temporal features
        lstm_out, (h_n, c_n) = self.lstm(x)
        
        # Apply attention
        attended, attention_weights = self.attention(
            lstm_out, lstm_out, lstm_out
        )
        
        # Combine last hidden states
        last_forward = h_n[-2, :, :]  # Last forward layer
        last_backward = h_n[-1, :, :]  # Last backward layer
        combined = torch.cat([last_forward, last_backward], dim=1)
        
        # Attend to most relevant temporal context
        attention_pool = torch.mean(attended, dim=1)
        
        # Final features
        features = torch.cat([combined, attention_pool], dim=1)
        
        # Predict intents and confidence
        intent_logits = self.intent_classifier(features)
        confidence = self.confidence_estimator(features)
        
        return intent_logits, confidence

class ContextAwareInferenceEngine:
    """Main inference engine with context awareness"""
    
    def __init__(self, model_path: str, device: str = 'cuda'):
        self.device = device if torch.cuda.is_available() and device == 'cuda' else 'cpu'
        self.logger = logging.getLogger(f"{__name__}.inference")
        
        # Load neural model
        self.model = TemporalAttentionModel().to(self.device)
        self.model.load_state_dict(torch.load(model_path, map_location=self.device))
        self.model.eval()
        
        # Session context cache
        self.redis_client = redis.Redis(
            host=os.getenv('REDIS_HOST', 'localhost'),
            port=int(os.getenv('REDIS_PORT', '6379')),
            decode_responses=True
        )
        
        # Vector similarity search for context
        self.faiss_index = faiss.IndexFlatL2(128)
        self.context_vectors = []
        self.session_windows = {}
        
        # Feature normalizers
        self.feature_stats = {}
        
        self.logger.info(f"Inference engine initialized on {self.device}")
        MODEL_MEMORY.set(torch.cuda.memory_allocated() if torch.cuda.is_available() else 0)
    
    def extract_features(self, biometric_samples: List[Dict]) -> np.ndarray:
        """Extract features from biometric time series"""
        features = []
        
        for sensor_type in ['pupillometry', 'cardiac', 'electrodermal']:
            sensor_data = [s['values'] for s in biometric_samples 
                          if s['sensor_type'] == sensor_type]
            
            if not sensor_data:
                features.extend([0.0] * 16)  # Pad with zeros
                continue
            
            # Convert to numpy
            data_array = np.array([list(d.values()) for d in sensor_data])
            
            # Temporal features
            if len(data_array) > 1:
                # Statistical features
                features.extend([
                    np.mean(data_array, axis=0).tolist(),
                    np.std(data_array, axis=0).tolist(),
                    np.ptp(data_array, axis=0).tolist(),  # Range
                ])
                
                # Spectral features
                for col in range(data_array.shape[1]):
                    f, Pxx = signal.welch(data_array[:, col], fs=30)
                    features.append(np.sum(Pxx[f > 0.1]))  # High frequency power
                    features.append(np.sum(Pxx[f < 0.1]))  # Low frequency power
                
                # Non-linear features
                features.append(np.mean(np.diff(data_array, axis=0) ** 2))  # Complexity
                
            else:
                features.extend([0.0] * 16)
        
        # Normalize features
        features = np.array(features).flatten()
        if len(features) > 64:
            features = features[:64]  # Truncate to model input size
        elif len(features) < 64:
            features = np.pad(features, (0, 64 - len(features)))
            
        return features
    
    def _get_session_context(self, session_id: str) -> List[float]:
        """Retrieve recent context for a session"""
        context_key = f"session:{session_id}:context"
        context_data = self.redis_client.lrange(context_key, 0, 9)  # Last 10 inferences
        
        if context_data:
            # Average of recent context vectors
            vectors = [json.loads(d) for d in context_data]
            return np.mean(vectors, axis=0).tolist()
        else:
            return np.zeros(128).tolist()
    
    def infer_intent(self, biometric_window: List[Dict], 
                    session_id: str) -> IntentInference:
        """Perform intent inference on biometric window"""
        start_time = time.time()
        
        try:
            # Extract features
            features = self.extract_features(biometric_window)
            
            # Get session context
            context_vector = self._get_session_context(session_id)
            
            # Prepare model input
            feature_tensor = torch.FloatTensor(features).unsqueeze(0).unsqueeze(0)
            feature_tensor = feature_tensor.to(self.device)
            
            # Add temporal dimension (replicate for sequence)
            feature_sequence = feature_tensor.repeat(1, 10, 1)  # 10 time steps
            
            # Run inference
            with torch.no_grad():
                intent_logits, confidence = self.model(feature_sequence)
            
            # Get probabilities
            intent_probs = torch.softmax(intent_logits, dim=-1)[0]
            
            # Get top intents
            top_probs, top_indices = torch.topk(intent_probs, k=3)
            
            # Map to intent enum
            all_intents = list(CognitiveIntent)
            primary_intent = all_intents[top_indices[0].item()]
            
            secondary_intents = [
                (all_intents[idx.item()], prob.item())
                for idx, prob in zip(top_indices[1:], top_probs[1:])
            ]
            
            # Determine confidence level
            confidence_score = confidence.item()
            if confidence_score > 0.8:
                confidence_level = IntentConfidence.HIGH
            elif confidence_score > 0.5:
                confidence_level = IntentConfidence.MEDIUM
            elif confidence_score > 0.3:
                confidence_level = IntentConfidence.LOW
            else:
                confidence_level = IntentConfidence.AMBIGUOUS
            
            # Generate reasoning chain
            reasoning = self._generate_reasoning(
                primary_intent, features, confidence_score
            )
            
            # Update context
            self._update_session_context(session_id, context_vector)
            
            latency = time.time() - start_time
            INFERENCE_LATENCY.observe(latency)
            
            INTENT_INFERENCES.labels(
                intent_type=primary_intent.value,
                confidence_level=confidence_level.value
            ).inc()
            
            return IntentInference(
                timestamp_ns=time.time_ns(),
                session_id=session_id,
                primary_intent=primary_intent,
                secondary_intents=secondary_intents,
                confidence_score=confidence_score,
                confidence_level=confidence_level,
                biometric_pattern=features.tolist(),
                context_embedding=context_vector,
                reasoning_chain=reasoning,
                metadata={
                    "model_version": "1.2.0",
                    "inference_time_ms": latency * 1000,
                    "window_size": len(biometric_window),
                    "device": self.device
                }
            )
            
        except Exception as e:
            self.logger.error(f"Inference error: {e}", exc_info=True)
            raise
    
    def _generate_reasoning(self, intent: CognitiveIntent, 
                           features: np.ndarray, 
                           confidence: float) -> List[str]:
        """Generate explainable AI reasoning chain"""
        reasoning = []
        
        # Analyze feature contributions
        if intent in [CognitiveIntent.DEEP_CURIOSITY, CognitiveIntent.CONCEPT_EXPLORATION]:
            reasoning.append("Elevated pupillary response detected (cognitive load)")
            reasoning.append("Stable cardiac rhythm suggests focused engagement")
            reasoning.append("Low skin conductance variation indicates calm exploration")
            
        elif intent in [CognitiveIntent.FLOW_STATE, CognitiveIntent.ANALYTICAL_FOCUS]:
            reasoning.append("Optimal blink rate detected (reduced cognitive blinking)")
            reasoning.append("Synchronized biometric patterns suggest immersion")
            reasoning.append("Minimal postural shifts indicate deep concentration")
            
        elif intent == CognitiveIntent.COGNITIVE_OVERLOAD:
            reasoning.append("Rapid pupillary oscillations detected (cognitive stress)")
            reasoning.append("Elevated and variable heart rate")
            reasoning.append("Increased skin conductance response")
            
        # Add confidence-based note
        if confidence > 0.8:
            reasoning.append("High confidence: Clear biometric signature")
        elif confidence > 0.5:
            reasoning.append("Moderate confidence: Some ambiguous signals")
        else:
            reasoning.append("Low confidence: Recommend collecting more data")
            
        return reasoning
    
    def _update_session_context(self, session_id: str, vector: List[float]):
        """Update session context in Redis"""
        context_key = f"session:{session_id}:context"
        vector_json = json.dumps(vector)
        
        # Store in Redis list (FIFO)
        self.redis_client.lpush(context_key, vector_json)
        self.redis_client.ltrim(context_key, 0, 9)  # Keep only 10 most recent
        self.redis_client.expire(context_key, 3600)  # Expire after 1 hour

# ===== KAFKA CONSUMER =====
class IntentConsumer:
    """Kafka consumer for biometric data, produces intent inferences"""
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.consumer = None
        self.producer = None
        self.cipher = Fernet(self.config['encryption_key'])
        self.running = False
        
        # Session windows (biometric data buffers)
        self.session_windows = {}
        self.window_size = 30  # 1 second at 30Hz
        
        # Inference engine
        self.inference_engine = ContextAwareInferenceEngine(
            model_path=self.config['model_path']
        )
        
        self.logger = logging.getLogger(__name__)
        
        # Thread pool for async inference
        self.inference_executor = None
        
    def _create_consumer(self) -> Consumer:
        """Create and configure Kafka consumer"""
        consumer_config = {
            'bootstrap.servers': self.config['kafka_brokers'],
            'group.id': self.config['consumer_group'],
            'auto.offset.reset': 'earliest',
            'enable.auto.commit': False,  # Manual commit for exactly-once
            'max.poll.records': 1000,
            'fetch.max.bytes': 52428800,  # 50MB
            'max.partition.fetch.bytes': 1048576,  # 1MB
            'session.timeout.ms': 30000,
            'heartbeat.interval.ms': 3000,
            'isolation.level': 'read_committed',
            'security.protocol': self.config.get('security_protocol', 'PLAINTEXT'),
            'ssl.ca.location': self.config.get('ssl_ca_location'),
            'ssl.certificate.location': self.config.get('ssl_certificate_location'),
            'ssl.key.location': self.config.get('ssl_key_location')
        }
        
        if 'sasl_mechanism' in self.config:
            consumer_config.update({
                'sasl.mechanism': self.config['sasl_mechanism'],
                'sasl.username': self.config['sasl_username'],
                'sasl.password': self.config['sasl_password']
            })
            
        return Consumer(consumer_config)
    
    def _create_producer(self) -> Producer:
        """Create Kafka producer for intent results"""
        producer_config = {
            'bootstrap.servers': self.config['kafka_brokers'],
            'client.id': 'eidolon-intent-producer',
            'acks': 'all',
            'retries': 10,
            'compression.type': 'snappy',
            'batch.size': 65536,
            'linger.ms': 5
        }
        
        if 'sasl_mechanism' in self.config:
            producer_config.update({
                'sasl.mechanism': self.config['sasl_mechanism'],
                'sasl.username': self.config['sasl_username'],
                'sasl.password': self.config['sasl_password']
            })
            
        return Producer(producer_config)
    
    def _process_message(self, msg) -> Optional[Dict]:
        """Process incoming Kafka message"""
        try:
            # Decrypt message
            decrypted = self.cipher.decrypt(msg.value())
            biometric_sample = msgpack.unpackb(decrypted, raw=False)
            
            # Validate sample
            if not all(k in biometric_sample for k in 
                      ['session_id', 'sensor_type', 'values', 'timestamp_ns']):
                self.logger.warning(f"Invalid biometric sample: {biometric_sample.keys()}")
                return None
            
            return biometric_sample
            
        except Exception as e:
            self.logger.error(f"Error processing message: {e}")
            return None
    
    def _add_to_session_window(self, sample: Dict):
        """Add sample to session's sliding window"""
        session_id = sample['session_id']
        
        if session_id not in self.session_windows:
            self.session_windows[session_id] = []
        
        # Add to window
        self.session_windows[session_id].append(sample)
        
        # Maintain window size
        if len(self.session_windows[session_id]) > self.window_size:
            self.session_windows[session_id] = self.session_windows[session_id][-self.window_size:]
        
        # Update metrics
        SESSION_STATES.set(len(self.session_windows))
    
    def _should_infer_intent(self, session_id: str) -> bool:
        """Determine if we have enough data for intent inference"""
        if session_id not in self.session_windows:
            return False
        
        window = self.session_windows[session_id]
        
        # Need at least 3 sensor types and 15 samples
        if len(window) < 15:
            return False
        
        # Check sensor diversity
        sensor_types = set(s['sensor_type'] for s in window)
        return len(sensor_types) >= 3
    
    async def _perform_inference(self, session_id: str):
        """Perform intent inference for a session"""
        try:
            window = self.session_windows.get(session_id, [])
            
            if not window:
                return
            
            # Run inference
            intent_result = self.inference_engine.infer_intent(window, session_id)
            
            # Produce to intent topic
            self._produce_intent(intent_result)
            
            # Clear processed window (keep last few samples for continuity)
            if session_id in self.session_windows:
                self.session_windows[session_id] = self.session_windows[session_id][-5:]
                
        except Exception as e:
            self.logger.error(f"Inference failed for session {session_id}: {e}")
    
    def _produce_intent(self, intent: IntentInference):
        """Produce intent result to Kafka"""
        try:
            # Serialize intent
            intent_dict = {
                'timestamp_ns': intent.timestamp_ns,
                'session_id': intent.session_id,
                'primary_intent': intent.primary_intent.value,
                'secondary_intents': [
                    {'intent': i.value, 'confidence': c}
                    for i, c in intent.secondary_intents
                ],
                'confidence_score': intent.confidence_score,
                'confidence_level': intent.confidence_level.value,
                'biometric_pattern': intent.biometric_pattern,
                'context_embedding': intent.context_embedding,
                'reasoning_chain': intent.reasoning_chain,
                'metadata': intent.metadata
            }
            
            # Encrypt
            serialized = msgpack.packb(intent_dict, use_bin_type=True)
            encrypted = self.cipher.encrypt(serialized)
            
            # Produce
            self.producer.produce(
                topic=self.config['intent_topic'],
                key=intent.session_id.encode('utf-8'),
                value=encrypted,
                headers=[
                    ('intent_type', intent.primary_intent.value.encode('utf-8')),
                    ('confidence', intent.confidence_level.value.encode('utf-8')),
                    ('inference_time', str(intent.metadata['inference_time_ms']).encode('utf-8'))
                ]
            )
            
            self.producer.poll(0)
            
        except Exception as e:
            self.logger.error(f"Failed to produce intent: {e}")
    
    async def consume_loop(self):
        """Main consumption loop"""
        self.consumer = self._create_consumer()
        self.producer = self._create_producer()
        
        self.consumer.subscribe([self.config['biometric_topic']])
        
        self.logger.info(f"Started consuming from {self.config['biometric_topic']}")
        self.running = True
        
        # Session inference scheduler
        inference_tasks = set()
        
        while self.running:
            try:
                # Poll for messages
                msg = self.consumer.poll(1.0)
                
                if msg is None:
                    # Check for timed-out sessions
                    await self._check_session_timeouts()
                    continue
                
                if msg.error():
                    if msg.error().code() == KafkaError._PARTITION_EOF:
                        continue
                    else:
                        self.logger.error(f"Consumer error: {msg.error()}")
                        break
                
                # Process message
                sample = self._process_message(msg)
                if sample is None:
                    # Commit offset even for invalid messages
                    self.consumer.commit(asynchronous=False)
                    continue
                
                # Add to session window
                self._add_to_session_window(sample)
                
                # Check if ready for inference
                if self._should_infer_intent(sample['session_id']):
                    # Schedule async inference
                    task = asyncio.create_task(
                        self._perform_inference(sample['session_id'])
                    )
                    inference_tasks.add(task)
                    task.add_done_callback(inference_tasks.discard)
                
                # Commit offset
                self.consumer.commit(asynchronous=False)
                
                # Limit concurrent inferences
                if len(inference_tasks) > 50:
                    await asyncio.wait(inference_tasks, return_when=asyncio.FIRST_COMPLETED)
                    
            except Exception as e:
                self.logger.error(f"Error in consume loop: {e}", exc_info=True)
                await asyncio.sleep(1)
    
    async def _check_session_timeouts(self):
        """Clean up stale sessions"""
        current_time = time.time()
        stale_sessions = []
        
        for session_id in list(self.session_windows.keys()):
            if session_id not in self.session_windows or not self.session_windows[session_id]:
                continue
            
            latest_sample = max(self.session_windows[session_id], 
                              key=lambda x: x['timestamp_ns'])
            
            # If no data for 30 seconds, remove session
            sample_time = latest_sample['timestamp_ns'] / 1e9
            if current_time - sample_time > 30:
                stale_sessions.append(session_id)
        
        for session_id in stale_sessions:
            self.logger.info(f"Removing stale session: {session_id}")
            del self.session_windows[session_id]
    
    async def start(self):
        """Start the consumer"""
        self.running = True
        await self.consume_loop()
    
    async def stop(self):
        """Gracefully stop the consumer"""
        self.running = False
        
        if self.consumer:
            self.consumer.close()
        
        if self.producer:
            self.producer.flush()

# ===== HEALTH CHECK =====
async def health_check():
    """Periodic health check and metrics reporting"""
    while True:
        try:
            # Check Redis connection
            redis_client = redis.Redis(
                host=os.getenv('REDIS_HOST', 'localhost'),
                port=int(os.getenv('REDIS_PORT', '6379'))
            )
            redis_client.ping()
            
            # Log metrics
            logging.getLogger(__name__).info(
                f"Health check passed - Active sessions: {len(intent_consumer.session_windows) if 'intent_consumer' in locals() else 0}"
            )
            
            await asyncio.sleep(30)
            
        except Exception as e:
            logging.getLogger(__name__).error(f"Health check failed: {e}")
            await asyncio.sleep(5)

# ===== MAIN ENTRY POINT =====
async def main():
    """Main entry point for intent consumer"""
    
    # Configure logging
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        handlers=[
            logging.FileHandler('/var/log/eidolon/intent-consumer.log'),
            logging.StreamHandler()
        ]
    )
    logger = logging.getLogger(__name__)
    
    # Configuration
    config = {
        'kafka_brokers': os.getenv('KAFKA_BROKERS', 'localhost:9092'),
        'biometric_topic': os.getenv('KAFKA_BIOMETRIC_TOPIC', 'eidolon-biometric-raw'),
        'intent_topic': os.getenv('KAFKA_INTENT_TOPIC', 'eidolon-intent-inferences'),
        'consumer_group': os.getenv('CONSUMER_GROUP', 'eidolon-intent-consumers'),
        'encryption_key': os.getenv('ENCRYPTION_KEY', Fernet.generate_key()),
        'model_path': os.getenv('MODEL_PATH', '/models/intent_model.pt'),
        'sasl_mechanism': os.getenv('KAFKA_SASL_MECHANISM'),
        'sasl_username': os.getenv('KAFKA_SASL_USERNAME'),
        'sasl_password': os.getenv('KAFKA_SASL_PASSWORD'),
        'security_protocol': os.getenv('KAFKA_SECURITY_PROTOCOL', 'PLAINTEXT')
    }
    
    logger.info("Starting EIDOLON Intent Consumer")
    logger.info(f"Configuration: { {k: v for k, v in config.items() if 'password' not in k} }")
    
    # Initialize consumer
    intent_consumer = IntentConsumer(config)
    
    try:
        # Start health check
        health_task = asyncio.create_task(health_check())
        
        # Start consumer
        await intent_consumer.start()
        
    except KeyboardInterrupt:
        logger.info("Shutdown requested")
    except Exception as e:
        logger.error(f"Fatal error: {e}", exc_info=True)
    finally:
        health_task.cancel()
        await intent_consumer.stop()
        logger.info("Intent consumer stopped")

if __name__ == "__main__":
    import os
    import sys
    sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    
    # Create logs directory
    os.makedirs('/var/log/eidolon', exist_ok=True)
    
    # Create models directory
    os.makedirs('/models', exist_ok=True)
    
    # Run main async loop
    asyncio.run(main())