#!/usr/bin/env python3
"""
Logging Middleware
Structured logging for API requests and responses
"""

import json
import logging
import time
import uuid
from typing import Dict, Any, Optional, List
from datetime import datetime
from contextlib import asynccontextmanager

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp, Message, Receive, Send
import structlog
from prometheus_client import Counter, Histogram

# ===== METRICS =====
REQUEST_DURATION = Histogram(
    'eidolon_http_request_duration_seconds',
    'HTTP request duration in seconds',
    ['method', 'endpoint', 'status_code']
)
REQUEST_SIZE = Histogram(
    'eidolon_http_request_size_bytes',
    'HTTP request size in bytes',
    ['method', 'endpoint']
)
RESPONSE_SIZE = Histogram(
    'eidolon_http_response_size_bytes',
    'HTTP response size in bytes',
    ['method', 'endpoint', 'status_code']
)
UNHANDLED_EXCEPTIONS = Counter(
    'eidolon_http_unhandled_exceptions_total',
    'Unhandled exceptions in HTTP requests',
    ['method', 'endpoint']
)

# ===== STRUCTURED LOGGER =====
class StructuredLogger:
    """Structured logging with context"""
    
    def __init__(self):
        # Configure structlog
        structlog.configure(
            processors=[
                structlog.processors.TimeStamper(fmt="iso"),
                structlog.processors.JSONRenderer()
            ],
            wrapper_class=structlog.BoundLogger,
            context_class=dict,
            logger_factory=structlog.PrintLoggerFactory()
        )
        
        self.logger = structlog.get_logger()
        
        # Log levels
        self.levels = {
            "debug": self.logger.debug,
            "info": self.logger.info,
            "warning": self.logger.warn,
            "error": self.logger.error,
            "critical": self.logger.critical
        }
    
    def log_request(self, request_id: str, request: Request, start_time: float):
        """Log incoming request"""
        log_data = {
            "request_id": request_id,
            "method": request.method,
            "url": str(request.url),
            "path": request.url.path,
            "query_params": dict(request.query_params),
            "client_ip": request.client.host if request.client else None,
            "user_agent": request.headers.get("user-agent"),
            "content_type": request.headers.get("content-type"),
            "content_length": request.headers.get("content-length"),
            "referer": request.headers.get("referer"),
            "start_time": start_time,
            "event": "request_started"
        }
        
        # Add authentication info if available
        if hasattr(request.state, 'user'):
            log_data["user_id"] = request.state.user.sub
            log_data["user_roles"] = request.state.user.roles
        
        # Use standard logging instead of structlog for compatibility
        logging.info(f"HTTP request started - {log_data['method']} {log_data['path']} - request_id: {log_data['request_id']}")
    
    def log_response(self, 
                    request_id: str, 
                    request: Request, 
                    response: Response, 
                    start_time: float,
                    response_body: Optional[bytes] = None):
        """Log response"""
        end_time = time.time()
        duration = end_time - start_time
        
        log_data = {
            "request_id": request_id,
            "method": request.method,
            "path": request.url.path,
            "status_code": response.status_code,
            "duration_seconds": duration,
            "response_size": len(response_body) if response_body else 0,
            "end_time": end_time,
            "event": "request_completed"
        }
        
        # Add rate limit info if available
        if hasattr(request.state, 'rate_limit'):
            log_data["rate_limit_remaining"] = request.state.rate_limit.remaining
        
        # Log at appropriate level based on status code
        if response.status_code >= 500:
            logging.error(f"HTTP request completed with server error - {log_data['method']} {log_data['path']} - status: {log_data['status_code']} - duration: {duration:.3f}s")
        elif response.status_code >= 400:
            logging.warning(f"HTTP request completed with client error - {log_data['method']} {log_data['path']} - status: {log_data['status_code']} - duration: {duration:.3f}s")
        else:
            logging.info(f"HTTP request completed - {log_data['method']} {log_data['path']} - status: {log_data['status_code']} - duration: {duration:.3f}s")
    
    def log_exception(self, 
                     request_id: str, 
                     request: Request, 
                     exception: Exception,
                     start_time: float):
        """Log exception"""
        end_time = time.time()
        duration = end_time - start_time
        
        log_data = {
            "request_id": request_id,
            "method": request.method,
            "path": request.url.path,
            "exception_type": type(exception).__name__,
            "exception_message": str(exception),
            "duration_seconds": duration,
            "end_time": end_time
        }
        
        # Use standard logging instead of structlog
        logging.error(f"HTTP request failed - {log_data['method']} {log_data['path']} - {type(exception).__name__}: {exception}", exc_info=True)
    
    def log_websocket(self, 
                     client_id: str, 
                     event: str, 
                     metadata: Dict[str, Any],
                     message: Optional[Dict[str, Any]] = None):
        """Log WebSocket events"""
        log_data = {
            "client_id": client_id,
            "event": event,
            "metadata": metadata,
            "timestamp": time.time()
        }
        
        if message:
            log_data["message"] = message
        
        self.logger.info(f"WebSocket {event}", **log_data)

