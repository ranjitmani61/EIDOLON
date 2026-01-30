/**
 * EIDOLON Biometric Data Normalization Engine
 * Version: 3.1.4
 * Last Updated: 2024-12-15
 * 
 * Handles real-time normalization of biometric data streams
 * with adaptive calibration and privacy-first design
 */

class BiometricNormalizer {
  constructor() {
    this.version = '3.1.4';
    this.minimumDataPoints = 15;
    this.calibrationBuffer = new Map();
    this.userBaselines = new Map();
    this.privacyMode = true;
    this.samplingIntervals = {
      visual: 100, // ms
      audio: 50,
      motion: 66,
      environmental: 1000
    };
    this.normalizationRanges = {
      pupilSize: { min: 2.0, max: 8.0 }, // mm
      blinkRate: { min: 2, max: 25 }, // blinks/min
      heartRate: { min: 40, max: 180 }, // bpm
      attentionScore: { min: 0, max: 1 },
      cognitiveLoad: { min: 0, max: 1 },
      emotionalValence: { min: -1, max: 1 },
      arousal: { min: 0, max: 1 }
    };
    
    // Adaptive smoothing weights
    this.adaptiveWeights = {
      shortTerm: 0.7,
      longTerm: 0.3,
      decayFactor: 0.95
    };
    
    // Initialize privacy-preserving noise
    this.differentialPrivacy = {
      epsilon: 0.5,
      sensitivity: 0.1,
      noiseScale: 0.03
    };
    
    console.log(`[Eidolon] BiometricNormalizer v${this.version} initialized`);
  }

  /**
   * Main normalization pipeline
   * @param {Object} rawData - Raw biometric readings
   * @param {string} sensorType - Type of sensor data
   * @param {string} sessionId - Anonymous session identifier
   * @returns {Object} Normalized and anonymized data
   */
  async normalizeData(rawData, sensorType, sessionId) {
    try {
      // Validate input
      if (!this.validateInput(rawData, sensorType)) {
        throw new Error(`Invalid input for ${sensorType}`);
      }

      // Apply differential privacy noise
      const privatizedData = this.applyDifferentialPrivacy(rawData, sensorType);
      
      // Calibrate to user baseline
      const calibratedData = await this.calibrateToBaseline(
        privatizedData, 
        sensorType, 
        sessionId
      );
      
      // Normalize to standard ranges
      const normalized = this.scaleToRange(calibratedData, sensorType);
      
      // Apply temporal smoothing
      const smoothed = this.applyTemporalSmoothing(
        normalized, 
        sensorType, 
        sessionId
      );
      
      // Validate output
      const validated = this.validateOutput(smoothed, sensorType);
      
      // Update adaptive weights
      this.updateAdaptiveWeights(validated, sensorType);
      
      // Log for audit (anonymized)
      this.logNormalization({
        timestamp: Date.now(),
        sensorType,
        sessionHash: this.hashSession(sessionId),
        dataPointCount: Object.keys(validated).length
      });
      
      return {
        ...validated,
        _meta: {
          normalizedAt: Date.now(),
          confidence: this.calculateConfidence(validated),
          version: this.version
        }
      };
      
    } catch (error) {
      console.error(`[Eidolon] Normalization error:`, error);
      return this.getFallbackData(sensorType);
    }
  }

  /**
   * Calibrate data to user's personal baseline
   */
  async calibrateToBaseline(data, sensorType, sessionId) {
    // Get or create user baseline
    if (!this.userBaselines.has(sessionId)) {
      this.userBaselines.set(sessionId, {
        initialized: false,
        calibrationBuffer: [],
        baseline: null
      });
    }
    
    const userData = this.userBaselines.get(sessionId);
    
    // Initial calibration period (30 seconds of data)
    if (!userData.initialized && userData.calibrationBuffer.length < 30) {
      userData.calibrationBuffer.push(data);
      
      if (userData.calibrationBuffer.length >= 30) {
        userData.baseline = this.calculateBaseline(userData.calibrationBuffer);
        userData.initialized = true;
        userData.calibrationBuffer = [];
        console.log(`[Eidolon] Baseline calibrated for session ${sessionId.substring(0, 8)}`);
      }
      
      return data; // Return raw data during calibration
    }
    
    // Apply calibration if baseline exists
    if (userData.baseline && userData.initialized) {
      return this.applyCalibration(data, userData.baseline, sensorType);
    }
    
    return data;
  }

