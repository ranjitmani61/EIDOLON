// Production-Realtime Intent Prediction with Temporal Convolution Networks
// Predicts user intent from subconscious patterns before conscious awareness

import * as tf from '@tensorflow/tfjs';
import { CognitiveStateStore } from './cognitive-state-store';
import { AttentionMechanism } from './attention-mechanism';

class IntentPredictor {
  constructor() {
    this.stateStore = CognitiveStateStore;
    this.attention = new AttentionMechanism();
    
    // Model Architecture
    this.model = null;
    this.isTrained = false;
    this.predictionHistory = [];
    this.confidenceThreshold = 0.75;
    
    // Intent Categories
    this.intentCategories = new Map([
      ['explore', { weight: 1.0, decay: 0.95 }],
      ['learn', { weight: 1.2, decay: 0.9 }],
      ['create', { weight: 1.5, decay: 0.85 }],
      ['connect', { weight: 1.1, decay: 0.92 }],
      ['rest', { weight: 0.8, decay: 0.98 }],
      ['escape', { weight: 1.3, decay: 0.88 }]
    ]);
    
    // Temporal Window
    this.temporalWindow = 5000; // ms
    this.samplingRate = 100; // ms
    
    // Initialize
    this._initializeModel();
    this._startPredictionPipeline();
    
    console.log('🎯 IntentPredictor initialized with temporal convolution');
  }

  async _initializeModel() {
    // Create Temporal Convolution Network
    this.model = tf.sequential();
    
    // Input: 10 features over 50 time steps (5 seconds at 100ms intervals)
    this.model.add(tf.layers.conv1d({
      inputShape: [50, 10],
      filters: 32,
      kernelSize: 5,
      padding: 'same',
      activation: 'relu'
    }));
    
    this.model.add(tf.layers.maxPooling1d({
      poolSize: 2
    }));
    
    this.model.add(tf.layers.conv1d({
      filters: 64,
      kernelSize: 3,
      padding: 'same',
      activation: 'relu'
    }));
    
    this.model.add(tf.layers.globalAveragePooling1d());
    
    this.model.add(tf.layers.dense({
      units: 32,
      activation: 'relu',
      kernelRegularizer: tf.regularizers.l2({ l2: 0.01 })
    }));
    
    // Output: 6 intent probabilities + 1 confidence score
    this.model.add(tf.layers.dense({
      units: 7,
      activation: 'softmax'
    }));
    
    // Compile with custom loss
    this.model.compile({
      optimizer: tf.train.adam(0.001),
      loss: this._customIntentLoss,
      metrics: ['accuracy', 'precision', 'recall']
    });
    
    // Load pre-trained weights if available
    await this._loadModelWeights();
  }

  _customIntentLoss(yTrue, yPred) {
    // Weighted loss focusing on prediction confidence
    const confidenceWeight = 2.0;
    const intentWeights = tf.tensor([1.0, 1.2, 1.5, 1.1, 0.8, 1.3, confidenceWeight]);
    
    const weightedError = tf.mul(
      tf.sub(yTrue, yPred),
      intentWeights
    );
    
    return tf.mean(tf.square(weightedError));
  }

  async _loadModelWeights() {
    try {
      const weightsPath = '/models/intent-predictor/model.json';
      this.model = await tf.loadLayersModel(weightsPath);
      this.isTrained = true;
      console.log('✅ Intent model loaded from pre-trained weights');
    } catch (error) {
      console.log('⚠️ No pre-trained model found, using fresh initialization');
      this.isTrained = false;
    }
  }

  _startPredictionPipeline() {
    // Real-time prediction loop
    setInterval(async () => {
      if (!this.isTrained) return;
      
      const features = await this._extractTemporalFeatures();
      if (!features || features.length < 50) return;
      
      const prediction = await this.predict(features);
      this._processPrediction(prediction);
    }, this.samplingRate);
  }

  async _extractTemporalFeatures() {
    const state = this.stateStore.getCognitiveState(this.temporalWindow);
    
    // Extract relevant features over time window
    const features = [];
    const timestamps = [];
    
    // This would come from state history buffer
    // For now, simulate temporal features
    for (let i = 0; i < 50; i++) {
      const timeOffset = i * (this.samplingRate / 1000); // Convert to seconds
      const simulatedState = this._simulateStateAtTime(timeOffset);
      
      features.push(this._stateToFeatureVector(simulatedState));
      timestamps.push(Date.now() - (49 - i) * this.samplingRate);
    }
    
    return { features, timestamps };
  }

  _stateToFeatureVector(state) {
    // Convert cognitive state to feature vector
    return [
      state.neural.attention,
      state.neural.focus,
      state.neural.cognitiveLoad,
      state.neural.emotionalValence,
      state.neural.arousal,
      state.neural.entropy,
      state.neural.coherence,
      state.biometric.heartRate / 100, // Normalized
      state.biometric.pupilDilation / 8, // Normalized
      state.biometric.galvanicSkinResponse
    ];
  }

