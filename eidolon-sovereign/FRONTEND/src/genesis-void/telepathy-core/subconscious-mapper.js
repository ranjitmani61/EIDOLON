// Production-Ready Subconscious Mapper
// Maps subconscious biometric and behavioral patterns to cognitive states

import * as tf from '@tensorflow/tfjs';
import { Observable, Subject, merge } from 'rxjs';
import { bufferTime, map, filter, scan, distinctUntilChanged } from 'rxjs/operators';
import { CognitiveStateStore } from './cognitive-state-store';

class SubconsciousMapper {
  constructor() {
    this.stateStore = CognitiveStateStore;
    
    // Signal Processing
    this._rawSignals = new Subject();
    this._processedPatterns = new Subject();
    this._cognitiveMappings = new Subject();
    
    // Neural Networks
    this._patternRecognizer = null;
    this._emotionClassifier = null;
    this._intentExtractor = null;
    
    // Pattern Databases
    this._archetypePatterns = new Map();
    this._microExpressionDB = new Map();
    this._gestureSemantics = new Map();
    this._biometricBaselines = new Map();
    
    // Temporal Analysis
    this._temporalBuffer = [];
    this._patternHistory = [];
    this._anomalyDetector = new AnomalyDetector();
    
    // Initialize
    this._initializePatternRecognition();
    this._initializeSignalProcessing();
    this._loadArchetypePatterns();
    
    console.log('🕵️ SubconsciousMapper initialized with deep pattern recognition');
  }

  // ==================== PATTERN RECOGNITION INIT ====================

  async _initializePatternRecognition() {
    // Initialize neural networks for pattern recognition
    
    // Pattern Recognizer CNN
    this._patternRecognizer = tf.sequential();
    this._patternRecognizer.add(tf.layers.conv1d({
      inputShape: [100, 8], // 100 time steps, 8 features
      filters: 32,
      kernelSize: 5,
      activation: 'relu',
      padding: 'same'
    }));
    this._patternRecognizer.add(tf.layers.maxPooling1d({ poolSize: 2 }));
    this._patternRecognizer.add(tf.layers.conv1d({
      filters: 64,
      kernelSize: 3,
      activation: 'relu',
      padding: 'same'
    }));
    this._patternRecognizer.add(tf.layers.globalAveragePooling1d());
    this._patternRecognizer.add(tf.layers.dense({
      units: 32,
      activation: 'relu'
    }));
    this._patternRecognizer.add(tf.layers.dense({
      units: 10, // Number of pattern classes
      activation: 'softmax'
    }));
    
    // Emotion Classifier
    this._emotionClassifier = tf.sequential();
    this._emotionClassifier.add(tf.layers.dense({
      inputShape: [6], // 6 biometric features
      units: 16,
      activation: 'relu'
    }));
    this._emotionClassifier.add(tf.layers.dense({
      units: 8,
      activation: 'relu'
    }));
    this._emotionClassifier.add(tf.layers.dense({
      units: 4, // 4 emotion dimensions
      activation: 'tanh'
    }));
    
    // Intent Extractor (LSTM)
    this._intentExtractor = tf.sequential();
    this._intentExtractor.add(tf.layers.lstm({
      units: 32,
      inputShape: [50, 12], // 50 time steps, 12 features
      returnSequences: false
    }));
    this._intentExtractor.add(tf.layers.dense({
      units: 6, // 6 intent classes
      activation: 'softmax'
    }));
    
    // Compile models
    this._patternRecognizer.compile({
      optimizer: 'adam',
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy']
    });
    
    this._emotionClassifier.compile({
      optimizer: 'adam',
      loss: 'meanSquaredError',
      metrics: ['mse']
    });
    
    this._intentExtractor.compile({
      optimizer: 'adam',
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy']
    });
    
    console.log('🧠 Neural networks initialized for subconscious mapping');
  }

  _initializeSignalProcessing() {
    // Setup signal processing pipeline
    const biometricStream = this._rawSignals.pipe(
      filter(signal => signal.type === 'biometric'),
      bufferTime(100), // 100ms windows
      filter(buffer => buffer.length > 0),
      map(buffer => this._processBiometricBuffer(buffer))
    );
    
    const behavioralStream = this._rawSignals.pipe(
      filter(signal => signal.type === 'behavioral'),
      bufferTime(50), // 50ms windows
      filter(buffer => buffer.length > 0),
      map(buffer => this._processBehavioralBuffer(buffer))
    );
    
    const environmentalStream = this._rawSignals.pipe(
      filter(signal => signal.type === 'environmental'),
      bufferTime(1000), // 1s windows
      filter(buffer => buffer.length > 0),
      map(buffer => this._processEnvironmentalBuffer(buffer))
    );
    
    // Merge and process all streams
    merge(biometricStream, behavioralStream, environmentalStream).pipe(
      bufferTime(200), // Combine every 200ms
      filter(buffer => buffer.length > 0),
      map(buffer => this._integrateSignals(buffer)),
      filter(integrated => integrated.confidence > 0.1),
      distinctUntilChanged((prev, curr) => 
        Math.abs(prev.cognitiveLoad - curr.cognitiveLoad) < 0.01 &&
        Math.abs(prev.emotionalValence - curr.emotionalValence) < 0.01
      )
    ).subscribe(integrated => {
      this._mapToCognitiveState(integrated);
    });
  }

