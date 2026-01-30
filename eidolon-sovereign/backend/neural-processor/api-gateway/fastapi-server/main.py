#!/usr/bin/env python3
"""
EIDOLON API Gateway - Main Server
FastAPI-based gateway for cognitive system with WebSocket support
"""

import asyncio
import logging
import time
import uuid
from typing import Dict, Any, Optional, List
from contextlib import asynccontextmanager
from datetime import datetime, timedelta

from fastapi import FastAPI, Request, HTTPException, WebSocket, WebSocketDisconnect, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import uvicorn
import redis
from redis.cluster import RedisCluster
import jwt
from pydantic import BaseModel, Field, validator
from prometheus_client import Counter, Histogram, Gauge, generate_latest, CONTENT_TYPE_LATEST
import msgpack
from cryptography.fernet import Fernet
import numpy as np

# Import middleware and routes
from middleware.rate_limiter import RateLimiter, RateLimitException
from middleware.auth_middleware import AuthMiddleware, require_auth, require_role
from middleware.logging_middleware import LoggingMiddleware
from routes.cognitive_endpoints import router as cognitive_router
from routes.biometric_endpoints import router as biometric_router
from routes.admin_endpoints import router as admin_router

# ===== METRICS =====
API_REQUESTS = Counter('eidolon_api_requests_total', 'Total API requests', ['method', 'endpoint', 'status'])
API_LATENCY = Histogram('eidolon_api_latency_seconds', 'API request latency', ['endpoint'])
ACTIVE_CONNECTIONS = Gauge('eidolon_active_connections', 'Active WebSocket connections')
AUTHENTICATION_FAILURES = Counter('eidolon_auth_failures_total', 'Authentication failures', ['failure_type'])
RATE_LIMIT_HITS = Counter('eidolon_rate_limit_hits_total', 'Rate limit hits', ['endpoint', 'client'])

# ===== MODELS =====
class APIResponse(BaseModel):
    """Standard API response format"""
    success: bool = Field(..., description="Whether the request was successful")
    data: Optional[Any] = Field(None, description="Response data")
    error: Optional[str] = Field(None, description="Error message if unsuccessful")
    request_id: str = Field(..., description="Unique request identifier")
    timestamp: datetime = Field(..., description="Response timestamp")
    
    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }
    
    @classmethod
    def success_response(cls, data: Any = None, request_id: str = None):
        return cls(
            success=True,
            data=data,
            error=None,
            request_id=request_id or str(uuid.uuid4()),
            timestamp=datetime.utcnow()
        )
    
    @classmethod
    def error_response(cls, error: str, request_id: str = None):
        return cls(
            success=False,
            data=None,
            error=error,
            request_id=request_id or str(uuid.uuid4()),
            timestamp=datetime.utcnow()
        )

class HealthCheck(BaseModel):
    """Health check response"""
    status: str = Field(..., description="Service status")
    version: str = Field(..., description="API version")
    timestamp: datetime = Field(..., description="Current timestamp")
    uptime: float = Field(..., description="Service uptime in seconds")
    dependencies: Dict[str, str] = Field(..., description="Dependency status")

# ===== LIFECYCLE MANAGER (MOVED TO create_app) =====
# The lifespan context manager is now defined inside create_app() to have access to config


# OLD: Moved to create_app
# async def init_redis() -> Optional[redis.Redis]:
#     """Initialize Redis connection"""
#     ...


async def periodic_cleanup(app: FastAPI):
    """Periodic cleanup of expired data"""
    while True:
        try:
            # Clean expired sessions
            if app.state.redis_cluster:
                await cleanup_expired_sessions(app.state.redis_cluster)
            
            # Clean old WebSocket connections
            await app.state.ws_manager.cleanup_stale_connections()
            
            # Update metrics
            update_system_metrics(app)
            
            await asyncio.sleep(300)  # Run every 5 minutes
            
        except Exception as e:
            logging.error(f"Cleanup error: {e}")
            await asyncio.sleep(60)