  async predict(featureData) {
    if (!this.model || !this.isTrained) {
      return this._fallbackPrediction(featureData);
    }
    
    try {
      // Convert to tensor
      const features = featureData.features;
      const inputTensor = tf.tensor3d([features]);
      
      // Make prediction
      const prediction = this.model.predict(inputTensor);
      const predictionArray = await prediction.array();
      
      // Clean up tensors
      inputTensor.dispose();
      prediction.dispose();
      
      const result = predictionArray[0];
      const intentProbs = result.slice(0, 6);
      const confidence = result[6];
      
      // Find highest probability intent
      const maxIndex = intentProbs.indexOf(Math.max(...intentProbs));
      const intentNames = Array.from(this.intentCategories.keys());
      const predictedIntent = intentNames[maxIndex];
      
      return {
        intent: predictedIntent,
        probability: intentProbs[maxIndex],
        confidence: confidence,
        distribution: intentProbs.reduce((obj, prob, idx) => {
          obj[intentNames[idx]] = prob;
          return obj;
        }, {}),
        features: this._extractPredictionFeatures(features),
        timestamp: Date.now()
      };
      
    } catch (error) {
      console.error('Prediction error:', error);
      return this._fallbackPrediction(featureData);
    }
  }

  _fallbackPrediction(featureData) {
    // Rule-based fallback when model isn't available
    const latestFeatures = featureData.features[featureData.features.length - 1];
    
    // Simple heuristic prediction
    const attention = latestFeatures[0];
    const emotionalValence = latestFeatures[3];
    const arousal = latestFeatures[4];
    
    let intent;
    let probability;
    
    if (attention > 0.7 && arousal > 0.6) {
      intent = 'learn';
      probability = 0.8;
    } else if (emotionalValence > 0.5 && arousal < 0.4) {
      intent = 'explore';
      probability = 0.7;
    } else if (attention < 0.3 && arousal < 0.3) {
      intent = 'rest';
      probability = 0.6;
    } else {
      intent = 'explore';
      probability = 0.5;
    }
    
    return {
      intent,
      probability,
      confidence: 0.5,
      distribution: { [intent]: probability },
      isFallback: true,
      timestamp: Date.now()
    };
  }

  _processPrediction(prediction) {
    // Apply attention mechanism
    const attended = this.attention.apply(prediction);
    
    // Store in history
    this.predictionHistory.push({
      ...attended,
      timestamp: Date.now()
    });
    
    // Keep only last 100 predictions
    if (this.predictionHistory.length > 100) {
      this.predictionHistory.shift();
    }
    
    // Emit prediction if confidence threshold met
    if (attended.confidence >= this.confidenceThreshold) {
      this._emitIntentPrediction(attended);
    }
    
    // Online learning: Update model with prediction feedback
    this._onlineLearningUpdate(attended);
  }

  _emitIntentPrediction(prediction) {
    // Emit event or update state store
    const intentEvent = {
      type: 'INTENT_PREDICTED',
      payload: prediction,
      metadata: {
        modelVersion: '1.0',
        inferenceTime: Date.now() - prediction.timestamp,
        featuresUsed: prediction.features?.length || 0
      }
    };
    
    // Update state store
    this.stateStore.updateIntentState({
      primaryIntent: prediction.intent,
      confidence: prediction.confidence,
      timestamp: Date.now()
    });
    
    // Dispatch custom event
    window.dispatchEvent(new CustomEvent('eidolon:intent-predicted', {
      detail: intentEvent
    }));
  }

  async _onlineLearningUpdate(prediction) {
    if (!this.isTrained || !prediction.feedback) return;
    
    // Implement online learning with replay buffer
    const replayBuffer = this._getReplayBuffer();
    
    // Add new experience
    replayBuffer.push({
      state: prediction.features,
      action: prediction.intent,
      reward: this._calculateReward(prediction),
      nextState: null, // Would be next state in sequence
      done: false
    });
    
    // Sample batch for training
    if (replayBuffer.length >= 32) {
      const batch = this._sampleBatch(replayBuffer, 32);
      await this._trainOnBatch(batch);
    }
  }

  _calculateReward(prediction) {
    // Reward function for reinforcement learning
    let reward = prediction.confidence * 10;
    
    // Bonus for correct predictions (if feedback available)
    if (prediction.feedback?.correct) {
      reward += 20;
    }
    
    // Penalty for incorrect predictions
    if (prediction.feedback?.incorrect) {
      reward -= 15;
    }
    
    // Bonus for novel predictions (prevent mode collapse)
    const recentIntents = this.predictionHistory
      .slice(-10)
      .map(p => p.intent);
    
    const isNovel = !recentIntents.includes(prediction.intent);
    if (isNovel) {
      reward += 5;
    }
    
    return reward;
  }