# ===== REQUEST/ RESPONSE INTERCEPTOR =====
class RequestResponseInterceptor:
    """Intercept request and response bodies for logging"""
    
    def __init__(self, app: ASGIApp):
        self.app = app
    
    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        
        request = Request(scope, receive)
        request_id = str(uuid.uuid4())
        
        # Store request ID in request state
        request.state.request_id = request_id
        
        # Intercept request body
        request_body = await self._read_request_body(request)
        
        # Create custom send function to intercept response
        response_sent = False
        
        async def send_wrapper(message: Message):
            nonlocal response_sent
            
            if message["type"] == "http.response.start":
                # Store response headers
                pass
            elif message["type"] == "http.response.body":
                # We could intercept response body here
                # but it's complex with streaming responses
                pass
            
            await send(message)
        
        # Process request
        start_time = time.time()
        
        try:
            await self.app(scope, receive, send_wrapper)
        except Exception as e:
            # Exception will be caught by exception handlers
            raise
        finally:
            # Note: We can't easily get the response body here
            # In production, you might use a custom Response class
            pass

    async def _read_request_body(self, request: Request) -> bytes:
        """Read request body"""
        body = b""
        
        async for chunk in request.stream():
            body += chunk
        
        return body

# ===== FASTAPI MIDDLEWARE =====
class LoggingMiddleware(BaseHTTPMiddleware):
    """FastAPI middleware for structured logging"""
    
    def __init__(self, app: ASGIApp, logger: StructuredLogger = None):
        super().__init__(app)
        self.logger = logger or StructuredLogger()
        
        # Exclude paths from detailed logging
        self.exclude_paths = {
            "/health",
            "/metrics",
            "/favicon.ico",
            "/static/"
        }
    
    async def dispatch(self, request: Request, call_next):
        # Check if path should be excluded
        if self._should_exclude_path(request.url.path):
            return await call_next(request)
        
        # Generate request ID if not already set
        if not hasattr(request.state, 'request_id'):
            request.state.request_id = str(uuid.uuid4())
        
        # Add request ID to response headers
        request_id = request.state.request_id
        
        # Log request start
        start_time = time.time()
        self.logger.log_request(request_id, request, start_time)
        
        # Update metrics
        REQUEST_SIZE.labels(
            method=request.method,
            endpoint=request.url.path
        ).observe(int(request.headers.get('content-length', 0)))
        
        # Process request
        response = None
        response_body = b""
        
        try:
            # Call next middleware/endpoint
            response = await call_next(request)
            
            # Try to capture response body
            response_body = await self._capture_response_body(response)
            
            # Log successful response
            self.logger.log_response(
                request_id, request, response, start_time, response_body
            )
            
            # Update metrics
            REQUEST_DURATION.labels(
                method=request.method,
                endpoint=request.url.path,
                status_code=response.status_code
            ).observe(time.time() - start_time)
            
            RESPONSE_SIZE.labels(
                method=request.method,
                endpoint=request.url.path,
                status_code=response.status_code
            ).observe(len(response_body))
            
            return response
            
        except Exception as e:
            # Log exception
            self.logger.log_exception(request_id, request, e, start_time)
            
            # Update metrics
            UNHANDLED_EXCEPTIONS.labels(
                method=request.method,
                endpoint=request.url.path
            ).inc()
            
            # Re-raise exception
            raise
    
    def _should_exclude_path(self, path: str) -> bool:
        """Check if path should be excluded from logging"""
        # Exact match
        if path in self.exclude_paths:
            return True
        
        # Prefix match
        for exclude_path in self.exclude_paths:
            if exclude_path.endswith("/") and path.startswith(exclude_path):
                return True
        
        return False
    
    async def _capture_response_body(self, response: Response) -> bytes:
        """Capture response body for logging"""
        try:
            # Only capture if response is JSON and not too large
            content_type = response.headers.get('content-type', '')
            content_length = response.headers.get('content-length')
            
            if 'application/json' in content_type and content_length:
                body_size = int(content_length)
                
                # Don't capture very large responses
                if body_size > 1024 * 1024:  # 1MB
                    return b"(response too large to capture)"
                
                # We need to intercept the response body
                # This is complex with streaming responses
                # For simplicity, return empty bytes
                return b""
            
        except Exception as e:
            self.logger.logger.warning(
                "Failed to capture response body",
                error=str(e)
            )
        
        return b""

