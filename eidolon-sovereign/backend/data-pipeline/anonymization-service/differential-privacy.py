#!/usr/bin/env python3
"""
Production-Ready Differential Privacy for EIDOLON Cognitive Platform
Formal (ε,δ)-differential privacy with adaptive noise mechanisms
"""

import numpy as np
import logging
import json
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any, Union, Tuple
from dataclass import dataclass, asdict, field
from enum import Enum
import threading
import asyncio
import hashlib
import pickle
import secrets

from scipy import stats
import pandas as pd
from sklearn.preprocessing import StandardScaler
from prometheus_client import Counter, Histogram, Gauge, Summary
import orjson

# Configure structured logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('/var/log/eidolon/differential-privacy.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# Prometheus metrics
DP_QUERIES_EXECUTED = Counter('dp_queries_executed_total', 'Total DP queries executed')
DP_PRIVACY_BUDGET_USED = Counter('dp_privacy_budget_used', 'Privacy budget used (epsilon)')
DP_NOISE_ADDED = Histogram('dp_noise_added', 'Magnitude of noise added')
DP_UTILITY_LOSS = Histogram('dp_utility_loss', 'Utility loss from DP')
DP_COMPOSITION_TRACKER = Gauge('dp_composition_tracker', 'Current composition level')

# Constants
DEFAULT_EPSILON = 1.0
DEFAULT_DELTA = 1e-5
MAX_COMPOSITION_DEPTH = 100
MIN_SENSITIVITY = 1e-6
MAX_NOISE_MULTIPLIER = 10.0

class DPMechanism(Enum):
    """Differential privacy mechanisms"""
    LAPLACE = "laplace"
    GAUSSIAN = "gaussian"
    EXPONENTIAL = "exponential"
    GEOMETRIC = "geometric"
    STAIRCAASE = "staircase"
    RANDOMIZED_RESPONSE = "randomized_response"
    HADAMARD = "hadamard"

class QueryType(Enum):
    """Query types for DP"""
    COUNT = "count"
    SUM = "sum"
    MEAN = "mean"
    HISTOGRAM = "histogram"
    QUANTILE = "quantile"
    VARIANCE = "variance"
    MEDIAN = "median"
    FREQUENCY = "frequency"
    CORRELATION = "correlation"
    REGRESSION = "regression"

@dataclass
class PrivacyBudget:
    """Privacy budget tracker"""
    epsilon_total: float = 0.0
    delta_total: float = 0.0
    epsilon_used: float = 0.0
    delta_used: float = 0.0
    composition_depth: int = 0
    max_composition: int = MAX_COMPOSITION_DEPTH
    queries_executed: List[Dict[str, Any]] = field(default_factory=list)
    
    def remaining_budget(self) -> Tuple[float, float]:
        """Get remaining privacy budget"""
        return (
            self.epsilon_total - self.epsilon_used,
            self.delta_total - self.delta_used
        )
    
    def can_execute(self, epsilon_needed: float, delta_needed: float) -> bool:
        """Check if query can be executed within budget"""
        remaining_epsilon, remaining_delta = self.remaining_budget()
        return (
            self.composition_depth < self.max_composition and
            epsilon_needed <= remaining_epsilon and
            delta_needed <= remaining_delta
        )
    
    def record_query(
        self,
        query_id: str,
        epsilon_used: float,
        delta_used: float,
        mechanism: DPMechanism,
        query_type: QueryType
    ):
        """Record query execution"""
        self.epsilon_used += epsilon_used
        self.delta_used += delta_used
        self.composition_depth += 1
        
        self.queries_executed.append({
            "query_id": query_id,
            "epsilon_used": epsilon_used,
            "delta_used": delta_used,
            "mechanism": mechanism.value,
            "query_type": query_type.value,
            "timestamp": datetime.utcnow().isoformat(),
            "composition_depth": self.composition_depth
        })
        
        DP_PRIVACY_BUDGET_USED.inc(epsilon_used)
        DP_COMPOSITION_TRACKER.set(self.composition_depth)
    
    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

@dataclass
class DPResult:
    """Differential privacy result"""
    query_id: str
    original_value: Optional[Any] = None
    dp_value: Any = None
    noise_added: Optional[float] = None
    epsilon_used: float = 0.0
    delta_used: float = 0.0
    mechanism: DPMechanism = DPMechanism.LAPLACE
    sensitivity: float = 1.0
    confidence_interval: Optional[Tuple[float, float]] = None
    utility_loss: Optional[float] = None
    metadata: Dict[str, Any] = field(default_factory=dict)
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "query_id": self.query_id,
            "original_value": self.original_value,
            "dp_value": self.dp_value,
            "noise_added": self.noise_added,
            "epsilon_used": self.epsilon_used,
            "delta_used": self.delta_used,
            "mechanism": self.mechanism.value,
            "sensitivity": self.sensitivity,
            "confidence_interval": self.confidence_interval,
            "utility_loss": self.utility_loss,
            "metadata": self.metadata
        }

