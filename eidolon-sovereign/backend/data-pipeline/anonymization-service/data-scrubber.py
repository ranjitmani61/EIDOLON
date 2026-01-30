#!/usr/bin/env python3
"""
Production-Ready Data Scrubber for EIDOLON Cognitive Platform
Real-time PII detection and anonymization with machine learning
"""

import re
import json
import logging
import hashlib
import uuid
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any, Union, Set, Tuple
from dataclasses import dataclass, asdict, field
from enum import Enum
import threading
import asyncio
import pickle
import base64

import numpy as np
from presidio_analyzer import AnalyzerEngine, PatternRecognizer, Pattern, RecognizerResult
from presidio_anonymizer import AnonymizerEngine
from presidio_anonymizer.entities import OperatorConfig
import spacy
from transformers import pipeline
from redis import asyncio as aioredis
import msgpack
from prometheus_client import Counter, Histogram, Gauge
import orjson

# Configure structured logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('/var/log/eidolon/data-scrubber.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# Prometheus metrics
RECORDS_SCRUBBED = Counter('records_scrubbed_total', 'Total records scrubbed')
PII_DETECTED = Counter('pii_detected_total', 'Total PII instances detected')
SCRUBBING_LATENCY = Histogram('scrubbing_latency_seconds', 'Data scrubbing latency')
SENSITIVE_FIELDS = Counter('sensitive_fields_detected', 'Sensitive fields by type')
ANONYMIZATION_FAILURES = Counter('anonymization_failures', 'Total anonymization failures')
MEMORY_USAGE = Gauge('scrubber_memory_usage_bytes', 'Memory usage of scrubber')

# Constants
PII_TYPES = {
    "PERSON": {"score": 0.85, "replacement": "ANONYMIZED_PERSON"},
    "EMAIL_ADDRESS": {"score": 0.95, "replacement": "anonymized@example.com"},
    "PHONE_NUMBER": {"score": 0.9, "replacement": "+1-XXX-XXX-XXXX"},
    "CREDIT_CARD": {"score": 0.99, "replacement": "XXXX-XXXX-XXXX-XXXX"},
    "IBAN_CODE": {"score": 0.95, "replacement": "XX00 XXXX 0000 0000"},
    "US_SSN": {"score": 0.98, "replacement": "XXX-XX-XXXX"},
    "IP_ADDRESS": {"score": 0.8, "replacement": "192.168.X.X"},
    "DATE_TIME": {"score": 0.7, "replacement": "2023-01-01"},
    "LOCATION": {"score": 0.75, "replacement": "ANONYMIZED_LOCATION"},
    "URL": {"score": 0.8, "replacement": "https://anonymized.example.com"},
    "MAC_ADDRESS": {"score": 0.85, "replacement": "XX:XX:XX:XX:XX:XX"},
    "COGNITIVE_FINGERPRINT": {"score": 0.95, "replacement": "HASHED_FINGERPRINT"}
}

class DataSensitivity(Enum):
    """Data sensitivity levels"""
    PUBLIC = "public"
    INTERNAL = "internal"
    CONFIDENTIAL = "confidential"
    RESTRICTED = "restricted"
    SECRET = "secret"

class AnonymizationMethod(Enum):
    """Anonymization methods"""
    HASH = "hash"
    MASK = "mask"
    REDACT = "redact"
    PERTURB = "perturb"
    GENERALIZE = "generalize"
    SYNTHETIC = "synthetic"
    ENCRYPT = "encrypt"

@dataclass
class ScrubberConfig:
    """Scrubber configuration"""
    enable_realtime: bool = True
    enable_batch: bool = True
    batch_size: int = 1000
    sensitivity_threshold: float = 0.8
    max_processing_time_ms: int = 5000
    allowed_pii_types: List[str] = field(default_factory=lambda: list(PII_TYPES.keys()))
    blocked_patterns: List[str] = field(default_factory=list)
    retention_days: int = 30
    enable_ml_detection: bool = True
    ml_confidence_threshold: float = 0.7
    
    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)
    
    @classmethod
    def from_dict(cls, config_dict: Dict[str, Any]) -> 'ScrubberConfig':
        return cls(**config_dict)

@dataclass
class PIIDetection:
    """PII detection result"""
    entity_type: str
    start: int
    end: int
    score: float
    original_text: str
    context: Optional[str] = None
    detection_method: str = "pattern"
    confidence: float = 0.0
    
    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

@dataclass
class ScrubberResult:
    """Scrubbing result"""
    original_data: Union[str, Dict, List]
    anonymized_data: Union[str, Dict, List]
    pii_detections: List[PIIDetection]
    sensitivity_score: float
    anonymization_method: AnonymizationMethod
    processing_time_ms: float
    metadata: Dict[str, Any] = field(default_factory=dict)
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "anonymized_data": self.anonymized_data,
            "pii_detections": [det.to_dict() for det in self.pii_detections],
            "sensitivity_score": self.sensitivity_score,
            "anonymization_method": self.anonymization_method.value,
            "processing_time_ms": self.processing_time_ms,
            "metadata": self.metadata
        }

