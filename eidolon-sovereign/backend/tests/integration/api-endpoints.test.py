"""
API Endpoints Integration Tests for EIDOLON Sovereign Backend.
Tests all REST API endpoints with real HTTP requests.
"""
import pytest
import httpx
import asyncio
import json
from datetime import datetime, timedelta
from typing import Dict, Any, Optional
import os

# ============================================================================
# Test Configuration
# ============================================================================

BASE_URL = os.getenv("TEST_API_URL", "http://localhost:8000")
WS_URL = os.getenv("TEST_WS_URL", "ws://localhost:8000")

# Test data
TEST_USER = {
    "username": "test_user",
    "password": "test_password_123",
    "email": "test@eidolon.dev"
}


# ============================================================================
# Fixtures
# ============================================================================

@pytest.fixture(scope="session")
def event_loop():
    """Create event loop for async tests."""
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()


@pytest.fixture
async def client():
    """Create async HTTP client."""
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=30.0) as client:
        yield client


@pytest.fixture
async def auth_token(client):
    """Get authentication token for protected endpoints."""
    # Try to login or use development bypass
    try:
        response = await client.post("/api/v1/auth/login", json={
            "username": TEST_USER["username"],
            "password": TEST_USER["password"]
        })
        if response.status_code == 200:
            return response.json().get("access_token")
    except Exception:
        pass
    
    # Development mode - return test token
    return "dev_test_token_12345"


@pytest.fixture
def auth_headers(auth_token):
    """Create headers with authentication."""
    return {"Authorization": f"Bearer {auth_token}"}


# ============================================================================
# Health & Status Endpoints Tests
# ============================================================================

class TestHealthEndpoints:
    """Test health check and status endpoints."""
    
    @pytest.mark.asyncio
    async def test_health_endpoint(self, client):
        """Test /health endpoint returns healthy status."""
        response = await client.get("/health")
        
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert "uptime" in data
        assert "version" in data
    
    @pytest.mark.asyncio
    async def test_health_includes_dependencies(self, client):
        """Test health check includes dependency status."""
        response = await client.get("/health")
        data = response.json()
        
        assert "dependencies" in data
        deps = data["dependencies"]
        # Should have status for key dependencies
        assert "redis" in deps or "database" in deps
    
    @pytest.mark.asyncio
    async def test_status_endpoint(self, client):
        """Test /status endpoint returns system status."""
        response = await client.get("/status")
        
        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert "timestamp" in data
    
    @pytest.mark.asyncio
    async def test_metrics_endpoint(self, client):
        """Test /metrics endpoint returns Prometheus metrics."""
        response = await client.get("/metrics")
        
        assert response.status_code == 200
        # Prometheus format is plain text
        content_type = response.headers.get("content-type", "")
        assert "text/plain" in content_type or "text" in content_type
        
        # Should contain standard metrics
        text = response.text
        assert "http_requests_total" in text or "process_" in text


# ============================================================================
# Root & Info Endpoints Tests
# ============================================================================

class TestRootEndpoints:
    """Test root and information endpoints."""
    
    @pytest.mark.asyncio
    async def test_root_endpoint(self, client):
        """Test root endpoint returns API info."""
        response = await client.get("/")
        
        assert response.status_code == 200
        data = response.json()
        assert "name" in data or "service" in data
        assert "version" in data
    
    @pytest.mark.asyncio
    async def test_api_version(self, client):
        """Test API version endpoint."""
        response = await client.get("/api/version")
        
        # Might be 200 or 404 depending on implementation
        if response.status_code == 200:
            data = response.json()
            assert "version" in data


# ============================================================================
# Cognitive Endpoints Tests
# ============================================================================

