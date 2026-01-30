#!/usr/bin/env python3
"""
Authentication Middleware
JWT-based authentication with role-based access control
"""

import time
import jwt
import uuid
from typing import Dict, Any, Optional, List, Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import Enum

from fastapi import Request, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response
import redis
from pydantic import BaseModel

# ===== MODELS =====
class TokenType(str, Enum):
    """Token types"""
    ACCESS = "access"
    REFRESH = "refresh"
    API_KEY = "api_key"
    DEVICE = "device"

class TokenScope(str, Enum):
    """Token scopes"""
    READ = "read"
    WRITE = "write"
    ADMIN = "admin"
    BIOMETRIC = "biometric"
    COGNITIVE = "cognitive"

@dataclass
class TokenPayload:
    """Decoded token payload"""
    sub: str  # Subject (user ID)
    type: TokenType
    scopes: List[TokenScope]
    roles: List[str]
    exp: int  # Expiration time
    iat: int  # Issued at
    jti: str  # JWT ID
    client_id: Optional[str] = None
    device_id: Optional[str] = None

@dataclass
class UserSession:
    """User session information"""
    user_id: str
    token_jti: str
    issued_at: datetime
    expires_at: datetime
    last_activity: datetime
    ip_address: str
    user_agent: str
    active: bool = True

class AuthConfig(BaseModel):
    """Authentication configuration"""
    secret_key: str
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    api_key_expire_days: int = 365
    issuer: str = "eidolon-api"
    audience: str = "eidolon-clients"

