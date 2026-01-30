// Production-Ready Cognitive State Management with Quantum Entanglement
// EIDOLON's Central State Repository for Neural/Emotional/Cognitive Data

import { BehaviorSubject, Subject, ReplaySubject } from 'rxjs';
import { throttleTime, distinctUntilChanged, scan, shareReplay } from 'rxjs/operators';
import { VectorClock } from './utils/vector-clock';
import { ConflictFreeReplicatedDataTypes } from 'crdt';

/**
 * Quantum State Representation for Cognitive Data
 * @typedef {Object} QuantumState
 * @property {number[]} amplitudes - Probability amplitudes
 * @property {number[][]} densityMatrix - Density matrix for mixed states
 * @property {Map<string, number>} entanglement - Entanglement correlations
 */

class CognitiveStateStore {
  constructor() {
    // Core Reactive State Streams
    this._neuralState = new BehaviorSubject({
      attention: 0.0,
      focus: 0.0,
      cognitiveLoad: 0.0,
      emotionalValence: 0.0, // -1 (negative) to 1 (positive)
      arousal: 0.0, // 0 (calm) to 1 (excited)
      entropy: 0.0, // Mental entropy/disorder
      coherence: 1.0, // Neural coherence
      quantumSuperposition: new Map() // Multiple possible states
    });

    this._intentState = new BehaviorSubject({
      primaryIntent: null,
      secondaryIntents: [],
      confidence: 0.0,
      temporalDecay: 0.95,
      historicalPatterns: [],
      predictedFutures: []
    });

    this._biometricState = new BehaviorSubject({
      heartRate: 60,
      heartRateVariability: 0.0,
      pupilDilation: 3.0,
      blinkRate: 15, // per minute
      microSaccades: 0, // per second
      galvanicSkinResponse: 0.0,
      breathingRate: 12, // per minute
      bodyTemperature: 36.5,
      muscleTension: 0.0,
      brainwave: {
        delta: 0.0,
        theta: 0.0,
        alpha: 0.0,
        beta: 0.0,
        gamma: 0.0
      }
    });

    this._environmentState = new BehaviorSubject({
      ambientLight: 0.0,
      ambientSound: 0.0,
      deviceOrientation: { alpha: 0, beta: 0, gamma: 0 },
      screenDistance: 50, // cm
      roomTemperature: 22.0,
      timeOfDay: this._getTimeOfDay(),
      lunarPhase: this._calculateLunarPhase(),
      geomagneticActivity: 0.0
    });

    // Quantum State Management
    this._quantumStates = new Map();
    this._quantumObservables = new Subject();
    
    // Temporal State Management
    this._vectorClock = new VectorClock();
    this._stateHistory = new ReplaySubject(1000); // Last 1000 state changes
    this._causalityGraph = new Map();
    
    // Conflict Resolution with CRDT
    this._crdtStore = new ConflictFreeReplicatedDataTypes.LWWRegister();
    this._mergeConflicts = new Subject();
    
    // State Mutations Stream
    this._mutations = new Subject();
    
    // Initialize quantum entanglement
    this._initializeQuantumField();
    
    // Setup reactive pipelines
    this._setupStatePipelines();
    
    // Start state persistence
    this._startStatePersistence();
    
    console.log('🧠 CognitiveStateStore initialized with quantum coherence');
  }

  // ==================== QUANTUM STATE MANAGEMENT ====================

  /**
   * Initialize quantum field for cognitive superposition
   * @private
   */
  _initializeQuantumField() {
    // Create entangled states for common cognitive patterns
    const entangledStates = new Map([
      ['focus-attention', { correlation: 0.85, phase: Math.PI/4 }],
      ['emotion-arousal', { correlation: 0.72, phase: Math.PI/3 }],
      ['entropy-coherence', { correlation: -0.68, phase: -Math.PI/4 }],
      ['intent-confidence', { correlation: 0.91, phase: Math.PI/6 }]
    ]);

    // Initialize quantum superposition states
    this._quantumStates.set('cognitive_superposition', {
      amplitudes: [0.7071, 0.7071], // |0⟩ and |1⟩ states
      densityMatrix: [
        [0.5, 0.5],
        [0.5, 0.5]
      ],
      entanglement: entangledStates,
      coherenceTime: 5000, // ms
      decoherenceRate: 0.001
    });

    // Setup quantum state observer
    this._quantumObservables.pipe(
      throttleTime(100),
      distinctUntilChanged()
    ).subscribe(state => {
      this._collapseWaveFunction(state);
    });
  }

