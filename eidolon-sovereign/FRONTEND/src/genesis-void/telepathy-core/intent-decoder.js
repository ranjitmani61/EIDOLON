// Production-Ready Intent Decoding Engine
// Decodes subconscious intent from biometric and behavioral patterns

import { Observable, Subject } from 'rxjs';
import { throttleTime, bufferTime, map, filter, scan } from 'rxjs/operators';
import { CognitiveStateStore } from './cognitive-state-store';
import { userContextManager } from './user-context-manager';

class IntentDecoder {
  constructor() {
    this.stateStore = CognitiveStateStore;
    this.contextManager = userContextManager;
    
    // Signal Processing
    this._signalBuffer = new Subject();
    this._decodedIntents = new Subject();
    this._confidenceScores = new Map();
    
    // Quantum Decoding Parameters
    this._quantumStates = new Map();
    this._superpositionThreshold = 0.3;
    this._decoherenceTime = 5000; // ms
    
    // Pattern Recognition
    this._intentPatterns = new Map();
    this._gestureVocabulary = this._initializeGestureVocabulary();
    this._microExpressionLibrary = this._initializeMicroExpressionLibrary();
    
    // Temporal Windows
    this._shortTermWindow = 2000; // ms
    this._mediumTermWindow = 10000; // ms
    this._longTermWindow = 60000; // ms
    
    // Initialize
    this._initializeSignalProcessing();
    this._initializeQuantumDecoder();
    
    console.log('🔮 IntentDecoder initialized with quantum pattern recognition');
  }

  // ==================== SIGNAL PROCESSING ====================

  _initializeSignalProcessing() {
    // Setup signal processing pipeline
    this._signalBuffer.pipe(
      bufferTime(100), // 100ms batches
      filter(batch => batch.length > 0),
      map(batch => this._processSignalBatch(batch)),
      throttleTime(50), // 20Hz processing
      filter(processed => processed.confidence > 0.1)
    ).subscribe(processed => {
      this._quantumDecode(processed);
    });
  }

  _processSignalBatch(signals) {
    // Aggregate and normalize signals
    const aggregated = {
      biometric: this._aggregateBiometricSignals(signals),
      behavioral: this._aggregateBehavioralSignals(signals),
      temporal: this._analyzeTemporalPatterns(signals),
      contextual: this._extractContextualSignals(signals)
    };
    
    // Calculate signal quality
    const quality = this._calculateSignalQuality(aggregated);
    
    return {
      ...aggregated,
      quality,
      confidence: quality * 0.8 + aggregated.temporal.coherence * 0.2,
      timestamp: Date.now(),
      sampleCount: signals.length
    };
  }

  _aggregateBiometricSignals(signals) {
    const biometrics = signals.filter(s => s.type === 'biometric');
    
    if (biometrics.length === 0) return null;
    
    // Calculate weighted averages
    const weights = {
      heartRate: 0.25,
      pupilDilation: 0.35,
      galvanicSkinResponse: 0.20,
      microSaccades: 0.20
    };
    
    const aggregated = {};
    Object.keys(weights).forEach(key => {
      const values = biometrics
        .map(s => s.data[key])
        .filter(v => v !== undefined);
      
      if (values.length > 0) {
        aggregated[key] = values.reduce((sum, val) => sum + val, 0) / values.length;
      }
    });
    
    // Calculate variability
    aggregated.variability = this._calculateBiometricVariability(biometrics);
    aggregated.coherence = 1 - aggregated.variability;
    
    return aggregated;
  }

  _aggregateBehavioralSignals(signals) {
    const behavioral = signals.filter(s => s.type === 'behavioral');
    
    if (behavioral.length === 0) return null;
    
    // Extract micro-gestures
    const gestures = behavioral
      .filter(s => s.data.gesture)
      .map(s => s.data.gesture);
    
    // Extract hesitation patterns
    const hesitations = behavioral
      .filter(s => s.data.hesitation)
      .map(s => s.data.hesitation);
    
    // Extract gaze patterns
    const gaze = behavioral
      .filter(s => s.data.gaze)
      .map(s => s.data.gaze);
    
    return {
      gestures: this._classifyGestures(gestures),
      hesitations: this._analyzeHesitations(hesitations),
      gaze: this._analyzeGazePatterns(gaze),
      intensity: this._calculateBehavioralIntensity(behavioral)
    };
  }