  // ==================== SIGNAL PROCESSING ====================

  _processBiometricBuffer(buffer) {
    const features = this._extractBiometricFeatures(buffer);
    
    // Calculate signal quality
    const quality = this._calculateBiometricQuality(features);
    
    // Detect anomalies
    const anomalies = this._anomalyDetector.detectBiometricAnomalies(features);
    
    // Classify emotional state
    const emotion = this._classifyEmotionFromBiometrics(features);
    
    return {
      type: 'biometric',
      features,
      quality,
      anomalies,
      emotion,
      timestamp: Date.now(),
      sampleCount: buffer.length
    };
  }

  _processBehavioralBuffer(buffer) {
    const gestures = buffer.filter(s => s.data.gesture).map(s => s.data.gesture);
    const gaze = buffer.filter(s => s.data.gaze).map(s => s.data.gaze);
    const hesitations = buffer.filter(s => s.data.hesitation).map(s => s.data.hesitation);
    
    const patterns = {
      gestures: this._analyzeGesturePatterns(gestures),
      gaze: this._analyzeGazeDynamics(gaze),
      hesitations: this._analyzeHesitationPatterns(hesitations),
      activityLevel: this._calculateActivityLevel(buffer)
    };
    
    // Extract behavioral intent
    const behavioralIntent = this._extractBehavioralIntent(patterns);
    
    return {
      type: 'behavioral',
      patterns,
      intent: behavioralIntent,
      coherence: this._calculateBehavioralCoherence(patterns),
      timestamp: Date.now(),
      sampleCount: buffer.length
    };
  }

  _processEnvironmentalBuffer(buffer) {
    const environmental = buffer.reduce((acc, curr) => {
      Object.keys(curr.data).forEach(key => {
        if (!acc[key]) acc[key] = [];
        acc[key].push(curr.data[key]);
      });
      return acc;
    }, {});
    
    // Calculate averages
    const averages = {};
    Object.keys(environmental).forEach(key => {
      const values = environmental[key];
      if (values.length > 0) {
        averages[key] = values.reduce((sum, val) => sum + val, 0) / values.length;
      }
    });
    
    // Detect environmental stress
    const stress = this._calculateEnvironmentalStress(averages);
    
    return {
      type: 'environmental',
      averages,
      stress,
      variability: this._calculateEnvironmentalVariability(environmental),
      timestamp: Date.now(),
      sampleCount: buffer.length
    };
  }

  _integrateSignals(signalBuffers) {
    // Integrate multiple signal types
    const biometric = signalBuffers.find(s => s.type === 'biometric');
    const behavioral = signalBuffers.find(s => s.type === 'behavioral');
    const environmental = signalBuffers.find(s => s.type === 'environmental');
    
    // Calculate weights based on quality
    const biometricWeight = biometric ? biometric.quality : 0;
    const behavioralWeight = behavioral ? behavioral.coherence : 0;
    const environmentalWeight = environmental ? (1 - environmental.stress) : 0.5;
    
    const totalWeight = biometricWeight + behavioralWeight + environmentalWeight;
    
    // Integrate cognitive load
    let cognitiveLoad = 0;
    if (biometric && biometric.emotion) {
      cognitiveLoad += Math.abs(biometric.emotion.arousal) * biometricWeight;
    }
    if (behavioral) {
      cognitiveLoad += (1 - behavioral.coherence) * behavioralWeight;
    }
    
    // Integrate emotional valence
    let emotionalValence = 0;
    if (biometric && biometric.emotion) {
      emotionalValence += biometric.emotion.valence * biometricWeight;
    }
    if (environmental) {
      emotionalValence -= environmental.stress * environmentalWeight * 0.5;
    }
    
    // Normalize
    if (totalWeight > 0) {
      cognitiveLoad /= totalWeight;
      emotionalValence /= totalWeight;
    }
    
    // Calculate overall confidence
    const confidence = Math.min(1.0, totalWeight / 3);
    
    // Detect integrated patterns
    const patterns = this._detectIntegratedPatterns(
      biometric, behavioral, environmental
    );
    
    return {
      cognitiveLoad: Math.max(0, Math.min(1, cognitiveLoad)),
      emotionalValence: Math.max(-1, Math.min(1, emotionalValence)),
      attention: this._calculateIntegratedAttention(biometric, behavioral),
      arousal: biometric ? biometric.emotion?.arousal || 0.5 : 0.5,
      patterns,
      confidence,
      timestamp: Date.now(),
      signalSources: {
        biometric: !!biometric,
        behavioral: !!behavioral,
        environmental: !!environmental
      }
    };
  }

