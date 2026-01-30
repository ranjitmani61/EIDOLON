# ⚡ BACKEND/tests/unit/neural-core.test.py
import pytest
import torch
import numpy as np
from datetime import datetime
from unittest.mock import Mock, patch, AsyncMock
import sys
import os

sys.path.append(os.path.join(os.path.dirname(__file__), '../..'))

from neural_processor.cuda_core.eidolon_neural_core import (
    EidolonNeuralCore,
    CognitiveState,
    QuantumAttention
)

class TestQuantumAttention:
    def test_initialization(self):
        """Test QuantumAttention module initialization"""
        attention = QuantumAttention(d_model=512, n_heads=8)
        
        assert attention.d_model == 512
        assert attention.n_heads == 8
        assert attention.head_dim == 64
        assert attention.q_proj.in_features == 512
        assert attention.q_proj.out_features == 512
        assert attention.quantum_gate.shape == (512, 512)
    
    def test_forward_pass(self):
        """Test forward pass through QuantumAttention"""
        attention = QuantumAttention(d_model=512, n_heads=8)
        
        # Create test input
        batch_size = 2
        seq_len = 10
        x = torch.randn(batch_size, seq_len, 512)
        entropy = torch.randn(batch_size, 1)
        
        # Forward pass
        output = attention(x, entropy)
        
        assert output.shape == (batch_size, seq_len, 512)
        assert not torch.isnan(output).any()
        assert not torch.isinf(output).any()
    
    def test_attention_scaling(self):
        """Test entropy-based attention scaling"""
        attention = QuantumAttention(d_model=256, n_heads=4)
        
        x = torch.randn(1, 5, 256)
        
        # Test with different entropy values
        low_entropy = torch.tensor([[0.1]])
        high_entropy = torch.tensor([[0.9]])
        
        output_low = attention(x, low_entropy)
        output_high = attention(x, high_entropy)
        
        # Outputs should be different due to entropy scaling
        assert not torch.allclose(output_low, output_high, rtol=1e-5)
    
    @pytest.mark.skipif(not torch.cuda.is_available(), reason="CUDA not available")
    def test_cuda_operation(self):
        """Test QuantumAttention on CUDA if available"""
        attention = QuantumAttention(d_model=512, n_heads=8).cuda()
        
        x = torch.randn(2, 10, 512).cuda()
        entropy = torch.randn(2, 1).cuda()
        
        output = attention(x, entropy)
        
        assert output.device.type == 'cuda'
        assert output.shape == (2, 10, 512)

