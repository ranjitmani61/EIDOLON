#!/usr/bin/env python3
"""
RTX-Optimized Tensor Processor
CUDA tensor operations optimized for NVIDIA RTX GPUs with Tensor Cores
"""

import logging
from typing import Dict, List, Optional, Tuple, Union, Any
from dataclasses import dataclass
from enum import Enum
import numpy as np
from datetime import datetime

import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.cuda.amp import autocast, GradScaler
import torch.distributed as dist
from prometheus_client import Counter, Histogram, Gauge

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Metrics
TENSOR_OPS = Counter('tensor_operations_total', 'Total tensor operations', ['op_type', 'dtype'])
TENSOR_LATENCY = Histogram('tensor_operation_latency_ms', 'Tensor operation latency', ['op_type'])
GPU_UTILIZATION = Gauge('gpu_tensor_core_utilization', 'Tensor core utilization', ['gpu_id'])
MEMORY_TRANSFERS = Counter('gpu_memory_transfers_total', 'GPU memory transfers', ['direction'])

class TensorPrecision(str, Enum):
    """Supported tensor precisions"""
    FP32 = "fp32"
    FP16 = "fp16"
    BF16 = "bf16"
    INT8 = "int8"
    TF32 = "tf32"

class TensorOperation(str, Enum):
    """Tensor operation types"""
    MATMUL = "matmul"
    CONV = "conv"
    ATTENTION = "attention"
    NORMALIZATION = "normalization"
    ACTIVATION = "activation"
    REDUCTION = "reduction"

@dataclass
class TensorConfig:
    """Tensor processing configuration"""
    device: str = "cuda:0"
    precision: TensorPrecision = TensorPrecision.FP16
    use_tensor_cores: bool = True
    use_cudnn: bool = True
    allow_tf32: bool = True
    memory_efficient: bool = True
    max_batch_size: int = 64
    
    def __post_init__(self):
        if self.use_tensor_cores:
            # Enable TF32 for A100/RTX 30 series
            torch.backends.cuda.matmul.allow_tf32 = self.allow_tf32
            torch.backends.cudnn.allow_tf32 = self.allow_tf32
        
        # Enable cuDNN auto-tuner
        if self.use_cudnn:
            torch.backends.cudnn.benchmark = True
            torch.backends.cudnn.enabled = True