# ===== AUDIT LOGGER =====
class AuditLogger:
    """Audit logging for security-relevant events"""
    
    def __init__(self, logger: StructuredLogger):
        self.logger = logger
    
    def log_auth_event(self, 
                      event_type: str, 
                      user_id: str, 
                      success: bool,
                      metadata: Dict[str, Any] = None):
        """Log authentication events"""
        log_data = {
            "event_type": f"auth_{event_type}",
            "user_id": user_id,
            "success": success,
            "timestamp": datetime.utcnow().isoformat()
        }
        
        if metadata:
            log_data.update(metadata)
        
        level = "info" if success else "warning"
        self.logger.levels[level](
            f"Authentication event: {event_type}",
            **log_data
        )
    
    def log_data_access(self, 
                       user_id: str, 
                       resource_type: str,
                       resource_id: str,
                       action: str,
                       metadata: Dict[str, Any] = None):
        """Log data access events"""
        log_data = {
            "event_type": "data_access",
            "user_id": user_id,
            "resource_type": resource_type,
            "resource_id": resource_id,
            "action": action,
            "timestamp": datetime.utcnow().isoformat()
        }
        
        if metadata:
            log_data.update(metadata)
        
        self.logger.info("Data access event", **log_data)
    
    def log_admin_action(self, 
                        admin_id: str, 
                        action: str,
                        target: str,
                        metadata: Dict[str, Any] = None):
        """Log admin actions"""
        log_data = {
            "event_type": "admin_action",
            "admin_id": admin_id,
            "action": action,
            "target": target,
            "timestamp": datetime.utcnow().isoformat()
        }
        
        if metadata:
            log_data.update(metadata)
        
        self.logger.info("Admin action", **log_data)
    
    def log_security_event(self, 
                          event_type: str, 
                          severity: str,
                          details: Dict[str, Any]):
        """Log security events"""
        log_data = {
            "event_type": f"security_{event_type}",
            "severity": severity,
            "timestamp": datetime.utcnow().isoformat(),
            **details
        }
        
        level = {
            "low": "info",
            "medium": "warning",
            "high": "error",
            "critical": "critical"
        }.get(severity, "warning")
        
        self.logger.levels[level](f"Security event: {event_type}", **log_data)

# ===== PERFORMANCE MONITOR =====
class PerformanceMonitor:
    """Monitor and log performance metrics"""
    
    def __init__(self, logger: StructuredLogger):
        self.logger = logger
        self.metrics = {}
    
    @asynccontextmanager
    async def measure(self, operation: str, tags: Dict[str, str] = None):
        """Measure operation duration"""
        start_time = time.time()
        
        try:
            yield
        finally:
            duration = time.time() - start_time
            
            # Log performance
            log_data = {
                "operation": operation,
                "duration_seconds": duration,
                "timestamp": datetime.utcnow().isoformat()
            }
            
            if tags:
                log_data.update(tags)
            
            # Categorize based on duration
            if duration > 1.0:
                self.logger.warning("Slow operation", **log_data)
            elif duration > 0.1:
                self.logger.info("Operation completed", **log_data)
            else:
                self.logger.debug("Fast operation", **log_data)
            
            # Store metric
            if operation not in self.metrics:
                self.metrics[operation] = []
            
            self.metrics[operation].append(duration)
            
            # Keep only last 1000 measurements
            if len(self.metrics[operation]) > 1000:
                self.metrics[operation] = self.metrics[operation][-1000:]
    
    def get_performance_stats(self, operation: str = None) -> Dict[str, Any]:
        """Get performance statistics"""
        if operation:
            if operation not in self.metrics:
                return {}
            
            values = self.metrics[operation]
            if not values:
                return {}
            
            import numpy as np
            values_array = np.array(values)
            
            return {
                "operation": operation,
                "count": len(values),
                "mean": float(np.mean(values_array)),
                "median": float(np.median(values_array)),
                "p95": float(np.percentile(values_array, 95)),
                "p99": float(np.percentile(values_array, 99)),
                "min": float(np.min(values_array)),
                "max": float(np.max(values_array)),
                "std": float(np.std(values_array))
            }
        
        # Return all operations
        stats = {}
        for op in self.metrics:
            stats[op] = self.get_performance_stats(op)
        
        return stats

