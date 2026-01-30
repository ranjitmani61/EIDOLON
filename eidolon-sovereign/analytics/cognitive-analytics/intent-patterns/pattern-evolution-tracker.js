/**
 * EIDOLON Pattern Evolution Tracker
 * Version: 2.8.3
 * 
 * Real-time tracking and analysis of intent pattern evolution
 * with temporal modeling and predictive analytics
 */

const EventEmitter = require('events');
const crypto = require('crypto');
const moment = require('moment');
const math = require('mathjs');

class PatternEvolutionTracker extends EventEmitter {
  constructor(config = {}) {
    super();
    
    this.config = {
      // Tracking parameters
      evolutionWindow: 24 * 60 * 60 * 1000, // 24 hours in milliseconds
      minPatternsForEvolution: 10,
      evolutionThreshold: 0.3,
      stabilityThreshold: 0.7,
      
      // Temporal modeling
      temporalGranularity: 'hour', // hour, day, week
      maxTemporalBins: 100,
      decayFactor: 0.95,
      
      // Pattern matching
      similarityThreshold: 0.8,
      minPatternAge: 5 * 60 * 1000, // 5 minutes
      
      // Evolution detection
      detectSplits: true,
      detectMerges: true,
      detectDecay: true,
      detectEmergence: true,
      
      // Prediction
      enablePrediction: true,
      predictionHorizon: 12, // hours
      confidenceThreshold: 0.6,
      
      // Performance
      maxHistory: 10000,
      cleanupInterval: 3600000, // 1 hour
      ...config
    };
    
    // State management
    this.state = {
      patterns: new Map(), // patternId -> Pattern
      clusters: new Map(), // clusterId -> Cluster
      evolutionGraph: new Map(), // clusterId -> EvolutionNode[]
      temporalBins: new Map(), // timestamp -> Bin
      predictions: new Map(), // clusterId -> Prediction
      metrics: {
        totalEvolutions: 0,
        splitsDetected: 0,
        mergesDetected: 0,
        decaysDetected: 0,
        emergencesDetected: 0,
        falsePositives: 0,
        predictionAccuracy: 0
      },
      lastCleanup: Date.now()
    };
    
    // Evolution models
    this.models = {
      markov: null,
      lstm: null,
      arima: null
    };
    
    // Initialize
    this.init();
  }
  
  /**
   * Initialize the tracker
   */
  async init() {
    console.log('[Eidolon Evolution] Initializing Pattern Evolution Tracker...');
    
    // Load models if available
    await this.loadModels();
    
    // Setup cleanup interval
    this.cleanupInterval = setInterval(
      () => this.performCleanup(),
      this.config.cleanupInterval
    );
    
    // Setup metrics reporting
    this.metricsInterval = setInterval(
      () => this.reportMetrics(),
      5 * 60 * 1000 // Every 5 minutes
    );
    
    console.log('[Eidolon Evolution] Tracker initialized');
    this.emit('initialized');
  }
  
  /**
   * Load predictive models
   */
  async loadModels() {
    try {
      // Load Markov model for state transitions
      this.models.markov = await this.createMarkovModel();
      
      // Load LSTM model for temporal prediction
      if (this.config.enablePrediction) {
        this.models.lstm = await this.createLSTMModel();
      }
      
      this.emit('models_loaded');
    } catch (error) {
      console.error('[Eidolon Evolution] Failed to load models:', error);
      this.emit('error', { type: 'model_loading', error: error.message });
    }
  }
  
  /**
   * Create Markov model for evolution transitions
   */
  async createMarkovModel() {
    return {
      states: new Set(),
      transitions: new Map(),
      
      addTransition(fromState, toState) {
        if (!this.states.has(fromState)) {
          this.states.add(fromState);
          this.transitions.set(fromState, new Map());
        }
        
        if (!this.states.has(toState)) {
          this.states.add(toState);
          this.transitions.set(toState, new Map());
        }
        
        const fromTransitions = this.transitions.get(fromState);
        fromTransitions.set(toState, (fromTransitions.get(toState) || 0) + 1);
      },
      
      getTransitionProbability(fromState, toState) {
        const fromTransitions = this.transitions.get(fromState);
        if (!fromTransitions || fromTransitions.size === 0) return 0;
        
        const total = Array.from(fromTransitions.values()).reduce((a, b) => a + b, 0);
        return (fromTransitions.get(toState) || 0) / total;
      },
      
      getNextStates(fromState, threshold = 0.1) {
        const fromTransitions = this.transitions.get(fromState);
        if (!fromTransitions) return [];
        
        const total = Array.from(fromTransitions.values()).reduce((a, b) => a + b, 0);
        
        return Array.from(fromTransitions.entries())
          .map(([state, count]) => ({
            state,
            probability: count / total,
            confidence: Math.min(1, count / 10) // More transitions = more confidence
          }))
          .filter(p => p.probability >= threshold)
          .sort((a, b) => b.probability - a.probability);
      }
    };
  }
  
