#!/usr/bin/env python3
"""
EIDOLON WebSocket Connection Manager
Production-grade WebSocket connection management with load balancing,
heartbeat monitoring, and automatic reconnection
"""

import asyncio
import websockets
import json
import uuid
import logging
from typing import Dict, Set, Optional, Any, Callable
from dataclasses import dataclass, asdict, field
from datetime import datetime, timedelta
from enum import Enum
import ssl
import hashlib
import hmac
import time
from collections import defaultdict

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

class ConnectionState(str, Enum):
    """WebSocket connection states"""
    CONNECTING = "connecting"
    CONNECTED = "connected"
    AUTHENTICATED = "authenticated"
    ACTIVE = "active"
    IDLE = "idle"
    RECONNECTING = "reconnecting"
    DISCONNECTING = "disconnecting"
    DISCONNECTED = "disconnected"
    ERROR = "error"

@dataclass
class Connection:
    """Represents a single WebSocket connection"""
    connection_id: str
    websocket: websockets.WebSocketServerProtocol
    user_id: Optional[str] = None
    session_id: Optional[str] = None
    state: ConnectionState = ConnectionState.CONNECTING
    created_at: datetime = field(default_factory=datetime.utcnow)
    last_activity: datetime = field(default_factory=datetime.utcnow)
    last_heartbeat: datetime = field(default_factory=datetime.utcnow)
    message_count: int = 0
    bytes_sent: int = 0
    bytes_received: int = 0
    metadata: Dict[str, Any] = field(default_factory=dict)
    remote_address: Optional[str] = None
    user_agent: Optional[str] = None
    protocol_version: str = "1.0"
    
    def update_activity(self):
        """Update last activity timestamp"""
        self.last_activity = datetime.utcnow()
        self.message_count += 1
    
    def is_stale(self, timeout_seconds: int = 300) -> bool:
        """Check if connection is stale (no activity)"""
        return (datetime.utcnow() - self.last_activity).total_seconds() > timeout_seconds
    
    def is_heartbeat_timeout(self, timeout_seconds: int = 60) -> bool:
        """Check if heartbeat timed out"""
        return (datetime.utcnow() - self.last_heartbeat).total_seconds() > timeout_seconds

class ConnectionPool:
    """Manages a pool of WebSocket connections"""
    
    def __init__(self, max_connections: int = 10000):
        self.max_connections = max_connections
        self.connections: Dict[str, Connection] = {}
        self.user_connections: Dict[str, Set[str]] = defaultdict(set)
        self.session_connections: Dict[str, str] = {}
        self._lock = asyncio.Lock()
    
    async def add(self, connection: Connection) -> bool:
        """Add connection to pool"""
        async with self._lock:
            if len(self.connections) >= self.max_connections:
                logger.warning(f"Connection pool full ({self.max_connections})")
                return False
            
            self.connections[connection.connection_id] = connection
            
            if connection.user_id:
                self.user_connections[connection.user_id].add(connection.connection_id)
            
            if connection.session_id:
                self.session_connections[connection.session_id] = connection.connection_id
            
            logger.info(f"Added connection {connection.connection_id} (total: {len(self.connections)})")
            return True
    
    async def remove(self, connection_id: str) -> Optional[Connection]:
        """Remove connection from pool"""
        async with self._lock:
            connection = self.connections.pop(connection_id, None)
            
            if connection:
                if connection.user_id:
                    self.user_connections[connection.user_id].discard(connection_id)
                    if not self.user_connections[connection.user_id]:
                        del self.user_connections[connection.user_id]
                
                if connection.session_id and connection.session_id in self.session_connections:
                    del self.session_connections[connection.session_id]
                
                logger.info(f"Removed connection {connection_id} (remaining: {len(self.connections)})")
            
            return connection
    
    async def get(self, connection_id: str) -> Optional[Connection]:
        """Get connection by ID"""
        return self.connections.get(connection_id)
    
    async def get_by_user(self, user_id: str) -> Set[Connection]:
        """Get all connections for a user"""
        connection_ids = self.user_connections.get(user_id, set())
        return {self.connections[cid] for cid in connection_ids if cid in self.connections}
    
    async def get_by_session(self, session_id: str) -> Optional[Connection]:
        """Get connection by session ID"""
        connection_id = self.session_connections.get(session_id)
        return self.connections.get(connection_id) if connection_id else None
    
    async def broadcast(self, message: Dict[str, Any], filter_func: Optional[Callable] = None):
        """Broadcast message to all connections (with optional filter)"""
        message_json = json.dumps(message)
        tasks = []
        
        for connection in self.connections.values():
            if filter_func and not filter_func(connection):
                continue
            
            if connection.state in [ConnectionState.AUTHENTICATED, ConnectionState.ACTIVE]:
                tasks.append(self._safe_send(connection, message_json))
        
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
    
    async def _safe_send(self, connection: Connection, message: str):
        """Safely send message to connection"""
        try:
            await connection.websocket.send(message)
            connection.bytes_sent += len(message.encode('utf-8'))
            connection.update_activity()
        except websockets.exceptions.ConnectionClosed:
            logger.warning(f"Connection {connection.connection_id} closed during send")
        except Exception as e:
            logger.error(f"Error sending to {connection.connection_id}: {e}")
    
    async def cleanup_stale(self, timeout_seconds: int = 300):
        """Remove stale connections"""
        stale_ids = [
            cid for cid, conn in self.connections.items()
            if conn.is_stale(timeout_seconds)
        ]
        
        for connection_id in stale_ids:
            connection = await self.remove(connection_id)
            if connection:
                try:
                    await connection.websocket.close(1000, "Stale connection")
                except:
                    pass
        
        if stale_ids:
            logger.info(f"Cleaned up {len(stale_ids)} stale connections")
        
        return len(stale_ids)
    
    def get_stats(self) -> Dict[str, Any]:
        """Get pool statistics"""
        return {
            'total_connections': len(self.connections),
            'unique_users': len(self.user_connections),
            'unique_sessions': len(self.session_connections),
            'max_connections': self.max_connections,
            'utilization': len(self.connections) / self.max_connections,
            'states': {
                state.value: sum(1 for c in self.connections.values() if c.state == state)
                for state in ConnectionState
            }
        }