  // ==================== PATTERN DETECTION ====================

  _detectIntegratedPatterns(biometric, behavioral, environmental) {
    const patterns = [];
    
    // Flow state pattern
    if (biometric && behavioral) {
      const isFlow = 
        biometric.emotion?.valence > 0.7 &&
        biometric.emotion?.arousal > 0.6 &&
        behavioral.coherence > 0.8;
      
      if (isFlow) {
        patterns.push({
          type: 'flow_state',
          confidence: biometric.quality * behavioral.coherence,
          characteristics: {
            high_focus: true,
            emotional_engagement: true,
            temporal_distortion: true
          }
        });
      }
    }
    
    // Stress pattern
    if (biometric && environmental) {
      const isStressed =
        biometric.emotion?.valence < -0.5 &&
        biometric.emotion?.arousal > 0.7 &&
        environmental.stress > 0.6;
      
      if (isStressed) {
        patterns.push({
          type: 'stress',
          confidence: (1 - biometric.emotion.valence) * environmental.stress,
          characteristics: {
            sympathetic_arousal: true,
            negative_valence: true,
            environmental_pressure: true
          }
        });
      }
    }
    
    // Curiosity pattern
    if (behavioral) {
      const isCurious =
        behavioral.patterns?.gaze?.entropy > 0.7 &&
        behavioral.patterns?.activityLevel > 0.6 &&
        (!biometric || biometric.emotion?.arousal > 0.5);
      
      if (isCurious) {
        patterns.push({
          type: 'curiosity',
          confidence: behavioral.coherence,
          characteristics: {
            exploratory_gaze: true,
            behavioral_activation: true,
            moderate_arousal: true
          }
        });
      }
    }
    
    // Boredom pattern
    if (biometric && behavioral) {
      const isBored =
        biometric.emotion?.arousal < 0.3 &&
        behavioral.patterns?.activityLevel < 0.3 &&
        behavioral.patterns?.hesitations?.cognitiveLoad === 'low';
      
      if (isBored) {
        patterns.push({
          type: 'boredom',
          confidence: (1 - biometric.emotion.arousal) * (1 - behavioral.patterns.activityLevel),
          characteristics: {
            low_arousal: true,
            behavioral_inactivity: true,
            lack_of_engagement: true
          }
        });
      }
    }
    
    return patterns;
  }

  // ==================== COGNITIVE MAPPING ====================

  async _mapToCognitiveState(integratedSignal) {
    // Use neural networks to map to cognitive state
    const patternTensor = this._createPatternTensor(integratedSignal);
    
    let patternPrediction = null;
    let intentPrediction = null;
    
    if (this._patternRecognizer && patternTensor) {
      patternPrediction = this._patternRecognizer.predict(patternTensor);
      patternTensor.dispose();
    }
    
    // Extract intent if behavioral data is available
    if (integratedSignal.signalSources.behavioral) {
      const intentTensor = this._createIntentTensor(integratedSignal);
      if (this._intentExtractor && intentTensor) {
        intentPrediction = this._intentExtractor.predict(intentTensor);
        intentTensor.dispose();
      }
    }
    
    // Create cognitive mapping
    const mapping = {
      cognitiveLoad: integratedSignal.cognitiveLoad,
      emotionalValence: integratedSignal.emotionalValence,
      attention: integratedSignal.attention,
      arousal: integratedSignal.arousal,
      patterns: integratedSignal.patterns,
      predictedPattern: patternPrediction ? await this._interpretPatternPrediction(patternPrediction) : null,
      predictedIntent: intentPrediction ? await this._interpretIntentPrediction(intentPrediction) : null,
      confidence: integratedSignal.confidence,
      timestamp: Date.now()
    };
    
    // Clean up tensors
    if (patternPrediction) patternPrediction.dispose();
    if (intentPrediction) intentPrediction.dispose();
    
    // Emit mapping
    this._cognitiveMappings.next(mapping);
    
    // Update state store
    this._updateStateStore(mapping);
    
    // Store in history
    this._storeMapping(mapping);
  }