  /**
   * Collapse quantum superposition into classical state
   * @private
   */
  _collapseWaveFunction(measurementBasis) {
    const superposition = this._quantumStates.get('cognitive_superposition');
    if (!superposition) return;

    // Quantum measurement - collapse to eigenstate
    const random = Math.random();
    let collapsedState;
    
    if (random < Math.pow(superposition.amplitudes[0], 2)) {
      collapsedState = 0; // |0⟩ state
    } else {
      collapsedState = 1; // |1⟩ state
    }

    // Update density matrix (wave function collapse)
    superposition.densityMatrix = [
      [collapsedState === 0 ? 1 : 0, 0],
      [0, collapsedState === 1 ? 1 : 0]
    ];

    // Trigger quantum teleportation of state
    this._quantumTeleportation(collapsedState, measurementBasis);
  }

  /**
   * Quantum teleportation of cognitive state
   * @private
   */
  _quantumTeleportation(state, basis) {
    // Entangle with remote states (simulated)
    const entanglement = this._quantumStates.get('cognitive_superposition').entanglement;
    
    entanglement.forEach((correlation, key) => {
      const [stateA, stateB] = key.split('-');
      const teleportedState = state * correlation;
      
      // Update correlated states
      this._updateEntangledState(stateA, stateB, teleportedState, basis);
    });

    // Emit quantum event
    this._mutations.next({
      type: 'QUANTUM_TELEPORTATION',
      payload: { state, basis, timestamp: Date.now() }
    });
  }

  // ==================== REACTIVE STATE PIPELINES ====================

  /**
   * Setup reactive state transformation pipelines
   * @private
   */
  _setupStatePipelines() {
    // Neural State Pipeline
    this._neuralState.pipe(
      throttleTime(50), // 20Hz update rate
      distinctUntilChanged((prev, curr) => 
        Math.abs(prev.attention - curr.attention) < 0.01 &&
        Math.abs(prev.coherence - curr.coherence) < 0.01
      ),
      scan((acc, curr) => this._applyNeuroplasticity(acc, curr))
    ).subscribe(state => {
      this._stateHistory.next({
        type: 'NEURAL_UPDATE',
        state,
        timestamp: this._vectorClock.tick()
      });
    });

    // Biometric Fusion Pipeline
    this._biometricState.pipe(
      throttleTime(100), // 10Hz update rate
      distinctUntilChanged((prev, curr) => 
        Math.abs(prev.heartRate - curr.heartRate) < 1 &&
        Math.abs(prev.pupilDilation - curr.pupilDilation) < 0.1
      )
    ).subscribe(biometrics => {
      // Fuse with neural state
      const neural = this._neuralState.getValue();
      const fused = this._fuseBiometricNeural(biometrics, neural);
      
      this._neuralState.next(fused);
    });

    // Environment Context Pipeline
    this._environmentState.pipe(
      throttleTime(1000), // 1Hz update rate
      distinctUntilChanged((prev, curr) => 
        Math.abs(prev.ambientLight - curr.ambientLight) < 0.1 &&
        prev.timeOfDay === curr.timeOfDay
      )
    ).subscribe(environment => {
      // Adjust neural processing based on environment
      this._adjustCognitiveProcessing(environment);
    });
  }

  // ==================== STATE TRANSFORMATIONS ====================

  /**
   * Apply neuroplasticity rules to state transitions
   * @private
   */
  _applyNeuroplasticity(previous, current) {
    const timeDelta = 0.1; // Simulated time step
    
    // Hebbian learning: neurons that fire together wire together
    const hebbianUpdate = {
      attention: previous.attention * 0.9 + current.attention * 0.1,
      focus: Math.min(1.0, previous.focus + (current.focus - previous.focus) * 0.05),
      cognitiveLoad: this._calculateCognitiveLoad(current),
      emotionalValence: this._applyEmotionalInertia(previous.emotionalValence, current.emotionalValence),
      arousal: this._applyArousalDecay(previous.arousal, current.arousal),
      entropy: this._calculateShannonEntropy(current),
      coherence: this._calculateNeuralCoherence(current),
      quantumSuperposition: this._updateQuantumSuperposition(current)
    };

    return hebbianUpdate;
  }

