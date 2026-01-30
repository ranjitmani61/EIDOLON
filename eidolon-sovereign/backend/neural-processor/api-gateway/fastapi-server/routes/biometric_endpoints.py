#!/usr/bin/env python3
"""
Biometric Endpoints
API routes for biometric data processing, analysis, and stream management
"""

import asyncio
import logging
from typing import Dict, Any, Optional, List
from datetime import datetime, timedelta
import uuid
import numpy as np
from collections import deque

from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field, validator
from prometheus_client import Counter, Histogram, Gauge

from middleware.auth_middleware import require_auth, require_role, TokenPayload, TokenScope
from middleware.rate_limiter import rate_limit

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Metrics
BIOMETRIC_STREAMS = Gauge('biometric_streams_active', 'Active biometric streams')
BIOMETRIC_SAMPLES = Counter('biometric_samples_total', 'Total biometric samples', ['type'])
BIOMETRIC_ANOMALIES = Counter('biometric_anomalies_total', 'Biometric anomalies detected', ['type'])
BIOMETRIC_LATENCY = Histogram('biometric_processing_latency_seconds', 'Biometric processing latency')

router = APIRouter(prefix="/biometric", tags=["Biometric"])

# ===== REQUEST MODELS =====

class BiometricSample(BaseModel):
    """Single biometric data sample"""
    timestamp: datetime = Field(..., description="Sample timestamp")
    heart_rate: Optional[float] = Field(None, ge=30, le=220, description="Heart rate (BPM)")
    heart_rate_variability: Optional[float] = Field(None, ge=0, le=200, description="HRV (ms)")
    skin_conductance: Optional[float] = Field(None, ge=0, le=100, description="Skin conductance (µS)")
    skin_temperature: Optional[float] = Field(None, ge=20, le=45, description="Skin temperature (°C)")
    respiratory_rate: Optional[float] = Field(None, ge=5, le=60, description="Respiratory rate (breaths/min)")
    blood_oxygen: Optional[float] = Field(None, ge=0, le=100, description="Blood oxygen saturation (%)")
    pupil_dilation: Optional[float] = Field(None, ge=2, le=8, description="Pupil diameter (mm)")
    blink_rate: Optional[float] = Field(None, ge=0, le=60, description="Blinks per minute")

class BiometricStreamRequest(BaseModel):
    """Request to start biometric stream"""
    user_id: str = Field(..., description="User identifier")
    session_id: Optional[str] = Field(None, description="Session identifier")
    stream_types: List[str] = Field(
        ["heart_rate", "skin_conductance"],
        description="Types of biometric data to stream"
    )
    sampling_rate: int = Field(10, ge=1, le=100, description="Samples per second")
    quality_threshold: float = Field(0.7, ge=0, le=1, description="Minimum data quality threshold")

class BiometricBatchRequest(BaseModel):
    """Request for batch biometric data submission"""
    user_id: str = Field(..., description="User identifier")
    session_id: Optional[str] = Field(None, description="Session identifier")
    samples: List[BiometricSample] = Field(..., min_items=1, description="Biometric samples")
    metadata: Optional[Dict[str, Any]] = Field(None, description="Additional metadata")

class BiometricAnalysisRequest(BaseModel):
    """Request for biometric analysis"""
    user_id: str = Field(..., description="User identifier")
    time_range: Optional[Dict[str, datetime]] = Field(None, description="Time range for analysis")
    analysis_types: List[str] = Field(
        ["stress", "engagement", "fatigue"],
        description="Types of analysis to perform"
    )
    include_recommendations: bool = Field(True, description="Include health recommendations")

# ===== RESPONSE MODELS =====

class BiometricStreamResponse(BaseModel):
    """Biometric stream response"""
    stream_id: str = Field(..., description="Stream identifier")
    websocket_url: str = Field(..., description="WebSocket URL for streaming")
    access_token: str = Field(..., description="Access token for stream")
    expires_at: datetime = Field(..., description="Token expiration")
    metadata: Dict[str, Any] = Field(..., description="Stream metadata")

class BiometricBatchResponse(BaseModel):
    """Batch submission response"""
    samples_received: int = Field(..., description="Number of samples received")
    samples_processed: int = Field(..., description="Number of samples processed")
    samples_rejected: int = Field(..., description="Number of samples rejected")
    quality_score: float = Field(..., ge=0, le=1, description="Overall data quality score")
    anomalies_detected: List[Dict[str, Any]] = Field(..., description="Detected anomalies")