  _updateStateStore(mapping) {
    const current = this.stateStore.getCognitiveState();
    
    // Update neural state with subconscious mapping
    this.stateStore.updateNeuralState({
      cognitiveLoad: mapping.cognitiveLoad,
      emotionalValence: mapping.emotionalValence,
      attention: mapping.attention,
      arousal: mapping.arousal,
      subconsciousPatterns: mapping.patterns
    });
  }

  // ==================== PUBLIC API ====================

  feedSignal(signal) {
    // Validate and feed signal to mapper
    const validated = this._validateSignal(signal);
    if (!validated) return false;
    
    this._rawSignals.next({
      ...validated,
      timestamp: Date.now()
    });
    
    return true;
  }

  getCognitiveMappings() {
    return this._cognitiveMappings.asObservable();
  }

  getPatternHistory(duration = 60000) {
    const cutoff = Date.now() - duration;
    return this._patternHistory.filter(m => m.timestamp >= cutoff);
  }

  getCurrentMapping() {
    if (this._patternHistory.length === 0) return null;
    return this._patternHistory[this._patternHistory.length - 1];
  }

  calibrate(baselineSignals) {
    // Calibrate with baseline signals
    const baselines = {};
    
    baselineSignals.forEach(signal => {
      if (signal.type === 'biometric') {
        this._updateBiometricBaseline(signal.data);
      }
    });
    
    return this._biometricBaselines;
  }

  detectPattern(patternType) {
    // Check if specific pattern is present in recent history
    const recent = this.getPatternHistory(30000); // Last 30 seconds
    
    return recent.some(mapping => 
      mapping.patterns.some(p => p.type === patternType)
    );
  }

  getPatternStatistics() {
    const recent = this.getPatternHistory(300000); // Last 5 minutes
    
    const stats = {
      totalMappings: recent.length,
      patternFrequency: {},
      averageConfidence: 0,
      cognitiveLoad: { min: 1, max: 0, avg: 0 },
      emotionalValence: { min: 1, max: -1, avg: 0 }
    };
    
    if (recent.length === 0) return stats;
    
    recent.forEach(mapping => {
      // Update pattern frequencies
      mapping.patterns.forEach(pattern => {
        stats.patternFrequency[pattern.type] = 
          (stats.patternFrequency[pattern.type] || 0) + 1;
      });
      
      // Update confidence
      stats.averageConfidence += mapping.confidence;
      
      // Update cognitive load
      stats.cognitiveLoad.min = Math.min(stats.cognitiveLoad.min, mapping.cognitiveLoad);
      stats.cognitiveLoad.max = Math.max(stats.cognitiveLoad.max, mapping.cognitiveLoad);
      stats.cognitiveLoad.avg += mapping.cognitiveLoad;
      
      // Update emotional valence
      stats.emotionalValence.min = Math.min(stats.emotionalValence.min, mapping.emotionalValence);
      stats.emotionalValence.max = Math.max(stats.emotionalValence.max, mapping.emotionalValence);
      stats.emotionalValence.avg += mapping.emotionalValence;
    });
    
    // Calculate averages
    const count = recent.length;
    stats.averageConfidence /= count;
    stats.cognitiveLoad.avg /= count;
    stats.emotionalValence.avg /= count;
    
    // Convert pattern frequencies to percentages
    Object.keys(stats.patternFrequency).forEach(pattern => {
      stats.patternFrequency[pattern] = stats.patternFrequency[pattern] / count;
    });
    
    return stats;
  }

  reset() {
    // Reset mapper to initial state
    this._patternHistory = [];
    this._temporalBuffer = [];
    this._anomalyDetector.reset();
    
    return true;
  }

  // ==================== UTILITY METHODS ====================

  _loadArchetypePatterns() {
    // Load archetypal subconscious patterns
    this._archetypePatterns.set('flow_state', {
      biometric: {
        heartRate: { mean: 75, std: 5 },
        hrv: { mean: 0.6, std: 0.1 },
        pupilDilation: { mean: 5.5, std: 0.5 }
      },
      behavioral: {
        gestureCoherence: 0.8,
        gazeStability: 0.7,
        hesitationFrequency: 0.1
      },
      cognitive: {
        load: 0.7,
        valence: 0.8,
        arousal: 0.6
      }
    });
    
    this._archetypePatterns.set('stress', {
      biometric: {
        heartRate: { mean: 90, std: 10 },
        hrv: { mean: 0.3, std: 0.2 },
        gsr: { mean: 0.8, std: 0.2 }
      },
      behavioral: {
        gestureCoherence: 0.3,
        gazeInstability: 0.8,
        hesitationFrequency: 0.6
      },
      cognitive: {
        load: 0.9,
        valence: -0.7,
        arousal: 0.9
      }
    });
    
    this._archetypePatterns.set('curiosity', {
      biometric: {
        pupilDilation: { mean: 6.5, std: 0.5 },
        heartRate: { mean: 80, std: 5 },
        hrv: { mean: 0.5, std: 0.1 }
      },
      behavioral: {
        gazeEntropy: 0.8,
        gestureVariety: 0.7,
        activityLevel: 0.6
      },
      cognitive: {
        load: 0.5,
        valence: 0.6,
        arousal: 0.5
      }
    });
  }

