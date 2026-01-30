#!/usr/bin/env python3
# quantum-safe-keys/key-manager.py
# EIDOLON Quantum-Safe Key Management System
# Post-Quantum Cryptography Key Lifecycle Manager

import asyncio
import json
import logging
import hashlib
import secrets
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple, Any
from enum import Enum
from dataclasses import dataclass, asdict
import uuid
import base64
import pickle
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa, ec, padding
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives.ciphers.aead import AESGCM, ChaCha20Poly1305
from cryptography.hazmat.primitives import constant_time
from cryptography.exceptions import InvalidSignature, InvalidKey
import pycryptodome
from liboqs import oqs
import numpy as np
from numpy.random import Generator, PCG64
import sys
import os
from pathlib import Path
import aiofiles
import aiohttp
from redis import asyncio as aioredis
import msgpack
from prometheus_client import Counter, Histogram, Gauge

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Metrics
KEY_ROTATION_COUNTER = Counter('key_rotation_total', 'Total key rotations', ['key_type', 'status'])
KEY_GENERATION_TIME = Histogram('key_generation_seconds', 'Key generation time')
KEY_ROTATION_DURATION = Histogram('key_rotation_seconds', 'Key rotation duration')
QUANTUM_THREAT_LEVEL = Gauge('quantum_threat_level', 'Current quantum threat level')
ACTIVE_KEYS = Gauge('active_keys_total', 'Total active keys', ['key_level'])

class KeyLevel(Enum):
    """Key hierarchy levels"""
    ROOT_MASTER = "root_master"
    DOMAIN_MASTER = "domain_master"
    OPERATIONAL = "operational"
    EPHEMERAL = "ephemeral"

class KeyType(Enum):
    """Types of cryptographic keys"""
    SYMMETRIC = "symmetric"
    ASYMMETRIC = "asymmetric"
    POST_QUANTUM = "post_quantum"
    HYBRID = "hybrid"
    DERIVED = "derived"

class KeyStatus(Enum):
    """Key lifecycle status"""
    PRE_ACTIVE = "pre_active"
    ACTIVE = "active"
    SUSPENDED = "suspended"
    COMPROMISED = "compromised"
    DEACTIVATED = "deactivated"
    DESTROYED = "destroyed"
    ARCHIVED = "archived"

@dataclass
class QuantumSafeKey:
    """Quantum-safe key metadata and material"""
    key_id: str
    key_type: KeyType
    key_level: KeyLevel
    algorithm: str
    key_material: bytes
    public_key: Optional[bytes] = None
    created_at: datetime = None
    activated_at: Optional[datetime] = None
    expires_at: datetime = None
    status: KeyStatus = KeyStatus.PRE_ACTIVE
    usage_count: int = 0
    last_used: Optional[datetime] = None
    metadata: Dict[str, Any] = None
    parent_key_id: Optional[str] = None
    quantum_resistance_level: int = 5
    rotation_schedule: Optional[Dict] = None
    
    def __post_init__(self):
        if self.created_at is None:
            self.created_at = datetime.utcnow()
        if self.metadata is None:
            self.metadata = {}
    
    def to_dict(self) -> Dict:
        """Convert to serializable dictionary"""
        data = asdict(self)
        data['key_type'] = self.key_type.value
        data['key_level'] = self.key_level.value
        data['status'] = self.status.value
        data['created_at'] = self.created_at.isoformat() if self.created_at else None
        data['activated_at'] = self.activated_at.isoformat() if self.activated_at else None
        data['expires_at'] = self.expires_at.isoformat() if self.expires_at else None
        data['last_used'] = self.last_used.isoformat() if self.last_used else None
        return data
    
    @classmethod
    def from_dict(cls, data: Dict) -> 'QuantumSafeKey':
        """Create from dictionary"""
        data = data.copy()
        data['key_type'] = KeyType(data['key_type'])
        data['key_level'] = KeyLevel(data['key_level'])
        data['status'] = KeyStatus(data['status'])
        
        for time_field in ['created_at', 'activated_at', 'expires_at', 'last_used']:
            if data.get(time_field):
                data[time_field] = datetime.fromisoformat(data[time_field])
        
        return cls(**data)

