#!/usr/bin/env python3
"""
EIDOLON Biometric Data Producer
Streams encrypted biometric data to Kafka for real-time cognitive processing
"""

import asyncio
import json
import logging
import time
import uuid
from typing import Dict, Any, Optional
from dataclasses import dataclass, asdict
from datetime import datetime
from enum import Enum

import numpy as np
from confluent_kafka import Producer, KafkaException
from cryptography.fernet import Fernet
import msgpack
import websockets
from prometheus_client import Counter, Histogram, start_http_server
import psutil

# ===== METRICS =====
METRICS_PORT = 9090
BIOMETRIC_EVENTS_SENT = Counter('eidolon_biometric_events_sent', 
                                 'Number of biometric events sent to Kafka',
                                 ['session_id', 'sensor_type'])
PRODUCER_LATENCY = Histogram('eidolon_producer_latency_seconds',
                             'Biometric data processing latency',
                             buckets=[0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1.0])
QUEUE_DEPTH = Histogram('eidolon_producer_queue_depth',
                        'Internal queue depth before sending')

# ===== DATA MODELS =====
class SensorType(str, Enum):
    """Types of biometric sensors"""
    PUPILLOMETRY = "pupillometry"
    ELECTRODERMAL = "electrodermal"
    CARDIAC = "cardiac"
    FACIAL_EMG = "facial_emg"
    EYE_TRACKING = "eye_tracking"
    BRAINWAVE = "brainwave"
    RESPIRATION = "respiration"
    THERMAL = "thermal"
    POSTURE = "posture"
    VOCAL = "vocal"

class DataQuality(str, Enum):
    """Data quality assessment"""
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    NOISY = "noisy"

@dataclass
class BiometricSample:
    """Encapsulated biometric data point"""
    timestamp_ns: int
    session_id: str
    user_anonymized_id: str  # Hashed, non-PII identifier
    sensor_type: SensorType
    values: Dict[str, float]  # Sensor-specific measurements
    confidence: float  # 0.0 to 1.0
    data_quality: DataQuality
    metadata: Dict[str, Any]
    sequence_id: int  # Monotonically increasing per session
    
    def encrypt(self, cipher: Fernet) -> bytes:
        """Encrypt biometric data end-to-end"""
        serialized = msgpack.packb(asdict(self), use_bin_type=True)
        return cipher.encrypt(serialized)

# ===== SENSOR SIMULATION =====
class BiometricSensorSimulator:
    """Simulates biometric sensors for development/testing"""
    
    def __init__(self, session_id: str, user_id: str):
        self.session_id = session_id
        self.user_id = user_id
        self.sequence_id = 0
        self.baseline = {
            SensorType.PUPILLOMETRY: {"diameter": 3.5, "velocity": 0.0},
            SensorType.CARDIAC: {"hr": 72.0, "hrv": 50.0},
            SensorType.ELECTRODERMAL: {"scr": 2.5, "scl": 5.0}
        }
        
    def generate_sample(self, sensor_type: SensorType, 
                       emotional_state: float = 0.0) -> BiometricSample:
        """Generate realistic biometric data"""
        self.sequence_id += 1
        ts = time.time_ns()
        
        # Base values with emotional modulation
        base = self.baseline[sensor_type].copy()
        
        if sensor_type == SensorType.PUPILLOMETRY:
            # Pupils dilate with arousal
            dilation = 0.3 * emotional_state
            base["diameter"] += dilation
            base["velocity"] = np.random.normal(0.1, 0.05) + 0.1 * emotional_state
            
        elif sensor_type == SensorType.CARDIAC:
            # Heart rate increases with arousal
            hr_change = 10 * emotional_state
            base["hr"] += hr_change
            base["hrv"] *= (1.0 - 0.3 * emotional_state)
            
        elif sensor_type == SensorType.ELECTRODERMAL:
            # Skin conductance increases with emotional arousal
            conductance_change = 1.5 * emotional_state
            base["scr"] += conductance_change
            base["scl"] += conductance_change * 0.5
            
        # Add realistic noise
        noise_level = 0.05 if sensor_type != SensorType.BRAINWAVE else 0.15
        for key in base:
            base[key] *= np.random.normal(1.0, noise_level)
            
        return BiometricSample(
            timestamp_ns=ts,
            session_id=self.session_id,
            user_anonymized_id=self.user_id,
            sensor_type=sensor_type,
            values=base,
            confidence=np.random.uniform(0.8, 0.99),
            data_quality=np.random.choice(list(DataQuality), 
                                         p=[0.6, 0.3, 0.08, 0.02]),
            metadata={
                "device_id": f"sensor_{sensor_type.value}_{np.random.randint(1000, 9999)}",
                "sampling_rate": 100 if sensor_type == SensorType.BRAINWAVE else 30,
                "battery_level": np.random.uniform(0.3, 1.0),
                "signal_strength": np.random.uniform(0.7, 1.0)
            },
            sequence_id=self.sequence_id
        )