# ===== AUTHENTICATION SERVICE =====
class AuthenticationService:
    """Authentication service for token management"""
    
    def __init__(self, config: AuthConfig, redis_client: redis.Redis):
        self.config = config
        self.redis = redis_client
        self.token_blacklist_prefix = "token:blacklist:"
        self.user_sessions_prefix = "user:sessions:"
        
        # Statistics
        self.stats = {
            "tokens_issued": 0,
            "tokens_validated": 0,
            "tokens_revoked": 0,
            "failed_attempts": 0
        }
    
    def create_access_token(self, 
                          user_id: str, 
                          roles: List[str] = None,
                          scopes: List[TokenScope] = None,
                          client_id: str = None,
                          device_id: str = None) -> str:
        """Create a new access token"""
        self.stats["tokens_issued"] += 1
        
        now = datetime.utcnow()
        expire = now + timedelta(minutes=self.config.access_token_expire_minutes)
        jti = str(uuid.uuid4())
        
        payload = {
            "sub": user_id,
            "type": TokenType.ACCESS.value,
            "scopes": [s.value for s in (scopes or [TokenScope.READ])],
            "roles": roles or ["user"],
            "exp": int(expire.timestamp()),
            "iat": int(now.timestamp()),
            "jti": jti,
            "iss": self.config.issuer,
            "aud": self.config.audience
        }
        
        if client_id:
            payload["client_id"] = client_id
        if device_id:
            payload["device_id"] = device_id
        
        # Create token
        token = jwt.encode(
            payload,
            self.config.secret_key,
            algorithm=self.config.algorithm
        )
        
        # Store session
        self._store_user_session(user_id, jti, now, expire, client_id, device_id)
        
        return token
    
    def create_refresh_token(self, user_id: str) -> str:
        """Create a new refresh token"""
        now = datetime.utcnow()
        expire = now + timedelta(days=self.config.refresh_token_expire_days)
        jti = str(uuid.uuid4())
        
        payload = {
            "sub": user_id,
            "type": TokenType.REFRESH.value,
            "exp": int(expire.timestamp()),
            "iat": int(now.timestamp()),
            "jti": jti,
            "iss": self.config.issuer,
            "aud": self.config.audience
        }
        
        token = jwt.encode(
            payload,
            self.config.secret_key,
            algorithm=self.config.algorithm
        )
        
        # Store refresh token
        refresh_key = f"refresh:{user_id}:{jti}"
        self.redis.setex(
            refresh_key,
            self.config.refresh_token_expire_days * 86400,
            token
        )
        
        return token
    
    def create_api_key(self, 
                      user_id: str, 
                      name: str,
                      scopes: List[TokenScope],
                      expires_days: int = None) -> str:
        """Create an API key"""
        now = datetime.utcnow()
        expire_days = expires_days or self.config.api_key_expire_days
        expire = now + timedelta(days=expire_days)
        jti = str(uuid.uuid4())
        
        payload = {
            "sub": user_id,
            "type": TokenType.API_KEY.value,
            "scopes": [s.value for s in scopes],
            "name": name,
            "exp": int(expire.timestamp()),
            "iat": int(now.timestamp()),
            "jti": jti,
            "iss": self.config.issuer,
            "aud": self.config.audience
        }
        
        api_key = jwt.encode(
            payload,
            self.config.secret_key,
            algorithm=self.config.algorithm
        )
        
        # Store API key metadata
        api_key_data = {
            "user_id": user_id,
            "name": name,
            "scopes": [s.value for s in scopes],
            "created_at": now.isoformat(),
            "expires_at": expire.isoformat(),
            "last_used": None,
            "active": True
        }
        
        api_key_key = f"api_key:{user_id}:{jti}"
        self.redis.hset(api_key_key, mapping=api_key_data)
        self.redis.expire(api_key_key, expire_days * 86400)
        
        return api_key
    
    def validate_token(self, token: str) -> TokenPayload:
        """Validate and decode a token"""
        self.stats["tokens_validated"] += 1
        
        try:
            # Decode token
            payload = jwt.decode(
                token,
                self.config.secret_key,
                algorithms=[self.config.algorithm],
                issuer=self.config.issuer,
                audience=self.config.audience
            )
            
            # Check if token is blacklisted
            jti = payload.get("jti")
            if jti and self._is_token_blacklisted(jti):
                raise HTTPException(status_code=401, detail="Token revoked")
            
            # Validate token type
            token_type = payload.get("type")
            if not token_type:
                raise HTTPException(status_code=401, detail="Invalid token type")
            
            # For refresh tokens, check if stored
            if token_type == TokenType.REFRESH.value:
                user_id = payload.get("sub")
                refresh_key = f"refresh:{user_id}:{jti}"
                if not self.redis.exists(refresh_key):
                    raise HTTPException(status_code=401, detail="Refresh token not found")
            
            # For API keys, check if active
            elif token_type == TokenType.API_KEY.value:
                user_id = payload.get("sub")
                api_key_key = f"api_key:{user_id}:{jti}"
                api_key_data = self.redis.hgetall(api_key_key)
                if not api_key_data or api_key_data.get("active") != "True":
                    raise HTTPException(status_code=401, detail="API key revoked")
                
                # Update last used
                self.redis.hset(api_key_key, "last_used", datetime.utcnow().isoformat())
            
            # Convert to TokenPayload
            return TokenPayload(
                sub=payload.get("sub"),
                type=TokenType(payload.get("type")),
                scopes=[TokenScope(s) for s in payload.get("scopes", [])],
                roles=payload.get("roles", []),
                exp=payload.get("exp"),
                iat=payload.get("iat"),
                jti=payload.get("jti"),
                client_id=payload.get("client_id"),
                device_id=payload.get("device_id")
            )
            
        except jwt.ExpiredSignatureError:
            raise HTTPException(status_code=401, detail="Token expired")
        except jwt.InvalidTokenError as e:
            self.stats["failed_attempts"] += 1
            raise HTTPException(status_code=401, detail=f"Invalid token: {str(e)}")
    
    def revoke_token(self, jti: str, user_id: str = None):
        """Revoke a token by adding to blacklist"""
        self.stats["tokens_revoked"] += 1
        
        # Add to blacklist with TTL (24 hours)
        blacklist_key = f"{self.token_blacklist_prefix}{jti}"
        self.redis.setex(blacklist_key, 86400, "revoked")
        
        # If user_id provided, remove from user sessions
        if user_id:
            sessions_key = f"{self.user_sessions_prefix}{user_id}"
            self.redis.srem(sessions_key, jti)
    
    def revoke_all_user_tokens(self, user_id: str):
        """Revoke all tokens for a user"""
        sessions_key = f"{self.user_sessions_prefix}{user_id}"
        sessions = self.redis.smembers(sessions_key)
        
        for jti in sessions:
            self.revoke_token(jti.decode() if isinstance(jti, bytes) else jti, user_id)
        
        # Clear sessions set
        self.redis.delete(sessions_key)
    
    def refresh_access_token(self, refresh_token: str) -> Dict[str, str]:
        """Refresh access token using refresh token"""
        # Validate refresh token
        payload = self.validate_token(refresh_token)
        
        if payload.type != TokenType.REFRESH:
            raise HTTPException(status_code=401, detail="Not a refresh token")
        
        # Get user roles and scopes from existing session or database
        # For now, we'll use defaults
        user_id = payload.sub
        
        # Create new access token
        access_token = self.create_access_token(
            user_id=user_id,
            roles=["user"],  # Should fetch from database
            scopes=[TokenScope.READ, TokenScope.WRITE]
        )
        
        return {
            "access_token": access_token,
            "token_type": "bearer",
            "expires_in": self.config.access_token_expire_minutes * 60
        }
    
    def _store_user_session(self, 
                           user_id: str, 
                           jti: str,
                           issued_at: datetime,
                           expires_at: datetime,
                           client_id: str = None,
                           device_id: str = None):
        """Store user session information"""
        session_key = f"{self.user_sessions_prefix}{user_id}"
        
        # Add to user's sessions set
        self.redis.sadd(session_key, jti)
        self.redis.expire(session_key, 86400 * 30)  # Keep for 30 days
        
        # Store session details
        session_data = {
            "jti": jti,
            "issued_at": issued_at.isoformat(),
            "expires_at": expires_at.isoformat(),
            "last_activity": datetime.utcnow().isoformat(),
            "client_id": client_id or "",
            "device_id": device_id or "",
            "active": "True"
        }
        
        session_details_key = f"session:{user_id}:{jti}"
        self.redis.hset(session_details_key, mapping=session_data)
        self.redis.expire(
            session_details_key,
            int((expires_at - datetime.utcnow()).total_seconds()) + 3600
        )
    
    def _is_token_blacklisted(self, jti: str) -> bool:
        """Check if token is blacklisted"""
        blacklist_key = f"{self.token_blacklist_prefix}{jti}"
        return self.redis.exists(blacklist_key) > 0
    
    def get_user_sessions(self, user_id: str) -> List[UserSession]:
        """Get all active sessions for a user"""
        sessions_key = f"{self.user_sessions_prefix}{user_id}"
        session_jtis = self.redis.smembers(sessions_key)
        
        sessions = []
        for jti in session_jtis:
            jti_str = jti.decode() if isinstance(jti, bytes) else jti
            session_details_key = f"session:{user_id}:{jti_str}"
            session_data = self.redis.hgetall(session_details_key)
            
            if session_data:
                sessions.append(UserSession(
                    user_id=user_id,
                    token_jti=jti_str,
                    issued_at=datetime.fromisoformat(session_data.get(b"issued_at", b"").decode()),
                    expires_at=datetime.fromisoformat(session_data.get(b"expires_at", b"").decode()),
                    last_activity=datetime.fromisoformat(session_data.get(b"last_activity", b"").decode()),
                    ip_address="",  # Would need to store this
                    user_agent="",  # Would need to store this
                    active=session_data.get(b"active", b"True").decode() == "True"
                ))
        
        return sessions

