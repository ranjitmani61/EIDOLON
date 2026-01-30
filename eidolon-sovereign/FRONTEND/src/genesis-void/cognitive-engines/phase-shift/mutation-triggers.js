// mutation-triggers.js
// Cognitive state detection and mutation triggering engine

class MutationTriggers {
    constructor(config = {}) {
        this.config = {
            mutationThreshold: 0.85,
            stabilizationPeriod: 5000, // ms
            cooldownPeriod: 2000,      // ms between mutations
            hysteresis: 0.15,          // Prevent rapid toggling
            ...config
        };
        
        this.states = {
            cognitive: {
                focus: 0,
                relaxation: 0,
                creativity: 0,
                agitation: 0,
                engagement: 0,
                entropy: 0
            },
            biometric: {
                heartRate: null,
                hrv: null,
                gsr: null,
                temperature: null
            },
            environmental: {
                light: null,
                sound: null,
                motion: null,
                proximity: null
            }
        };
        
        this.history = [];
        this.maxHistory = 100;
        
        this.triggers = {
            active: new Map(),
            cooldowns: new Map()
        };
        
        this.mutationTypes = this.initializeMutationTypes();
        this.lastMutation = 0;
        
        this.analyzers = {
            trend: new TrendAnalyzer(),
            anomaly: new AnomalyDetector(),
            correlation: new CorrelationEngine()
        };
    }

    initializeMutationTypes() {
        return {
            COGNITIVE_SHIFT: {
                name: 'cognitive_shift',
                conditions: this.createCognitiveConditions(),
                priority: 10,
                cooldown: 3000
            },
            PATTERN_EMERGENCE: {
                name: 'pattern_emergence',
                conditions: this.createPatternConditions(),
                priority: 8,
                cooldown: 5000
            },
            ENTROPY_SPIKE: {
                name: 'entropy_spike',
                conditions: this.createEntropyConditions(),
                priority: 9,
                cooldown: 4000
            },
            BIO_RESONANCE: {
                name: 'bio_resonance',
                conditions: this.createBioConditions(),
                priority: 7,
                cooldown: 6000
            },
            ENVIRONMENTAL_SYNC: {
                name: 'environmental_sync',
                conditions: this.createEnvironmentalConditions(),
                priority: 6,
                cooldown: 7000
            },
            CONVERGENCE: {
                name: 'convergence',
                conditions: this.createConvergenceConditions(),
                priority: 10,
                cooldown: 10000
            }
        };
    }

    createCognitiveConditions() {
        return {
            required: ['focus', 'creativity', 'engagement'],
            thresholds: {
                focus: { min: 0.7, max: 0.95 },
                creativity: { min: 0.6 },
                engagement: { min: 0.8 }
            },
            patterns: {
                risingFocus: { window: 5, threshold: 0.3 },
                stableCreativity: { window: 10, variance: 0.1 }
            }
        };
    }

    createPatternConditions() {
        return {
            required: ['entropy', 'engagement'],
            thresholds: {
                entropy: { min: 0.3, max: 0.9 },
                engagement: { min: 0.5 }
            },
            patterns: {
                rhythmicEntropy: { period: 8, confidence: 0.7 },
                patternFormation: { complexity: 0.6, stability: 0.7 }
            }
        };
    }

    createEntropyConditions() {
        return {
            required: ['entropy'],
            thresholds: {
                entropy: { min: 0.8 }
            },
            patterns: {
                suddenSpike: { magnitude: 0.4, duration: 3 },
                sustainedHigh: { duration: 10, minValue: 0.7 }
            }
        };
    }

    createBioConditions() {
        return {
            required: ['heartRate', 'hrv'],
            thresholds: {
                heartRate: { variance: 0.3 },
                hrv: { min: 0.4 }
            },
            patterns: {
                coherence: { window: 10, score: 0.7 },
                resonance: { frequency: 0.1, amplitude: 0.6 }
            }
        };
    }

    createEnvironmentalConditions() {
        return {
            required: ['light', 'sound', 'motion'],
            thresholds: {
                light: { change: 0.5 },
                sound: { intensity: 0.6 },
                motion: { activity: 0.4 }
            },
            patterns: {
                sync: { correlation: 0.7, duration: 5 },
                contrast: { difference: 0.8, persistence: 3 }
            }
        };
    }