# ===== KAFKA PRODUCER =====
class BiometricProducer:
    """High-performance Kafka producer for biometric data"""
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.producer = None
        self.cipher = Fernet(self.config['encryption_key'])
        self.topic = self.config['kafka_topic']
        self.running = False
        self.queue = asyncio.Queue(maxsize=10000)
        self.logger = logging.getLogger(__name__)
        
    def _delivery_callback(self, err, msg):
        """Kafka message delivery callback"""
        if err:
            self.logger.error(f"Message delivery failed: {err}")
        else:
            BIOMETRIC_EVENTS_SENT.labels(
                session_id=msg.key().decode('utf-8') if msg.key() else 'unknown',
                sensor_type=msg.headers()[0][1].decode('utf-8') if msg.headers() else 'unknown'
            ).inc()
            
    def _create_producer(self) -> Producer:
        """Create and configure Kafka producer"""
        producer_config = {
            'bootstrap.servers': self.config['kafka_brokers'],
            'client.id': f'eidolon-biometric-producer-{uuid.uuid4().hex[:8]}',
            'acks': 'all',  # Wait for all replicas
            'retries': 10,
            'retry.backoff.ms': 1000,
            'compression.type': 'lz4',
            'batch.size': 131072,  # 128KB
            'linger.ms': 5,
            'queue.buffering.max.messages': 100000,
            'queue.buffering.max.kbytes': 1048576,  # 1GB
            'security.protocol': self.config.get('security_protocol', 'PLAINTEXT'),
            'ssl.ca.location': self.config.get('ssl_ca_location'),
            'ssl.certificate.location': self.config.get('ssl_certificate_location'),
            'ssl.key.location': self.config.get('ssl_key_location'),
            'partitioner': 'consistent_random'  # Consistent partitioning for session ordering
        }
        
        # Add SASL if configured
        if 'sasl_mechanism' in self.config:
            producer_config.update({
                'sasl.mechanism': self.config['sasl_mechanism'],
                'sasl.username': self.config['sasl_username'],
                'sasl.password': self.config['sasl_password']
            })
            
        return Producer(producer_config)
    
    async def _producer_loop(self):
        """Main producer loop - consumes from queue and sends to Kafka"""
        self.producer = self._create_producer()
        self.logger.info(f"Kafka producer started for topic: {self.topic}")
        
        while self.running:
            try:
                # Get batch of messages from queue
                batch = []
                start_time = time.time()
                
                while len(batch) < 1000 and (time.time() - start_time) < 0.1:
                    try:
                        sample = await asyncio.wait_for(self.queue.get(), timeout=0.01)
                        batch.append(sample)
                    except asyncio.TimeoutError:
                        break
                
                if not batch:
                    await asyncio.sleep(0.001)
                    continue
                
                QUEUE_DEPTH.observe(len(batch))
                
                # Send batch
                for sample in batch:
                    with PRODUCER_LATENCY.time():
                        encrypted_data = sample.encrypt(self.cipher)
                        
                        self.producer.produce(
                            topic=self.topic,
                            key=sample.session_id.encode('utf-8'),
                            value=encrypted_data,
                            headers=[
                                ('sensor_type', sample.sensor_type.value.encode('utf-8')),
                                ('data_quality', sample.data_quality.value.encode('utf-8')),
                                ('timestamp', str(sample.timestamp_ns).encode('utf-8'))
                            ],
                            callback=self._delivery_callback
                        )
                
                # Poll for delivery reports
                self.producer.poll(0)
                
            except Exception as e:
                self.logger.error(f"Error in producer loop: {e}", exc_info=True)
                await asyncio.sleep(1)
    
    async def enqueue_sample(self, sample: BiometricSample):
        """Add biometric sample to processing queue"""
        await self.queue.put(sample)
    
    async def start(self):
        """Start the producer"""
        self.running = True
        asyncio.create_task(self._producer_loop())
        
    async def stop(self):
        """Gracefully stop the producer"""
        self.running = False
        
        # Wait for queue to empty
        while not self.queue.empty():
            await asyncio.sleep(0.1)
        
        if self.producer:
            self.producer.flush()
            self.logger.info("Producer stopped and flushed")