# ===== FASTAPI DEPENDENCIES =====
class AuthDependency:
    """FastAPI dependency for authentication"""
    
    def __init__(self, auth_service: AuthenticationService, required_scopes: List[TokenScope] = None):
        self.auth_service = auth_service
        self.required_scopes = required_scopes or []
        self.security = HTTPBearer(auto_error=False)
    
    async def __call__(self, 
                      credentials: HTTPAuthorizationCredentials = Depends(HTTPBearer()),
                      request: Request = None) -> TokenPayload:
        if not credentials:
            raise HTTPException(
                status_code=401,
                detail="Not authenticated",
                headers={"WWW-Authenticate": "Bearer"}
            )
        
        # Validate token
        token_payload = self.auth_service.validate_token(credentials.credentials)
        
        # Check required scopes
        if self.required_scopes:
            has_required_scopes = any(
                scope in token_payload.scopes for scope in self.required_scopes
            )
            if not has_required_scopes:
                raise HTTPException(
                    status_code=403,
                    detail="Insufficient permissions"
                )
        
        # Store token payload in request state
        if request:
            request.state.user = token_payload
        
        return token_payload

# ===== ROLE-BASED ACCESS CONTROL =====
def require_role(required_roles: List[str]):
    """Dependency for role-based access control - returns a Depends() object"""
    
    async def role_checker(token_payload: TokenPayload = Depends(require_auth)):
        has_required_role = any(
            role in token_payload.roles for role in required_roles
        )
        
        if not has_required_role:
            raise HTTPException(
                status_code=403,
                detail="Insufficient permissions"
            )
        
        return token_payload
    
    return Depends(role_checker)

def require_auth(required_scopes: List[TokenScope] = None):
    """Decorator for authentication with optional scope checking"""
    
    def decorator(func: Callable):
        async def wrapper(*args, **kwargs):
            # This would be implemented differently in practice
            # For now, we'll rely on the AuthDependency
            return await func(*args, **kwargs)
        
        return wrapper
    
    return decorator