    createConvergenceConditions() {
        return {
            required: ['focus', 'creativity', 'entropy', 'engagement'],
            thresholds: {
                convergence: { min: 0.75 }
            },
            patterns: {
                harmonicAlignment: { 
                    cognitive: 0.8,
                    environmental: 0.7,
                    temporal: 0.6
                }
            }
        };
    }

    updateState(newState) {
        const timestamp = Date.now();
        
        // Update current state
        this.mergeState(newState, timestamp);
        
        // Store in history
        this.history.push({
            timestamp,
            state: { ...this.states.cognitive },
            biometric: { ...this.states.biometric },
            environmental: { ...this.states.environmental }
        });
        
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
        
        // Check for mutations
        return this.evaluateMutations(timestamp);
    }

    mergeState(newState, timestamp) {
        // Deep merge with decay for missing values
        const decayFactor = 0.95; // 5% decay per update
        
        // Cognitive state
        if (newState.cognitive) {
            for (const key in newState.cognitive) {
                if (newState.cognitive[key] !== undefined) {
                    this.states.cognitive[key] = newState.cognitive[key];
                }
            }
        }
        
        // Apply decay to missing cognitive values
        for (const key in this.states.cognitive) {
            if (!(key in newState.cognitive)) {
                this.states.cognitive[key] *= decayFactor;
            }
        }
        
        // Biometric
        if (newState.biometric) {
            Object.assign(this.states.biometric, newState.biometric);
        }
        
        // Environmental
        if (newState.environmental) {
            Object.assign(this.states.environmental, newState.environmental);
        }
        
        // Calculate derived metrics
        this.calculateDerivedMetrics(timestamp);
    }

    calculateDerivedMetrics(timestamp) {
        // Calculate entropy from recent history
        if (this.history.length >= 10) {
            const recentCognitive = this.history.slice(-10).map(h => h.state);
            this.states.cognitive.entropy = this.calculateCognitiveEntropy(recentCognitive);
        }
        
        // Calculate convergence score
        this.states.cognitive.convergence = this.calculateConvergenceScore();
        
        // Calculate pattern stability
        if (this.history.length >= 20) {
            const patternStability = this.analyzers.trend.calculateStability(
                this.history.slice(-20).map(h => h.state.focus)
            );
            this.states.cognitive.patternStability = patternStability;
        }
    }

    calculateCognitiveEntropy(cognitiveStates) {
        if (cognitiveStates.length === 0) return 0;
        
        const metrics = ['focus', 'creativity', 'engagement', 'relaxation'];
        const values = metrics.map(metric => 
            cognitiveStates.map(state => state[metric] || 0)
        );
        
        // Calculate entropy for each metric
        const entropies = values.map(vals => {
            const normalized = this.normalizeArray(vals);
            const unique = [...new Set(normalized.map(v => Math.round(v * 10)))];
            const probabilities = unique.map(u => 
                normalized.filter(v => Math.round(v * 10) === u).length / normalized.length
            );
            
            return -probabilities.reduce((sum, p) => 
                sum + (p > 0 ? p * Math.log2(p) : 0), 0
            ) / Math.log2(unique.length || 1);
        });
        
        // Weighted average based on variance
        const variances = values.map(vals => {
            const mean = vals.reduce((a, b) => a + b) / vals.length;
            return vals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / vals.length;
        });
        
        const totalVariance = variances.reduce((a, b) => a + b);
        const weights = variances.map(v => v / totalVariance);
        
        return entropies.reduce((sum, e, i) => sum + e * weights[i], 0);
    }

    calculateConvergenceScore() {
        const metrics = ['focus', 'creativity', 'engagement'];
        const values = metrics.map(m => this.states.cognitive[m] || 0);
        
        // Calculate how close values are to each other
        const mean = values.reduce((a, b) => a + b) / values.length;
        const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
        
        // Inverse variance = convergence (higher when values are similar)
        return Math.exp(-variance * 5);
    }

    normalizeArray(arr) {
        const max = Math.max(...arr);
        const min = Math.min(...arr);
        const range = max - min || 1;
        return arr.map(v => (v - min) / range);
    }

