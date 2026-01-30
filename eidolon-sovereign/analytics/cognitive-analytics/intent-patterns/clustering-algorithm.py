"""
EIDOLON Intent Pattern Clustering Engine
Version: 3.2.1
Last Updated: 2024-12-15

Advanced clustering algorithms for biometric intent patterns with
adaptive learning and real-time evolution tracking.
"""

import numpy as np
import pandas as pd
from dataclasses import dataclass, field
from typing import Dict, List, Tuple, Optional, Any, Set
from collections import defaultdict, deque
from datetime import datetime, timedelta
import json
import pickle
from enum import Enum
import hashlib
import logging
from concurrent.futures import ThreadPoolExecutor
import asyncio

# External imports for advanced clustering
from sklearn.cluster import DBSCAN, HDBSCAN, OPTICS, SpectralClustering
from sklearn.mixture import GaussianMixture
from sklearn.metrics import silhouette_score, calinski_harabasz_score, davies_bouldin_score
from sklearn.decomposition import PCA, TSNE, UMAP
from sklearn.preprocessing import StandardScaler, RobustScaler
from sklearn.manifold import Isomap, LocallyLinearEmbedding
from scipy.spatial.distance import cdist, pdist
from scipy.cluster.hierarchy import linkage, fcluster
from scipy.sparse import csr_matrix
import hdbscan

# Custom imports
from ..neural_processor.cuda_core.models.intent_predictor.architecture import IntentEncoder

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class ClusterType(Enum):
    """Types of intent clusters"""
    COGNITIVE_FOCUS = "cognitive_focus"
    EMOTIONAL_STATE = "emotional_state"
    PHYSIOLOGICAL = "physiological"
    BEHAVIORAL = "behavioral"
    HYBRID = "hybrid"
    EMERGENT = "emergent"
    DECAYING = "decaying"
    STABLE = "stable"


@dataclass
class IntentPattern:
    """Represents a single intent pattern"""
    pattern_id: str
    features: np.ndarray
    metadata: Dict[str, Any]
    timestamp: datetime
    confidence: float
    biometric_modalities: List[str]
    cognitive_signature: str
    session_id: str
    user_id_hash: str
    
    def __post_init__(self):
        if isinstance(self.features, list):
            self.features = np.array(self.features)
    
    def to_dict(self):
        return {
            "pattern_id": self.pattern_id,
            "features": self.features.tolist() if hasattr(self.features, 'tolist') else self.features,
            "metadata": self.metadata,
            "timestamp": self.timestamp.isoformat(),
            "confidence": self.confidence,
            "biometric_modalities": self.biometric_modalities,
            "cognitive_signature": self.cognitive_signature,
            "session_id": self.session_id,
            "user_id_hash": self.user_id_hash
        }
    
    @classmethod
    def from_dict(cls, data):
        return cls(
            pattern_id=data["pattern_id"],
            features=np.array(data["features"]),
            metadata=data["metadata"],
            timestamp=datetime.fromisoformat(data["timestamp"]),
            confidence=data["confidence"],
            biometric_modalities=data["biometric_modalities"],
            cognitive_signature=data["cognitive_signature"],
            session_id=data["session_id"],
            user_id_hash=data["user_id_hash"]
        )


@dataclass
class IntentCluster:
    """Represents a cluster of intent patterns"""
    cluster_id: str
    centroid: np.ndarray
    patterns: List[IntentPattern]
    cluster_type: ClusterType
    metadata: Dict[str, Any]
    created_at: datetime
    last_updated: datetime
    evolution_history: List[Dict] = field(default_factory=list)
    
    @property
    def size(self):
        return len(self.patterns)
    
    @property
    def density(self):
        """Calculate cluster density"""
        if self.size <= 1:
            return 0.0
        distances = pdist([p.features for p in self.patterns])
        return 1.0 / (np.mean(distances) + 1e-10)
    
    @property
    def stability(self):
        """Calculate cluster stability over time"""
        if len(self.evolution_history) < 2:
            return 1.0
        centroid_changes = []
        for i in range(1, len(self.evolution_history)):
            prev = self.evolution_history[i-1]["centroid"]
            curr = self.evolution_history[i]["centroid"]
            if isinstance(prev, list):
                prev = np.array(prev)
            if isinstance(curr, list):
                curr = np.array(curr)
            centroid_changes.append(np.linalg.norm(curr - prev))
        return 1.0 / (np.mean(centroid_changes) + 1e-10)
    
    def update_centroid(self):
        """Update centroid based on current patterns"""
        if self.patterns:
            features = np.array([p.features for p in self.patterns])
            self.centroid = np.mean(features, axis=0)
            self.last_updated = datetime.now()
    
    def add_pattern(self, pattern: IntentPattern):
        """Add pattern to cluster and update centroid"""
        self.patterns.append(pattern)
        self.update_centroid()
        self.evolution_history.append({
            "timestamp": datetime.now().isoformat(),
            "size": self.size,
            "centroid": self.centroid.tolist(),
            "pattern_added": pattern.pattern_id
        })
    
    def remove_pattern(self, pattern_id: str):
        """Remove pattern from cluster"""
        self.patterns = [p for p in self.patterns if p.pattern_id != pattern_id]
        self.update_centroid()
        self.evolution_history.append({
            "timestamp": datetime.now().isoformat(),
            "size": self.size,
            "centroid": self.centroid.tolist(),
            "pattern_removed": pattern_id
        })
    
    def merge(self, other: 'IntentCluster'):
        """Merge another cluster into this one"""
        self.patterns.extend(other.patterns)
        self.update_centroid()
        self.evolution_history.append({
            "timestamp": datetime.now().isoformat(),
            "action": "merge",
            "merged_cluster": other.cluster_id,
            "new_size": self.size
        })
    
    def split(self, threshold: float = 0.5):
        """Split cluster if it becomes too large or diverse"""
        if self.size < 10:
            return [self]
        
        features = np.array([p.features for p in self.patterns])
        
        # Use HDBSCAN for splitting
        splitter = HDBSCAN(min_cluster_size=max(3, int(self.size * 0.1)))
        labels = splitter.fit_predict(features)
        
        if len(set(labels)) <= 1:
            return [self]
        
        clusters = []
        for label in set(labels):
            if label == -1:  # Noise
                continue
            idx = np.where(labels == label)[0]
            cluster_patterns = [self.patterns[i] for i in idx]
            
            if len(cluster_patterns) >= 3:
                new_cluster = IntentCluster(
                    cluster_id=f"{self.cluster_id}_split_{label}",
                    centroid=np.mean([p.features for p in cluster_patterns], axis=0),
                    patterns=cluster_patterns,
                    cluster_type=self.cluster_type,
                    metadata={**self.metadata, "split_from": self.cluster_id},
                    created_at=datetime.now(),
                    last_updated=datetime.now()
                )
                clusters.append(new_cluster)
        
        return clusters
    
    def to_dict(self):
        return {
            "cluster_id": self.cluster_id,
            "centroid": self.centroid.tolist() if hasattr(self.centroid, 'tolist') else self.centroid,
            "size": self.size,
            "density": self.density,
            "stability": self.stability,
            "cluster_type": self.cluster_type.value,
            "metadata": self.metadata,
            "created_at": self.created_at.isoformat(),
            "last_updated": self.last_updated.isoformat(),
            "evolution_history": self.evolution_history
        }