class QuantumRandomGenerator:
    """Quantum and classical random number generator"""
    
    def __init__(self, use_quantum_source: bool = True):
        self.use_quantum_source = use_quantum_source
        self.entropy_pool = bytearray()
        self.pool_size = 4096
        self.min_entropy = 7.9  # Minimum entropy threshold
    
    async def get_random_bytes(self, num_bytes: int) -> bytes:
        """Get cryptographically secure random bytes"""
        sources = []
        
        # Try quantum source if available
        if self.use_quantum_source:
            try:
                quantum_bytes = await self._get_quantum_random(num_bytes)
                sources.append(("quantum", quantum_bytes))
            except Exception as e:
                logger.warning(f"Quantum random source unavailable: {e}")
        
        # Add classical sources
        classical_bytes = secrets.token_bytes(num_bytes)
        sources.append(("classical", classical_bytes))
        
        # Add entropy pool
        if len(self.entropy_pool) >= num_bytes:
            pool_bytes = bytes(self.entropy_pool[:num_bytes])
            self.entropy_pool = self.entropy_pool[num_bytes:]
            sources.append(("pool", pool_bytes))
        
        # Combine sources using XOR for resilience
        combined = bytearray(num_bytes)
        for source_name, source_bytes in sources:
            for i in range(num_bytes):
                combined[i] ^= source_bytes[i]
        
        # Feed back into entropy pool
        self._add_to_entropy_pool(bytes(combined))
        
        return bytes(combined)
    
    async def _get_quantum_random(self, num_bytes: int) -> bytes:
        """Get quantum random numbers from available sources"""
        quantum_bytes = bytearray()
        
        # Try multiple quantum sources
        sources = [
            self._try_quantis_device,
            self._try_anurandom_api,
            self._try_qrng_ethz,
            self._try_cloudflare_quantum
        ]
        
        for source_func in sources:
            try:
                if len(quantum_bytes) < num_bytes:
                    chunk = await source_func(num_bytes - len(quantum_bytes))
                    quantum_bytes.extend(chunk)
            except Exception as e:
                logger.debug(f"Quantum source failed: {source_func.__name__}: {e}")
        
        # Pad with zeros if quantum sources insufficient
        if len(quantum_bytes) < num_bytes:
            quantum_bytes.extend(b'\x00' * (num_bytes - len(quantum_bytes)))
        
        return bytes(quantum_bytes[:num_bytes])
    
    async def _try_quantis_device(self, num_bytes: int) -> bytes:
        """Try ID Quantique Quantis device"""
        # This would interface with physical quantum RNG
        raise NotImplementedError("Quantum device not available")
    
    async def _try_anurandom_api(self, num_bytes: int) -> bytes:
        """Try ANU Quantum Random Numbers API"""
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(
                    f'https://qrng.anu.edu.au/API/jsonI.php?length={num_bytes}&type=hex16&size=1'
                ) as response:
                    data = await response.json()
                    return bytes.fromhex(''.join(data['data']))
        except Exception:
            raise
    
    async def _try_qrng_ethz(self, num_bytes: int) -> bytes:
        """Try ETH Zurich QRNG"""
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(
                    f'https://qrng.ethz.ch/api/randint?len={num_bytes}'
                ) as response:
                    data = await response.json()
                    return bytes(data['result'])
        except Exception:
            raise
    
    async def _try_cloudflare_quantum(self, num_bytes: int) -> bytes:
        """Try Cloudflare's quantum random service"""
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(
                    f'https://drand.cloudflare.com/8990e7a9aaed2ffed73dbd7092123d6f289930540d7651336225dc172e51b2ce/public/latest'
                ) as response:
                    data = await response.json()
                    # Extract randomness from drand beacon
                    signature = bytes.fromhex(data['signature'])
                    return signature[:num_bytes]
        except Exception:
            raise
    
    def _add_to_entropy_pool(self, data: bytes):
        """Add data to entropy pool with mixing"""
        self.entropy_pool.extend(data)
        
        # Mix using SHA-3
        if len(self.entropy_pool) > self.pool_size:
            # Hash and keep only the hash
            hasher = hashlib.shake_256()
            hasher.update(self.entropy_pool)
            self.entropy_pool = bytearray(hasher.digest(self.pool_size))
        
        # Add system entropy
        system_entropy = str(datetime.utcnow().timestamp()).encode()
        hasher = hashlib.sha3_512()
        hasher.update(self.entropy_pool)
        hasher.update(system_entropy)
        self.entropy_pool = bytearray(hasher.digest())