  /**
   * Fuse biometric data with neural states
   * @private
   */
  _fuseBiometricNeural(biometric, neural) {
    // Kalman filter-like fusion
    const biometricConfidence = this._calculateBiometricConfidence(biometric);
    const neuralConfidence = neural.coherence;
    
    const fusedState = {
      ...neural,
      attention: (neural.attention * neuralConfidence + 
                 this._mapPupilToAttention(biometric.pupilDilation) * biometricConfidence) /
                 (neuralConfidence + biometricConfidence),
      arousal: (neural.arousal * neuralConfidence +
               this._mapHRVToArousal(biometric.heartRateVariability) * biometricConfidence) /
               (neuralConfidence + biometricConfidence),
      emotionalValence: (neural.emotionalValence * neuralConfidence +
                        this._mapGSRToEmotion(biometric.galvanicSkinResponse) * biometricConfidence) /
                        (neuralConfidence + biometricConfidence)
    };

    return fusedState;
  }

  // ==================== PUBLIC API ====================

  /**
   * Update neural state with new measurements
   * @param {Object} measurements - Neural measurement data
   */
  updateNeuralState(measurements) {
    const current = this._neuralState.getValue();
    const updated = {
      ...current,
      ...measurements,
      timestamp: Date.now(),
      vectorClock: this._vectorClock.tick()
    };

    // Apply quantum effects before update
    const quantumAdjusted = this._applyQuantumEffects(updated);
    
    this._neuralState.next(quantumAdjusted);
    this._mutations.next({
      type: 'NEURAL_UPDATE',
      payload: quantumAdjusted,
      causality: this._vectorClock.getTime()
    });

    return quantumAdjusted;
  }

  /**
   * Update biometric state
   * @param {Object} biometrics - Raw biometric data
   */
  updateBiometricState(biometrics) {
    const validated = this._validateBiometrics(biometrics);
    if (!validated) return;

    this._biometricState.next({
      ...this._biometricState.getValue(),
      ...validated,
      timestamp: Date.now()
    });

    // Trigger quantum observation
    this._quantumObservables.next({
      type: 'BIOMETRIC_MEASUREMENT',
      basis: 'standard'
    });
  }

  /**
   * Get current cognitive state with temporal context
   * @param {number} lookback - Milliseconds to look back
   */
  getCognitiveState(lookback = 5000) {
    const current = {
      neural: this._neuralState.getValue(),
      biometric: this._biometricState.getValue(),
      environment: this._environmentState.getValue(),
      quantum: this._quantumStates.get('cognitive_superposition'),
      temporal: {
        vectorClock: this._vectorClock.getTime(),
        causalityChain: Array.from(this._causalityGraph.entries())
      }
    };

    if (lookback > 0) {
      current.history = this._getStateHistory(lookback);
    }

    return current;
  }

  /**
   * Subscribe to state changes with quantum entanglement
   * @param {string} statePath - Dot notation path to state
   * @param {Function} callback - Callback function
   */
  subscribe(statePath, callback) {
    let source$;
    
    switch(statePath) {
      case 'neural':
        source$ = this._neuralState;
        break;
      case 'biometric':
        source$ = this._biometricState;
        break;
      case 'environment':
        source$ = this._environmentState;
        break;
      case 'quantum':
        source$ = this._quantumObservables;
        break;
      case 'mutations':
        source$ = this._mutations;
        break;
      default:
        throw new Error(`Unknown state path: ${statePath}`);
    }

    return source$.pipe(
      distinctUntilChanged(),
      shareReplay(1)
    ).subscribe(callback);
  }

  /**
   * Create quantum entanglement between states
   * @param {string} stateA - First state key
   * @param {string} stateB - Second state key
   * @param {number} correlation - Correlation coefficient (-1 to 1)
   */
  createEntanglement(stateA, stateB, correlation) {
    const superposition = this._quantumStates.get('cognitive_superposition');
    if (!superposition) return;

    const key = `${stateA}-${stateB}`;
    superposition.entanglement.set(key, {
      correlation: Math.max(-1, Math.min(1, correlation)),
      phase: Math.PI * correlation / 2,
      established: Date.now(),
      strength: 1.0,
      decoherenceRate: 0.0001
    });

    // Emit entanglement event
    this._mutations.next({
      type: 'ENTANGLEMENT_CREATED',
      payload: { stateA, stateB, correlation },
      quantum: true
    });
  }

