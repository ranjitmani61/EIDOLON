#!/usr/bin/env python3
"""
WebSocket Message Schema Validation
Pydantic-based schema validation for WebSocket messages with comprehensive error handling
"""

from pydantic import BaseModel, Field, validator, ValidationError
from typing import Dict, Any, Optional, List, Union
from enum import Enum
from datetime import datetime
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# ===== ENUMS =====

class MessageType(str, Enum):
    """WebSocket message types"""
    # Authentication
    AUTH = "auth"
    AUTH_SUCCESS = "auth_success"
    AUTH_ERROR = "auth_error"
    
    # Heartbeat
    PING = "ping"
    PONG = "pong"
    
    # Subscriptions
    SUBSCRIBE = "subscribe"
    UNSUBSCRIBE = "unsubscribe"
    
    # Data streaming
    BIOMETRIC_DATA = "biometric_data"
    PATTERN_DETECTED = "pattern_detected"
    COGNITIVE_STATE = "cognitive_state"
    INTENT_PREDICTION = "intent_prediction"
    HESITATION_EVENT = "hesitation_event"
    
    # Requests
    REQUEST = "request"
    RESPONSE = "response"
    
    # Errors
    ERROR = "error"


class SubscriptionChannel(str, Enum):
    """Available subscription channels"""
    BIOMETRIC = "biometric"
    PATTERNS = "patterns"
    COGNITIVE = "cognitive"
    INTENTS = "intents"
    HESITATION = "hesitation"


# ===== BASE SCHEMAS =====

class BaseMessage(BaseModel):
    """Base message schema"""
    type: MessageType = Field(..., description="Message type")
    timestamp: datetime = Field(default_factory=datetime.utcnow, description="Message timestamp")
    session_id: Optional[str] = Field(None, description="Session identifier")
    
    class Config:
        use_enum_values = True


class ErrorMessage(BaseMessage):
    """Error message schema"""
    type: MessageType = MessageType.ERROR
    error_code: str = Field(..., description="Error code")
    error_message: str = Field(..., description="Human-readable error message")
    details: Optional[Dict[str, Any]] = Field(None, description="Additional error details")


# ===== AUTHENTICATION SCHEMAS =====

class AuthMessage(BaseMessage):
    """Authentication message"""
    type: MessageType = MessageType.AUTH
    token: str = Field(..., description="JWT authentication token", min_length=1)
    client_info: Optional[Dict[str, Any]] = Field(None, description="Client information")


class AuthSuccessMessage(BaseMessage):
    """Authentication success response"""
    type: MessageType = MessageType.AUTH_SUCCESS
    user_id: str = Field(..., description="Authenticated user ID")
    session_id: str = Field(..., description="Session ID")
    expires_at: datetime = Field(..., description="Session expiration time")


# ===== HEARTBEAT SCHEMAS =====

class PingMessage(BaseMessage):
    """Ping message"""
    type: MessageType = MessageType.PING


class PongMessage(BaseMessage):
    """Pong response"""
    type: MessageType = MessageType.PONG


# ===== SUBSCRIPTION SCHEMAS =====

class SubscribeMessage(BaseMessage):
    """Subscribe to channel"""
    type: MessageType = MessageType.SUBSCRIBE
    channels: List[SubscriptionChannel] = Field(..., description="Channels to subscribe")
    
    @validator('channels')
    def validate_channels(cls, v):
        if not v:
            raise ValueError("At least one channel must be specified")
        return v


class UnsubscribeMessage(BaseMessage):
    """Unsubscribe from channel"""
    type: MessageType = MessageType.UNSUBSCRIBE
    channels: List[SubscriptionChannel] = Field(..., description="Channels to unsubscribe")


# ===== DATA SCHEMAS =====

class BiometricDataMessage(BaseMessage):
    """Biometric data message"""
    type: MessageType = MessageType.BIOMETRIC_DATA
    user_id: str = Field(..., description="User ID")
    heart_rate: Optional[int] = Field(None, ge=30, le=250, description="Heart rate (bpm)")
    hrv: Optional[int] = Field(None, ge=0, le=1000, description="Heart rate variability (ms)")
    skin_conductance: Optional[float] = Field(None, ge=0, description="Skin conductance (μS)")
    pupil_diameter: Optional[float] = Field(None, ge=0, description="Pupil diameter (mm)")
    blink_rate: Optional[int] = Field(None, ge=0, description="Blinks per minute")
    breathing_rate: Optional[int] = Field(None, ge=0, le=60, description="Breaths per minute")
    sample_quality: float = Field(..., ge=0, le=1, description="Sample quality score")
    
    @validator('sample_quality')
    def validate_quality(cls, v):
        if v < 0.3:
            logger.warning(f"Low sample quality detected: {v}")
        return v


class PatternDetectedMessage(BaseMessage):
    """Pattern detection message"""
    type: MessageType = MessageType.PATTERN_DETECTED
    user_id: str = Field(..., description="User ID")
    pattern_type: str = Field(..., description="Type of pattern")
    pattern_data: Dict[str, Any] = Field(..., description="Pattern details")
    confidence_score: float = Field(..., ge=0, le=1, description="Confidence score")
    features: Optional[Dict[str, Any]] = Field(None, description="Extracted features")
    
    @validator('confidence_score')
    def validate_confidence(cls, v):
        if v < 0.5:
            logger.warning(f"Low confidence pattern detected: {v}")
        return v