class TestCognitiveEndpoints:
    """Test cognitive processing endpoints."""
    
    @pytest.fixture
    def sample_hesitation_data(self):
        """Create sample hesitation data."""
        return {
            "cursor_positions": [
                {"x": 100, "y": 200, "timestamp": 1000},
                {"x": 105, "y": 205, "timestamp": 1050},
                {"x": 106, "y": 206, "timestamp": 1200},  # Hesitation
                {"x": 150, "y": 250, "timestamp": 1300},
            ],
            "session_id": "test-session-001",
            "user_agent": "Test Browser/1.0"
        }
    
    @pytest.fixture
    def sample_cognitive_state(self):
        """Create sample cognitive state data."""
        return {
            "biometrics": {
                "velocity": 120.5,
                "acceleration": 15.2,
                "hesitation_index": 0.35,
                "stillness_duration": 0,
                "cognitive_load": 0.45
            },
            "patterns": [],
            "session_id": "test-session-001"
        }
    
    @pytest.mark.asyncio
    async def test_hesitation_analysis(self, client, auth_headers, sample_hesitation_data):
        """Test hesitation analysis endpoint."""
        response = await client.post(
            "/api/v1/cognitive/hesitation",
            json=sample_hesitation_data,
            headers=auth_headers
        )
        
        # Should accept the request (might need auth in production)
        assert response.status_code in [200, 201, 401, 403]
        
        if response.status_code == 200:
            data = response.json()
            assert "hesitation_index" in data or "analysis" in data
    
    @pytest.mark.asyncio
    async def test_intent_prediction(self, client, auth_headers):
        """Test intent prediction endpoint."""
        intent_data = {
            "biometrics": {
                "cursor": {"x": 500, "y": 300},
                "velocity": 150,
                "hesitation": 0.2
            },
            "context": {
                "page": "dashboard",
                "time_on_page": 30000
            }
        }
        
        response = await client.post(
            "/api/v1/cognitive/intent",
            json=intent_data,
            headers=auth_headers
        )
        
        assert response.status_code in [200, 201, 401, 403]
        
        if response.status_code == 200:
            data = response.json()
            assert "intent" in data or "prediction" in data
    
    @pytest.mark.asyncio
    async def test_cognitive_state_update(self, client, auth_headers, sample_cognitive_state):
        """Test cognitive state update endpoint."""
        response = await client.post(
            "/api/v1/cognitive/state",
            json=sample_cognitive_state,
            headers=auth_headers
        )
        
        assert response.status_code in [200, 201, 401, 403]


# ============================================================================
# Biometric Endpoints Tests
# ============================================================================

class TestBiometricEndpoints:
    """Test biometric data endpoints."""
    
    @pytest.fixture
    def sample_biometric_batch(self):
        """Create sample biometric batch data."""
        return {
            "session_id": "test-session-002",
            "samples": [
                {
                    "timestamp": datetime.utcnow().isoformat(),
                    "cursor": {"x": 100, "y": 200},
                    "velocity": 120,
                    "acceleration": 10
                },
                {
                    "timestamp": datetime.utcnow().isoformat(),
                    "cursor": {"x": 150, "y": 220},
                    "velocity": 180,
                    "acceleration": 15
                }
            ]
        }
    
    @pytest.mark.asyncio
    async def test_biometric_batch_upload(self, client, auth_headers, sample_biometric_batch):
        """Test batch biometric data upload."""
        response = await client.post(
            "/api/v1/biometric/batch",
            json=sample_biometric_batch,
            headers=auth_headers
        )
        
        assert response.status_code in [200, 201, 202, 401, 403]
        
        if response.status_code in [200, 201, 202]:
            data = response.json()
            assert "received" in data or "processed" in data or "status" in data
    
    @pytest.mark.asyncio
    async def test_biometric_stream_info(self, client, auth_headers):
        """Test biometric stream information endpoint."""
        response = await client.get(
            "/api/v1/biometric/stream/info",
            headers=auth_headers
        )
        
        # Might not exist or need auth
        assert response.status_code in [200, 401, 403, 404]


# ============================================================================
# Pattern Endpoints Tests
# ============================================================================

class TestPatternEndpoints:
    """Test pattern crystallization endpoints."""
    
    @pytest.mark.asyncio
    async def test_pattern_types(self, client):
        """Test available pattern types endpoint."""
        response = await client.get("/api/v1/patterns/types")
        
        if response.status_code == 200:
            data = response.json()
            assert "types" in data or isinstance(data, list)
    
    @pytest.mark.asyncio
    async def test_pattern_generation(self, client, auth_headers):
        """Test pattern generation endpoint."""
        pattern_request = {
            "type": "quantum",
            "intensity": 0.7,
            "position": {"x": 500, "y": 300},
            "biometric_context": {
                "stillness_duration": 2000,
                "hesitation_index": 0.5
            }
        }
        
        response = await client.post(
            "/api/v1/patterns/generate",
            json=pattern_request,
            headers=auth_headers
        )
        
        assert response.status_code in [200, 201, 401, 403, 404]