async def cleanup_expired_sessions(redis_client):
    """Clean up expired authentication sessions"""
    pattern = "session:*"
    cursor = 0
    deleted_count = 0
    
    while True:
        cursor, keys = redis_client.scan(cursor=cursor, match=pattern, count=1000)
        
        for key in keys:
            try:
                # Check if session is expired
                ttl = redis_client.ttl(key)
                if ttl < 0:  # No TTL or expired
                    redis_client.delete(key)
                    deleted_count += 1
            except Exception as e:
                logging.warning(f"Failed to clean session {key}: {e}")
        
        if cursor == 0:
            break
    
    if deleted_count > 0:
        logging.info(f"Cleaned up {deleted_count} expired sessions")

def update_system_metrics(app: FastAPI):
    """Update system metrics"""
    # Update connection metrics
    ACTIVE_CONNECTIONS.set(len(app.state.ws_manager.active_connections))
    
    # Update Redis metrics if available
    if app.state.redis_cluster:
        try:
            info = app.state.redis_cluster.info('memory')
            app.state.redis_memory_usage = info.get('used_memory', 0)
        except Exception as e:
            logging.warning(f"Failed to get Redis metrics: {e}")

# ===== WEB SOCKET MANAGER =====
class WebSocketManager:
    """Manage WebSocket connections"""
    
    def __init__(self):
        self.active_connections: Dict[str, WebSocket] = {}
        self.connection_metadata: Dict[str, Dict[str, Any]] = {}
        self.message_queues: Dict[str, asyncio.Queue] = {}
    
    async def connect(self, websocket: WebSocket, client_id: str, metadata: Dict[str, Any]):
        """Accept WebSocket connection"""
        await websocket.accept()
        self.active_connections[client_id] = websocket
        self.connection_metadata[client_id] = metadata
        self.message_queues[client_id] = asyncio.Queue(maxsize=1000)
        
        # Start message handler
        asyncio.create_task(self._handle_messages(client_id))
        
        logging.info(f"WebSocket connected: {client_id}")
    
    async def disconnect(self, client_id: str):
        """Disconnect WebSocket"""
        if client_id in self.active_connections:
            del self.active_connections[client_id]
        if client_id in self.connection_metadata:
            del self.connection_metadata[client_id]
        if client_id in self.message_queues:
            del self.message_queues[client_id]
        
        logging.info(f"WebSocket disconnected: {client_id}")
    
    async def send_message(self, client_id: str, message: Dict[str, Any]):
        """Send message to specific client"""
        if client_id in self.active_connections:
            try:
                websocket = self.active_connections[client_id]
                await websocket.send_json(message)
            except Exception as e:
                logging.error(f"Failed to send message to {client_id}: {e}")
                await self.disconnect(client_id)
    
    async def broadcast(self, message: Dict[str, Any], exclude: List[str] = None):
        """Broadcast message to all connected clients"""
        exclude = exclude or []
        
        disconnected = []
        for client_id, websocket in self.active_connections.items():
            if client_id not in exclude:
                try:
                    await websocket.send_json(message)
                except Exception as e:
                    logging.error(f"Failed to broadcast to {client_id}: {e}")
                    disconnected.append(client_id)
        
        # Clean up disconnected clients
        for client_id in disconnected:
            await self.disconnect(client_id)
    
    async def _handle_messages(self, client_id: str):
        """Handle incoming WebSocket messages"""
        websocket = self.active_connections[client_id]
        metadata = self.connection_metadata[client_id]
        
        try:
            while True:
                # Receive message
                message = await websocket.receive_json()
                
                # Process message based on type
                message_type = message.get('type')
                
                if message_type == 'ping':
                    await self.send_message(client_id, {'type': 'pong', 'timestamp': time.time()})
                
                elif message_type == 'subscribe':
                    await self._handle_subscription(client_id, message)
                
                elif message_type == 'unsubscribe':
                    await self._handle_unsubscription(client_id, message)
                
                elif message_type == 'biometric_data':
                    await self._handle_biometric_data(client_id, message, metadata)
                
                elif message_type == 'cognitive_state':
                    await self._handle_cognitive_state(client_id, message, metadata)
                
                else:
                    logging.warning(f"Unknown message type from {client_id}: {message_type}")
        
        except WebSocketDisconnect:
            await self.disconnect(client_id)
        except Exception as e:
            logging.error(f"WebSocket error for {client_id}: {e}")
            await self.disconnect(client_id)
    
    async def _handle_subscription(self, client_id: str, message: Dict[str, Any]):
        """Handle subscription requests"""
        channel = message.get('channel')
        if not channel:
            return
        
        # Store subscription
        if 'subscriptions' not in self.connection_metadata[client_id]:
            self.connection_metadata[client_id]['subscriptions'] = set()
        
        self.connection_metadata[client_id]['subscriptions'].add(channel)
        
        # Send acknowledgment
        await self.send_message(client_id, {
            'type': 'subscription_ack',
            'channel': channel,
            'success': True
        })
    
    async def _handle_unsubscription(self, client_id: str, message: Dict[str, Any]):
        """Handle unsubscription requests"""
        channel = message.get('channel')
        if not channel:
            return
        
        # Remove subscription
        if 'subscriptions' in self.connection_metadata[client_id]:
            self.connection_metadata[client_id]['subscriptions'].discard(channel)
        
        # Send acknowledgment
        await self.send_message(client_id, {
            'type': 'unsubscription_ack',
            'channel': channel,
            'success': True
        })
    
    async def _handle_biometric_data(self, client_id: str, message: Dict[str, Any], metadata: Dict[str, Any]):
        """Handle biometric data from devices"""
        try:
            # Validate biometric data
            data = message.get('data', {})
            sensor_type = data.get('sensor_type')
            readings = data.get('readings', [])
            
            if not sensor_type or not readings:
                raise ValueError("Invalid biometric data format")
            
            # Process biometric data
            processed_data = {
                'client_id': client_id,
                'sensor_type': sensor_type,
                'readings': readings,
                'timestamp': time.time(),
                'metadata': metadata
            }
            
            # Forward to biometric processing queue (e.g., Kafka)
            # In production, this would publish to a message queue
            logging.info(f"Received biometric data from {client_id}: {sensor_type}")
            
            # Send acknowledgment
            await self.send_message(client_id, {
                'type': 'biometric_ack',
                'success': True,
                'timestamp': time.time()
            })
            
        except Exception as e:
            logging.error(f"Failed to process biometric data from {client_id}: {e}")
            await self.send_message(client_id, {
                'type': 'biometric_ack',
                'success': False,
                'error': str(e)
            })
    
    async def _handle_cognitive_state(self, client_id: str, message: Dict[str, Any], metadata: Dict[str, Any]):
        """Handle cognitive state updates"""
        try:
            # Validate cognitive state data
            state = message.get('state', {})
            intent = state.get('intent')
            confidence = state.get('confidence')
            
            if not intent or confidence is None:
                raise ValueError("Invalid cognitive state format")
            
            # Process cognitive state
            processed_state = {
                'client_id': client_id,
                'intent': intent,
                'confidence': confidence,
                'timestamp': time.time(),
                'metadata': metadata
            }
            
            # Forward to cognitive processing queue
            logging.info(f"Received cognitive state from {client_id}: {intent} ({confidence})")
            
            # Send acknowledgment
            await self.send_message(client_id, {
                'type': 'cognitive_state_ack',
                'success': True,
                'timestamp': time.time()
            })
            
        except Exception as e:
            logging.error(f"Failed to process cognitive state from {client_id}: {e}")
            await self.send_message(client_id, {
                'type': 'cognitive_state_ack',
                'success': False,
                'error': str(e)
            })
    
    async def cleanup_stale_connections(self):
        """Clean up stale WebSocket connections"""
        stale_clients = []
        current_time = time.time()
        
        for client_id, metadata in self.connection_metadata.items():
            last_activity = metadata.get('last_activity', 0)
            if current_time - last_activity > 300:  # 5 minutes inactivity
                stale_clients.append(client_id)
        
        for client_id in stale_clients:
            await self.disconnect(client_id)
        
        if stale_clients:
            logging.info(f"Cleaned up {len(stale_clients)} stale WebSocket connections")

