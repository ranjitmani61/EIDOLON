#!/usr/bin/env python3
"""
Multi-GPU Handler
Distributed training and inference across multiple GPUs with efficient load balancing
"""

import torch
import torch.nn as nn
import torch.distributed as dist
from torch.nn.parallel import DistributedDataParallel as DDP
from torch.utils.data import DataLoader, DistributedSampler
import logging
from typing import Optional, Dict, Any, List
import os

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class MultiGPUHandler:
    """
    Handler for multi-GPU training and inference with automatic load balancing
    """
    
    def __init__(
        self,
        model: nn.Module,
        device_ids: Optional[List[int]] = None,
        distributed: bool = True
    ):
        """
        Initialize multi-GPU handler
        
        Args:
            model: PyTorch model to distribute
            device_ids: List of GPU IDs to use. If None, uses all available GPUs
            distributed: If True, use DistributedDataParallel, else DataParallel
        """
        self.model = model
        self.distributed = distributed
        
        # Detect available GPUs
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA is not available. Multi-GPU training requires GPUs.")
        
        self.num_gpus = torch.cuda.device_count()
        self.device_ids = device_ids if device_ids is not None else list(range(self.num_gpus))
        
        logger.info(f"Initializing multi-GPU handler with {len(self.device_ids)} GPUs: {self.device_ids}")
        
        # Setup distributed training
        if self.distributed and len(self.device_ids) > 1:
            self._setup_distributed()
        
        # Move model to GPU(s)
        self._setup_model()
        
    def _setup_distributed(self):
        """
        Setup distributed training environment
        """
        # Initialize process group
        if not dist.is_initialized():
            # Get environment variables for distributed training
            rank = int(os.environ.get('RANK', 0))
            world_size = int(os.environ.get('WORLD_SIZE', len(self.device_ids)))
            local_rank = int(os.environ.get('LOCAL_RANK', 0))
            
            # Initialize process group
            dist.init_process_group(
                backend='nccl',  # NVIDIA NCCL for GPU communication
                init_method='env://',
                world_size=world_size,
                rank=rank
            )
            
            self.rank = rank
            self.world_size = world_size
            self.local_rank = local_rank
            
            logger.info(f"Initialized distributed training: rank={rank}, world_size={world_size}, local_rank={local_rank}")
        else:
            self.rank = dist.get_rank()
            self.world_size = dist.get_world_size()
            self.local_rank = int(os.environ.get('LOCAL_RANK', 0))
    
    def _setup_model(self):
        """
        Setup model for multi-GPU training
        """
        if self.distributed and len(self.device_ids) > 1:
            # Use DistributedDataParallel
            device = torch.device(f'cuda:{self.local_rank}')
            self.model = self.model.to(device)
            self.model = DDP(
                self.model,
                device_ids=[self.local_rank],
                output_device=self.local_rank,
                find_unused_parameters=True
            )
            logger.info(f"Model wrapped with DistributedDataParallel on device cuda:{self.local_rank}")
        elif len(self.device_ids) > 1:
            # Use DataParallel
            self.model = self.model.to(f'cuda:{self.device_ids[0]}')
            self.model = nn.DataParallel(self.model, device_ids=self.device_ids)
            logger.info(f"Model wrapped with DataParallel on devices {self.device_ids}")
        else:
            # Single GPU
            device = torch.device(f'cuda:{self.device_ids[0]}')
            self.model = self.model.to(device)
            logger.info(f"Model moved to single device cuda:{self.device_ids[0]}")
    
    def create_dataloader(
        self,
        dataset,
        batch_size: int,
        shuffle: bool = True,
        num_workers: int = 4,
        **kwargs
    ) -> DataLoader:
        """
        Create DataLoader with distributed sampler if needed
        
        Args:
            dataset: PyTorch Dataset
            batch_size: Batch size per GPU
            shuffle: Whether to shuffle data
            num_workers: Number of data loading workers
            **kwargs: Additional arguments for DataLoader
            
        Returns:
            DataLoader instance
        """
        if self.distributed and len(self.device_ids) > 1:
            # Use DistributedSampler
            sampler = DistributedSampler(
                dataset,
                num_replicas=self.world_size,
                rank=self.rank,
                shuffle=shuffle
            )
            
            dataloader = DataLoader(
                dataset,
                batch_size=batch_size,
                sampler=sampler,
                num_workers=num_workers,
                pin_memory=True,
                **kwargs
            )
            
            logger.info(f"Created DataLoader with DistributedSampler (rank {self.rank})")
        else:
            dataloader = DataLoader(
                dataset,
                batch_size=batch_size,
                shuffle=shuffle,
                num_workers=num_workers,
                pin_memory=True,
                **kwargs
            )
            
            logger.info(f"Created standard DataLoader")
        
        return dataloader
    
    def get_device(self) -> torch.device:
        """
        Get the primary device for this process
        """
        if self.distributed and len(self.device_ids) > 1:
            return torch.device(f'cuda:{self.local_rank}')
        else:
            return torch.device(f'cuda:{self.device_ids[0]}')
    
    def synchronize(self):
        """
        Synchronize all GPUs (barrier)
        """
        if self.distributed and len(self.device_ids) > 1:
            dist.barrier()
            logger.debug("Synchronized all processes")
    
    def reduce_tensor(self, tensor: torch.Tensor, reduction: str = 'mean') -> torch.Tensor:
        """
        Reduce tensor across all GPUs
        
        Args:
            tensor: Tensor to reduce
            reduction: 'mean', 'sum', 'max', or 'min'
            
        Returns:
            Reduced tensor
        """
        if not self.distributed or len(self.device_ids) == 1:
            return tensor
        
        tensor = tensor.clone()
        
        if reduction == 'mean':
            dist.all_reduce(tensor, op=dist.ReduceOp.SUM)
            tensor /= self.world_size
        elif reduction == 'sum':
            dist.all_reduce(tensor, op=dist.ReduceOp.SUM)
        elif reduction == 'max':
            dist.all_reduce(tensor, op=dist.ReduceOp.MAX)
        elif reduction == 'min':
            dist.all_reduce(tensor, op=dist.ReduceOp.MIN)
        else:
            raise ValueError(f"Unknown reduction: {reduction}")
        
        return tensor
    
    def gather_object(self, obj: Any) -> List[Any]:
        """
        Gather objects from all processes
        
        Args:
            obj: Object to gather
            
        Returns:
            List of objects from all processes (only on rank 0)
        """
        if not self.distributed or len(self.device_ids) == 1:
            return [obj]
        
        world_size = dist.get_world_size()
        gathered = [None] * world_size
        
        dist.all_gather_object(gathered, obj)
        
        return gathered
    
    def save_checkpoint(
        self,
        checkpoint: Dict[str, Any],
        path: str
    ):
        """
        Save checkpoint (only on rank 0)
        
        Args:
            checkpoint: Checkpoint dictionary
            path: Path to save checkpoint
        """
        if not self.distributed or self.rank == 0:
            # Get underlying model (unwrap DDP/DataParallel)
            model_state_dict = self.get_model_state_dict()
            checkpoint['model_state_dict'] = model_state_dict
            
            torch.save(checkpoint, path)
            logger.info(f"Saved checkpoint to {path}")
        
        # Synchronize to ensure all processes wait for save
        self.synchronize()
    
    def load_checkpoint(
        self,
        path: str,
        map_location: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Load checkpoint
        
        Args:
            path: Path to checkpoint
            map_location: Device to map checkpoint
            
        Returns:
            Checkpoint dictionary
        """
        if map_location is None:
            map_location = str(self.get_device())
        
        checkpoint = torch.load(path, map_location=map_location)
        
        # Load model state dict
        if 'model_state_dict' in checkpoint:
            self.load_model_state_dict(checkpoint['model_state_dict'])
            logger.info(f"Loaded model from checkpoint: {path}")
        
        return checkpoint
    
    def get_model_state_dict(self) -> Dict:
        """
        Get model state dict (unwrap DDP/DataParallel)
        """
        if isinstance(self.model, (DDP, nn.DataParallel)):
            return self.model.module.state_dict()
        else:
            return self.model.state_dict()
    
    def load_model_state_dict(self, state_dict: Dict):
        """
        Load model state dict
        """
        if isinstance(self.model, (DDP, nn.DataParallel)):
            self.model.module.load_state_dict(state_dict)
        else:
            self.model.load_state_dict(state_dict)
    
    def get_gpu_memory_usage(self) -> Dict[int, Dict[str, float]]:
        """
        Get memory usage for all GPUs
        
        Returns:
            Dictionary mapping GPU ID to memory stats
        """
        memory_stats = {}
        
        for gpu_id in self.device_ids:
            allocated = torch.cuda.memory_allocated(gpu_id) / 1024**3  # GB
            reserved = torch.cuda.memory_reserved(gpu_id) / 1024**3  # GB
            max_allocated = torch.cuda.max_memory_allocated(gpu_id) / 1024**3  # GB
            
            memory_stats[gpu_id] = {
                'allocated_gb': allocated,
                'reserved_gb': reserved,
                'max_allocated_gb': max_allocated
            }
        
        return memory_stats
    
    def print_gpu_memory_usage(self):
        """
        Print memory usage for all GPUs
        """
        memory_stats = self.get_gpu_memory_usage()
        
        logger.info("=== GPU Memory Usage ===")
        for gpu_id, stats in memory_stats.items():
            logger.info(
                f"GPU {gpu_id}: "
                f"Allocated: {stats['allocated_gb']:.2f} GB, "
                f"Reserved: {stats['reserved_gb']:.2f} GB, "
                f"Max: {stats['max_allocated_gb']:.2f} GB"
            )
    
    def cleanup(self):
        """
        Cleanup distributed training resources
        """
        if self.distributed and dist.is_initialized():
            dist.destroy_process_group()
            logger.info("Destroyed distributed process group")


def launch_distributed_training(
    train_fn,
    num_gpus: int = None,
    **kwargs
):
    """
    Launch distributed training across multiple GPUs
    
    Args:
        train_fn: Training function to execute
        num_gpus: Number of GPUs to use (None = all available)
        **kwargs: Additional arguments for train_fn
    """
    if num_gpus is None:
        num_gpus = torch.cuda.device_count()
    
    if num_gpus <= 1:
        # Single GPU or CPU
        logger.info("Launching single-process training")
        train_fn(**kwargs)
    else:
        # Multi-GPU distributed training
        logger.info(f"Launching distributed training on {num_gpus} GPUs")
        
        # Use torch.multiprocessing to spawn processes
        import torch.multiprocessing as mp
        mp.spawn(
            _distributed_train_worker,
            args=(num_gpus, train_fn, kwargs),
            nprocs=num_gpus,
            join=True
        )


def _distributed_train_worker(
    local_rank: int,
    world_size: int,
    train_fn,
    kwargs: Dict
):
    """
    Worker function for distributed training
    """
    # Setup environment variables
    os.environ['LOCAL_RANK'] = str(local_rank)
    os.environ['RANK'] = str(local_rank)
    os.environ['WORLD_SIZE'] = str(world_size)
    
    # Execute training function
    train_fn(**kwargs)