  /**
   * Apply differential privacy protection
   */
  applyDifferentialPrivacy(data, sensorType) {
    if (!this.privacyMode) return data;
    
    const privatized = {};
    
    for (const [key, value] of Object.entries(data)) {
      if (typeof value === 'number') {
        // Add Laplace noise for differential privacy
        const noise = this.generateLaplaceNoise(
          this.differentialPrivacy.sensitivity,
          this.differentialPrivacy.epsilon
        );
        
        privatized[key] = value + noise;
        
        // Quantize to reduce information leakage
        privatized[key] = this.quantizeValue(
          privatized[key], 
          this.differentialPrivacy.noiseScale
        );
      } else {
        privatized[key] = value;
      }
    }
    
    return privatized;
  }

  /**
   * Generate Laplace noise for differential privacy
   */
  generateLaplaceNoise(sensitivity, epsilon) {
    const u = Math.random() - 0.5;
    return - (sensitivity / epsilon) * Math.sign(u) * Math.log(1 - 2 * Math.abs(u));
  }

  /**
   * Quantize value to reduce precision
   */
  quantizeValue(value, scale) {
    const quantum = 1 / scale;
    return Math.round(value * quantum) / quantum;
  }

  /**
   * Scale values to normalized ranges
   */
  scaleToRange(data, sensorType) {
    const normalized = {};
    
    for (const [key, value] of Object.entries(data)) {
      if (this.normalizationRanges[key]) {
        const range = this.normalizationRanges[key];
        // Min-max scaling with clipping
        const scaled = Math.max(range.min, Math.min(range.max, value));
        normalized[key] = (scaled - range.min) / (range.max - range.min);
      } else {
        normalized[key] = value;
      }
    }
    
    return normalized;
  }

  /**
   * Apply temporal smoothing with adaptive weights
   */
  applyTemporalSmoothing(data, sensorType, sessionId) {
    if (!this.calibrationBuffer.has(sessionId)) {
      this.calibrationBuffer.set(sessionId, {
        [sensorType]: []
      });
    }
    
    const sessionBuffer = this.calibrationBuffer.get(sessionId);
    if (!sessionBuffer[sensorType]) {
      sessionBuffer[sensorType] = [];
    }
    
    // Keep last 10 readings for smoothing
    sessionBuffer[sensorType].push(data);
    if (sessionBuffer[sensorType].length > 10) {
      sessionBuffer[sensorType].shift();
    }
    
    // Weighted moving average
    const smoothed = {};
    const buffer = sessionBuffer[sensorType];
    
    for (const key of Object.keys(data)) {
      if (typeof data[key] === 'number') {
        let weightedSum = 0;
        let totalWeight = 0;
        
        for (let i = 0; i < buffer.length; i++) {
          const ageWeight = Math.pow(this.adaptiveWeights.decayFactor, buffer.length - i - 1);
          weightedSum += buffer[i][key] * ageWeight;
          totalWeight += ageWeight;
        }
        
        smoothed[key] = weightedSum / totalWeight;
      } else {
        smoothed[key] = data[key];
      }
    }
    
    return smoothed;
  }

  /**
   * Calculate confidence score for normalized data
   */
  calculateConfidence(data) {
    const values = Object.values(data).filter(v => typeof v === 'number');
    if (values.length === 0) return 0;
    
    // Calculate variance
    const mean = values.reduce((a, b) => a + b) / values.length;
    const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
    
    // Confidence is inverse of normalized variance
    const maxVariance = 0.25; // Theoretical maximum for normalized data
    const confidence = 1 - (variance / maxVariance);
    
    return Math.max(0, Math.min(1, confidence));
  }

  /**
   * Validation and error handling
   */
  validateInput(data, sensorType) {
    if (!data || typeof data !== 'object') return false;
    if (!sensorType || !['visual', 'audio', 'motion', 'environmental'].includes(sensorType)) {
      return false;
    }
    
    // Check for NaN or infinite values
    for (const value of Object.values(data)) {
      if (typeof value === 'number' && !isFinite(value)) {
        return false;
      }
    }
    
    return true;
  }

  validateOutput(data, sensorType) {
    const validated = {};
    
    for (const [key, value] of Object.entries(data)) {
      if (typeof value === 'number') {
        // Ensure normalized range
        validated[key] = Math.max(0, Math.min(1, value));
      } else {
        validated[key] = value;
      }
    }
    
    return validated;
  }