class StressAnalysis(BaseModel):
    """Stress level analysis"""
    stress_level: float = Field(..., ge=0, le=1, description="Overall stress level")
    stress_trend: str = Field(..., description="Stress trend (increasing/decreasing/stable)")
    contributing_factors: List[str] = Field(..., description="Factors contributing to stress")
    confidence: float = Field(..., ge=0, le=1, description="Analysis confidence")

class EngagementAnalysis(BaseModel):
    """Engagement level analysis"""
    engagement_level: float = Field(..., ge=0, le=1, description="Overall engagement level")
    attention_span: float = Field(..., description="Attention span in seconds")
    peak_periods: List[Dict[str, Any]] = Field(..., description="Peak engagement periods")
    confidence: float = Field(..., ge=0, le=1, description="Analysis confidence")

class FatigueAnalysis(BaseModel):
    """Fatigue analysis"""
    fatigue_level: float = Field(..., ge=0, le=1, description="Overall fatigue level")
    fatigue_type: str = Field(..., description="Type of fatigue (physical/mental/emotional)")
    onset_time: Optional[datetime] = Field(None, description="Fatigue onset time")
    recommendations: List[str] = Field(..., description="Recovery recommendations")

class BiometricAnalysisResponse(BaseModel):
    """Comprehensive biometric analysis response"""
    stress_analysis: Optional[StressAnalysis] = None
    engagement_analysis: Optional[EngagementAnalysis] = None
    fatigue_analysis: Optional[FatigueAnalysis] = None
    overall_wellbeing: float = Field(..., ge=0, le=1, description="Overall wellbeing score")
    recommendations: List[str] = Field(..., description="Health and performance recommendations")
    metadata: Dict[str, Any] = Field(..., description="Analysis metadata")

# ===== ENDPOINTS =====

@router.post("/stream/start", response_model=BiometricStreamResponse)
@rate_limit(requests=10, period_seconds=60)
async def start_biometric_stream(
    request: BiometricStreamRequest,
    token: TokenPayload = Depends(require_auth)
):
    """
    Start a real-time biometric data stream
    
    Initiates a WebSocket connection for streaming biometric data.
    Returns connection details and access token.
    """
    try:
        # Verify biometric scope
        if TokenScope.BIOMETRIC not in token.scopes:
            raise HTTPException(status_code=403, detail="Biometric scope required")
        
        # Generate stream ID
        stream_id = str(uuid.uuid4())
        session_id = request.session_id or str(uuid.uuid4())
        
        # Generate stream access token (valid for 1 hour)
        stream_token = generate_stream_token(
            stream_id=stream_id,
            user_id=request.user_id,
            session_id=session_id
        )
        
        # Store stream configuration in Redis
        # await store_stream_config(stream_id, request)
        
        BIOMETRIC_STREAMS.inc()
        
        logger.info(f"Started biometric stream {stream_id} for user {request.user_id}")
        
        return BiometricStreamResponse(
            stream_id=stream_id,
            websocket_url=f"wss://api.eidolon.ai/ws/biometric/{stream_id}",
            access_token=stream_token,
            expires_at=datetime.utcnow() + timedelta(hours=1),
            metadata={
                'session_id': session_id,
                'stream_types': request.stream_types,
                'sampling_rate': request.sampling_rate,
                'quality_threshold': request.quality_threshold
            }
        )
        
    except Exception as e:
        logger.error(f"Failed to start biometric stream: {e}")
        raise HTTPException(status_code=500, detail=f"Stream initialization failed: {str(e)}")