class PostQuantumCrypto:
    """Post-quantum cryptographic operations"""
    
    def __init__(self):
        self.supported_algorithms = {
            'kyber-1024': 'Kyber1024',
            'dilithium5': 'Dilithium5',
            'falcon-1024': 'Falcon1024',
            'sphincs+-256f': 'SPHINCS+Haraka256frobust'
        }
        self.liboqs_available = False
        
        try:
            import liboqs
            self.liboqs_available = True
            self.sig = oqs.Signature('Dilithium5')
            self.kem = oqs.KeyEncapsulation('Kyber1024')
        except ImportError:
            logger.warning("liboqs not available, using hybrid mode")
    
    def generate_keypair(self, algorithm: str) -> Tuple[bytes, bytes]:
        """Generate post-quantum keypair"""
        if not self.liboqs_available:
            # Fallback to classical with larger parameters
            return self._generate_classical_fallback(algorithm)
        
        try:
            if algorithm.startswith('kyber'):
                # KEM algorithm
                public_key = self.kem.generate_keypair()
                private_key = public_key  # In liboqs, keypair generation returns public key
                return public_key, private_key
            
            elif algorithm.startswith('dilithium') or algorithm.startswith('falcon'):
                # Signature algorithm
                public_key = self.sig.generate_keypair()
                private_key = public_key
                return public_key, private_key
            
            else:
                raise ValueError(f"Unsupported algorithm: {algorithm}")
        
        except Exception as e:
            logger.error(f"Post-quantum key generation failed: {e}")
            return self._generate_classical_fallback(algorithm)
    
    def _generate_classical_fallback(self, algorithm: str) -> Tuple[bytes, bytes]:
        """Generate fallback classical keys with enhanced parameters"""
        if algorithm in ['kyber-1024', 'dilithium5']:
            # Use RSA-8192 as fallback
            private_key = rsa.generate_private_key(
                public_exponent=65537,
                key_size=8192
            )
            public_key = private_key.public_key()
            
            # Serialize
            priv_pem = private_key.private_bytes(
                encoding=serialization.Encoding.PEM,
                format=serialization.PrivateFormat.PKCS8,
                encryption_algorithm=serialization.NoEncryption()
            )
            
            pub_pem = public_key.public_bytes(
                encoding=serialization.Encoding.PEM,
                format=serialization.PublicFormat.SubjectPublicKeyInfo
            )
            
            return pub_pem, priv_pem
        
        raise ValueError(f"No fallback for algorithm: {algorithm}")
    
    def hybrid_encrypt(self, data: bytes, classical_pub: bytes, pq_pub: bytes) -> Dict:
        """Hybrid encryption using both classical and post-quantum"""
        # Generate random symmetric key
        symmetric_key = secrets.token_bytes(32)
        
        # Encrypt data with symmetric key
        cipher = AESGCM(symmetric_key)
        nonce = secrets.token_bytes(12)
        encrypted_data = cipher.encrypt(nonce, data, None)
        
        # Encrypt symmetric key with both algorithms
        classical_encrypted_key = self._classical_encrypt_key(symmetric_key, classical_pub)
        pq_encrypted_key = self._pq_encrypt_key(symmetric_key, pq_pub)
        
        return {
            'encrypted_data': encrypted_data,
            'nonce': nonce,
            'classical_encrypted_key': classical_encrypted_key,
            'pq_encrypted_key': pq_encrypted_key,
            'algorithm': 'HYBRID-AES256-GCM'
        }
    
    def _classical_encrypt_key(self, key: bytes, public_key_pem: bytes) -> bytes:
        """Encrypt key with classical algorithm"""
        public_key = serialization.load_pem_public_key(public_key_pem)
        
        if isinstance(public_key, rsa.RSAPublicKey):
            encrypted = public_key.encrypt(
                key,
                padding.OAEP(
                    mgf=padding.MGF1(algorithm=hashes.SHA512()),
                    algorithm=hashes.SHA512(),
                    label=None
                )
            )
            return encrypted
        else:
            raise ValueError("Unsupported classical key type")
    
    def _pq_encrypt_key(self, key: bytes, pq_public_key: bytes) -> bytes:
        """Encrypt key with post-quantum algorithm"""
        if not self.liboqs_available:
            # Fallback to RSA-4096
            return self._classical_encrypt_key(key, pq_public_key)
        
        try:
            # Use Kyber for key encapsulation
            ciphertext, shared_secret = self.kem.encap_secret(pq_public_key)
            
            # Use shared secret to encrypt the key
            cipher = AESGCM(shared_secret[:32])
            nonce = secrets.token_bytes(12)
            encrypted_key = cipher.encrypt(nonce, key, None)
            
            return ciphertext + nonce + encrypted_key
        
        except Exception as e:
            logger.error(f"PQ encryption failed: {e}")
            raise