class AdaptiveIntentClustering:
    """
    Main clustering engine for intent patterns with adaptive algorithms
    """
    
    def __init__(self, config: Dict[str, Any] = None):
        self.config = config or self.get_default_config()
        self.clusters: Dict[str, IntentCluster] = {}
        self.patterns: Dict[str, IntentPattern] = {}
        self.history = deque(maxlen=self.config["history_size"])
        self.scaler = StandardScaler()
        self.feature_dimension = None
        self.cluster_counter = 0
        self.intent_encoder = self._initialize_encoder()
        
        # Performance tracking
        self.metrics = {
            "clustering_operations": 0,
            "patterns_processed": 0,
            "clusters_created": 0,
            "clusters_merged": 0,
            "clusters_split": 0,
            "clusters_decayed": 0,
            "silhouette_scores": [],
            "davies_bouldin_scores": [],
            "calinski_harabasz_scores": []
        }
        
        # Evolution tracking
        self.evolution_graph = defaultdict(list)
        self.temporal_windows = self._initialize_temporal_windows()
        
        logger.info(f"AdaptiveIntentClustering initialized with config: {self.config}")
    
    @staticmethod
    def get_default_config() -> Dict[str, Any]:
        return {
            "algorithm": "adaptive",  # adaptive, dbscan, hdbscan, optics, gmm, hierarchical
            "initial_threshold": 0.3,
            "min_cluster_size": 5,
            "history_size": 1000,
            "max_clusters": 50,
            "decay_threshold": 0.1,
            "merge_threshold": 0.2,
            "split_threshold": 0.4,
            "feature_scaling": True,
            "dimensionality_reduction": "umap",  # pca, tsne, umap, isomap, lle
            "reduced_dimensions": 10,
            "temporal_weighting": True,
            "temporal_decay": 0.95,
            "adaptive_learning_rate": 0.01,
            "noise_filtering": True,
            "outlier_detection": True,
            "batch_processing": True,
            "batch_size": 100,
            "parallel_processing": True,
            "max_workers": 4,
            "save_frequency": 1000,
            "backup_frequency": 10000
        }
    
    def _initialize_encoder(self):
        """Initialize neural encoder for intent patterns"""
        try:
            # Try to load pre-trained encoder
            return IntentEncoder.load_from_checkpoint(
                "models/intent_predictor/weights.pt"
            )
        except:
            logger.warning("Could not load intent encoder, using feature extraction")
            return None
    
    def _initialize_temporal_windows(self):
        """Initialize temporal windows for pattern analysis"""
        return {
            "short_term": timedelta(minutes=5),
            "medium_term": timedelta(hours=1),
            "long_term": timedelta(days=1),
            "very_long_term": timedelta(days=7)
        }
    
    def process_pattern(self, pattern_data: Dict[str, Any]) -> Tuple[str, Optional[str]]:
        """
        Process a new intent pattern and assign to cluster
        
        Returns:
            Tuple of (pattern_id, cluster_id or None if noise)
        """
        try:
            # Create pattern object
            pattern = IntentPattern(
                pattern_id=self._generate_pattern_id(pattern_data),
                features=self._extract_features(pattern_data),
                metadata=pattern_data.get("metadata", {}),
                timestamp=datetime.fromisoformat(pattern_data.get("timestamp", datetime.now().isoformat())),
                confidence=pattern_data.get("confidence", 0.5),
                biometric_modalities=pattern_data.get("biometric_modalities", []),
                cognitive_signature=pattern_data.get("cognitive_signature", ""),
                session_id=pattern_data.get("session_id", ""),
                user_id_hash=pattern_data.get("user_id_hash", "")
            )
            
            # Store pattern
            self.patterns[pattern.pattern_id] = pattern
            
            # Update feature scaler
            if self.config["feature_scaling"]:
                self._update_scaler(pattern.features)
            
            # Find or create cluster
            cluster_id = self._assign_to_cluster(pattern)
            
            # Update metrics
            self.metrics["patterns_processed"] += 1
            self.history.append({
                "timestamp": pattern.timestamp,
                "pattern_id": pattern.pattern_id,
                "cluster_id": cluster_id,
                "features_shape": pattern.features.shape
            })
            
            # Adaptive threshold adjustment
            if self.metrics["patterns_processed"] % 100 == 0:
                self._adjust_thresholds()
            
            # Save checkpoints
            if self.metrics["patterns_processed"] % self.config["save_frequency"] == 0:
                self.save_state()
            
            return pattern.pattern_id, cluster_id
            
        except Exception as e:
            logger.error(f"Error processing pattern: {e}")
            raise
    
    def _generate_pattern_id(self, pattern_data: Dict) -> str:
        """Generate unique pattern ID"""
        content = json.dumps(pattern_data, sort_keys=True)
        return f"pattern_{hashlib.sha256(content.encode()).hexdigest()[:16]}"
    
    def _extract_features(self, pattern_data: Dict) -> np.ndarray:
        """Extract and preprocess features from pattern data"""
        # Try neural encoding first
        if self.intent_encoder:
            try:
                # Convert to tensor format expected by encoder
                encoded = self.intent_encoder.encode(pattern_data)
                if isinstance(encoded, np.ndarray):
                    return encoded
            except:
                pass
        
        # Fallback to manual feature extraction
        features = []
        
        # Biometric features
        biometrics = pattern_data.get("biometrics", {})
        if "attention_score" in biometrics:
            features.append(biometrics["attention_score"])
        if "cognitive_load" in biometrics:
            features.append(biometrics["cognitive_load"])
        if "emotional_valence" in biometrics:
            features.append(biometrics["emotional_valence"])
        if "arousal" in biometrics:
            features.append(biometrics["arousal"])
        
        # Temporal features
        timestamp = pattern_data.get("timestamp", datetime.now().isoformat())
        dt = datetime.fromisoformat(timestamp)
        features.extend([
            dt.hour / 24.0,
            dt.minute / 60.0,
            dt.second / 60.0,
            dt.weekday() / 7.0
        ])
        
        # Context features
        context = pattern_data.get("context", {})
        if "device_type" in context:
            # One-hot encode device type
            device_types = ["mobile", "desktop", "tablet", "vr"]
            features.extend([1 if context["device_type"] == t else 0 for t in device_types])
        
        # Modality features
        modalities = pattern_data.get("biometric_modalities", [])
        modality_map = {"visual": 0, "audio": 1, "motion": 2, "environmental": 3}
        for i, (modality, idx) in enumerate(modality_map.items()):
            features.append(1 if modality in modalities else 0)
        
        # Confidence weighting
        confidence = pattern_data.get("confidence", 0.5)
        features.append(confidence)
        
        return np.array(features, dtype=np.float32)
    
    def _update_scaler(self, features: np.ndarray):
        """Update feature scaler with new data"""
        if not hasattr(self.scaler, 'n_samples_seen_'):
            self.scaler = StandardScaler()
            self.scaler.partial_fit(features.reshape(1, -1))
        else:
            self.scaler.partial_fit(features.reshape(1, -1))
    
    def _assign_to_cluster(self, pattern: IntentPattern) -> Optional[str]:
        """
        Assign pattern to existing cluster or create new one
        
        Returns:
            Cluster ID or None if pattern is noise
        """
        # Scale features if configured
        if self.config["feature_scaling"] and hasattr(self.scaler, 'n_samples_seen_'):
            scaled_features = self.scaler.transform(pattern.features.reshape(1, -1)).flatten()
        else:
            scaled_features = pattern.features
        
        # Apply dimensionality reduction if needed
        if self.config["dimensionality_reduction"] and len(scaled_features) > self.config["reduced_dimensions"]:
            scaled_features = self._reduce_dimensions(scaled_features)
        
        # Check for noise/outliers
        if self.config["noise_filtering"] and self._is_noise(pattern, scaled_features):
            logger.debug(f"Pattern {pattern.pattern_id} classified as noise")
            return None
        
        # Find nearest cluster
        nearest_cluster = None
        min_distance = float('inf')
        
        for cluster_id, cluster in self.clusters.items():
            distance = self._calculate_distance(scaled_features, cluster.centroid, pattern)
            
            # Apply temporal weighting
            if self.config["temporal_weighting"]:
                age_factor = self._calculate_temporal_factor(cluster.last_updated)
                distance *= age_factor
            
            if distance < min_distance and distance < self.config["initial_threshold"]:
                min_distance = distance
                nearest_cluster = cluster
        
        # Assign to nearest cluster or create new one
        if nearest_cluster:
            nearest_cluster.add_pattern(pattern)
            logger.debug(f"Pattern {pattern.pattern_id} assigned to cluster {nearest_cluster.cluster_id}")
            
            # Check if cluster needs splitting
            if self._should_split_cluster(nearest_cluster):
                self._split_cluster(nearest_cluster)
            
            return nearest_cluster.cluster_id
        else:
            # Create new cluster
            new_cluster = self._create_new_cluster(pattern, scaled_features)
            logger.info(f"Created new cluster {new_cluster.cluster_id} for pattern {pattern.pattern_id}")
            return new_cluster.cluster_id
    
    def _reduce_dimensions(self, features: np.ndarray) -> np.ndarray:
        """Apply dimensionality reduction to features"""
        target_dim = self.config["reduced_dimensions"]
        
        if len(features) <= target_dim:
            return features
        
        # Select reduction method
        method = self.config["dimensionality_reduction"]
        
        if method == "pca":
            # Online PCA would be better for streaming, but using batch for simplicity
            if not hasattr(self, 'pca'):
                self.pca = PCA(n_components=target_dim)
                return features[:target_dim]  # Fallback
            
            try:
                return self.pca.transform(features.reshape(1, -1)).flatten()
            except:
                return features[:target_dim]
        
        elif method == "umap":
            # UMAP is computationally intensive, use for batch processing
            if self.config["batch_processing"] and len(self.patterns) >= self.config["batch_size"]:
                return self._batch_reduce_umap(features)
            else:
                return features[:target_dim]
        
        else:
            # Default: take first n dimensions
            return features[:target_dim]
    
    def _batch_reduce_umap(self, features: np.ndarray) -> np.ndarray:
        """Batch UMAP reduction"""
        if not hasattr(self, 'umap_reducer'):
            self.umap_reducer = UMAP(n_components=self.config["reduced_dimensions"])
            
            # Collect recent patterns for fitting
            recent_patterns = list(self.patterns.values())[-self.config["batch_size"]:]
            if len(recent_patterns) >= self.config["min_cluster_size"]:
                feature_matrix = np.array([p.features for p in recent_patterns])
                self.umap_reducer.fit(feature_matrix)
        
        if hasattr(self.umap_reducer, 'embedding_'):
            return self.umap_reducer.transform(features.reshape(1, -1)).flatten()
        else:
            return features[:self.config["reduced_dimensions"]]
    
    def _calculate_distance(self, features: np.ndarray, centroid: np.ndarray, pattern: IntentPattern) -> float:
        """Calculate adaptive distance between features and centroid"""
        # Base Euclidean distance
        base_distance = np.linalg.norm(features - centroid)
        
        # Adjust for confidence
        confidence_factor = 1.0 - pattern.confidence
        adjusted_distance = base_distance * (1.0 + confidence_factor * 0.5)
        
        # Adjust for modality match
        if hasattr(pattern, 'biometric_modalities'):
            modality_factor = self._calculate_modality_factor(pattern, centroid)
            adjusted_distance *= modality_factor
        
        return adjusted_distance
    
    def _calculate_modality_factor(self, pattern: IntentPattern, centroid: np.ndarray) -> float:
        """Calculate modality compatibility factor"""
        # This would need access to cluster modality information
        # Simplified implementation
        return 1.0
    
    def _calculate_temporal_factor(self, last_updated: datetime) -> float:
        """Calculate temporal decay factor"""
        age = (datetime.now() - last_updated).total_seconds() / 3600  # hours
        return np.exp(-self.config["temporal_decay"] * age)
    
    def _is_noise(self, pattern: IntentPattern, features: np.ndarray) -> bool:
        """Check if pattern is noise/outlier"""
        if not self.clusters:
            return False
        
        # Calculate distances to all cluster centroids
        distances = []
        for cluster in self.clusters.values():
            dist = np.linalg.norm(features - cluster.centroid)
            distances.append(dist)
        
        if not distances:
            return False
        
        # Check if pattern is far from all clusters
        min_distance = min(distances)
        avg_distance = np.mean(distances)
        
        # Consider pattern noise if significantly further than average
        noise_threshold = avg_distance * 2.0
        
        return min_distance > noise_threshold and pattern.confidence < 0.3
    
    def _should_split_cluster(self, cluster: IntentCluster) -> bool:
        """Determine if cluster should be split"""
        if cluster.size < 20:
            return False
        
        # Check density
        density_threshold = 0.1  # Adjust based on feature scale
        if cluster.density < density_threshold:
            return True
        
        # Check feature variance
        features = np.array([p.features for p in cluster.patterns])
        variance = np.var(features, axis=0).mean()
        
        if variance > self.config["split_threshold"]:
            return True
        
        return False
    
    def _split_cluster(self, cluster: IntentCluster):
        """Split a cluster into subclusters"""
        logger.info(f"Splitting cluster {cluster.cluster_id}")
        
        subclusters = cluster.split(threshold=self.config["split_threshold"])
        
        if len(subclusters) > 1:
            # Remove original cluster
            del self.clusters[cluster.cluster_id]
            
            # Add new clusters
            for subcluster in subclusters:
                self.clusters[subcluster.cluster_id] = subcluster
                self.metrics["clusters_split"] += 1
            
            # Update evolution graph
            for subcluster in subclusters:
                self.evolution_graph[cluster.cluster_id].append({
                    "action": "split",
                    "to": subcluster.cluster_id,
                    "timestamp": datetime.now().isoformat()
                })
    
    def _create_new_cluster(self, pattern: IntentPattern, features: np.ndarray) -> IntentCluster:
        """Create a new cluster from pattern"""
        self.cluster_counter += 1
        
        # Determine cluster type
        cluster_type = self._determine_cluster_type(pattern)
        
        new_cluster = IntentCluster(
            cluster_id=f"cluster_{self.cluster_counter:06d}",
            centroid=features,
            patterns=[pattern],
            cluster_type=cluster_type,
            metadata={
                "created_from": pattern.pattern_id,
                "initial_size": 1,
                "modalities": pattern.biometric_modalities,
                "cognitive_signature": pattern.cognitive_signature
            },
            created_at=datetime.now(),
            last_updated=datetime.now()
        )
        
        self.clusters[new_cluster.cluster_id] = new_cluster
        self.metrics["clusters_created"] += 1
        
        return new_cluster
    
    def _determine_cluster_type(self, pattern: IntentPattern) -> ClusterType:
        """Determine the type of cluster based on pattern characteristics"""
        # Analyze biometric modalities
        modalities = set(pattern.biometric_modalities)
        
        if "visual" in modalities and "audio" in modalities and "motion" in modalities:
            return ClusterType.HYBRID
        elif "visual" in modalities and "cognitive_focus" in pattern.metadata:
            return ClusterType.COGNITIVE_FOCUS
        elif "audio" in modalities and "emotional" in pattern.metadata:
            return ClusterType.EMOTIONAL_STATE
        elif "motion" in modalities:
            return ClusterType.BEHAVIORAL
        elif "environmental" in modalities:
            return ClusterType.PHYSIOLOGICAL
        else:
            return ClusterType.EMERGENT
    
    def _adjust_thresholds(self):
        """Adaptively adjust clustering thresholds based on performance"""
        if len(self.clusters) < 2:
            return
        
        # Calculate current clustering quality
        quality_metrics = self._calculate_clustering_quality()
        
        # Adjust thresholds based on quality
        if quality_metrics["silhouette"] < 0.3:  # Poor clustering
            self.config["initial_threshold"] *= 0.9  # Make stricter
        elif quality_metrics["silhouette"] > 0.7:  # Good clustering
            self.config["initial_threshold"] *= 1.1  # Relax a bit
        
        # Ensure thresholds stay within bounds
        self.config["initial_threshold"] = max(0.1, min(0.8, self.config["initial_threshold"]))
        
        logger.debug(f"Adjusted threshold to {self.config['initial_threshold']:.3f}")
    
    def _calculate_clustering_quality(self) -> Dict[str, float]:
        """Calculate clustering quality metrics"""
        if len(self.clusters) < 2 or len(self.patterns) < 10:
            return {"silhouette": 0.5, "davies_bouldin": 1.0, "calinski_harabasz": 0.0}
        
        try:
            # Prepare data
            patterns = list(self.patterns.values())
            features = np.array([p.features for p in patterns])
            
            # Get cluster labels
            labels = np.zeros(len(patterns))
            for i, pattern in enumerate(patterns):
                for cluster_id, cluster in self.clusters.items():
                    if pattern in cluster.patterns:
                        # Use cluster index as label
                        labels[i] = list(self.clusters.keys()).index(cluster_id)
                        break
            
            # Calculate metrics
            silhouette = silhouette_score(features, labels)
            davies_bouldin = davies_bouldin_score(features, labels)
            
            # Store metrics
            self.metrics["silhouette_scores"].append(silhouette)
            self.metrics["davies_bouldin_scores"].append(davies_bouldin)
            
            return {
                "silhouette": silhouette,
                "davies_bouldin": davies_bouldin,
                "calinski_harabasz": 0.0  # Would require more computation
            }
            
        except Exception as e:
            logger.warning(f"Could not calculate clustering quality: {e}")
            return {"silhouette": 0.5, "davies_bouldin": 1.0, "calinski_harabasz": 0.0}
    
    def perform_batch_clustering(self, patterns: List[Dict[str, Any]]) -> Dict[str, List[str]]:
        """
        Perform batch clustering on multiple patterns
        
        Returns:
            Dictionary mapping cluster_ids to pattern_ids
        """
        logger.info(f"Performing batch clustering on {len(patterns)} patterns")
        
        results = defaultdict(list)
        
        if self.config["parallel_processing"]:
            # Parallel processing
            with ThreadPoolExecutor(max_workers=self.config["max_workers"]) as executor:
                futures = []
                for pattern_data in patterns:
                    future = executor.submit(self.process_pattern, pattern_data)
                    futures.append(future)
                
                for future in futures:
                    try:
                        pattern_id, cluster_id = future.result()
                        if cluster_id:
                            results[cluster_id].append(pattern_id)
                    except Exception as e:
                        logger.error(f"Error in batch processing: {e}")
        else:
            # Sequential processing
            for pattern_data in patterns:
                try:
                    pattern_id, cluster_id = self.process_pattern(pattern_data)
                    if cluster_id:
                        results[cluster_id].append(pattern_id)
                except Exception as e:
                    logger.error(f"Error processing pattern: {e}")
        
        # Perform cluster maintenance
        self._perform_cluster_maintenance()
        
        return dict(results)
    
    def _perform_cluster_maintenance(self):
        """Perform cluster maintenance operations"""
        # Check for cluster merging
        self._merge_similar_clusters()
        
        # Check for cluster decay
        self._remove_decayed_clusters()
        
        # Recalculate all centroids
        for cluster in self.clusters.values():
            cluster.update_centroid()
    
    def _merge_similar_clusters(self):
        """Merge similar clusters"""
        if len(self.clusters) < 2:
            return
        
        cluster_ids = list(self.clusters.keys())
        merge_candidates = []
        
        for i in range(len(cluster_ids)):
            for j in range(i + 1, len(cluster_ids)):
                cluster1 = self.clusters[cluster_ids[i]]
                cluster2 = self.clusters[cluster_ids[j]]
                
                # Calculate similarity
                similarity = self._calculate_cluster_similarity(cluster1, cluster2)
                
                if similarity > self.config["merge_threshold"]:
                    merge_candidates.append((similarity, cluster1, cluster2))
        
        # Sort by similarity (highest first)
        merge_candidates.sort(key=lambda x: x[0], reverse=True)
        
        # Merge candidates
        merged = set()
        for similarity, cluster1, cluster2 in merge_candidates:
            if cluster1.cluster_id in merged or cluster2.cluster_id in merged:
                continue
            
            logger.info(f"Merging clusters {cluster1.cluster_id} and {cluster2.cluster_id} (similarity: {similarity:.3f})")
            
            # Merge cluster2 into cluster1
            cluster1.merge(cluster2)
            
            # Remove cluster2
            del self.clusters[cluster2.cluster_id]
            merged.add(cluster2.cluster_id)
            
            # Update evolution graph
            self.evolution_graph[cluster2.cluster_id].append({
                "action": "merge",
                "into": cluster1.cluster_id,
                "similarity": similarity,
                "timestamp": datetime.now().isoformat()
            })
            
            self.metrics["clusters_merged"] += 1
    
    def _calculate_cluster_similarity(self, cluster1: IntentCluster, cluster2: IntentCluster) -> float:
        """Calculate similarity between two clusters"""
        # Centroid similarity
        centroid_sim = 1.0 / (1.0 + np.linalg.norm(cluster1.centroid - cluster2.centroid))
        
        # Size similarity (prefer merging clusters of similar size)
        size_ratio = min(cluster1.size, cluster2.size) / max(cluster1.size, cluster2.size)
        
        # Type similarity
        type_sim = 1.0 if cluster1.cluster_type == cluster2.cluster_type else 0.5
        
        # Combined similarity
        similarity = 0.5 * centroid_sim + 0.3 * size_ratio + 0.2 * type_sim
        
        return similarity
    
    def _remove_decayed_clusters(self):
        """Remove clusters that have decayed (no new patterns)"""
        current_time = datetime.now()
        clusters_to_remove = []
        
        for cluster_id, cluster in self.clusters.items():
            # Calculate time since last update
            time_since_update = (current_time - cluster.last_updated).total_seconds() / 3600
            
            # Calculate decay score
            decay_score = time_since_update * (1.0 / (cluster.size + 1))
            
            if decay_score > self.config["decay_threshold"]:
                clusters_to_remove.append(cluster_id)
        
        # Remove decayed clusters
        for cluster_id in clusters_to_remove:
            logger.info(f"Removing decayed cluster {cluster_id}")
            
            # Record evolution
            for pattern in self.clusters[cluster_id].patterns:
                # Pattern becomes unclustered
                pass
            
            del self.clusters[cluster_id]
            self.metrics["clusters_decayed"] += 1
    
    def find_similar_patterns(self, query_pattern: Dict[str, Any], k: int = 5) -> List[Tuple[str, float]]:
        """
        Find k most similar patterns to query
        
        Returns:
            List of (pattern_id, similarity) tuples
        """
        query_features = self._extract_features(query_pattern)
        
        if self.config["feature_scaling"] and hasattr(self.scaler, 'n_samples_seen_'):
            query_features = self.scaler.transform(query_features.reshape(1, -1)).flatten()
        
        similarities = []
        
        for pattern_id, pattern in self.patterns.items():
            pattern_features = pattern.features
            
            if self.config["feature_scaling"] and hasattr(self.scaler, 'n_samples_seen_'):
                pattern_features = self.scaler.transform(pattern_features.reshape(1, -1)).flatten()
            
            # Calculate similarity (cosine similarity)
            similarity = np.dot(query_features, pattern_features) / (
                np.linalg.norm(query_features) * np.linalg.norm(pattern_features) + 1e-10
            )
            
            similarities.append((pattern_id, similarity))
        
        # Sort by similarity (highest first)
        similarities.sort(key=lambda x: x[1], reverse=True)
        
        return similarities[:k]
    
    def get_cluster_insights(self, cluster_id: str) -> Dict[str, Any]:
        """Get insights about a specific cluster"""
        if cluster_id not in self.clusters:
            raise ValueError(f"Cluster {cluster_id} not found")
        
        cluster = self.clusters[cluster_id]
        
        # Analyze patterns in cluster
        patterns = cluster.patterns
        
        # Calculate statistics
        features = np.array([p.features for p in patterns])
        
        insights = {
            "cluster_id": cluster_id,
            "size": cluster.size,
            "density": cluster.density,
            "stability": cluster.stability,
            "type": cluster.cluster_type.value,
            "created": cluster.created_at.isoformat(),
            "last_updated": cluster.last_updated.isoformat(),
            "modalities": self._get_cluster_modalities(cluster),
            "temporal_distribution": self._get_temporal_distribution(patterns),
            "feature_statistics": {
                "mean": features.mean(axis=0).tolist(),
                "std": features.std(axis=0).tolist(),
                "min": features.min(axis=0).tolist(),
                "max": features.max(axis=0).tolist()
            },
            "representative_patterns": self._get_representative_patterns(cluster),
            "evolution_summary": self._get_evolution_summary(cluster_id)
        }
        
        return insights
    
    def _get_cluster_modalities(self, cluster: IntentCluster) -> Dict[str, int]:
        """Get modality distribution in cluster"""
        modality_counts = defaultdict(int)
        for pattern in cluster.patterns:
            for modality in pattern.biometric_modalities:
                modality_counts[modality] += 1
        
        return dict(modality_counts)
    
    def _get_temporal_distribution(self, patterns: List[IntentPattern]) -> Dict[str, Any]:
        """Get temporal distribution of patterns"""
        if not patterns:
            return {}
        
        timestamps = [p.timestamp for p in patterns]
        hours = [ts.hour for ts in timestamps]
        weekdays = [ts.weekday() for ts in timestamps]
        
        return {
            "hourly_distribution": np.histogram(hours, bins=24, range=(0, 24))[0].tolist(),
            "weekday_distribution": np.histogram(weekdays, bins=7, range=(0, 7))[0].tolist(),
            "first_pattern": min(timestamps).isoformat(),
            "last_pattern": max(timestamps).isoformat(),
            "duration_hours": (max(timestamps) - min(timestamps)).total_seconds() / 3600
        }
    
    def _get_representative_patterns(self, cluster: IntentCluster, n: int = 3) -> List[Dict[str, Any]]:
        """Get representative patterns from cluster"""
        if not cluster.patterns:
            return []
        
        # Find patterns closest to centroid
        patterns = cluster.patterns
        centroid = cluster.centroid
        
        distances = []
        for pattern in patterns:
            dist = np.linalg.norm(pattern.features - centroid)
            distances.append((pattern, dist))
        
        # Sort by distance (closest first)
        distances.sort(key=lambda x: x[1])
        
        # Return top n
        representatives = []
        for pattern, distance in distances[:n]:
            representatives.append({
                "pattern_id": pattern.pattern_id,
                "distance_to_centroid": float(distance),
                "confidence": pattern.confidence,
                "timestamp": pattern.timestamp.isoformat(),
                "modalities": pattern.biometric_modalities
            })
        
        return representatives
    
    def _get_evolution_summary(self, cluster_id: str) -> Dict[str, Any]:
        """Get evolution summary for cluster"""
        if cluster_id not in self.evolution_graph:
            return {"has_evolution": False}
        
        history = self.evolution_graph[cluster_id]
        
        # Count evolution events
        event_counts = defaultdict(int)
        for event in history:
            event_counts[event["action"]] += 1
        
        return {
            "has_evolution": True,
            "total_events": len(history),
            "event_counts": dict(event_counts),
            "recent_events": history[-5:],  # Last 5 events
            "first_event": history[0] if history else None,
            "last_event": history[-1] if history else None
        }
    
    def get_system_metrics(self) -> Dict[str, Any]:
        """Get current system metrics"""
        # Calculate average silhouette score
        if self.metrics["silhouette_scores"]:
            avg_silhouette = np.mean(self.metrics["silhouette_scores"][-10:])  # Last 10
        else:
            avg_silhouette = 0.0
        
        return {
            **self.metrics,
            "total_clusters": len(self.clusters),
            "total_patterns": len(self.patterns),
            "clusters_by_type": self._get_clusters_by_type(),
            "average_silhouette": float(avg_silhouette),
            "system_load": self._calculate_system_load(),
            "memory_usage": self._estimate_memory_usage()
        }
    
    def _get_clusters_by_type(self) -> Dict[str, int]:
        """Count clusters by type"""
        counts = defaultdict(int)
        for cluster in self.clusters.values():
            counts[cluster.cluster_type.value] += 1
        return dict(counts)
    
    def _calculate_system_load(self) -> float:
        """Calculate current system load"""
        # Simplified load calculation
        pattern_load = len(self.patterns) / 10000.0
        cluster_load = len(self.clusters) / 100.0
        return min(1.0, pattern_load + cluster_load)
    
    def _estimate_memory_usage(self) -> int:
        """Estimate memory usage in bytes"""
        pattern_memory = len(self.patterns) * 1024  # Approx 1KB per pattern
        cluster_memory = len(self.clusters) * 5120  # Approx 5KB per cluster
        return pattern_memory + cluster_memory
    
    def save_state(self, filepath: str = None):
        """Save clustering state to file"""
        if filepath is None:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            filepath = f"clustering_state_{timestamp}.pkl"
        
        state = {
            "clusters": {cid: cluster.to_dict() for cid, cluster in self.clusters.items()},
            "patterns": {pid: pattern.to_dict() for pid, pattern in self.patterns.items()},
            "config": self.config,
            "metrics": self.metrics,
            "evolution_graph": dict(self.evolution_graph),
            "cluster_counter": self.cluster_counter,
            "scaler": self.scaler if hasattr(self.scaler, 'n_samples_seen_') else None,
            "saved_at": datetime.now().isoformat()
        }
        
        with open(filepath, 'wb') as f:
            pickle.dump(state, f)
        
        logger.info(f"Saved clustering state to {filepath}")
        return filepath
    
    def load_state(self, filepath: str):
        """Load clustering state from file"""
        with open(filepath, 'rb') as f:
            state = pickle.load(f)
        
        # Load patterns
        self.patterns = {}
        for pid, pattern_dict in state["patterns"].items():
            self.patterns[pid] = IntentPattern.from_dict(pattern_dict)
        
        # Load clusters
        self.clusters = {}
        for cid, cluster_dict in state["clusters"].items():
            # Recreate patterns list from pattern IDs
            pattern_ids = [p["pattern_id"] for p in cluster_dict.get("patterns", [])]
            patterns = [self.patterns[pid] for pid in pattern_ids if pid in self.patterns]
            
            cluster = IntentCluster(
                cluster_id=cluster_dict["cluster_id"],
                centroid=np.array(cluster_dict["centroid"]),
                patterns=patterns,
                cluster_type=ClusterType(cluster_dict["cluster_type"]),
                metadata=cluster_dict["metadata"],
                created_at=datetime.fromisoformat(cluster_dict["created_at"]),
                last_updated=datetime.fromisoformat(cluster_dict["last_updated"]),
                evolution_history=cluster_dict.get("evolution_history", [])
            )
            self.clusters[cid] = cluster
        
        # Load other state
        self.config = state["config"]
        self.metrics = state["metrics"]
        self.evolution_graph = defaultdict(list, state.get("evolution_graph", {}))
        self.cluster_counter = state.get("cluster_counter", 0)
        self.scaler = state.get("scaler", StandardScaler())
        
        logger.info(f"Loaded clustering state from {filepath}")
        return self
    
    def export_clusters_json(self, filepath: str = None) -> str:
        """Export clusters to JSON format"""
        export_data = {
            "clusters": [cluster.to_dict() for cluster in self.clusters.values()],
            "system_metrics": self.get_system_metrics(),
            "exported_at": datetime.now().isoformat(),
            "version": "3.2.1"
        }
        
        if filepath:
            with open(filepath, 'w') as f:
                json.dump(export_data, f, indent=2)
            return filepath
        else:
            return json.dumps(export_data, indent=2)
    
    def visualize_clusters(self, output_path: str = "clusters_visualization.html"):
        """
        Create an interactive visualization of clusters
        Note: This is a simplified version - full visualization would require more libraries
        """
        try:
            import plotly.graph_objects as go
            from plotly.subplots import make_subplots
            
            if len(self.patterns) < 2:
                logger.warning("Not enough patterns for visualization")
                return None
            
            # Prepare data
            features = []
            labels = []
            sizes = []
            colors = []
            
            # Color map for cluster types
            type_colors = {
                ClusterType.COGNITIVE_FOCUS: '#1f77b4',
                ClusterType.EMOTIONAL_STATE: '#ff7f0e',
                ClusterType.PHYSIOLOGICAL: '#2ca02c',
                ClusterType.BEHAVIORAL: '#d62728',
                ClusterType.HYBRID: '#9467bd',
                ClusterType.EMERGENT: '#8c564b',
                ClusterType.DECAYING: '#e377c2',
                ClusterType.STABLE: '#7f7f7f'
            }
            
            for pattern in self.patterns.values():
                features.append(pattern.features[:2])  # Use first 2 dimensions for visualization
                
                # Find which cluster this pattern belongs to
                cluster_label = -1
                for i, (cid, cluster) in enumerate(self.clusters.items()):
                    if pattern in cluster.patterns:
                        cluster_label = i
                        colors.append(type_colors.get(cluster.cluster_type, '#000000'))
                        break
                
                if cluster_label == -1:
                    colors.append('#cccccc')  # Unclustered
                
                labels.append(cluster_label)
                sizes.append(pattern.confidence * 10 + 5)  # Size based on confidence
            
            features = np.array(features)
            labels = np.array(labels)
            
            # Create visualization
            fig = make_subplots(
                rows=2, cols=2,
                subplot_titles=('Cluster Distribution', 'Cluster Sizes', 'Pattern Confidence', 'Temporal Distribution'),
                specs=[[{'type': 'scatter'}, {'type': 'bar'}],
                       [{'type': 'histogram'}, {'type': 'scatter'}]]
            )
            
            # 1. Cluster distribution scatter plot
            fig.add_trace(
                go.Scatter(
                    x=features[:, 0],
                    y=features[:, 1],
                    mode='markers',
                    marker=dict(
                        size=sizes,
                        color=colors,
                        opacity=0.7,
                        line=dict(width=1, color='DarkSlateGrey')
                    ),
                    text=[f"Pattern {pid}" for pid in self.patterns.keys()],
                    hoverinfo='text'
                ),
                row=1, col=1
            )
            
            # 2. Cluster sizes bar chart
            cluster_sizes = [cluster.size for cluster in self.clusters.values()]
            cluster_ids = list(self.clusters.keys())
            
            fig.add_trace(
                go.Bar(
                    x=cluster_ids,
                    y=cluster_sizes,
                    marker_color=[type_colors.get(cluster.cluster_type, '#000000') 
                                 for cluster in self.clusters.values()]
                ),
                row=1, col=2
            )
            
            # 3. Pattern confidence histogram
            confidences = [pattern.confidence for pattern in self.patterns.values()]
            
            fig.add_trace(
                go.Histogram(
                    x=confidences,
                    nbinsx=20,
                    marker_color='#1f77b4'
                ),
                row=2, col=1
            )
            
            # 4. Temporal distribution
            timestamps = [pattern.timestamp for pattern in self.patterns.values()]
            hours = [ts.hour + ts.minute/60 for ts in timestamps]
            
            fig.add_trace(
                go.Scatter(
                    x=hours,
                    y=confidences,
                    mode='markers',
                    marker=dict(
                        size=sizes,
                        color=colors,
                        opacity=0.6
                    )
                ),
                row=2, col=2
            )
            
            # Update layout
            fig.update_layout(
                title_text="EIDOLON Intent Clusters Visualization",
                showlegend=False,
                height=800
            )
            
            # Save to file
            fig.write_html(output_path)
            logger.info(f"Visualization saved to {output_path}")
            
            return output_path
            
        except ImportError:
            logger.warning("Plotly not installed, visualization skipped")
            return None
    
    def cleanup(self, max_age_hours: int = 24):
        """Cleanup old patterns and clusters"""
        cutoff_time = datetime.now() - timedelta(hours=max_age_hours)
        
        # Remove old patterns
        patterns_to_remove = []
        for pattern_id, pattern in self.patterns.items():
            if pattern.timestamp < cutoff_time:
                patterns_to_remove.append(pattern_id)
        
        for pattern_id in patterns_to_remove:
            # Remove from clusters first
            for cluster in self.clusters.values():
                cluster.patterns = [p for p in cluster.patterns if p.pattern_id != pattern_id]
            
            # Remove from patterns dict
            del self.patterns[pattern_id]
        
        # Remove empty clusters
        clusters_to_remove = []
        for cluster_id, cluster in self.clusters.items():
            if len(cluster.patterns) == 0:
                clusters_to_remove.append(cluster_id)
        
        for cluster_id in clusters_to_remove:
            del self.clusters[cluster_id]
        
        logger.info(f"Cleanup removed {len(patterns_to_remove)} patterns and {len(clusters_to_remove)} clusters")
    
    def __del__(self):
        """Cleanup on destruction"""
        try:
            self.save_state()  # Auto-save on exit
        except:
            pass


# Example usage
if __name__ == "__main__":
    # Initialize clustering engine
    clustering = AdaptiveIntentClustering()
    
    # Example pattern data
    example_patterns = [
        {
            "biometrics": {
                "attention_score": 0.8,
                "cognitive_load": 0.6,
                "emotional_valence": 0.7,
                "arousal": 0.5
            },
            "timestamp": datetime.now().isoformat(),
            "confidence": 0.9,
            "biometric_modalities": ["visual", "audio"],
            "cognitive_signature": "focused_learning",
            "session_id": "session_123",
            "user_id_hash": "hash123",
            "metadata": {
                "context": "learning",
                "device_type": "desktop"
            }
        }
    ]
    
    # Process patterns
    results = clustering.perform_batch_clustering(example_patterns)
    print(f"Clustering results: {results}")
    
    # Get insights
    if results:
        for cluster_id in results.keys():
            insights = clustering.get_cluster_insights(cluster_id)
            print(f"Cluster {cluster_id} insights: {json.dumps(insights, indent=2)}")
    
    # Save state
    clustering.save_state("clustering_demo.pkl")
    
    # Export visualization
    clustering.visualize_clusters("clusters_viz.html")