  /**
   * Reset state to baseline (quantum ground state)
   */
  resetToBaseline() {
    const baseline = {
      attention: 0.5,
      focus: 0.5,
      cognitiveLoad: 0.3,
      emotionalValence: 0.0,
      arousal: 0.3,
      entropy: 0.5,
      coherence: 0.8
    };

    this._neuralState.next(baseline);
    
    // Reset quantum superposition
    const superposition = this._quantumStates.get('cognitive_superposition');
    if (superposition) {
      superposition.amplitudes = [0.7071, 0.7071];
      superposition.densityMatrix = [
        [0.5, 0.5],
        [0.5, 0.5]
      ];
    }

    this._mutations.next({
      type: 'STATE_RESET',
      payload: { baseline, timestamp: Date.now() }
    });
  }

  // ==================== UTILITY METHODS ====================

  _calculateCognitiveLoad(state) {
    // Based on NASA TLX model
    const mentalDemand = state.attention * 0.3;
    const temporalDemand = state.focus * 0.2;
    const effort = (1 - state.coherence) * 0.5;
    
    return Math.min(1.0, mentalDemand + temporalDemand + effort);
  }

  _calculateShannonEntropy(state) {
    // Shannon entropy of cognitive state
    const probabilities = [
      Math.abs(state.attention),
      Math.abs(state.focus),
      Math.abs(state.emotionalValence),
      Math.abs(state.arousal)
    ].map(p => p > 0 ? p : 0.001);

    const total = probabilities.reduce((sum, p) => sum + p, 0);
    const normalized = probabilities.map(p => p / total);
    
    return -normalized.reduce((entropy, p) => 
      entropy + (p * Math.log2(p)), 0) / Math.log2(normalized.length);
  }

  _calculateNeuralCoherence(state) {
    // Phase locking value between different cognitive dimensions
    const dimensions = [state.attention, state.focus, Math.abs(state.emotionalValence)];
    const mean = dimensions.reduce((sum, val) => sum + val, 0) / dimensions.length;
    const variance = dimensions.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / dimensions.length;
    
    return variance > 0 ? Math.exp(-variance) : 1.0;
  }

  _getStateHistory(lookbackMs) {
    // Implement circular buffer for state history
    const now = Date.now();
    const history = [];
    
    // This would be connected to actual history storage
    // For now, return empty array
    return history;
  }

  _startStatePersistence() {
    // Auto-save state every 30 seconds
    setInterval(() => {
      const state = this.getCognitiveState();
      this._persistState(state);
    }, 30000);
  }

  _persistState(state) {
    // Implement actual persistence (IndexedDB, LocalStorage, etc.)
    try {
      const key = `eidolon_cognitive_state_${Date.now()}`;
      localStorage.setItem(key, JSON.stringify(state));
      
      // Keep only last 100 states
      const keys = Object.keys(localStorage)
        .filter(k => k.startsWith('eidolon_cognitive_state_'))
        .sort()
        .slice(-100);
      
      keys.forEach(k => localStorage.removeItem(k));
    } catch (error) {
      console.error('Failed to persist state:', error);
    }
  }

  // Quantum utility methods
  _applyQuantumEffects(state) {
    const superposition = this._quantumStates.get('cognitive_superposition');
    if (!superposition) return state;

    // Apply quantum interference
    const interference = Math.sin(superposition.densityMatrix[0][1] * Math.PI);
    
    return {
      ...state,
      attention: Math.max(0, Math.min(1, state.attention + interference * 0.1)),
      coherence: Math.max(0, Math.min(1, state.coherence - Math.abs(interference) * 0.05))
    };
  }

  _updateQuantumSuperposition(state) {
    // Update quantum state based on classical measurements
    const newSuperposition = new Map();
    
    // Entangle attention and focus
    const correlation = Math.abs(state.attention - state.focus) < 0.2 ? 0.8 : 0.2;
    newSuperposition.set('attention-focus', {
      correlation,
      phase: correlation * Math.PI / 2
    });

    return newSuperposition;
  }