  async _trainOnBatch(batch) {
    // Convert batch to tensors
    const states = batch.map(exp => exp.state);
    const actions = batch.map(exp => 
      Array.from(this.intentCategories.keys()).indexOf(exp.action)
    );
    const rewards = batch.map(exp => exp.reward);
    
    const statesTensor = tf.tensor3d(states);
    const actionsTensor = tf.oneHot(
      tf.tensor1d(actions, 'int32'),
      this.intentCategories.size
    );
    const rewardsTensor = tf.tensor2d(rewards, [rewards.length, 1]);
    
    // Train for one epoch
    await this.model.fit(statesTensor, actionsTensor, {
      epochs: 1,
      batchSize: 32,
      validationSplit: 0.2,
      callbacks: {
        onBatchEnd: (batch, logs) => {
          if (logs && logs.loss < 0.1) {
            this.confidenceThreshold = Math.min(0.9, this.confidenceThreshold + 0.01);
          }
        }
      }
    });
    
    // Clean up
    statesTensor.dispose();
    actionsTensor.dispose();
    rewardsTensor.dispose();
  }

  // Public API
  async getCurrentIntent() {
    const features = await this._extractTemporalFeatures();
    if (!features) return null;
    
    return await this.predict(features);
  }

  getIntentHistory(lookbackMs = 30000) {
    const cutoff = Date.now() - lookbackMs;
    return this.predictionHistory.filter(p => p.timestamp >= cutoff);
  }

  getIntentPatterns() {
    // Analyze patterns in intent history
    const recent = this.getIntentHistory(60000); // Last minute
    
    if (recent.length < 3) return null;
    
    // Calculate transition probabilities
    const transitions = new Map();
    
    for (let i = 1; i < recent.length; i++) {
      const from = recent[i - 1].intent;
      const to = recent[i].intent;
      const key = `${from}→${to}`;
      
      transitions.set(key, (transitions.get(key) || 0) + 1);
    }
    
    // Calculate entropy of intent sequence
    const intentSequence = recent.map(p => p.intent);
    const entropy = this._calculateSequenceEntropy(intentSequence);
    
    return {
      transitions: Object.fromEntries(transitions),
      entropy,
      frequency: recent.length / 60, // intents per minute
      stability: 1 - entropy // Higher = more stable pattern
    };
  }

  provideFeedback(predictionId, isCorrect, userIntent = null) {
    // Find prediction in history
    const prediction = this.predictionHistory.find(p => 
      p.id === predictionId || p.timestamp === predictionId
    );
    
    if (!prediction) return false;
    
    // Add feedback
    prediction.feedback = {
      isCorrect,
      userIntent,
      providedAt: Date.now(),
      latency: Date.now() - prediction.timestamp
    };
    
    // Trigger online learning
    this._onlineLearningUpdate(prediction);
    
    return true;
  }

  // Utility methods
  _simulateStateAtTime(offsetSeconds) {
    // Simulate state at past time (for demo)
    const current = this.stateStore.getCognitiveState();
    
    // Add some temporal variation
    const variation = Math.sin(offsetSeconds * Math.PI * 2) * 0.1;
    
    return {
      neural: {
        ...current.neural,
        attention: Math.max(0, Math.min(1, current.neural.attention + variation)),
        arousal: Math.max(0, Math.min(1, current.neural.arousal - variation * 0.5))
      },
      biometric: current.biometric,
      environment: current.environment
    };
  }

  _getReplayBuffer() {
    if (!this.replayBuffer) {
      this.replayBuffer = [];
    }
    return this.replayBuffer;
  }

  _sampleBuffer(buffer, size) {
    if (buffer.length <= size) return buffer;
    
    const indices = new Set();
    while (indices.size < size) {
      indices.add(Math.floor(Math.random() * buffer.length));
    }
    
    return Array.from(indices).map(i => buffer[i]);
  }

  _calculateSequenceEntropy(sequence) {
    if (sequence.length < 2) return 0;
    
    const counts = new Map();
    sequence.forEach(item => {
      counts.set(item, (counts.get(item) || 0) + 1);
    });
    
    let entropy = 0;
    const total = sequence.length;
    
    counts.forEach(count => {
      const probability = count / total;
      entropy -= probability * Math.log2(probability);
    });
    
    return entropy / Math.log2(counts.size); // Normalized
  }

  _extractPredictionFeatures(features) {
    // Extract meaningful features from raw data
    const lastFeature = features[features.length - 1];
    const meanFeature = features.reduce((acc, curr) => 
      acc.map((val, idx) => val + curr[idx]), 
      new Array(lastFeature.length).fill(0)
    ).map(val => val / features.length);
    
    const stdFeature = features.reduce((acc, curr) => 
      acc.map((val, idx) => val + Math.pow(curr[idx] - meanFeature[idx], 2)),
      new Array(lastFeature.length).fill(0)
    ).map(val => Math.sqrt(val / features.length));
    
    return {
      last: lastFeature,
      mean: meanFeature,
      std: stdFeature,
      trend: lastFeature.map((val, idx) => val - meanFeature[idx])
    };
  }
}

// Export singleton
export const intentPredictor = new IntentPredictor();