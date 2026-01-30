# ⚡ BACKEND/neural-processor/cuda-core/rtx-optimizer/memory-manager.py
import torch
import gc
from typing import Dict, Any, Optional
import psutil
import os

class RTXMemoryManager:
    def __init__(self, max_gpu_memory: float = 0.8):
        self.max_gpu_memory = max_gpu_memory
        self.memory_allocations: Dict[str, torch.Tensor] = {}
        self.memory_usage_history = []
        
    def allocate_tensor(self, tensor_name: str, shape: tuple, dtype: torch.dtype = torch.float32,
                       persistent: bool = False) -> torch.Tensor:
        """Allocate tensor with memory optimization"""
        
        # Check available memory
        available_memory = self.get_available_gpu_memory()
        tensor_size = self._calculate_tensor_size(shape, dtype)
        
        if tensor_size > available_memory * 0.8:
            # Try to free some memory
            self._cleanup_non_persistent()
            
        # Allocate tensor
        tensor = torch.zeros(shape, dtype=dtype, device='cuda')
        
        if persistent:
            self.memory_allocations[tensor_name] = tensor
            
        return tensor
    
    def get_available_gpu_memory(self) -> float:
        """Get available GPU memory in GB"""
        if not torch.cuda.is_available():
            return 0.0
            
        total = torch.cuda.get_device_properties(0).total_memory
        allocated = torch.cuda.memory_allocated(0)
        available = (total - allocated) / 1024**3  # Convert to GB
        
        return available
    
    def _calculate_tensor_size(self, shape: tuple, dtype: torch.dtype) -> float:
        """Calculate tensor size in GB"""
        element_size = {
            torch.float32: 4,
            torch.float16: 2,
            torch.int8: 1,
            torch.int64: 8
        }.get(dtype, 4)
        
        num_elements = 1
        for dim in shape:
            num_elements *= dim
            
        size_gb = (num_elements * element_size) / 1024**3
        return size_gb
    
    def _cleanup_non_persistent(self):
        """Clean up non-persistent tensors"""
        items_to_remove = []
        for name, tensor in self.memory_allocations.items():
            if not name.startswith('persistent_'):
                tensor.cpu()
                del tensor
                items_to_remove.append(name)
                
        for name in items_to_remove:
            del self.memory_allocations[name]
            
        torch.cuda.empty_cache()
        gc.collect()
    
    def optimize_for_inference(self, model: torch.nn.Module):
        """Optimize model for inference"""
        model.eval()
        
        # Use TensorRT if available
        try:
            import tensorrt as trt
            # Convert to TensorRT
            self._convert_to_tensorrt(model)
        except ImportError:
            # Use PyTorch optimizations
            model = torch.jit.script(model)
            model = torch.jit.optimize_for_inference(model)
            
        return model
    
    def _convert_to_tensorrt(self, model: torch.nn.Module):
        """Convert model to TensorRT format"""
        # Placeholder for TensorRT conversion
        pass
    
    def monitor_memory_usage(self) -> Dict[str, float]:
        """Monitor memory usage across system"""
        stats = {
            'gpu_allocated_gb': torch.cuda.memory_allocated(0) / 1024**3 if torch.cuda.is_available() else 0,
            'gpu_reserved_gb': torch.cuda.memory_reserved(0) / 1024**3 if torch.cuda.is_available() else 0,
            'ram_used_percent': psutil.virtual_memory().percent,
            'ram_available_gb': psutil.virtual_memory().available / 1024**3,
            'swap_used_percent': psutil.swap_memory().percent
        }
        
        self.memory_usage_history.append(stats)
        if len(self.memory_usage_history) > 1000:
            self.memory_usage_history.pop(0)
            
        return stats