# ⚡ BACKEND/neural-processor/websocket-server/biometric-stream-handler.py
import asyncio
import websockets
import json
import uuid
from datetime import datetime
from typing import Dict, Set, Any
import ssl
import logging
from dataclasses import dataclass, asdict

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@dataclass
class BiometricData:
    session_id: str
    user_id: str
    timestamp: str
    heart_rate: float
    pupil_dilation: float
    blink_rate: float
    breath_pattern: float
    galvanic_response: float
    eeg_alpha: float
    eeg_beta: float
    eeg_theta: float
    eeg_gamma: float
    attention_score: float
    entropy: float
    device_info: Dict[str, Any]

class BiometricWebSocketServer:
    def __init__(self, host: str = "0.0.0.0", port: int = 8765):
        self.host = host
        self.port = port
        self.active_connections: Set[websockets.WebSocketServerProtocol] = set()
        self.user_sessions: Dict[str, Dict] = {}
        self.message_queue = asyncio.Queue()
        
    async def handler(self, websocket, path):
        """Handle WebSocket connections"""
        connection_id = str(uuid.uuid4())
        self.active_connections.add(websocket)
        
        try:
            logger.info(f"New connection: {connection_id}")
            
            # Send initial handshake
            await websocket.send(json.dumps({
                'type': 'handshake',
                'connection_id': connection_id,
                'status': 'connected',
                'timestamp': datetime.utcnow().isoformat()
            }))
            
            async for message in websocket:
                try:
                    data = json.loads(message)
                    await self.process_biometric_data(websocket, data, connection_id)
                    
                    # Forward to message queue for processing
                    await self.message_queue.put({
                        'connection_id': connection_id,
                        'data': data,
                        'timestamp': datetime.utcnow().isoformat()
                    })
                    
                except json.JSONDecodeError:
                    await websocket.send(json.dumps({
                        'type': 'error',
                        'message': 'Invalid JSON',
                        'timestamp': datetime.utcnow().isoformat()
                    }))
                    
        except websockets.exceptions.ConnectionClosed:
            logger.info(f"Connection closed: {connection_id}")
        finally:
            self.active_connections.remove(websocket)
            if connection_id in self.user_sessions:
                del self.user_sessions[connection_id]
    
    async def process_biometric_data(self, websocket, data: Dict, connection_id: str):
        """Process incoming biometric data"""
        try:
            biometric_data = BiometricData(
                session_id=connection_id,
                user_id=data.get('user_id', 'anonymous'),
                timestamp=data.get('timestamp', datetime.utcnow().isoformat()),
                heart_rate=float(data.get('heart_rate', 70.0)),
                pupil_dilation=float(data.get('pupil_dilation', 3.5)),
                blink_rate=float(data.get('blink_rate', 15.0)),
                breath_pattern=float(data.get('breath_pattern', 12.0)),
                galvanic_response=float(data.get('galvanic_response', 0.5)),
                eeg_alpha=float(data.get('eeg_alpha', 0.3)),
                eeg_beta=float(data.get('eeg_beta', 0.2)),
                eeg_theta=float(data.get('eeg_theta', 0.1)),
                eeg_gamma=float(data.get('eeg_gamma', 0.05)),
                attention_score=float(data.get('attention_score', 0.7)),
                entropy=float(data.get('entropy', 0.5)),
                device_info=data.get('device_info', {})
            )
            
            # Store in session
            self.user_sessions[connection_id] = {
                'last_update': datetime.utcnow(),
                'biometric_data': asdict(biometric_data),
                'connection': websocket
            }
            
            # Send acknowledgment
            await websocket.send(json.dumps({
                'type': 'acknowledgment',
                'session_id': connection_id,
                'status': 'processed',
                'intent_prediction': self._predict_intent(biometric_data),
                'timestamp': datetime.utcnow().isoformat()
            }))
            
        except Exception as e:
            logger.error(f"Error processing biometric data: {e}")
            await websocket.send(json.dumps({
                'type': 'error',
                'message': str(e),
                'timestamp': datetime.utcnow().isoformat()
            }))
    
    def _predict_intent(self, biometric_data: BiometricData) -> Dict[str, float]:
        """Simple intent prediction based on biometric patterns"""
        intent = {
            'exploration': 0.1,
            'focus': 0.1,
            'curiosity': 0.1,
            'confusion': 0.1,
            'insight': 0.1,
            'fatigue': 0.1,
            'anxiety': 0.1,
            'calm': 0.1
        }
        
        # Adjust based on biometric signals
        if biometric_data.heart_rate > 85:
            intent['anxiety'] += 0.3
            intent['calm'] -= 0.2
            
        if biometric_data.pupil_dilation > 4.0:
            intent['focus'] += 0.4
            intent['curiosity'] += 0.3
            
        if biometric_data.eeg_theta > 0.15:
            intent['insight'] += 0.5
            
        if biometric_data.attention_score > 0.8:
            intent['focus'] += 0.3
            
        # Normalize
        total = sum(intent.values())
        for key in intent:
            intent[key] /= total
            
        return intent
    
    async def broadcast_intent_update(self, connection_id: str, intent_data: Dict):
        """Broadcast intent updates to specific client"""
        if connection_id in self.user_sessions:
            websocket = self.user_sessions[connection_id]['connection']
            try:
                await websocket.send(json.dumps({
                    'type': 'intent_update',
                    'intent': intent_data,
                    'timestamp': datetime.utcnow().isoformat()
                }))
            except:
                pass
    
    async def start_server(self):
        """Start the WebSocket server"""
        # Configure SSL for production
        ssl_context = None
        if self.host != "0.0.0.0":  # Production
            ssl_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            # Load certificates here
        
        start_server = websockets.serve(
            self.handler,
            self.host,
            self.port,
            ssl=ssl_context,
            ping_interval=20,
            ping_timeout=40,
            max_size=2**20  # 1MB max message size
        )
        
        logger.info(f"Starting WebSocket server on {self.host}:{self.port}")
        await start_server
        
    async def process_message_queue(self):
        """Process messages from the queue"""
        while True:
            try:
                message = await self.message_queue.get()
                
                # Process message (can be extended with actual neural processing)
                logger.debug(f"Processing message from {message['connection_id']}")
                
                # Here you would typically send to Kafka or other processing pipeline
                
                self.message_queue.task_done()
                
            except Exception as e:
                logger.error(f"Error processing message queue: {e}")
                
            await asyncio.sleep(0.001)  # Prevent CPU spinning

async def main():
    server = BiometricWebSocketServer()
    
    # Start server and message processor
    await asyncio.gather(
        server.start_server(),
        server.process_message_queue()
    )

if __name__ == "__main__":
    asyncio.run(main())