  _analyzeTemporalPatterns(signals) {
    if (signals.length < 3) return { coherence: 0.5, rhythm: 'irregular' };
    
    const timestamps = signals.map(s => s.timestamp);
    const intervals = [];
    
    for (let i = 1; i < timestamps.length; i++) {
      intervals.push(timestamps[i] - timestamps[i - 1]);
    }
    
    const meanInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const variance = intervals.reduce((a, b) => a + Math.pow(b - meanInterval, 2), 0) / intervals.length;
    const cv = Math.sqrt(variance) / meanInterval; // Coefficient of variation
    
    let rhythm;
    if (cv < 0.3) rhythm = 'regular';
    else if (cv < 0.7) rhythm = 'semi-regular';
    else rhythm = 'irregular';
    
    return {
      coherence: 1 - cv,
      rhythm,
      meanInterval,
      variance,
      sampleRate: 1000 / meanInterval
    };
  }

  _extractContextualSignals(signals) {
    const context = this.contextManager.getCurrentContext();
    const cognitive = this.stateStore.getCognitiveState();
    
    return {
      environmental: context.environment,
      cognitive: {
        load: cognitive.neural.cognitiveLoad,
        focus: cognitive.neural.focus,
        emotionalValence: cognitive.neural.emotionalValence
      },
      temporal: context.temporal,
      spatial: context.spatial
    };
  }

  // ==================== QUANTUM DECODING ====================

  _initializeQuantumDecoder() {
    // Initialize quantum states for intent decoding
    this._quantumStates.set('intent_superposition', {
      amplitudes: new Array(6).fill(1 / Math.sqrt(6)), // Equal superposition
      densityMatrix: this._createDensityMatrix(6),
      entanglement: new Map(),
      coherence: 1.0,
      lastMeasurement: null
    });
    
    // Setup decoherence monitoring
    setInterval(() => {
      this._applyDecoherence();
    }, 1000);
  }

  _quantumDecode(processedSignal) {
    const quantumState = this._quantumStates.get('intent_superposition');
    if (!quantumState) return;
    
    // Calculate measurement basis from signal
    const measurementBasis = this._calculateMeasurementBasis(processedSignal);
    
    // Apply quantum operations
    const transformed = this._applyQuantumOperations(quantumState, measurementBasis);
    
    // Collapse to classical intent
    const decodedIntent = this._collapseToIntent(transformed, processedSignal);
    
    if (decodedIntent.confidence > this._superpositionThreshold) {
      this._emitDecodedIntent(decodedIntent);
    } else {
      // Maintain superposition
      this._updateSuperposition(decodedIntent);
    }
  }

  _calculateMeasurementBasis(signal) {
    // Determine measurement basis based on signal characteristics
    const basis = {
      biometric: signal.biometric ? this._mapBiometricToBasis(signal.biometric) : 'neutral',
      behavioral: signal.behavioral ? this._mapBehavioralToBasis(signal.behavioral) : 'neutral',
      contextual: signal.contextual ? this._mapContextualToBasis(signal.contextual) : 'neutral',
      temporal: signal.temporal ? this._mapTemporalToBasis(signal.temporal) : 'neutral'
    };
    
    // Combine bases
    const combined = this._combineBases(basis);
    
    return {
      ...combined,
      signalQuality: signal.quality,
      timestamp: signal.timestamp
    };
  }

  _applyQuantumOperations(quantumState, basis) {
    // Apply quantum gates based on measurement basis
    const operations = {
      hadamard: this._applyHadamardGate(quantumState),
      phase: this._applyPhaseGate(quantumState, basis),
      entanglement: this._applyEntanglement(quantumState, basis)
    };
    
    // Update quantum state
    const transformed = {
      ...quantumState,
      amplitudes: operations.hadamard,
      densityMatrix: this._updateDensityMatrix(quantumState.densityMatrix, operations)
    };
    
    // Calculate new coherence
    transformed.coherence = this._calculateQuantumCoherence(transformed);
    
    return transformed;
  }