  _validateSignal(signal) {
    if (!signal || !signal.type || !signal.data) return null;
    
    const validTypes = ['biometric', 'behavioral', 'environmental'];
    if (!validTypes.includes(signal.type)) return null;
    
    return {
      type: signal.type,
      data: signal.data,
      metadata: signal.metadata || {}
    };
  }

  _extractBiometricFeatures(buffer) {
    const features = {
      heartRate: [],
      heartRateVariability: [],
      pupilDilation: [],
      galvanicSkinResponse: [],
      breathingRate: [],
      microSaccades: []
    };
    
    buffer.forEach(signal => {
      Object.keys(features).forEach(key => {
        if (signal.data[key] !== undefined) {
          features[key].push(signal.data[key]);
        }
      });
    });
    
    // Calculate statistics
    const stats = {};
    Object.keys(features).forEach(key => {
      const values = features[key];
      if (values.length > 0) {
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
        
        stats[key] = {
          mean,
          std: Math.sqrt(variance),
          min: Math.min(...values),
          max: Math.max(...values),
          range: Math.max(...values) - Math.min(...values),
          cv: Math.sqrt(variance) / mean // Coefficient of variation
        };
      }
    });
    
    return stats;
  }

  _calculateBiometricQuality(features) {
    let quality = 0.5;
    
    // Check for physiological plausibility
    const plausibilityChecks = {
      heartRate: (stats) => stats.mean > 40 && stats.mean < 180,
      pupilDilation: (stats) => stats.mean > 2 && stats.mean < 8,
      breathingRate: (stats) => stats.mean > 4 && stats.mean < 40
    };
    
    Object.keys(plausibilityChecks).forEach(key => {
      if (features[key] && plausibilityChecks[key](features[key])) {
        quality += 0.1;
      }
    });
    
    // Check signal stability (low CV is better)
    let cvSum = 0;
    let cvCount = 0;
    
    Object.keys(features).forEach(key => {
      if (features[key] && features[key].cv) {
        cvSum += features[key].cv;
        cvCount++;
      }
    });
    
    if (cvCount > 0) {
      const avgCV = cvSum / cvCount;
      quality += (1 - Math.min(avgCV, 1)) * 0.3;
    }
    
    return Math.min(1.0, quality);
  }

  _classifyEmotionFromBiometrics(features) {
    // Simplified emotion classification from biometrics
    const hr = features.heartRate?.mean || 70;
    const hrv = features.heartRateVariability?.mean || 0.5;
    const gsr = features.galvanicSkinResponse?.mean || 0.5;
    const pupil = features.pupilDilation?.mean || 4;
    
    // Valence (positive/negative emotion)
    let valence = 0;
    if (hrv > 0.6) valence += 0.3; // High HRV indicates positive
    if (gsr > 0.7) valence -= 0.2; // High GSR indicates stress
    
    // Arousal (intensity of emotion)
    let arousal = 0;
    if (hr > 85) arousal += 0.3; // High HR indicates high arousal
    if (pupil > 5.5) arousal += 0.2; // Dilated pupils indicate arousal
    if (gsr > 0.6) arousal += 0.2; // High GSR indicates arousal
    
    // Normalize
    valence = Math.max(-1, Math.min(1, valence));
    arousal = Math.max(0, Math.min(1, arousal));
    
    return { valence, arousal };
  }

  _analyzeGesturePatterns(gestures) {
    if (gestures.length === 0) return null;
    
    // Classify gestures
    const classified = gestures.map(gesture => 
      this._classifyGesture(gesture)
    ).filter(g => g !== null);
    
    // Calculate gesture statistics
    const types = classified.map(g => g.type);
    const typeCounts = types.reduce((acc, type) => {
      acc[type] = (acc[type] || 0) + 1;
      return acc;
    }, {});
    
    // Calculate gesture coherence
    const coherence = this._calculateGestureCoherence(classified);
    
    return {
      count: gestures.length,
      classified,
      typeDistribution: typeCounts,
      coherence,
      entropy: this._calculateGestureEntropy(classified)
    };
  }