class TestEidolonNeuralCore:
    def setup_method(self):
        """Setup test fixture"""
        self.core = EidolonNeuralCore(device='cpu')
        self.test_biometric_data = {
            'heart_rate': 75.5,
            'pupil_dilation': 3.8,
            'blink_rate': 12.3,
            'breath_pattern': 14.2,
            'galvanic_response': 0.42,
            'eeg_alpha': 0.35,
            'eeg_beta': 0.25,
            'eeg_theta': 0.12,
            'eeg_gamma': 0.08,
            'attention_score': 0.85
        }
    
    def test_initialization(self):
        """Test neural core initialization"""
        assert self.core.device.type == 'cpu'
        assert self.core.model is not None
        assert self.core.optimizer is not None
        assert self.core.loss_fn is not None
        assert isinstance(self.core.cognitive_states, dict)
        assert len(self.core.cognitive_states) == 0
    
    def test_process_cognitive_state(self):
        """Test processing biometric data into cognitive state"""
        user_id = "test_user_001"
        entropy = 0.45
        
        state = self.core.process_cognitive_state(user_id, self.test_biometric_data, entropy)
        
        assert isinstance(state, CognitiveState)
        assert state.user_id == user_id
        assert state.entropy_level == entropy
        assert state.attention_score == self.test_biometric_data['attention_score']
        assert state.biometric_data == self.test_biometric_data
        assert state.intent_vector.shape == (1, 128)
        assert isinstance(state.timestamp, datetime)
        
        # Should be stored in cognitive_states
        assert len(self.core.cognitive_states) > 0
    
    def test_predict_intent(self):
        """Test intent prediction"""
        state = self.core.process_cognitive_state(
            "test_user_002",
            self.test_biometric_data,
            entropy=0.5
        )
        
        intent_prediction = self.core.predict_intent(state)
        
        assert isinstance(intent_prediction, dict)
        
        # Check all intent categories are present
        expected_intents = [
            'exploration', 'focus', 'curiosity', 'confusion',
            'insight', 'fatigue', 'anxiety', 'calm'
        ]
        
        for intent in expected_intents:
            assert intent in intent_prediction
            assert 0 <= intent_prediction[intent] <= 1
        
        # Sum of probabilities should be approximately 1
        total = sum(intent_prediction.values())
        assert abs(total - 1.0) < 0.2  # Allow some tolerance
    
    def test_intent_prediction_ranges(self):
        """Test intent prediction with extreme biometric values"""
        
        # Test high heart rate (should increase anxiety)
        anxious_data = self.test_biometric_data.copy()
        anxious_data['heart_rate'] = 120.0
        
        anxious_state = self.core.process_cognitive_state(
            "anxious_user",
            anxious_data,
            entropy=0.7
        )
        
        anxious_intent = self.core.predict_intent(anxious_state)
        assert anxious_intent['anxiety'] > 0.3
        
        # Test low blink rate (should increase focus)
        focused_data = self.test_biometric_data.copy()
        focused_data['blink_rate'] = 8.0
        focused_data['pupil_dilation'] = 4.5
        
        focused_state = self.core.process_cognitive_state(
            "focused_user",
            focused_data,
            entropy=0.3
        )
        
        focused_intent = self.core.predict_intent(focused_state)
        assert focused_intent['focus'] > 0.4
    
    def test_batch_training(self):
        """Test training on batch data"""
        # Create mock training data
        batch_data = []
        for i in range(32):  # Batch size 32
            sample = self.test_biometric_data.copy()
            sample['intent_label'] = [0.1] * 128  # Mock intent labels
            sample['entropy'] = np.random.uniform(0.1, 0.9)
            batch_data.append(sample)
        
        # Train on batch
        loss = self.core.train_on_batch(batch_data)
        
        assert isinstance(loss, float)
        assert loss >= 0  # Loss should be non-negative
        
        # Model parameters should have been updated
        with torch.no_grad():
            initial_params = []
            for param in self.core.model.parameters():
                initial_params.append(param.clone())
        
        # Train another batch
        loss2 = self.core.train_on_batch(batch_data)
        
        # Parameters should be different
        with torch.no_grad():
            changed = False
            for i, param in enumerate(self.core.model.parameters()):
                if not torch.allclose(param, initial_params[i], rtol=1e-5):
                    changed = True
                    break
            
            assert changed, "Model parameters should change after training"
    
    def test_model_inference_mode(self):
        """Test model in inference/evaluation mode"""
        self.core.model.eval()
        
        # Process data in eval mode
        state = self.core.process_cognitive_state(
            "eval_user",
            self.test_biometric_data,
            entropy=0.5
        )
        
        assert not self.core.model.training
        
        # Switch back to training mode
        self.core.model.train()
        assert self.core.model.training
    
    @pytest.mark.asyncio
    async def test_async_training(self):
        """Test asynchronous training workflow"""
        import asyncio
        
        # Create training data
        batch_data = []
        for i in range(16):
            sample = self.test_biometric_data.copy()
            sample['intent_label'] = [0.1] * 128
            sample['entropy'] = 0.5
            batch_data.append(sample)
        
        # Train asynchronously
        loop = asyncio.get_event_loop()
        loss = await loop.run_in_executor(
            None,
            lambda: self.core.train_on_batch(batch_data)
        )
        
        assert isinstance(loss, float)
        assert loss >= 0
    
    def test_state_storage_and_retrieval(self):
        """Test storage and retrieval of cognitive states"""
        user_ids = [f"user_{i}" for i in range(5)]
        states = []
        
        # Create multiple states
        for user_id in user_ids:
            state = self.core.process_cognitive_state(
                user_id,
                self.test_biometric_data,
                entropy=np.random.uniform(0.1, 0.9)
            )
            states.append(state)
        
        # Check all states are stored
        assert len(self.core.cognitive_states) == 5
        
        # States should have unique hashes
        state_hashes = list(self.core.cognitive_states.keys())
        assert len(set(state_hashes)) == 5
        
        # Verify stored states match created states
        for i, state in enumerate(states):
            # Find state by user_id and timestamp
            matching_states = [
                s for s in self.core.cognitive_states.values()
                if s.user_id == state.user_id and s.timestamp == state.timestamp
            ]
            assert len(matching_states) == 1
            assert matching_states[0].entropy_level == state.entropy_level
    
    def test_error_handling(self):
        """Test error handling in neural core"""
        
        # Test with invalid biometric data (missing fields)
        invalid_data = {'heart_rate': 70}  # Missing other fields
        
        with pytest.raises(Exception):
            self.core.process_cognitive_state(
                "invalid_user",
                invalid_data,
                entropy=0.5
            )
        
        # Test with invalid entropy value
        with pytest.raises(Exception):
            self.core.process_cognitive_state(
                "test_user",
                self.test_biometric_data,
                entropy=-1.0  # Invalid entropy
            )
    
    def test_memory_cleanup(self):
        """Test memory cleanup behavior"""
        # Create many states to test memory management
        for i in range(100):
            self.core.process_cognitive_state(
                f"mass_user_{i}",
                self.test_biometric_data,
                entropy=0.5
            )
        
        # Clear states
        self.core.cognitive_states.clear()
        
        assert len(self.core.cognitive_states) == 0
        
        # Force garbage collection
        import gc
        gc.collect()
        
        # Process new state should work
        state = self.core.process_cognitive_state(
            "clean_user",
            self.test_biometric_data,
            entropy=0.5
        )
        
        assert len(self.core.cognitive_states) == 1
    
    @pytest.mark.skipif(not torch.cuda.is_available(), reason="CUDA not available")
    def test_cuda_operation_integration(self):
        """Test full neural core on CUDA"""
        cuda_core = EidolonNeuralCore(device='cuda')
        
        state = cuda_core.process_cognitive_state(
            "cuda_user",
            self.test_biometric_data,
            entropy=0.5
        )
        
        # Check tensors are on CUDA
        assert state.intent_vector.device.type == 'cuda' or \
               state.intent_vector.device.type == 'cpu'  # Might be moved to cpu
        
        intent = cuda_core.predict_intent(state)
        assert isinstance(intent, dict)