class CognitiveStateMessage(BaseMessage):
    """Cognitive state message"""
    type: MessageType = MessageType.COGNITIVE_STATE
    user_id: str = Field(..., description="User ID")
    cognitive_load: float = Field(..., ge=0, le=1, description="Cognitive load")
    focus_score: float = Field(..., ge=0, le=1, description="Focus score")
    stress_level: float = Field(..., ge=0, le=1, description="Stress level")
    engagement_level: float = Field(..., ge=0, le=1, description="Engagement level")
    recommendations: Optional[List[str]] = Field(None, description="Recommendations")


class IntentPredictionMessage(BaseMessage):
    """Intent prediction message"""
    type: MessageType = MessageType.INTENT_PREDICTION
    user_id: str = Field(..., description="User ID")
    predicted_intent: str = Field(..., description="Predicted intent")
    intent_category: str = Field(..., description="Intent category")
    confidence_score: float = Field(..., ge=0, le=1, description="Confidence score")
    context_data: Dict[str, Any] = Field(..., description="Context information")


class HesitationEventMessage(BaseMessage):
    """Hesitation event message"""
    type: MessageType = MessageType.HESITATION_EVENT
    user_id: str = Field(..., description="User ID")
    hesitation_score: float = Field(..., ge=0, le=1, description="Hesitation score")
    uncertainty_level: float = Field(..., ge=0, le=1, description="Uncertainty level")
    cursor_position: Dict[str, float] = Field(..., description="Cursor position")
    duration_ms: Optional[int] = Field(None, description="Hesitation duration (ms)")


# ===== REQUEST/RESPONSE SCHEMAS =====

class RequestMessage(BaseMessage):
    """Request message"""
    type: MessageType = MessageType.REQUEST
    request_id: str = Field(..., description="Unique request ID")
    endpoint: str = Field(..., description="API endpoint")
    method: str = Field(..., description="HTTP method")
    data: Optional[Dict[str, Any]] = Field(None, description="Request data")


class ResponseMessage(BaseMessage):
    """Response message"""
    type: MessageType = MessageType.RESPONSE
    request_id: str = Field(..., description="Original request ID")
    status: int = Field(..., ge=200, le=599, description="HTTP status code")
    data: Optional[Dict[str, Any]] = Field(None, description="Response data")
    error: Optional[str] = Field(None, description="Error message if failed")


# ===== VALIDATION FUNCTIONS =====

def validate_message(message: Dict[str, Any]) -> BaseMessage:
    """
    Validate WebSocket message against schema
    
    Args:
        message: Message dictionary
        
    Returns:
        Validated message instance
        
    Raises:
        ValidationError: If message is invalid
    """
    # Determine message type
    msg_type = message.get('type')
    
    if not msg_type:
        raise ValidationError("Message type is required")
    
    # Map message types to schemas
    schema_map = {
        MessageType.AUTH: AuthMessage,
        MessageType.AUTH_SUCCESS: AuthSuccessMessage,
        MessageType.PING: PingMessage,
        MessageType.PONG: PongMessage,
        MessageType.SUBSCRIBE: SubscribeMessage,
        MessageType.UNSUBSCRIBE: UnsubscribeMessage,
        MessageType.BIOMETRIC_DATA: BiometricDataMessage,
        MessageType.PATTERN_DETECTED: PatternDetectedMessage,
        MessageType.COGNITIVE_STATE: CognitiveStateMessage,
        MessageType.INTENT_PREDICTION: IntentPredictionMessage,
        MessageType.HESITATION_EVENT: HesitationEventMessage,
        MessageType.REQUEST: RequestMessage,
        MessageType.RESPONSE: ResponseMessage,
        MessageType.ERROR: ErrorMessage
    }
    
    # Get appropriate schema
    schema_class = schema_map.get(msg_type)
    
    if not schema_class:
        raise ValidationError(f"Unknown message type: {msg_type}")
    
    # Validate against schema
    try:
        validated_message = schema_class(**message)
        return validated_message
    except ValidationError as e:
        logger.error(f"Message validation failed: {e}")
        raise


def create_error_message(
    error_code: str,
    error_message: str,
    details: Optional[Dict[str, Any]] = None,
    session_id: Optional[str] = None
) -> Dict[str, Any]:
    """
    Create error message
    
    Args:
        error_code: Error code
        error_message: Human-readable error message
        details: Additional error details
        session_id: Session ID
        
    Returns:
        Error message dictionary
    """
    error_msg = ErrorMessage(
        error_code=error_code,
        error_message=error_message,
        details=details,
        session_id=session_id
    )
    
    return error_msg.dict()


def validate_biometric_sample(sample: Dict[str, Any]) -> bool:
    """
    Validate biometric sample quality and ranges
    
    Args:
        sample: Biometric sample data
        
    Returns:
        True if sample is valid
    """
    try:
        BiometricDataMessage(**sample)
        return True
    except ValidationError as e:
        logger.warning(f"Invalid biometric sample: {e}")
        return False


def sanitize_message(message: Dict[str, Any]) -> Dict[str, Any]:
    """
    Sanitize message by removing sensitive data
    
    Args:
        message: Message dictionary
        
    Returns:
        Sanitized message
    """
    # Fields to remove
    sensitive_fields = ['token', 'password', 'secret', 'private_key']
    
    sanitized = message.copy()
    
    for field in sensitive_fields:
        if field in sanitized:
            sanitized[field] = '***REDACTED***'
    
    return sanitized
