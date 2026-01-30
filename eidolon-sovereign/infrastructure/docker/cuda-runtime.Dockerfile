# EIDOLON Sovereign - CUDA Runtime Dockerfile
# ============================================
# GPU-accelerated neural processing container with CUDA support
# 
# Build: docker build -f cuda-runtime.Dockerfile -t eidolon-cuda-runtime .
# Run: docker run --gpus all -p 8000:8000 eidolon-cuda-runtime

# Stage 1: Base CUDA image
FROM nvidia/cuda:12.1.1-cudnn8-runtime-ubuntu22.04 AS base

# Prevent interactive prompts
ENV DEBIAN_FRONTEND=noninteractive

# Install system dependencies
RUN apt-get update && apt-get install -y \
    python3.11 \
    python3.11-dev \
    python3.11-venv \
    python3-pip \
    curl \
    wget \
    git \
    build-essential \
    libpq-dev \
    libffi-dev \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Set Python 3.11 as default
RUN update-alternatives --install /usr/bin/python python /usr/bin/python3.11 1 \
    && update-alternatives --install /usr/bin/python3 python3 /usr/bin/python3.11 1

# Create non-root user
RUN groupadd -r eidolon && useradd -r -g eidolon eidolon

# Set working directory
WORKDIR /app

# Stage 2: Dependencies
FROM base AS dependencies

# Copy requirements first for caching
COPY requirements.txt .

# Upgrade pip and install dependencies
RUN pip install --no-cache-dir --upgrade pip setuptools wheel

# Install PyTorch with CUDA support
RUN pip install --no-cache-dir \
    torch==2.1.0+cu121 \
    torchvision==0.16.0+cu121 \
    torchaudio==2.1.0+cu121 \
    --index-url https://download.pytorch.org/whl/cu121

# Install other requirements
RUN pip install --no-cache-dir -r requirements.txt

# Install CUDA-specific Python packages
RUN pip install --no-cache-dir \
    cupy-cuda12x \
    pynvml \
    nvidia-ml-py3 \
    triton

# Stage 3: TensorRT (Optional)
FROM dependencies AS tensorrt

# Install TensorRT if available
RUN pip install --no-cache-dir \
    tensorrt \
    torch-tensorrt \
    || echo "TensorRT installation skipped (may require specific CUDA version)"

# Stage 4: Production image
FROM tensorrt AS production

# Copy application code
COPY --chown=eidolon:eidolon . /app/

# Create directories
RUN mkdir -p /app/logs /app/models /app/data \
    && chown -R eidolon:eidolon /app

# Set environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONPATH=/app \
    CUDA_VISIBLE_DEVICES=0 \
    NVIDIA_VISIBLE_DEVICES=all \
    NVIDIA_DRIVER_CAPABILITIES=compute,utility \
    APP_ENV=production \
    LOG_LEVEL=INFO

# Expose ports
EXPOSE 8000 8001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

# Switch to non-root user
USER eidolon

# Default command
CMD ["python", "-m", "uvicorn", "neural-processor.api-gateway.fastapi-server.main:app", \
     "--host", "0.0.0.0", "--port", "8000", "--workers", "4"]

# Stage 5: Development image
FROM production AS development

# Switch to root for development tools
USER root

# Install development dependencies
RUN pip install --no-cache-dir \
    pytest \
    pytest-cov \
    pytest-asyncio \
    httpx \
    black \
    ruff \
    mypy \
    ipython \
    jupyter

# Install CUDA debugging tools
RUN apt-get update && apt-get install -y \
    cuda-nsight-12-1 \
    cuda-nvprof-12-1 \
    nvidia-cuda-toolkit \
    && rm -rf /var/lib/apt/lists/*

# Create development volumes
VOLUME ["/app/models", "/app/data", "/app/logs"]

# Switch back to non-root
USER eidolon

# Development command with hot reload
CMD ["python", "-m", "uvicorn", "neural-processor.api-gateway.fastapi-server.main:app", \
     "--host", "0.0.0.0", "--port", "8000", "--reload"]

# Stage 6: Testing image
FROM development AS testing

USER root

# Install test dependencies
RUN pip install --no-cache-dir \
    locust \
    faker \
    factory_boy

USER eidolon

# Run tests by default
CMD ["pytest", "tests/", "-v", "--cov=.", "--cov-report=html"]

# ============================================
# Build Arguments
# ============================================
# BUILD_VERSION: Version tag for the image
# BUILD_DATE: Build timestamp
# 
# Example:
# docker build \
#   --build-arg BUILD_VERSION=1.0.0 \
#   --build-arg BUILD_DATE=$(date -u +"%Y-%m-%dT%H:%M:%SZ") \
#   -f cuda-runtime.Dockerfile \
#   -t eidolon-cuda-runtime:1.0.0 .

ARG BUILD_VERSION=dev
ARG BUILD_DATE=unknown

LABEL org.opencontainers.image.title="EIDOLON CUDA Runtime" \
      org.opencontainers.image.description="GPU-accelerated neural processing for EIDOLON Sovereign" \
      org.opencontainers.image.version="${BUILD_VERSION}" \
      org.opencontainers.image.created="${BUILD_DATE}" \
      org.opencontainers.image.vendor="EIDOLON" \
      org.opencontainers.image.licenses="AGPL-3.0" \
      org.opencontainers.image.source="https://github.com/eidolon/eidolon-sovereign"

# ============================================
# GPU Requirements
# ============================================
# - NVIDIA GPU with CUDA compute capability >= 7.0
# - NVIDIA Driver >= 525.60.13
# - Docker with NVIDIA Container Toolkit
#
# Install NVIDIA Container Toolkit:
# curl -fsSL https://nvidia.github.io/libnvidia-container/gpgkey | sudo gpg --dearmor -o /usr/share/keyrings/nvidia-container-toolkit-keyring.gpg
# curl -s -L https://nvidia.github.io/libnvidia-container/stable/deb/nvidia-container-toolkit.list | \
#   sed 's#deb https://#deb [signed-by=/usr/share/keyrings/nvidia-container-toolkit-keyring.gpg] https://#g' | \
#   sudo tee /etc/apt/sources.list.d/nvidia-container-toolkit.list
# sudo apt-get update && sudo apt-get install -y nvidia-container-toolkit
# sudo nvidia-ctk runtime configure --runtime=docker
# sudo systemctl restart docker