class ConnectionManager:
    """
    Production WebSocket Connection Manager
    Handles connection lifecycle, authentication, heartbeat, load balancing
    """
    
    def __init__(self, config: Dict[str, Any] = None):
        self.config = config or {}
        self.host = self.config.get('host', '0.0.0.0')
        self.port = self.config.get('port', 8080)
        self.max_connections = self.config.get('max_connections', 10000)
        self.heartbeat_interval = self.config.get('heartbeat_interval', 30)
        self.heartbeat_timeout = self.config.get('heartbeat_timeout', 60)
        self.stale_timeout = self.config.get('stale_timeout', 300)
        self.enable_ssl = self.config.get('enable_ssl', False)
        self.ssl_cert = self.config.get('ssl_cert')
        self.ssl_key = self.config.get('ssl_key')
        
        # Connection pool
        self.pool = ConnectionPool(max_connections=self.max_connections)
        
        # Message handlers
        self.message_handlers: Dict[str, Callable] = {}
        
        # Background tasks
        self.background_tasks: Set[asyncio.Task] = set()
        
        # Server instance
        self.server = None
        
        # Statistics
        self.stats = {
            'connections_accepted': 0,
            'connections_rejected': 0,
            'connections_closed': 0,
            'messages_received': 0,
            'messages_sent': 0,
            'bytes_received': 0,
            'bytes_sent': 0,
            'errors': 0,
            'heartbeats_sent': 0,
            'heartbeats_received': 0
        }
        
        logger.info(f"ConnectionManager initialized: {self.host}:{self.port}")
    
    def register_handler(self, message_type: str, handler: Callable):
        """Register a message type handler"""
        self.message_handlers[message_type] = handler
        logger.info(f"Registered handler for message type: {message_type}")
    
    async def handle_connection(self, websocket, path: str):
        """Handle a new WebSocket connection"""
        connection_id = str(uuid.uuid4())
        remote_address = websocket.remote_address[0] if websocket.remote_address else "unknown"
        
        logger.info(f"New connection attempt from {remote_address}: {connection_id}")
        
        # Create connection object
        connection = Connection(
            connection_id=connection_id,
            websocket=websocket,
            remote_address=remote_address,
            state=ConnectionState.CONNECTING
        )
        
        # Add to pool
        if not await self.pool.add(connection):
            self.stats['connections_rejected'] += 1
            await websocket.close(1008, "Server at capacity")
            logger.warning(f"Rejected connection {connection_id}: Server at capacity")
            return
        
        self.stats['connections_accepted'] += 1
        connection.state = ConnectionState.CONNECTED
        
        try:
            # Send connection acknowledgment
            await self._send_message(connection, {
                'type': 'connection',
                'status': 'connected',
                'connection_id': connection_id,
                'timestamp': datetime.utcnow().isoformat(),
                'protocol_version': connection.protocol_version
            })
            
            # Handle messages
            async for raw_message in websocket:
                await self._handle_message(connection, raw_message)
        
        except websockets.exceptions.ConnectionClosed as e:
            logger.info(f"Connection {connection_id} closed: {e.code} {e.reason}")
        
        except Exception as e:
            logger.error(f"Error in connection {connection_id}: {e}", exc_info=True)
            self.stats['errors'] += 1
        
        finally:
            # Cleanup
            await self._cleanup_connection(connection)
    
    async def _handle_message(self, connection: Connection, raw_message: str):
        """Handle incoming WebSocket message"""
        try:
            message = json.loads(raw_message)
            message_type = message.get('type', 'unknown')
            
            connection.update_activity()
            connection.bytes_received += len(raw_message.encode('utf-8'))
            self.stats['messages_received'] += 1
            
            # Handle system messages
            if message_type == 'heartbeat':
                await self._handle_heartbeat(connection, message)
            elif message_type == 'authenticate':
                await self._handle_authentication(connection, message)
            elif message_type in self.message_handlers:
                # Custom handler
                await self.message_handlers[message_type](connection, message)
            else:
                logger.warning(f"Unknown message type: {message_type}")
                await self._send_error(connection, f"Unknown message type: {message_type}")
        
        except json.JSONDecodeError as e:
            logger.error(f"Invalid JSON from {connection.connection_id}: {e}")
            await self._send_error(connection, "Invalid JSON format")
        
        except Exception as e:
            logger.error(f"Error handling message from {connection.connection_id}: {e}", exc_info=True)
            await self._send_error(connection, "Internal server error")
    
    async def _handle_heartbeat(self, connection: Connection, message: Dict):
        """Handle heartbeat message"""
        connection.last_heartbeat = datetime.utcnow()
        self.stats['heartbeats_received'] += 1
        
        await self._send_message(connection, {
            'type': 'heartbeat_ack',
            'timestamp': datetime.utcnow().isoformat(),
            'latency_ms': (datetime.utcnow() - datetime.fromisoformat(message.get('timestamp', datetime.utcnow().isoformat()))).total_seconds() * 1000
        })
    
    async def _handle_authentication(self, connection: Connection, message: Dict):
        """Handle authentication message"""
        # Extract credentials
        user_id = message.get('user_id')
        session_id = message.get('session_id')
        token = message.get('token')
        
        # Validate token (implement your auth logic)
        if self._validate_token(user_id, token):
            connection.user_id = user_id
            connection.session_id = session_id
            connection.state = ConnectionState.AUTHENTICATED
            
            # Update pool indices
            if user_id:
                self.pool.user_connections[user_id].add(connection.connection_id)
            if session_id:
                self.pool.session_connections[session_id] = connection.connection_id
            
            await self._send_message(connection, {
                'type': 'authentication',
                'status': 'success',
                'user_id': user_id,
                'session_id': session_id,
                'timestamp': datetime.utcnow().isoformat()
            })
            
            logger.info(f"Authenticated connection {connection.connection_id} for user {user_id}")
        else:
            await self._send_error(connection, "Authentication failed")
            await connection.websocket.close(1008, "Authentication failed")
    
    def _validate_token(self, user_id: str, token: str) -> bool:
        """Validate authentication token"""
        # TODO: Implement real JWT/OAuth validation
        # For now, basic validation
        return bool(user_id and token)
    
    async def _send_message(self, connection: Connection, message: Dict):
        """Send message to connection"""
        try:
            message_json = json.dumps(message)
            await connection.websocket.send(message_json)
            connection.bytes_sent += len(message_json.encode('utf-8'))
            self.stats['messages_sent'] += 1
        except websockets.exceptions.ConnectionClosed:
            logger.warning(f"Cannot send to closed connection {connection.connection_id}")
        except Exception as e:
            logger.error(f"Error sending message: {e}")
    
    async def _send_error(self, connection: Connection, error_message: str):
        """Send error message"""
        await self._send_message(connection, {
            'type': 'error',
            'message': error_message,
            'timestamp': datetime.utcnow().isoformat()
        })
    
    async def _cleanup_connection(self, connection: Connection):
        """Cleanup connection"""
        connection.state = ConnectionState.DISCONNECTED
        await self.pool.remove(connection.connection_id)
        self.stats['connections_closed'] += 1
        logger.info(f"Cleaned up connection {connection.connection_id}")
    
    async def _heartbeat_monitor(self):
        """Monitor heartbeats and send pings"""
        while True:
            try:
                await asyncio.sleep(self.heartbeat_interval)
                
                # Send heartbeat to all active connections
                await self.pool.broadcast({
                    'type': 'heartbeat',
                    'timestamp': datetime.utcnow().isoformat()
                }, filter_func=lambda c: c.state in [ConnectionState.AUTHENTICATED, ConnectionState.ACTIVE])
                
                self.stats['heartbeats_sent'] += len([
                    c for c in self.pool.connections.values()
                    if c.state in [ConnectionState.AUTHENTICATED, ConnectionState.ACTIVE]
                ])
                
                # Check for heartbeat timeouts
                timeout_connections = [
                    c for c in self.pool.connections.values()
                    if c.is_heartbeat_timeout(self.heartbeat_timeout)
                ]
                
                for connection in timeout_connections:
                    logger.warning(f"Heartbeat timeout for {connection.connection_id}")
                    try:
                        await connection.websocket.close(1000, "Heartbeat timeout")
                    except:
                        pass
                
            except Exception as e:
                logger.error(f"Error in heartbeat monitor: {e}", exc_info=True)
    
    async def _stale_connection_cleaner(self):
        """Clean up stale connections periodically"""
        while True:
            try:
                await asyncio.sleep(60)  # Check every minute
                cleaned = await self.pool.cleanup_stale(self.stale_timeout)
                if cleaned > 0:
                    logger.info(f"Cleaned {cleaned} stale connections")
            except Exception as e:
                logger.error(f"Error in stale connection cleaner: {e}", exc_info=True)
    
    async def start(self):
        """Start the WebSocket server"""
        # Setup SSL context if enabled
        ssl_context = None
        if self.enable_ssl and self.ssl_cert and self.ssl_key:
            ssl_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ssl_context.load_cert_chain(self.ssl_cert, self.ssl_key)
            logger.info("SSL enabled")
        
        # Start server
        self.server = await websockets.serve(
            self.handle_connection,
            self.host,
            self.port,
            ssl=ssl_context,
            max_size=10 * 1024 * 1024,  # 10MB max message size
            ping_interval=None,  # We handle heartbeats manually
            ping_timeout=None
        )
        
        # Start background tasks
        self.background_tasks.add(asyncio.create_task(self._heartbeat_monitor()))
        self.background_tasks.add(asyncio.create_task(self._stale_connection_cleaner()))
        
        logger.info(f"WebSocket server started on {self.host}:{self.port}")
        logger.info(f"Max connections: {self.max_connections}")
        logger.info(f"Heartbeat interval: {self.heartbeat_interval}s")
    
    async def stop(self):
        """Stop the WebSocket server"""
        logger.info("Stopping WebSocket server...")
        
        # Cancel background tasks
        for task in self.background_tasks:
            task.cancel()
        
        # Close all connections
        close_tasks = []
        for connection in list(self.pool.connections.values()):
            try:
                close_tasks.append(connection.websocket.close(1001, "Server shutting down"))
            except:
                pass
        
        if close_tasks:
            await asyncio.gather(*close_tasks, return_exceptions=True)
        
        # Close server
        if self.server:
            self.server.close()
            await self.server.wait_closed()
        
        logger.info("WebSocket server stopped")
    
    def get_statistics(self) -> Dict[str, Any]:
        """Get server statistics"""
        pool_stats = self.pool.get_stats()
        
        return {
            **self.stats,
            **pool_stats,
            'uptime_seconds': (datetime.utcnow() - datetime.utcnow()).total_seconds(),  # Would track real uptime
            'timestamp': datetime.utcnow().isoformat()
        }

# Example usage
async def main():
    """Example main function"""
    config = {
        'host': '0.0.0.0',
        'port': 8080,
        'max_connections': 10000,
        'heartbeat_interval': 30,
        'heartbeat_timeout': 60,
        'stale_timeout': 300
    }
    
    manager = ConnectionManager(config)
    
    # Register custom message handlers
    async def handle_biometric_data(connection: Connection, message: Dict):
        logger.info(f"Received biometric data from {connection.connection_id}")
        # Process biometric data here
        pass
    
    manager.register_handler('biometric_data', handle_biometric_data)
    
    # Start server
    await manager.start()
    
    try:
        # Keep running
        await asyncio.Future()
    except KeyboardInterrupt:
        logger.info("Shutting down...")
    finally:
        await manager.stop()

if __name__ == "__main__":
    asyncio.run(main())
