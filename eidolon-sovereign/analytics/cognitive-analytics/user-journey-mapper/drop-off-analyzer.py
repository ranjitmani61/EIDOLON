"""
EIDOLON Drop-off Analyzer
Version: 3.1.4

Advanced cognitive drop-off detection, analysis, and prediction engine
with multi-modal biometric integration and real-time intervention.
"""

import numpy as np
import pandas as pd
from dataclasses import dataclass, field, asdict
from typing import Dict, List, Tuple, Optional, Any, Set, Union
from enum import Enum, auto
from datetime import datetime, timedelta
import json
import pickle
from collections import defaultdict, deque
import warnings
warnings.filterwarnings('ignore')

# Machine learning imports
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier, IsolationForest
from sklearn.svm import OneClassSVM
from sklearn.cluster import DBSCAN
from sklearn.preprocessing import StandardScaler, RobustScaler
from sklearn.metrics import precision_recall_fscore_support, roc_auc_score
from sklearn.model_selection import TimeSeriesSplit
from sklearn.decomposition import PCA
import xgboost as xgb
import lightgbm as lgb

# Time series analysis
from statsmodels.tsa.stattools import adfuller
from statsmodels.tsa.seasonal import seasonal_decompose
import pywt  # Wavelet transforms

# Deep learning
import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import Dataset, DataLoader
import tensorflow as tf

# Custom imports
from ..intent_patterns.clustering_algorithm import AdaptiveIntentClustering


class DropOffType(Enum):
    """Types of cognitive drop-off"""
    ATTENTION_LOSS = "attention_loss"
    COGNITIVE_OVERLOAD = "cognitive_overload"
    EMOTIONAL_DISENGAGEMENT = "emotional_disengagement"
    FATIGUE = "fatigue"
    CONFUSION = "confusion"
    DISTRACTION = "distraction"
    TECHNICAL_ISSUE = "technical_issue"
    ENVIRONMENTAL = "environmental"
    UNKNOWN = "unknown"


@dataclass
class DropOffEvent:
    """Represents a detected drop-off event"""
    event_id: str
    session_id: str
    user_id_hash: str
    dropoff_type: DropOffType
    timestamp: datetime
    duration: float  # seconds
    severity: float  # 0-1
    confidence: float  # 0-1
    biometric_signals: Dict[str, Any]
    context: Dict[str, Any]
    recovery_time: Optional[float] = None
    intervention_applied: Optional[str] = None
    intervention_effectiveness: Optional[float] = None
    metadata: Dict[str, Any] = field(default_factory=dict)
    
    def to_dict(self):
        data = asdict(self)
        data['dropoff_type'] = self.dropoff_type.value
        data['timestamp'] = self.timestamp.isoformat()
        return data
    
    @classmethod
    def from_dict(cls, data):
        data['dropoff_type'] = DropOffType(data['dropoff_type'])
        data['timestamp'] = datetime.fromisoformat(data['timestamp'])
        return cls(**data)


@dataclass
class DropOffPattern:
    """Pattern of drop-off events"""
    pattern_id: str
    events: List[DropOffEvent]
    cluster_id: Optional[str] = None
    features: Optional[np.ndarray] = None
    metrics: Dict[str, float] = field(default_factory=dict)
    predictive_signals: List[str] = field(default_factory=list)
    intervention_strategies: List[str] = field(default_factory=list)
    
    @property
    def frequency(self):
        """Events per hour"""
        if len(self.events) < 2:
            return 0.0
        
        timestamps = [e.timestamp for e in self.events]
        time_span = (max(timestamps) - min(timestamps)).total_seconds() / 3600
        return len(self.events) / max(1, time_span)
    
    @property
    def average_severity(self):
        if not self.events:
            return 0.0
        return np.mean([e.severity for e in self.events])
    
    @property
    def average_confidence(self):
        if not self.events:
            return 0.0
        return np.mean([e.confidence for e in self.events])
    
    def to_dict(self):
        return {
            'pattern_id': self.pattern_id,
            'event_count': len(self.events),
            'frequency': self.frequency,
            'average_severity': self.average_severity,
            'average_confidence': self.average_confidence,
            'metrics': self.metrics,
            'predictive_signals': self.predictive_signals,
            'intervention_strategies': self.intervention_strategies,
            'cluster_id': self.cluster_id
        }


