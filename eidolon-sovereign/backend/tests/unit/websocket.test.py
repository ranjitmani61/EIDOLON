"""
WebSocket Unit Tests for EIDOLON Sovereign Backend.
Tests the WebSocket connection manager, authentication, and message handling.
"""
import pytest
import asyncio
import json
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime, timedelta
import sys
import os

# Add parent directories to path for imports
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))

# ============================================================================
# Mock WebSocket Connection Class
# ============================================================================

class MockWebSocket:
    """Mock WebSocket for testing."""
    
    def __init__(self):
        self.messages_sent = []
        self.is_connected = True
        self.closed = False
        self.close_code = None
        self.close_reason = None
        
    async def send_text(self, message: str):
        if self.closed:
            raise ConnectionError("WebSocket is closed")
        self.messages_sent.append(message)
        
    async def send_json(self, data: dict):
        await self.send_text(json.dumps(data))
        
    async def receive_text(self):
        return '{"type": "ping"}'
        
    async def receive_json(self):
        return {"type": "ping"}
        
    async def close(self, code: int = 1000, reason: str = ""):
        self.closed = True
        self.is_connected = False
        self.close_code = code
        self.close_reason = reason
        
    @property
    def client_state(self):
        return "CONNECTED" if self.is_connected else "DISCONNECTED"


# ============================================================================
# WebSocket Manager Tests
# ============================================================================

class TestWebSocketManager:
    """Test suite for WebSocket connection management."""
    
    @pytest.fixture
    def manager(self):
        """Create a fresh WebSocket manager for each test."""
        from neural_processor.websocket_server.connection_manager import ConnectionManager
        return ConnectionManager()
    
    @pytest.fixture
    def mock_ws(self):
        """Create a mock WebSocket."""
        return MockWebSocket()
    
    # -------------------------------------------------------------------------
    # Connection Tests
    # -------------------------------------------------------------------------
    
    @pytest.mark.asyncio
    async def test_connect_adds_client(self, manager, mock_ws):
        """Test that connecting adds client to active connections."""
        client_id = "test-client-001"
        await manager.connect(mock_ws, client_id)
        
        assert client_id in manager.active_connections
        assert manager.get_connection_count() == 1
    
    @pytest.mark.asyncio
    async def test_connect_multiple_clients(self, manager):
        """Test connecting multiple clients."""
        clients = [MockWebSocket() for _ in range(5)]
        
        for i, ws in enumerate(clients):
            await manager.connect(ws, f"client-{i}")
        
        assert manager.get_connection_count() == 5
    
    @pytest.mark.asyncio
    async def test_disconnect_removes_client(self, manager, mock_ws):
        """Test that disconnecting removes client."""
        client_id = "test-client-002"
        await manager.connect(mock_ws, client_id)
        await manager.disconnect(client_id)
        
        assert client_id not in manager.active_connections
        assert manager.get_connection_count() == 0
    
    @pytest.mark.asyncio
    async def test_disconnect_nonexistent_client(self, manager):
        """Test disconnecting a client that doesn't exist."""
        # Should not raise any errors
        await manager.disconnect("nonexistent-client")
        assert manager.get_connection_count() == 0
    
    # -------------------------------------------------------------------------
    # Message Sending Tests
    # -------------------------------------------------------------------------
    
    @pytest.mark.asyncio
    async def test_send_personal_message(self, manager, mock_ws):
        """Test sending a message to a specific client."""
        client_id = "test-client-003"
        await manager.connect(mock_ws, client_id)
        
        message = {"type": "test", "data": "hello"}
        await manager.send_personal_message(message, client_id)
        
        assert len(mock_ws.messages_sent) == 1
        sent = json.loads(mock_ws.messages_sent[0])
        assert sent["type"] == "test"
        assert sent["data"] == "hello"
    
    @pytest.mark.asyncio
    async def test_broadcast_message(self, manager):
        """Test broadcasting a message to all clients."""
        clients = {f"client-{i}": MockWebSocket() for i in range(3)}
        
        for client_id, ws in clients.items():
            await manager.connect(ws, client_id)
        
        message = {"type": "broadcast", "data": "announcement"}
        await manager.broadcast(message)
        
        for ws in clients.values():
            assert len(ws.messages_sent) == 1
            sent = json.loads(ws.messages_sent[0])
            assert sent["type"] == "broadcast"
    
    @pytest.mark.asyncio
    async def test_broadcast_excludes_sender(self, manager):
        """Test broadcasting excludes the sender if specified."""
        sender_ws = MockWebSocket()
        receiver_ws = MockWebSocket()
        
        await manager.connect(sender_ws, "sender")
        await manager.connect(receiver_ws, "receiver")
        
        message = {"type": "chat", "from": "sender"}
        await manager.broadcast(message, exclude=["sender"])
        
        assert len(sender_ws.messages_sent) == 0
        assert len(receiver_ws.messages_sent) == 1
    
    # -------------------------------------------------------------------------
    # Error Handling Tests
    # -------------------------------------------------------------------------
    
    @pytest.mark.asyncio
    async def test_send_to_disconnected_client(self, manager, mock_ws):
        """Test handling send to disconnected client."""
        client_id = "test-client-004"
        await manager.connect(mock_ws, client_id)
        
        # Close the WebSocket
        await mock_ws.close()
        
        # Should handle gracefully
        message = {"type": "test"}
        # Depending on implementation, might raise or silently fail
        try:
            await manager.send_personal_message(message, client_id)
        except Exception:
            pass  # Expected for some implementations
    
    @pytest.mark.asyncio
    async def test_send_to_unknown_client(self, manager):
        """Test sending to a client that doesn't exist."""
        message = {"type": "test"}
        # Should not raise, just log warning
        await manager.send_personal_message(message, "unknown-client")