class KeyRotationManager:
    """Manages quantum-safe key rotation lifecycle"""
    
    def __init__(self, config_path: str, redis_url: str = None):
        self.config = self._load_config(config_path)
        self.redis_url = redis_url
        self.redis_client = None
        self.random_gen = QuantumRandomGenerator()
        self.pq_crypto = PostQuantumCrypto()
        self.active_keys = {}  # key_id -> QuantumSafeKey
        self.key_store_path = Path(self.config.get('key_store_path', './key_store'))
        self.key_store_path.mkdir(parents=True, exist_ok=True)
        
        # Initialize metrics
        self._init_metrics()
    
    def _load_config(self, config_path: str) -> Dict:
        """Load configuration from JSON file"""
        try:
            with open(config_path, 'r') as f:
                return json.load(f)
        except FileNotFoundError:
            logger.warning(f"Config file {config_path} not found, using defaults")
            return self._default_config()
    
    def _default_config(self) -> Dict:
        """Default configuration"""
        return {
            "rotation_policies": {
                "root_master": {"interval_days": 90},
                "domain_master": {"interval_days": 30},
                "operational": {"interval_days": 7},
                "ephemeral": {"interval_hours": 1}
            },
            "post_quantum": {
                "enabled": True,
                "hybrid_mode": True,
                "transition_date": "2025-01-01"
            },
            "backup": {
                "enabled": True,
                "location_count": 3,
                "encryption": "AES-256-GCM"
            }
        }
    
    def _init_metrics(self):
        """Initialize Prometheus metrics"""
        self.key_rotation_counter = KEY_ROTATION_COUNTER
        self.key_generation_time = KEY_GENERATION_TIME
        self.key_rotation_duration = KEY_ROTATION_DURATION
        self.quantum_threat_level = QUANTUM_THREAT_LEVEL
        self.active_keys_gauge = ACTIVE_KEYS
    
    async def initialize(self):
        """Initialize the key manager"""
        if self.redis_url:
            self.redis_client = await aioredis.from_url(self.redis_url)
        
        # Load existing keys
        await self._load_keys_from_store()
        
        # Start monitoring
        asyncio.create_task(self._monitor_key_lifecycle())
        
        logger.info("Key Rotation Manager initialized")
    
    async def _load_keys_from_store(self):
        """Load keys from persistent storage"""
        key_files = list(self.key_store_path.glob("*.key"))
        
        for key_file in key_files:
            try:
                async with aiofiles.open(key_file, 'rb') as f:
                    encrypted_data = await f.read()
                
                # Decrypt key data
                key_data = await self._decrypt_key_data(encrypted_data)
                key = QuantumSafeKey.from_dict(key_data)
                
                # Only load active or pre-active keys
                if key.status in [KeyStatus.ACTIVE, KeyStatus.PRE_ACTIVE]:
                    self.active_keys[key.key_id] = key
                    self.active_keys_gauge.labels(key_level=key.key_level.value).inc()
                    
            except Exception as e:
                logger.error(f"Failed to load key from {key_file}: {e}")
    
    async def generate_key(self, key_type: KeyType, key_level: KeyLevel, 
                          algorithm: str, parent_key_id: str = None) -> QuantumSafeKey:
        """Generate a new quantum-safe key"""
        with self.key_generation_time.time():
            try:
                # Generate key material based on type
                if key_type == KeyType.SYMMETRIC:
                    key_material = await self.random_gen.get_random_bytes(32)
                    public_key = None
                
                elif key_type in [KeyType.ASYMMETRIC, KeyType.POST_QUANTUM, KeyType.HYBRID]:
                    if key_type == KeyType.POST_QUANTUM or key_type == KeyType.HYBRID:
                        # Post-quantum keypair
                        public_key, private_key = self.pq_crypto.generate_keypair(algorithm)
                        key_material = private_key
                    else:
                        # Classical asymmetric
                        if algorithm.startswith('RSA'):
                            key_size = int(algorithm.split('-')[1])
                            private_key = rsa.generate_private_key(
                                public_exponent=65537,
                                key_size=key_size
                            )
                        elif algorithm.startswith('EC'):
                            curve_name = algorithm.split('-')[1]
                            curve = getattr(ec, curve_name.upper())
                            private_key = ec.generate_private_key(curve)
                        
                        key_material = private_key.private_bytes(
                            encoding=serialization.Encoding.PEM,
                            format=serialization.PrivateFormat.PKCS8,
                            encryption_algorithm=serialization.NoEncryption()
                        )
                        
                        public_key = private_key.public_key().public_bytes(
                            encoding=serialization.Encoding.PEM,
                            format=serialization.PublicFormat.SubjectPublicKeyInfo
                        )
                
                else:
                    raise ValueError(f"Unsupported key type: {key_type}")
                
                # Create key metadata
                key_id = str(uuid.uuid4())
                expires_at = self._calculate_expiry(key_level)
                
                key = QuantumSafeKey(
                    key_id=key_id,
                    key_type=key_type,
                    key_level=key_level,
                    algorithm=algorithm,
                    key_material=key_material,
                    public_key=public_key,
                    expires_at=expires_at,
                    parent_key_id=parent_key_id,
                    quantum_resistance_level=self._calculate_quantum_resistance(algorithm),
                    rotation_schedule=self._get_rotation_schedule(key_level)
                )
                
                # Store key
                await self._store_key(key)
                
                # Update metrics
                self.active_keys_gauge.labels(key_level=key_level.value).inc()
                
                logger.info(f"Generated new key: {key_id} ({key_type.value}/{key_level.value})")
                return key
                
            except Exception as e:
                logger.error(f"Key generation failed: {e}")
                raise
    
    def _calculate_expiry(self, key_level: KeyLevel) -> datetime:
        """Calculate key expiry based on level"""
        now = datetime.utcnow()
        
        if key_level == KeyLevel.ROOT_MASTER:
            return now + timedelta(days=365 * 5)  # 5 years
        elif key_level == KeyLevel.DOMAIN_MASTER:
            return now + timedelta(days=180)
        elif key_level == KeyLevel.OPERATIONAL:
            return now + timedelta(days=30)
        elif key_level == KeyLevel.EPHEMERAL:
            return now + timedelta(hours=1)
        else:
            return now + timedelta(days=90)
    
    def _calculate_quantum_resistance(self, algorithm: str) -> int:
        """Calculate quantum resistance level (1-10)"""
        if algorithm.startswith('kyber') or algorithm.startswith('dilithium'):
            return 8
        elif algorithm.startswith('RSA-8192'):
            return 6
        elif algorithm.startswith('RSA-4096'):
            return 4
        elif algorithm.startswith('EC-P384'):
            return 3
        else:
            return 2
    
    def _get_rotation_schedule(self, key_level: KeyLevel) -> Dict:
        """Get rotation schedule for key level"""
        schedules = {
            KeyLevel.ROOT_MASTER: {
                "interval": "P90D",
                "warning_period": "P30D",
                "grace_period": "P7D"
            },
            KeyLevel.DOMAIN_MASTER: {
                "interval": "P30D",
                "warning_period": "P7D",
                "grace_period": "P3D"
            },
            KeyLevel.OPERATIONAL: {
                "interval": "P7D",
                "warning_period": "P2D",
                "grace_period": "P1D"
            },
            KeyLevel.EPHEMERAL: {
                "interval": "PT1H",
                "warning_period": "PT15M",
                "grace_period": "PT5M"
            }
        }
        return schedules.get(key_level, schedules[KeyLevel.OPERATIONAL])
    
    async def rotate_key(self, key_id: str, reason: str = "scheduled") -> QuantumSafeKey:
        """Rotate a specific key"""
        with self.key_rotation_duration.time():
            try:
                old_key = self.active_keys.get(key_id)
                if not old_key:
                    raise ValueError(f"Key not found: {key_id}")
                
                logger.info(f"Rotating key {key_id} - Reason: {reason}")
                
                # Generate new key of same type and level
                new_key = await self.generate_key(
                    key_type=old_key.key_type,
                    key_level=old_key.key_level,
                    algorithm=old_key.algorithm,
                    parent_key_id=old_key.key_id
                )
                
                # Mark old key as deactivated
                old_key.status = KeyStatus.DEACTIVATED
                old_key.metadata['rotated_by'] = new_key.key_id
                old_key.metadata['rotation_reason'] = reason
                old_key.metadata['rotation_time'] = datetime.utcnow().isoformat()
                
                # Update old key in store
                await self._store_key(old_key)
                
                # Activate new key
                await self.activate_key(new_key.key_id)
                
                # Update active keys map
                self.active_keys[new_key.key_id] = new_key
                
                # Log rotation
                self.key_rotation_counter.labels(
                    key_type=old_key.key_type.value,
                    status='success'
                ).inc()
                
                logger.info(f"Key rotation completed: {old_key.key_id} -> {new_key.key_id}")
                
                # Trigger dependent key rotation
                await self._rotate_dependent_keys(old_key.key_id, new_key.key_id)
                
                return new_key
                
            except Exception as e:
                logger.error(f"Key rotation failed for {key_id}: {e}")
                self.key_rotation_counter.labels(
                    key_type=old_key.key_type.value if old_key else 'unknown',
                    status='failure'
                ).inc()
                raise
    
    async def _rotate_dependent_keys(self, old_key_id: str, new_key_id: str):
        """Rotate keys that depend on the rotated key"""
        dependent_keys = [
            key for key in self.active_keys.values()
            if key.parent_key_id == old_key_id
        ]
        
        for dep_key in dependent_keys:
            try:
                await self.rotate_key(dep_key.key_id, reason="parent_key_rotated")
            except Exception as e:
                logger.error(f"Failed to rotate dependent key {dep_key.key_id}: {e}")
    
    async def activate_key(self, key_id: str):
        """Activate a pre-active key"""
        key = self.active_keys.get(key_id)
        if not key:
            raise ValueError(f"Key not found: {key_id}")
        
        if key.status != KeyStatus.PRE_ACTIVE:
            raise ValueError(f"Key {key_id} is not in pre-active state")
        
        key.status = KeyStatus.ACTIVE
        key.activated_at = datetime.utcnow()
        
        await self._store_key(key)
        logger.info(f"Key activated: {key_id}")
    
    async def revoke_key(self, key_id: str, reason: str = "security_incident"):
        """Revoke a key immediately"""
        key = self.active_keys.get(key_id)
        if not key:
            raise ValueError(f"Key not found: {key_id}")
        
        key.status = KeyStatus.COMPROMISED
        key.metadata['revocation_reason'] = reason
        key.metadata['revocation_time'] = datetime.utcnow().isoformat()
        
        # Remove from active keys
        del self.active_keys[key_id]
        self.active_keys_gauge.labels(key_level=key.key_level.value).dec()
        
        await self._store_key(key)
        
        # Generate incident report
        await self._generate_incident_report(key, reason)
        
        logger.warning(f"Key revoked: {key_id} - Reason: {reason}")
    
    async def _monitor_key_lifecycle(self):
        """Monitor and trigger key rotations"""
        while True:
            try:
                await self._check_key_expiry()
                await self._check_quantum_threat()
                await self._check_usage_limits()
                
                # Update metrics
                self._update_metrics()
                
            except Exception as e:
                logger.error(f"Key lifecycle monitoring error: {e}")
            
            await asyncio.sleep(300)  # Check every 5 minutes
    
    async def _check_key_expiry(self):
        """Check for keys nearing expiry"""
        now = datetime.utcnow()
        
        for key in list(self.active_keys.values()):
            if key.status != KeyStatus.ACTIVE:
                continue
            
            time_to_expiry = key.expires_at - now
            
            # Check if rotation needed
            rotation_schedule = key.rotation_schedule
            if not rotation_schedule:
                continue
            
            # Parse ISO duration to timedelta (simplified)
            interval_str = rotation_schedule.get('interval', 'P90D')
            warning_str = rotation_schedule.get('warning_period', 'P30D')
            
            interval = self._parse_iso_duration(interval_str)
            warning = self._parse_iso_duration(warning_str)
            
            # Trigger rotation if within warning period
            if time_to_expiry <= warning:
                await self.rotate_key(key.key_id, reason="approaching_expiry")
    
    def _parse_iso_duration(self, duration_str: str) -> timedelta:
        """Parse ISO 8601 duration string to timedelta"""
        # Simplified parser - in production use isodate library
        if duration_str.startswith('P'):
            days = 0
            hours = 0
            minutes = 0
            
            # Parse days
            if 'D' in duration_str:
                day_part = duration_str.split('P')[1].split('D')[0]
                days = int(day_part)
            
            # Parse time part
            if 'T' in duration_str:
                time_part = duration_str.split('T')[1]
                if 'H' in time_part:
                    hour_part = time_part.split('H')[0]
                    hours = int(hour_part)
                if 'M' in time_part:
                    min_part = time_part.split('M')[0]
                    minutes = int(min_part)
            
            return timedelta(days=days, hours=hours, minutes=minutes)
        
        return timedelta(days=90)  # Default
    
    async def _check_quantum_threat(self):
        """Check quantum computing threat level"""
        try:
            threat_level = await self._assess_quantum_threat()
            self.quantum_threat_level.set(threat_level)
            
            # If threat level high, trigger emergency rotation
            if threat_level >= 7:
                await self._emergency_rotation(threat_level)
                
        except Exception as e:
            logger.error(f"Quantum threat assessment failed: {e}")
    
    async def _assess_quantum_threat(self) -> int:
        """Assess current quantum computing threat level (1-10)"""
        # In production, this would integrate with threat intelligence feeds
        # For now, return a baseline
        return 3
    
    async def _emergency_rotation(self, threat_level: int):
        """Perform emergency key rotation"""
        logger.critical(f"EMERGENCY: Quantum threat level {threat_level} detected")
        
        # Rotate all operational and ephemeral keys
        for key in list(self.active_keys.values()):
            if key.key_level in [KeyLevel.OPERATIONAL, KeyLevel.EPHEMERAL]:
                try:
                    await self.rotate_key(key.key_id, reason="quantum_threat")
                except Exception as e:
                    logger.error(f"Emergency rotation failed for {key.key_id}: {e}")
    
    async def _check_usage_limits(self):
        """Check key usage limits"""
        for key in self.active_keys.values():
            if key.status != KeyStatus.ACTIVE:
                continue
            
            # Check usage count
            max_usage = 10000  # Configurable
            if key.usage_count >= max_usage:
                await self.rotate_key(key.key_id, reason="usage_limit_exceeded")
    
    def _update_metrics(self):
        """Update Prometheus metrics"""
        # Count active keys by level
        counts = {}
        for key in self.active_keys.values():
            if key.status == KeyStatus.ACTIVE:
                counts[key.key_level.value] = counts.get(key.key_level.value, 0) + 1
        
        # Update gauge values
        for level, count in counts.items():
            self.active_keys_gauge.labels(key_level=level).set(count)
    
    async def _store_key(self, key: QuantumSafeKey):
        """Store key in encrypted format"""
        try:
            # Serialize key data
            key_data = key.to_dict()
            serialized = msgpack.packb(key_data, use_bin_type=True)
            
            # Encrypt key data
            encrypted = await self._encrypt_key_data(serialized)
            
            # Write to file
            key_file = self.key_store_path / f"{key.key_id}.key"
            async with aiofiles.open(key_file, 'wb') as f:
                await f.write(encrypted)
            
            # Store in Redis if available
            if self.redis_client:
                await self.redis_client.set(
                    f"key:{key.key_id}",
                    encrypted,
                    ex=86400  # 24 hour TTL
                )
            
        except Exception as e:
            logger.error(f"Failed to store key {key.key_id}: {e}")
            raise
    
    async def _encrypt_key_data(self, data: bytes) -> bytes:
        """Encrypt key data with master key"""
        # In production, use HSM or KMS
        # For this example, use a derived key
        
        # Derive encryption key from master secret
        master_secret = os.environ.get('EIDOLON_MASTER_SECRET', 'default_master_secret')
        salt = b'eidolon_key_store'
        
        kdf = HKDF(
            algorithm=hashes.SHA512(),
            length=32,
            salt=salt,
            info=b'key_encryption'
        )
        
        encryption_key = kdf.derive(master_secret.encode())
        
        # Encrypt with AES-GCM
        cipher = AESGCM(encryption_key)
        nonce = secrets.token_bytes(12)
        encrypted = cipher.encrypt(nonce, data, None)
        
        return nonce + encrypted
    
    async def _decrypt_key_data(self, encrypted_data: bytes) -> Dict:
        """Decrypt key data"""
        try:
            # Extract nonce and ciphertext
            nonce = encrypted_data[:12]
            ciphertext = encrypted_data[12:]
            
            # Derive decryption key
            master_secret = os.environ.get('EIDOLON_MASTER_SECRET', 'default_master_secret')
            salt = b'eidolon_key_store'
            
            kdf = HKDF(
                algorithm=hashes.SHA512(),
                length=32,
                salt=salt,
                info=b'key_encryption'
            )
            
            decryption_key = kdf.derive(master_secret.encode())
            
            # Decrypt
            cipher = AESGCM(decryption_key)
            decrypted = cipher.decrypt(nonce, ciphertext, None)
            
            # Deserialize
            return msgpack.unpackb(decrypted, raw=False)
            
        except Exception as e:
            logger.error(f"Failed to decrypt key data: {e}")
            raise
    
    async def _generate_incident_report(self, key: QuantumSafeKey, reason: str):
        """Generate security incident report"""
        report = {
            "incident_id": str(uuid.uuid4()),
            "timestamp": datetime.utcnow().isoformat(),
            "key_id": key.key_id,
            "key_level": key.key_level.value,
            "key_type": key.key_type.value,
            "reason": reason,
            "action_taken": "key_revoked",
            "severity": "critical",
            "affected_systems": await self._get_affected_systems(key.key_id),
            "forensic_data": {
                "last_used": key.last_used.isoformat() if key.last_used else None,
                "usage_count": key.usage_count,
                "created_at": key.created_at.isoformat(),
                "activated_at": key.activated_at.isoformat() if key.activated_at else None
            }
        }
        
        # Store incident report
        incident_file = self.key_store_path / f"incident_{report['incident_id']}.json"
        async with aiofiles.open(incident_file, 'w') as f:
            await f.write(json.dumps(report, indent=2))
        
        # Notify security team
        await self._notify_security_team(report)
    
    async def _get_affected_systems(self, key_id: str) -> List[str]:
        """Get systems affected by key revocation"""
        # In production, query service registry
        return ["biometric_processor", "session_manager", "audit_logger"]
    
    async def _notify_security_team(self, report: Dict):
        """Notify security team of incident"""
        # In production, integrate with PagerDuty, Slack, etc.
        logger.critical(f"SECURITY INCIDENT: {json.dumps(report, indent=2)}")
    
    async def get_key(self, key_id: str) -> Optional[QuantumSafeKey]:
        """Retrieve a key by ID"""
        key = self.active_keys.get(key_id)
        if key and key.status == KeyStatus.ACTIVE:
            # Update usage stats
            key.usage_count += 1
            key.last_used = datetime.utcnow()
            await self._store_key(key)
            return key
        return None
    
    async def list_keys(self, filter_level: KeyLevel = None) -> List[QuantumSafeKey]:
        """List all keys, optionally filtered by level"""
        keys = list(self.active_keys.values())
        
        if filter_level:
            keys = [k for k in keys if k.key_level == filter_level]
        
        return sorted(keys, key=lambda k: k.created_at, reverse=True)
    
    async def cleanup_old_keys(self):
        """Clean up deactivated and expired keys"""
        cutoff_date = datetime.utcnow() - timedelta(days=90)
        
        for key in list(self.active_keys.values()):
            if (key.status in [KeyStatus.DEACTIVATED, KeyStatus.COMPROMISED] and
                key.expires_at < cutoff_date):
                
                # Permanently delete
                await self._destroy_key(key.key_id)
    
    async def _destroy_key(self, key_id: str):
        """Permanently destroy a key"""
        try:
            # Delete from memory
            if key_id in self.active_keys:
                key = self.active_keys[key_id]
                self.active_keys_gauge.labels(key_level=key.key_level.value).dec()
                del self.active_keys[key_id]
            
            # Delete from disk
            key_file = self.key_store_path / f"{key_id}.key"
            if key_file.exists():
                # Secure delete (overwrite before deletion)
                key_file.write_bytes(b'\x00' * 1024)  # Overwrite with zeros
                key_file.unlink()
            
            # Delete from Redis
            if self.redis_client:
                await self.redis_client.delete(f"key:{key_id}")
            
            logger.info(f"Key destroyed: {key_id}")
            
        except Exception as e:
            logger.error(f"Failed to destroy key {key_id}: {e}")
    
    async def backup_keys(self, backup_location: Path):
        """Create encrypted backup of all keys"""
        backup_location.mkdir(parents=True, exist_ok=True)
        
        backup_data = {
            "timestamp": datetime.utcnow().isoformat(),
            "keys": []
        }
        
        for key in self.active_keys.values():
            backup_data["keys"].append(key.to_dict())
        
        # Encrypt backup
        backup_bytes = msgpack.packb(backup_data, use_bin_type=True)
        encrypted_backup = await self._encrypt_backup(backup_bytes)
        
        # Write backup
        backup_file = backup_location / f"key_backup_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.enc"
        async with aiofiles.open(backup_file, 'wb') as f:
            await f.write(encrypted_backup)
        
        logger.info(f"Key backup created: {backup_file}")
        return backup_file
    
    async def _encrypt_backup(self, data: bytes) -> bytes:
        """Encrypt backup with separate backup key"""
        backup_key = os.environ.get('EIDOLON_BACKUP_KEY', 'default_backup_key')
        
        kdf = HKDF(
            algorithm=hashes.SHA512(),
            length=32,
            salt=b'eidolon_backup',
            info=b'backup_encryption'
        )
        
        encryption_key = kdf.derive(backup_key.encode())
        
        cipher = AESGCM(encryption_key)
        nonce = secrets.token_bytes(12)
        encrypted = cipher.encrypt(nonce, data, None)
        
        return nonce + encrypted
    
    async def shutdown(self):
        """Graceful shutdown"""
        logger.info("Shutting down Key Rotation Manager")
        
        # Cleanup
        await self.cleanup_old_keys()
        
        # Close Redis connection
        if self.redis_client:
            await self.redis_client.close()
        
        logger.info("Key Rotation Manager shutdown complete")