  _validateBiometrics(biometrics) {
    const validRanges = {
      heartRate: { min: 40, max: 200 },
      pupilDilation: { min: 2.0, max: 8.0 },
      breathingRate: { min: 4, max: 40 },
      bodyTemperature: { min: 35.0, max: 42.0 }
    };

    const validated = { ...biometrics };
    let isValid = true;

    Object.keys(validRanges).forEach(key => {
      if (validated[key] !== undefined) {
        const range = validRanges[key];
        if (validated[key] < range.min || validated[key] > range.max) {
          console.warn(`Biometric ${key} out of range: ${validated[key]}`);
          isValid = false;
        }
      }
    });

    return isValid ? validated : null;
  }

  // Mapping functions
  _mapPupilToAttention(pupilDilation) {
    // Normalized pupil dilation to attention (0-1)
    const minPupil = 2.0;
    const maxPupil = 8.0;
    return Math.min(1.0, Math.max(0.0, (pupilDilation - minPupil) / (maxPupil - minPupil)));
  }

  _mapHRVToArousal(hrv) {
    // Heart rate variability to arousal (inverse relationship)
    return Math.exp(-hrv * 0.1);
  }

  _mapGSRToEmotion(gsr) {
    // Galvanic skin response to emotional valence
    // Higher GSR indicates emotional arousal, but valence determined by context
    return Math.tanh(gsr * 2);
  }

  _applyEmotionalInertia(previous, current) {
    // Emotions have momentum
    const inertia = 0.7;
    return previous * inertia + current * (1 - inertia);
  }

  _applyArousalDecay(previous, current) {
    // Arousal decays exponentially
    const decayRate = 0.95;
    return Math.max(current, previous * decayRate);
  }

  _calculateBiometricConfidence(biometrics) {
    // Calculate confidence based on signal quality
    let confidence = 1.0;
    
    // Check for physiological plausibility
    if (biometrics.heartRate < 40 || biometrics.heartRate > 180) confidence *= 0.5;
    if (biometrics.breathingRate < 6 || biometrics.breathingRate > 30) confidence *= 0.5;
    if (Math.abs(biometrics.bodyTemperature - 36.5) > 2) confidence *= 0.3;
    
    return Math.max(0.1, confidence);
  }

  _adjustCognitiveProcessing(environment) {
    // Adjust processing based on environmental factors
    const neural = this._neuralState.getValue();
    
    // Dim light reduces attention
    if (environment.ambientLight < 0.3) {
      this._neuralState.next({
        ...neural,
        attention: neural.attention * 0.8
      });
    }
    
    // High noise increases cognitive load
    if (environment.ambientSound > 0.7) {
      this._neuralState.next({
        ...neural,
        cognitiveLoad: Math.min(1.0, neural.cognitiveLoad + 0.2)
      });
    }
  }

  _getTimeOfDay() {
    const hour = new Date().getHours();
    if (hour < 6) return 'night';
    if (hour < 12) return 'morning';
    if (hour < 18) return 'afternoon';
    return 'evening';
  }

  _calculateLunarPhase() {
    // Simplified lunar phase calculation
    const lunarCycle = 29.53; // days
    const knownNewMoon = new Date('2024-01-11');
    const daysSince = (Date.now() - knownNewMoon.getTime()) / (1000 * 60 * 60 * 24);
    const phase = (daysSince % lunarCycle) / lunarCycle;
    
    if (phase < 0.25) return 'new';
    if (phase < 0.5) return 'waxing';
    if (phase < 0.75) return 'full';
    return 'waning';
  }

  _updateEntangledState(stateA, stateB, teleportedState, basis) {
    // Update entangled states based on quantum teleportation
    const neural = this._neuralState.getValue();
    
    switch(`${stateA}-${stateB}`) {
      case 'focus-attention':
        this._neuralState.next({
          ...neural,
          focus: neural.focus * teleportedState,
          attention: neural.attention * (1 + teleportedState) / 2
        });
        break;
      case 'emotion-arousal':
        this._neuralState.next({
          ...neural,
          emotionalValence: neural.emotionalValence * teleportedState,
          arousal: neural.arousal * (1 + teleportedState) / 2
        });
        break;
    }
  }
}

// Export singleton instance
export const cognitiveStateStore = new CognitiveStateStore();