#!/usr/bin/env python3
"""
Rate Limiter Middleware
Distributed rate limiting using Redis
"""

import time
import hashlib
from typing import Dict, Any, Optional, Tuple
from dataclasses import dataclass
from enum import Enum

from fastapi import Request, HTTPException
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response
import redis

# ===== MODELS =====
class RateLimitStrategy(str, Enum):
    """Rate limiting strategies"""
    FIXED_WINDOW = "fixed_window"
    SLIDING_WINDOW = "sliding_window"
    TOKEN_BUCKET = "token_bucket"
    LEAKY_BUCKET = "leaky_bucket"

@dataclass
class RateLimit:
    """Rate limit configuration"""
    requests: int
    period_seconds: int
    strategy: RateLimitStrategy = RateLimitStrategy.FIXED_WINDOW

@dataclass
class RateLimitResult:
    """Rate limit check result"""
    allowed: bool
    limit: int
    remaining: int
    reset_time: int
    retry_after: Optional[int] = None

class RateLimitException(HTTPException):
    """Rate limit exceeded exception"""
    def __init__(self, retry_after: int = None):
        super().__init__(
            status_code=429,
            detail="Rate limit exceeded"
        )
        self.retry_after = retry_after

# ===== RATE LIMITER =====
class RateLimiter:
    """Distributed rate limiter using Redis"""
    
    def __init__(self, redis_client: redis.Redis, default_limits: Dict[str, int] = None):
        self.redis = redis_client
        self.default_limits = default_limits or {"per_second": 100, "per_minute": 1000}
        
        # Cache for rate limit configurations
        self.rate_limits = {}
        
        # Statistics
        self.stats = {
            "total_checks": 0,
            "limit_exceeded": 0,
            "cache_hits": 0
        }
    
    def get_client_identifier(self, request: Request) -> str:
        """Get unique identifier for client"""
        # Try to get client ID from various sources
        client_id = None
        
        # From X-Client-ID header
        client_id = request.headers.get("X-Client-ID")
        if client_id:
            return f"client:{client_id}"
        
        # From API key
        api_key = request.headers.get("X-API-Key")
        if api_key:
            return f"api_key:{hashlib.sha256(api_key.encode()).hexdigest()[:16]}"
        
        # From JWT token
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header[7:]
            return f"token:{hashlib.sha256(token.encode()).hexdigest()[:16]}"
        
        # From IP address (with proxy support)
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            ip = forwarded_for.split(",")[0].strip()
        else:
            ip = request.client.host
        
        return f"ip:{ip}"
    
    def get_endpoint_rate_limit(self, endpoint: str) -> Optional[RateLimit]:
        """Get rate limit configuration for endpoint"""
        # Check cache first
        if endpoint in self.rate_limits:
            self.stats["cache_hits"] += 1
            return self.rate_limits[endpoint]
        
        # Load from configuration (could be from DB, config file, etc.)
        # For now, return default based on endpoint pattern
        if endpoint.startswith("/api/v1/admin"):
            limit = RateLimit(requests=10, period_seconds=60, strategy=RateLimitStrategy.SLIDING_WINDOW)
        elif endpoint.startswith("/api/v1/biometric"):
            limit = RateLimit(requests=1000, period_seconds=60, strategy=RateLimitStrategy.TOKEN_BUCKET)
        elif endpoint.startswith("/api/v1/cognitive"):
            limit = RateLimit(requests=100, period_seconds=10, strategy=RateLimitStrategy.FIXED_WINDOW)
        else:
            limit = RateLimit(
                requests=self.default_limits["per_minute"],
                period_seconds=60,
                strategy=RateLimitStrategy.FIXED_WINDOW
            )
        
        # Cache the result
        self.rate_limits[endpoint] = limit
        return limit
    
    async def check_rate_limit(self, request: Request) -> RateLimitResult:
        """Check if request is within rate limits"""
        self.stats["total_checks"] += 1
        
        client_id = self.get_client_identifier(request)
        endpoint = request.url.path
        limit_config = self.get_endpoint_rate_limit(endpoint)
        
        if not limit_config:
            # No rate limiting for this endpoint
            return RateLimitResult(
                allowed=True,
                limit=0,
                remaining=0,
                reset_time=int(time.time())
            )
        
        # Create Redis key
        key = f"ratelimit:{endpoint}:{client_id}"
        
        # Apply rate limiting strategy
        if limit_config.strategy == RateLimitStrategy.FIXED_WINDOW:
            result = await self._fixed_window_check(key, limit_config)
        elif limit_config.strategy == RateLimitStrategy.SLIDING_WINDOW:
            result = await self._sliding_window_check(key, limit_config)
        elif limit_config.strategy == RateLimitStrategy.TOKEN_BUCKET:
            result = await self._token_bucket_check(key, limit_config)
        else:
            result = await self._fixed_window_check(key, limit_config)
        
        if not result.allowed:
            self.stats["limit_exceeded"] += 1
        
        return result
    
    async def _fixed_window_check(self, key: str, limit: RateLimit) -> RateLimitResult:
        """Fixed window rate limiting"""
        current_window = int(time.time() // limit.period_seconds)
        window_key = f"{key}:window:{current_window}"
        
        # Increment counter
        pipe = self.redis.pipeline()
        pipe.incr(window_key)
        pipe.expire(window_key, limit.period_seconds + 10)  # Extra time for safety
        current_count, _ = pipe.execute()
        
        # Calculate remaining and reset time
        remaining = max(0, limit.requests - current_count)
        reset_time = (current_window + 1) * limit.period_seconds
        
        return RateLimitResult(
            allowed=current_count <= limit.requests,
            limit=limit.requests,
            remaining=remaining,
            reset_time=reset_time
        )
    
    async def _sliding_window_check(self, key: str, limit: RateLimit) -> RateLimitResult:
        """Sliding window rate limiting using Redis sorted sets"""
        current_time = time.time()
        window_start = current_time - limit.period_seconds
        
        # Clean old entries and add current request
        pipe = self.redis.pipeline()
        pipe.zremrangebyscore(key, 0, window_start)
        pipe.zadd(key, {str(current_time): current_time})
        pipe.zcard(key)
        pipe.expire(key, limit.period_seconds + 10)
        _, _, request_count, _ = pipe.execute()
        
        # Calculate remaining and reset time
        oldest_timestamp = self.redis.zrange(key, 0, 0, withscores=True)
        if oldest_timestamp:
            next_reset = float(oldest_timestamp[0][1]) + limit.period_seconds
            retry_after = max(0, int(next_reset - current_time))
        else:
            retry_after = 0
        
        remaining = max(0, limit.requests - request_count)
        
        return RateLimitResult(
            allowed=request_count <= limit.requests,
            limit=limit.requests,
            remaining=remaining,
            reset_time=int(current_time + limit.period_seconds),
            retry_after=retry_after if request_count > limit.requests else None
        )
    
    async def _token_bucket_check(self, key: str, limit: RateLimit) -> RateLimitResult:
        """Token bucket rate limiting"""
        current_time = time.time()
        bucket_key = f"{key}:tokens"
        last_update_key = f"{key}:last_update"
        
        # Lua script for atomic token bucket update
        lua_script = """
        local bucket_key = KEYS[1]
        local last_update_key = KEYS[2]
        local current_time = tonumber(ARGV[1])
        local capacity = tonumber(ARGV[2])
        local refill_rate = tonumber(ARGV[3])
        local tokens_requested = tonumber(ARGV[4])
        
        local last_update = redis.call('get', last_update_key)
        local current_tokens = redis.call('get', bucket_key)
        
        if not last_update then
            last_update = current_time
            current_tokens = capacity
        else
            last_update = tonumber(last_update)
            current_tokens = tonumber(current_tokens or capacity)
            
            -- Refill tokens based on time elapsed
            local time_passed = current_time - last_update
            local tokens_to_add = time_passed * refill_rate
            current_tokens = math.min(capacity, current_tokens + tokens_to_add)
        end
        
        -- Check if we have enough tokens
        if current_tokens >= tokens_requested then
            current_tokens = current_tokens - tokens_requested
            redis.call('set', bucket_key, current_tokens)
            redis.call('set', last_update_key, current_time)
            redis.call('expire', bucket_key, 3600)
            redis.call('expire', last_update_key, 3600)
            return {1, current_tokens, current_time + (capacity - current_tokens) / refill_rate}
        else
            return {0, current_tokens, current_time + (tokens_requested - current_tokens) / refill_rate}
        end
        """
        
        # Calculate refill rate (tokens per second)
        refill_rate = limit.requests / limit.period_seconds
        
        # Execute Lua script
        result = self.redis.eval(
            lua_script,
            2,
            bucket_key,
            last_update_key,
            current_time,
            limit.requests,
            refill_rate,
            1
        )
        
        allowed = bool(result[0])
        current_tokens = float(result[1])
        next_refill = float(result[2])
        
        return RateLimitResult(
            allowed=allowed,
            limit=limit.requests,
            remaining=int(current_tokens),
            reset_time=int(next_refill),
            retry_after=int(max(0, next_refill - current_time)) if not allowed else None
        )
    
    def get_rate_limit_headers(self, result: RateLimitResult) -> Dict[str, str]:
        """Generate rate limit headers for response"""
        headers = {
            "X-RateLimit-Limit": str(result.limit),
            "X-RateLimit-Remaining": str(result.remaining),
            "X-RateLimit-Reset": str(result.reset_time)
        }
        
        if result.retry_after:
            headers["Retry-After"] = str(result.retry_after)
            headers["X-RateLimit-Retry-After"] = str(result.retry_after)
        
        return headers

# ===== FASTAPI MIDDLEWARE =====
class RateLimitMiddleware(BaseHTTPMiddleware):
    """FastAPI middleware for rate limiting"""
    
    def __init__(self, app, rate_limiter: RateLimiter = None):
        super().__init__(app)
        self.rate_limiter = rate_limiter or RateLimiter(redis.Redis())
    
    async def dispatch(self, request: Request, call_next):
        # Skip rate limiting for certain endpoints
        if self._should_skip_rate_limit(request):
            return await call_next(request)
        
        # Check rate limit
        result = await self.rate_limiter.check_rate_limit(request)
        
        # Add rate limit info to request state
        request.state.rate_limit = result
        
        # Check if request is allowed
        if not result.allowed:
            raise RateLimitException(retry_after=result.retry_after)
        
        # Process request
        response = await call_next(request)
        
        # Add rate limit headers to response
        headers = self.rate_limiter.get_rate_limit_headers(result)
        for key, value in headers.items():
            response.headers[key] = value
        
        return response
    
    def _should_skip_rate_limit(self, request: Request) -> bool:
        """Determine if rate limiting should be skipped for this request"""
        # Skip health checks
        if request.url.path in ["/health", "/metrics", "/status"]:
            return True
        
        # Skip static files
        if request.url.path.startswith("/static"):
            return True
        
        # Skip WebSocket connections
        if request.url.path.startswith("/ws/"):
            return True
        
        # Skip based on IP whitelist (could be loaded from config)
        whitelist = ["127.0.0.1", "::1"]
        client_ip = request.client.host
        if client_ip in whitelist:
            return True
        
        return False

# ===== DECORATOR FOR ENDPOINT-SPECIFIC LIMITS =====
def rate_limit(requests: int = 100, period_seconds: int = 60, strategy: RateLimitStrategy = RateLimitStrategy.FIXED_WINDOW):
    """Decorator for endpoint-specific rate limiting"""
    
    def decorator(endpoint):
        async def wrapper(*args, **kwargs):
            request = kwargs.get('request') or args[0] if args else None
            
            if not request or not hasattr(request.app.state, 'rate_limiter'):
                return await endpoint(*args, **kwargs)
            
            # Create custom rate limit for this endpoint
            custom_limit = RateLimit(
                requests=requests,
                period_seconds=period_seconds,
                strategy=strategy
            )
            
            # Store in rate limiter cache
            rate_limiter = request.app.state.rate_limiter
            rate_limiter.rate_limits[request.url.path] = custom_limit
            
            return await endpoint(*args, **kwargs)
        
        return wrapper
    
    return decorator

# ===== UTILITY FUNCTIONS =====
def create_rate_limiter(config: Dict[str, Any]) -> RateLimiter:
    """Create rate limiter from configuration"""
    redis_config = {
        'host': config.get('redis_host', 'localhost'),
        'port': config.get('redis_port', 6379),
        'password': config.get('redis_password'),
        'decode_responses': False
    }
    
    redis_client = redis.Redis(**redis_config)
    
    default_limits = {
        'per_second': config.get('rate_limit_per_second', 100),
        'per_minute': config.get('rate_limit_per_minute', 1000)
    }
    
    return RateLimiter(redis_client, default_limits)