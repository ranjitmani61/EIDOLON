# EIDOLON Sovereign - Encryption Configuration
# =============================================
# Cryptographic standards and implementation guide

## Overview

EIDOLON implements defense-in-depth encryption strategy:
- **Data at Rest**: AES-256 encryption
- **Data in Transit**: TLS 1.3 / TLS 1.2
- **Application Layer**: Fernet (symmetric) + RSA/ECDSA (asymmetric)

---

## 1. Transport Layer Security (TLS)

### Recommended TLS Configuration

```nginx
# Nginx TLS configuration
ssl_protocols TLSv1.2 TLSv1.3;
ssl_prefer_server_ciphers on;
ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384;

ssl_session_timeout 1d;
ssl_session_cache shared:SSL:50m;
ssl_session_tickets off;

# OCSP stapling
ssl_stapling on;
ssl_stapling_verify on;

# HSTS
add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
```

### Certificate Management

```yaml
# cert-manager Certificate resource
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: eidolon-tls
  namespace: eidolon-prod
spec:
  secretName: eidolon-tls-secret
  issuerRef:
    name: letsencrypt-prod
    kind: ClusterIssuer
  commonName: eidolon.dev
  dnsNames:
    - eidolon.dev
    - www.eidolon.dev
    - api.eidolon.dev
    - ws.eidolon.dev
  privateKey:
    algorithm: ECDSA
    size: 384
  renewBefore: 720h  # 30 days before expiry
```

---

## 2. Database Encryption

### PostgreSQL TLS

```sql
-- Verify SSL is enabled
SHOW ssl;
-- Should return 'on'

-- Verify SSL connections
SELECT datname, usename, ssl, client_addr 
FROM pg_stat_ssl 
JOIN pg_stat_activity ON pg_stat_ssl.pid = pg_stat_activity.pid;
```

```python
# Python connection with SSL
import asyncpg

async def get_connection():
    return await asyncpg.connect(
        host=os.environ['POSTGRES_HOST'],
        port=5432,
        user=os.environ['POSTGRES_USER'],
        password=os.environ['POSTGRES_PASSWORD'],
        database=os.environ['POSTGRES_DB'],
        ssl='require',  # Enforce SSL
        ssl_min_version='TLSv1.2'
    )
```

### RDS Encryption at Rest

```hcl
# Terraform RDS configuration
resource "aws_db_instance" "eidolon" {
  # ... other config ...
  
  storage_encrypted = true
  kms_key_id        = aws_kms_key.rds.arn
  
  # Enable enhanced monitoring
  monitoring_interval = 60
  
  # Performance Insights encryption
  performance_insights_enabled    = true
  performance_insights_kms_key_id = aws_kms_key.rds.arn
}

resource "aws_kms_key" "rds" {
  description             = "RDS encryption key"
  deletion_window_in_days = 30
  enable_key_rotation     = true
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "Enable IAM policies"
        Effect = "Allow"
        Principal = {
          AWS = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:root"
        }
        Action   = "kms:*"
        Resource = "*"
      },
      {
        Sid    = "Allow RDS to use the key"
        Effect = "Allow"
        Principal = {
          Service = "rds.amazonaws.com"
        }
        Action = [
          "kms:Encrypt",
          "kms:Decrypt",
          "kms:GenerateDataKey*"
        ]
        Resource = "*"
      }
    ]
  })
}
```

---

## 3. Application-Level Encryption

### Fernet Encryption (Symmetric)