# ===== FASTAPI APP INITIALIZATION =====
def create_app(config: Dict[str, Any] = None) -> FastAPI:
    """Create and configure FastAPI application"""
    
    # Load configuration
    if config is None:
        config = load_configuration()
    
    # Create lifespan manager with config closure
    @asynccontextmanager
    async def app_lifespan(app: FastAPI):
        """Manage application lifecycle with config"""
        app.state.start_time = time.time()
        app.state.request_counter = 0
        app.state.config = config
        
        # Initialize Redis cluster
        try:
            redis_config = {
                'host': config.get('redis_host', 'localhost'),
                'port': config.get('redis_port', 6379),
                'decode_responses': False,
                'socket_keepalive': True,
                'retry_on_timeout': True,
                'max_connections': 50
            }
            # Only add password if it's set and non-empty
            redis_password = config.get('redis_password')
            if redis_password:
                redis_config['password'] = redis_password
            
            redis_client = redis.Redis(**redis_config)
            await asyncio.to_thread(redis_client.ping)
            app.state.redis_cluster = redis_client
            logging.info("Redis connection established")
        except Exception as e:
            logging.error(f"Failed to connect to Redis: {e}")
            app.state.redis_cluster = None
            logging.warning("Running without Redis - some features will be limited")
        
        # Initialize rate limiter
        app.state.rate_limiter = RateLimiter(
            redis_client=app.state.redis_cluster,
            default_limits={"per_second": 100, "per_minute": 1000}
        )
        
        # Initialize WebSocket manager
        app.state.ws_manager = WebSocketManager()
        
        # Initialize encryption
        encryption_key = config.get("encryption_key")
        if not encryption_key:
            # Generate temporary key for development
            encryption_key = Fernet.generate_key()
            logging.warning("No ENCRYPTION_KEY set - using temporary key (development only)")
        elif isinstance(encryption_key, str):
            encryption_key = encryption_key.encode()
        app.state.cipher = Fernet(encryption_key)
        
        logging.info("Application startup complete")
        
        yield
        
        # Cleanup on shutdown
        logging.info("Shutting down...")
        if app.state.redis_cluster:
            app.state.redis_cluster.close()
    
    # Create FastAPI app with lifespan
    app = FastAPI(
        title="EIDOLON API Gateway",
        description="Cognitive System API Gateway",
        version="1.0.0",
        docs_url="/docs" if config.get("enable_docs", True) else None,
        redoc_url="/redoc" if config.get("enable_redoc", True) else None,
        openapi_url="/openapi.json" if config.get("enable_openapi", True) else None,
        lifespan=app_lifespan
    )
    
    # ===== MIDDLEWARE =====
    # CORS Middleware
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.get("cors_origins", ["*"]),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["*"]
    )
    
    # GZip Middleware
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    
    # Trusted Host Middleware
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=config.get("allowed_hosts", ["*"])
    )
    
    # Custom Middleware
    app.add_middleware(LoggingMiddleware)
    app.add_middleware(AuthMiddleware)
    
    # ===== ROUTERS =====
    app.include_router(cognitive_router, prefix="/api/v1/cognitive", tags=["cognitive"])
    app.include_router(biometric_router, prefix="/api/v1/biometric", tags=["biometric"])
    app.include_router(admin_router, prefix="/api/v1/admin", tags=["admin"])
    
    # ===== ROOT ENDPOINTS =====
    @app.get("/", include_in_schema=False)
    async def root():
        """Root endpoint"""
        return {
            "service": "EIDOLON API Gateway",
            "version": "1.0.0",
            "status": "operational",
            "timestamp": datetime.utcnow().isoformat()
        }
    
    @app.get("/health")
    async def health_check():
        """Health check endpoint"""
        dependencies = {
            "redis": "healthy" if app.state.redis_cluster else "unhealthy",
            "rate_limiter": "healthy",
            "auth_service": "healthy"
        }
        
        return HealthCheck(
            status="healthy",
            version="1.0.0",
            timestamp=datetime.utcnow(),
            uptime=time.time() - app.state.start_time,
            dependencies=dependencies
        )
    
    @app.get("/metrics")
    async def metrics():
        """Prometheus metrics endpoint"""
        metrics_data = generate_latest()
        return StreamingResponse(
            iter([metrics_data]),
            media_type=CONTENT_TYPE_LATEST
        )
    
    @app.get("/status")
    async def system_status(request: Request):
        """System status endpoint"""
        try:
            cpu_percent = get_cpu_usage()
            memory_percent = get_memory_percent()
        except Exception:
            cpu_percent = 0
            memory_percent = 0
            
        return {
            "requests_processed": request.app.state.request_counter,
            "active_connections": len(request.app.state.ws_manager.active_connections),
            "redis_connected": request.app.state.redis_cluster is not None,
            "postgres_connected": False,  # Not implemented yet
            "uptime": time.time() - request.app.state.start_time,
            "uptime_seconds": time.time() - request.app.state.start_time,
            "memory_usage_mb": get_memory_usage(),
            "cpu_percent": cpu_percent,
            "memory_percent": memory_percent,
        }
    
    # ===== WEBSOCKET ENDPOINTS =====
    @app.websocket("/ws/cognitive")
    async def cognitive_websocket(websocket: WebSocket, token: str = None):
        """Cognitive WebSocket endpoint"""
        client_id = str(uuid.uuid4())
        metadata = {"type": "cognitive", "authenticated": False, "last_activity": time.time()}
        
        # In development mode, allow unauthenticated connections
        is_dev = config.get("debug", False) or not config.get("jwt_secret")
        
        if token:
            try:
                # Validate token
                payload = jwt.decode(
                    token,
                    app.state.config.get("jwt_secret"),
                    algorithms=["HS256"]
                )
                metadata.update({
                    "authenticated": True,
                    "user_id": payload.get("sub"),
                    "roles": payload.get("roles", [])
                })
            except jwt.InvalidTokenError as e:
                logging.warning(f"WebSocket authentication failed: {e}")
                if not is_dev:
                    await websocket.close(code=1008, reason="Invalid token")
                    AUTHENTICATION_FAILURES.labels(failure_type="invalid_token").inc()
                    return
            except Exception as e:
                logging.error(f"WebSocket authentication error: {e}")
                if not is_dev:
                    await websocket.close(code=1011, reason="Internal error")
                    return
        elif not is_dev:
            await websocket.close(code=1008, reason="Authentication required")
            AUTHENTICATION_FAILURES.labels(failure_type="missing_token").inc()
            return
        
        await app.state.ws_manager.connect(websocket, client_id, metadata)
    
    @app.websocket("/ws/biometric")
    async def biometric_websocket(websocket: WebSocket, device_id: str = None):
        """Biometric WebSocket endpoint for device connections"""
        if not device_id:
            await websocket.close(code=1008, reason="Device ID required")
            return
        
        client_id = f"device_{device_id}"
        metadata = {"type": "biometric", "device_id": device_id, "authenticated": True}
        
        await app.state.ws_manager.connect(websocket, client_id, metadata)
    
    # ===== ERROR HANDLERS =====
    @app.exception_handler(HTTPException)
    async def http_exception_handler(request: Request, exc: HTTPException):
        """Handle HTTP exceptions"""
        API_REQUESTS.labels(
            method=request.method,
            endpoint=request.url.path,
            status=exc.status_code
        ).inc()
        
        return JSONResponse(
            status_code=exc.status_code,
            content=APIResponse.error_response(
                error=exc.detail,
                request_id=request.state.request_id if hasattr(request.state, 'request_id') else None
            ).dict()
        )
    
    @app.exception_handler(RateLimitException)
    async def rate_limit_handler(request: Request, exc: RateLimitException):
        """Handle rate limit exceptions"""
        RATE_LIMIT_HITS.labels(
            endpoint=request.url.path,
            client=request.state.client_id if hasattr(request.state, 'client_id') else 'unknown'
        ).inc()
        
        response_data = APIResponse.error_response(
            error=f"Rate limit exceeded: {exc.detail}",
            request_id=request.state.request_id if hasattr(request.state, 'request_id') else None
        )
        # Convert datetime to string for JSON serialization
        response_dict = response_data.dict()
        response_dict['timestamp'] = response_dict['timestamp'].isoformat()
        
        return JSONResponse(
            status_code=429,
            content=response_dict
        )
    
    @app.exception_handler(Exception)
    async def generic_exception_handler(request: Request, exc: Exception):
        """Handle generic exceptions"""
        logging.error(f"Unhandled exception: {exc}", exc_info=True)
        
        response_data = APIResponse.error_response(
            error="Internal server error",
            request_id=request.state.request_id if hasattr(request.state, 'request_id') else None
        )
        # Convert datetime to string for JSON serialization
        response_dict = response_data.dict()
        response_dict['timestamp'] = response_dict['timestamp'].isoformat()
        
        return JSONResponse(
            status_code=500,
            content=response_dict
        )
    
    return app