# CLI Interface
async def main():
    """Main CLI entry point"""
    import argparse
    
    parser = argparse.ArgumentParser(description="EIDOLON Quantum-Safe Key Manager")
    parser.add_argument("--config", default="key-rotation-schedule.json",
                       help="Path to configuration file")
    parser.add_argument("--redis", help="Redis URL for caching")
    parser.add_argument("--action", choices=["rotate", "list", "generate", "revoke", "backup"],
                       default="list", help="Action to perform")
    parser.add_argument("--key-id", help="Key ID for rotation/revocation")
    parser.add_argument("--key-level", choices=["root_master", "domain_master", "operational", "ephemeral"],
                       help="Key level for generation")
    parser.add_argument("--algorithm", default="kyber-1024",
                       help="Algorithm for key generation")
    
    args = parser.parse_args()
    
    # Initialize manager
    manager = KeyRotationManager(args.config, args.redis)
    await manager.initialize()
    
    try:
        if args.action == "rotate":
            if not args.key_id:
                print("Error: --key-id required for rotation")
                return
            
            new_key = await manager.rotate_key(args.key_id, "manual_rotation")
            print(f"Key rotated: {new_key.key_id}")
            
        elif args.action == "generate":
            if not args.key_level:
                print("Error: --key-level required for generation")
                return
            
            key_level = KeyLevel(args.key_level)
            key_type = KeyType.POST_QUANTUM if "kyber" in args.algorithm or "dilithium" in args.algorithm else KeyType.ASYMMETRIC
            
            new_key = await manager.generate_key(
                key_type=key_type,
                key_level=key_level,
                algorithm=args.algorithm
            )
            print(f"Key generated: {new_key.key_id}")
            
        elif args.action == "revoke":
            if not args.key_id:
                print("Error: --key-id required for revocation")
                return
            
            await manager.revoke_key(args.key_id, "manual_revocation")
            print(f"Key revoked: {args.key_id}")
            
        elif args.action == "backup":
            backup_dir = Path("./key_backups")
            backup_file = await manager.backup_keys(backup_dir)
            print(f"Backup created: {backup_file}")
            
        else:  # list
            keys = await manager.list_keys()
            print(f"\nActive Keys ({len(keys)}):")
            print("-" * 80)
            for key in keys:
                print(f"ID: {key.key_id}")
                print(f"  Type: {key.key_type.value}")
                print(f"  Level: {key.key_level.value}")
                print(f"  Algorithm: {key.algorithm}")
                print(f"  Status: {key.status.value}")
                print(f"  Created: {key.created_at}")
                print(f"  Expires: {key.expires_at}")
                print(f"  Usage: {key.usage_count}")
                print()
    
    finally:
        await manager.shutdown()

if __name__ == "__main__":
    asyncio.run(main())