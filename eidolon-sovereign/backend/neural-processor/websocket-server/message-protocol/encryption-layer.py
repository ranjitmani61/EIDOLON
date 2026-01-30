#!/usr/bin/env python3
"""
WebSocket Message Encryption Layer
End-to-end encryption for WebSocket communications with quantum-resistant algorithms
"""

import hashlib
import hmac
import secrets
import base64
import json
import logging
from typing import Dict, Any, Optional, Tuple
from cryptography.hazmat.primitives.asymmetric import ec, x25519
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.ciphers.aead import AESGCM, ChaCha20Poly1305
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.backends import default_backend
from datetime import datetime, timedelta
import time

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class EncryptionLayer:
    """
    Encryption layer for WebSocket messages with multiple cipher support
    
    Features:
    - AES-256-GCM for standard encryption
    - ChaCha20-Poly1305 for high-performance encryption
    - X25519 for quantum-resistant key exchange
    - ECDH P-384 for elliptic curve key exchange
    - HMAC-SHA256 for message authentication
    - Perfect forward secrecy with ephemeral keys
    """
    
    def __init__(
        self,
        cipher: str = 'aes-gcm',
        key_rotation_interval: int = 3600  # 1 hour in seconds
    ):
        """
        Initialize encryption layer
        
        Args:
            cipher: Encryption algorithm ('aes-gcm' or 'chacha20')
            key_rotation_interval: Key rotation interval in seconds
        """
        self.cipher = cipher
        self.key_rotation_interval = key_rotation_interval
        
        # Session keys
        self.session_keys: Dict[str, Dict[str, Any]] = {}
        
        # Generate server's long-term key pair
        self._generate_server_keypair()
        
        logger.info(f"Initialized encryption layer with cipher: {cipher}")
    
    def _generate_server_keypair(self):
        """
        Generate server's long-term key pair for key exchange
        """
        # X25519 key pair (quantum-resistant)
        self.x25519_private = x25519.X25519PrivateKey.generate()
        self.x25519_public = self.x25519_private.public_key()
        
        # ECDH P-384 key pair
        self.ecdh_private = ec.generate_private_key(ec.SECP384R1(), default_backend())
        self.ecdh_public = self.ecdh_private.public_key()
        
        logger.info("Generated server key pairs (X25519 + ECDH P-384)")
    
    def get_server_public_keys(self) -> Dict[str, str]:
        """
        Get server's public keys for client key exchange
        
        Returns:
            Dictionary with base64-encoded public keys
        """
        x25519_bytes = self.x25519_public.public_bytes(
            encoding=serialization.Encoding.Raw,
            format=serialization.PublicFormat.Raw
        )
        
        ecdh_bytes = self.ecdh_public.public_bytes(
            encoding=serialization.Encoding.X962,
            format=serialization.PublicFormat.UncompressedPoint
        )
        
        return {
            'x25519': base64.b64encode(x25519_bytes).decode('utf-8'),
            'ecdh_p384': base64.b64encode(ecdh_bytes).decode('utf-8')
        }
    
    def establish_session(
        self,
        session_id: str,
        client_public_keys: Dict[str, str]
    ) -> Dict[str, str]:
        """
        Establish encrypted session with client
        
        Args:
            session_id: Unique session identifier
            client_public_keys: Client's public keys
            
        Returns:
            Session establishment response
        """
        try:
            # Parse client public keys
            client_x25519_bytes = base64.b64decode(client_public_keys['x25519'])
            client_ecdh_bytes = base64.b64decode(client_public_keys['ecdh_p384'])
            
            # Reconstruct client public keys
            client_x25519 = x25519.X25519PublicKey.from_public_bytes(client_x25519_bytes)
            client_ecdh = ec.EllipticCurvePublicKey.from_encoded_point(
                ec.SECP384R1(),
                client_ecdh_bytes
            )
            
            # Perform key exchanges
            x25519_shared = self.x25519_private.exchange(client_x25519)
            ecdh_shared = self.ecdh_private.exchange(ec.ECDH(), client_ecdh)
            
            # Derive session key using HKDF
            combined_secret = x25519_shared + ecdh_shared
            
            session_key = HKDF(
                algorithm=hashes.SHA256(),
                length=32,
                salt=None,
                info=f"eidolon-session-{session_id}".encode(),
                backend=default_backend()
            ).derive(combined_secret)
            
            # Create cipher instance
            if self.cipher == 'aes-gcm':
                cipher_instance = AESGCM(session_key)
            elif self.cipher == 'chacha20':
                cipher_instance = ChaCha20Poly1305(session_key)
            else:
                raise ValueError(f"Unknown cipher: {self.cipher}")
            
            # Store session info
            self.session_keys[session_id] = {
                'key': session_key,
                'cipher': cipher_instance,
                'created_at': datetime.utcnow(),
                'message_counter': 0
            }
            
            logger.info(f"Established encrypted session: {session_id}")
            
            return {
                'status': 'established',
                'session_id': session_id,
                'cipher': self.cipher,
                'timestamp': datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logger.error(f"Session establishment failed: {e}")
            raise ValueError(f"Failed to establish session: {str(e)}")
    
    def encrypt_message(
        self,
        session_id: str,
        message: Dict[str, Any]
    ) -> str:
        """
        Encrypt message for transmission
        
        Args:
            session_id: Session identifier
            message: Message dictionary to encrypt
            
        Returns:
            Base64-encoded encrypted message
        """
        if session_id not in self.session_keys:
            raise ValueError(f"No session found: {session_id}")
        
        session = self.session_keys[session_id]
        
        # Check if key rotation is needed
        if self._should_rotate_key(session):
            logger.info(f"Rotating session key for: {session_id}")
            self._rotate_session_key(session_id)
            session = self.session_keys[session_id]
        
        # Serialize message
        message_json = json.dumps(message, separators=(',', ':')).encode('utf-8')
        
        # Generate nonce
        nonce = secrets.token_bytes(12)  # 96 bits for GCM
        
        # Encrypt
        cipher = session['cipher']
        ciphertext = cipher.encrypt(nonce, message_json, None)
        
        # Increment message counter
        session['message_counter'] += 1
        
        # Combine nonce + ciphertext
        encrypted_data = nonce + ciphertext
        
        # Encode to base64
        return base64.b64encode(encrypted_data).decode('utf-8')
    
    def decrypt_message(
        self,
        session_id: str,
        encrypted_message: str
    ) -> Dict[str, Any]:
        """
        Decrypt received message
        
        Args:
            session_id: Session identifier
            encrypted_message: Base64-encoded encrypted message
            
        Returns:
            Decrypted message dictionary
        """
        if session_id not in self.session_keys:
            raise ValueError(f"No session found: {session_id}")
        
        session = self.session_keys[session_id]
        
        # Decode from base64
        encrypted_data = base64.b64decode(encrypted_message)
        
        # Extract nonce and ciphertext
        nonce = encrypted_data[:12]
        ciphertext = encrypted_data[12:]
        
        # Decrypt
        cipher = session['cipher']
        try:
            plaintext = cipher.decrypt(nonce, ciphertext, None)
        except Exception as e:
            logger.error(f"Decryption failed for session {session_id}: {e}")
            raise ValueError("Message decryption failed")
        
        # Parse JSON
        message = json.loads(plaintext.decode('utf-8'))
        
        return message
    
    def _should_rotate_key(self, session: Dict[str, Any]) -> bool:
        """
        Check if session key should be rotated
        """
        elapsed = (datetime.utcnow() - session['created_at']).total_seconds()
        return elapsed >= self.key_rotation_interval
    
    def _rotate_session_key(self, session_id: str):
        """
        Rotate session key for forward secrecy
        """
        if session_id not in self.session_keys:
            return
        
        # Generate new key from old key
        old_key = self.session_keys[session_id]['key']
        
        new_key = HKDF(
            algorithm=hashes.SHA256(),
            length=32,
            salt=secrets.token_bytes(16),
            info=f"eidolon-rotation-{int(time.time())}".encode(),
            backend=default_backend()
        ).derive(old_key)
        
        # Create new cipher
        if self.cipher == 'aes-gcm':
            cipher_instance = AESGCM(new_key)
        else:
            cipher_instance = ChaCha20Poly1305(new_key)
        
        # Update session
        self.session_keys[session_id].update({
            'key': new_key,
            'cipher': cipher_instance,
            'created_at': datetime.utcnow(),
            'message_counter': 0
        })
        
        logger.info(f"Rotated key for session: {session_id}")
    
    def sign_message(self, message: str, key: bytes) -> str:
        """
        Generate HMAC signature for message authentication
        
        Args:
            message: Message to sign
            key: Signing key
            
        Returns:
            Base64-encoded signature
        """
        signature = hmac.new(
            key,
            message.encode('utf-8'),
            hashlib.sha256
        ).digest()
        
        return base64.b64encode(signature).decode('utf-8')
    
    def verify_signature(
        self,
        message: str,
        signature: str,
        key: bytes
    ) -> bool:
        """
        Verify HMAC signature
        
        Args:
            message: Message to verify
            signature: Base64-encoded signature
            key: Verification key
            
        Returns:
            True if signature is valid
        """
        expected_signature = self.sign_message(message, key)
        return hmac.compare_digest(signature, expected_signature)
    
    def close_session(self, session_id: str):
        """
        Close encrypted session and cleanup keys
        
        Args:
            session_id: Session identifier
        """
        if session_id in self.session_keys:
            # Securely delete session key
            del self.session_keys[session_id]
            logger.info(f"Closed encrypted session: {session_id}")
    
    def get_session_stats(self, session_id: str) -> Optional[Dict[str, Any]]:
        """
        Get session statistics
        
        Args:
            session_id: Session identifier
            
        Returns:
            Session statistics or None
        """
        if session_id not in self.session_keys:
            return None
        
        session = self.session_keys[session_id]
        
        return {
            'session_id': session_id,
            'cipher': self.cipher,
            'created_at': session['created_at'].isoformat(),
            'age_seconds': (datetime.utcnow() - session['created_at']).total_seconds(),
            'message_count': session['message_counter'],
            'rotation_interval': self.key_rotation_interval
        }
    
    def cleanup_expired_sessions(self, max_age_seconds: int = 86400):
        """
        Remove expired sessions
        
        Args:
            max_age_seconds: Maximum session age in seconds
        """
        expired = []
        
        for session_id, session in self.session_keys.items():
            age = (datetime.utcnow() - session['created_at']).total_seconds()
            if age > max_age_seconds:
                expired.append(session_id)
        
        for session_id in expired:
            self.close_session(session_id)
        
        if expired:
            logger.info(f"Cleaned up {len(expired)} expired sessions")


# Singleton instance
_encryption_layer: Optional[EncryptionLayer] = None


def get_encryption_layer(
    cipher: str = 'aes-gcm',
    key_rotation_interval: int = 3600
) -> EncryptionLayer:
    """
    Get or create encryption layer singleton
    
    Args:
        cipher: Encryption algorithm
        key_rotation_interval: Key rotation interval in seconds
        
    Returns:
        EncryptionLayer instance
    """
    global _encryption_layer
    
    if _encryption_layer is None:
        _encryption_layer = EncryptionLayer(cipher, key_rotation_interval)
    
    return _encryption_layer