class DataScrubber:
    """Production data scrubber with ML-powered PII detection"""
    
    def __init__(
        self,
        config: Optional[ScrubberConfig] = None,
        redis_url: str = "redis://localhost:6379",
        model_cache_dir: str = "/var/lib/eidolon/models"
    ):
        """Initialize data scrubber"""
        self.config = config or ScrubberConfig()
        self.redis_url = redis_url
        self.model_cache_dir = model_cache_dir
        
        # NLP and ML components
        self.analyzer = None
        self.anonymizer = None
        self.nlp_model = None
        self.ml_detector = None
        
        # Redis cache for patterns and hashes
        self.redis = None
        self.pattern_cache = {}
        
        # Custom recognizers
        self.custom_recognizers = []
        
        # Performance tracking
        self.stats = {
            "total_processed": 0,
            "total_pii_detected": 0,
            "avg_processing_time": 0.0,
            "last_processed": None,
            "sensitivity_distribution": defaultdict(int)
        }
        
        # Thread safety
        self.lock = threading.RLock()
        
        # Compile patterns
        self._compile_patterns()
        
        # Initialize ML models in background
        self._init_background = threading.Thread(target=self._initialize_ml_models)
        self._init_background.daemon = True
        self._init_background.start()
        
        logger.info("DataScrubber initialized")
    
    def _compile_patterns(self):
        """Compile regex patterns for faster processing"""
        self.patterns = {
            "email": re.compile(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b'),
            "phone": re.compile(r'(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b'),
            "credit_card": re.compile(r'\b(?:\d[ -]*?){13,16}\b'),
            "ssn": re.compile(r'\b\d{3}[-]?\d{2}[-]?\d{4}\b'),
            "ip_address": re.compile(r'\b(?:\d{1,3}\.){3}\d{1,3}\b'),
            "mac_address": re.compile(r'\b([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})\b'),
            "url": re.compile(r'https?://(?:[-\w.]|(?:%[\da-fA-F]{2}))+'),
            "coordinates": re.compile(r'[-+]?([1-8]?\d(\.\d+)?|90(\.0+)?),\s*[-+]?(180(\.0+)?|((1[0-7]\d)|([1-9]?\d))(\.\d+)?)'),
            "iban": re.compile(r'\b[A-Z]{2}[0-9]{2}[A-Z0-9]{1,30}\b'),
            "crypto_wallet": re.compile(r'\b0x[a-fA-F0-9]{40}\b'),
            "jwt_token": re.compile(r'\beyJ[a-zA-Z0-9_-]*\.[a-zA-Z0-9_-]*\.[a-zA-Z0-9_-]*\b')
        }
    
    def _initialize_ml_models(self):
        """Initialize ML models for advanced detection"""
        try:
            # Initialize Presidio analyzer
            self.analyzer = AnalyzerEngine()
            self.anonymizer = AnonymizerEngine()
            
            # Load spaCy model for NLP
            try:
                self.nlp_model = spacy.load("en_core_web_lg")
                logger.info("Loaded spaCy NLP model")
            except:
                logger.warning("spaCy model not available, using basic detection")
            
            # Initialize transformer model for context-aware detection
            try:
                self.ml_detector = pipeline(
                    "token-classification",
                    model="dslim/bert-base-NER",
                    aggregation_strategy="simple"
                )
                logger.info("Loaded BERT NER model for PII detection")
            except Exception as e:
                logger.warning(f"Could not load transformer model: {e}")
            
            # Add custom recognizers
            self._add_custom_recognizers()
            
            # Initialize Redis connection
            asyncio.run(self._init_redis())
            
            logger.info("ML models initialized successfully")
            
        except Exception as e:
            logger.error(f"Failed to initialize ML models: {e}")
            self.config.enable_ml_detection = False
    
    async def _init_redis(self):
        """Initialize Redis connection"""
        try:
            self.redis = aioredis.from_url(
                self.redis_url,
                decode_responses=False,
                max_connections=5
            )
            await self.redis.ping()
            logger.info("Redis connection established for pattern cache")
        except Exception as e:
            logger.warning(f"Redis connection failed: {e}")
            self.redis = None
    
    def _add_custom_recognizers(self):
        """Add custom recognizers for cognitive data"""
        # Cognitive fingerprint recognizer
        cognitive_pattern = Pattern(
            name="cognitive_fingerprint",
            regex=r'\bcognitive_[a-f0-9]{16}\b|\bfingerprint_[a-f0-9]{32}\b',
            score=PII_TYPES["COGNITIVE_FINGERPRINT"]["score"]
        )
        
        cognitive_recognizer = PatternRecognizer(
            supported_entity="COGNITIVE_FINGERPRINT",
            patterns=[cognitive_pattern]
        )
        
        # Biometric data recognizer
        biometric_pattern = Pattern(
            name="biometric_data",
            regex=r'\b(?:heart_rate|pupil_dilation|gsr|eeg|ecg)_[a-f0-9]{8}\b',
            score=0.85
        )
        
        biometric_recognizer = PatternRecognizer(
            supported_entity="BIOMETRIC_DATA",
            patterns=[biometric_pattern]
        )
        
        # Add to analyzer
        self.analyzer.registry.add_recognizer(cognitive_recognizer)
        self.analyzer.registry.add_recognizer(biometric_recognizer)
        
        self.custom_recognizers.extend([cognitive_recognizer, biometric_recognizer])
    
    async def scrub(
        self,
        data: Union[str, Dict, List],
        context: Optional[Dict[str, Any]] = None,
        method: Optional[AnonymizationMethod] = None,
        sensitivity: Optional[DataSensitivity] = None
    ) -> ScrubberResult:
        """Main scrubbing method with async support"""
        start_time = asyncio.get_event_loop().time() if asyncio.get_event_loop().is_running() else time.time()
        
        try:
            # Convert data to string if needed
            data_str, data_type = self._prepare_data(data)
            
            # Detect PII
            pii_detections = await self.detect_pii(data_str, context)
            
            # Calculate sensitivity score
            sensitivity_score = self._calculate_sensitivity_score(pii_detections, context)
            
            # Determine anonymization method
            anonymization_method = method or self._select_method(sensitivity_score, sensitivity)
            
            # Anonymize data
            anonymized_data = await self.anonymize(
                data_str,
                pii_detections,
                method=anonymization_method
            )
            
            # Convert back to original type if needed
            if data_type != "string":
                anonymized_data = self._restore_data_type(anonymized_data, data_type)
            
            # Update statistics
            processing_time = (asyncio.get_event_loop().time() if asyncio.get_event_loop().is_running() else time.time()) - start_time
            self._update_stats(pii_detections, processing_time, sensitivity_score)
            
            # Create result
            result = ScrubberResult(
                original_data=data,
                anonymized_data=anonymized_data,
                pii_detections=pii_detections,
                sensitivity_score=sensitivity_score,
                anonymization_method=anonymization_method,
                processing_time_ms=processing_time * 1000,
                metadata={
                    "data_type": data_type,
                    "detection_count": len(pii_detections),
                    "timestamp": datetime.utcnow().isoformat()
                }
            )
            
            RECORDS_SCRUBBED.inc()
            SCRUBBING_LATENCY.observe(processing_time)
            
            logger.info(f"Scrubbed data with {len(pii_detections)} PII detections, "
                       f"sensitivity: {sensitivity_score:.2f}, "
                       f"method: {anonymization_method.value}")
            
            return result
            
        except Exception as e:
            logger.error(f"Scrubbing failed: {e}")
            ANONYMIZATION_FAILURES.inc()
            raise
    
    def _prepare_data(self, data: Union[str, Dict, List]) -> Tuple[str, str]:
        """Prepare data for processing"""
        if isinstance(data, str):
            return data, "string"
        elif isinstance(data, dict):
            # Convert dict to JSON string for processing
            return json.dumps(data, separators=(',', ':')), "dict"
        elif isinstance(data, list):
            # Convert list to JSON string
            return json.dumps(data, separators=(',', ':')), "list"
        else:
            # Convert to string representation
            return str(data), "other"
    
    def _restore_data_type(self, data: str, original_type: str) -> Union[str, Dict, List]:
        """Restore data to original type"""
        try:
            if original_type == "dict":
                return orjson.loads(data)
            elif original_type == "list":
                return orjson.loads(data)
            else:
                return data
        except:
            # Fallback to string if restoration fails
            return data
    
    async def detect_pii(
        self,
        data: str,
        context: Optional[Dict[str, Any]] = None
    ) -> List[PIIDetection]:
        """Detect PII using multiple methods"""
        detections = []
        
        try:
            # Method 1: Presidio analyzer (pattern-based)
            if self.analyzer and self.config.enable_ml_detection:
                presidio_results = await self._detect_with_presidio(data, context)
                detections.extend(presidio_results)
            
            # Method 2: Regex patterns (fast)
            regex_results = await self._detect_with_regex(data)
            detections.extend(regex_results)
            
            # Method 3: ML model (context-aware)
            if self.ml_detector and self.config.enable_ml_detection:
                ml_results = await self._detect_with_ml(data)
                detections.extend(ml_results)
            
            # Method 4: Custom domain-specific patterns
            domain_results = await self._detect_domain_specific(data, context)
            detections.extend(domain_results)
            
            # Filter out low-confidence detections
            detections = self._filter_detections(detections)
            
            # Remove overlapping detections
            detections = self._merge_overlapping_detections(detections)
            
            PII_DETECTED.inc(len(detections))
            
            return detections
            
        except Exception as e:
            logger.error(f"PII detection failed: {e}")
            return []
    
    async def _detect_with_presidio(
        self,
        data: str,
        context: Optional[Dict[str, Any]] = None
    ) -> List[PIIDetection]:
        """Detect PII using Presidio analyzer"""
        try:
            # Prepare context for Presidio
            presidio_context = []
            if context:
                for key, value in context.items():
                    if isinstance(value, str):
                        presidio_context.append(f"{key}: {value}")
            
            # Run analysis
            results = self.analyzer.analyze(
                text=data,
                language="en",
                entities=self.config.allowed_pii_types,
                context=" ".join(presidio_context) if presidio_context else None,
                score_threshold=self.config.ml_confidence_threshold
            )
            
            # Convert to PIIDetection objects
            detections = []
            for result in results:
                if result.score >= self.config.sensitivity_threshold:
                    detection = PIIDetection(
                        entity_type=result.entity_type,
                        start=result.start,
                        end=result.end,
                        score=result.score,
                        original_text=data[result.start:result.end],
                        context=data[max(0, result.start-20):min(len(data), result.end+20)],
                        detection_method="presidio",
                        confidence=result.score
                    )
                    detections.append(detection)
            
            return detections
            
        except Exception as e:
            logger.warning(f"Presidio detection failed: {e}")
            return []
    
    async def _detect_with_regex(self, data: str) -> List[PIIDetection]:
        """Detect PII using regex patterns"""
        detections = []
        
        for pii_type, pattern in self.patterns.items():
            for match in pattern.finditer(data):
                # Calculate confidence based on pattern match
                confidence = self._calculate_regex_confidence(pii_type, match.group())
                
                if confidence >= self.config.ml_confidence_threshold:
                    detection = PIIDetection(
                        entity_type=pii_type.upper(),
                        start=match.start(),
                        end=match.end(),
                        score=confidence,
                        original_text=match.group(),
                        detection_method="regex",
                        confidence=confidence
                    )
                    detections.append(detection)
                    
                    # Update metrics
                    SENSITIVE_FIELDS.labels(type=pii_type.upper()).inc()
        
        return detections
    
    def _calculate_regex_confidence(self, pii_type: str, matched_text: str) -> float:
        """Calculate confidence score for regex detection"""
        base_confidence = PII_TYPES.get(pii_type.upper(), {}).get("score", 0.7)
        
        # Adjust confidence based on text characteristics
        adjustments = {
            "email": 1.0 if "@" in matched_text and "." in matched_text else 0.7,
            "phone": 1.0 if len(re.sub(r'\D', '', matched_text)) >= 10 else 0.6,
            "credit_card": 1.0 if self._luhn_check(matched_text) else 0.5,
            "ssn": 1.0 if len(re.sub(r'\D', '', matched_text)) == 9 else 0.6,
            "ip_address": 1.0 if self._is_valid_ip(matched_text) else 0.5
        }
        
        return base_confidence * adjustments.get(pii_type, 0.8)
    
    def _luhn_check(self, card_number: str) -> bool:
        """Validate credit card using Luhn algorithm"""
        try:
            digits = [int(d) for d in re.sub(r'\D', '', card_number)]
            checksum = 0
            parity = len(digits) % 2
            
            for i, digit in enumerate(digits):
                if (i % 2) == parity:
                    digit = digit * 2
                    if digit > 9:
                        digit = digit - 9
                checksum += digit
            
            return (checksum % 10) == 0
        except:
            return False
    
    def _is_valid_ip(self, ip_address: str) -> bool:
        """Validate IP address"""
        parts = ip_address.split('.')
        if len(parts) != 4:
            return False
        
        for part in parts:
            try:
                num = int(part)
                if num < 0 or num > 255:
                    return False
            except:
                return False
        
        return True
    
    async def _detect_with_ml(self, data: str) -> List[PIIDetection]:
        """Detect PII using ML model"""
        try:
            # Truncate data if too long for ML model
            truncated_data = data[:512] if len(data) > 512 else data
            
            # Run ML inference
            results = self.ml_detector(truncated_data)
            
            detections = []
            for result in results:
                if result['score'] >= self.config.ml_confidence_threshold:
                    # Map ML entity types to our types
                    entity_type = self._map_ml_entity(result['entity_group'])
                    
                    detection = PIIDetection(
                        entity_type=entity_type,
                        start=result['start'],
                        end=result['end'],
                        score=result['score'],
                        original_text=truncated_data[result['start']:result['end']],
                        detection_method="ml",
                        confidence=result['score']
                    )
                    detections.append(detection)
            
            return detections
            
        except Exception as e:
            logger.warning(f"ML detection failed: {e}")
            return []
    
    def _map_ml_entity(self, ml_entity: str) -> str:
        """Map ML entity type to our entity types"""
        mapping = {
            "PER": "PERSON",
            "ORG": "ORGANIZATION",
            "LOC": "LOCATION",
            "MISC": "OTHER",
        }
        return mapping.get(ml_entity, ml_entity)
    
    async def _detect_domain_specific(
        self,
        data: str,
        context: Optional[Dict[str, Any]] = None
    ) -> List[PIIDetection]:
        """Detect domain-specific sensitive information"""
        detections = []
        
        # Check for blocked patterns
        for pattern in self.config.blocked_patterns:
            try:
                regex = re.compile(pattern, re.IGNORECASE)
                for match in regex.finditer(data):
                    detection = PIIDetection(
                        entity_type="BLOCKED_PATTERN",
                        start=match.start(),
                        end=match.end(),
                        score=0.95,
                        original_text=match.group(),
                        detection_method="domain_pattern",
                        confidence=0.9
                    )
                    detections.append(detection)
            except re.error:
                logger.warning(f"Invalid regex pattern: {pattern}")
        
        # Detect cognitive data patterns
        cognitive_patterns = [
            (r'\buser_[a-f0-9]{8}_[a-f0-9]{4}\b', "USER_ID", 0.8),
            (r'\bsession_[a-f0-9]{16}\b', "SESSION_ID", 0.7),
            (r'\bdevice_[a-z0-9]{12}\b', "DEVICE_ID", 0.6),
            (r'\battention:\d+\.\d+\b', "COGNITIVE_METRIC", 0.5),
            (r'\bfocus:\d+\.\d+\b', "COGNITIVE_METRIC", 0.5),
            (r'\bheart_rate:\d+\b', "BIOMETRIC", 0.9),
            (r'\bpupil_dilation:\d+\.\d+\b', "BIOMETRIC", 0.9)
        ]
        
        for pattern, entity_type, score in cognitive_patterns:
            for match in re.finditer(pattern, data, re.IGNORECASE):
                detection = PIIDetection(
                    entity_type=entity_type,
                    start=match.start(),
                    end=match.end(),
                    score=score,
                    original_text=match.group(),
                    detection_method="cognitive_pattern",
                    confidence=0.8
                )
                detections.append(detection)
        
        return detections
    
    def _filter_detections(self, detections: List[PIIDetection]) -> List[PIIDetection]:
        """Filter detections by confidence and allowed types"""
        filtered = []
        
        for detection in detections:
            # Check if entity type is allowed
            if detection.entity_type not in self.config.allowed_pii_types:
                continue
            
            # Check confidence threshold
            if detection.confidence < self.config.ml_confidence_threshold:
                continue
            
            # Check if detection is within blocked context
            if self._is_blocked_context(detection.context or ""):
                continue
            
            filtered.append(detection)
        
        return filtered
    
    def _is_blocked_context(self, context: str) -> bool:
        """Check if context contains blocked terms"""
        blocked_terms = [
            "password", "secret", "token", "key", "private",
            "confidential", "restricted", "classified"
        ]
        
        context_lower = context.lower()
        return any(term in context_lower for term in blocked_terms)
    
    def _merge_overlapping_detections(
        self,
        detections: List[PIIDetection]
    ) -> List[PIIDetection]:
        """Merge overlapping PII detections"""
        if not detections:
            return []
        
        # Sort by start position
        detections.sort(key=lambda x: x.start)
        
        merged = []
        current = detections[0]
        
        for next_det in detections[1:]:
            if next_det.start <= current.end:
                # Overlap detected, merge them
                current.end = max(current.end, next_det.end)
                current.score = max(current.score, next_det.score)
                current.confidence = max(current.confidence, next_det.confidence)
                # Update original text
                current.original_text = current.original_text + next_det.original_text
            else:
                merged.append(current)
                current = next_det
        
        merged.append(current)
        return merged
    
    def _calculate_sensitivity_score(
        self,
        detections: List[PIIDetection],
        context: Optional[Dict[str, Any]] = None
    ) -> float:
        """Calculate overall sensitivity score"""
        if not detections:
            return 0.0
        
        # Base score from detections
        detection_scores = [det.score * det.confidence for det in detections]
        base_score = sum(detection_scores) / len(detection_scores)
        
        # Adjust based on context
        context_factor = 1.0
        if context:
            # Increase sensitivity for certain contexts
            sensitive_contexts = ["medical", "financial", "legal", "biometric"]
            if any(ctx in str(context).lower() for ctx in sensitive_contexts):
                context_factor = 1.5
        
        # Adjust based on detection count
        count_factor = min(1.0 + (len(detections) / 10), 2.0)
        
        # Calculate final score
        sensitivity = min(base_score * context_factor * count_factor, 1.0)
        
        return sensitivity
    
    def _select_method(
        self,
        sensitivity_score: float,
        sensitivity: Optional[DataSensitivity] = None
    ) -> AnonymizationMethod:
        """Select anonymization method based on sensitivity"""
        if sensitivity:
            # Use specified sensitivity level
            method_map = {
                DataSensitivity.PUBLIC: AnonymizationMethod.REDACT,
                DataSensitivity.INTERNAL: AnonymizationMethod.MASK,
                DataSensitivity.CONFIDENTIAL: AnonymizationMethod.HASH,
                DataSensitivity.RESTRICTED: AnonymizationMethod.ENCRYPT,
                DataSensitivity.SECRET: AnonymizationMethod.ENCRYPT
            }
            return method_map.get(sensitivity, AnonymizationMethod.HASH)
        
        # Auto-select based on sensitivity score
        if sensitivity_score < 0.3:
            return AnonymizationMethod.REDACT
        elif sensitivity_score < 0.6:
            return AnonymizationMethod.MASK
        elif sensitivity_score < 0.8:
            return AnonymizationMethod.HASH
        else:
            return AnonymizationMethod.ENCRYPT
    
    async def anonymize(
        self,
        data: str,
        detections: List[PIIDetection],
        method: AnonymizationMethod = AnonymizationMethod.HASH
    ) -> str:
        """Anonymize data using specified method"""
        try:
            if method == AnonymizationMethod.PRESIDIO:
                return await self._anonymize_with_presidio(data, detections)
            elif method == AnonymizationMethod.HASH:
                return await self._anonymize_with_hash(data, detections)
            elif method == AnonymizationMethod.MASK:
                return await self._anonymize_with_mask(data, detections)
            elif method == AnonymizationMethod.REDACT:
                return await self._anonymize_with_redaction(data, detections)
            elif method == AnonymizationMethod.PERTURB:
                return await self._anonymize_with_perturbation(data, detections)
            elif method == AnonymizationMethod.GENERALIZE:
                return await self._anonymize_with_generalization(data, detections)
            elif method == AnonymizationMethod.SYNTHETIC:
                return await self._anonymize_with_synthetic(data, detections)
            elif method == AnonymizationMethod.ENCRYPT:
                return await self._anonymize_with_encryption(data, detections)
            else:
                return await self._anonymize_with_hash(data, detections)
                
        except Exception as e:
            logger.error(f"Anonymization failed with method {method}: {e}")
            # Fallback to simple redaction
            return await self._anonymize_with_redaction(data, detections)
    
    async def _anonymize_with_presidio(
        self,
        data: str,
        detections: List[PIIDetection]
    ) -> str:
        """Anonymize using Presidio engine"""
        try:
            # Convert detections to Presidio format
            analyzer_results = []
            for detection in detections:
                analyzer_results.append(RecognizerResult(
                    entity_type=detection.entity_type,
                    start=detection.start,
                    end=detection.end,
                    score=detection.score
                ))
            
            # Define operators for different entity types
            operators = {}
            for entity_type in set(det.entity_type for det in detections):
                if entity_type in PII_TYPES:
                    operators[entity_type] = OperatorConfig(
                        "replace",
                        {"new_value": PII_TYPES[entity_type]["replacement"]}
                    )
                else:
                    operators[entity_type] = OperatorConfig(
                        "replace",
                        {"new_value": "ANONYMIZED"}
                    )
            
            # Anonymize
            result = self.anonymizer.anonymize(
                text=data,
                analyzer_results=analyzer_results,
                operators=operators
            )
            
            return result.text
            
        except Exception as e:
            logger.warning(f"Presidio anonymization failed: {e}")
            return data
    
    async def _anonymize_with_hash(
        self,
        data: str,
        detections: List[PIIDetection]
    ) -> str:
        """Anonymize by hashing detected PII"""
        # Sort detections by start position (descending) to handle replacements
        detections.sort(key=lambda x: x.start, reverse=True)
        
        anonymized = data
        for detection in detections:
            # Create deterministic hash
            salt = "eidolon_salt_2024"
            hash_input = detection.original_text + salt
            hash_value = hashlib.sha256(hash_input.encode()).hexdigest()[:16]
            
            # Replace with hash
            replacement = f"HASH_{detection.entity_type}_{hash_value}"
            anonymized = (
                anonymized[:detection.start] +
                replacement +
                anonymized[detection.end:]
            )
        
        return anonymized
    
    async def _anonymize_with_mask(
        self,
        data: str,
        detections: List[PIIDetection]
    ) -> str:
        """Anonymize by masking detected PII"""
        detections.sort(key=lambda x: x.start, reverse=True)
        
        anonymized = data
        for detection in detections:
            # Mask with asterisks
            masked_text = "*" * len(detection.original_text)
            anonymized = (
                anonymized[:detection.start] +
                masked_text +
                anonymized[detection.end:]
            )
        
        return anonymized
    
    async def _anonymize_with_redaction(
        self,
        data: str,
        detections: List[PIIDetection]
    ) -> str:
        """Anonymize by redacting detected PII"""
        detections.sort(key=lambda x: x.start, reverse=True)
        
        anonymized = data
        for detection in detections:
            # Replace with entity type tag
            replacement = f"[REDACTED_{detection.entity_type}]"
            anonymized = (
                anonymized[:detection.start] +
                replacement +
                anonymized[detection.end:]
            )
        
        return anonymized
    
    async def _anonymize_with_perturbation(
        self,
        data: str,
        detections: List[PIIDetection]
    ) -> str:
        """Anonymize by adding noise to numeric values"""
        detections.sort(key=lambda x: x.start, reverse=True)
        
        anonymized = data
        for detection in detections:
            # Only perturb numeric values
            if detection.original_text.replace('.', '').replace('-', '').isdigit():
                try:
                    numeric_value = float(detection.original_text)
                    # Add ±10% noise
                    noise = numeric_value * 0.1 * (np.random.random() - 0.5)
                    perturbed_value = numeric_value + noise
                    
                    # Format based on original
                    if '.' in detection.original_text:
                        replacement = f"{perturbed_value:.2f}"
                    else:
                        replacement = str(int(perturbed_value))
                except:
                    replacement = "[PERTURBED]"
            else:
                replacement = "[PERTURBED]"
            
            anonymized = (
                anonymized[:detection.start] +
                replacement +
                anonymized[detection.end:]
            )
        
        return anonymized
    
    async def _anonymize_with_generalization(
        self,
        data: str,
        detections: List[PIIDetection]
    ) -> str:
        """Anonymize by generalizing specific values"""
        detections.sort(key=lambda x: x.start, reverse=True)
        
        anonymized = data
        for detection in detections:
            # Generalize based on entity type
            if detection.entity_type == "LOCATION":
                replacement = "GENERAL_LOCATION"
            elif detection.entity_type == "DATE_TIME":
                replacement = "GENERAL_DATE"
            elif detection.entity_type == "PERSON":
                replacement = "GENERAL_PERSON"
            elif detection.entity_type == "EMAIL_ADDRESS":
                replacement = "user@domain.com"
            else:
                replacement = f"GENERAL_{detection.entity_type}"
            
            anonymized = (
                anonymized[:detection.start] +
                replacement +
                anonymized[detection.end:]
            )
        
        return anonymized
    
    async def _anonymize_with_synthetic(
        self,
        data: str,
        detections: List[PIIDetection]
    ) -> str:
        """Anonymize by replacing with synthetic data"""
        detections.sort(key=lambda x: x.start, reverse=True)
        
        anonymized = data
        for detection in detections:
            # Generate synthetic replacement
            if detection.entity_type == "EMAIL_ADDRESS":
                replacement = f"user_{np.random.randint(10000)}@example.com"
            elif detection.entity_type == "PHONE_NUMBER":
                replacement = f"+1-555-{np.random.randint(100, 1000)}-{np.random.randint(1000, 10000)}"
            elif detection.entity_type == "PERSON":
                names = ["John", "Jane", "Alex", "Taylor", "Jordan"]
                replacement = np.random.choice(names)
            else:
                replacement = f"SYNTHETIC_{detection.entity_type}"
            
            anonymized = (
                anonymized[:detection.start] +
                replacement +
                anonymized[detection.end:]
            )
        
        return anonymized
    
    async def _anonymize_with_encryption(
        self,
        data: str,
        detections: List[PIIDetection]
    ) -> str:
        """Anonymize by encrypting detected PII"""
        detections.sort(key=lambda x: x.start, reverse=True)
        
        anonymized = data
        for detection in detections:
            # Simple base64 encoding (in production, use proper encryption)
            encrypted = base64.b64encode(
                detection.original_text.encode()
            ).decode()[:32]
            
            replacement = f"ENC_{detection.entity_type}_{encrypted}"
            anonymized = (
                anonymized[:detection.start] +
                replacement +
                anonymized[detection.end:]
            )
        
        return anonymized
    
    def _update_stats(
        self,
        detections: List[PIIDetection],
        processing_time: float,
        sensitivity_score: float
    ):
        """Update scrubber statistics"""
        with self.lock:
            self.stats["total_processed"] += 1
            self.stats["total_pii_detected"] += len(detections)
            
            # Update average processing time
            n = self.stats["total_processed"]
            current_avg = self.stats["avg_processing_time"]
            self.stats["avg_processing_time"] = (
                current_avg * (n - 1) + processing_time
            ) / n
            
            # Update sensitivity distribution
            if sensitivity_score < 0.3:
                self.stats["sensitivity_distribution"]["low"] += 1
            elif sensitivity_score < 0.6:
                self.stats["sensitivity_distribution"]["medium"] += 1
            else:
                self.stats["sensitivity_distribution"]["high"] += 1
            
            self.stats["last_processed"] = datetime.utcnow().isoformat()
    
    async def scrub_batch(
        self,
        data_batch: List[Union[str, Dict, List]],
        context: Optional[Dict[str, Any]] = None
    ) -> List[ScrubberResult]:
        """Scrub batch of data"""
        results = []
        
        for i, data in enumerate(data_batch):
            try:
                result = await self.scrub(data, context)
                results.append(result)
                
                # Yield control for async operations
                if i % 10 == 0:
                    await asyncio.sleep(0)
                    
            except Exception as e:
                logger.error(f"Batch scrubbing failed for item {i}: {e}")
                ANONYMIZATION_FAILURES.inc()
        
        return results
    
    async def generate_audit_report(
        self,
        time_range: Optional[Dict[str, str]] = None,
        entity_types: Optional[List[str]] = None
    ) -> Dict[str, Any]:
        """Generate audit report of scrubbing activities"""
        report = {
            "summary": {},
            "detection_stats": {},
            "sensitivity_analysis": {},
            "performance": {},
            "recommendations": []
        }
        
        # Load recent results from Redis if available
        if self.redis:
            try:
                # Get recent results (last 1000)
                recent_keys = await self.redis.keys("scrub_result:*")
                recent_results = []
                
                for key in recent_keys[:1000]:
                    data = await self.redis.get(key)
                    if data:
                        result = msgpack.loads(data)
                        recent_results.append(result)
                
                if recent_results:
                    # Calculate statistics
                    total_results = len(recent_results)
                    total_detections = sum(len(r.get("pii_detections", [])) for r in recent_results)
                    
                    report["summary"] = {
                        "total_records_scrubbed": total_results,
                        "total_pii_detected": total_detections,
                        "avg_detections_per_record": total_detections / total_results if total_results > 0 else 0,
                        "time_range": time_range or "recent"
                    }
                    
                    # Entity type distribution
                    entity_counts = defaultdict(int)
                    for result in recent_results:
                        for detection in result.get("pii_detections", []):
                            entity_counts[detection.get("entity_type", "UNKNOWN")] += 1
                    
                    report["detection_stats"]["entity_distribution"] = dict(entity_counts)
                    
                    # Sensitivity analysis
                    sensitivity_scores = [r.get("sensitivity_score", 0) for r in recent_results]
                    if sensitivity_scores:
                        report["sensitivity_analysis"] = {
                            "avg_sensitivity": np.mean(sensitivity_scores),
                            "max_sensitivity": np.max(sensitivity_scores),
                            "min_sensitivity": np.min(sensitivity_scores),
                            "std_sensitivity": np.std(sensitivity_scores)
                        }
                    
                    # Method usage
                    method_counts = defaultdict(int)
                    for result in recent_results:
                        method = result.get("anonymization_method", "unknown")
                        method_counts[method] += 1
                    
                    report["performance"]["method_usage"] = dict(method_counts)
                    
                    # Generate recommendations
                    if entity_counts:
                        top_entities = sorted(entity_counts.items(), key=lambda x: x[1], reverse=True)[:3]
                        report["recommendations"].append(
                            f"Top detected entities: {', '.join([e[0] for e in top_entities])}"
                        )
                    
                    if sensitivity_scores and np.mean(sensitivity_scores) > 0.7:
                        report["recommendations"].append(
                            "High average sensitivity detected. Consider using stronger anonymization methods."
                        )
                    
            except Exception as e:
                logger.error(f"Failed to generate audit report: {e}")
        
        # Add current stats
        report["current_stats"] = self.stats.copy()
        
        return report
    
    async def export_scrubbed_data(
        self,
        result: ScrubberResult,
        format: str = "json",
        include_metadata: bool = True
    ) -> Union[str, bytes]:
        """Export scrubbed data in specified format"""
        try:
            if format == "json":
                export_data = {
                    "anonymized_data": result.anonymized_data,
                    "metadata": result.metadata if include_metadata else {}
                }
                return json.dumps(export_data, indent=2)
            
            elif format == "csv":
                # For tabular data
                if isinstance(result.anonymized_data, dict):
                    import csv
                    import io
                    
                    output = io.StringIO()
                    writer = csv.writer(output)
                    
                    # Write header
                    writer.writerow(result.anonymized_data.keys())
                    # Write data
                    writer.writerow(result.anonymized_data.values())
                    
                    return output.getvalue()
                else:
                    return str(result.anonymized_data)
            
            elif format == "binary":
                return msgpack.dumps(result.to_dict())
            
            else:
                return str(result.anonymized_data)
                
        except Exception as e:
            logger.error(f"Export failed: {e}")
            return str(result.anonymized_data)
    
    async def verify_anonymization(
        self,
        original_data: Union[str, Dict, List],
        anonymized_data: Union[str, Dict, List]
    ) -> Dict[str, Any]:
        """Verify that anonymization is effective"""
        verification = {
            "effective": False,
            "remaining_pii": [],
            "anonymization_quality": 0.0,
            "recommendations": []
        }
        
        try:
            # Convert both to strings for comparison
            original_str, _ = self._prepare_data(original_data)
            anonymized_str, _ = self._prepare_data(anonymized_data)
            
            # Detect PII in anonymized data
            remaining_detections = await self.detect_pii(anonymized_str)
            
            if remaining_detections:
                verification["remaining_pii"] = [det.to_dict() for det in remaining_detections]
                verification["anonymization_quality"] = 1.0 - (len(remaining_detections) / 10)  # Simple metric
                
                # Check if remaining PII is actually sensitive
                sensitive_remaining = [
                    det for det in remaining_detections
                    if det.score > self.config.sensitivity_threshold
                ]
                
                if not sensitive_remaining:
                    verification["effective"] = True
                    verification["recommendations"].append(
                        "Anonymization is effective. Remaining detections are low-sensitivity."
                    )
                else:
                    verification["recommendations"].append(
                        f"Found {len(sensitive_remaining)} sensitive PII remaining. "
                        "Consider stronger anonymization."
                    )
            else:
                verification["effective"] = True
                verification["anonymization_quality"] = 1.0
                verification["recommendations"].append("No PII detected in anonymized data.")
            
            # Check for data utility (simple check)
            original_len = len(original_str)
            anonymized_len = len(anonymized_str)
            
            if original_len > 0:
                similarity = min(anonymized_len, original_len) / max(anonymized_len, original_len)
                verification["data_utility"] = similarity
                
                if similarity < 0.5:
                    verification["recommendations"].append(
                        "Significant data reduction detected. Consider preserving more structure."
                    )
            
        except Exception as e:
            logger.error(f"Verification failed: {e}")
            verification["error"] = str(e)
        
        return verification
    
    async def get_stats(self) -> Dict[str, Any]:
        """Get scrubber statistics"""
        stats = self.stats.copy()
        
        # Add configuration
        stats["config"] = self.config.to_dict()
        
        # Add model status
        stats["models"] = {
            "presidio_loaded": self.analyzer is not None,
            "spacy_loaded": self.nlp_model is not None,
            "transformer_loaded": self.ml_detector is not None,
            "redis_connected": self.redis is not None
        }
        
        # Add memory usage
        import psutil
        process = psutil.Process()
        memory_info = process.memory_info()
        stats["memory_usage_bytes"] = memory_info.rss
        MEMORY_USAGE.set(memory_info.rss)
        
        return stats
    
    async def close(self):
        """Clean shutdown"""
        logger.info("Shutting down DataScrubber...")
        
        # Close Redis connection
        if self.redis:
            await self.redis.close()
        
        # Save statistics
        self._save_stats()
        
        logger.info("DataScrubber shutdown complete")
    
    def _save_stats(self):
        """Save statistics to disk"""
        try:
            stats_file = "/var/lib/eidolon/scrubber_stats.json"
            with open(stats_file, "w") as f:
                json.dump(self.stats, f, indent=2)
            
            logger.info(f"Statistics saved: {stats_file}")
            
        except Exception as e:
            logger.warning(f"Failed to save statistics: {e}")

# Factory function for dependency injection
async def create_data_scrubber(
    config_dict: Optional[Dict[str, Any]] = None
) -> DataScrubber:
    """Factory function to create and initialize data scrubber"""
    config = ScrubberConfig.from_dict(config_dict) if config_dict else ScrubberConfig()
    
    scrubber = DataScrubber(config)
    
    # Wait for ML models to load
    await asyncio.sleep(1)  # Give background thread time
    
    logger.info("DataScrubber created and ready")
    return scrubber

# Usage example
async def main():
    """Example usage of DataScrubber"""
    # Configuration
    config = ScrubberConfig(
        enable_ml_detection=True,
        sensitivity_threshold=0.7,
        allowed_pii_types=["PERSON", "EMAIL_ADDRESS", "PHONE_NUMBER"],
        blocked_patterns=["secret_.*", "password_.*"]
    )
    
    # Create scrubber
    scrubber = await create_data_scrubber(config.to_dict())
    
    try:
        # Example data with PII
        sensitive_data = {
            "user": {
                "name": "John Doe",
                "email": "john.doe@example.com",
                "phone": "+1-555-123-4567",
                "ssn": "123-45-6789",
                "address": "123 Main St, Anytown, USA",
                "biometric_data": {
                    "heart_rate": 72,
                    "pupil_dilation": 4.2,
                    "cognitive_fingerprint": "cognitive_abc123def456"
                }
            },
            "session_id": "session_7890123456789012",
            "device_id": "device_a1b2c3d4e5f6",
            "attention_score": 0.85,
            "focus_level": 0.92
        }
        
        # Scrub data
        result = await scrubber.scrub(
            sensitive_data,
            context={"domain": "medical", "sensitivity": "confidential"},
            sensitivity=DataSensitivity.CONFIDENTIAL
        )
        
        print(f"Scrubbing completed:")
        print(f"- PII detected: {len(result.pii_detections)}")
        print(f"- Sensitivity score: {result.sensitivity_score:.2f}")
        print(f"- Method used: {result.anonymization_method.value}")
        
        # Verify anonymization
        verification = await scrubber.verify_anonymization(sensitive_data, result.anonymized_data)
        print(f"\nVerification result: {'Effective' if verification['effective'] else 'Needs improvement'}")
        
        # Export scrubbed data
        exported = await scrubber.export_scrubbed_data(result, format="json", include_metadata=True)
        print(f"\nExported data (first 500 chars):")
        print(exported[:500])
        
        # Get statistics
        stats = await scrubber.get_stats()
        print(f"\nScrubber stats: {json.dumps(stats, indent=2)}")
        
        # Generate audit report
        report = await scrubber.generate_audit_report()
        print(f"\nAudit report summary: {report['summary']}")
        
    finally:
        # Clean shutdown
        await scrubber.close()

if __name__ == "__main__":
    # Run example
    import time
    import asyncio
    asyncio.run(main())