    evaluateMutations(timestamp) {
        const mutations = [];
        const now = timestamp;
        
        // Check cooldowns
        for (const [type, lastTrigger] of this.triggers.cooldowns) {
            if (now - lastTrigger < this.mutationTypes[type]?.cooldown || 0) {
                continue;
            }
        }
        
        // Evaluate each mutation type
        for (const [type, config] of Object.entries(this.mutationTypes)) {
            if (this.isOnCooldown(type, now)) continue;
            
            const result = this.evaluateMutationType(type, config, now);
            if (result.triggered) {
                mutations.push({
                    type,
                    confidence: result.confidence,
                    conditions: result.conditions,
                    timestamp: now
                });
                
                this.triggers.cooldowns.set(type, now);
                this.lastMutation = now;
            }
        }
        
        // Sort by priority and confidence
        mutations.sort((a, b) => {
            const priorityA = this.mutationTypes[a.type]?.priority || 0;
            const priorityB = this.mutationTypes[b.type]?.priority || 0;
            
            if (priorityA !== priorityB) {
                return priorityB - priorityA;
            }
            
            return b.confidence - a.confidence;
        });
        
        return mutations;
    }

    isOnCooldown(type, timestamp) {
        const lastTrigger = this.triggers.cooldowns.get(type);
        if (!lastTrigger) return false;
        
        const cooldown = this.mutationTypes[type]?.cooldown || this.config.cooldownPeriod;
        return timestamp - lastTrigger < cooldown;
    }

    evaluateMutationType(type, config, timestamp) {
        const evaluation = {
            triggered: false,
            confidence: 0,
            conditions: {}
        };
        
        switch (type) {
            case 'COGNITIVE_SHIFT':
                evaluation.triggered = this.evaluateCognitiveShift(config, timestamp);
                break;
            case 'PATTERN_EMERGENCE':
                evaluation.triggered = this.evaluatePatternEmergence(config, timestamp);
                break;
            case 'ENTROPY_SPIKE':
                evaluation.triggered = this.evaluateEntropySpike(config, timestamp);
                break;
            case 'BIO_RESONANCE':
                evaluation.triggered = this.evaluateBioResonance(config, timestamp);
                break;
            case 'ENVIRONMENTAL_SYNC':
                evaluation.triggered = this.evaluateEnvironmentalSync(config, timestamp);
                break;
            case 'CONVERGENCE':
                evaluation.triggered = this.evaluateConvergence(config, timestamp);
                break;
        }
        
        if (evaluation.triggered) {
            evaluation.confidence = this.calculateConfidence(type);
            evaluation.conditions = this.getTriggerConditions(type);
        }
        
        return evaluation;
    }

    evaluateCognitiveShift(config, timestamp) {
        const { thresholds, patterns } = config.conditions;
        const state = this.states.cognitive;
        
        // Check thresholds
        const thresholdMet = Object.entries(thresholds).every(([key, range]) => {
            const value = state[key] || 0;
            return value >= (range.min || 0) && value <= (range.max || 1);
        });
        
        if (!thresholdMet) return false;
        
        // Check patterns
        if (patterns.risingFocus) {
            const recentFocus = this.history.slice(-patterns.risingFocus.window)
                .map(h => h.state.focus);
            
            if (recentFocus.length < 2) return false;
            
            const rise = recentFocus[recentFocus.length - 1] - recentFocus[0];
            if (rise < patterns.risingFocus.threshold) return false;
        }
        
        if (patterns.stableCreativity) {
            const recentCreativity = this.history.slice(-patterns.stableCreativity.window)
                .map(h => h.state.creativity);
            
            if (recentCreativity.length < 2) return false;
            
            const variance = this.calculateVariance(recentCreativity);
            if (variance > patterns.stableCreativity.variance) return false;
        }
        
        return true;
    }