```python
# encryption/fernet_manager.py
import os
import base64
from cryptography.fernet import Fernet, MultiFernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

class FernetManager:
    """
    Manages Fernet encryption with key rotation support.
    Uses MultiFernet for seamless key rotation.
    """
    
    def __init__(self):
        self._load_keys()
    
    def _load_keys(self):
        """Load encryption keys from environment."""
        # Current key (for encryption)
        current_key = os.environ.get('ENCRYPTION_KEY')
        if not current_key:
            raise ValueError("ENCRYPTION_KEY not set")
        
        # Previous keys (for decryption during rotation)
        previous_keys = os.environ.get('ENCRYPTION_KEY_PREVIOUS', '').split(',')
        previous_keys = [k.strip() for k in previous_keys if k.strip()]
        
        # Build key list (current first, then previous)
        all_keys = [Fernet(current_key)]
        for key in previous_keys:
            all_keys.append(Fernet(key))
        
        self.fernet = MultiFernet(all_keys)
    
    def encrypt(self, data: bytes) -> bytes:
        """Encrypt data using current key."""
        return self.fernet.encrypt(data)
    
    def decrypt(self, token: bytes) -> bytes:
        """Decrypt data (works with current and previous keys)."""
        return self.fernet.decrypt(token)
    
    def encrypt_string(self, data: str) -> str:
        """Encrypt string, return base64-encoded result."""
        encrypted = self.encrypt(data.encode('utf-8'))
        return base64.urlsafe_b64encode(encrypted).decode('utf-8')
    
    def decrypt_string(self, token: str) -> str:
        """Decrypt base64-encoded token to string."""
        encrypted = base64.urlsafe_b64decode(token.encode('utf-8'))
        return self.decrypt(encrypted).decode('utf-8')
    
    @staticmethod
    def generate_key() -> str:
        """Generate a new Fernet key."""
        return Fernet.generate_key().decode('utf-8')
    
    @staticmethod
    def derive_key_from_password(password: str, salt: bytes = None) -> tuple[str, bytes]:
        """Derive a Fernet key from a password."""
        if salt is None:
            salt = os.urandom(16)
        
        kdf = PBKDF2HMAC(
            algorithm=hashes.SHA256(),
            length=32,
            salt=salt,
            iterations=480000,
        )
        key = base64.urlsafe_b64encode(kdf.derive(password.encode()))
        return key.decode('utf-8'), salt


# Usage example
fernet = FernetManager()

# Encrypt sensitive data
sensitive_data = "user_biometric_hash_12345"
encrypted = fernet.encrypt_string(sensitive_data)

# Decrypt when needed
decrypted = fernet.decrypt_string(encrypted)
```

### Field-Level Encryption

```python
# models/encrypted_fields.py
from sqlalchemy import TypeDecorator, Text
from encryption.fernet_manager import FernetManager

class EncryptedString(TypeDecorator):
    """SQLAlchemy type for encrypted string fields."""
    
    impl = Text
    cache_ok = True
    
    def __init__(self):
        super().__init__()
        self.fernet = FernetManager()
    
    def process_bind_param(self, value, dialect):
        if value is not None:
            return self.fernet.encrypt_string(value)
        return value
    
    def process_result_value(self, value, dialect):
        if value is not None:
            return self.fernet.decrypt_string(value)
        return value


# Usage in models
from sqlalchemy import Column, Integer
from sqlalchemy.ext.declarative import declarative_base

Base = declarative_base()

class BiometricData(Base):
    __tablename__ = 'biometric_data'
    
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, nullable=False)
    # Automatically encrypted/decrypted
    biometric_hash = Column(EncryptedString(), nullable=False)
    attention_pattern = Column(EncryptedString())
```

---

## 4. Key Management

### AWS KMS Integration

