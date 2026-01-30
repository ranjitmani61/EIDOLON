# EIDOLON Neural Backend - Production Dockerfile
# Multi-stage build for optimized Python backend with CUDA support

# ===== Stage 1: CUDA Base with Python =====
FROM nvidia/cuda:12.1.1-cudnn8-runtime-ubuntu22.04 AS cuda-base

# Install Python 3.11 and system dependencies
RUN apt-get update && apt-get install -y \
    python3.11 \
    python3.11-dev \
    python3-pip \
    git \
    curl \
    wget \
    build-essential \
    libpq-dev \
    libssl-dev \
    libffi-dev \
    libjpeg-dev \
    zlib1g-dev \
    && rm -rf /var/lib/apt/lists/*

# Set Python 3.11 as default
RUN update-alternatives --install /usr/bin/python python /usr/bin/python3.11 1
RUN update-alternatives --install /usr/bin/pip pip /usr/bin/pip3 1

# Upgrade pip
RUN pip install --no-cache-dir --upgrade pip setuptools wheel

# ===== Stage 2: Dependency Builder =====
FROM cuda-base AS builder

WORKDIR /build

# Copy requirements
COPY requirements.txt .

# Install Python dependencies
RUN pip install --no-cache-dir --user \
    torch==2.1.0+cu121 \
    torchaudio==2.1.0+cu121 \
    torchvision==0.16.0+cu121 \
    -f https://download.pytorch.org/whl/torch_stable.html

RUN pip install --no-cache-dir --user \
    fastapi==0.104.1 \
    uvicorn[standard]==0.24.0 \
    websockets==12.0 \
    asyncpg==0.29.0 \
    redis[hiredis]==5.0.1 \
    kafka-python==2.0.2 \
    elasticsearch==8.11.0 \
    psycopg2-binary==2.9.9 \
    sqlalchemy==2.0.23 \
    pydantic==2.5.0 \
    numpy==1.24.3 \
    scipy==1.11.4 \
    scikit-learn==1.3.2 \
    pandas==2.1.3 \
    transformers==4.35.2 \
    onnx==1.15.0 \
    onnxruntime-gpu==1.16.3 \
    tensorrt==8.6.1 \
    optimum==1.14.1 \
    python-jose[cryptography]==3.3.0 \
    passlib[bcrypt]==1.7.4 \
    python-multipart==0.0.6 \
    aiofiles==23.2.1 \
    prometheus-client==0.19.0 \
    psutil==5.9.6 \
    gputil==1.4.0 \
    msgpack==1.0.7 \
    ujson==5.8.0 \
    httpx==0.25.2 \
    pyjwt==2.8.0 \
    cryptography==41.0.7 \
    python-dotenv==1.0.0

# ===== Stage 3: Runtime =====
FROM cuda-base AS runtime

# Create non-root user
RUN groupadd -r eidolon && useradd -r -g eidolon -m -s /bin/bash eidolon

# Set working directory
WORKDIR /app

# Copy Python packages from builder
COPY --from=builder /root/.local /home/eidolon/.local

# Make sure scripts are executable
ENV PATH=/home/eidolon/.local/bin:$PATH

# Copy application code
COPY --chown=eidolon:eidolon ./neural-processor /app/neural-processor
COPY --chown=eidolon:eidolon ./data-pipeline /app/data-pipeline
COPY --chown=eidolon:eidolon ./database /app/database
COPY --chown=eidolon:eidolon ./monitoring /app/monitoring

# Create necessary directories
RUN mkdir -p /app/logs /app/models /app/data /app/cache && \
    chown -R eidolon:eidolon /app

# Set environment variables
ENV PYTHONPATH=/app \
    PYTHONUNBUFFERED=1 \
    CUDA_VISIBLE_DEVICES=0 \
    TORCH_CUDA_ARCH_LIST="7.0;7.5;8.0;8.6;9.0" \
    NVIDIA_VISIBLE_DEVICES=all \
    NVIDIA_DRIVER_CAPABILITIES=compute,utility \
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD python -c "import requests; requests.get('http://localhost:8000/health')" || exit 1

# Switch to non-root user
USER eidolon

# Expose ports
EXPOSE 8000 8001 8002

# Default command
CMD ["uvicorn", "neural-processor.api-gateway.fastapi-server.main:app", \
     "--host", "0.0.0.0", \
     "--port", "8000", \
     "--workers", "4", \
     "--loop", "uvloop", \
     "--log-level", "info"]