# ===== WEBSOCKET INTEGRATION =====
class WebSocketBiometricBridge:
    """Bridge for real biometric hardware via WebSockets"""
    
    def __init__(self, producer: BiometricProducer, uri: str):
        self.producer = producer
        self.uri = uri
        self.connected_devices = {}
        self.logger = logging.getLogger(f"{__name__}.websocket")
        
    async def handle_device_connection(self, websocket):
        """Handle incoming biometric device connection"""
        device_id = None
        
        try:
            # Authentication handshake
            auth_msg = await websocket.recv()
            auth_data = json.loads(auth_msg)
            
            device_id = auth_data.get('device_id')
            device_type = auth_data.get('device_type')
            session_id = auth_data.get('session_id')
            
            if not all([device_id, device_type, session_id]):
                await websocket.send(json.dumps({"error": "Missing authentication fields"}))
                return
            
            self.connected_devices[device_id] = {
                'websocket': websocket,
                'type': device_type,
                'session_id': session_id,
                'last_seen': time.time()
            }
            
            self.logger.info(f"Device {device_id} connected")
            await websocket.send(json.dumps({"status": "authenticated"}))
            
            # Stream data
            async for message in websocket:
                try:
                    data = json.loads(message)
                    sample = self._parse_device_data(data, device_id, device_type, session_id)
                    await self.producer.enqueue_sample(sample)
                    
                    # Send acknowledgment
                    await websocket.send(json.dumps({
                        "ack": data.get('sequence_id'),
                        "timestamp": time.time_ns()
                    }))
                    
                except json.JSONDecodeError:
                    self.logger.warning(f"Invalid JSON from device {device_id}")
                    
        except websockets.exceptions.ConnectionClosed:
            self.logger.info(f"Device {device_id} disconnected")
        finally:
            if device_id in self.connected_devices:
                del self.connected_devices[device_id]
    
    def _parse_device_data(self, data: Dict, device_id: str, 
                          device_type: str, session_id: str) -> BiometricSample:
        """Parse device-specific data format"""
        sensor_map = {
            'pupil_labs': SensorType.PUPILLOMETRY,
            'empatica': SensorType.ELECTRODERMAL,
            'polar_h10': SensorType.CARDIAC,
            'muse': SensorType.BRAINWAVE
        }
        
        return BiometricSample(
            timestamp_ns=data.get('timestamp', time.time_ns()),
            session_id=session_id,
            user_anonymized_id=data.get('user_id', 'anonymous'),
            sensor_type=sensor_map.get(device_type, SensorType.PUPILLOMETRY),
            values=data.get('measurements', {}),
            confidence=data.get('confidence', 0.9),
            data_quality=DataQuality(data.get('quality', 'medium')),
            metadata={
                "device_id": device_id,
                "device_type": device_type,
                "raw_data_format": data.get('format', 'unknown'),
                "firmware_version": data.get('firmware', 'unknown')
            },
            sequence_id=data.get('sequence_id', 0)
        )
    
    async def start_server(self, host: str = "0.0.0.0", port: int = 8765):
        """Start WebSocket server"""
        self.logger.info(f"Starting WebSocket server on {host}:{port}")
        
        async with websockets.serve(
            self.handle_device_connection,
            host,
            port,
            ping_interval=20,
            ping_timeout=60,
            max_size=10 * 1024 * 1024  # 10MB
        ):
            await asyncio.Future()  # Run forever

# ===== HEALTH MONITORING =====
class HealthMonitor:
    """Monitor producer health and resource usage"""
    
    def __init__(self, producer: BiometricProducer):
        self.producer = producer
        self.start_time = time.time()
        
    def get_status(self) -> Dict[str, Any]:
        """Get comprehensive health status"""
        return {
            "uptime_seconds": time.time() - self.start_time,
            "queue_size": self.producer.queue.qsize(),
            "queue_capacity": self.producer.queue.maxsize,
            "memory_usage_mb": psutil.Process().memory_info().rss / 1024 / 1024,
            "cpu_percent": psutil.cpu_percent(interval=1),
            "thread_count": psutil.Process().num_threads(),
            "kafka_connected": self.producer.producer is not None,
            "timestamp": datetime.utcnow().isoformat()
        }