# ===== FASTAPI MIDDLEWARE =====
class AuthMiddleware(BaseHTTPMiddleware):
    """FastAPI middleware for authentication"""
    
    def __init__(self, app, auth_service: AuthenticationService = None):
        super().__init__(app)
        self.auth_service = auth_service
        
        # Public endpoints that don't require authentication
        self.public_endpoints = {
            "/",
            "/health",
            "/metrics",
            "/status",
            "/docs",
            "/redoc",
            "/openapi.json",
            "/api/v1/auth/login",
            "/api/v1/auth/register",
            "/api/v1/auth/refresh",
            "/ws/",  # WebSocket endpoints handled separately
        }
        
        # Rate limiting for auth endpoints
        self.auth_attempts = {}
    
    async def dispatch(self, request: Request, call_next):
        # Skip authentication for public endpoints
        if self._is_public_endpoint(request.url.path):
            return await call_next(request)
        
        # Skip authentication for WebSocket connections (handled separately)
        if request.url.path.startswith("/ws/"):
            return await call_next(request)
        
        # Skip authentication if no auth service configured (development mode)
        if self.auth_service is None:
            return await call_next(request)
        
        # Get authorization header
        auth_header = request.headers.get("Authorization")
        
        if not auth_header:
            raise HTTPException(
                status_code=401,
                detail="Not authenticated",
                headers={"WWW-Authenticate": "Bearer"}
            )
        
        # Check if it's a Bearer token
        if not auth_header.startswith("Bearer "):
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication scheme",
                headers={"WWW-Authenticate": "Bearer"}
            )
        
        token = auth_header[7:]  # Remove "Bearer " prefix
        
        try:
            # Validate token
            token_payload = self.auth_service.validate_token(token)
            
            # Store user info in request state
            request.state.user = token_payload
            request.state.token = token
            
            # Update last activity for session
            self._update_session_activity(token_payload)
            
            # Check rate limiting for this user
            if not self._check_user_rate_limit(token_payload.sub, request):
                raise HTTPException(
                    status_code=429,
                    detail="Too many requests"
                )
            
        except HTTPException as e:
            # Track failed authentication attempts
            self._track_auth_failure(request)
            raise e
        except Exception as e:
            self._track_auth_failure(request)
            raise HTTPException(
                status_code=401,
                detail="Authentication failed"
            )
        
        # Process request
        response = await call_next(request)
        
        # Add authentication headers
        response.headers["X-Authenticated-User"] = token_payload.sub
        response.headers["X-User-Roles"] = ",".join(token_payload.roles)
        
        return response
    
    def _is_public_endpoint(self, path: str) -> bool:
        """Check if endpoint is public"""
        # Exact match
        if path in self.public_endpoints:
            return True
        
        # Prefix match for WebSocket
        for endpoint in self.public_endpoints:
            if endpoint.endswith("/") and path.startswith(endpoint):
                return True
        
        return False
    
    def _update_session_activity(self, token_payload: TokenPayload):
        """Update last activity timestamp for session"""
        if not self.auth_service or not token_payload.jti:
            return
        
        user_id = token_payload.sub
        jti = token_payload.jti
        
        session_details_key = f"session:{user_id}:{jti}"
        self.auth_service.redis.hset(
            session_details_key,
            "last_activity",
            datetime.utcnow().isoformat()
        )
    
    def _track_auth_failure(self, request: Request):
        """Track failed authentication attempts"""
        client_ip = request.client.host
        current_time = time.time()
        
        # Initialize or get attempt counter
        if client_ip not in self.auth_attempts:
            self.auth_attempts[client_ip] = []
        
        # Remove old attempts (older than 5 minutes)
        self.auth_attempts[client_ip] = [
            t for t in self.auth_attempts[client_ip]
            if current_time - t < 300
        ]
        
        # Add new attempt
        self.auth_attempts[client_ip].append(current_time)
        
        # Check if too many attempts
        if len(self.auth_attempts[client_ip]) > 10:
            # Implement temporary blocking (not shown here)
            pass
    
    def _check_user_rate_limit(self, user_id: str, request: Request) -> bool:
        """Check rate limit for authenticated user"""
        # This would integrate with the rate limiter
        # For now, return True
        return True

# ===== AUTH ENDPOINTS ROUTER =====
# This would typically be in a separate routes/auth.py file
# but included here for completeness

from fastapi import APIRouter
from pydantic import BaseModel

class LoginRequest(BaseModel):
    username: str
    password: str
    client_id: Optional[str] = None

class LoginResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user_id: str
    roles: List[str]

class RefreshRequest(BaseModel):
    refresh_token: str

class ApiKeyCreateRequest(BaseModel):
    name: str
    scopes: List[TokenScope]
    expires_days: Optional[int] = None