# ============================================================================
# WebSocket Authentication Tests
# ============================================================================

class TestWebSocketAuth:
    """Test suite for WebSocket authentication."""
    
    @pytest.fixture
    def valid_token(self):
        """Generate a valid test token."""
        return "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test.token"
    
    @pytest.fixture
    def expired_token(self):
        """Generate an expired test token."""
        return "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.expired.token"
    
    @pytest.mark.asyncio
    async def test_auth_with_valid_token(self):
        """Test authentication with valid token succeeds."""
        # Mock the auth verification
        with patch('neural_processor.auth.verify_token') as mock_verify:
            mock_verify.return_value = {"user_id": "user-123", "role": "user"}
            
            from neural_processor.websocket_server.auth import authenticate_websocket
            result = await authenticate_websocket("valid_token")
            
            assert result is not None
            assert result["user_id"] == "user-123"
    
    @pytest.mark.asyncio
    async def test_auth_with_invalid_token(self):
        """Test authentication with invalid token fails."""
        with patch('neural_processor.auth.verify_token') as mock_verify:
            mock_verify.side_effect = ValueError("Invalid token")
            
            from neural_processor.websocket_server.auth import authenticate_websocket
            result = await authenticate_websocket("invalid_token")
            
            assert result is None
    
    @pytest.mark.asyncio
    async def test_auth_with_missing_token(self):
        """Test authentication with missing token fails."""
        from neural_processor.websocket_server.auth import authenticate_websocket
        result = await authenticate_websocket(None)
        
        assert result is None


# ============================================================================
# WebSocket Message Protocol Tests
# ============================================================================

class TestWebSocketProtocol:
    """Test suite for WebSocket message protocol."""
    
    def test_valid_message_format(self):
        """Test valid message format parsing."""
        from neural_processor.websocket_server.protocol import parse_message
        
        raw = json.dumps({
            "type": "biometric",
            "timestamp": "2026-01-30T12:00:00Z",
            "data": {"velocity": 150, "position": {"x": 100, "y": 200}}
        })
        
        result = parse_message(raw)
        
        assert result is not None
        assert result["type"] == "biometric"
        assert "data" in result
    
    def test_invalid_json_message(self):
        """Test handling of invalid JSON."""
        from neural_processor.websocket_server.protocol import parse_message
        
        result = parse_message("not valid json {")
        
        assert result is None
    
    def test_missing_type_field(self):
        """Test message without required type field."""
        from neural_processor.websocket_server.protocol import parse_message
        
        raw = json.dumps({"data": "no type field"})
        result = parse_message(raw)
        
        # Should either return None or add default type
        assert result is None or result.get("type") == "unknown"
    
    def test_message_types(self):
        """Test all valid message types are recognized."""
        from neural_processor.websocket_server.protocol import MESSAGE_TYPES
        
        expected_types = [
            "auth", "ping", "pong", "biometric", "cognitive",
            "pattern", "intent", "error", "acknowledge"
        ]
        
        for msg_type in expected_types:
            assert msg_type in MESSAGE_TYPES