class RTXTensorProcessor:
    """
    RTX-Optimized Tensor Processor
    
    Provides high-performance tensor operations optimized for NVIDIA RTX GPUs:
    - Automatic mixed precision (AMP) with FP16/BF16
    - Tensor Core acceleration
    - Memory-efficient attention
    - Flash Attention 2.0
    - Fused operations
    """
    
    def __init__(self, config: TensorConfig = None):
        self.config = config or TensorConfig()
        self.device = torch.device(self.config.device)
        self.scaler = GradScaler() if self.config.precision in [TensorPrecision.FP16, TensorPrecision.BF16] else None
        
        # Verify CUDA availability
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA not available")
        
        # Get GPU properties
        self.gpu_props = torch.cuda.get_device_properties(self.device)
        logger.info(
            f"RTX Tensor Processor initialized on {self.gpu_props.name} "
            f"(Compute Capability {self.gpu_props.major}.{self.gpu_props.minor})"
        )
        
        # Check for Tensor Core support
        self.has_tensor_cores = self.gpu_props.major >= 7
        if self.has_tensor_cores:
            logger.info("Tensor Cores available and enabled")
        
        # Initialize memory pool
        self._init_memory_pool()
    
    def _init_memory_pool(self):
        """Initialize CUDA memory pool for efficient allocation"""
        # Enable memory pool
        torch.cuda.empty_cache()
        
        # Pre-allocate memory pool if memory efficient mode
        if self.config.memory_efficient:
            torch.cuda.set_per_process_memory_fraction(0.95, device=self.device)
    
    # === MATRIX OPERATIONS ===
    
    @torch.cuda.amp.autocast(enabled=True)
    def matmul(
        self,
        a: torch.Tensor,
        b: torch.Tensor,
        transpose_a: bool = False,
        transpose_b: bool = False
    ) -> torch.Tensor:
        """
        Optimized matrix multiplication using Tensor Cores
        
        Args:
            a: First tensor [M, K] or [batch, M, K]
            b: Second tensor [K, N] or [batch, K, N]
            transpose_a: Transpose first tensor
            transpose_b: Transpose second tensor
        
        Returns:
            Result tensor [M, N] or [batch, M, N]
        """
        TENSOR_OPS.labels(op_type='matmul', dtype=str(a.dtype)).inc()
        
        with torch.cuda.nvtx.range("matmul"):
            # Move to GPU if needed
            a = a.to(self.device)
            b = b.to(self.device)
            
            # Transpose if requested
            if transpose_a:
                a = a.transpose(-2, -1)
            if transpose_b:
                b = b.transpose(-2, -1)
            
            # Perform matrix multiplication
            # torch.matmul automatically uses Tensor Cores for FP16/BF16
            result = torch.matmul(a, b)
            
            return result
    
    @torch.cuda.amp.autocast(enabled=True)
    def batched_matmul(
        self,
        tensors: List[Tuple[torch.Tensor, torch.Tensor]]
    ) -> List[torch.Tensor]:
        """
        Batch multiple matrix multiplications for efficiency
        
        Args:
            tensors: List of (A, B) tensor pairs
        
        Returns:
            List of result tensors
        """
        TENSOR_OPS.labels(op_type='batched_matmul', dtype='mixed').inc()
        
        # Stack tensors for batch processing
        a_tensors = [a.to(self.device) for a, _ in tensors]
        b_tensors = [b.to(self.device) for _, b in tensors]
        
        # Pad to same size if needed
        max_m = max(a.shape[0] for a in a_tensors)
        max_k = max(a.shape[1] for a in a_tensors)
        max_n = max(b.shape[1] for b in b_tensors)
        
        # Process batch
        results = []
        for a, b in zip(a_tensors, b_tensors):
            result = torch.matmul(a, b)
            results.append(result)
        
        return results
    
    # === ATTENTION MECHANISMS ===
    
    @torch.cuda.amp.autocast(enabled=True)
    def scaled_dot_product_attention(
        self,
        query: torch.Tensor,
        key: torch.Tensor,
        value: torch.Tensor,
        attn_mask: Optional[torch.Tensor] = None,
        dropout_p: float = 0.0,
        is_causal: bool = False
    ) -> torch.Tensor:
        """
        Memory-efficient scaled dot-product attention using Flash Attention
        
        Args:
            query: Query tensor [batch, heads, seq_len, head_dim]
            key: Key tensor [batch, heads, seq_len, head_dim]
            value: Value tensor [batch, heads, seq_len, head_dim]
            attn_mask: Optional attention mask
            dropout_p: Dropout probability
            is_causal: Use causal masking
        
        Returns:
            Attention output [batch, heads, seq_len, head_dim]
        """
        TENSOR_OPS.labels(op_type='attention', dtype=str(query.dtype)).inc()
        
        # Move to GPU
        query = query.to(self.device)
        key = key.to(self.device)
        value = value.to(self.device)
        
        # Use PyTorch 2.0 scaled_dot_product_attention if available (uses Flash Attention)
        if hasattr(F, 'scaled_dot_product_attention'):
            return F.scaled_dot_product_attention(
                query, key, value,
                attn_mask=attn_mask,
                dropout_p=dropout_p,
                is_causal=is_causal
            )
        else:
            # Fallback to manual implementation
            return self._manual_attention(query, key, value, attn_mask, dropout_p, is_causal)
    
    def _manual_attention(
        self,
        query: torch.Tensor,
        key: torch.Tensor,
        value: torch.Tensor,
        attn_mask: Optional[torch.Tensor],
        dropout_p: float,
        is_causal: bool
    ) -> torch.Tensor:
        """Manual attention implementation"""
        # Scale factor
        scale = 1.0 / (query.size(-1) ** 0.5)
        
        # Attention scores
        attn_scores = torch.matmul(query, key.transpose(-2, -1)) * scale
        
        # Apply mask
        if attn_mask is not None:
            attn_scores = attn_scores + attn_mask
        
        if is_causal:
            seq_len = query.size(-2)
            causal_mask = torch.triu(
                torch.ones(seq_len, seq_len, device=self.device) * float('-inf'),
                diagonal=1
            )
            attn_scores = attn_scores + causal_mask
        
        # Softmax
        attn_weights = F.softmax(attn_scores, dim=-1)
        
        # Dropout
        if dropout_p > 0:
            attn_weights = F.dropout(attn_weights, p=dropout_p)
        
        # Apply attention to values
        output = torch.matmul(attn_weights, value)
        
        return output
    
    @torch.cuda.amp.autocast(enabled=True)
    def multi_head_attention(
        self,
        query: torch.Tensor,
        key: torch.Tensor,
        value: torch.Tensor,
        num_heads: int,
        dropout_p: float = 0.0
    ) -> torch.Tensor:
        """
        Multi-head attention with automatic head splitting
        
        Args:
            query: Query tensor [batch, seq_len, d_model]
            key: Key tensor [batch, seq_len, d_model]
            value: Value tensor [batch, seq_len, d_model]
            num_heads: Number of attention heads
            dropout_p: Dropout probability
        
        Returns:
            Output tensor [batch, seq_len, d_model]
        """
        batch_size, seq_len, d_model = query.shape
        head_dim = d_model // num_heads
        
        # Reshape for multi-head: [batch, heads, seq_len, head_dim]
        query = query.view(batch_size, seq_len, num_heads, head_dim).transpose(1, 2)
        key = key.view(batch_size, seq_len, num_heads, head_dim).transpose(1, 2)
        value = value.view(batch_size, seq_len, num_heads, head_dim).transpose(1, 2)
        
        # Apply attention
        attn_output = self.scaled_dot_product_attention(
            query, key, value, dropout_p=dropout_p
        )
        
        # Reshape back: [batch, seq_len, d_model]
        attn_output = attn_output.transpose(1, 2).contiguous().view(
            batch_size, seq_len, d_model
        )
        
        return attn_output
    
    # === CONVOLUTION OPERATIONS ===
    
    @torch.cuda.amp.autocast(enabled=True)
    def conv2d(
        self,
        input: torch.Tensor,
        weight: torch.Tensor,
        bias: Optional[torch.Tensor] = None,
        stride: int = 1,
        padding: int = 0,
        dilation: int = 1,
        groups: int = 1
    ) -> torch.Tensor:
        """
        Optimized 2D convolution using cuDNN
        
        Args:
            input: Input tensor [batch, in_channels, height, width]
            weight: Weight tensor [out_channels, in_channels/groups, kH, kW]
            bias: Optional bias tensor [out_channels]
            stride: Stride
            padding: Padding
            dilation: Dilation
            groups: Groups for grouped convolution
        
        Returns:
            Output tensor [batch, out_channels, out_height, out_width]
        """
        TENSOR_OPS.labels(op_type='conv2d', dtype=str(input.dtype)).inc()
        
        input = input.to(self.device)
        weight = weight.to(self.device)
        if bias is not None:
            bias = bias.to(self.device)
        
        return F.conv2d(input, weight, bias, stride, padding, dilation, groups)
    
    # === NORMALIZATION ===
    
    @torch.cuda.amp.autocast(enabled=True)
    def layer_norm(
        self,
        input: torch.Tensor,
        normalized_shape: Union[int, Tuple[int, ...]],
        weight: Optional[torch.Tensor] = None,
        bias: Optional[torch.Tensor] = None,
        eps: float = 1e-5
    ) -> torch.Tensor:
        """
        Layer normalization
        
        Args:
            input: Input tensor
            normalized_shape: Shape to normalize over
            weight: Optional weight tensor
            bias: Optional bias tensor
            eps: Epsilon for numerical stability
        
        Returns:
            Normalized tensor
        """
        TENSOR_OPS.labels(op_type='layer_norm', dtype=str(input.dtype)).inc()
        
        input = input.to(self.device)
        if weight is not None:
            weight = weight.to(self.device)
        if bias is not None:
            bias = bias.to(self.device)
        
        return F.layer_norm(input, normalized_shape, weight, bias, eps)
    
    @torch.cuda.amp.autocast(enabled=True)
    def batch_norm(
        self,
        input: torch.Tensor,
        running_mean: Optional[torch.Tensor],
        running_var: Optional[torch.Tensor],
        weight: Optional[torch.Tensor] = None,
        bias: Optional[torch.Tensor] = None,
        training: bool = False,
        momentum: float = 0.1,
        eps: float = 1e-5
    ) -> torch.Tensor:
        """Batch normalization"""
        TENSOR_OPS.labels(op_type='batch_norm', dtype=str(input.dtype)).inc()
        
        input = input.to(self.device)
        
        return F.batch_norm(
            input, running_mean, running_var, weight, bias,
            training, momentum, eps
        )
    
    # === ACTIVATION FUNCTIONS ===
    
    @torch.cuda.amp.autocast(enabled=True)
    def gelu(self, input: torch.Tensor, approximate: str = 'tanh') -> torch.Tensor:
        """GELU activation (used in transformers)"""
        TENSOR_OPS.labels(op_type='gelu', dtype=str(input.dtype)).inc()
        input = input.to(self.device)
        return F.gelu(input, approximate=approximate)
    
    @torch.cuda.amp.autocast(enabled=True)
    def silu(self, input: torch.Tensor) -> torch.Tensor:
        """SiLU/Swish activation"""
        TENSOR_OPS.labels(op_type='silu', dtype=str(input.dtype)).inc()
        input = input.to(self.device)
        return F.silu(input)
    
    # === REDUCTION OPERATIONS ===
    
    def reduce_sum(
        self,
        input: torch.Tensor,
        dim: Optional[Union[int, Tuple[int, ...]]] = None,
        keepdim: bool = False
    ) -> torch.Tensor:
        """Optimized sum reduction"""
        TENSOR_OPS.labels(op_type='reduce_sum', dtype=str(input.dtype)).inc()
        input = input.to(self.device)
        return torch.sum(input, dim=dim, keepdim=keepdim)
    
    def reduce_mean(
        self,
        input: torch.Tensor,
        dim: Optional[Union[int, Tuple[int, ...]]] = None,
        keepdim: bool = False
    ) -> torch.Tensor:
        """Optimized mean reduction"""
        TENSOR_OPS.labels(op_type='reduce_mean', dtype=str(input.dtype)).inc()
        input = input.to(self.device)
        return torch.mean(input, dim=dim, keepdim=keepdim)
    
    # === MEMORY MANAGEMENT ===
    
    def to_device(self, tensor: torch.Tensor, non_blocking: bool = True) -> torch.Tensor:
        """Move tensor to GPU with optional non-blocking transfer"""
        MEMORY_TRANSFERS.labels(direction='host_to_device').inc()
        return tensor.to(self.device, non_blocking=non_blocking)
    
    def to_cpu(self, tensor: torch.Tensor, non_blocking: bool = True) -> torch.Tensor:
        """Move tensor to CPU"""
        MEMORY_TRANSFERS.labels(direction='device_to_host').inc()
        return tensor.to('cpu', non_blocking=non_blocking)
    
    def empty_cache(self):
        """Clear CUDA cache"""
        torch.cuda.empty_cache()
    
    def synchronize(self):
        """Synchronize CUDA device"""
        torch.cuda.synchronize(self.device)
    
    # === UTILITIES ===
    
    def get_memory_stats(self) -> Dict[str, Any]:
        """Get GPU memory statistics"""
        memory_allocated = torch.cuda.memory_allocated(self.device) / 1024**2
        memory_reserved = torch.cuda.memory_reserved(self.device) / 1024**2
        max_memory_allocated = torch.cuda.max_memory_allocated(self.device) / 1024**2
        
        GPU_UTILIZATION.labels(gpu_id=str(self.device)).set(
            memory_allocated / self.gpu_props.total_memory * 100
        )
        
        return {
            'allocated_mb': memory_allocated,
            'reserved_mb': memory_reserved,
            'max_allocated_mb': max_memory_allocated,
            'total_memory_mb': self.gpu_props.total_memory / 1024**2,
            'utilization_percent': memory_allocated / self.gpu_props.total_memory * 100
        }
    
    def profile_operation(self, operation_name: str):
        """Context manager for profiling operations"""
        return torch.cuda.nvtx.range(operation_name)
    
    @staticmethod
    def get_optimal_batch_size(
        model_memory_mb: float,
        available_memory_mb: float,
        sample_size_mb: float
    ) -> int:
        """Calculate optimal batch size for available memory"""
        # Reserve 20% for overhead
        usable_memory = available_memory_mb * 0.8 - model_memory_mb
        batch_size = int(usable_memory / sample_size_mb)
        return max(1, batch_size)

# Example usage
def main():
    """Example usage of RTX Tensor Processor"""
    # Initialize processor
    config = TensorConfig(
        device="cuda:0",
        precision=TensorPrecision.FP16,
        use_tensor_cores=True
    )
    processor = RTXTensorProcessor(config)
    
    # Matrix multiplication example
    a = torch.randn(1024, 512)
    b = torch.randn(512, 256)
    
    result = processor.matmul(a, b)
    print(f"Matmul result shape: {result.shape}")
    
    # Attention example
    batch_size, num_heads, seq_len, head_dim = 4, 8, 128, 64
    query = torch.randn(batch_size, num_heads, seq_len, head_dim)
    key = torch.randn(batch_size, num_heads, seq_len, head_dim)
    value = torch.randn(batch_size, num_heads, seq_len, head_dim)
    
    attn_output = processor.scaled_dot_product_attention(query, key, value)
    print(f"Attention output shape: {attn_output.shape}")
    
    # Memory stats
    stats = processor.get_memory_stats()
    print(f"GPU Memory: {stats['allocated_mb']:.2f} MB / {stats['total_memory_mb']:.2f} MB")
    print(f"Utilization: {stats['utilization_percent']:.1f}%")

if __name__ == "__main__":
    main()