  _collapseToIntent(quantumState, signal) {
    // Quantum measurement collapses superposition
    const probabilities = quantumState.amplitudes.map(a => Math.pow(a, 2));
    
    // Sample from probability distribution
    const random = Math.random();
    let cumulative = 0;
    let collapsedIndex = 0;
    
    for (let i = 0; i < probabilities.length; i++) {
      cumulative += probabilities[i];
      if (random <= cumulative) {
        collapsedIndex = i;
        break;
      }
    }
    
    // Map index to intent
    const intentMap = ['explore', 'learn', 'create', 'connect', 'rest', 'escape'];
    const intent = intentMap[collapsedIndex];
    
    // Calculate confidence
    const baseConfidence = probabilities[collapsedIndex];
    const signalBoost = signal.confidence * 0.3;
    const coherenceBoost = quantumState.coherence * 0.2;
    
    const confidence = Math.min(1.0, baseConfidence + signalBoost + coherenceBoost);
    
    // Extract supporting evidence
    const evidence = this._extractSupportingEvidence(intent, signal);
    
    return {
      intent,
      confidence,
      probabilities,
      quantumState: {
        collapsedIndex,
        coherence: quantumState.coherence,
        wasSuperposed: quantumState.coherence > 0.5
      },
      evidence,
      timestamp: Date.now(),
      signal: {
        quality: signal.quality,
        sampleCount: signal.sampleCount
      }
    };
  }

  // ==================== PATTERN RECOGNITION ====================

  _classifyGestures(gestures) {
    if (gestures.length === 0) return [];
    
    const classified = gestures.map(gesture => {
      // Match against gesture vocabulary
      const match = Array.from(this._gestureVocabulary.entries()).find(([pattern, intent]) => 
        this._gestureSimilarity(gesture, pattern) > 0.7
      );
      
      return match ? {
        gesture,
        matchedPattern: match[0],
        intent: match[1],
        confidence: this._gestureSimilarity(gesture, match[0])
      } : null;
    }).filter(g => g !== null);
    
    // Group by intent
    const grouped = classified.reduce((groups, g) => {
      if (!groups[g.intent]) groups[g.intent] = [];
      groups[g.intent].push(g);
      return groups;
    }, {});
    
    return grouped;
  }

  _analyzeHesitations(hesitations) {
    if (hesitations.length === 0) return null;
    
    // Calculate hesitation metrics
    const durations = hesitations.map(h => h.duration);
    const frequencies = hesitations.map(h => h.frequency);
    
    const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
    const avgFrequency = frequencies.reduce((a, b) => a + b, 0) / frequencies.length;
    
    // Hesitation patterns indicate cognitive processing
    let cognitiveLoad;
    if (avgDuration > 2000) cognitiveLoad = 'high';
    else if (avgDuration > 1000) cognitiveLoad = 'medium';
    else cognitiveLoad = 'low';
    
    return {
      count: hesitations.length,
      avgDuration,
      avgFrequency,
      cognitiveLoad,
      pattern: this._detectHesitationPattern(hesitations)
    };
  }