def load_configuration() -> Dict[str, Any]:
    """Load configuration from environment and files"""
    import os
    from dotenv import load_dotenv
    
    load_dotenv()
    
    # Validate required secrets in production
    app_env = os.getenv("APP_ENV", "development")
    if app_env == "production":
        required_vars = ["JWT_SECRET", "ENCRYPTION_KEY"]
        missing = [var for var in required_vars if not os.getenv(var)]
        if missing:
            raise ValueError(f"Missing required environment variables in production: {', '.join(missing)}")
    
    return {
        # Server configuration
        "host": os.getenv("HOST", "0.0.0.0"),
        "port": int(os.getenv("PORT", 8000)),
        "debug": os.getenv("DEBUG", "false").lower() == "true",
        "workers": int(os.getenv("WORKERS", 4)),
        
        # Security
        "jwt_secret": os.getenv("JWT_SECRET"),  # Must be set in production
        "encryption_key": os.getenv("ENCRYPTION_KEY"),  # Must be set in production
        "cors_origins": os.getenv("CORS_ORIGINS", "http://localhost:3000").split(","),
        "allowed_hosts": os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1").split(","),
        
        # Redis
        "redis_host": os.getenv("REDIS_HOST", "localhost"),
        "redis_port": int(os.getenv("REDIS_PORT", 6379)),
        "redis_password": os.getenv("REDIS_PASSWORD"),
        "redis_cluster_mode": os.getenv("REDIS_CLUSTER_MODE", "false").lower() == "true",
        
        # Features
        "enable_docs": os.getenv("ENABLE_DOCS", "true").lower() == "true",
        "enable_redoc": os.getenv("ENABLE_REDOC", "true").lower() == "true",
        "enable_openapi": os.getenv("ENABLE_OPENAPI", "true").lower() == "true",
        
        # Rate limiting
        "rate_limit_per_second": int(os.getenv("RATE_LIMIT_PER_SECOND", 100)),
        "rate_limit_per_minute": int(os.getenv("RATE_LIMIT_PER_MINUTE", 1000)),
        
        # Timeouts
        "request_timeout": int(os.getenv("REQUEST_TIMEOUT", 30)),
        "websocket_timeout": int(os.getenv("WEBSOCKET_TIMEOUT", 300)),
    }