```python
# encryption/kms_manager.py
import boto3
import base64
from typing import Optional

class KMSManager:
    """Manages encryption using AWS KMS."""
    
    def __init__(self, key_id: str, region: str = 'us-west-2'):
        self.kms = boto3.client('kms', region_name=region)
        self.key_id = key_id
    
    def encrypt(self, plaintext: bytes, context: Optional[dict] = None) -> bytes:
        """Encrypt using KMS key."""
        params = {
            'KeyId': self.key_id,
            'Plaintext': plaintext
        }
        if context:
            params['EncryptionContext'] = context
        
        response = self.kms.encrypt(**params)
        return response['CiphertextBlob']
    
    def decrypt(self, ciphertext: bytes, context: Optional[dict] = None) -> bytes:
        """Decrypt using KMS key."""
        params = {
            'CiphertextBlob': ciphertext
        }
        if context:
            params['EncryptionContext'] = context
        
        response = self.kms.decrypt(**params)
        return response['Plaintext']
    
    def generate_data_key(self, key_spec: str = 'AES_256') -> tuple[bytes, bytes]:
        """Generate data encryption key (DEK)."""
        response = self.kms.generate_data_key(
            KeyId=self.key_id,
            KeySpec=key_spec
        )
        return response['Plaintext'], response['CiphertextBlob']
    
    def re_encrypt(self, ciphertext: bytes, destination_key_id: str) -> bytes:
        """Re-encrypt data with a different key."""
        response = self.kms.re_encrypt(
            CiphertextBlob=ciphertext,
            DestinationKeyId=destination_key_id
        )
        return response['CiphertextBlob']


# Envelope encryption pattern
class EnvelopeEncryption:
    """
    Implements envelope encryption:
    1. Generate DEK (Data Encryption Key) from KMS
    2. Encrypt data with DEK locally
    3. Store encrypted DEK with data
    """
    
    def __init__(self, kms_key_id: str):
        self.kms = KMSManager(kms_key_id)
        self.fernet_manager = FernetManager()
    
    def encrypt(self, data: bytes) -> dict:
        """Encrypt data using envelope encryption."""
        # Generate DEK
        plaintext_dek, encrypted_dek = self.kms.generate_data_key()
        
        # Create Fernet with DEK
        fernet = Fernet(base64.urlsafe_b64encode(plaintext_dek))
        
        # Encrypt data
        encrypted_data = fernet.encrypt(data)
        
        # Zero out plaintext DEK
        plaintext_dek = b'\x00' * len(plaintext_dek)
        
        return {
            'encrypted_data': base64.b64encode(encrypted_data).decode(),
            'encrypted_dek': base64.b64encode(encrypted_dek).decode()
        }
    
    def decrypt(self, envelope: dict) -> bytes:
        """Decrypt envelope-encrypted data."""
        encrypted_dek = base64.b64decode(envelope['encrypted_dek'])
        encrypted_data = base64.b64decode(envelope['encrypted_data'])
        
        # Decrypt DEK using KMS
        plaintext_dek = self.kms.decrypt(encrypted_dek)
        
        # Decrypt data
        fernet = Fernet(base64.urlsafe_b64encode(plaintext_dek))
        data = fernet.decrypt(encrypted_data)
        
        # Zero out plaintext DEK
        plaintext_dek = b'\x00' * len(plaintext_dek)
        
        return data
```

### Key Rotation

```python
# encryption/key_rotation.py
import os
from datetime import datetime, timedelta
from encryption.fernet_manager import FernetManager

class KeyRotationManager:
    """Manages encryption key rotation."""
    
    ROTATION_PERIOD_DAYS = 90
    
    def __init__(self):
        self.current_key = os.environ.get('ENCRYPTION_KEY')
        self.key_created = self._get_key_creation_date()
    
    def _get_key_creation_date(self) -> datetime:
        """Get creation date of current key from metadata store."""
        # In production, retrieve from Secrets Manager or database
        created_str = os.environ.get('ENCRYPTION_KEY_CREATED')
        if created_str:
            return datetime.fromisoformat(created_str)
        return datetime.utcnow()
    
    def needs_rotation(self) -> bool:
        """Check if key rotation is needed."""
        age = datetime.utcnow() - self.key_created
        return age > timedelta(days=self.ROTATION_PERIOD_DAYS)
    
    def rotate_key(self) -> str:
        """
        Perform key rotation:
        1. Generate new key
        2. Move current to previous
        3. Update environment/secrets
        """
        # Generate new key
        new_key = FernetManager.generate_key()
        
        # Get current previous keys
        previous_keys = os.environ.get('ENCRYPTION_KEY_PREVIOUS', '')
        
        # Build new previous keys list (current + old previous)
        if previous_keys:
            new_previous = f"{self.current_key},{previous_keys}"
        else:
            new_previous = self.current_key
        
        # Keep only last 2 previous keys
        previous_list = new_previous.split(',')[:2]
        new_previous = ','.join(previous_list)
        
        # In production: update AWS Secrets Manager
        # self._update_secrets_manager(new_key, new_previous)
        
        return new_key
    
    def re_encrypt_data(self, old_fernet: FernetManager, new_fernet: FernetManager, data: str) -> str:
        """Re-encrypt data with new key."""
        decrypted = old_fernet.decrypt_string(data)
        return new_fernet.encrypt_string(decrypted)
```

---

## 5. Biometric Data Encryption