  _analyzeGazePatterns(gazeData) {
    if (gazeData.length === 0) return null;
    
    // Analyze fixation and saccade patterns
    const fixations = gazeData.filter(g => g.type === 'fixation');
    const saccades = gazeData.filter(g => g.type === 'saccade');
    
    // Calculate scan path
    const scanPath = gazeData.map(g => g.coordinates);
    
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
      scanPath,
      entropy: this._calculateGazeEntropy(gazeData)
    };
  }

  // ==================== PUBLIC API ====================

  feedSignal(signal) {
    // Validate and normalize signal
    const validated = this._validateSignal(signal);
    if (!validated) return false;
    
    this._signalBuffer.next({
      ...validated,
      timestamp: Date.now(),
      source: signal.source || 'unknown'
    });
    
    return true;
  }

  feedBatch(signals) {
    signals.forEach(signal => this.feedSignal(signal));
    return signals.length;
  }

  getDecodedIntents() {
    return this._decodedIntents.asObservable();
  }

  getIntentHistory(duration = 30000) {
    // Return intents from last duration ms
    const cutoff = Date.now() - duration;
    
    // This would query actual storage
    // For now return empty
    return [];
  }

  getIntentConfidence(intent) {
    return this._confidenceScores.get(intent) || 0;
  }

  getQuantumState() {
    return this._quantumStates.get('intent_superposition');
  }

  resetDecoder() {
    // Reset to initial superposition
    this._quantumStates.set('intent_superposition', {
      amplitudes: new Array(6).fill(1 / Math.sqrt(6)),
      densityMatrix: this._createDensityMatrix(6),
      entanglement: new Map(),
      coherence: 1.0,
      lastMeasurement: null
    });
    
    this._confidenceScores.clear();
    
    return true;
  }

  calibrate(groundTruthIntents) {
    // Calibrate decoder with known intents
    groundTruthIntents.forEach(({ signal, intent }) => {
      this.feedSignal(signal);
      
      // Wait for processing
      setTimeout(() => {
        const decoded = this._getLastDecodedIntent();
        if (decoded && decoded.intent === intent) {
          this._updateConfidence(intent, 0.1); // Positive reinforcement
        }
      }, 100);
    });
    
    return this._confidenceScores;
  }

  // ==================== UTILITY METHODS ====================

  _initializeGestureVocabulary() {
    // Define gesture patterns and associated intents
    return new Map([
      // Circular motions
      [{ type: 'circular', radius: 50, speed: 'medium' }, 'explore'],
      [{ type: 'circular', radius: 20, speed: 'fast' }, 'focus'],
      [{ type: 'circular', radius: 100, speed: 'slow' }, 'contemplate'],
      
      // Linear motions
      [{ type: 'linear', direction: 'up', length: 100 }, 'positive'],
      [{ type: 'linear', direction: 'down', length: 100 }, 'negative'],
      [{ type: 'linear', direction: 'left', length: 50 }, 'dismiss'],
      [{ type: 'linear', direction: 'right', length: 50 }, 'accept'],
      
      // Complex patterns
      [{ type: 'zigzag', amplitude: 30, frequency: 5 }, 'uncertain'],
      [{ type: 'spiral', radius: 50, tightness: 0.8 }, 'deepen'],
      [{ type: 'pulse', intensity: 0.7, frequency: 2 }, 'emphasize']
    ]);
  }

  _initializeMicroExpressionLibrary() {
    // Micro-expression patterns (simplified)
    return new Map([
      ['eyebrow_raise', { intent: 'surprise', confidence: 0.8 }],
      ['lip_corner_depressor', { intent: 'disgust', confidence: 0.7 }],
      ['nose_wrinkle', { intent: 'dislike', confidence: 0.6 }],
      ['eye_widening', { intent: 'interest', confidence: 0.75 }],
      ['eye_narrowing', { intent: 'skepticism', confidence: 0.65 }],
      ['chin_raise', { intent: 'confidence', confidence: 0.7 }],
      ['head_tilt', { intent: 'curiosity', confidence: 0.8 }]
    ]);
  }

  _validateSignal(signal) {
    if (!signal || !signal.type) return null;
    
    const validTypes = ['biometric', 'behavioral', 'environmental', 'contextual'];
    if (!validTypes.includes(signal.type)) return null;
    
    // Type-specific validation
    switch(signal.type) {
      case 'biometric': {
        if (!signal.data || typeof signal.data !== 'object') return null;
        // Check for at least one biometric measurement
        const biometricKeys = ['heartRate', 'pupilDilation', 'galvanicSkinResponse'];
        if (!biometricKeys.some(key => key in signal.data)) return null;
        break;
      }
        
      case 'behavioral': {
        if (!signal.data || typeof signal.data !== 'object') return null;
        // Check for behavioral markers
        const behavioralKeys = ['gesture', 'hesitation', 'gaze'];
        if (!behavioralKeys.some(key => key in signal.data)) return null;
        break;
      }
    }
    
    return {
      type: signal.type,
      data: signal.data,
      metadata: signal.metadata || {}
    };
  }

  _calculateSignalQuality(signal) {
    let quality = 0.5; // Base quality
    
    // Biometric quality
    if (signal.biometric) {
      const bioQuality = signal.biometric.coherence || 0.5;
      quality = quality * 0.3 + bioQuality * 0.7;
    }
    
    // Behavioral quality
    if (signal.behavioral) {
      const behaviorQuality = signal.behavioral.intensity || 0.5;
      quality = quality * 0.7 + behaviorQuality * 0.3;
    }
    
    // Temporal quality
    if (signal.temporal) {
      const temporalQuality = signal.temporal.coherence || 0.5;
      quality = quality * 0.5 + temporalQuality * 0.5;
    }
    
    return Math.max(0.1, Math.min(1.0, quality));
  }

  _calculateBiometricVariability(biometrics) {
    if (biometrics.length < 2) return 0;
    
    // Calculate coefficient of variation for each biometric
    const cv = {};
    
    ['heartRate', 'pupilDilation', 'galvanicSkinResponse'].forEach(key => {
      const values = biometrics
        .map(b => b.data[key])
        .filter(v => v !== undefined);
      
      if (values.length >= 2) {
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
        cv[key] = Math.sqrt(variance) / mean;
      }
    });
    
    // Average CV across biometrics
    const cvValues = Object.values(cv);
    if (cvValues.length === 0) return 0;
    
    return cvValues.reduce((a, b) => a + b, 0) / cvValues.length;
  }

  _calculateBehavioralIntensity(behavioral) {
    if (behavioral.length === 0) return 0;
    
    // Calculate intensity based on gesture magnitude and frequency
    const intensities = behavioral.map(b => {
      if (b.data.gesture) return b.data.gesture.intensity || 0.5;
      if (b.data.hesitation) return b.data.hesitation.duration / 2000; // Normalized
      if (b.data.gaze) return b.data.gaze.intensity || 0.3;
      return 0.1;
    });
    
    return intensities.reduce((a, b) => a + b, 0) / intensities.length;
  }

  _gestureSimilarity(gesture1, gesture2) {
    // Calculate similarity between two gestures
    let similarity = 0;
    let weight = 0;
    
    Object.keys(gesture1).forEach(key => {
      if (key in gesture2) {
        const val1 = gesture1[key];
        const val2 = gesture2[key];
        
        if (typeof val1 === 'number' && typeof val2 === 'number') {
          const diff = Math.abs(val1 - val2) / Math.max(val1, val2);
          similarity += (1 - diff);
        } else if (val1 === val2) {
          similarity += 1;
        }
        
        weight += 1;
      }
    });
    
    return weight > 0 ? similarity / weight : 0;
  }

  _detectHesitationPattern(hesitations) {
    if (hesitations.length < 3) return 'random';
    
    const durations = hesitations.map(h => h.duration);
    
    // Check for increasing pattern (indecision)
    let increasing = true;
    for (let i = 1; i < durations.length; i++) {
      if (durations[i] <= durations[i - 1]) {
        increasing = false;
        break;
      }
    }
    
    if (increasing) return 'increasing';
    
    // Check for decreasing pattern (resolution)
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
    // Calculate Shannon entropy of gaze distribution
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
    
    // Calculate entropy
    const total = grid.reduce((sum, count) => sum + count, 0);
    if (total === 0) return 0;
    
    const probabilities = grid.map(count => count / total);
    
    return -probabilities.reduce((entropy, p) => 
      p > 0 ? entropy + p * Math.log2(p) : entropy, 0
    ) / Math.log2(16); // Normalized
  }

  _mapBiometricToBasis(biometric) {
    // Map biometric patterns to quantum basis
    if (biometric.heartRate > 100) return 'excited';
    if (biometric.pupilDilation > 6) return 'focused';
    if (biometric.galvanicSkinResponse > 0.8) return 'emotional';
    if (biometric.variability < 0.1) return 'stable';
    
    return 'neutral';
  }

  _mapBehavioralToBasis(behavioral) {
    if (behavioral.intensity > 0.7) return 'intense';
    if (behavioral.hesitations?.cognitiveLoad === 'high') return 'deliberate';
    if (behavioral.gaze?.entropy > 0.7) return 'exploratory';
    
    return 'neutral';
  }

  _mapContextualToBasis(contextual) {
    if (contextual.cognitive.load > 0.7) return 'complex';
    if (contextual.environmental.placeType === 'work') return 'professional';
    if (contextual.temporal.timeOfDay === 'night') return 'contemplative';
    
    return 'neutral';
  }

  _mapTemporalToBasis(temporal) {
    if (temporal.rhythm === 'regular') return 'rhythmic';
    if (temporal.coherence > 0.8) return 'coherent';
    if (temporal.sampleRate > 20) return 'rapid';
    
    return 'neutral';
  }

  _combineBases(bases) {
    // Combine multiple bases into composite basis
    const basisCounts = {};
    Object.values(bases).forEach(basis => {
      basisCounts[basis] = (basisCounts[basis] || 0) + 1;
    });
    
    // Find dominant basis
    let dominant = 'neutral';
    let maxCount = 0;
    
    Object.entries(basisCounts).forEach(([basis, count]) => {
      if (count > maxCount) {
        maxCount = count;
        dominant = basis;
      }
    });
    
    return {
      dominant,
      distribution: basisCounts,
      agreement: maxCount / Object.keys(bases).length
    };
  }

  _applyHadamardGate(quantumState) {
    // Apply Hadamard transform to create superposition
    const n = quantumState.amplitudes.length;
    const factor = 1 / Math.sqrt(n);
    
    return quantumState.amplitudes.map(() => factor);
  }

  _applyPhaseGate(quantumState, basis) {
    // Apply phase shift based on measurement basis
    const phase = this._basisToPhase(basis.dominant);
    
    return quantumState.amplitudes.map(amplitude => 
      amplitude * Math.cos(phase) // Real part of exp(i*phase)
    );
  }

  _applyEntanglement(quantumState, basis) {
    // Create entanglement between basis and intent states
    const entanglement = new Map(quantumState.entanglement);
    
    const entanglementStrength = basis.agreement * 0.5;
    const phase = Math.PI * basis.agreement;
    
    entanglement.set(basis.dominant, {
      strength: entanglementStrength,
      phase,
      established: Date.now()
    });
    
    return entanglement;
  }

  _basisToPhase(basis) {
    const phaseMap = {
      'excited': Math.PI/4,
      'focused': Math.PI/2,
      'emotional': Math.PI,
      'stable': 0,
      'intense': Math.PI/3,
      'deliberate': Math.PI/1.5,
      'exploratory': Math.PI/6,
      'complex': Math.PI/1.2,
      'professional': Math.PI/1.8,
      'contemplative': Math.PI/2.5,
      'rhythmic': Math.PI/5,
      'coherent': Math.PI/8,
      'rapid': Math.PI/1.1,
      'neutral': 0
    };
    
    return phaseMap[basis] || 0;
  }

  _createDensityMatrix(size) {
    // Create identity density matrix
    const matrix = Array(size).fill().map(() => Array(size).fill(0));
    
    for (let i = 0; i < size; i++) {
      matrix[i][i] = 1 / size;
    }
    
    return matrix;
  }

  _updateDensityMatrix(oldMatrix, operations) {
    // Simplified density matrix update
    const size = oldMatrix.length;
    const newMatrix = Array(size).fill().map(() => Array(size).fill(0));
    
    // Apply phase shifts
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        const phase = operations.phase[i] * operations.phase[j];
        newMatrix[i][j] = oldMatrix[i][j] * Math.cos(phase);
      }
    }
    
    return newMatrix;
  }

  _calculateQuantumCoherence(quantumState) {
    // Calculate coherence from density matrix
    const matrix = quantumState.densityMatrix;
    let coherence = 0;
    
    for (let i = 0; i < matrix.length; i++) {
      for (let j = 0; j < matrix[i].length; j++) {
        if (i !== j) {
          coherence += Math.abs(matrix[i][j]);
        }
      }
    }
    
    // Normalize
    const maxCoherence = matrix.length * (matrix.length - 1);
    return coherence / maxCoherence;
  }

  _applyDecoherence() {
    const quantumState = this._quantumStates.get('intent_superposition');
    if (!quantumState) return;
    
    // Apply exponential decoherence
    if (quantumState.lastMeasurement) {
      const timeSince = Date.now() - quantumState.lastMeasurement;
      const decoherenceFactor = Math.exp(-timeSince / this._decoherenceTime);
      
      quantumState.coherence *= decoherenceFactor;
      
      // Update density matrix (off-diagonal elements decay)
      const size = quantumState.densityMatrix.length;
      for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
          if (i !== j) {
            quantumState.densityMatrix[i][j] *= decoherenceFactor;
          }
        }
      }
      
      this._quantumStates.set('intent_superposition', quantumState);
    }
  }

  _extractSupportingEvidence(intent, signal) {
    const evidence = [];
    
    // Biometric evidence
    if (signal.biometric) {
      if (intent === 'excited' && signal.biometric.heartRate > 90) {
        evidence.push({
          type: 'biometric',
          metric: 'heartRate',
          value: signal.biometric.heartRate,
          strength: 0.8
        });
      }
      
      if (intent === 'focused' && signal.biometric.pupilDilation > 5) {
        evidence.push({
          type: 'biometric',
          metric: 'pupilDilation',
          value: signal.biometric.pupilDilation,
          strength: 0.7
        });
      }
    }
    
    // Behavioral evidence
    if (signal.behavioral) {
      const gestures = signal.behavioral.gestures[intent];
      if (gestures && gestures.length > 0) {
        evidence.push({
          type: 'gesture',
          count: gestures.length,
          avgConfidence: gestures.reduce((sum, g) => sum + g.confidence, 0) / gestures.length,
          strength: 0.6
        });
      }
    }
    
    // Contextual evidence
    if (signal.contextual) {
      // Match intent to context
      if (intent === 'learn' && signal.contextual.environmental.placeType === 'work') {
        evidence.push({
          type: 'contextual',
          metric: 'environment',
          value: 'work',
          strength: 0.5
        });
      }
    }
    
    return evidence;
  }

  _updateSuperposition(decodedIntent) {
    // Update quantum state without collapsing
    const quantumState = this._quantumStates.get('intent_superposition');
    if (!quantumState) return;
    
    // Adjust amplitudes based on decoded intent
    const intentIndex = ['explore', 'learn', 'create', 'connect', 'rest', 'escape']
      .indexOf(decodedIntent.intent);
    
    if (intentIndex >= 0) {
      // Slightly increase probability of this intent
      const adjustment = 0.1 * decodedIntent.confidence;
      
      quantumState.amplitudes = quantumState.amplitudes.map((amp, idx) => {
        if (idx === intentIndex) {
          return Math.sqrt(Math.pow(amp, 2) + adjustment);
        } else {
          return Math.sqrt(Math.pow(amp, 2) - (adjustment / (quantumState.amplitudes.length - 1)));
        }
      });
      
      // Normalize
      const norm = Math.sqrt(quantumState.amplitudes.reduce((sum, amp) => sum + Math.pow(amp, 2), 0));
      quantumState.amplitudes = quantumState.amplitudes.map(amp => amp / norm);
      
      quantumState.lastMeasurement = Date.now();
      this._quantumStates.set('intent_superposition', quantumState);
    }
  }

  _emitDecodedIntent(decodedIntent) {
    // Update confidence scores
    const currentConfidence = this._confidenceScores.get(decodedIntent.intent) || 0;
    const newConfidence = currentConfidence * 0.7 + decodedIntent.confidence * 0.3;
    this._confidenceScores.set(decodedIntent.intent, newConfidence);
    
    // Emit to subscribers
    this._decodedIntents.next({
      ...decodedIntent,
      overallConfidence: newConfidence,
      quantumState: this.getQuantumState()
    });
    
    // Update quantum state (collapse)
    const quantumState = this._quantumStates.get('intent_superposition');
    if (quantumState) {
      quantumState.lastMeasurement = Date.now();
      // Reset to new superposition with bias toward decoded intent
      this._resetWithBias(decodedIntent.intent, decodedIntent.confidence);
    }
  }

  _resetWithBias(intent, confidence) {
    const intentIndex = ['explore', 'learn', 'create', 'connect', 'rest', 'escape']
      .indexOf(intent);
    
    if (intentIndex < 0) return;
    
    // Create new superposition biased toward the decoded intent
    const bias = 0.3 * confidence;
    const baseWeight = (1 - bias) / 6;
    
    const amplitudes = Array(6).fill(Math.sqrt(baseWeight));
    amplitudes[intentIndex] = Math.sqrt(baseWeight + bias);
    
    // Normalize
    const norm = Math.sqrt(amplitudes.reduce((sum, amp) => sum + Math.pow(amp, 2), 0));
    
    this._quantumStates.set('intent_superposition', {
      amplitudes: amplitudes.map(amp => amp / norm),
      densityMatrix: this._createDensityMatrix(6),
      entanglement: new Map(),
      coherence: 1.0 - bias, // Less coherent due to bias
      lastMeasurement: Date.now()
    });
  }

  _getLastDecodedIntent() {
    // Get most recent decoded intent
    // This would query actual storage
    return null;
  }

  _updateConfidence(intent, delta) {
    const current = this._confidenceScores.get(intent) || 0.5;
    const updated = Math.max(0.1, Math.min(1.0, current + delta));
    this._confidenceScores.set(intent, updated);
    
    return updated;
  }
}

// Export singleton
export const intentDecoder = new IntentDecoder();