  _classifyGesture(gesture) {
    // Simple gesture classification
    if (!gesture || !gesture.type) return null;
    
    const gestureTypes = {
      'circular': { intent: 'explore', confidence: 0.7 },
      'linear': { intent: 'directed', confidence: 0.6 },
      'zigzag': { intent: 'uncertain', confidence: 0.5 },
      'spiral': { intent: 'deepen', confidence: 0.8 },
      'pulse': { intent: 'emphasize', confidence: 0.6 }
    };
    
    const typeInfo = gestureTypes[gesture.type];
    if (!typeInfo) return null;
    
    return {
      type: gesture.type,
      intent: typeInfo.intent,
      confidence: typeInfo.confidence * (gesture.intensity || 0.5),
      magnitude: gesture.magnitude || 0,
      duration: gesture.duration || 0
    };
  }

  _calculateGestureCoherence(gestures) {
    if (gestures.length < 2) return 0.5;
    
    // Check if gestures form a coherent pattern
    const intents = gestures.map(g => g.intent);
    const uniqueIntents = new Set(intents).size;
    
    // More unique intents = less coherence
    return 1 - (uniqueIntents - 1) / gestures.length;
  }

  _calculateGestureEntropy(gestures) {
    if (gestures.length === 0) return 0;
    
    const typeCounts = gestures.reduce((acc, g) => {
      acc[g.type] = (acc[g.type] || 0) + 1;
      return acc;
    }, {});
    
    const total = gestures.length;
    let entropy = 0;
    
    Object.values(typeCounts).forEach(count => {
      const probability = count / total;
      entropy -= probability * Math.log2(probability);
    });
    
    return entropy / Math.log2(Object.keys(typeCounts).length); // Normalized
  }

  _analyzeGazeDynamics(gazeData) {
    if (gazeData.length === 0) return null;
    
    const fixations = gazeData.filter(g => g.type === 'fixation');
    const saccades = gazeData.filter(g => g.type === 'saccade');
    
    return {
      fixations: {
        count: fixations.length,
        avgDuration: fixations.reduce((sum, f) => sum + f.duration, 0) / fixations.length,
        dispersion: this._calculateGazeDispersion(fixations)
      },
      saccades: {
        count: saccades.length,
        avgAmplitude: saccades.reduce((sum, s) => sum + s.amplitude, 0) / saccades.length,
        avgVelocity: saccades.reduce((sum, s) => sum + s.velocity, 0) / saccades.length
      },
      entropy: this._calculateGazeEntropy(gazeData),
      scanPath: gazeData.map(g => g.coordinates)
    };
  }

  _calculateGazeDispersion(fixations) {
    if (fixations.length < 2) return 0;
    
    const coordinates = fixations.map(f => f.coordinates);
    const centroid = {
      x: coordinates.reduce((sum, c) => sum + c.x, 0) / coordinates.length,
      y: coordinates.reduce((sum, c) => sum + c.y, 0) / coordinates.length
    };
    
    const distances = coordinates.map(c => 
      Math.sqrt(Math.pow(c.x - centroid.x, 2) + Math.pow(c.y - centroid.y, 2))
    );
    
    return distances.reduce((sum, d) => sum + d, 0) / distances.length;
  }

  _calculateGazeEntropy(gazeData) {
    if (gazeData.length < 2) return 0;
    
    // Discretize screen into 4x4 grid
    const grid = Array(16).fill(0);
    
    gazeData.forEach(gaze => {
      const x = Math.floor(gaze.coordinates.x / (screen.width / 4));
      const y = Math.floor(gaze.coordinates.y / (screen.height / 4));
      const index = y * 4 + x;
      if (index >= 0 && index < 16) {
        grid[index]++;
      }
    });
    
    const total = grid.reduce((sum, count) => sum + count, 0);
    if (total === 0) return 0;
    
    const probabilities = grid.map(count => count / total);
    
    return -probabilities.reduce((entropy, p) => 
      p > 0 ? entropy + p * Math.log2(p) : entropy, 0
    ) / Math.log2(16);
  }

  _analyzeHesitationPatterns(hesitations) {
    if (hesitations.length === 0) return null;
    
    const durations = hesitations.map(h => h.duration);
    const frequencies = hesitations.map(h => h.frequency);
    
    return {
      count: hesitations.length,
      avgDuration: durations.reduce((a, b) => a + b, 0) / durations.length,
      avgFrequency: frequencies.reduce((a, b) => a + b, 0) / frequencies.length,
      pattern: this._detectHesitationPattern(hesitations)
    };
  }