  /**
   * Create LSTM model for temporal predictions
   */
  async createLSTMModel() {
    // This would be a proper LSTM model in production
    // For now, create a simple placeholder
    return {
      predict: async (sequence) => {
        // Simple linear extrapolation for demo
        if (sequence.length < 2) return { value: sequence[0] || 0, confidence: 0 };
        
        const lastTwo = sequence.slice(-2);
        const trend = lastTwo[1] - lastTwo[0];
        
        return {
          value: lastTwo[1] + trend,
          confidence: Math.min(0.8, sequence.length / 20)
        };
      },
      
      train: async (sequences) => {
        console.log('[Eidolon Evolution] LSTM training with', sequences.length, 'sequences');
        return true;
      }
    };
  }
  
  /**
   * Process new pattern and track evolution
   */
  async processPattern(patternData) {
    try {
      const pattern = this.createPatternObject(patternData);
      
      // Store pattern
      this.state.patterns.set(pattern.id, pattern);
      
      // Update temporal bin
      this.updateTemporalBin(pattern);
      
      // Find or create cluster
      const clusterId = await this.assignToCluster(pattern);
      
      // Track evolution
      if (clusterId) {
        await this.trackClusterEvolution(clusterId, pattern);
      }
      
      // Detect pattern-level evolution
      await this.detectPatternEvolution(pattern);
      
      // Make predictions if enabled
      if (this.config.enablePrediction) {
        await this.makePredictions();
      }
      
      // Emit events
      this.emit('pattern_processed', {
        patternId: pattern.id,
        clusterId,
        timestamp: pattern.timestamp
      });
      
      return {
        patternId: pattern.id,
        clusterId,
        evolutionDetected: pattern.evolution !== null
      };
      
    } catch (error) {
      console.error('[Eidolon Evolution] Pattern processing error:', error);
      this.emit('error', { type: 'pattern_processing', error: error.message });
      throw error;
    }
  }
  
  /**
   * Create pattern object from raw data
   */
  createPatternObject(data) {
    const id = data.patternId || `pattern_${crypto.randomBytes(8).toString('hex')}`;
    
    return {
      id,
      features: this.extractFeatures(data),
      metadata: data.metadata || {},
      timestamp: data.timestamp ? new Date(data.timestamp) : new Date(),
      confidence: data.confidence || 0.5,
      biometricModalities: data.biometricModalities || [],
      cognitiveSignature: data.cognitiveSignature || '',
      sessionId: data.sessionId || '',
      userIdHash: data.userIdHash || '',
      evolution: null,
      previousStates: [],
      nextStates: []
    };
  }
  
  /**
   * Extract features from pattern data
   */
  extractFeatures(data) {
    const features = [];
    
    // Biometric features
    const biometrics = data.biometrics || {};
    if (biometrics.attentionScore !== undefined) features.push(biometrics.attentionScore);
    if (biometrics.cognitiveLoad !== undefined) features.push(biometrics.cognitiveLoad);
    if (biometrics.emotionalValence !== undefined) features.push(biometrics.emotionalValence);
    if (biometrics.arousal !== undefined) features.push(biometrics.arousal);
    
    // Temporal features
    const timestamp = data.timestamp ? new Date(data.timestamp) : new Date();
    features.push(timestamp.getHours() / 24);
    features.push(timestamp.getMinutes() / 60);
    features.push(timestamp.getSeconds() / 60);
    features.push(timestamp.getDay() / 7);
    
    // Context features
    const context = data.context || {};
    if (context.deviceType) {
      const deviceTypes = ['mobile', 'desktop', 'tablet', 'vr'];
      deviceTypes.forEach(type => {
        features.push(context.deviceType === type ? 1 : 0);
      });
    }
    
    // Modality features
    const modalities = data.biometricModalities || [];
    const modalityMap = { visual: 0, audio: 1, motion: 2, environmental: 3 };
    Object.values(modalityMap).forEach(index => {
      const modality = Object.keys(modalityMap).find(k => modalityMap[k] === index);
      features.push(modalities.includes(modality) ? 1 : 0);
    });
    
    return features;
  }
  
  /**
   * Update temporal bin for pattern
   */
  updateTemporalBin(pattern) {
    const binKey = this.getTemporalBinKey(pattern.timestamp);
    
    if (!this.state.temporalBins.has(binKey)) {
      this.state.temporalBins.set(binKey, {
        key: binKey,
        startTime: this.getBinStartTime(pattern.timestamp),
        endTime: this.getBinEndTime(pattern.timestamp),
        patterns: [],
        clusters: new Set(),
        metrics: {
          patternCount: 0,
          clusterCount: 0,
          evolutionCount: 0,
          averageConfidence: 0
        }
      });
    }
    
    const bin = this.state.temporalBins.get(binKey);
    bin.patterns.push(pattern.id);
    bin.metrics.patternCount++;
    bin.metrics.averageConfidence = 
      (bin.metrics.averageConfidence * (bin.metrics.patternCount - 1) + pattern.confidence) / 
      bin.metrics.patternCount;
    
    // Update bin metrics periodically
    if (bin.metrics.patternCount % 10 === 0) {
      this.calculateBinMetrics(bin);
    }
  }
  