    evaluatePatternEmergence(config, timestamp) {
        const { thresholds } = config.conditions;
        const state = this.states.cognitive;
        
        if (!thresholds.entropy || !thresholds.engagement) return false;
        
        const entropyMet = state.entropy >= thresholds.entropy.min && 
                          state.entropy <= thresholds.entropy.max;
        const engagementMet = state.engagement >= thresholds.engagement.min;
        
        if (!entropyMet || !engagementMet) return false;
        
        // Check for pattern emergence in recent entropy
        if (this.history.length >= 20) {
            const recentEntropy = this.history.slice(-20).map(h => h.state.entropy || 0);
            const patternScore = this.analyzers.trend.detectPattern(recentEntropy);
            
            return patternScore.confidence > 0.7 && patternScore.complexity > 0.6;
        }
        
        return false;
    }

    evaluateEntropySpike(config, timestamp) {
        const { thresholds, patterns } = config.conditions;
        const state = this.states.cognitive;
        
        if (!thresholds.entropy || state.entropy < thresholds.entropy.min) {
            return false;
        }
        
        // Check for sudden spike
        if (patterns.suddenSpike && this.history.length >= patterns.suddenSpike.duration + 1) {
            const currentEntropy = state.entropy;
            const previousEntropy = this.history[
                this.history.length - patterns.suddenSpike.duration - 1
            ].state.entropy || 0;
            
            const spikeMagnitude = currentEntropy - previousEntropy;
            if (spikeMagnitude >= patterns.suddenSpike.magnitude) {
                return true;
            }
        }
        
        // Check for sustained high entropy
        if (patterns.sustainedHigh && this.history.length >= patterns.sustainedHigh.duration) {
            const recentEntropy = this.history.slice(-patterns.sustainedHigh.duration)
                .map(h => h.state.entropy || 0);
            
            const allHigh = recentEntropy.every(e => e >= patterns.sustainedHigh.minValue);
            if (allHigh) {
                return true;
            }
        }
        
        return false;
    }

    evaluateBioResonance(config, timestamp) {
        const { thresholds } = config.conditions;
        const bio = this.states.biometric;
        
        if (!bio.heartRate || !bio.hrv) return false;
        
        // Need more sophisticated biofeedback analysis
        // For now, check if HRV is above threshold
        return bio.hrv >= (thresholds.hrv?.min || 0.4);
    }

    evaluateEnvironmentalSync(config, timestamp) {
        const env = this.states.environmental;
        
        if (!env.light || !env.sound || !env.motion) return false;
        
        // Calculate correlation between environmental factors
        if (this.history.length >= 10) {
            const recentLight = this.history.slice(-10).map(h => h.environmental.light);
            const recentSound = this.history.slice(-10).map(h => h.environmental.sound);
            const recentMotion = this.history.slice(-10).map(h => h.environmental.motion);
            
            const correlation = this.analyzers.correlation.calculateMultiCorrelation([
                recentLight, recentSound, recentMotion
            ]);
            
            return correlation > 0.7;
        }
        
        return false;
    }

    evaluateConvergence(config, timestamp) {
        const state = this.states.cognitive;
        
        if (!state.convergence) return false;
        
        return state.convergence >= (config.conditions.thresholds.convergence?.min || 0.75);
    }

    calculateVariance(arr) {
        const mean = arr.reduce((a, b) => a + b) / arr.length;
        return arr.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / arr.length;
    }

    calculateConfidence(type) {
        // Calculate confidence based on how strongly conditions are met
        const state = this.states.cognitive;
        const config = this.mutationTypes[type];
        
        if (!config) return 0;
        
        let confidence = 0;
        const conditions = config.conditions.thresholds;
        
        for (const [key, range] of Object.entries(conditions)) {
            const value = state[key] || 0;
            const target = (range.min + (range.max || 1)) / 2;
            const distance = Math.abs(value - target);
            confidence += 1 - (distance / 0.5); // Normalize
        }
        
        return Math.min(1, confidence / Object.keys(conditions).length);
    }

    getTriggerConditions(type) {
        const config = this.mutationTypes[type];
        if (!config) return {};
        
        return {
            thresholds: config.conditions.thresholds,
            currentValues: this.getCurrentValues(config.conditions.required)
        };
    }

    getCurrentValues(requiredKeys) {
        const values = {};
        
        requiredKeys.forEach(key => {
            if (key in this.states.cognitive) {
                values[key] = this.states.cognitive[key];
            } else if (key in this.states.biometric) {
                values[key] = this.states.biometric[key];
            } else if (key in this.states.environmental) {
                values[key] = this.states.environmental[key];
            }
        });
        
        return values;
    }