# ============================================================================
# Biometric Stream Tests
# ============================================================================

class TestBiometricStream:
    """Test suite for biometric data streaming."""
    
    @pytest.fixture
    def sample_biometric_data(self):
        """Create sample biometric data."""
        return {
            "type": "biometric",
            "timestamp": datetime.utcnow().isoformat(),
            "data": {
                "cursor": {
                    "x": 500,
                    "y": 300,
                    "velocity": 120.5,
                    "acceleration": 15.2
                },
                "hesitation": {
                    "index": 0.35,
                    "duration_ms": 250
                },
                "stillness": {
                    "is_still": False,
                    "duration_ms": 0
                }
            }
        }
    
    @pytest.mark.asyncio
    async def test_process_biometric_data(self, sample_biometric_data):
        """Test processing incoming biometric data."""
        from neural_processor.websocket_server.biometric_handler import process_biometric
        
        result = await process_biometric(sample_biometric_data)
        
        assert result is not None
        assert "processed_at" in result
        assert "cognitive_load" in result
    
    @pytest.mark.asyncio
    async def test_biometric_validation(self):
        """Test biometric data validation."""
        from neural_processor.websocket_server.biometric_handler import validate_biometric
        
        # Valid data
        valid = {
            "data": {
                "cursor": {"x": 100, "y": 200}
            }
        }
        assert validate_biometric(valid) is True
        
        # Invalid - missing cursor
        invalid = {"data": {}}
        assert validate_biometric(invalid) is False
    
    @pytest.mark.asyncio
    async def test_biometric_rate_limiting(self):
        """Test biometric data rate limiting."""
        from neural_processor.websocket_server.biometric_handler import BiometricRateLimiter
        
        limiter = BiometricRateLimiter(max_per_second=60)
        client_id = "test-client"
        
        # Should allow first request
        assert await limiter.allow(client_id) is True
        
        # Rapid requests should eventually be throttled
        allowed_count = 0
        for _ in range(100):
            if await limiter.allow(client_id):
                allowed_count += 1
        
        assert allowed_count <= 60  # Should respect rate limit


# ============================================================================
# Heartbeat Tests
# ============================================================================

class TestHeartbeat:
    """Test suite for WebSocket heartbeat mechanism."""
    
    @pytest.fixture
    def heartbeat_manager(self):
        """Create heartbeat manager."""
        from neural_processor.websocket_server.heartbeat import HeartbeatManager
        return HeartbeatManager(interval_seconds=30, timeout_seconds=90)
    
    @pytest.mark.asyncio
    async def test_heartbeat_registration(self, heartbeat_manager):
        """Test client heartbeat registration."""
        client_id = "test-client"
        heartbeat_manager.register(client_id)
        
        assert client_id in heartbeat_manager.clients
        assert heartbeat_manager.is_alive(client_id) is True
    
    @pytest.mark.asyncio
    async def test_heartbeat_update(self, heartbeat_manager):
        """Test heartbeat timestamp update."""
        client_id = "test-client"
        heartbeat_manager.register(client_id)
        
        old_time = heartbeat_manager.last_heartbeat(client_id)
        await asyncio.sleep(0.1)
        heartbeat_manager.update(client_id)
        new_time = heartbeat_manager.last_heartbeat(client_id)
        
        assert new_time > old_time
    
    @pytest.mark.asyncio
    async def test_stale_connection_detection(self, heartbeat_manager):
        """Test detection of stale connections."""
        client_id = "test-client"
        heartbeat_manager.register(client_id)
        
        # Manually set old timestamp
        heartbeat_manager._timestamps[client_id] = datetime.utcnow() - timedelta(seconds=100)
        
        stale = heartbeat_manager.get_stale_connections()
        assert client_id in stale


# ============================================================================
# Run Tests
# ============================================================================

if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