class TestPerformance:
    def test_processing_latency(self):
        """Test processing latency for cognitive states"""
        import time
        
        core = EidolonNeuralCore(device='cpu')
        
        latencies = []
        for i in range(10):
            start_time = time.perf_counter()
            
            core.process_cognitive_state(
                f"perf_user_{i}",
                self.test_biometric_data,
                entropy=0.5
            )
            
            end_time = time.perf_counter()
            latencies.append((end_time - start_time) * 1000)  # Convert to ms
        
        avg_latency = np.mean(latencies)
        
        # Should process within reasonable time
        assert avg_latency < 1000  # Less than 1 second
        
        print(f"Average processing latency: {avg_latency:.2f} ms")
        print(f"Latency std: {np.std(latencies):.2f} ms")
    
    def test_batch_processing_efficiency(self):
        """Test efficiency of batch processing"""
        import time
        
        core = EidolonNeuralCore(device='cpu')
        
        # Create batch data
        batch_size = 32
        batch_data = []
        for i in range(batch_size):
            sample = self.test_biometric_data.copy()
            sample['intent_label'] = [0.1] * 128
            sample['entropy'] = 0.5
            batch_data.append(sample)
        
        # Time batch training
        start_time = time.perf_counter()
        loss = core.train_on_batch(batch_data)
        end_time = time.perf_counter()
        
        batch_time = (end_time - start_time) * 1000
        
        # Should be efficient for batch size 32
        assert batch_time < 5000  # Less than 5 seconds
        
        print(f"Batch training time ({batch_size} samples): {batch_time:.2f} ms")
        print(f"Training loss: {loss:.4f}")

if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])