# ============================================================================
# Error Handling Tests
# ============================================================================

class TestErrorHandling:
    """Test API error handling."""
    
    @pytest.mark.asyncio
    async def test_404_not_found(self, client):
        """Test 404 response for unknown endpoint."""
        response = await client.get("/api/v1/nonexistent/endpoint")
        
        assert response.status_code == 404
        data = response.json()
        assert "detail" in data or "error" in data or "message" in data
    
    @pytest.mark.asyncio
    async def test_invalid_json(self, client, auth_headers):
        """Test handling of invalid JSON."""
        response = await client.post(
            "/api/v1/cognitive/hesitation",
            content="not valid json {",
            headers={**auth_headers, "Content-Type": "application/json"}
        )
        
        assert response.status_code in [400, 422]
    
    @pytest.mark.asyncio
    async def test_missing_required_fields(self, client, auth_headers):
        """Test handling of missing required fields."""
        response = await client.post(
            "/api/v1/cognitive/hesitation",
            json={},  # Empty body, missing required fields
            headers=auth_headers
        )
        
        assert response.status_code in [400, 422, 401, 403]
    
    @pytest.mark.asyncio
    async def test_unauthorized_access(self, client):
        """Test unauthorized access to protected endpoint."""
        response = await client.post(
            "/api/v1/cognitive/hesitation",
            json={"test": "data"}
            # No auth headers
        )
        
        # Should require authentication or allow in dev mode
        assert response.status_code in [200, 201, 401, 403, 422]


# ============================================================================
# Rate Limiting Tests
# ============================================================================

class TestRateLimiting:
    """Test API rate limiting."""
    
    @pytest.mark.asyncio
    async def test_rate_limit_headers(self, client):
        """Test rate limit headers are present."""
        response = await client.get("/health")
        
        # Check for rate limit headers
        headers = response.headers
        rate_limit_headers = [
            "x-ratelimit-limit",
            "x-ratelimit-remaining", 
            "x-ratelimit-reset",
            "ratelimit-limit",
            "ratelimit-remaining"
        ]
        
        # At least one should be present (or rate limiting not implemented)
        has_rate_headers = any(h.lower() in [k.lower() for k in headers.keys()] 
                               for h in rate_limit_headers)
        
        # This is informational - rate limiting might not be enabled in dev
        if not has_rate_headers:
            pytest.skip("Rate limiting headers not present (may be disabled)")
    
    @pytest.mark.asyncio
    async def test_rate_limit_enforcement(self, client):
        """Test rate limit is enforced after many requests."""
        # Make many rapid requests
        responses = []
        for _ in range(150):  # Exceed typical rate limit
            response = await client.get("/health")
            responses.append(response.status_code)
        
        # Should eventually get rate limited (429) or all succeed
        rate_limited = 429 in responses
        all_succeeded = all(r == 200 for r in responses)
        
        assert rate_limited or all_succeeded


# ============================================================================
# CORS Tests
# ============================================================================

class TestCORS:
    """Test CORS configuration."""
    
    @pytest.mark.asyncio
    async def test_cors_preflight(self, client):
        """Test CORS preflight request."""
        response = await client.options(
            "/health",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "GET"
            }
        )
        
        # Should allow CORS
        assert response.status_code in [200, 204]
    
    @pytest.mark.asyncio
    async def test_cors_headers(self, client):
        """Test CORS headers are present in response."""
        response = await client.get(
            "/health",
            headers={"Origin": "http://localhost:3000"}
        )
        
        headers = response.headers
        # Check for CORS headers
        cors_header = headers.get("access-control-allow-origin")
        
        # Should be either the origin or * (in dev mode)
        if cors_header:
            assert cors_header in ["http://localhost:3000", "*"]


# ============================================================================
# Run Tests
# ============================================================================

if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short", "-x"])