# ===== MAIN ENTRY POINT =====
async def main():
    """Main entry point for biometric producer"""
    
    # Configure logging
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        handlers=[
            logging.FileHandler('/var/log/eidolon/biometric-producer.log'),
            logging.StreamHandler()
        ]
    )
    logger = logging.getLogger(__name__)
    
    # Configuration (in production, load from config management)
    config = {
        'kafka_brokers': os.getenv('KAFKA_BROKERS', 'localhost:9092'),
        'kafka_topic': os.getenv('KAFKA_BIOMETRIC_TOPIC', 'eidolon-biometric-raw'),
        'encryption_key': os.getenv('ENCRYPTION_KEY', Fernet.generate_key()),
        'simulation_mode': os.getenv('SIMULATION_MODE', 'false').lower() == 'true',
        'websocket_port': int(os.getenv('WEBSOCKET_PORT', '8765')),
        'metrics_port': METRICS_PORT,
        'sasl_mechanism': os.getenv('KAFKA_SASL_MECHANISM'),
        'sasl_username': os.getenv('KAFKA_SASL_USERNAME'),
        'sasl_password': os.getenv('KAFKA_SASL_PASSWORD'),
        'security_protocol': os.getenv('KAFKA_SECURITY_PROTOCOL', 'PLAINTEXT')
    }
    
    logger.info("Starting EIDOLON Biometric Producer")
    logger.info(f"Configuration: { {k: v for k, v in config.items() if 'password' not in k} }")
    
    # Start metrics server
    start_http_server(config['metrics_port'])
    logger.info(f"Metrics server started on port {config['metrics_port']}")
    
    # Initialize producer
    producer = BiometricProducer(config)
    await producer.start()
    
    # Start health monitoring
    health_monitor = HealthMonitor(producer)
    
    try:
        if config['simulation_mode']:
            logger.info("Running in simulation mode")
            # Simulate biometric data
            simulator = BiometricSensorSimulator(
                session_id=f"sim-session-{uuid.uuid4().hex[:8]}",
                user_id=f"sim-user-{uuid.uuid4().hex[:8]}"
            )
            
            emotional_states = np.sin(np.linspace(0, 4*np.pi, 1000))
            state_idx = 0
            
            while True:
                # Generate samples for each sensor type
                for sensor in [SensorType.PUPILLOMETRY, SensorType.CARDIAC, SensorType.ELECTRODERMAL]:
                    sample = simulator.generate_sample(
                        sensor,
                        emotional_state=emotional_states[state_idx % len(emotional_states)]
                    )
                    await producer.enqueue_sample(sample)
                
                state_idx += 1
                await asyncio.sleep(0.033)  # ~30Hz
                
        else:
            logger.info("Running in production mode with WebSocket bridge")
            # Start WebSocket server for real devices
            bridge = WebSocketBiometricBridge(
                producer=producer,
                uri=f"ws://0.0.0.0:{config['websocket_port']}"
            )
            
            # Run both producer and WebSocket server
            await asyncio.gather(
                bridge.start_server(port=config['websocket_port']),
                health_monitoring_loop(health_monitor, logger)
            )
            
    except KeyboardInterrupt:
        logger.info("Shutdown requested")
    except Exception as e:
        logger.error(f"Fatal error: {e}", exc_info=True)
    finally:
        await producer.stop()
        logger.info("Biometric producer stopped")

async def health_monitoring_loop(monitor: HealthMonitor, logger: logging.Logger):
    """Periodic health monitoring"""
    while True:
        try:
            status = monitor.get_status()
            if status['queue_size'] > 9000:
                logger.warning(f"Queue approaching capacity: {status['queue_size']}")
            await asyncio.sleep(30)
        except Exception as e:
            logger.error(f"Health monitoring error: {e}")

if __name__ == "__main__":
    import os
    import sys
    sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    
    # Create logs directory
    os.makedirs('/var/log/eidolon', exist_ok=True)
    
    # Run main async loop
    asyncio.run(main())