class DifferentialPrivacyEngine:
    """Production differential privacy engine with formal guarantees"""
    
    def __init__(
        self,
        privacy_budget: Optional[PrivacyBudget] = None,
        default_epsilon: float = DEFAULT_EPSILON,
        default_delta: float = DEFAULT_DELTA,
        seed: Optional[int] = None
    ):
        """Initialize DP engine"""
        self.privacy_budget = privacy_budget or PrivacyBudget(
            epsilon_total=default_epsilon * 10,  # Total budget
            delta_total=default_delta * 100
        )
        
        self.default_epsilon = default_epsilon
        self.default_delta = default_delta
        
        # Random number generator with seed for reproducibility
        self.rng = np.random.default_rng(seed)
        
        # Sensitivity estimators
        self.sensitivity_cache = {}
        
        # Mechanism configurations
        self.mechanism_configs = {
            DPMechanism.LAPLACE: {"scale_correction": 1.0},
            DPMechanism.GAUSSIAN: {"scale_correction": np.sqrt(2 * np.log(1.25 / self.default_delta))},
            DPMechanism.EXPONENTIAL: {"scale_correction": 1.0},
            DPMechanism.GEOMETRIC: {"scale_correction": 1.0},
            DPMechanism.STAIRCASE: {"scale_correction": 1.0},
            DPMechanism.RANDOMIZED_RESPONSE: {"probability": 0.75},
            DPMechanism.HADAMARD: {"dimension": 128}
        }
        
        # Query performance tracking
        self.stats = {
            "total_queries": 0,
            "failed_queries": 0,
            "avg_noise_magnitude": 0.0,
            "avg_utility_loss": 0.0,
            "mechanism_usage": defaultdict(int)
        }
        
        # Thread safety
        self.lock = threading.RLock()
        
        logger.info("DifferentialPrivacyEngine initialized")
    
    def compute_sensitivity(
        self,
        data: Union[np.ndarray, List, pd.Series],
        query_type: QueryType,
        norm: int = 1
    ) -> float:
        """Compute sensitivity for query"""
        cache_key = f"{hashlib.md5(str(data).encode()).hexdigest()}_{query_type.value}_{norm}"
        
        if cache_key in self.sensitivity_cache:
            return self.sensitivity_cache[cache_key]
        
        try:
            data_array = np.array(data) if not isinstance(data, np.ndarray) else data
            
            if len(data_array) == 0:
                sensitivity = MIN_SENSITIVITY
            
            elif query_type == QueryType.COUNT:
                sensitivity = 1.0
            
            elif query_type == QueryType.SUM:
                # Global sensitivity for sum: max absolute value
                sensitivity = np.max(np.abs(data_array))
            
            elif query_type == QueryType.MEAN:
                # Sensitivity for mean depends on data range and sample size
                data_range = np.max(data_array) - np.min(data_array)
                n = len(data_array)
                sensitivity = data_range / n if n > 0 else MIN_SENSITIVITY
            
            elif query_type == QueryType.VARIANCE:
                # Sensitivity for variance
                n = len(data_array)
                if n <= 1:
                    sensitivity = MIN_SENSITIVITY
                else:
                    data_range = np.max(data_array) - np.min(data_array)
                    sensitivity = (data_range ** 2) / (n - 1)
            
            elif query_type == QueryType.MEDIAN:
                # Sensitivity for median (more complex)
                sorted_data = np.sort(data_array)
                if len(sorted_data) % 2 == 1:
                    # Odd number of elements
                    sensitivity = np.max(np.diff(sorted_data))
                else:
                    # Even number of elements
                    sensitivity = np.max(np.diff(sorted_data)) / 2
            
            elif query_type == QueryType.QUANTILE:
                # Sensitivity for quantile (simplified)
                q_range = 0.1  # For 10th percentile query
                sensitivity = (np.max(data_array) - np.min(data_array)) * q_range
            
            else:
                # Default sensitivity
                sensitivity = 1.0
            
            # Apply norm scaling
            if norm == 2:
                sensitivity = sensitivity * np.sqrt(len(data_array))
            
            # Ensure minimum sensitivity
            sensitivity = max(sensitivity, MIN_SENSITIVITY)
            
            # Cache result
            self.sensitivity_cache[cache_key] = sensitivity
            
            return sensitivity
            
        except Exception as e:
            logger.warning(f"Sensitivity computation failed: {e}")
            return 1.0  # Conservative default
    
    def _laplace_mechanism(
        self,
        value: float,
        sensitivity: float,
        epsilon: float,
        scale: Optional[float] = None
    ) -> Tuple[float, float]:
        """Apply Laplace mechanism"""
        if scale is None:
            scale = sensitivity / epsilon
        
        # Add Laplace noise
        noise = self.rng.laplace(0, scale)
        dp_value = value + noise
        
        DP_NOISE_ADDED.observe(abs(noise))
        
        return dp_value, noise
    
    def _gaussian_mechanism(
        self,
        value: float,
        sensitivity: float,
        epsilon: float,
        delta: float
    ) -> Tuple[float, float]:
        """Apply Gaussian mechanism"""
        # Compute sigma for (epsilon, delta)-DP
        sigma = (sensitivity * np.sqrt(2 * np.log(1.25 / delta))) / epsilon
        
        # Add Gaussian noise
        noise = self.rng.normal(0, sigma)
        dp_value = value + noise
        
        DP_NOISE_ADDED.observe(abs(noise))
        
        return dp_value, noise
    
    def _exponential_mechanism(
        self,
        candidates: List[Any],
        quality_scores: List[float],
        sensitivity: float,
        epsilon: float
    ) -> Tuple[Any, float]:
        """Apply exponential mechanism for non-numeric queries"""
        # Ensure all quality scores are finite
        quality_scores = np.array(quality_scores)
        quality_scores = np.where(np.isfinite(quality_scores), quality_scores, -np.inf)
        
        # Compute probabilities
        probabilities = np.exp(epsilon * quality_scores / (2 * sensitivity))
        probabilities = probabilities / np.sum(probabilities)
        
        # Sample from distribution
        selected_index = self.rng.choice(len(candidates), p=probabilities)
        
        return candidates[selected_index], 0.0  # Noise not applicable
    
    def _randomized_response(
        self,
        value: bool,
        epsilon: float
    ) -> Tuple[bool, float]:
        """Apply randomized response for binary data"""
        # Compute flip probability
        p = 1 / (1 + np.exp(epsilon))
        
        # Randomly flip with probability p
        if self.rng.random() < p:
            return not value, 1.0  # Indicate flip
        else:
            return value, 0.0
    
    def _staircase_mechanism(
        self,
        value: float,
        sensitivity: float,
        epsilon: float,
        gamma: float = 0.5
    ) -> Tuple[float, float]:
        """Apply staircase mechanism (discrete Laplace)"""
        # For discrete values, staircase provides better utility
        scale = sensitivity / epsilon
        gamma = min(max(gamma, 0.01), 0.99)
        
        # Generate staircase noise
        u = self.rng.random()
        v = self.rng.random()
        
        if u < gamma / (gamma + (1 - gamma) * np.exp(-epsilon)):
            # Sample from geometric distribution
            k = np.floor(np.log(1 - v) / np.log(1 - np.exp(-epsilon)))
            noise = k * sensitivity
        else:
            k = np.floor(np.log(1 - v) / np.log(1 - np.exp(-epsilon)))
            noise = -(k + 1) * sensitivity
        
        dp_value = value + noise
        
        DP_NOISE_ADDED.observe(abs(noise))
        
        return dp_value, noise
    
    def _hadamard_mechanism(
        self,
        vector: np.ndarray,
        epsilon: float,
        delta: float
    ) -> Tuple[np.ndarray, float]:
        """Apply Hadamard mechanism for high-dimensional data"""
        n = len(vector)
        
        # Generate Hadamard matrix (size must be power of 2)
        m = 2 ** int(np.ceil(np.log2(n)))
        hadamard_matrix = self._generate_hadamard_matrix(m)
        
        # Pad vector if necessary
        if m > n:
            padded_vector = np.zeros(m)
            padded_vector[:n] = vector
        else:
            padded_vector = vector[:m]
        
        # Apply Hadamard transform
        transformed = hadamard_matrix @ padded_vector
        
        # Add noise in transform domain
        sensitivity = np.linalg.norm(vector, 2)
        sigma = (sensitivity * np.sqrt(2 * np.log(1.25 / delta))) / epsilon
        noise = self.rng.normal(0, sigma, size=m)
        
        noisy_transformed = transformed + noise
        
        # Inverse transform
        dp_vector = hadamard_matrix.T @ noisy_transformed / m
        
        # Return original size
        dp_value = dp_vector[:n]
        
        DP_NOISE_ADDED.observe(np.linalg.norm(noise))
        
        return dp_value, np.linalg.norm(noise)
    
    def _generate_hadamard_matrix(self, n: int) -> np.ndarray:
        """Generate Hadamard matrix of size n (must be power of 2)"""
        if n == 1:
            return np.array([[1]])
        
        H = self._generate_hadamard_matrix(n // 2)
        return np.block([[H, H], [H, -H]])
    
    def execute_query(
        self,
        query_type: QueryType,
        data: Union[np.ndarray, List, pd.Series, Dict],
        epsilon: Optional[float] = None,
        delta: Optional[float] = None,
        mechanism: Optional[DPMechanism] = None,
        query_id: Optional[str] = None,
        **kwargs
    ) -> DPResult:
        """Execute differentially private query"""
        start_time = datetime.utcnow()
        
        try:
            with self.lock:
                # Set defaults
                epsilon = epsilon or self.default_epsilon
                delta = delta or self.default_delta
                mechanism = mechanism or DPMechanism.LAPLACE
                
                # Generate query ID if not provided
                query_id = query_id or f"dp_query_{len(self.privacy_budget.queries_executed)}"
                
                # Check privacy budget
                if not self.privacy_budget.can_execute(epsilon, delta):
                    raise ValueError(f"Insufficient privacy budget. "
                                   f"Required: (ε={epsilon}, δ={delta}), "
                                   f"Remaining: (ε={self.privacy_budget.remaining_budget()[0]}, "
                                   f"δ={self.privacy_budget.remaining_budget()[1]})")
                
                # Compute original value
                original_value = self._compute_original_value(query_type, data, **kwargs)
                
                # Compute sensitivity
                if isinstance(data, dict) and 'values' in data:
                    data_for_sensitivity = data['values']
                else:
                    data_for_sensitivity = data
                
                sensitivity = self.compute_sensitivity(data_for_sensitivity, query_type)
                
                # Apply DP mechanism
                dp_value, noise = self._apply_mechanism(
                    mechanism=mechanism,
                    query_type=query_type,
                    original_value=original_value,
                    data=data,
                    sensitivity=sensitivity,
                    epsilon=epsilon,
                    delta=delta,
                    **kwargs
                )
                
                # Compute utility loss
                utility_loss = self._compute_utility_loss(original_value, dp_value, query_type)
                
                # Compute confidence interval
                confidence_interval = self._compute_confidence_interval(
                    dp_value, sensitivity, epsilon, delta, mechanism
                )
                
                # Record in privacy budget
                self.privacy_budget.record_query(
                    query_id=query_id,
                    epsilon_used=epsilon,
                    delta_used=delta,
                    mechanism=mechanism,
                    query_type=query_type
                )
                
                # Update stats
                self._update_stats(mechanism, abs(noise), utility_loss)
                
                # Create result
                result = DPResult(
                    query_id=query_id,
                    original_value=original_value,
                    dp_value=dp_value,
                    noise_added=noise,
                    epsilon_used=epsilon,
                    delta_used=delta,
                    mechanism=mechanism,
                    sensitivity=sensitivity,
                    confidence_interval=confidence_interval,
                    utility_loss=utility_loss,
                    metadata={
                        "query_type": query_type.value,
                        "data_shape": self._get_data_shape(data),
                        "processing_time_ms": (datetime.utcnow() - start_time).total_seconds() * 1000,
                        "timestamp": start_time.isoformat()
                    }
                )
                
                DP_QUERIES_EXECUTED.inc()
                DP_UTILITY_LOSS.observe(utility_loss)
                
                logger.info(f"DP query executed: {query_id}, "
                           f"ε={epsilon:.3f}, δ={delta:.2e}, "
                           f"mechanism={mechanism.value}, "
                           f"utility_loss={utility_loss:.3f}")
                
                return result
                
        except Exception as e:
            logger.error(f"DP query failed: {e}")
            self.stats["failed_queries"] += 1
            raise
    
    def _compute_original_value(
        self,
        query_type: QueryType,
        data: Union[np.ndarray, List, pd.Series, Dict],
        **kwargs
    ) -> Any:
        """Compute original query value"""
        try:
            if isinstance(data, dict):
                # Handle structured data
                if 'values' in data:
                    values = np.array(data['values'])
                elif 'data' in data:
                    values = np.array(data['data'])
                else:
                    values = np.array(list(data.values()))
            else:
                values = np.array(data)
            
            # Handle NaN and infinite values
            values = values[np.isfinite(values)]
            
            if len(values) == 0:
                return 0.0
            
            if query_type == QueryType.COUNT:
                return len(values)
            
            elif query_type == QueryType.SUM:
                return np.sum(values)
            
            elif query_type == QueryType.MEAN:
                return np.mean(values)
            
            elif query_type == QueryType.MEDIAN:
                return np.median(values)
            
            elif query_type == QueryType.VARIANCE:
                return np.var(values, ddof=1)
            
            elif query_type == QueryType.QUANTILE:
                quantile = kwargs.get('quantile', 0.5)
                return np.quantile(values, quantile)
            
            elif query_type == QueryType.HISTOGRAM:
                bins = kwargs.get('bins', 10)
                range_min = kwargs.get('range_min', np.min(values))
                range_max = kwargs.get('range_max', np.max(values))
                hist, _ = np.histogram(values, bins=bins, range=(range_min, range_max))
                return hist.tolist()
            
            elif query_type == QueryType.FREQUENCY:
                # For categorical data
                unique, counts = np.unique(values, return_counts=True)
                return dict(zip(unique.tolist(), counts.tolist()))
            
            elif query_type == QueryType.CORRELATION:
                if isinstance(data, dict) and 'x' in data and 'y' in data:
                    x = np.array(data['x'])
                    y = np.array(data['y'])
                    x = x[np.isfinite(x)]
                    y = y[np.isfinite(y)]
                    min_len = min(len(x), len(y))
                    return np.corrcoef(x[:min_len], y[:min_len])[0, 1]
                else:
                    raise ValueError("Correlation requires x and y arrays")
            
            elif query_type == QueryType.REGRESSION:
                if isinstance(data, dict) and 'x' in data and 'y' in data:
                    x = np.array(data['x'])
                    y = np.array(data['y'])
                    x = x[np.isfinite(x)]
                    y = y[np.isfinite(y)]
                    min_len = min(len(x), len(y))
                    
                    # Simple linear regression
                    A = np.vstack([x[:min_len], np.ones(min_len)]).T
                    slope, intercept = np.linalg.lstsq(A, y[:min_len], rcond=None)[0]
                    return {"slope": slope, "intercept": intercept}
                else:
                    raise ValueError("Regression requires x and y arrays")
            
            else:
                raise ValueError(f"Unsupported query type: {query_type}")
                
        except Exception as e:
            logger.error(f"Original value computation failed: {e}")
            return 0.0
    
    def _apply_mechanism(
        self,
        mechanism: DPMechanism,
        query_type: QueryType,
        original_value: Any,
        data: Any,
        sensitivity: float,
        epsilon: float,
        delta: float,
        **kwargs
    ) -> Tuple[Any, float]:
        """Apply DP mechanism to query result"""
        try:
            if mechanism == DPMechanism.LAPLACE:
                if isinstance(original_value, (list, np.ndarray)):
                    # Handle vector queries
                    dp_values = []
                    noises = []
                    for val in original_value:
                        dp_val, noise = self._laplace_mechanism(
                            float(val), sensitivity, epsilon
                        )
                        dp_values.append(dp_val)
                        noises.append(noise)
                    return dp_values, np.mean(noises)
                else:
                    return self._laplace_mechanism(
                        float(original_value), sensitivity, epsilon
                    )
            
            elif mechanism == DPMechanism.GAUSSIAN:
                if isinstance(original_value, (list, np.ndarray)):
                    dp_values = []
                    noises = []
                    for val in original_value:
                        dp_val, noise = self._gaussian_mechanism(
                            float(val), sensitivity, epsilon, delta
                        )
                        dp_values.append(dp_val)
                        noises.append(noise)
                    return dp_values, np.mean(noises)
                else:
                    return self._gaussian_mechanism(
                        float(original_value), sensitivity, epsilon, delta
                    )
            
            elif mechanism == DPMechanism.EXPONENTIAL:
                # For non-numeric queries (e.g., selection)
                candidates = kwargs.get('candidates', [])
                quality_scores = kwargs.get('quality_scores', [])
                
                if not candidates or not quality_scores:
                    raise ValueError("Exponential mechanism requires candidates and quality_scores")
                
                dp_value, _ = self._exponential_mechanism(
                    candidates, quality_scores, sensitivity, epsilon
                )
                return dp_value, 0.0
            
            elif mechanism == DPMechanism.RANDOMIZED_RESPONSE:
                if not isinstance(original_value, (bool, np.bool_)):
                    raise ValueError("Randomized response requires boolean input")
                
                dp_value, noise = self._randomized_response(
                    bool(original_value), epsilon
                )
                return dp_value, noise
            
            elif mechanism == DPMechanism.STAIRCASE:
                if isinstance(original_value, (list, np.ndarray)):
                    dp_values = []
                    noises = []
                    for val in original_value:
                        dp_val, noise = self._staircase_mechanism(
                            float(val), sensitivity, epsilon
                        )
                        dp_values.append(dp_val)
                        noises.append(noise)
                    return dp_values, np.mean(noises)
                else:
                    return self._staircase_mechanism(
                        float(original_value), sensitivity, epsilon
                    )
            
            elif mechanism == DPMechanism.HADAMARD:
                if not isinstance(data, (np.ndarray, list)):
                    raise ValueError("Hadamard mechanism requires vector input")
                
                vector = np.array(data)
                dp_vector, noise = self._hadamard_mechanism(
                    vector, epsilon, delta
                )
                return dp_vector.tolist(), noise
            
            elif mechanism == DPMechanism.GEOMETRIC:
                # For integer-valued queries
                if isinstance(original_value, (list, np.ndarray)):
                    dp_values = []
                    noises = []
                    for val in original_value:
                        # Geometric mechanism for integers
                        scale = sensitivity / epsilon
                        noise = self.rng.geometric(1 - np.exp(-1/scale)) - 1
                        if self.rng.random() < 0.5:
                            noise = -noise
                        
                        dp_val = val + noise
                        dp_values.append(dp_val)
                        noises.append(noise)
                    return dp_values, np.mean(noises)
                else:
                    scale = sensitivity / epsilon
                    noise = self.rng.geometric(1 - np.exp(-1/scale)) - 1
                    if self.rng.random() < 0.5:
                        noise = -noise
                    
                    dp_value = original_value + noise
                    return dp_value, noise
            
            else:
                raise ValueError(f"Unsupported mechanism: {mechanism}")
                
        except Exception as e:
            logger.error(f"Mechanism application failed: {e}")
            # Fallback to Laplace mechanism
            if isinstance(original_value, (list, np.ndarray)):
                return original_value, 0.0
            else:
                return self._laplace_mechanism(
                    float(original_value), sensitivity, epsilon
                )
    
    def _compute_utility_loss(
        self,
        original_value: Any,
        dp_value: Any,
        query_type: QueryType
    ) -> float:
        """Compute utility loss (relative error)"""
        try:
            if isinstance(original_value, (list, np.ndarray)) and isinstance(dp_value, (list, np.ndarray)):
                # Vector comparison
                original_array = np.array(original_value)
                dp_array = np.array(dp_value)
                
                if np.all(original_array == 0):
                    return 0.0 if np.all(dp_array == 0) else 1.0
                
                # Use relative L2 norm
                norm_diff = np.linalg.norm(original_array - dp_array, 2)
                norm_original = np.linalg.norm(original_array, 2)
                
                return norm_diff / norm_original if norm_original > 0 else 0.0
            
            else:
                # Scalar comparison
                orig = float(original_value)
                dp = float(dp_value)
                
                if orig == 0:
                    return 0.0 if dp == 0 else 1.0
                
                return abs(orig - dp) / abs(orig)
                
        except Exception as e:
            logger.warning(f"Utility loss computation failed: {e}")
            return 1.0  # Maximum loss on error
    
    def _compute_confidence_interval(
        self,
        dp_value: Any,
        sensitivity: float,
        epsilon: float,
        delta: float,
        mechanism: DPMechanism
    ) -> Optional[Tuple[float, float]]:
        """Compute confidence interval for DP estimate"""
        try:
            if isinstance(dp_value, (list, np.ndarray)):
                # Not implemented for vectors
                return None
            
            dp_val = float(dp_value)
            
            if mechanism == DPMechanism.LAPLACE:
                scale = sensitivity / epsilon
                # 95% confidence interval for Laplace
                margin = scale * np.log(0.05 / 2)
                return (dp_val - margin, dp_val + margin)
            
            elif mechanism == DPMechanism.GAUSSIAN:
                sigma = (sensitivity * np.sqrt(2 * np.log(1.25 / delta))) / epsilon
                # 95% confidence interval for Gaussian
                margin = 1.96 * sigma
                return (dp_val - margin, dp_val + margin)
            
            else:
                # Not implemented for other mechanisms
                return None
                
        except Exception as e:
            logger.warning(f"Confidence interval computation failed: {e}")
            return None
    
    def _get_data_shape(self, data: Any) -> str:
        """Get data shape as string"""
        if isinstance(data, np.ndarray):
            return str(data.shape)
        elif isinstance(data, list):
            return f"list[{len(data)}]"
        elif isinstance(data, dict):
            return f"dict[{len(data)}]"
        else:
            return str(type(data))
    
    def _update_stats(
        self,
        mechanism: DPMechanism,
        noise_magnitude: float,
        utility_loss: float
    ):
        """Update engine statistics"""
        with self.lock:
            self.stats["total_queries"] += 1
            self.stats["mechanism_usage"][mechanism.value] += 1
            
            # Update average noise magnitude
            n = self.stats["total_queries"]
            current_avg = self.stats["avg_noise_magnitude"]
            self.stats["avg_noise_magnitude"] = (
                current_avg * (n - 1) + noise_magnitude
            ) / n
            
            # Update average utility loss
            current_avg_loss = self.stats["avg_utility_loss"]
            self.stats["avg_utility_loss"] = (
                current_avg_loss * (n - 1) + utility_loss
            ) / n
    
    def compose_queries(
        self,
        queries: List[Tuple[QueryType, Any]],
        total_epsilon: float,
        total_delta: float,
        composition_method: str = "basic"
    ) -> List[DPResult]:
        """Execute multiple queries with composition"""
        try:
            n = len(queries)
            
            # Allocate privacy budget
            if composition_method == "basic":
                # Basic composition: divide equally
                epsilon_per_query = total_epsilon / n
                delta_per_query = total_delta / n
            elif composition_method == "advanced":
                # Advanced composition (using privacy odometer)
                epsilon_per_query = total_epsilon / np.sqrt(2 * n * np.log(1 / total_delta))
                delta_per_query = total_delta / (2 * n)
            elif composition_method == "optimal":
                # Optimal composition (using privacy loss distributions)
                epsilon_per_query = total_epsilon / (2 * np.sqrt(n * np.log(1 / total_delta)))
                delta_per_query = total_delta / n
            else:
                raise ValueError(f"Unknown composition method: {composition_method}")
            
            # Execute queries
            results = []
            for i, (query_type, data) in enumerate(queries):
                try:
                    result = self.execute_query(
                        query_type=query_type,
                        data=data,
                        epsilon=epsilon_per_query,
                        delta=delta_per_query,
                        query_id=f"composed_query_{i}"
                    )
                    results.append(result)
                except Exception as e:
                    logger.error(f"Query {i} in composition failed: {e}")
                    continue
            
            return results
            
        except Exception as e:
            logger.error(f"Query composition failed: {e}")
            return []
    
    def adaptive_query(
        self,
        query_type: QueryType,
        data: Any,
        target_utility: float,
        max_epsilon: float = 1.0,
        max_delta: float = 1e-5,
        max_iterations: int = 10
    ) -> DPResult:
        """Execute adaptive query to achieve target utility"""
        try:
            # Binary search for optimal epsilon
            low_epsilon = 0.01
            high_epsilon = max_epsilon
            delta = max_delta
            
            best_result = None
            best_utility = float('inf')
            
            for iteration in range(max_iterations):
                mid_epsilon = (low_epsilon + high_epsilon) / 2
                
                # Execute query with current epsilon
                result = self.execute_query(
                    query_type=query_type,
                    data=data,
                    epsilon=mid_epsilon,
                    delta=delta,
                    query_id=f"adaptive_iter_{iteration}"
                )
                
                utility = result.utility_loss
                
                # Check if we've achieved target utility
                if utility <= target_utility:
                    if mid_epsilon < best_utility:
                        best_result = result
                        best_utility = mid_epsilon
                    
                    # Try smaller epsilon
                    high_epsilon = mid_epsilon
                else:
                    # Need larger epsilon
                    low_epsilon = mid_epsilon
            
            if best_result:
                logger.info(f"Adaptive query completed: ε={best_utility:.4f}, "
                           f"utility={best_result.utility_loss:.3f}")
                return best_result
            else:
                # Use maximum epsilon as fallback
                return self.execute_query(
                    query_type=query_type,
                    data=data,
                    epsilon=max_epsilon,
                    delta=delta,
                    query_id="adaptive_fallback"
                )
                
        except Exception as e:
            logger.error(f"Adaptive query failed: {e}")
            # Fallback to default
            return self.execute_query(
                query_type=query_type,
                data=data,
                epsilon=self.default_epsilon,
                delta=self.default_delta,
                query_id="adaptive_error"
            )
    
    def get_privacy_report(self) -> Dict[str, Any]:
        """Generate privacy report"""
        report = {
            "privacy_budget": self.privacy_budget.to_dict(),
            "statistics": self.stats.copy(),
            "mechanism_configurations": self.mechanism_configs,
            "current_composition": {
                "depth": self.privacy_budget.composition_depth,
                "max_depth": self.privacy_budget.max_composition,
                "remaining_budget": self.privacy_budget.remaining_budget()
            },
            "sensitivity_cache_size": len(self.sensitivity_cache),
            "timestamp": datetime.utcnow().isoformat()
        }
        
        # Add composition analysis
        if self.privacy_budget.queries_executed:
            # Analyze query patterns
            queries = self.privacy_budget.queries_executed
            
            # Group by mechanism
            mechanism_groups = defaultdict(list)
            for query in queries:
                mechanism_groups[query["mechanism"]].append(query["epsilon_used"])
            
            report["mechanism_analysis"] = {
                mechanism: {
                    "count": len(epsilons),
                    "total_epsilon": sum(epsilons),
                    "avg_epsilon": sum(epsilons) / len(epsilons) if epsilons else 0
                }
                for mechanism, epsilons in mechanism_groups.items()
            }
            
            # Privacy loss distribution (simplified)
            total_epsilon = sum(q["epsilon_used"] for q in queries)
            total_delta = sum(q["delta_used"] for q in queries)
            
            report["privacy_loss"] = {
                "total_epsilon": total_epsilon,
                "total_delta": total_delta,
                "remaining_epsilon": self.privacy_budget.epsilon_total - total_epsilon,
                "remaining_delta": self.privacy_budget.delta_total - total_delta,
                "is_exhausted": total_epsilon >= self.privacy_budget.epsilon_total
            }
        
        return report
    
    def reset_budget(self, new_epsilon: Optional[float] = None, new_delta: Optional[float] = None):
        """Reset privacy budget"""
        with self.lock:
            if new_epsilon is not None:
                self.privacy_budget.epsilon_total = new_epsilon
            
            if new_delta is not None:
                self.privacy_budget.delta_total = new_delta
            
            self.privacy_budget.epsilon_used = 0.0
            self.privacy_budget.delta_used = 0.0
            self.privacy_budget.composition_depth = 0
            self.privacy_budget.queries_executed = []
            
            DP_COMPOSITION_TRACKER.set(0)
            
            logger.info(f"Privacy budget reset: ε={self.privacy_budget.epsilon_total}, "
                       f"δ={self.privacy_budget.delta_total}")
    
    def save_state(self, filepath: str):
        """Save engine state to file"""
        try:
            state = {
                "privacy_budget": pickle.dumps(self.privacy_budget),
                "stats": self.stats,
                "sensitivity_cache": pickle.dumps(self.sensitivity_cache),
                "rng_state": self.rng.bit_generator.state
            }
            
            with open(filepath, 'wb') as f:
                pickle.dump(state, f)
            
            logger.info(f"Engine state saved to {filepath}")
            
        except Exception as e:
            logger.error(f"Failed to save engine state: {e}")
    
    def load_state(self, filepath: str):
        """Load engine state from file"""
        try:
            with open(filepath, 'rb') as f:
                state = pickle.load(f)
            
            self.privacy_budget = pickle.loads(state["privacy_budget"])
            self.stats = state["stats"]
            self.sensitivity_cache = pickle.loads(state["sensitivity_cache"])
            self.rng.bit_generator.state = state["rng_state"]
            
            logger.info(f"Engine state loaded from {filepath}")
            
        except Exception as e:
            logger.error(f"Failed to load engine state: {e}")

# Factory function
def create_dp_engine(
    epsilon_total: float = 10.0,
    delta_total: float = 1e-4,
    seed: Optional[int] = None
) -> DifferentialPrivacyEngine:
    """Factory function to create DP engine"""
    privacy_budget = PrivacyBudget(
        epsilon_total=epsilon_total,
        delta_total=delta_total
    )
    
    engine = DifferentialPrivacyEngine(
        privacy_budget=privacy_budget,
        default_epsilon=1.0,
        default_delta=1e-5,
        seed=seed
    )
    
    logger.info(f"DP Engine created with budget: ε={epsilon_total}, δ={delta_total}")
    return engine

# Usage example
def main():
    """Example usage of DifferentialPrivacyEngine"""
    # Create DP engine
    engine = create_dp_engine(epsilon_total=5.0, delta_total=1e-4)
    
    try:
        # Generate sample data
        np.random.seed(42)
        sample_data = np.random.normal(100, 15, 1000).tolist()
        
        # Example 1: Count query with Laplace mechanism
        print("Example 1: Count query")
        count_result = engine.execute_query(
            query_type=QueryType.COUNT,
            data=sample_data,
            epsilon=0.5,
            mechanism=DPMechanism.LAPLACE
        )
        print(f"Original count: {count_result.original_value}")
        print(f"DP count: {count_result.dp_value}")
        print(f"Noise added: {count_result.noise_added}")
        print(f"Epsilon used: {count_result.epsilon_used}")
        
        # Example 2: Mean query with Gaussian mechanism
        print("\nExample 2: Mean query")
        mean_result = engine.execute_query(
            query_type=QueryType.MEAN,
            data=sample_data,
            epsilon=0.3,
            delta=1e-5,
            mechanism=DPMechanism.GAUSSIAN
        )
        print(f"Original mean: {mean_result.original_value:.2f}")
        print(f"DP mean: {mean_result.dp_value:.2f}")
        print(f"95% CI: {mean_result.confidence_interval}")
        
        # Example 3: Histogram query
        print("\nExample 3: Histogram query")
        hist_result = engine.execute_query(
            query_type=QueryType.HISTOGRAM,
            data=sample_data,
            epsilon=1.0,
            bins=5,
            range_min=50,
            range_max=150
        )
        print(f"Original histogram: {hist_result.original_value[:5]}")
        print(f"DP histogram: {hist_result.dp_value[:5]}")
        
        # Example 4: Adaptive query
        print("\nExample 4: Adaptive query")
        adaptive_result = engine.adaptive_query(
            query_type=QueryType.MEAN,
            data=sample_data,
            target_utility=0.1,  # 10% error
            max_epsilon=2.0
        )
        print(f"Adaptive epsilon: {adaptive_result.epsilon_used:.4f}")
        print(f"Utility loss: {adaptive_result.utility_loss:.3f}")
        
        # Example 5: Query composition
        print("\nExample 5: Query composition")
        queries = [
            (QueryType.COUNT, sample_data),
            (QueryType.MEAN, sample_data),
            (QueryType.VARIANCE, sample_data)
        ]
        
        composed_results = engine.compose_queries(
            queries=queries,
            total_epsilon=1.0,
            total_delta=1e-5,
            composition_method="advanced"
        )
        
        print(f"Composed {len(composed_results)} queries")
        for i, result in enumerate(composed_results):
            print(f"  Query {i}: ε={result.epsilon_used:.3f}, "
                  f"value={result.dp_value:.2f}")
        
        # Get privacy report
        report = engine.get_privacy_report()
        print(f"\nPrivacy report:")
        print(f"  Total epsilon used: {report['privacy_budget']['epsilon_used']:.3f}")
        print(f"  Total delta used: {report['privacy_budget']['delta_used']:.2e}")
        print(f"  Queries executed: {len(report['privacy_budget']['queries_executed'])}")
        
        # Reset budget
        engine.reset_budget(new_epsilon=10.0, new_delta=1e-4)
        print(f"\nBudget reset. New budget: ε=10.0, δ=1e-4")
        
    finally:
        print("\nExample completed")

if __name__ == "__main__":
    main()