@router.post("/batch", response_model=BiometricBatchResponse)
@rate_limit(requests=100, period_seconds=60)
async def submit_biometric_batch(
    request: BiometricBatchRequest,
    token: TokenPayload = Depends(require_auth),
    background_tasks: BackgroundTasks = None
):
    """
    Submit a batch of biometric data samples
    
    Accepts multiple biometric samples for batch processing.
    Performs quality checks and anomaly detection.
    """
    try:
        with BIOMETRIC_LATENCY.time():
            samples_received = len(request.samples)
            samples_processed = 0
            samples_rejected = 0
            quality_scores = []
            anomalies_detected = []
            
            for sample in request.samples:
                # Validate sample quality
                quality_score = calculate_sample_quality(sample)
                quality_scores.append(quality_score)
                
                if quality_score < 0.5:
                    samples_rejected += 1
                    continue
                
                # Detect anomalies
                sample_dict = sample.dict(exclude_none=True)
                anomaly = detect_biometric_anomaly(sample_dict)
                
                if anomaly:
                    anomalies_detected.append({
                        'timestamp': sample.timestamp.isoformat(),
                        'type': anomaly['type'],
                        'severity': anomaly['severity'],
                        'value': anomaly['value']
                    })
                    BIOMETRIC_ANOMALIES.labels(type=anomaly['type']).inc()
                
                # Count sample types
                for field, value in sample_dict.items():
                    if value is not None and field != 'timestamp':
                        BIOMETRIC_SAMPLES.labels(type=field).inc()
                
                samples_processed += 1
            
            overall_quality = np.mean(quality_scores) if quality_scores else 0.0
            
            # Store samples in database (background task)
            if background_tasks:
                background_tasks.add_task(
                    store_biometric_samples,
                    request.user_id,
                    request.session_id,
                    request.samples
                )
            
            logger.info(
                f"Processed {samples_processed}/{samples_received} biometric samples "
                f"for user {request.user_id}"
            )
            
            return BiometricBatchResponse(
                samples_received=samples_received,
                samples_processed=samples_processed,
                samples_rejected=samples_rejected,
                quality_score=float(overall_quality),
                anomalies_detected=anomalies_detected
            )
            
    except Exception as e:
        logger.error(f"Batch processing error: {e}")
        raise HTTPException(status_code=500, detail=f"Batch processing failed: {str(e)}")

@router.post("/analyze", response_model=BiometricAnalysisResponse)
@rate_limit(requests=50, period_seconds=60)
async def analyze_biometric_data(
    request: BiometricAnalysisRequest,
    token: TokenPayload = Depends(require_auth)
):
    """
    Analyze biometric data for health and performance insights
    
    Performs comprehensive analysis including stress, engagement,
    and fatigue detection with personalized recommendations.
    """
    try:
        # Fetch biometric data for user
        # In production, this would query TimescaleDB
        biometric_data = await fetch_biometric_data(
            request.user_id,
            request.time_range
        )
        
        # Initialize analysis results
        stress_analysis = None
        engagement_analysis = None
        fatigue_analysis = None
        
        # Perform requested analyses
        if "stress" in request.analysis_types:
            stress_analysis = analyze_stress(biometric_data)
        
        if "engagement" in request.analysis_types:
            engagement_analysis = analyze_engagement(biometric_data)
        
        if "fatigue" in request.analysis_types:
            fatigue_analysis = analyze_fatigue(biometric_data)
        
        # Calculate overall wellbeing score
        wellbeing_scores = []
        if stress_analysis:
            wellbeing_scores.append(1 - stress_analysis.stress_level)
        if engagement_analysis:
            wellbeing_scores.append(engagement_analysis.engagement_level)
        if fatigue_analysis:
            wellbeing_scores.append(1 - fatigue_analysis.fatigue_level)
        
        overall_wellbeing = np.mean(wellbeing_scores) if wellbeing_scores else 0.5
        
        # Generate recommendations
        recommendations = []
        if request.include_recommendations:
            recommendations = generate_health_recommendations(
                stress_analysis,
                engagement_analysis,
                fatigue_analysis
            )
        
        return BiometricAnalysisResponse(
            stress_analysis=stress_analysis,
            engagement_analysis=engagement_analysis,
            fatigue_analysis=fatigue_analysis,
            overall_wellbeing=float(overall_wellbeing),
            recommendations=recommendations,
            metadata={
                'user_id': request.user_id,
                'analysis_types': request.analysis_types,
                'data_points': len(biometric_data),
                'timestamp': datetime.utcnow().isoformat()
            }
        )
        
    except Exception as e:
        logger.error(f"Biometric analysis error: {e}")
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")

@router.websocket("/ws/{stream_id}")
async def biometric_websocket(websocket: WebSocket, stream_id: str):
    """
    WebSocket endpoint for real-time biometric streaming
    
    Accepts biometric data samples in real-time and provides
    live analysis feedback.
    """
    await websocket.accept()
    
    try:
        # Authenticate stream
        auth_message = await websocket.receive_json()
        token = auth_message.get('token')
        
        # Validate token
        # is_valid = await validate_stream_token(token, stream_id)
        is_valid = True  # Mock validation
        
        if not is_valid:
            await websocket.send_json({'error': 'Invalid stream token'})
            await websocket.close()
            return
        
        logger.info(f"Biometric WebSocket connected: {stream_id}")
        BIOMETRIC_STREAMS.inc()
        
        # Initialize sample buffer for real-time analysis
        sample_buffer = deque(maxlen=100)
        
        while True:
            try:
                # Receive biometric sample
                data = await websocket.receive_json()
                
                # Parse sample
                sample = BiometricSample(**data)
                sample_buffer.append(sample)
                
                # Count sample
                sample_dict = sample.dict(exclude_none=True)
                for field in sample_dict:
                    if field != 'timestamp':
                        BIOMETRIC_SAMPLES.labels(type=field).inc()
                
                # Perform real-time analysis every 10 samples
                if len(sample_buffer) >= 10:
                    analysis = perform_realtime_analysis(list(sample_buffer))
                    
                    # Send analysis back to client
                    await websocket.send_json({
                        'type': 'analysis',
                        'data': analysis
                    })
                
                # Send acknowledgment
                await websocket.send_json({
                    'type': 'ack',
                    'timestamp': datetime.utcnow().isoformat()
                })
                
            except WebSocketDisconnect:
                logger.info(f"Biometric WebSocket disconnected: {stream_id}")
                break
                
            except Exception as e:
                logger.error(f"WebSocket error: {e}")
                await websocket.send_json({'error': str(e)})
        
    finally:
        BIOMETRIC_STREAMS.dec()
        await websocket.close()