    getDiagnostics() {
        return {
            state: { ...this.states.cognitive },
            historyLength: this.history.length,
            activeTriggers: Array.from(this.triggers.active.keys()),
            cooldowns: Object.fromEntries(this.triggers.cooldowns),
            lastMutation: this.lastMutation,
            mutationTypes: Object.keys(this.mutationTypes)
        };
    }

    reset() {
        this.history = [];
        this.triggers.active.clear();
        this.triggers.cooldowns.clear();
        this.lastMutation = 0;
        
        // Reset states to defaults
        for (const key in this.states.cognitive) {
            this.states.cognitive[key] = 0;
        }
        
        for (const key in this.states.biometric) {
            this.states.biometric[key] = null;
        }
        
        for (const key in this.states.environmental) {
            this.states.environmental[key] = null;
        }
    }
}

// Helper analyzers
class TrendAnalyzer {
    calculateStability(values) {
        if (values.length < 2) return 1;
        
        const mean = values.reduce((a, b) => a + b) / values.length;
        const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
        
        // Convert variance to stability (0-1)
        return Math.exp(-variance * 10);
    }

    detectPattern(values) {
        if (values.length < 5) return { confidence: 0, complexity: 0 };
        
        // Simple pattern detection using autocorrelation
        const autocorr = this.autocorrelation(values);
        const maxCorr = Math.max(...autocorr.slice(1));
        const period = autocorr.indexOf(maxCorr);
        
        return {
            confidence: maxCorr,
            complexity: 1 - (1 / (period || 1)),
            period: period,
            type: maxCorr > 0.7 ? 'periodic' : 'aperiodic'
        };
    }

    autocorrelation(values) {
        const n = values.length;
        const mean = values.reduce((a, b) => a + b) / n;
        const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
        
        const acf = new Array(n).fill(0);
        for (let lag = 0; lag < n; lag++) {
            let sum = 0;
            for (let i = 0; i < n - lag; i++) {
                sum += (values[i] - mean) * (values[i + lag] - mean);
            }
            acf[lag] = variance > 0 ? sum / ((n - lag) * variance) : 0;
        }
        
        return acf;
    }
}

class AnomalyDetector {
    detect(values, window = 10, threshold = 2) {
        if (values.length < window) return [];
        
        const anomalies = [];
        for (let i = window; i < values.length; i++) {
            const windowValues = values.slice(i - window, i);
            const mean = windowValues.reduce((a, b) => a + b) / window;
            const std = Math.sqrt(
                windowValues.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / window
            );
            
            const zScore = Math.abs((values[i] - mean) / (std || 1));
            if (zScore > threshold) {
                anomalies.push({
                    index: i,
                    value: values[i],
                    zScore,
                    significance: Math.min(1, zScore / 5)
                });
            }
        }
        
        return anomalies;
    }
}

class CorrelationEngine {
    calculateMultiCorrelation(arrays) {
        if (arrays.length < 2) return 1;
        
        let totalCorrelation = 0;
        let count = 0;
        
        for (let i = 0; i < arrays.length; i++) {
            for (let j = i + 1; j < arrays.length; j++) {
                totalCorrelation += this.calculateCorrelation(arrays[i], arrays[j]);
                count++;
            }
        }
        
        return count > 0 ? totalCorrelation / count : 0;
    }

    calculateCorrelation(arr1, arr2) {
        if (arr1.length !== arr2.length || arr1.length < 2) return 0;
        
        const mean1 = arr1.reduce((a, b) => a + b) / arr1.length;
        const mean2 = arr2.reduce((a, b) => a + b) / arr2.length;
        
        let numerator = 0;
        let denom1 = 0;
        let denom2 = 0;
        
        for (let i = 0; i < arr1.length; i++) {
            const diff1 = arr1[i] - mean1;
            const diff2 = arr2[i] - mean2;
            
            numerator += diff1 * diff2;
            denom1 += diff1 * diff1;
            denom2 += diff2 * diff2;
        }
        
        const denominator = Math.sqrt(denom1 * denom2);
        return denominator > 0 ? numerator / denominator : 0;
    }
}

export default MutationTriggers;