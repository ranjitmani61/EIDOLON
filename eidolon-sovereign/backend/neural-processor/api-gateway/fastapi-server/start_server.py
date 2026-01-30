#!/usr/bin/env python
"""Start the EIDOLON API Gateway server"""
import os
import sys
from pathlib import Path

# Add current directory to Python path
current_dir = Path(__file__).parent
sys.path.insert(0, str(current_dir))

# Check Python version
python_version = sys.version_info
print(f"Python version: {python_version.major}.{python_version.minor}.{python_version.micro}")

# Set environment variables
os.environ.setdefault("PYTHONPATH", str(current_dir))
os.environ.setdefault("POSTGRES_HOST", "localhost")
os.environ.setdefault("POSTGRES_PORT", "5432")
os.environ.setdefault("POSTGRES_DB", "eidolon")
os.environ.setdefault("POSTGRES_USER", "eidolon_user")
os.environ.setdefault("POSTGRES_PASSWORD", "secure_password")
os.environ.setdefault("REDIS_HOST", "localhost")
os.environ.setdefault("REDIS_PORT", "6379")
os.environ.setdefault("REDIS_PASSWORD", "redis_password")
os.environ.setdefault("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092")
os.environ.setdefault("ELASTICSEARCH_HOST", "localhost")
os.environ.setdefault("ELASTICSEARCH_PORT", "9200")
os.environ.setdefault("JWT_SECRET", "dev_jwt_secret_key_change_in_production")
os.environ.setdefault("JWT_SECRET_KEY", "dev_jwt_secret_key_change_in_production")
os.environ.setdefault("REDIS_PASSWORD", "")  # Allow empty password for local dev

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=False,
        log_level="info"
    )