def get_memory_usage() -> float:
    """Get current memory usage in MB"""
    import psutil
    process = psutil.Process()
    return process.memory_info().rss / 1024 / 1024

def get_cpu_usage() -> float:
    """Get CPU usage percentage"""
    import psutil
    return psutil.cpu_percent(interval=0.1)

def get_memory_percent() -> float:
    """Get memory usage percentage"""
    import psutil
    return psutil.virtual_memory().percent

# ===== CREATE MODULE-LEVEL APP INSTANCE =====
# Create app instance - lifespan will be managed by uvicorn
app = create_app()

# Export app for uvicorn
__all__ = ['app']

# ===== MAIN ENTRY POINT =====
if __name__ == "__main__":
    import os
    import sys
    
    # Configure logging with fallback to stdout if log directory doesn't exist
    log_dir = os.getenv("LOG_DIR", "/var/log/eidolon")
    log_file = os.path.join(log_dir, "api-gateway.log")
    
    handlers = [logging.StreamHandler(sys.stdout)]
    
    # Try to create log file if directory exists or can be created
    try:
        os.makedirs(log_dir, exist_ok=True)
        handlers.append(logging.FileHandler(log_file))
        print(f"Logging to: {log_file}")
    except (PermissionError, OSError) as e:
        print(f"Warning: Cannot write to {log_file}: {e}")
        print("Logging to stdout only")
    
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        handlers=handlers
    )
    
    # Create application
    app = create_app()
    
    # Run server
    config = app.state.config
    uvicorn.run(
        app,
        host=config["host"],
        port=config["port"],
        debug=config["debug"],
        workers=config["workers"],
        log_level="info",
        access_log=True
    )