class CognitiveDropOffAnalyzer:
    """
    Main drop-off analysis engine with real-time detection and prediction
    """
    
    def __init__(self, config: Dict[str, Any] = None):
        self.config = config or self.get_default_config()
        
        # State management
        self.state = {
            'is_initialized': False,
            'is_monitoring': False,
            'sessions': defaultdict(dict),
            'events': [],  # All drop-off events
            'patterns': [],  # Detected patterns
            'predictions': {},  # Real-time predictions
            'interventions': [],  # Applied interventions
            'performance_metrics': defaultdict(list)
        }
        
        # Models
        self.models = {
            'detection': None,  # Real-time detection model
            'prediction': None,  # Predictive model
            'clustering': None,  # Pattern clustering
            'anomaly': None,  # Anomaly detection
            'recovery': None  # Recovery prediction
        }
        
        # Feature processors
        self.feature_processors = {
            'scaler': StandardScaler(),
            'pca': None,
            'window_buffer': deque(maxlen=self.config['window_size'])
        }
        
        # Session buffers
        self.session_buffers = defaultdict(lambda: {
            'attention': deque(maxlen=100),
            'cognitive_load': deque(maxlen=100),
            'emotional_valence': deque(maxlen=100),
            'arousal': deque(maxlen=100),
            'biometrics': deque(maxlen=100),
            'timestamps': deque(maxlen=100)
        })
        
        # Initialize
        self._initialize()
    
    @staticmethod
    def get_default_config() -> Dict[str, Any]:
        return {
            # Detection thresholds
            'attention_threshold': 0.3,
            'cognitive_load_threshold': 0.8,
            'emotional_valence_threshold': -0.5,
            'duration_threshold': 5.0,  # seconds
            
            # Signal processing
            'window_size': 30,
            'sampling_rate': 10,  # Hz
            'smoothing_window': 5,
            'feature_lag': 3,
            
            # Model parameters
            'detection_model': 'xgboost',  # 'xgboost', 'lightgbm', 'rf', 'ensemble'
            'prediction_horizon': 10,  # seconds
            'prediction_confidence': 0.7,
            
            # Pattern analysis
            'pattern_min_events': 3,
            'pattern_time_window': 3600,  # 1 hour
            'clustering_enabled': True,
            
            # Real-time processing
            'real_time_detection': True,
            'stream_buffer_size': 1000,
            'update_interval': 1.0,  # seconds
            
            # Intervention
            'auto_intervention': False,
            'intervention_cooldown': 60,  # seconds
            'max_interventions_per_session': 5,
            
            # Performance
            'enable_caching': True,
            'max_memory_usage': 1024 * 1024 * 512,  # 512MB
            'cleanup_interval': 3600,  # 1 hour
            
            # Export
            'export_interval': 300,  # 5 minutes
            'export_formats': ['json', 'csv', 'parquet']
        }
    
    def _initialize(self):
        """Initialize the analyzer"""
        print("[Eidolon Drop-off] Initializing analyzer...")
        
        try:
            # Initialize models
            self._initialize_models()
            
            # Load pre-trained models if available
            self._load_pretrained_models()
            
            # Initialize clustering if enabled
            if self.config['clustering_enabled']:
                self.models['clustering'] = AdaptiveIntentClustering({
                    'min_cluster_size': 3,
                    'cluster_distance': 0.3
                })
            
            # Start monitoring thread if real-time
            if self.config['real_time_detection']:
                self._start_monitoring_thread()
            
            self.state['is_initialized'] = True
            print("[Eidolon Drop-off] Analyzer initialized successfully")
            
        except Exception as e:
            print(f"[Eidolon Drop-off] Initialization failed: {e}")
            raise
    
    def _initialize_models(self):
        """Initialize machine learning models"""
        
        # Detection model
        if self.config['detection_model'] == 'xgboost':
            self.models['detection'] = xgb.XGBClassifier(
                n_estimators=100,
                max_depth=6,
                learning_rate=0.1,
                subsample=0.8,
                colsample_bytree=0.8,
                use_label_encoder=False,
                eval_metric='logloss'
            )
        elif self.config['detection_model'] == 'lightgbm':
            self.models['detection'] = lgb.LGBMClassifier(
                n_estimators=100,
                max_depth=6,
                learning_rate=0.1,
                subsample=0.8,
                colsample_bytree=0.8
            )
        elif self.config['detection_model'] == 'rf':
            self.models['detection'] = RandomForestClassifier(
                n_estimators=100,
                max_depth=10,
                random_state=42
            )
        
        # Prediction model (LSTM for time series)
        self.models['prediction'] = self._create_lstm_model()
        
        # Anomaly detection
        self.models['anomaly'] = IsolationForest(
            contamination=0.1,
            random_state=42
        )
        
        # Recovery prediction
        self.models['recovery'] = GradientBoostingClassifier(
            n_estimators=50,
            max_depth=4,
            random_state=42
        )
    
    def _create_lstm_model(self) -> nn.Module:
        """Create LSTM model for time series prediction"""
        
        class LSTMPredictor(nn.Module):
            def __init__(self, input_size=10, hidden_size=64, num_layers=2, output_size=1):
                super().__init__()
                self.lstm = nn.LSTM(
                    input_size=input_size,
                    hidden_size=hidden_size,
                    num_layers=num_layers,
                    batch_first=True,
                    dropout=0.2 if num_layers > 1 else 0
                )
                self.fc = nn.Sequential(
                    nn.Linear(hidden_size, 32),
                    nn.ReLU(),
                    nn.Dropout(0.2),
                    nn.Linear(32, output_size),
                    nn.Sigmoid()
                )
            
            def forward(self, x):
                lstm_out, _ = self.lstm(x)
                last_output = lstm_out[:, -1, :]
                return self.fc(last_output)
        
        return LSTMPredictor()
    
    def _load_pretrained_models(self):
        """Load pre-trained models from disk"""
        try:
            # Try to load detection model
            model_path = "models/dropoff_detection/model.pkl"
            with open(model_path, 'rb') as f:
                self.models['detection'] = pickle.load(f)
            print("[Eidolon Drop-off] Loaded pre-trained detection model")
        except:
            print("[Eidolon Drop-off] No pre-trained model found, using fresh model")
        
        try:
            # Try to load LSTM weights
            lstm_path = "models/dropoff_prediction/lstm_weights.pt"
            if hasattr(self.models['prediction'], 'load_state_dict'):
                self.models['prediction'].load_state_dict(torch.load(lstm_path))
                self.models['prediction'].eval()
                print("[Eidolon Drop-off] Loaded pre-trained LSTM model")
        except:
            pass
    
    def _start_monitoring_thread(self):
        """Start real-time monitoring thread"""
        import threading
        
        def monitoring_loop():
            while self.state['is_monitoring']:
                try:
                    # Process buffered data
                    self._process_buffered_data()
                    
                    # Update predictions
                    self._update_predictions()
                    
                    # Apply interventions if enabled
                    if self.config['auto_intervention']:
                        self._apply_interventions()
                    
                    # Sleep for update interval
                    threading.Event().wait(self.config['update_interval'])
                    
                except Exception as e:
                    print(f"[Eidolon Drop-off] Monitoring error: {e}")
        
        self.monitoring_thread = threading.Thread(target=monitoring_loop, daemon=True)
        self.state['is_monitoring'] = True
        self.monitoring_thread.start()
        print("[Eidolon Drop-off] Started real-time monitoring")
    
    def process_session_data(self, session_id: str, data: Dict[str, Any]) -> Optional[DropOffEvent]:
        """
        Process session data and detect drop-off events
        
        Args:
            session_id: Unique session identifier
            data: Dictionary containing biometric and cognitive data
            
        Returns:
            DropOffEvent if detected, None otherwise
        """
        try:
            # Validate input
            if not self._validate_session_data(data):
                return None
            
            # Update session buffer
            self._update_session_buffer(session_id, data)
            
            # Extract features
            features = self._extract_features(session_id, data)
            
            # Detect drop-off
            event = self._detect_drop_off(session_id, features, data)
            
            if event:
                # Store event
                self.state['events'].append(event)
                
                # Update patterns
                self._update_patterns(event)
                
                # Make predictions
                self._make_predictions(session_id)
                
                # Update performance metrics
                self._update_performance_metrics(event)
                
                # Export if needed
                if len(self.state['events']) % 100 == 0:
                    self._export_data()
                
                return event
            
            return None
            
        except Exception as e:
            print(f"[Eidolon Drop-off] Error processing session data: {e}")
            return None
    
    def _validate_session_data(self, data: Dict[str, Any]) -> bool:
        """Validate session data structure"""
        required_fields = ['timestamp', 'biometrics']
        
        for field in required_fields:
            if field not in data:
                return False
        
        # Check biometrics structure
        biometrics = data['biometrics']
        if not isinstance(biometrics, dict):
            return False
        
        # Check for at least some cognitive metrics
        cognitive_fields = ['attention_score', 'cognitive_load', 'emotional_valence', 'arousal']
        if not any(field in biometrics for field in cognitive_fields):
            return False
        
        return True
    
    def _update_session_buffer(self, session_id: str, data: Dict[str, Any]):
        """Update session buffer with new data"""
        buffer = self.session_buffers[session_id]
        
        # Store basic metrics
        biometrics = data['biometrics']
        buffer['attention'].append(biometrics.get('attention_score', 0.5))
        buffer['cognitive_load'].append(biometrics.get('cognitive_load', 0.5))
        buffer['emotional_valence'].append(biometrics.get('emotional_valence', 0.0))
        buffer['arousal'].append(biometrics.get('arousal', 0.5))
        
        # Store full biometrics
        buffer['biometrics'].append(biometrics)
        
        # Store timestamp
        timestamp = data.get('timestamp')
        if isinstance(timestamp, str):
            timestamp = datetime.fromisoformat(timestamp)
        buffer['timestamps'].append(timestamp or datetime.now())
        
        # Update session state
        if session_id not in self.state['sessions']:
            self.state['sessions'][session_id] = {
                'start_time': datetime.now(),
                'last_update': datetime.now(),
                'event_count': 0,
                'total_duration': 0.0,
                'current_state': 'active'
            }
        
        self.state['sessions'][session_id]['last_update'] = datetime.now()
    
    def _extract_features(self, session_id: str, data: Dict[str, Any]) -> np.ndarray:
        """Extract features for drop-off detection"""
        buffer = self.session_buffers[session_id]
        
        features = []
        
        # 1. Current values
        biometrics = data['biometrics']
        features.extend([
            biometrics.get('attention_score', 0.5),
            biometrics.get('cognitive_load', 0.5),
            biometrics.get('emotional_valence', 0.0),
            biometrics.get('arousal', 0.5),
            biometrics.get('engagement', 0.5),
            biometrics.get('confusion', 0.0)
        ])
        
        # 2. Statistical features from buffer
        if len(buffer['attention']) >= self.config['window_size']:
            attention_vals = list(buffer['attention'])
            
            # Mean, std, min, max
            features.extend([
                np.mean(attention_vals),
                np.std(attention_vals),
                np.min(attention_vals),
                np.max(attention_vals)
            ])
            
            # Rate of change
            if len(attention_vals) > 1:
                roc = np.diff(attention_vals)
                features.extend([
                    np.mean(roc),
                    np.std(roc),
                    np.min(roc),
                    np.max(roc)
                ])
            
            # Trend (linear regression slope)
            x = np.arange(len(attention_vals))
            slope = np.polyfit(x, attention_vals, 1)[0]
            features.append(slope)
            
            # Volatility (rolling std of ROC)
            if len(roc) >= 5:
                rolling_std = pd.Series(roc).rolling(5).std().dropna()
                features.append(rolling_std.iloc[-1] if not rolling_std.empty else 0)
        
        # 3. Temporal features
        if buffer['timestamps']:
            timestamps = list(buffer['timestamps'])
            session_duration = (timestamps[-1] - timestamps[0]).total_seconds()
            features.append(session_duration)
            
            # Time since last event
            if self.state['events']:
                last_event = max(self.state['events'], key=lambda e: e.timestamp)
                time_since_event = (datetime.now() - last_event.timestamp).total_seconds()
                features.append(time_since_event)
        
        # 4. Context features
        context = data.get('context', {})
        features.extend([
            1 if context.get('device_type') == 'mobile' else 0,
            1 if context.get('environment') == 'noisy' else 0,
            context.get('time_of_day', 12) / 24.0,
            datetime.now().weekday() / 7.0
        ])
        
        # 5. Derived features
        # Cognitive strain = cognitive_load * (1 - attention)
        cognitive_strain = biometrics.get('cognitive_load', 0.5) * (1 - biometrics.get('attention_score', 0.5))
        features.append(cognitive_strain)
        
        # Emotional imbalance = abs(emotional_valence) * arousal
        emotional_imbalance = abs(biometrics.get('emotional_valence', 0.0)) * biometrics.get('arousal', 0.5)
        features.append(emotional_imbalance)
        
        # Convert to numpy array
        features_array = np.array(features, dtype=np.float32)
        
        # Handle NaN values
        features_array = np.nan_to_num(features_array, nan=0.0)
        
        return features_array
    
    def _detect_drop_off(self, session_id: str, features: np.ndarray, 
                         data: Dict[str, Any]) -> Optional[DropOffEvent]:
        """Detect drop-off event from features"""
        
        # Rule-based detection
        rule_based_event = self._rule_based_detection(session_id, features, data)
        
        # Model-based detection
        model_based_event = self._model_based_detection(session_id, features, data)
        
        # Combine detections
        event = self._combine_detections(rule_based_event, model_based_event, features)
        
        if event:
            # Update session state
            self.state['sessions'][session_id]['event_count'] += 1
            self.state['sessions'][session_id]['last_event'] = event.timestamp
            
            # Determine drop-off type
            event.dropoff_type = self._classify_dropoff_type(event, features)
            
            # Calculate severity
            event.severity = self._calculate_severity(event, features)
            
            # Calculate confidence
            event.confidence = self._calculate_confidence(event, features)
            
            # Store biometric signals
            event.biometric_signals = data['biometrics'].copy()
            event.context = data.get('context', {}).copy()
            
            print(f"[Eidolon Drop-off] Detected {event.dropoff_type.value} "
                  f"(severity: {event.severity:.2f}, confidence: {event.confidence:.2f})")
        
        return event
    
    def _rule_based_detection(self, session_id: str, features: np.ndarray, 
                             data: Dict[str, Any]) -> Optional[DropOffEvent]:
        """Rule-based drop-off detection"""
        
        biometrics = data['biometrics']
        buffer = self.session_buffers[session_id]
        
        # Check individual thresholds
        attention_low = biometrics.get('attention_score', 0.5) < self.config['attention_threshold']
        cognitive_high = biometrics.get('cognitive_load', 0.5) > self.config['cognitive_load_threshold']
        valence_low = biometrics.get('emotional_valence', 0.0) < self.config['emotional_valence_threshold']
        
        # Check sustained drop
        if len(buffer['attention']) >= self.config['window_size']:
            attention_vals = list(buffer['attention'])
            sustained_low = np.mean(attention_vals[-5:]) < self.config['attention_threshold'] * 1.2
        else:
            sustained_low = False
        
        # Check rapid decline
        if len(buffer['attention']) >= 3:
            roc = np.diff(list(buffer['attention'])[-3:])
            rapid_decline = np.mean(roc) < -0.1
        else:
            rapid_decline = False
        
        # Determine if drop-off occurred
        if any([attention_low, cognitive_high, valence_low, sustained_low, rapid_decline]):
            event_id = f"dropoff_{session_id}_{int(datetime.now().timestamp() * 1000)}"
            
            return DropOffEvent(
                event_id=event_id,
                session_id=session_id,
                user_id_hash=data.get('user_id_hash', ''),
                dropoff_type=DropOffType.UNKNOWN,
                timestamp=datetime.now(),
                duration=0.0,
                severity=0.5,
                confidence=0.6,
                biometric_signals={},
                context={}
            )
        
        return None
    
    def _model_based_detection(self, session_id: str, features: np.ndarray,
                              data: Dict[str, Any]) -> Optional[DropOffEvent]:
        """Model-based drop-off detection"""
        
        if self.models['detection'] is None:
            return None
        
        try:
            # Prepare features for model
            X = features.reshape(1, -1)
            
            # Scale features
            if hasattr(self.feature_processors['scaler'], 'n_samples_seen_'):
                X_scaled = self.feature_processors['scaler'].transform(X)
            else:
                X_scaled = X
            
            # Predict
            if hasattr(self.models['detection'], 'predict_proba'):
                proba = self.models['detection'].predict_proba(X_scaled)[0]
                prediction = proba[1] > self.config['prediction_confidence']
                confidence = proba[1]
            else:
                prediction = self.models['detection'].predict(X_scaled)[0]
                confidence = 0.7
            
            if prediction:
                event_id = f"dropoff_{session_id}_{int(datetime.now().timestamp() * 1000)}"
                
                return DropOffEvent(
                    event_id=event_id,
                    session_id=session_id,
                    user_id_hash=data.get('user_id_hash', ''),
                    dropoff_type=DropOffType.UNKNOWN,
                    timestamp=datetime.now(),
                    duration=0.0,
                    severity=0.5,
                    confidence=float(confidence),
                    biometric_signals={},
                    context={}
                )
        
        except Exception as e:
            print(f"[Eidolon Drop-off] Model detection error: {e}")
        
        return None
    
    def _combine_detections(self, rule_event: Optional[DropOffEvent],
                           model_event: Optional[DropOffEvent],
                           features: np.ndarray) -> Optional[DropOffEvent]:
        """Combine rule-based and model-based detections"""
        
        if rule_event and model_event:
            # Both detected - use model confidence
            combined_event = model_event
            combined_event.confidence = max(rule_event.confidence, model_event.confidence)
            return combined_event
        
        elif rule_event:
            # Only rule-based detection
            return rule_event
        
        elif model_event:
            # Only model-based detection
            return model_event
        
        return None
    
    def _classify_dropoff_type(self, event: DropOffEvent, features: np.ndarray) -> DropOffType:
        """Classify the type of drop-off"""
        
        # Extract relevant features
        attention = event.biometric_signals.get('attention_score', 0.5)
        cognitive_load = event.biometric_signals.get('cognitive_load', 0.5)
        emotional_valence = event.biometric_signals.get('emotional_valence', 0.0)
        arousal = event.biometric_signals.get('arousal', 0.5)
        confusion = event.biometric_signals.get('confusion', 0.0)
        
        # Classification rules
        if attention < 0.2 and cognitive_load > 0.8:
            return DropOffType.COGNITIVE_OVERLOAD
        
        elif attention < 0.3 and arousal < 0.3:
            return DropOffType.FATIGUE
        
        elif emotional_valence < -0.6:
            return DropOffType.EMOTIONAL_DISENGAGEMENT
        
        elif confusion > 0.7:
            return DropOffType.CONFUSION
        
        elif attention < 0.4 and cognitive_load < 0.4:
            return DropOffType.DISTRACTION
        
        elif attention < 0.3:
            return DropOffType.ATTENTION_LOSS
        
        # Check context for technical issues
        context = event.context
        if context.get('technical_issue') or context.get('connection_quality', 1) < 0.3:
            return DropOffType.TECHNICAL_ISSUE
        
        if context.get('environment_noise', 0) > 0.7:
            return DropOffType.ENVIRONMENTAL
        
        return DropOffType.UNKNOWN
    
    def _calculate_severity(self, event: DropOffEvent, features: np.ndarray) -> float:
        """Calculate drop-off severity (0-1)"""
        
        severity = 0.0
        weights = {
            'attention': 0.3,
            'cognitive_load': 0.25,
            'emotional_valence': 0.2,
            'duration': 0.15,
            'context': 0.1
        }
        
        # Attention component
        attention = event.biometric_signals.get('attention_score', 0.5)
        attention_severity = (0.5 - attention) * 2  # 0-1 scale
        severity += attention_severity * weights['attention']
        
        # Cognitive load component
        cognitive_load = event.biometric_signals.get('cognitive_load', 0.5)
        cognitive_severity = max(0, cognitive_load - 0.5) * 2
        severity += cognitive_severity * weights['cognitive_load']
        
        # Emotional valence component
        emotional_valence = event.biometric_signals.get('emotional_valence', 0.0)
        emotional_severity = max(0, -emotional_valence) * 2  # Negative valence increases severity
        severity += emotional_severity * weights['emotional_valence']
        
        # Duration component (if available)
        if event.duration > 0:
            duration_severity = min(1.0, event.duration / 30.0)  # 30 seconds = max severity
            severity += duration_severity * weights['duration']
        
        # Context component
        context = event.context
        context_severity = 0.0
        if context.get('environment_noise', 0) > 0.5:
            context_severity += 0.3
        if context.get('time_pressure', 0) > 0.5:
            context_severity += 0.3
        if context.get('task_difficulty', 0) > 0.7:
            context_severity += 0.4
        
        severity += min(1.0, context_severity) * weights['context']
        
        return min(1.0, severity)
    
    def _calculate_confidence(self, event: DropOffEvent, features: np.ndarray) -> float:
        """Calculate detection confidence (0-1)"""
        
        confidence = event.confidence  # Start with base confidence
        
        # Increase confidence based on feature strength
        attention = event.biometric_signals.get('attention_score', 0.5)
        if attention < 0.2:
            confidence += 0.2
        elif attention < 0.3:
            confidence += 0.1
        
        cognitive_load = event.biometric_signals.get('cognitive_load', 0.5)
        if cognitive_load > 0.8:
            confidence += 0.15
        
        # Decrease confidence if signals are weak
        if 0.3 <= attention <= 0.7 and 0.3 <= cognitive_load <= 0.7:
            confidence *= 0.8
        
        # Consider session history
        session_events = [e for e in self.state['events'] if e.session_id == event.session_id]
        if len(session_events) > 0:
            # If this session has history, confidence increases
            confidence = min(1.0, confidence * (1 + len(session_events) * 0.05))
        
        return min(1.0, confidence)
    
    def _update_patterns(self, event: DropOffEvent):
        """Update drop-off patterns"""
        
        # Find similar recent events
        similar_events = []
        for existing_event in self.state['events'][-100:]:  # Check last 100 events
            if existing_event.session_id == event.session_id:
                continue
            
            # Calculate similarity
            similarity = self._calculate_event_similarity(event, existing_event)
            
            if similarity > 0.7:
                similar_events.append((existing_event, similarity))
        
        # Check if event belongs to existing pattern
        matched_pattern = None
        for pattern in self.state['patterns']:
            pattern_similarity = self._calculate_pattern_similarity(event, pattern)
            if pattern_similarity > 0.6:
                matched_pattern = pattern
                break
        
        if matched_pattern:
            # Add event to existing pattern
            matched_pattern.events.append(event)
            
            # Update pattern features
            self._update_pattern_features(matched_pattern)
            
        elif len(similar_events) >= self.config['pattern_min_events'] - 1:
            # Create new pattern
            pattern_id = f"pattern_{len(self.state['patterns']) + 1:06d}"
            new_pattern = DropOffPattern(
                pattern_id=pattern_id,
                events=[event] + [e for e, _ in similar_events[:3]]
            )
            
            # Calculate pattern metrics
            self._calculate_pattern_metrics(new_pattern)
            
            # Cluster if enabled
            if self.models['clustering']:
                self._cluster_pattern(new_pattern)
            
            self.state['patterns'].append(new_pattern)
            
            print(f"[Eidolon Drop-off] Created new pattern {pattern_id} "
                  f"with {len(new_pattern.events)} events")
    
    def _calculate_event_similarity(self, event1: DropOffEvent, event2: DropOffEvent) -> float:
        """Calculate similarity between two events"""
        
        similarity = 0.0
        
        # Type similarity
        if event1.dropoff_type == event2.dropoff_type:
            similarity += 0.3
        
        # Severity similarity
        severity_diff = abs(event1.severity - event2.severity)
        similarity += (1 - severity_diff) * 0.3
        
        # Temporal proximity (within 1 hour)
        time_diff = abs((event1.timestamp - event2.timestamp).total_seconds())
        if time_diff < 3600:
            time_similarity = 1 - (time_diff / 3600)
            similarity += time_similarity * 0.2
        
        # Biometric similarity
        bio1 = event1.biometric_signals
        bio2 = event2.biometric_signals
        
        common_keys = set(bio1.keys()) & set(bio2.keys())
        if common_keys:
            bio_similarities = []
            for key in common_keys:
                if isinstance(bio1[key], (int, float)) and isinstance(bio2[key], (int, float)):
                    diff = abs(bio1[key] - bio2[key])
                    bio_similarities.append(1 - min(1.0, diff))
            
            if bio_similarities:
                bio_similarity = np.mean(bio_similarities)
                similarity += bio_similarity * 0.2
        
        return min(1.0, similarity)
    
    def _calculate_pattern_similarity(self, event: DropOffEvent, pattern: DropOffPattern) -> float:
        """Calculate similarity between event and pattern"""
        
        if not pattern.events:
            return 0.0
        
        # Calculate similarities to all events in pattern
        similarities = []
        for pattern_event in pattern.events[-5:]:  # Check last 5 events
            similarity = self._calculate_event_similarity(event, pattern_event)
            similarities.append(similarity)
        
        return np.mean(similarities) if similarities else 0.0
    
    def _update_pattern_features(self, pattern: DropOffPattern):
        """Update pattern features"""
        
        if not pattern.events:
            return
        
        # Extract features from events
        features = []
        for event in pattern.events:
            event_features = [
                event.severity,
                event.confidence,
                1.0 if event.dropoff_type == DropOffType.ATTENTION_LOSS else 0.0,
                1.0 if event.dropoff_type == DropOffType.COGNITIVE_OVERLOAD else 0.0,
                1.0 if event.dropoff_type == DropOffType.EMOTIONAL_DISENGAGEMENT else 0.0,
            ]
            
            # Add biometric means
            biometrics = event.biometric_signals
            event_features.extend([
                biometrics.get('attention_score', 0.5),
                biometrics.get('cognitive_load', 0.5),
                biometrics.get('emotional_valence', 0.0),
                biometrics.get('arousal', 0.5)
            ])
            
            features.append(event_features)
        
        pattern.features = np.array(features)
        
        # Update metrics
        self._calculate_pattern_metrics(pattern)
    
    def _calculate_pattern_metrics(self, pattern: DropOffPattern):
        """Calculate pattern metrics"""
        
        pattern.metrics = {
            'event_count': len(pattern.events),
            'frequency': pattern.frequency,
            'average_severity': pattern.average_severity,
            'average_confidence': pattern.average_confidence,
            'type_distribution': defaultdict(int)
        }
        
        # Count drop-off types
        for event in pattern.events:
            pattern.metrics['type_distribution'][event.dropoff_type.value] += 1
        
        # Calculate temporal metrics
        if len(pattern.events) >= 2:
            timestamps = [e.timestamp for e in pattern.events]
            intervals = []
            for i in range(1, len(timestamps)):
                interval = (timestamps[i] - timestamps[i-1]).total_seconds()
                intervals.append(interval)
            
            pattern.metrics['average_interval'] = np.mean(intervals) if intervals else 0
            pattern.metrics['interval_std'] = np.std(intervals) if len(intervals) > 1 else 0
            
            # Check for periodicity
            if len(intervals) >= 3:
                pattern.metrics['periodicity'] = np.std(intervals) / np.mean(intervals) < 0.3
        
        # Identify predictive signals
        pattern.predictive_signals = self._identify_predictive_signals(pattern)
        
        # Suggest interventions
        pattern.intervention_strategies = self._suggest_interventions(pattern)
    
    def _cluster_pattern(self, pattern: DropOffPattern):
        """Cluster pattern with similar patterns"""
        
        if not pattern.features is None and self.models['clustering']:
            # Prepare pattern data for clustering
            pattern_data = {
                'pattern_id': pattern.pattern_id,
                'features': pattern.features.mean(axis=0) if len(pattern.features.shape) > 1 else pattern.features,
                'metrics': pattern.metrics,
                'timestamp': datetime.now().isoformat()
            }
            
            # Process with clustering algorithm
            result = self.models['clustering'].process_pattern(pattern_data)
            
            if result and len(result) > 1:
                pattern.cluster_id = result[1]  # cluster_id from result
    
    def _identify_predictive_signals(self, pattern: DropOffPattern) -> List[str]:
        """Identify signals that predict drop-off"""
        
        signals = []
        
        # Analyze events for common precursors
        if len(pattern.events) >= 3:
            # Check attention decline before drop-off
            attention_declines = []
            for event in pattern.events:
                # Look at attention in buffer before event
                session_id = event.session_id
                buffer = self.session_buffers.get(session_id)
                
                if buffer and len(buffer['attention']) >= 5:
                    attention_before = list(buffer['attention'])[-5:-1]
                    if len(attention_before) >= 2:
                        decline = attention_before[0] - attention_before[-1]
                        if decline > 0.1:
                            attention_declines.append(True)
            
            if len(attention_declines) > len(pattern.events) * 0.7:
                signals.append('attention_decline')
            
            # Check cognitive load increase
            cognitive_increases = []
            for event in pattern.events:
                session_id = event.session_id
                buffer = self.session_buffers.get(session_id)
                
                if buffer and len(buffer['cognitive_load']) >= 5:
                    load_before = list(buffer['cognitive_load'])[-5:-1]
                    if len(load_before) >= 2:
                        increase = load_before[-1] - load_before[0]
                        if increase > 0.1:
                            cognitive_increases.append(True)
            
            if len(cognitive_increases) > len(pattern.events) * 0.6:
                signals.append('cognitive_load_increase')
            
            # Check emotional valence drop
            valence_drops = []
            for event in pattern.events:
                session_id = event.session_id
                buffer = self.session_buffers.get(session_id)
                
                if buffer and len(buffer['emotional_valence']) >= 5:
                    valence_before = list(buffer['emotional_valence'])[-5:-1]
                    if len(valence_before) >= 2:
                        drop = valence_before[0] - valence_before[-1]
                        if drop > 0.15:
                            valence_drops.append(True)
            
            if len(valence_drops) > len(pattern.events) * 0.5:
                signals.append('emotional_valence_drop')
        
        return signals
    
    def _suggest_interventions(self, pattern: DropOffPattern) -> List[str]:
        """Suggest intervention strategies for pattern"""
        
        interventions = []
        dropoff_types = [e.dropoff_type for e in pattern.events]
        
        # Most common drop-off type
        if dropoff_types:
            common_type = max(set(dropoff_types), key=dropoff_types.count)
            
            if common_type == DropOffType.ATTENTION_LOSS:
                interventions.extend([
                    'attention_redirect',
                    'micro_interaction',
                    'visual_cue',
                    'auditory_alert'
                ])
            
            elif common_type == DropOffType.COGNITIVE_OVERLOAD:
                interventions.extend([
                    'complexity_reduction',
                    'information_chunking',
                    'pause_suggestion',
                    'progress_visualization'
                ])
            
            elif common_type == DropOffType.EMOTIONAL_DISENGAGEMENT:
                interventions.extend([
                    'emotional_recalibration',
                    'positive_reinforcement',
                    'mood_elevation',
                    'empathy_display'
                ])
            
            elif common_type == DropOffType.FATIGUE:
                interventions.extend([
                    'rest_suggestion',
                    'pacing_adjustment',
                    'environment_optimization',
                    'energy_conservation'
                ])
        
        # Add general interventions
        interventions.extend([
            'contextual_reminder',
            'goal_reinforcement',
            'progress_update',
            'social_validation'
        ])
        
        return list(set(interventions))[:5]  # Return top 5 unique interventions
    
    def _make_predictions(self, session_id: str):
        """Make predictions about future drop-offs"""
        
        buffer = self.session_buffers.get(session_id)
        if not buffer or len(buffer['attention']) < self.config['window_size']:
            return
        
        # Prepare time series data
        attention_series = list(buffer['attention'])
        cognitive_series = list(buffer['cognitive_load'])
        
        # Use LSTM for prediction if available
        if self.models['prediction'] is not None:
            try:
                # Prepare input sequence
                sequence = self._prepare_prediction_sequence(session_id)
                
                if sequence is not None:
                    # Make prediction
                    with torch.no_grad():
                        prediction = self.models['prediction'](sequence)
                    
                    # Store prediction
                    self.state['predictions'][session_id] = {
                        'timestamp': datetime.now(),
                        'prediction': float(prediction.item()),
                        'confidence': 0.8,  # Could be calculated from model
                        'horizon': self.config['prediction_horizon']
                    }
                    
                    # Check if intervention is needed
                    if float(prediction.item()) > 0.7:
                        self._schedule_intervention(session_id, 'predictive')
            
            except Exception as e:
                print(f"[Eidolon Drop-off] Prediction error: {e}")
    
    def _prepare_prediction_sequence(self, session_id: str) -> Optional[torch.Tensor]:
        """Prepare sequence for LSTM prediction"""
        
        buffer = self.session_buffers[session_id]
        
        # Need enough data
        if len(buffer['attention']) < self.config['window_size']:
            return None
        
        # Create feature sequence
        sequence = []
        for i in range(self.config['window_size']):
            features = [
                list(buffer['attention'])[i],
                list(buffer['cognitive_load'])[i],
                list(buffer['emotional_valence'])[i],
                list(buffer['arousal'])[i]
            ]
            sequence.append(features)
        
        # Convert to tensor
        sequence_tensor = torch.tensor(sequence, dtype=torch.float32)
        sequence_tensor = sequence_tensor.unsqueeze(0)  # Add batch dimension
        
        return sequence_tensor
    
    def _schedule_intervention(self, session_id: str, trigger: str):
        """Schedule intervention for session"""
        
        # Check cooldown
        recent_interventions = [
            i for i in self.state['interventions']
            if i['session_id'] == session_id and 
            (datetime.now() - i['timestamp']).total_seconds() < self.config['intervention_cooldown']
        ]
        
        if len(recent_interventions) > 0:
            return
        
        # Check max interventions
        session_interventions = [
            i for i in self.state['interventions']
            if i['session_id'] == session_id
        ]
        
        if len(session_interventions) >= self.config['max_interventions_per_session']:
            return
        
        # Select intervention strategy
        strategy = self._select_intervention_strategy(session_id)
        
        # Schedule intervention
        intervention = {
            'session_id': session_id,
            'strategy': strategy,
            'trigger': trigger,
            'timestamp': datetime.now(),
            'applied': False,
            'effective': None
        }
        
        self.state['interventions'].append(intervention)
        
        print(f"[Eidolon Drop-off] Scheduled {strategy} intervention for session {session_id}")
    
    def _select_intervention_strategy(self, session_id: str) -> str:
        """Select intervention strategy for session"""
        
        # Get recent events for this session
        session_events = [e for e in self.state['events'] if e.session_id == session_id]
        
        if session_events:
            # Use most recent event type
            last_event = session_events[-1]
            
            if last_event.dropoff_type == DropOffType.ATTENTION_LOSS:
                return 'attention_redirect'
            elif last_event.dropoff_type == DropOffType.COGNITIVE_OVERLOAD:
                return 'complexity_reduction'
            elif last_event.dropoff_type == DropOffType.EMOTIONAL_DISENGAGEMENT:
                return 'emotional_recalibration'
        
        # Default strategy
        return 'contextual_reminder'
    
    def _apply_interventions(self):
        """Apply scheduled interventions"""
        
        for intervention in self.state['interventions']:
            if not intervention['applied']:
                # Apply intervention
                self._apply_intervention(intervention)
                intervention['applied'] = True
    
    def _apply_intervention(self, intervention: Dict[str, Any]):
        """Apply a specific intervention"""
        
        # This would interface with the EIDOLON intervention system
        # For now, just log the intervention
        
        print(f"[Eidolon Drop-off] Applying {intervention['strategy']} "
              f"to session {intervention['session_id']}")
        
        # In production, this would trigger actual interventions
        # like UI changes, notifications, content adjustments, etc.
    
    def _process_buffered_data(self):
        """Process buffered session data"""
        
        # This would process data from streaming buffers
        # For now, it's a placeholder
        
        pass
    
    def _update_predictions(self):
        """Update real-time predictions"""
        
        # Update predictions for all active sessions
        for session_id in list(self.session_buffers.keys()):
            self._make_predictions(session_id)
    
    def _update_performance_metrics(self, event: DropOffEvent):
        """Update performance metrics"""
        
        self.state['performance_metrics']['detection_count'].append({
            'timestamp': datetime.now(),
            'count': len(self.state['events'])
        })
        
        self.state['performance_metrics']['severity_distribution'].append({
            'timestamp': datetime.now(),
            'severity': event.severity
        })
        
        self.state['performance_metrics']['type_distribution'].append({
            'timestamp': datetime.now(),
            'type': event.dropoff_type.value
        })
    
    def _export_data(self):
        """Export data for analysis"""
        
        if len(self.state['events']) % self.config['export_interval'] != 0:
            return
        
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        
        # Export events
        events_data = [e.to_dict() for e in self.state['events']]
        
        with open(f'export/dropoff_events_{timestamp}.json', 'w') as f:
            json.dump(events_data, f, indent=2)
        
        # Export patterns
        patterns_data = [p.to_dict() for p in self.state['patterns']]
        
        with open(f'export/dropoff_patterns_{timestamp}.json', 'w') as f:
            json.dump(patterns_data, f, indent=2)
        
        print(f"[Eidolon Drop-off] Exported data at {timestamp}")
    
    def get_session_insights(self, session_id: str) -> Dict[str, Any]:
        """Get insights for a specific session"""
        
        session_events = [e for e in self.state['events'] if e.session_id == session_id]
        session_buffer = self.session_buffers.get(session_id, {})
        
        if not session_events and not session_buffer:
            return {'error': 'Session not found'}
        
        insights = {
            'session_id': session_id,
            'event_count': len(session_events),
            'current_state': self.state['sessions'].get(session_id, {}).get('current_state', 'unknown'),
            'last_update': self.state['sessions'].get(session_id, {}).get('last_update'),
            'dropoff_types': defaultdict(int),
            'severity_stats': {},
            'recent_signals': {},
            'predictions': self.state['predictions'].get(session_id),
            'scheduled_interventions': [
                i for i in self.state['interventions']
                if i['session_id'] == session_id and not i['applied']
            ]
        }
        
        # Analyze drop-off types
        for event in session_events:
            insights['dropoff_types'][event.dropoff_type.value] += 1
        
        # Calculate severity statistics
        if session_events:
            severities = [e.severity for e in session_events]
            insights['severity_stats'] = {
                'mean': np.mean(severities),
                'std': np.std(severities),
                'min': np.min(severities),
                'max': np.max(severities),
                'last': severities[-1] if severities else 0
            }
        
        # Analyze recent signals
        if session_buffer and len(session_buffer.get('attention', [])) >= 10:
            attention = list(session_buffer['attention'])[-10:]
            cognitive_load = list(session_buffer['cognitive_load'])[-10:]
            
            insights['recent_signals'] = {
                'attention_trend': 'increasing' if attention[-1] > attention[0] else 'decreasing',
                'attention_volatility': np.std(attention),
                'cognitive_trend': 'increasing' if cognitive_load[-1] > cognitive_load[0] else 'decreasing',
                'strain_indicator': np.mean(cognitive_load) * (1 - np.mean(attention))
            }
        
        # Calculate risk score
        risk_score = self._calculate_session_risk(session_id)
        insights['risk_score'] = risk_score
        
        # Generate recommendations
        insights['recommendations'] = self._generate_session_recommendations(session_id, insights)
        
        return insights
    
    def _calculate_session_risk(self, session_id: str) -> float:
        """Calculate risk score for session (0-1)"""
        
        session_events = [e for e in self.state['events'] if e.session_id == session_id]
        session_buffer = self.session_buffers.get(session_id, {})
        
        risk = 0.0
        
        # Event frequency
        if session_events:
            if len(session_events) >= 3:
                risk += 0.3
            elif len(session_events) >= 1:
                risk += 0.15
        
        # Recent events
        if session_events:
            last_event = max(session_events, key=lambda e: e.timestamp)
            time_since_event = (datetime.now() - last_event.timestamp).total_seconds()
            
            if time_since_event < 300:  # 5 minutes
                risk += 0.2
            elif time_since_event < 900:  # 15 minutes
                risk += 0.1
        
        # Signal quality
        if session_buffer and len(session_buffer.get('attention', [])) >= 5:
            attention = list(session_buffer['attention'])[-5:]
            
            # Low attention increases risk
            if np.mean(attention) < 0.3:
                risk += 0.2
            elif np.mean(attention) < 0.5:
                risk += 0.1
            
            # Declining attention increases risk
            if len(attention) >= 3:
                trend = np.polyfit(range(len(attention)), attention, 1)[0]
                if trend < -0.05:
                    risk += 0.15
        
        # Predictions
        prediction = self.state['predictions'].get(session_id)
        if prediction and prediction['prediction'] > 0.6:
            risk += 0.15
        
        return min(1.0, risk)
    
    def _generate_session_recommendations(self, session_id: str, 
                                         insights: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Generate recommendations for session"""
        
        recommendations = []
        
        # High risk recommendation
        if insights.get('risk_score', 0) > 0.7:
            recommendations.append({
                'type': 'high_risk',
                'priority': 'critical',
                'message': 'Session shows high drop-off risk. Consider immediate intervention.',
                'action': 'apply_immediate_intervention'
            })
        
        # Frequent drop-offs
        if insights.get('event_count', 0) >= 3:
            recommendations.append({
                'type': 'frequent_dropoffs',
                'priority': 'high',
                'message': 'Multiple drop-offs detected. Review session content and pacing.',
                'action': 'review_session_structure'
            })
        
        # Attention issues
        recent_signals = insights.get('recent_signals', {})
        if recent_signals.get('attention_trend') == 'decreasing':
            recommendations.append({
                'type': 'declining_attention',
                'priority': 'medium',
                'message': 'Attention is declining. Consider adding engagement elements.',
                'action': 'increase_engagement'
            })
        
        # Cognitive strain
        if recent_signals.get('strain_indicator', 0) > 0.3:
            recommendations.append({
                'type': 'cognitive_strain',
                'priority': 'medium',
                'message': 'High cognitive strain detected. Consider simplifying content.',
                'action': 'reduce_complexity'
            })
        
        # No recent interventions
        if not insights.get('scheduled_interventions'):
            recommendations.append({
                'type': 'preventive',
                'priority': 'low',
                'message': 'Consider preventive measures to maintain engagement.',
                'action': 'apply_preventive_measures'
            })
        
        return recommendations[:3]  # Return top 3 recommendations
    
    def get_system_metrics(self) -> Dict[str, Any]:
        """Get system-wide metrics"""
        
        total_events = len(self.state['events'])
        total_sessions = len(self.session_buffers)
        active_sessions = len([
            s for s, data in self.state['sessions'].items()
            if (datetime.now() - data['last_update']).total_seconds() < 300
        ])
        
        metrics = {
            'total_events': total_events,
            'total_sessions': total_sessions,
            'active_sessions': active_sessions,
            'patterns_detected': len(self.state['patterns']),
            'interventions_applied': len([i for i in self.state['interventions'] if i['applied']]),
            'average_severity': 0.0,
            'detection_rate': 0.0,
            'type_distribution': defaultdict(int)
        }
        
        # Calculate average severity
        if total_events > 0:
            metrics['average_severity'] = np.mean([e.severity for e in self.state['events']])
        
        # Calculate detection rate (events per active session hour)
        if active_sessions > 0 and total_events > 0:
            # Estimate session hours
            total_session_hours = active_sessions * 0.5  # Rough estimate
            metrics['detection_rate'] = total_events / max(1, total_session_hours)
        
        # Count drop-off types
        for event in self.state['events']:
            metrics['type_distribution'][event.dropoff_type.value] += 1
        
        # Model performance (if available)
        if hasattr(self.models['detection'], 'score'):
            metrics['model_accuracy'] = getattr(self.models['detection'], 'score', 0.0)
        
        # System performance
        metrics['system_performance'] = {
            'memory_usage': self._estimate_memory_usage(),
            'processing_latency': self._calculate_processing_latency(),
            'buffer_sizes': {k: len(v) for k, v in self.session_buffers.items()}
        }
        
        return metrics
    
    def _estimate_memory_usage(self) -> int:
        """Estimate memory usage in bytes"""
        
        # Rough estimation
        event_size = len(self.state['events']) * 1024  # ~1KB per event
        buffer_size = sum(len(b) for b in self.session_buffers.values()) * 100  # ~100B per buffer entry
        pattern_size = len(self.state['patterns']) * 5120  # ~5KB per pattern
        
        return event_size + buffer_size + pattern_size
    
    def _calculate_processing_latency(self) -> float:
        """Calculate average processing latency"""
        
        if not self.state['performance_metrics'].get('processing_times'):
            return 0.0
        
        times = self.state['performance_metrics']['processing_times']
        if times:
            return np.mean(times[-100:])  # Last 100 processing times
        
        return 0.0
    
    def train_models(self, training_data: List[Dict[str, Any]], 
                    validation_data: Optional[List[Dict[str, Any]]] = None):
        """Train models on historical data"""
        
        print("[Eidolon Drop-off] Starting model training...")
        
        try:
            # Prepare training data
            X_train, y_train = self._prepare_training_data(training_data)
            
            # Train detection model
            if self.models['detection'] is not None:
                self.models['detection'].fit(X_train, y_train)
                print("[Eidolon Drop-off] Detection model trained")
            
            # Train prediction model
            if self.models['prediction'] is not None and hasattr(self.models['prediction'], 'train'):
                self._train_lstm_model(training_data)
                print("[Eidolon Drop-off] Prediction model trained")
            
            # Update feature scaler
            self.feature_processors['scaler'].fit(X_train)
            
            print("[Eidolon Drop-off] Model training completed")
            
            # Evaluate on validation data if provided
            if validation_data:
                self.evaluate_models(validation_data)
        
        except Exception as e:
            print(f"[Eidolon Drop-off] Training error: {e}")
            raise
    
    def _prepare_training_data(self, data: List[Dict[str, Any]]) -> Tuple[np.ndarray, np.ndarray]:
        """Prepare training data from historical events"""
        
        X = []
        y = []
        
        for item in data:
            # Extract features (similar to real-time extraction)
            features = self._extract_training_features(item)
            
            if features is not None:
                X.append(features)
                
                # Extract label (1 = drop-off, 0 = no drop-off)
                label = 1 if item.get('dropoff_detected', False) else 0
                y.append(label)
        
        return np.array(X), np.array(y)
    
    def _extract_training_features(self, data: Dict[str, Any]) -> Optional[np.ndarray]:
        """Extract features from training data"""
        
        # Similar to real-time feature extraction, but from historical data
        # This is a simplified version
        
        features = []
        
        # Basic metrics
        biometrics = data.get('biometrics', {})
        features.extend([
            biometrics.get('attention_score', 0.5),
            biometrics.get('cognitive_load', 0.5),
            biometrics.get('emotional_valence', 0.0),
            biometrics.get('arousal', 0.5)
        ])
        
        # Context
        context = data.get('context', {})
        features.extend([
            1 if context.get('device_type') == 'mobile' else 0,
            context.get('time_of_day', 12) / 24.0
        ])
        
        # Temporal features
        timestamp = data.get('timestamp')
        if timestamp:
            if isinstance(timestamp, str):
                dt = datetime.fromisoformat(timestamp)
            else:
                dt = timestamp
            
            features.extend([
                dt.hour / 24.0,
                dt.weekday() / 7.0
            ])
        
        return np.array(features) if features else None
    
    def _train_lstm_model(self, training_data: List[Dict[str, Any]]):
        """Train LSTM model on time series data"""
        
        # This would require sequences of data, not single points
        # For now, it's a placeholder
        
        pass
    
    def evaluate_models(self, test_data: List[Dict[str, Any]]) -> Dict[str, float]:
        """Evaluate model performance on test data"""
        
        print("[Eidolon Drop-off] Evaluating models...")
        
        # Prepare test data
        X_test, y_test = self._prepare_training_data(test_data)
        
        results = {}
        
        # Evaluate detection model
        if self.models['detection'] is not None:
            try:
                y_pred = self.models['detection'].predict(X_test)
                y_pred_proba = self.models['detection'].predict_proba(X_test)[:, 1]
                
                precision, recall, f1, _ = precision_recall_fscore_support(
                    y_test, y_pred, average='binary'
                )
                auc = roc_auc_score(y_test, y_pred_proba)
                
                results['detection_model'] = {
                    'precision': precision,
                    'recall': recall,
                    'f1_score': f1,
                    'auc': auc,
                    'accuracy': np.mean(y_pred == y_test)
                }
                
                print(f"[Eidolon Drop-off] Detection model evaluation: "
                      f"F1={f1:.3f}, AUC={auc:.3f}")
                
            except Exception as e:
                print(f"[Eidolon Drop-off] Detection model evaluation error: {e}")
                results['detection_model'] = {'error': str(e)}
        
        # Evaluate prediction model
        # This would require time series evaluation
        # For now, it's a placeholder
        
        return results
    
    def save_state(self, filepath: str = None):
        """Save analyzer state to disk"""
        
        if filepath is None:
            timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            filepath = f'analyzer_state_{timestamp}.pkl'
        
        state = {
            'config': self.config,
            'state': self.state,
            'models': self.models,
            'feature_processors': self.feature_processors,
            'saved_at': datetime.now()
        }
        
        with open(filepath, 'wb') as f:
            pickle.dump(state, f)
        
        print(f"[Eidolon Drop-off] State saved to {filepath}")
        return filepath
    
    def load_state(self, filepath: str):
        """Load analyzer state from disk"""
        
        with open(filepath, 'rb') as f:
            state = pickle.load(f)
        
        self.config = state['config']
        self.state = state['state']
        self.models = state['models']
        self.feature_processors = state['feature_processors']
        
        print(f"[Eidolon Drop-off] State loaded from {filepath}")
        return self
    
    def cleanup(self, max_age_hours: int = 24):
        """Cleanup old data"""
        
        cutoff_time = datetime.now() - timedelta(hours=max_age_hours)
        
        # Clean old events
        self.state['events'] = [
            e for e in self.state['events']
            if e.timestamp > cutoff_time
        ]
        
        # Clean old sessions
        sessions_to_remove = []
        for session_id, session_data in self.state['sessions'].items():
            if session_data['last_update'] < cutoff_time:
                sessions_to_remove.append(session_id)
        
        for session_id in sessions_to_remove:
            del self.state['sessions'][session_id]
            if session_id in self.session_buffers:
                del self.session_buffers[session_id]
        
        # Clean old interventions
        self.state['interventions'] = [
            i for i in self.state['interventions']
            if i['timestamp'] > cutoff_time
        ]
        
        # Clean old predictions
        predictions_to_remove = []
        for session_id, prediction in self.state['predictions'].items():
            if prediction['timestamp'] < cutoff_time:
                predictions_to_remove.append(session_id)
        
        for session_id in predictions_to_remove:
            del self.state['predictions'][session_id]
        
        print(f"[Eidolon Drop-off] Cleanup removed {len(sessions_to_remove)} old sessions")
    
    def __del__(self):
        """Cleanup on destruction"""
        
        try:
            self.save_state()  # Auto-save on exit
        except:
            pass


# Example usage
if __name__ == "__main__":
    # Create analyzer
    analyzer = CognitiveDropOffAnalyzer()
    
    # Example session data
    session_data = {
        'session_id': 'session_123',
        'user_id_hash': 'hash123',
        'timestamp': datetime.now().isoformat(),
        'biometrics': {
            'attention_score': 0.2,  # Low attention
            'cognitive_load': 0.9,   # High cognitive load
            'emotional_valence': -0.7,  # Negative emotion
            'arousal': 0.3,
            'engagement': 0.2,
            'confusion': 0.8
        },
        'context': {
            'device_type': 'desktop',
            'environment': 'quiet',
            'time_of_day': 14.5,
            'task_difficulty': 0.7
        }
    }
    
    # Process data
    event = analyzer.process_session_data('session_123', session_data)
    
    if event:
        print(f"Detected drop-off: {event.dropoff_type.value}")
        print(f"Severity: {event.severity:.2f}")
        print(f"Confidence: {event.confidence:.2f}")
    
    # Get insights
    insights = analyzer.get_session_insights('session_123')
    print(f"Session risk: {insights.get('risk_score', 0):.2f}")
    
    # Get system metrics
    metrics = analyzer.get_system_metrics()
    print(f"Total events: {metrics['total_events']}")
    print(f"Active sessions: {metrics['active_sessions']}")