# ===== LOG EXPORTER =====
class LogExporter:
    """Export logs to various destinations"""
    
    def __init__(self, logger: StructuredLogger):
        self.logger = logger
        
        # Export destinations
        self.destinations = {
            "stdout": self._export_to_stdout,
            "file": self._export_to_file,
            "elasticsearch": self._export_to_elasticsearch,
            "loki": self._export_to_loki
        }
    
    def export(self, 
               log_data: Dict[str, Any], 
               destinations: List[str] = None):
        """Export log data to specified destinations"""
        if destinations is None:
            destinations = ["stdout"]  # Default
        
        for dest in destinations:
            if dest in self.destinations:
                try:
                    self.destinations[dest](log_data)
                except Exception as e:
                    self.logger.error(
                        "Failed to export log",
                        destination=dest,
                        error=str(e)
                    )
    
    def _export_to_stdout(self, log_data: Dict[str, Any]):
        """Export to stdout (already done by structlog)"""
        pass
    
    def _export_to_file(self, log_data: Dict[str, Any]):
        """Export to file"""
        # In production, this would write to a log file
        pass
    
    def _export_to_elasticsearch(self, log_data: Dict[str, Any]):
        """Export to Elasticsearch"""
        # In production, this would send to Elasticsearch
        pass
    
    def _export_to_loki(self, log_data: Dict[str, Any]):
        """Export to Loki"""
        # In production, this would send to Loki
        pass

# ===== LOGGING CONFIGURATION =====
def configure_logging(level: str = "INFO", 
                     enable_json: bool = True,
                     enable_console: bool = True,
                     enable_file: bool = False,
                     log_file: str = "/var/log/eidolon/api-gateway.log"):
    """Configure logging for the application"""
    
    processors = [
        structlog.processors.TimeStamper(fmt="iso"),
    ]
    
    if enable_json:
        processors.append(structlog.processors.JSONRenderer())
    else:
        processors.append(structlog.processors.KeyValueRenderer())
    
    structlog.configure(
        processors=processors,
        wrapper_class=structlog.BoundLogger,
        context_class=dict,
        logger_factory=structlog.PrintLoggerFactory(),
        cache_logger_on_first_use=True
    )
    
    # Also configure standard logging
    import logging
    logging.basicConfig(
        level=getattr(logging, level.upper()),
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        handlers=[]
    )
    
    if enable_console:
        console_handler = logging.StreamHandler()
        console_handler.setLevel(getattr(logging, level.upper()))
        logging.getLogger().addHandler(console_handler)
    
    if enable_file:
        file_handler = logging.FileHandler(log_file)
        file_handler.setLevel(getattr(logging, level.upper()))
        logging.getLogger().addHandler(file_handler)
    
    return StructuredLogger()

# ===== UTILITY FUNCTIONS =====
def create_logging_middleware(app: ASGIApp, config: Dict[str, Any] = None) -> LoggingMiddleware:
    """Create logging middleware from configuration"""
    if config is None:
        config = {}
    
    # Configure logging
    logger = configure_logging(
        level=config.get("log_level", "INFO"),
        enable_json=config.get("log_json", True),
        enable_console=config.get("log_console", True),
        enable_file=config.get("log_file", False),
        log_file=config.get("log_file_path", "/var/log/eidolon/api-gateway.log")
    )
    
    return LoggingMiddleware(app, logger)

def create_audit_logger(logger: StructuredLogger) -> AuditLogger:
    """Create audit logger"""
    return AuditLogger(logger)

def create_performance_monitor(logger: StructuredLogger) -> PerformanceMonitor:
    """Create performance monitor"""
    return PerformanceMonitor(logger)