  _detectHesitationPattern(hesitations) {
    if (hesitations.length < 3) return 'random';
    
    const durations = hesitations.map(h => h.duration);
    
    // Check patterns
    let increasing = true;
    for (let i = 1; i < durations.length; i++) {
      if (durations[i] <= durations[i - 1]) {
        increasing = false;
        break;
      }
    }
    
    if (increasing) return 'increasing';
    
    let decreasing = true;
    for (let i = 1; i < durations.length; i++) {
      if (durations[i] >= durations[i - 1]) {
        decreasing = false;
        break;
      }
    }
    
    if (decreasing) return 'decreasing';
    
    // Check for regular pattern
    const mean = durations.reduce((a, b) => a + b, 0) / durations.length;
    const variance = durations.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / durations.length;
    
    if (Math.sqrt(variance) / mean < 0.3) return 'regular';
    
    return 'irregular';
  }

  _calculateActivityLevel(buffer) {
    if (buffer.length === 0) return 0;
    
    // Calculate activity level from behavioral signals
    const activityScores = buffer.map(signal => {
      if (signal.data.gesture) return 0.7;
      if (signal.data.gaze) return 0.3;
      if (signal.data.hesitation) return 0.2;
      return 0.1;
    });
    
    return activityScores.reduce((a, b) => a + b, 0) / activityScores.length;
  }

  _extractBehavioralIntent(patterns) {
    if (!patterns.gestures || patterns.gestures.classified.length === 0) return null;
    
    // Find most common gesture intent
    const intents = patterns.gestures.classified.map(g => g.intent);
    const intentCounts = intents.reduce((acc, intent) => {
      acc[intent] = (acc[intent] || 0) + 1;
      return acc;
    }, {});
    
    let dominantIntent = null;
    let maxCount = 0;
    
    Object.entries(intentCounts).forEach(([intent, count]) => {
      if (count > maxCount) {
        maxCount = count;
        dominantIntent = intent;
      }
    });
    
    return {
      intent: dominantIntent,
      confidence: maxCount / intents.length,
      supportingEvidence: {
        gestureCount: patterns.gestures.count,
        gazeEntropy: patterns.gaze?.entropy,
        hesitationPattern: patterns.hesitations?.pattern
      }
    };
  }

  _calculateBehavioralCoherence(patterns) {
    let coherence = 0.5;
    let weight = 0;
    
    if (patterns.gestures) {
      coherence += patterns.gestures.coherence * 0.4;
      weight += 0.4;
    }
    
    if (patterns.gaze) {
      // Low gaze entropy indicates coherence
      coherence += (1 - patterns.gaze.entropy) * 0.3;
      weight += 0.3;
    }
    
    if (patterns.hesitations) {
      // Regular hesitation patterns indicate coherence
      const isRegular = patterns.hesitations.pattern === 'regular';
      coherence += (isRegular ? 0.2 : 0) * 0.3;
      weight += 0.3;
    }
    
    return weight > 0 ? coherence / weight : 0.5;
  }

  _calculateEnvironmentalStress(environmental) {
    let stress = 0;
    
    if (environmental.ambientSound > 0.7) stress += 0.4;
    if (environmental.ambientLight < 0.2) stress += 0.2;
    if (environmental.temperature > 28 || environmental.temperature < 18) stress += 0.2;
    
    return Math.min(1.0, stress);
  }

  _calculateEnvironmentalVariability(environmental) {
    let totalVariability = 0;
    let count = 0;
    
    Object.values(environmental).forEach(values => {
      if (values.length >= 2) {
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
        totalVariability += Math.sqrt(variance) / mean;
        count++;
      }
    });
    
    return count > 0 ? totalVariability / count : 0;
  }

  _calculateIntegratedAttention(biometric, behavioral) {
    let attention = 0.5;
    
    if (biometric) {
      // Pupil dilation correlates with attention
      const pupil = biometric.features.pupilDilation?.mean || 4;
      attention += ((pupil - 4) / 4) * 0.3; // Normalized 4-8 range
    }
    
    if (behavioral) {
      // Low gaze entropy indicates focused attention
      const gazeEntropy = behavioral.patterns.gaze?.entropy || 0.5;
      attention += (1 - gazeEntropy) * 0.4;
    }
    
    return Math.max(0, Math.min(1, attention));
  }

  _createPatternTensor(integratedSignal) {
    // Create tensor from integrated signal features
    const features = [
      integratedSignal.cognitiveLoad,
      integratedSignal.emotionalValence,
      integratedSignal.attention,
      integratedSignal.arousal,
      integratedSignal.confidence,
      integratedSignal.patterns.length / 5, // Normalized pattern count
      integratedSignal.signalSources.biometric ? 1 : 0,
      integratedSignal.signalSources.behavioral ? 1 : 0
    ];
    
    // Pad to 100 time steps for CNN input
    const sequence = Array(100).fill(features);
    
    return tf.tensor3d([sequence]);
  }