  /**
   * Get temporal bin key for timestamp
   */
  getTemporalBinKey(timestamp) {
    const date = new Date(timestamp);
    
    switch (this.config.temporalGranularity) {
      case 'hour':
        return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}_${date.getHours()}`;
      case 'day':
        return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
      case 'week':
        const weekNum = Math.floor(date.getDate() / 7);
        return `${date.getFullYear()}-${date.getMonth() + 1}-w${weekNum}`;
      default:
        return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}_${date.getHours()}`;
    }
  }
  
  /**
   * Get bin start time
   */
  getBinStartTime(timestamp) {
    const date = new Date(timestamp);
    
    switch (this.config.temporalGranularity) {
      case 'hour':
        date.setMinutes(0, 0, 0);
        break;
      case 'day':
        date.setHours(0, 0, 0, 0);
        break;
      case 'week':
        date.setHours(0, 0, 0, 0);
        // Set to start of week (Monday)
        const day = date.getDay();
        const diff = date.getDate() - day + (day === 0 ? -6 : 1);
        date.setDate(diff);
        break;
    }
    
    return date;
  }
  
  /**
   * Get bin end time
   */
  getBinEndTime(timestamp) {
    const startTime = this.getBinStartTime(timestamp);
    const endTime = new Date(startTime);
    
    switch (this.config.temporalGranularity) {
      case 'hour':
        endTime.setHours(endTime.getHours() + 1);
        break;
      case 'day':
        endTime.setDate(endTime.getDate() + 1);
        break;
      case 'week':
        endTime.setDate(endTime.getDate() + 7);
        break;
    }
    
    return endTime;
  }
  
  /**
   * Calculate metrics for temporal bin
   */
  calculateBinMetrics(bin) {
    // Count unique clusters
    const clusterSet = new Set();
    bin.patterns.forEach(patternId => {
      const pattern = this.state.patterns.get(patternId);
      if (pattern && pattern.clusterId) {
        clusterSet.add(pattern.clusterId);
      }
    });
    
    bin.metrics.clusterCount = clusterSet.size;
    
    // Count evolutions in this bin
    let evolutionCount = 0;
    bin.patterns.forEach(patternId => {
      const pattern = this.state.patterns.get(patternId);
      if (pattern && pattern.evolution) {
        evolutionCount++;
      }
    });
    
    bin.metrics.evolutionCount = evolutionCount;
    
    // Store cluster IDs
    bin.clusters = clusterSet;
  }
  
  /**
   * Assign pattern to cluster
   */
  async assignToCluster(pattern) {
    // Find similar existing patterns
    const similarPatterns = this.findSimilarPatterns(pattern, 5);
    
    if (similarPatterns.length === 0) {
      // Create new cluster
      return this.createNewCluster(pattern);
    }
    
    // Find most common cluster among similar patterns
    const clusterCounts = new Map();
    similarPatterns.forEach(similar => {
      if (similar.clusterId) {
        clusterCounts.set(
          similar.clusterId,
          (clusterCounts.get(similar.clusterId) || 0) + similar.similarity
        );
      }
    });
    
    if (clusterCounts.size === 0) {
      return this.createNewCluster(pattern);
    }
    
    // Find cluster with highest cumulative similarity
    let bestClusterId = null;
    let bestScore = 0;
    
    for (const [clusterId, score] of clusterCounts.entries()) {
      if (score > bestScore) {
        bestScore = score;
        bestClusterId = clusterId;
      }
    }
    
    // Check if similarity meets threshold
    if (bestScore / similarPatterns.length >= this.config.similarityThreshold) {
      pattern.clusterId = bestClusterId;
      
      // Add pattern to cluster
      const cluster = this.state.clusters.get(bestClusterId);
      if (cluster) {
        cluster.patterns.push(pattern.id);
        cluster.lastUpdated = pattern.timestamp;
        cluster.metrics.patternCount++;
        
        // Update cluster centroid
        this.updateClusterCentroid(cluster, pattern);
      }
      
      return bestClusterId;
    } else {
      // Create new cluster
      return this.createNewCluster(pattern);
    }
  }
  
  /**
   * Find patterns similar to query pattern
   */
  findSimilarPatterns(queryPattern, k = 5) {
    const similarities = [];
    
    for (const [patternId, pattern] of this.state.patterns.entries()) {
      // Skip if pattern is too recent (avoid self-comparison)
      if (Date.now() - pattern.timestamp < this.config.minPatternAge) {
        continue;
      }
      
      const similarity = this.calculateSimilarity(queryPattern.features, pattern.features);
      
      if (similarity >= this.config.similarityThreshold * 0.5) {
        similarities.push({
          patternId,
          similarity,
          clusterId: pattern.clusterId,
          timestamp: pattern.timestamp
        });
      }
    }
    
    // Sort by similarity (highest first)
    similarities.sort((a, b) => b.similarity - a.similarity);
    
    return similarities.slice(0, k);
  }
  
  /**
   * Calculate similarity between feature vectors
   */
  calculateSimilarity(features1, features2) {
    if (!features1 || !features2 || features1.length !== features2.length) {
      return 0;
    }
    
    // Cosine similarity
    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;
    
    for (let i = 0; i < features1.length; i++) {
      dotProduct += features1[i] * features2[i];
      norm1 += features1[i] * features1[i];
      norm2 += features2[i] * features2[i];
    }
    
    norm1 = Math.sqrt(norm1);
    norm2 = Math.sqrt(norm2);
    
    if (norm1 === 0 || norm2 === 0) {
      return 0;
    }
    
    return dotProduct / (norm1 * norm2);
  }
  
  /**
   * Create new cluster for pattern
   */
  createNewCluster(pattern) {
    const clusterId = `cluster_${crypto.randomBytes(6).toString('hex')}`;
    
    const cluster = {
      id: clusterId,
      centroid: pattern.features.slice(), // Start with pattern features
      patterns: [pattern.id],
      createdAt: pattern.timestamp,
      lastUpdated: pattern.timestamp,
      evolutionHistory: [],
      metadata: {
        initialPattern: pattern.id,
        modalities: pattern.biometricModalities,
        cognitiveSignature: pattern.cognitiveSignature
      },
      metrics: {
        patternCount: 1,
        stability: 1.0,
        evolutionCount: 0,
        averageConfidence: pattern.confidence
      },
      state: 'active'
    };
    
    this.state.clusters.set(clusterId, cluster);
    pattern.clusterId = clusterId;
    
    // Add to evolution graph
    if (!this.state.evolutionGraph.has(clusterId)) {
      this.state.evolutionGraph.set(clusterId, []);
    }
    
    this.emit('cluster_created', {
      clusterId,
      patternId: pattern.id,
      timestamp: pattern.timestamp
    });
    
    return clusterId;
  }
  
  /**
   * Update cluster centroid with new pattern
   */
  updateClusterCentroid(cluster, pattern) {
    if (!cluster.centroid || cluster.centroid.length !== pattern.features.length) {
      cluster.centroid = pattern.features.slice();
      return;
    }
    
    // Exponential moving average update
    const alpha = 0.1; // Learning rate
    for (let i = 0; i < cluster.centroid.length; i++) {
      cluster.centroid[i] = (1 - alpha) * cluster.centroid[i] + alpha * pattern.features[i];
    }
    
    // Update cluster metrics
    const oldAvg = cluster.metrics.averageConfidence;
    const newCount = cluster.metrics.patternCount;
    cluster.metrics.averageConfidence = (oldAvg * (newCount - 1) + pattern.confidence) / newCount;
  }
  
  /**
   * Track cluster evolution
   */
  async trackClusterEvolution(clusterId, newPattern) {
    const cluster = this.state.clusters.get(clusterId);
    if (!cluster || cluster.patterns.length < this.config.minPatternsForEvolution) {
      return;
    }
    
    // Get recent patterns in cluster
    const recentPatterns = this.getRecentPatterns(cluster);
    
    // Calculate cluster metrics before new pattern
    const metricsBefore = this.calculateClusterMetrics(cluster);
    
    // Add pattern to cluster (already done in assignToCluster)
    // Recalculate metrics after
    const metricsAfter = this.calculateClusterMetrics(cluster);
    
    // Check for evolution
    const evolution = this.detectEvolution(cluster, metricsBefore, metricsAfter, newPattern);
    
    if (evolution) {
      // Record evolution
      this.recordEvolution(clusterId, evolution);
      
      // Update Markov model
      if (this.models.markov) {
        this.models.markov.addTransition(evolution.fromState, evolution.toState);
      }
      
      // Update metrics
      cluster.metrics.evolutionCount++;
      this.state.metrics.totalEvolutions++;
      
      // Emit event
      this.emit('evolution_detected', {
        clusterId,
        evolution,
        timestamp: newPattern.timestamp
      });
    }
    
    // Update cluster stability
    cluster.metrics.stability = this.calculateStability(cluster);
  }
  
  /**
   * Get recent patterns from cluster
   */
  getRecentPatterns(cluster, maxAge = this.config.evolutionWindow) {
    const now = Date.now();
    const recentPatterns = [];
    
    for (const patternId of cluster.patterns) {
      const pattern = this.state.patterns.get(patternId);
      if (pattern && (now - pattern.timestamp) <= maxAge) {
        recentPatterns.push(pattern);
      }
    }
    
    return recentPatterns;
  }
  
  /**
   * Calculate cluster metrics
   */
  calculateClusterMetrics(cluster) {
    const patterns = cluster.patterns
      .map(id => this.state.patterns.get(id))
      .filter(p => p !== undefined);
    
    if (patterns.length === 0) {
      return {
        size: 0,
        density: 0,
        diversity: 0,
        confidence: 0,
        temporalSpread: 0
      };
    }
    
    // Size
    const size = patterns.length;
    
    // Density (average similarity)
    let totalSimilarity = 0;
    let comparisonCount = 0;
    
    for (let i = 0; i < patterns.length; i++) {
      for (let j = i + 1; j < patterns.length; j++) {
        const similarity = this.calculateSimilarity(
          patterns[i].features,
          patterns[j].features
        );
        totalSimilarity += similarity;
        comparisonCount++;
      }
    }
    
    const density = comparisonCount > 0 ? totalSimilarity / comparisonCount : 0;
    
    // Diversity (standard deviation of features)
    const features = patterns.map(p => p.features);
    const featureMatrix = math.matrix(features);
    const stdDevs = math.std(featureMatrix, 0);
    const diversity = math.mean(stdDevs);
    
    // Average confidence
    const confidence = patterns.reduce((sum, p) => sum + p.confidence, 0) / size;
    
    // Temporal spread (hours between first and last pattern)
    const timestamps = patterns.map(p => p.timestamp.getTime());
    const temporalSpread = (Math.max(...timestamps) - Math.min(...timestamps)) / (1000 * 60 * 60);
    
    return {
      size,
      density,
      diversity,
      confidence,
      temporalSpread
    };
  }
  
  /**
   * Detect evolution in cluster
   */
  detectEvolution(cluster, metricsBefore, metricsAfter, newPattern) {
    const changes = {};
    
    // Check for significant changes
    if (Math.abs(metricsAfter.density - metricsBefore.density) > this.config.evolutionThreshold) {
      changes.densityChange = metricsAfter.density - metricsBefore.density;
    }
    
    if (Math.abs(metricsAfter.diversity - metricsBefore.diversity) > this.config.evolutionThreshold) {
      changes.diversityChange = metricsAfter.diversity - metricsBefore.diversity;
    }
    
    // Check for specific evolution types
    let evolutionType = null;
    let fromState = 'stable';
    let toState = 'stable';
    
    // Split detection
    if (this.config.detectSplits && this.detectSplit(cluster, metricsAfter)) {
      evolutionType = 'split';
      fromState = 'unified';
      toState = 'fragmented';
      this.state.metrics.splitsDetected++;
    }
    
    // Merge detection
    if (this.config.detectMerges && this.detectMerge(cluster, metricsAfter)) {
      evolutionType = 'merge';
      fromState = 'fragmented';
      toState = 'unified';
      this.state.metrics.mergesDetected++;
    }
    
    // Decay detection
    if (this.config.detectDecay && this.detectDecay(cluster, metricsAfter)) {
      evolutionType = 'decay';
      fromState = 'active';
      toState = 'decaying';
      this.state.metrics.decaysDetected++;
    }
    
    // Emergence detection
    if (this.config.detectEmergence && this.detectEmergence(cluster, newPattern)) {
      evolutionType = 'emergence';
      fromState = 'nonexistent';
      toState = 'emerging';
      this.state.metrics.emergencesDetected++;
    }
    
    if (evolutionType) {
      return {
        type: evolutionType,
        fromState,
        toState,
        changes,
        metricsBefore,
        metricsAfter,
        timestamp: newPattern.timestamp,
        triggerPattern: newPattern.id
      };
    }
    
    return null;
  }
  
  /**
   * Detect cluster split
   */
  detectSplit(cluster, metricsAfter) {
    // A split is indicated by decreasing density and increasing diversity
    const densityDecrease = metricsAfter.density < this.config.evolutionThreshold * 0.8;
    const diversityIncrease = metricsAfter.diversity > this.config.evolutionThreshold * 1.2;
    
    return densityDecrease && diversityIncrease && cluster.patterns.length > 10;
  }
  
  /**
   * Detect cluster merge
   */
  detectMerge(cluster, metricsAfter) {
    // A merge is indicated by increasing density and decreasing diversity
    const densityIncrease = metricsAfter.density > (1 - this.config.evolutionThreshold * 0.8);
    const diversityDecrease = metricsAfter.diversity < this.config.evolutionThreshold * 0.8;
    
    return densityIncrease && diversityDecrease;
  }
  
  /**
   * Detect cluster decay
   */
  detectDecay(cluster, metricsAfter) {
    // Decay is indicated by decreasing size and confidence
    const sizeDecrease = metricsAfter.size < cluster.metrics.patternCount * 0.7;
    const confidenceDecrease = metricsAfter.confidence < cluster.metrics.averageConfidence * 0.7;
    
    return sizeDecrease && confidenceDecrease;
  }
  
  /**
   * Detect pattern emergence
   */
  detectEmergence(cluster, newPattern) {
    // Emergence is indicated by a completely new pattern type
    if (cluster.patterns.length > 5) {
      const recentPatterns = this.getRecentPatterns(cluster, 3600000); // Last hour
      
      if (recentPatterns.length >= 3) {
        // Check if new pattern is significantly different
        const similarities = recentPatterns.map(p => 
          this.calculateSimilarity(newPattern.features, p.features)
        );
        
        const avgSimilarity = similarities.reduce((a, b) => a + b, 0) / similarities.length;
        
        return avgSimilarity < this.config.similarityThreshold * 0.5;
      }
    }
    
    return false;
  }
  
  /**
   * Record evolution in history
   */
  recordEvolution(clusterId, evolution) {
    const evolutionNode = {
      id: `evolution_${crypto.randomBytes(4).toString('hex')}`,
      clusterId,
      ...evolution,
      recordedAt: new Date()
    };
    
    // Add to cluster evolution history
    const cluster = this.state.clusters.get(clusterId);
    if (cluster) {
      cluster.evolutionHistory.push(evolutionNode);
      
      // Keep only recent history
      if (cluster.evolutionHistory.length > 100) {
        cluster.evolutionHistory = cluster.evolutionHistory.slice(-100);
      }
    }
    
    // Add to evolution graph
    if (!this.state.evolutionGraph.has(clusterId)) {
      this.state.evolutionGraph.set(clusterId, []);
    }
    
    const graph = this.state.evolutionGraph.get(clusterId);
    graph.push(evolutionNode);
    
    // Update cluster state
    cluster.state = evolution.toState;
  }
  
  /**
   * Calculate cluster stability
   */
  calculateStability(cluster) {
    if (cluster.evolutionHistory.length < 2) {
      return 1.0;
    }
    
    // Calculate time between evolutions
    const recentEvolutions = cluster.evolutionHistory.slice(-5);
    let totalTime = 0;
    let evolutionCount = 0;
    
    for (let i = 1; i < recentEvolutions.length; i++) {
      const timeDiff = recentEvolutions[i].timestamp - recentEvolutions[i - 1].timestamp;
      totalTime += timeDiff;
      evolutionCount++;
    }
    
    if (evolutionCount === 0) {
      return 1.0;
    }
    
    const avgTimeBetweenEvolutions = totalTime / evolutionCount;
    
    // More time between evolutions = more stable
    const maxExpectedTime = 24 * 60 * 60 * 1000; // 24 hours
    const stability = Math.min(1.0, avgTimeBetweenEvolutions / maxExpectedTime);
    
    return stability;
  }
  
  /**
   * Detect pattern-level evolution
   */
  async detectPatternEvolution(pattern) {
    // Find similar previous patterns
    const similarPatterns = this.findSimilarPatterns(pattern, 3);
    
    if (similarPatterns.length === 0) {
      pattern.evolution = {
        type: 'first_occurrence',
        confidence: pattern.confidence,
        timestamp: pattern.timestamp
      };
      return;
    }
    
    // Check for pattern evolution
    const mostSimilar = similarPatterns[0];
    
    if (mostSimilar.similarity < this.config.similarityThreshold) {
      // Significant change detected
      pattern.evolution = {
        type: 'mutation',
        fromPattern: mostSimilar.patternId,
        similarity: mostSimilar.similarity,
        confidence: Math.max(0.1, 1 - mostSimilar.similarity),
        timestamp: pattern.timestamp
      };
      
      // Track state transition
      pattern.previousStates.push(mostSimilar.patternId);
      
      if (mostSimilar.pattern.evolution) {
        pattern.evolution.previousType = mostSimilar.pattern.evolution.type;
      }
    } else {
      // No significant evolution
      pattern.evolution = null;
    }
  }
  
  /**
   * Make predictions about future evolution
   */
  async makePredictions() {
    if (!this.config.enablePrediction || !this.models.lstm) {
      return;
    }
    
    const predictions = new Map();
    
    for (const [clusterId, cluster] of this.state.clusters.entries()) {
      if (cluster.evolutionHistory.length < 3) {
        continue;
      }
      
      // Prepare time series data
      const timeSeries = this.prepareTimeSeries(cluster);
      
      // Make prediction
      const prediction = await this.models.lstm.predict(timeSeries);
      
      if (prediction.confidence >= this.config.confidenceThreshold) {
        predictions.set(clusterId, {
          clusterId,
          predictedValue: prediction.value,
          confidence: prediction.confidence,
          timestamp: new Date(Date.now() + this.config.predictionHorizon * 60 * 60 * 1000),
          horizon: this.config.predictionHorizon
        });
        
        // Store prediction
        this.state.predictions.set(clusterId, predictions.get(clusterId));
        
        // Emit event
        this.emit('prediction_made', predictions.get(clusterId));
      }
    }
    
    return predictions;
  }
  
  /**
   * Prepare time series data for prediction
   */
  prepareTimeSeries(cluster) {
    // Extract evolution metrics over time
    const series = [];
    
    // Group evolution history by time bins
    const bins = new Map();
    
    cluster.evolutionHistory.forEach(evolution => {
      const binKey = this.getTemporalBinKey(evolution.timestamp);
      
      if (!bins.has(binKey)) {
        bins.set(binKey, {
          count: 0,
          types: new Set(),
          averageConfidence: 0
        });
      }
      
      const bin = bins.get(binKey);
      bin.count++;
      bin.types.add(evolution.type);
      bin.averageConfidence = (bin.averageConfidence * (bin.count - 1) + 
        (evolution.confidence || 0.5)) / bin.count;
    });
    
    // Convert to time series
    const binKeys = Array.from(bins.keys()).sort();
    
    for (const binKey of binKeys) {
      const bin = bins.get(binKey);
      series.push({
        time: binKey,
        evolutionCount: bin.count,
        typeDiversity: bin.types.size,
        confidence: bin.averageConfidence
      });
    }
    
    return series;
  }
  
  /**
   * Get evolution insights for cluster
   */
  getClusterEvolution(clusterId) {
    const cluster = this.state.clusters.get(clusterId);
    
    if (!cluster) {
      throw new Error(`Cluster ${clusterId} not found`);
    }
    
    const evolutionHistory = cluster.evolutionHistory;
    const graph = this.state.evolutionGraph.get(clusterId) || [];
    
    // Calculate evolution statistics
    const stats = {
      totalEvolutions: evolutionHistory.length,
      evolutionRate: this.calculateEvolutionRate(cluster),
      stability: cluster.metrics.stability,
      currentState: cluster.state,
      lastEvolution: evolutionHistory[evolutionHistory.length - 1] || null,
      evolutionTypes: this.countEvolutionTypes(evolutionHistory),
      temporalPattern: this.analyzeTemporalPattern(evolutionHistory),
      prediction: this.state.predictions.get(clusterId) || null
    };
    
    // Get evolution timeline
    const timeline = evolutionHistory.map(evolution => ({
      id: evolution.id,
      type: evolution.type,
      fromState: evolution.fromState,
      toState: evolution.toState,
      timestamp: evolution.timestamp,
      confidence: evolution.confidence,
      triggerPattern: evolution.triggerPattern
    }));
    
    return {
      clusterId,
      stats,
      timeline,
      graph,
      recommendations: this.generateRecommendations(stats)
    };
  }
  
  /**
   * Calculate evolution rate
   */
  calculateEvolutionRate(cluster) {
    if (cluster.evolutionHistory.length < 2) {
      return 0;
    }
    
    const firstEvolution = cluster.evolutionHistory[0];
    const lastEvolution = cluster.evolutionHistory[cluster.evolutionHistory.length - 1];
    
    const timeSpan = (lastEvolution.timestamp - firstEvolution.timestamp) / (1000 * 60 * 60); // hours
    const evolutionCount = cluster.evolutionHistory.length;
    
    return evolutionCount / Math.max(1, timeSpan);
  }
  
  /**
   * Count evolution types
   */
  countEvolutionTypes(evolutionHistory) {
    const counts = {
      split: 0,
      merge: 0,
      decay: 0,
      emergence: 0,
      mutation: 0,
      other: 0
    };
    
    evolutionHistory.forEach(evolution => {
      const type = evolution.type || 'other';
      counts[type] = (counts[type] || 0) + 1;
    });
    
    return counts;
  }
  
  /**
   * Analyze temporal pattern of evolutions
   */
  analyzeTemporalPattern(evolutionHistory) {
    if (evolutionHistory.length < 3) {
      return { hasPattern: false };
    }
    
    // Group by hour of day
    const hourlyCounts = new Array(24).fill(0);
    
    evolutionHistory.forEach(evolution => {
      const hour = new Date(evolution.timestamp).getHours();
      hourlyCounts[hour]++;
    });
    
    // Find peak hours
    const maxCount = Math.max(...hourlyCounts);
    const peakHours = hourlyCounts
      .map((count, hour) => ({ hour, count }))
      .filter(item => item.count === maxCount)
      .map(item => item.hour);
    
    // Calculate periodicity (simplified)
    const timestamps = evolutionHistory.map(e => e.timestamp.getTime());
    const intervals = [];
    
    for (let i = 1; i < timestamps.length; i++) {
      intervals.push(timestamps[i] - timestamps[i - 1]);
    }
    
    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const intervalStdDev = Math.sqrt(
      intervals.map(i => Math.pow(i - avgInterval, 2)).reduce((a, b) => a + b, 0) / intervals.length
    );
    
    return {
      hasPattern: intervalStdDev / avgInterval < 0.5, // Low variance suggests periodicity
      peakHours,
      averageIntervalHours: avgInterval / (1000 * 60 * 60),
      intervalVariability: intervalStdDev / avgInterval
    };
  }
  
  /**
   * Generate recommendations based on evolution stats
   */
  generateRecommendations(stats) {
    const recommendations = [];
    
    if (stats.evolutionRate > 1.0) {
      recommendations.push({
        type: 'high_evolution_rate',
        message: 'Cluster is evolving rapidly. Consider increasing monitoring frequency.',
        priority: 'high',
        action: 'increase_monitoring'
      });
    }
    
    if (stats.stability < this.config.stabilityThreshold) {
      recommendations.push({
        type: 'low_stability',
        message: 'Cluster shows low stability. May need intervention or recalibration.',
        priority: 'medium',
        action: 'investigate_instability'
      });
    }
    
    if (stats.evolutionTypes.split > stats.evolutionTypes.merge * 2) {
      recommendations.push({
        type: 'excessive_splitting',
        message: 'Cluster is splitting more than merging. May indicate fragmentation.',
        priority: 'medium',
        action: 'review_clustering_params'
      });
    }
    
    if (stats.evolutionTypes.decay > 0) {
      recommendations.push({
        type: 'decay_detected',
        message: 'Cluster shows signs of decay. Consider merging or archiving.',
        priority: 'low',
        action: 'monitor_decay'
      });
    }
    
    return recommendations;
  }
  
  /**
   * Get system-wide evolution metrics
   */
  getSystemMetrics() {
    const clusters = Array.from(this.state.clusters.values());
    
    const metrics = {
      ...this.state.metrics,
      totalClusters: clusters.length,
      totalPatterns: this.state.patterns.size,
      activeClusters: clusters.filter(c => c.state === 'active').length,
      decayingClusters: clusters.filter(c => c.state === 'decaying').length,
      emergingClusters: clusters.filter(c => c.state === 'emerging').length,
      averageStability: clusters.length > 0 ? 
        clusters.reduce((sum, c) => sum + c.metrics.stability, 0) / clusters.length : 0,
      evolutionRate: this.state.metrics.totalEvolutions / 
        Math.max(1, clusters.length),
      temporalBins: this.state.temporalBins.size,
      predictions: this.state.predictions.size
    };
    
    // Add prediction accuracy if available
    if (this.models.markov) {
      metrics.markovStates = this.models.markov.states.size;
      metrics.markovTransitions = Array.from(this.models.markov.transitions.values())
        .reduce((sum, map) => sum + map.size, 0);
    }
    
    return metrics;
  }
  
  /**
   * Perform system cleanup
   */
  performCleanup() {
    const now = Date.now();
    const maxAge = 7 * 24 * 60 * 60 * 1000; // 1 week
    
    // Clean old patterns
    let patternsRemoved = 0;
    for (const [patternId, pattern] of this.state.patterns.entries()) {
      if (now - pattern.timestamp > maxAge) {
        this.state.patterns.delete(patternId);
        patternsRemoved++;
      }
    }
    
    // Clean old temporal bins
    let binsRemoved = 0;
    for (const [binKey, bin] of this.state.temporalBins.entries()) {
      if (now - bin.endTime > maxAge) {
        this.state.temporalBins.delete(binKey);
        binsRemoved++;
      }
    }
    
    // Clean empty clusters
    let clustersRemoved = 0;
    for (const [clusterId, cluster] of this.state.clusters.entries()) {
      const activePatterns = cluster.patterns.filter(patternId => 
        this.state.patterns.has(patternId)
      );
      
      if (activePatterns.length === 0) {
        this.state.clusters.delete(clusterId);
        clustersRemoved++;
      } else {
        cluster.patterns = activePatterns;
      }
    }
    
    this.state.lastCleanup = now;
    
    console.log(`[Eidolon Evolution] Cleanup removed: ${patternsRemoved} patterns, ${binsRemoved} bins, ${clustersRemoved} clusters`);
    
    this.emit('cleanup_completed', {
      patternsRemoved,
      binsRemoved,
      clustersRemoved,
      timestamp: now
    });
  }
  
  /**
   * Report system metrics
   */
  reportMetrics() {
    const metrics = this.getSystemMetrics();
    
    this.emit('metrics_report', {
      metrics,
      timestamp: new Date()
    });
    
    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.log('[Eidolon Evolution] Metrics:', metrics);
    }
  }
  
  /**
   * Export evolution data
   */
  exportData(format = 'json') {
    const exportData = {
      clusters: Array.from(this.state.clusters.values()).map(cluster => ({
        ...cluster,
        evolutionHistory: cluster.evolutionHistory
      })),
      evolutionGraph: Array.from(this.state.evolutionGraph.entries()).reduce((obj, [key, value]) => {
        obj[key] = value;
        return obj;
      }, {}),
      systemMetrics: this.getSystemMetrics(),
      exportedAt: new Date().toISOString(),
      version: '2.8.3'
    };
    
    if (format === 'json') {
      return JSON.stringify(exportData, null, 2);
    } else if (format === 'csv') {
      return this.convertToCSV(exportData);
    }
    
    return exportData;
  }
  
  /**
   * Convert data to CSV format
   */
  convertToCSV(data) {
    // Simplified CSV conversion
    let csv = 'ClusterID,State,PatternCount,Stability,EvolutionCount\n';
    
    data.clusters.forEach(cluster => {
      csv += `${cluster.id},${cluster.state},${cluster.patterns.length},${cluster.metrics.stability},${cluster.metrics.evolutionCount}\n`;
    });
    
    return csv;
  }
  
  /**
   * Save tracker state
   */
  async saveState(filepath) {
    const state = {
      patterns: Array.from(this.state.patterns.entries()),
      clusters: Array.from(this.state.clusters.entries()),
      evolutionGraph: Array.from(this.state.evolutionGraph.entries()),
      temporalBins: Array.from(this.state.temporalBins.entries()),
      metrics: this.state.metrics,
      config: this.config,
      savedAt: new Date().toISOString()
    };
    
    // In production, this would save to a file or database
    console.log(`[Eidolon Evolution] State saved (${state.patterns.length} patterns, ${state.clusters.length} clusters)`);
    
    return state;
  }
  
  /**
   * Load tracker state
   */
  async loadState(stateData) {
    try {
      this.state.patterns = new Map(stateData.patterns || []);
      this.state.clusters = new Map(stateData.clusters || []);
      this.state.evolutionGraph = new Map(stateData.evolutionGraph || []);
      this.state.temporalBins = new Map(stateData.temporalBins || []);
      this.state.metrics = stateData.metrics || this.state.metrics;
      
      console.log(`[Eidolon Evolution] State loaded (${this.state.patterns.size} patterns, ${this.state.clusters.size} clusters)`);
      
      this.emit('state_loaded');
      
      return true;
    } catch (error) {
      console.error('[Eidolon Evolution] Failed to load state:', error);
      return false;
    }
  }
  
  /**
   * Destroy tracker and cleanup resources
   */
  destroy() {
    clearInterval(this.cleanupInterval);
    clearInterval(this.metricsInterval);
    
    // Save state before destruction
    this.saveState();
    
    this.emit('destroyed');
    
    console.log('[Eidolon Evolution] Tracker destroyed');
  }
}

// Export factory function
function createPatternEvolutionTracker(config = {}) {
  return new PatternEvolutionTracker(config);
}

// Export classes
module.exports = {
  PatternEvolutionTracker,
  createPatternEvolutionTracker
};