# ===== HELPER FUNCTIONS =====

def generate_stream_token(stream_id: str, user_id: str, session_id: str) -> str:
    """Generate access token for biometric stream"""
    # In production, use proper JWT signing
    return f"stream_{stream_id}_{user_id}_{session_id}"

def calculate_sample_quality(sample: BiometricSample) -> float:
    """Calculate quality score for biometric sample"""
    # Check how many fields are populated
    sample_dict = sample.dict(exclude_none=True)
    populated_fields = len(sample_dict) - 1  # Exclude timestamp
    max_fields = 8  # Total number of biometric fields
    
    completeness = populated_fields / max_fields
    
    # Check if values are within reasonable ranges (already validated by Pydantic)
    # Add additional quality checks here
    
    return completeness

def detect_biometric_anomaly(sample: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Detect anomalies in biometric sample"""
    # Heart rate anomalies
    if 'heart_rate' in sample:
        hr = sample['heart_rate']
        if hr > 180:
            return {'type': 'high_heart_rate', 'severity': 'high', 'value': hr}
        elif hr < 40:
            return {'type': 'low_heart_rate', 'severity': 'high', 'value': hr}
    
    # Skin conductance anomalies
    if 'skin_conductance' in sample and sample['skin_conductance'] > 20:
        return {'type': 'high_arousal', 'severity': 'medium', 'value': sample['skin_conductance']}
    
    return None

async def fetch_biometric_data(user_id: str, time_range: Optional[Dict[str, datetime]]) -> List[Dict[str, Any]]:
    """Fetch biometric data from database"""
    # Mock data - in production, query TimescaleDB
    return [
        {
            'timestamp': datetime.utcnow() - timedelta(minutes=i),
            'heart_rate': 70 + np.random.randn() * 5,
            'skin_conductance': 5 + np.random.randn() * 2
        }
        for i in range(100)
    ]

def analyze_stress(data: List[Dict[str, Any]]) -> StressAnalysis:
    """Analyze stress levels from biometric data"""
    # Extract heart rate and skin conductance
    heart_rates = [d.get('heart_rate', 70) for d in data]
    skin_conductance = [d.get('skin_conductance', 5) for d in data]
    
    # Calculate stress indicators
    avg_hr = np.mean(heart_rates)
    hr_variability = np.std(heart_rates)
    avg_sc = np.mean(skin_conductance)
    
    # Stress level (0-1)
    stress_level = (
        ((avg_hr - 60) / 60) * 0.4 +  # Elevated heart rate
        (1 - hr_variability / 20) * 0.3 +  # Low HRV indicates stress
        (avg_sc / 20) * 0.3  # High skin conductance
    )
    stress_level = min(max(stress_level, 0), 1)
    
    # Determine trend
    recent_stress = np.mean([(heart_rates[i] - 60) / 60 for i in range(-10, 0)])
    earlier_stress = np.mean([(heart_rates[i] - 60) / 60 for i in range(-30, -10)])
    
    if recent_stress > earlier_stress + 0.1:
        trend = "increasing"
    elif recent_stress < earlier_stress - 0.1:
        trend = "decreasing"
    else:
        trend = "stable"
    
    # Identify contributing factors
    factors = []
    if avg_hr > 90:
        factors.append("elevated_heart_rate")
    if hr_variability < 30:
        factors.append("low_heart_rate_variability")
    if avg_sc > 15:
        factors.append("high_arousal")
    
    return StressAnalysis(
        stress_level=float(stress_level),
        stress_trend=trend,
        contributing_factors=factors,
        confidence=0.85
    )

def analyze_engagement(data: List[Dict[str, Any]]) -> EngagementAnalysis:
    """Analyze engagement levels from biometric data"""
    # Extract metrics
    heart_rates = [d.get('heart_rate', 70) for d in data]
    blink_rates = [d.get('blink_rate', 15) for d in data]
    
    # Calculate engagement indicators
    hr_variance = np.var(heart_rates)
    avg_blink_rate = np.mean(blink_rates) if blink_rates else 15
    
    # Engagement level
    engagement_level = min(hr_variance / 100, 1) * 0.6 + (1 - abs(avg_blink_rate - 15) / 15) * 0.4
    engagement_level = min(max(engagement_level, 0), 1)
    
    # Attention span (mock calculation)
    attention_span = 180 * engagement_level
    
    # Peak periods
    peak_periods = [
        {
            'start': datetime.utcnow() - timedelta(minutes=20),
            'duration': 300,
            'engagement_level': 0.9
        }
    ]
    
    return EngagementAnalysis(
        engagement_level=float(engagement_level),
        attention_span=float(attention_span),
        peak_periods=peak_periods,
        confidence=0.8
    )

def analyze_fatigue(data: List[Dict[str, Any]]) -> FatigueAnalysis:
    """Analyze fatigue from biometric data"""
    # Extract metrics
    heart_rates = [d.get('heart_rate', 70) for d in data]
    blink_rates = [d.get('blink_rate', 15) for d in data]
    
    # Calculate fatigue indicators
    hr_decline = (heart_rates[0] - heart_rates[-1]) / heart_rates[0]
    blink_increase = (blink_rates[-1] - blink_rates[0]) / blink_rates[0] if blink_rates else 0
    
    # Fatigue level
    fatigue_level = max(hr_decline, 0) * 0.5 + max(blink_increase, 0) * 0.5
    fatigue_level = min(max(fatigue_level, 0), 1)
    
    # Determine fatigue type
    if fatigue_level > 0.3:
        fatigue_type = "mental"
    else:
        fatigue_type = "none"
    
    # Recommendations
    recommendations = []
    if fatigue_level > 0.6:
        recommendations.extend(["Take a 15-minute break", "Consider a short walk"])
    elif fatigue_level > 0.4:
        recommendations.append("Stretch and hydrate")
    
    return FatigueAnalysis(
        fatigue_level=float(fatigue_level),
        fatigue_type=fatigue_type,
        onset_time=datetime.utcnow() - timedelta(minutes=30) if fatigue_level > 0.4 else None,
        recommendations=recommendations
    )

def generate_health_recommendations(
    stress: Optional[StressAnalysis],
    engagement: Optional[EngagementAnalysis],
    fatigue: Optional[FatigueAnalysis]
) -> List[str]:
    """Generate personalized health recommendations"""
    recommendations = []
    
    if stress and stress.stress_level > 0.7:
        recommendations.extend([
            "Practice deep breathing exercises",
            "Take regular breaks",
            "Consider meditation or mindfulness"
        ])
    
    if engagement and engagement.engagement_level < 0.4:
        recommendations.extend([
            "Increase task variety",
            "Set shorter task milestones",
            "Minimize distractions"
        ])
    
    if fatigue and fatigue.fatigue_level > 0.6:
        recommendations.extend([
            "Take an immediate break",
            "Ensure adequate hydration",
            "Consider power nap if possible"
        ])
    
    return recommendations[:5]  # Limit to top 5

def perform_realtime_analysis(samples: List[BiometricSample]) -> Dict[str, Any]:
    """Perform real-time analysis on sample buffer"""
    # Extract recent metrics
    recent_hr = [s.heart_rate for s in samples if s.heart_rate is not None]
    
    if not recent_hr:
        return {'status': 'insufficient_data'}
    
    avg_hr = np.mean(recent_hr)
    hr_trend = "stable"
    
    if len(recent_hr) > 5:
        recent_avg = np.mean(recent_hr[-5:])
        earlier_avg = np.mean(recent_hr[:5])
        if recent_avg > earlier_avg + 5:
            hr_trend = "increasing"
        elif recent_avg < earlier_avg - 5:
            hr_trend = "decreasing"
    
    return {
        'status': 'ok',
        'avg_heart_rate': float(avg_hr),
        'heart_rate_trend': hr_trend,
        'sample_count': len(samples)
    }

async def store_biometric_samples(user_id: str, session_id: Optional[str], samples: List[BiometricSample]):
    """Store biometric samples in database"""
    logger.info(f"Storing {len(samples)} biometric samples for user {user_id}")
    # In production, batch insert into TimescaleDB