  _createIntentTensor(integratedSignal) {
    // Create LSTM input tensor from behavioral patterns
    const features = [];
    
    if (integratedSignal.signalSources.behavioral) {
      // Use behavioral features for intent prediction
      const behavioralFeatures = [
        integratedSignal.cognitiveLoad,
        integratedSignal.attention,
        integratedSignal.patterns.length / 5,
        0, // Placeholder for additional features
        0, // Placeholder
        0, // Placeholder
        0, // Placeholder
        0, // Placeholder
        0, // Placeholder
        0, // Placeholder
        0, // Placeholder
        0  // Placeholder
      ];
      
      // Pad to 50 time steps
      features.push(...Array(50).fill(behavioralFeatures));
    }
    
    return tf.tensor3d([features]);
  }

  async _interpretPatternPrediction(prediction) {
    const predictionArray = await prediction.array();
    const probabilities = predictionArray[0];
    
    const patternClasses = [
      'flow_state', 'stress', 'curiosity', 'boredom', 
      'confusion', 'insight', 'fatigue', 'engagement',
      'distraction', 'concentration'
    ];
    
    const maxIndex = probabilities.indexOf(Math.max(...probabilities));
    
    return {
      pattern: patternClasses[maxIndex],
      confidence: probabilities[maxIndex],
      distribution: patternClasses.reduce((obj, pattern, idx) => {
        obj[pattern] = probabilities[idx];
        return obj;
      }, {})
    };
  }

  async _interpretIntentPrediction(prediction) {
    const predictionArray = await prediction.array();
    const probabilities = predictionArray[0];
    
    const intentClasses = ['explore', 'learn', 'create', 'connect', 'rest', 'escape'];
    
    const maxIndex = probabilities.indexOf(Math.max(...probabilities));
    
    return {
      intent: intentClasses[maxIndex],
      confidence: probabilities[maxIndex],
      distribution: intentClasses.reduce((obj, intent, idx) => {
        obj[intent] = probabilities[idx];
        return obj;
      }, {})
    };
  }

  _storeMapping(mapping) {
    this._patternHistory.push(mapping);
    
    // Keep only last 1000 mappings
    if (this._patternHistory.length > 1000) {
      this._patternHistory.shift();
    }
  }

  _updateBiometricBaseline(data) {
    Object.keys(data).forEach(key => {
      if (!this._biometricBaselines[key]) {
        this._biometricBaselines[key] = {
          values: [],
          mean: 0,
          std: 0,
          updated: Date.now()
        };
      }
      
      const baseline = this._biometricBaselines[key];
      baseline.values.push(data[key]);
      
      // Keep only last 100 values
      if (baseline.values.length > 100) {
        baseline.values.shift();
      }
      
      // Update statistics
      const mean = baseline.values.reduce((a, b) => a + b, 0) / baseline.values.length;
      const variance = baseline.values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / baseline.values.length;
      
      baseline.mean = mean;
      baseline.std = Math.sqrt(variance);
      baseline.updated = Date.now();
    });
  }
}

// Anomaly Detector
class AnomalyDetector {
  constructor() {
    this._baselines = new Map();
    this._anomalyHistory = [];
    this._sensitivity = 2.0; // Standard deviations threshold
  }

  detectBiometricAnomalies(features) {
    const anomalies = [];
    
    Object.keys(features).forEach(key => {
      const feature = features[key];
      const baseline = this._baselines.get(key);
      
      if (baseline && feature.mean !== undefined) {
        // Calculate z-score
        const zScore = Math.abs((feature.mean - baseline.mean) / baseline.std);
        
        if (zScore > this._sensitivity) {
          anomalies.push({
            feature: key,
            zScore,
            deviation: feature.mean - baseline.mean,
            current: feature.mean,
            baseline: baseline.mean,
            severity: Math.min(1.0, zScore / 5) // Normalized 0-1
          });
        }
      }
      
      // Update baseline
      this._updateBaseline(key, feature.mean);
    });
    
    return anomalies;
  }

  _updateBaseline(feature, value) {
    if (!this._baselines.has(feature)) {
      this._baselines.set(feature, {
        values: [],
        mean: value,
        std: 0.1, // Initial small std
        updated: Date.now()
      });
    }
    
    const baseline = this._baselines.get(feature);
    baseline.values.push(value);
    
    // Keep only last 1000 values
    if (baseline.values.length > 1000) {
      baseline.values.shift();
    }
    
    // Update statistics
    const mean = baseline.values.reduce((a, b) => a + b, 0) / baseline.values.length;
    const variance = baseline.values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / baseline.values.length;
    
    baseline.mean = mean;
    baseline.std = Math.sqrt(variance) || 0.1;
    baseline.updated = Date.now();
  }

  reset() {
    this._baselines.clear();
    this._anomalyHistory = [];
  }
}

// Export singleton
export const subconsciousMapper = new SubconsciousMapper();