class ApiKeyResponse(BaseModel):
    api_key: str
    name: str
    scopes: List[str]
    created_at: datetime
    expires_at: datetime

def create_auth_router(auth_service: AuthenticationService) -> APIRouter:
    """Create authentication router"""
    router = APIRouter(prefix="/auth", tags=["authentication"])
    
    @router.post("/login", response_model=LoginResponse)
    async def login(request: LoginRequest):
        # In production, this would validate against a user database
        # For now, we'll use a mock user
        
        # Validate credentials (mock)
        if not request.username or not request.password:
            raise HTTPException(status_code=401, detail="Invalid credentials")
        
        # Mock user roles based on username
        if request.username == "admin":
            roles = ["admin", "user"]
            scopes = [TokenScope.READ, TokenScope.WRITE, TokenScope.ADMIN]
        else:
            roles = ["user"]
            scopes = [TokenScope.READ, TokenScope.WRITE]
        
        # Create tokens
        access_token = auth_service.create_access_token(
            user_id=request.username,
            roles=roles,
            scopes=scopes,
            client_id=request.client_id
        )
        
        refresh_token = auth_service.create_refresh_token(request.username)
        
        return LoginResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            expires_in=auth_service.config.access_token_expire_minutes * 60,
            user_id=request.username,
            roles=roles
        )
    
    @router.post("/refresh", response_model=LoginResponse)
    async def refresh(request: RefreshRequest):
        # Refresh tokens
        tokens = auth_service.refresh_access_token(request.refresh_token)
        
        # Get user info from token (would need to decode)
        # For now, return mock
        return LoginResponse(
            access_token=tokens["access_token"],
            refresh_token=request.refresh_token,  # Same refresh token
            expires_in=tokens["expires_in"],
            user_id="user",  # Would get from token
            roles=["user"]  # Would get from database
        )
    
    @router.post("/logout")
    async def logout(request: Request):
        # Get token from request
        auth_header = request.headers.get("Authorization")
        if not auth_header or not auth_header.startswith("Bearer "):
            raise HTTPException(status_code=401, detail="Not authenticated")
        
        token = auth_header[7:]
        
        try:
            # Validate and decode token
            payload = auth_service.validate_token(token)
            
            # Revoke token
            auth_service.revoke_token(payload.jti, payload.sub)
            
            return {"success": True, "message": "Logged out successfully"}
            
        except Exception as e:
            raise HTTPException(status_code=401, detail=str(e))
    
    @router.post("/api-keys", response_model=ApiKeyResponse)
    async def create_api_key(
        request: ApiKeyCreateRequest,
        token_payload: TokenPayload = Depends(AuthDependency(auth_service, [TokenScope.WRITE]))
    ):
        # Create API key
        api_key = auth_service.create_api_key(
            user_id=token_payload.sub,
            name=request.name,
            scopes=request.scopes,
            expires_days=request.expires_days
        )
        
        # Get API key details
        # This would fetch from Redis
        now = datetime.utcnow()
        expire_days = request.expires_days or auth_service.config.api_key_expire_days
        expires_at = now + timedelta(days=expire_days)
        
        return ApiKeyResponse(
            api_key=api_key,
            name=request.name,
            scopes=[s.value for s in request.scopes],
            created_at=now,
            expires_at=expires_at
        )
    
    @router.get("/sessions")
    async def get_sessions(
        token_payload: TokenPayload = Depends(AuthDependency(auth_service))
    ):
        # Get user sessions
        sessions = auth_service.get_user_sessions(token_payload.sub)
        
        return {
            "user_id": token_payload.sub,
            "sessions": [
                {
                    "issued_at": s.issued_at,
                    "expires_at": s.expires_at,
                    "last_activity": s.last_activity,
                    "active": s.active
                }
                for s in sessions
            ]
        }
    
    return router

# ===== UTILITY FUNCTIONS =====
def create_auth_service(config: Dict[str, Any], redis_client: redis.Redis) -> AuthenticationService:
    """Create authentication service from configuration"""
    auth_config = AuthConfig(
        secret_key=config.get("jwt_secret", "your-secret-key-change-in-production"),
        algorithm=config.get("jwt_algorithm", "HS256"),
        access_token_expire_minutes=config.get("access_token_expire_minutes", 30),
        refresh_token_expire_days=config.get("refresh_token_expire_days", 7),
        api_key_expire_days=config.get("api_key_expire_days", 365),
        issuer=config.get("jwt_issuer", "eidolon-api"),
        audience=config.get("jwt_audience", "eidolon-clients")
    )
    
    return AuthenticationService(auth_config, redis_client)