  getFallbackData(sensorType) {
    // Return safe fallback values
    const fallbacks = {
      visual: { attentionScore: 0.5, cognitiveLoad: 0.3, emotionalValence: 0 },
      audio: { arousal: 0.3, speechPresence: 0, ambientEnergy: 0.2 },
      motion: { engagement: 0.4, activityLevel: 0.2, stability: 0.8 }
    };
    
    return {
      ...(fallbacks[sensorType] || { value: 0.5 }),
      _meta: {
        isFallback: true,
        normalizedAt: Date.now()
      }
    };
  }

  /**
   * Utility methods
   */
  calculateBaseline(buffer) {
    const baseline = {};
    const keys = Object.keys(buffer[0]);
    
    for (const key of keys) {
      const values = buffer.map(d => d[key]).filter(v => typeof v === 'number');
      if (values.length > 0) {
        baseline[key] = values.reduce((a, b) => a + b) / values.length;
      }
    }
    
    return baseline;
  }

  applyCalibration(data, baseline, sensorType) {
    const calibrated = {};
    
    for (const [key, value] of Object.entries(data)) {
      if (baseline[key] !== undefined && typeof value === 'number') {
        // Center around baseline
        calibrated[key] = value - baseline[key];
      } else {
        calibrated[key] = value;
      }
    }
    
    return calibrated;
  }

  updateAdaptiveWeights(data, sensorType) {
    // Adjust smoothing weights based on data volatility
    const values = Object.values(data).filter(v => typeof v === 'number');
    const variance = this.calculateVariance(values);
    
    // More smoothing for volatile data
    if (variance > 0.1) {
      this.adaptiveWeights.shortTerm = 0.6;
      this.adaptiveWeights.longTerm = 0.4;
    } else {
      this.adaptiveWeights.shortTerm = 0.8;
      this.adaptiveWeights.longTerm = 0.2;
    }
  }

  calculateVariance(values) {
    if (values.length === 0) return 0;
    const mean = values.reduce((a, b) => a + b) / values.length;
    return values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
  }

  hashSession(sessionId) {
    // Simple hash for logging (not cryptographic)
    let hash = 0;
    for (let i = 0; i < sessionId.length; i++) {
      hash = ((hash << 5) - hash) + sessionId.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash).toString(16).substring(0, 8);
  }

  logNormalization(entry) {
    // Only log in development or when explicitly enabled
    if (process.env.NODE_ENV === 'development') {
      console.log(`[Eidolon Normalization]`, entry);
    }
  }

  /**
   * Public API methods
   */
  enablePrivacyMode() {
    this.privacyMode = true;
    return this;
  }

  disablePrivacyMode() {
    this.privacyMode = false;
    return this;
  }

  getConfiguration() {
    return {
      version: this.version,
      privacyMode: this.privacyMode,
      samplingIntervals: { ...this.samplingIntervals },
      normalizationRanges: { ...this.normalizationRanges }
    };
  }

  resetSession(sessionId) {
    this.userBaselines.delete(sessionId);
    this.calibrationBuffer.delete(sessionId);
    console.log(`[Eidolon] Session ${sessionId?.substring(0, 8) || 'unknown'} reset`);
  }

  cleanup() {
    // Clear old sessions (older than 1 hour)
    const oneHourAgo = Date.now() - 3600000;
    
    for (const [sessionId, data] of this.userBaselines.entries()) {
      if (data.lastAccessed && data.lastAccessed < oneHourAgo) {
        this.userBaselines.delete(sessionId);
        this.calibrationBuffer.delete(sessionId);
      }
    }
  }
}

// Export as singleton for shared use
export const biometricNormalizer = new BiometricNormalizer();

// Helper functions for common normalization tasks
export const normalizationHelpers = {
  /**
   * Z-score normalization
   */
  zScore(value, mean, stdDev) {
    if (stdDev === 0) return 0;
    return (value - mean) / stdDev;
  },
  
  /**
   * Sigmoid activation for attention scores
   */
  sigmoid(x, steepness = 5) {
    return 1 / (1 + Math.exp(-steepness * x));
  },
  
  /**
   * Exponential moving average
   */
  exponentialMovingAverage(current, previous, alpha = 0.3) {
    return alpha * current + (1 - alpha) * previous;
  },
  
  /**
   * Clip value to range
   */
  clip(value, min, max) {
    return Math.max(min, Math.min(max, value));
  },
  
  /**
   * Map value from one range to another
   */
  mapRange(value, inMin, inMax, outMin, outMax) {
    return (value - inMin) * (outMax - outMin) / (inMax - inMin) + outMin;
  }
};

export default biometricNormalizer;