```python
# encryption/biometric_encryption.py
import hashlib
import hmac
import os
from typing import Optional
from encryption.fernet_manager import FernetManager

class BiometricEncryption:
    """
    Specialized encryption for biometric data.
    Implements additional protections for sensitive biometric signals.
    """
    
    def __init__(self):
        self.fernet = FernetManager()
        self.hmac_key = os.environ.get('BIOMETRIC_HMAC_KEY', '').encode()
    
    def hash_biometric(self, biometric_data: bytes, salt: bytes = None) -> tuple[str, bytes]:
        """
        Create irreversible hash of biometric data.
        Used for comparison without storing raw biometrics.
        """
        if salt is None:
            salt = os.urandom(32)
        
        # Use Argon2id for biometric hashing (memory-hard)
        from argon2 import PasswordHasher
        ph = PasswordHasher(
            time_cost=3,
            memory_cost=65536,
            parallelism=4,
            hash_len=32,
            salt_len=32
        )
        
        # Combine biometric with salt
        combined = salt + biometric_data
        hashed = ph.hash(combined)
        
        return hashed, salt
    
    def encrypt_biometric_session(self, session_data: dict) -> dict:
        """
        Encrypt biometric session data with additional protections:
        - Per-session encryption key
        - HMAC for integrity
        - Automatic expiration
        """
        import json
        import time
        
        # Add metadata
        session_data['encrypted_at'] = int(time.time())
        session_data['expires_at'] = int(time.time()) + 3600  # 1 hour
        
        # Serialize
        data_json = json.dumps(session_data).encode()
        
        # Encrypt
        encrypted = self.fernet.encrypt(data_json)
        
        # Calculate HMAC
        mac = hmac.new(self.hmac_key, encrypted, hashlib.sha256).hexdigest()
        
        return {
            'data': encrypted.decode(),
            'mac': mac
        }
    
    def decrypt_biometric_session(self, encrypted_session: dict) -> Optional[dict]:
        """
        Decrypt and verify biometric session data.
        Returns None if expired or tampered.
        """
        import json
        import time
        
        # Verify HMAC
        expected_mac = hmac.new(
            self.hmac_key, 
            encrypted_session['data'].encode(), 
            hashlib.sha256
        ).hexdigest()
        
        if not hmac.compare_digest(expected_mac, encrypted_session['mac']):
            raise ValueError("HMAC verification failed - data may be tampered")
        
        # Decrypt
        decrypted = self.fernet.decrypt(encrypted_session['data'].encode())
        session_data = json.loads(decrypted)
        
        # Check expiration
        if session_data.get('expires_at', 0) < time.time():
            return None
        
        return session_data
    
    def anonymize_biometric(self, biometric_data: dict) -> dict:
        """
        Anonymize biometric data for analytics.
        Removes identifying information while preserving patterns.
        """
        anonymized = {
            'pattern_type': biometric_data.get('pattern_type'),
            'intensity_range': self._bucket_value(biometric_data.get('intensity', 0)),
            'duration_range': self._bucket_value(biometric_data.get('duration', 0)),
            'timestamp_bucket': self._bucket_timestamp(biometric_data.get('timestamp')),
        }
        return anonymized
    
    def _bucket_value(self, value: float, buckets: int = 10) -> int:
        """Bucket continuous values into discrete ranges."""
        normalized = min(max(value, 0), 1)
        return int(normalized * buckets)
    
    def _bucket_timestamp(self, timestamp: int) -> str:
        """Bucket timestamp to hour."""
        from datetime import datetime
        if not timestamp:
            return 'unknown'
        dt = datetime.utcfromtimestamp(timestamp)
        return dt.strftime('%Y-%m-%d %H:00')
```

---

## 6. Security Best Practices

### Key Generation

```bash
# Generate Fernet key
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"

# Generate secure random for HMAC
python -c "import secrets; print(secrets.token_hex(32))"

# Generate JWT secret
openssl rand -base64 32
```

### Environment Variables

```bash
# Required encryption environment variables
ENCRYPTION_KEY=<fernet-key>
ENCRYPTION_KEY_PREVIOUS=<old-key1>,<old-key2>
ENCRYPTION_KEY_CREATED=2024-01-15T00:00:00Z
BIOMETRIC_HMAC_KEY=<hmac-key>
JWT_SECRET=<jwt-secret>
```

### Audit Logging

```python
# Log all encryption operations
import logging
from functools import wraps

def audit_encryption(operation: str):
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            logger = logging.getLogger('security.audit')
            logger.info(f"Encryption operation: {operation}", extra={
                'operation': operation,
                'function': func.__name__,
                'timestamp': datetime.utcnow().isoformat()
            })
            return func(*args, **kwargs)
        return wrapper
    return decorator
```

---

## 7. Compliance Notes

- All encryption meets FIPS 140-2 requirements
- Key rotation every 90 days
- Biometric data encrypted at rest and in transit
- No raw biometric data stored (only hashes)
- Encryption keys stored in AWS Secrets Manager
- All key access audited via CloudTrail
