// crystallization-engine.js
// Information crystallization engine - transforms chaos into meaningful patterns

class CrystallizationEngine {
    constructor(config = {}) {
        this.config = {
            crystallizationThreshold: 0.75,
            minPatternStability: 0.6,
            patternLifetime: 10000, // ms
            maxCrystals: 10,
            mutationRate: 0.1,
            ...config
        };
        
        this.state = {
            chaosLevel: 0,
            coherence: 0,
            crystallizationProgress: 0,
            activeCrystals: new Map(),
            patternSeeds: new Set(),
            entropyBuffer: []
        };
        
        this.patternGenerators = {
            quantum: null,
            fractal: null,
            neural: null
        };
        
        this.filters = {
            noise: new AdaptiveNoiseFilter(),
            pattern: new PatternEnhancer(),
            resonance: new ResonanceFilter()
        };
        
        this.analyzers = {
            chaos: new ChaosAnalyzer(),
            coherence: new CoherenceAnalyzer(),
            pattern: new PatternRecognizer()
        };
        
        this.history = [];
        this.maxHistory = 500;
        
        this.initializeGenerators();
    }

    initializeGenerators() {
        // These will be injected by the pattern-generators
        this.patternGenerators.quantum = new QuantumPatterns();
        this.patternGenerators.fractal = new FractalRenderer();
        this.patternGenerators.neural = new NeuralLattices();
    }

    injectEntropy(entropyData) {
        const timestamp = Date.now();
        
        // Process through filters
        const filtered = this.filters.noise.process(entropyData);
        const enhanced = this.filters.pattern.enhance(filtered);
        const resonated = this.filters.resonance.apply(enhanced);
        
        // Update state
        this.updateChaosLevel(resonated);
        this.updateCoherence(resonated);
        
        // Buffer for analysis
        this.state.entropyBuffer.push({
            timestamp,
            data: resonated,
            chaos: this.state.chaosLevel,
            coherence: this.state.coherence
        });
        
        if (this.state.entropyBuffer.length > 100) {
            this.state.entropyBuffer.shift();
        }
        
        // Check for crystallization opportunities
        return this.evaluateCrystallization(timestamp);
    }

    updateChaosLevel(data) {
        const chaosScore = this.analyzers.chaos.analyze(data);
        
        // Smooth transition with hysteresis
        const alpha = 0.1;
        this.state.chaosLevel = alpha * chaosScore + (1 - alpha) * this.state.chaosLevel;
    }

    updateCoherence(data) {
        const coherenceScore = this.analyzers.coherence.analyze(data);
        const patternScore = this.analyzers.pattern.recognize(data);
        
        // Combined coherence score
        this.state.coherence = (coherenceScore + patternScore) / 2;
    }

    evaluateCrystallization(timestamp) {
        const crystals = [];
        
        // Check existing crystals for growth or decay
        this.updateExistingCrystals(timestamp);
        
        // Check if conditions are right for new crystallization
        if (this.shouldCrystallize()) {
            const newCrystal = this.formCrystal(timestamp);
            if (newCrystal) {
                this.state.activeCrystals.set(newCrystal.id, newCrystal);
                crystals.push(newCrystal);
                
                // Prune if too many crystals
                if (this.state.activeCrystals.size > this.config.maxCrystals) {
                    this.pruneCrystals();
                }
            }
        }
        
        // Update overall progress
        this.state.crystallizationProgress = this.calculateOverallProgress();
        
        // Store in history
        this.history.push({
            timestamp,
            chaos: this.state.chaosLevel,
            coherence: this.state.coherence,
            crystals: crystals.length,
            progress: this.state.crystallizationProgress
        });
        
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
        
        return {
            crystals: Array.from(this.state.activeCrystals.values()),
            state: {
                chaos: this.state.chaosLevel,
                coherence: this.state.coherence,
                progress: this.state.crystallizationProgress,
                activeCount: this.state.activeCrystals.size
            },
            newFormations: crystals
        };
    }

    shouldCrystallize() {
        // Crystallization requires the right balance of chaos and coherence
        const chaos = this.state.chaosLevel;
        const coherence = this.state.coherence;
        
        // Crystallization occurs at the edge of chaos
        const chaosOptimal = chaos > 0.4 && chaos < 0.8;
        const coherenceSufficient = coherence > this.config.crystallizationThreshold;
        
        // Also need some pattern stability
        const patternStability = this.analyzers.pattern.calculateStability(
            this.state.entropyBuffer.slice(-20).map(e => e.data)
        );
        
        return chaosOptimal && coherenceSufficient && 
               patternStability > this.config.minPatternStability;
    }

    formCrystal(timestamp) {
        // Select generator based on current state
        const generator = this.selectGenerator();
        if (!generator) return null;
        
        // Create crystal seed from recent entropy
        const seedData = this.extractSeedData();
        
        // Generate crystal using selected generator
        const crystalBase = generator.generate(seedData);
        
        // Apply crystallization process
        const crystal = this.crystallize(crystalBase, timestamp);
        
        // Add to pattern seeds
        this.state.patternSeeds.add(crystal.id);
        
        return crystal;
    }

    selectGenerator() {
        const chaos = this.state.chaosLevel;
        const coherence = this.state.coherence;
        
        // Quantum patterns for high chaos, high coherence
        if (chaos > 0.7 && coherence > 0.8) {
            return this.patternGenerators.quantum;
        }
        
        // Fractal patterns for moderate chaos, high coherence
        if (chaos > 0.4 && chaos < 0.7 && coherence > 0.7) {
            return this.patternGenerators.fractal;
        }
        
        // Neural patterns for structured chaos
        if (chaos > 0.5 && coherence > 0.6) {
            return this.patternGenerators.neural;
        }
        
        // Default to fractal
        return this.patternGenerators.fractal;
    }

    extractSeedData() {
        // Extract meaningful patterns from entropy buffer
        const recentEntropy = this.state.entropyBuffer.slice(-10);
        
        return {
            chaos: this.state.chaosLevel,
            coherence: this.state.coherence,
            patterns: this.analyzers.pattern.extractPatterns(recentEntropy.map(e => e.data)),
            frequencies: this.analyzeFrequencies(recentEntropy),
            correlations: this.analyzeCorrelations(recentEntropy)
        };
    }

    analyzeFrequencies(entropyData) {
        // Simple frequency analysis
        if (entropyData.length < 3) return {};
        
        const values = entropyData.map(e => e.data.value || 0);
        const fft = this.fft(values);
        
        return {
            dominant: this.findDominantFrequency(fft),
            harmonicity: this.calculateHarmonicity(fft),
            bandwidth: this.calculateBandwidth(fft)
        };
    }

    fft(values) {
        // Simple FFT implementation
        const N = values.length;
        const real = [...values];
        const imag = new Array(N).fill(0);
        
        for (let k = 0; k < N; k++) {
            let sumReal = 0;
            let sumImag = 0;
            
            for (let n = 0; n < N; n++) {
                const angle = 2 * Math.PI * k * n / N;
                sumReal += values[n] * Math.cos(angle);
                sumImag -= values[n] * Math.sin(angle);
            }
            
            real[k] = sumReal / N;
            imag[k] = sumImag / N;
        }
        
        return { real, imag };
    }

    findDominantFrequency(fft) {
        const magnitudes = fft.real.map((r, i) => 
            Math.sqrt(r * r + fft.imag[i] * fft.imag[i])
        );
        
        const maxIndex = magnitudes.indexOf(Math.max(...magnitudes.slice(1)));
        return {
            index: maxIndex,
            magnitude: magnitudes[maxIndex],
            phase: Math.atan2(fft.imag[maxIndex], fft.real[maxIndex])
        };
    }

    calculateHarmonicity(fft) {
        const magnitudes = fft.real.map((r, i) => 
            Math.sqrt(r * r + fft.imag[i] * fft.imag[i])
        );
        
        // Check for harmonic relationships
        let harmonicScore = 0;
        const fundamental = this.findDominantFrequency(fft);
        
        for (let i = 2; i < magnitudes.length; i++) {
            if (i % fundamental.index === 0 && i !== fundamental.index) {
                harmonicScore += magnitudes[i] / magnitudes.length;
            }
        }
        
        return harmonicScore;
    }

    calculateBandwidth(fft) {
        const magnitudes = fft.real.map((r, i) => 
            Math.sqrt(r * r + fft.imag[i] * fft.imag[i])
        );
        
        const total = magnitudes.reduce((a, b) => a + b);
        const mean = total / magnitudes.length;
        
        // Calculate how spread out the frequencies are
        const variance = magnitudes.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / magnitudes.length;
        return Math.sqrt(variance);
    }

    analyzeCorrelations(entropyData) {
        if (entropyData.length < 5) return {};
        
        const values = entropyData.map(e => e.data.value || 0);
        const times = entropyData.map(e => e.timestamp);
        
        const timeDifferences = times.slice(1).map((t, i) => t - times[i]);
        const valueDifferences = values.slice(1).map((v, i) => v - values[i]);
        
        // Calculate autocorrelation
        const autocorr = this.calculateAutocorrelation(values, 5);
        
        return {
            temporal: this.calculateCorrelation(timeDifferences, valueDifferences),
            autocorrelation: autocorr,
            stationarity: this.testStationarity(values)
        };
    }

    calculateAutocorrelation(data, maxLag) {
        const n = data.length;
        const mean = data.reduce((a, b) => a + b) / n;
        const variance = data.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
        
        const acf = [];
        for (let lag = 0; lag <= maxLag; lag++) {
            let sum = 0;
            for (let i = 0; i < n - lag; i++) {
                sum += (data[i] - mean) * (data[i + lag] - mean);
            }
            acf.push(variance > 0 ? sum / ((n - lag) * variance) : 0);
        }
        
        return acf;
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

    testStationarity(data) {
        if (data.length < 10) return { isStationary: false, confidence: 0 };
        
        // Split data into segments
        const segmentSize = Math.floor(data.length / 3);
        const segments = [
            data.slice(0, segmentSize),
            data.slice(segmentSize, segmentSize * 2),
            data.slice(segmentSize * 2)
        ];
        
        // Compare means and variances
        const means = segments.map(s => s.reduce((a, b) => a + b) / s.length);
        const variances = segments.map(s => {
            const mean = means[segments.indexOf(s)];
            return s.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / s.length;
        });
        
        const meanRange = Math.max(...means) - Math.min(...means);
        const varRange = Math.max(...variances) - Math.min(...variances);
        
        return {
            isStationary: meanRange < 0.1 && varRange < 0.05,
            confidence: 1 - (meanRange + varRange) / 2
        };
    }

    crystallize(crystalBase, timestamp) {
        const id = `crystal_${timestamp}_${Math.random().toString(36).substr(2, 9)}`;
        
        // Apply crystallization transformations
        const crystallized = {
            id,
            type: crystalBase.type,
            seed: this.extractSeedSignature(),
            structure: this.enhanceStructure(crystalBase),
            properties: this.calculateProperties(crystalBase),
            growth: {
                stage: 'nucleation',
                progress: 0.1,
                rate: this.calculateGrowthRate(),
                timestamp,
                lifetime: this.config.patternLifetime
            },
            resonance: {
                frequency: this.calculateResonanceFrequency(),
                amplitude: 0.1,
                damping: 0.95
            },
            connections: new Set()
        };
        
        // Initialize with some randomness
        crystallized.properties.stability = Math.random() * 0.3 + 0.1;
        crystallized.properties.complexity = crystalBase.complexity || 0.5;
        crystallized.properties.beauty = this.calculateBeautyScore(crystallized);
        
        return crystallized;
    }

    extractSeedSignature() {
        const recent = this.state.entropyBuffer.slice(-3);
        return recent.map(e => ({
            chaos: e.chaos,
            coherence: e.coherence,
            hash: this.hashData(e.data)
        }));
    }

    hashData(data) {
        // Simple hash for seed identification
        const str = JSON.stringify(data);
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return hash.toString(36);
    }

    enhanceStructure(crystalBase) {
        // Apply structure enhancement based on coherence
        const enhancement = this.state.coherence;
        
        return {
            ...crystalBase,
            symmetry: (crystalBase.symmetry || 0.5) * enhancement,
            recursion: (crystalBase.recursion || 1) * (1 + enhancement * 0.5),
            detail: (crystalBase.detail || 0.5) * enhancement,
            harmony: this.calculateHarmony(crystalBase)
        };
    }

    calculateHarmony(crystal) {
        // Calculate harmonic relationships within crystal
        if (!crystal.frequencies) return 0.5;
        
        const freqs = crystal.frequencies;
        let harmony = 0;
        let count = 0;
        
        for (let i = 0; i < freqs.length; i++) {
            for (let j = i + 1; j < freqs.length; j++) {
                const ratio = freqs[i] / freqs[j];
                const simpleRatio = this.findSimpleRatio(ratio);
                harmony += 1 / (1 + Math.abs(ratio - simpleRatio));
                count++;
            }
        }
        
        return count > 0 ? harmony / count : 0.5;
    }

    findSimpleRatio(ratio) {
        // Find nearest simple integer ratio
        const simpleRatios = [1/1, 2/1, 3/2, 4/3, 5/4, 3/1, 4/1, 5/3, 5/2];
        return simpleRatios.reduce((prev, curr) => 
            Math.abs(curr - ratio) < Math.abs(prev - ratio) ? curr : prev
        );
    }

    calculateProperties(crystal) {
        return {
            stability: this.calculateStability(crystal),
            complexity: this.calculateComplexity(crystal),
            adaptability: this.calculateAdaptability(crystal),
            energy: this.calculateEnergy(crystal),
            potential: this.calculatePotential(crystal)
        };
    }

    calculateStability(crystal) {
        // Based on pattern regularity and coherence
        const patternStability = this.analyzers.pattern.calculateStability(
            this.state.entropyBuffer.slice(-10).map(e => e.data)
        );
        
        return (patternStability + this.state.coherence) / 2;
    }

    calculateComplexity(crystal) {
        // Measure of structural complexity
        if (!crystal.structure) return 0.5;
        
        const { symmetry, recursion, detail } = crystal.structure;
        const chaosContribution = this.state.chaosLevel * 0.3;
        
        return (symmetry * 0.2 + recursion * 0.3 + detail * 0.2 + chaosContribution);
    }

    calculateAdaptability(crystal) {
        // Ability to mutate and evolve
        const base = 0.5;
        const mutationPotential = 1 - crystal.properties?.stability || 0.5;
        const environmentalResponse = this.state.coherence * 0.5;
        
        return (base + mutationPotential + environmentalResponse) / 3;
    }

    calculateEnergy(crystal) {
        // Energetic potential of the crystal
        return this.state.chaosLevel * 0.7 + this.state.coherence * 0.3;
    }

    calculatePotential(crystal) {
        // Growth and evolution potential
        const stability = crystal.properties?.stability || 0.5;
        const complexity = crystal.properties?.complexity || 0.5;
        const adaptability = crystal.properties?.adaptability || 0.5;
        
        // High potential = moderate stability, high complexity, high adaptability
        const stabilityScore = 1 - Math.abs(stability - 0.6);
        return (stabilityScore + complexity + adaptability) / 3;
    }

    calculateGrowthRate() {
        // Growth rate depends on chaos/coherence balance
        const chaos = this.state.chaosLevel;
        const coherence = this.state.coherence;
        
        // Optimal growth at edge of chaos
        const chaosOptimal = 1 - Math.abs(chaos - 0.6);
        const coherenceOptimal = coherence;
        
        return (chaosOptimal * coherenceOptimal) * 0.5;
    }

    calculateResonanceFrequency() {
        // Calculate natural resonance frequency
        const chaos = this.state.chaosLevel;
        const coherence = this.state.coherence;
        
        // Higher chaos = higher frequency, higher coherence = more stable frequency
        const baseFreq = 0.1 + chaos * 0.9;
        const stability = coherence;
        
        return {
            value: baseFreq,
            stability: stability,
            harmonics: this.generateHarmonics(baseFreq, 5)
        };
    }

    generateHarmonics(baseFreq, count) {
        const harmonics = [];
        for (let i = 1; i <= count; i++) {
            harmonics.push({
                multiple: i,
                frequency: baseFreq * i,
                amplitude: 1 / (i * i), // Amplitude decreases with harmonic order
                phase: Math.random() * Math.PI * 2
            });
        }
        return harmonics;
    }

    calculateBeautyScore(crystal) {
        // Aesthetic evaluation based on mathematical beauty principles
        const { symmetry, harmony, complexity } = crystal.structure;
        const { stability, potential } = crystal.properties;
        
        // Golden ratio inspired scoring
        const goldenRatio = 1.618;
        
        const symmetryScore = 1 - Math.abs(symmetry - 0.5) * 2;
        const harmonyScore = harmony;
        const complexityScore = 1 - Math.abs(complexity - 0.618); // Golden ratio
        const stabilityScore = stability;
        const potentialScore = potential;
        
        const scores = [symmetryScore, harmonyScore, complexityScore, stabilityScore, potentialScore];
        const mean = scores.reduce((a, b) => a + b) / scores.length;
        const variance = scores.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / scores.length;
        
        // Beauty = high mean, low variance
        return mean * (1 - variance);
    }

    updateExistingCrystals(timestamp) {
        for (const [id, crystal] of this.state.activeCrystals) {
            this.growCrystal(crystal, timestamp);
            this.mutateCrystal(crystal, timestamp);
            this.checkConnections(crystal, timestamp);
            
            // Check if crystal should decay
            if (this.shouldDecay(crystal, timestamp)) {
                this.decayCrystal(id, crystal, timestamp);
            }
        }
    }

    growCrystal(crystal, timestamp) {
        const age = timestamp - crystal.growth.timestamp;
        const maxAge = crystal.growth.lifetime;
        
        // Sigmoid growth curve
        const growthProgress = 1 / (1 + Math.exp(-10 * (age / maxAge - 0.5)));
        crystal.growth.progress = Math.min(1, growthProgress);
        
        // Update properties with growth
        const growthFactor = crystal.growth.progress;
        crystal.properties.stability = Math.min(1, crystal.properties.stability + growthFactor * 0.01);
        crystal.resonance.amplitude = growthFactor;
        
        // Evolve structure
        if (growthFactor > 0.5 && crystal.growth.stage === 'nucleation') {
            crystal.growth.stage = 'growth';
            crystal.structure.recursion *= 1.1;
        }
        
        if (growthFactor > 0.9 && crystal.growth.stage === 'growth') {
            crystal.growth.stage = 'maturity';
        }
    }

    mutateCrystal(crystal, timestamp) {
        // Random mutations based on mutation rate
        if (Math.random() < this.config.mutationRate) {
            const mutationType = this.selectMutationType(crystal);
            this.applyMutation(crystal, mutationType, timestamp);
        }
    }

    selectMutationType(crystal) {
        const types = ['structural', 'harmonic', 'resonant', 'complexity', 'symmetry'];
        const weights = [
            crystal.properties.complexity,
            crystal.structure.harmony,
            crystal.resonance.amplitude,
            1 - crystal.properties.stability,
            crystal.structure.symmetry
        ];
        
        // Weighted random selection
        const totalWeight = weights.reduce((a, b) => a + b);
        let random = Math.random() * totalWeight;
        
        for (let i = 0; i < types.length; i++) {
            if (random < weights[i]) {
                return types[i];
            }
            random -= weights[i];
        }
        
        return types[0];
    }

    applyMutation(crystal, type, timestamp) {
        const mutationStrength = 0.1;
        
        switch (type) {
            case 'structural':
                crystal.structure.recursion *= (1 + (Math.random() - 0.5) * mutationStrength);
                crystal.structure.detail *= (1 + (Math.random() - 0.5) * mutationStrength);
                break;
                
            case 'harmonic': {
                const harmonicShift = (Math.random() - 0.5) * mutationStrength;
                crystal.structure.harmony = Math.max(0, Math.min(1, crystal.structure.harmony + harmonicShift));
                break;
            }
                
            case 'resonant':
                crystal.resonance.frequency.value *= (1 + (Math.random() - 0.5) * mutationStrength);
                break;
                
            case 'complexity':
                crystal.properties.complexity = Math.max(0, Math.min(1, 
                    crystal.properties.complexity + (Math.random() - 0.5) * mutationStrength));
                break;
                
            case 'symmetry':
                crystal.structure.symmetry = Math.max(0, Math.min(1,
                    crystal.structure.symmetry + (Math.random() - 0.5) * mutationStrength));
                break;
        }
        
        crystal.growth.lastMutation = timestamp;
        crystal.properties.adaptability = this.calculateAdaptability(crystal);
    }

    checkConnections(crystal, timestamp) {
        // Check for resonant connections with other crystals
        for (const [otherId, otherCrystal] of this.state.activeCrystals) {
            if (otherId === crystal.id) continue;
            
            const connectionStrength = this.calculateConnectionStrength(crystal, otherCrystal);
            if (connectionStrength > 0.7 && !crystal.connections.has(otherId)) {
                this.formConnection(crystal, otherCrystal, connectionStrength, timestamp);
            }
        }
    }

    calculateConnectionStrength(crystal1, crystal2) {
        // Calculate resonant connection strength
        const freqDiff = Math.abs(crystal1.resonance.frequency.value - crystal2.resonance.frequency.value);
        const harmonicConnection = this.checkHarmonicRelationship(
            crystal1.resonance.frequency.value,
            crystal2.resonance.frequency.value
        );
        
        const structureSimilarity = this.calculateStructureSimilarity(crystal1.structure, crystal2.structure);
        const phaseAlignment = Math.cos(crystal1.resonance.frequency.harmonics[0]?.phase || 0 - 
                                      crystal2.resonance.frequency.harmonics[0]?.phase || 0);
        
        return (harmonicConnection * 0.4 + structureSimilarity * 0.3 + (1 - freqDiff) * 0.2 + phaseAlignment * 0.1);
    }

    checkHarmonicRelationship(freq1, freq2) {
        const ratio = freq1 / freq2;
        const simpleRatios = [1/1, 2/1, 3/2, 4/3, 5/4];
        
        for (const simple of simpleRatios) {
            if (Math.abs(ratio - simple) < 0.1) {
                return 1 - (Math.abs(ratio - simple) / 0.1);
            }
        }
        
        return 0;
    }

    calculateStructureSimilarity(struct1, struct2) {
        const keys = ['symmetry', 'recursion', 'detail', 'harmony'];
        let similarity = 0;
        
        for (const key of keys) {
            similarity += 1 - Math.abs((struct1[key] || 0) - (struct2[key] || 0));
        }
        
        return similarity / keys.length;
    }

    formConnection(crystal1, crystal2, strength, timestamp) {
        const connectionId = `conn_${crystal1.id}_${crystal2.id}`;
        
        const connection = {
            id: connectionId,
            crystals: [crystal1.id, crystal2.id],
            strength,
            formed: timestamp,
            type: this.determineConnectionType(crystal1, crystal2),
            resonance: {
                frequency: (crystal1.resonance.frequency.value + crystal2.resonance.frequency.value) / 2,
                amplitude: Math.min(crystal1.resonance.amplitude, crystal2.resonance.amplitude)
            }
        };
        
        crystal1.connections.add(crystal2.id);
        crystal2.connections.add(crystal1.id);
        
        // Update crystal properties through connection
        this.updateThroughConnection(crystal1, crystal2, connection);
        
        return connection;
    }

    determineConnectionType(crystal1, crystal2) {
        const freqRatio = crystal1.resonance.frequency.value / crystal2.resonance.frequency.value;
        
        if (Math.abs(freqRatio - 1) < 0.05) return 'resonant';
        if (Math.abs(freqRatio - 2) < 0.1 || Math.abs(freqRatio - 0.5) < 0.05) return 'harmonic';
        if (this.calculateStructureSimilarity(crystal1.structure, crystal2.structure) > 0.8) return 'structural';
        
        return 'emergent';
    }

    updateThroughConnection(crystal1, crystal2, connection) {
        // Crystal influence each other through connection
        const influence = connection.strength * 0.1;
        
        // Exchange properties
        crystal1.properties.stability = (crystal1.properties.stability + crystal2.properties.stability * influence) / (1 + influence);
        crystal2.properties.stability = (crystal2.properties.stability + crystal1.properties.stability * influence) / (1 + influence);
        
        // Synchronize resonance
        crystal1.resonance.frequency.stability = Math.min(1, crystal1.resonance.frequency.stability + influence);
        crystal2.resonance.frequency.stability = Math.min(1, crystal2.resonance.frequency.stability + influence);
    }

    shouldDecay(crystal, timestamp) {
        const age = timestamp - crystal.growth.timestamp;
        
        // Natural decay after lifetime
        if (age > crystal.growth.lifetime) return true;
        
        // Decay if chaos is too low (no energy) or too high (destructive)
        if (this.state.chaosLevel < 0.2 || this.state.chaosLevel > 0.9) return true;
        
        // Decay if coherence drops too low
        if (this.state.coherence < 0.3) return true;
        
        // Random decay based on stability
        if (Math.random() > crystal.properties.stability * 0.99) return true;
        
        return false;
    }

    decayCrystal(id, crystal, timestamp) {
        // Gradual decay process
        crystal.growth.stage = 'decay';
        crystal.resonance.amplitude *= 0.9;
        crystal.resonance.damping = 0.8;
        
        // Remove if fully decayed
        if (crystal.resonance.amplitude < 0.01) {
            this.state.activeCrystals.delete(id);
            this.state.patternSeeds.delete(id);
        }
    }

    pruneCrystals() {
        // Remove weakest crystals
        const crystals = Array.from(this.state.activeCrystals.entries());
        crystals.sort((a, b) => a[1].properties.potential - b[1].properties.potential);
        
        const toRemove = crystals.slice(0, Math.max(0, crystals.length - this.config.maxCrystals));
        
        for (const [id] of toRemove) {
            this.state.activeCrystals.delete(id);
            this.state.patternSeeds.delete(id);
        }
    }

    calculateOverallProgress() {
        if (this.state.activeCrystals.size === 0) return 0;
        
        const crystals = Array.from(this.state.activeCrystals.values());
        const totalPotential = crystals.reduce((sum, c) => sum + c.properties.potential, 0);
        const avgPotential = totalPotential / crystals.size;
        
        const connectionDensity = crystals.reduce((sum, c) => sum + c.connections.size, 0) / crystals.size;
        
        return (avgPotential * 0.6 + this.state.coherence * 0.3 + connectionDensity * 0.1);
    }

    getDiagnostics() {
        return {
            state: {
                chaos: this.state.chaosLevel,
                coherence: this.state.coherence,
                progress: this.state.crystallizationProgress,
                activeCrystals: this.state.activeCrystals.size,
                patternSeeds: this.state.patternSeeds.size
            },
            crystals: Array.from(this.state.activeCrystals.values()).map(c => ({
                id: c.id,
                type: c.type,
                stage: c.growth.stage,
                progress: c.growth.progress,
                connections: c.connections.size,
                properties: c.properties
            })),
            history: {
                length: this.history.length,
                recent: this.history.slice(-5)
            }
        };
    }

    reset() {
        this.state = {
            chaosLevel: 0,
            coherence: 0,
            crystallizationProgress: 0,
            activeCrystals: new Map(),
            patternSeeds: new Set(),
            entropyBuffer: []
        };
        
        this.history = [];
        this.filters.noise.reset();
        this.filters.pattern.reset();
        this.filters.resonance.reset();
    }
}

// Filter implementations
class AdaptiveNoiseFilter {
    constructor() {
        this.buffer = [];
        this.window = 10;
        this.threshold = 0.1;
    }

    process(data) {
        this.buffer.push(data);
        if (this.buffer.length > this.window) {
            this.buffer.shift();
        }
        
        // Calculate moving average
        const mean = this.buffer.reduce((a, b) => a + (b.value || 0), 0) / this.buffer.length;
        const variance = this.buffer.reduce((a, b) => a + Math.pow((b.value || 0) - mean, 2), 0) / this.buffer.length;
        
        // Adaptive threshold
        const adaptiveThreshold = this.threshold + variance * 0.5;
        
        // Filter out noise
        if (Math.abs((data.value || 0) - mean) > adaptiveThreshold) {
            return { ...data, filtered: false, significance: 1 };
        } else {
            return { ...data, filtered: true, significance: 0.1 };
        }
    }

    reset() {
        this.buffer = [];
    }
}

class PatternEnhancer {
    constructor() {
        this.patterns = [];
        this.enhancementFactor = 1.5;
    }

    enhance(data) {
        // Enhance pattern features
        const enhanced = { ...data };
        
        if (data.patterns) {
            enhanced.patterns = data.patterns.map(p => ({
                ...p,
                strength: p.strength * this.enhancementFactor,
                clarity: Math.min(1, p.clarity * 1.2)
            }));
        }
        
        if (data.regularity) {
            enhanced.regularity = Math.min(1, data.regularity * 1.3);
        }
        
        return enhanced;
    }

    reset() {
        this.patterns = [];
    }
}

class ResonanceFilter {
    constructor() {
        this.resonanceFrequencies = [];
        this.amplification = 2.0;
    }

    apply(data) {
        const resonated = { ...data };
        
        // Amplify resonant frequencies
        if (data.frequencies) {
            resonated.frequencies = data.frequencies.map(f => ({
                ...f,
                amplitude: f.amplitude * this.amplification
            }));
        }
        
        // Add resonance field
        resonated.resonance = this.calculateResonanceField(data);
        
        return resonated;
    }

    calculateResonanceField(data) {
        // Simulate resonance field effect
        const baseFrequency = data.frequencies?.[0]?.value || 0.5;
        const amplitude = data.amplitude || 0.5;
        
        return {
            frequency: baseFrequency,
            amplitude: amplitude * 0.8,
            harmonics: this.generateHarmonics(baseFrequency, 3),
            coherence: data.coherence || 0.5
        };
    }

    generateHarmonics(baseFreq, count) {
        const harmonics = [];
        for (let i = 1; i <= count; i++) {
            harmonics.push(baseFreq * i);
        }
        return harmonics;
    }

    reset() {
        this.resonanceFrequencies = [];
    }
}

// Analyzer implementations
class ChaosAnalyzer {
    analyze(data) {
        if (!data || typeof data !== 'object') return 0;
        
        // Calculate chaos from various metrics
        const values = Object.values(data).filter(v => typeof v === 'number');
        if (values.length === 0) return 0;
        
        // Mean absolute deviation as chaos measure
        const mean = values.reduce((a, b) => a + b) / values.length;
        const mad = values.reduce((a, b) => a + Math.abs(b - mean), 0) / values.length;
        
        // Normalize to 0-1
        return Math.min(1, mad * 10);
    }
}

class CoherenceAnalyzer {
    analyze(data) {
        if (!data || typeof data !== 'object') return 0;
        
        // Calculate coherence from pattern strength and regularity
        let coherence = 0.5;
        
        if (data.patterns && Array.isArray(data.patterns)) {
            const patternStrength = data.patterns.reduce((sum, p) => sum + (p.strength || 0), 0) / data.patterns.length;
            coherence = patternStrength;
        }
        
        if (data.regularity !== undefined) {
            coherence = (coherence + data.regularity) / 2;
        }
        
        return coherence;
    }
}

class PatternRecognizer {
    recognize(data) {
        if (!data || typeof data !== 'object') return 0;
        
        // Simple pattern recognition
        const values = Object.values(data).filter(v => typeof v === 'number');
        if (values.length < 5) return 0;
        
        // Check for periodicity
        const autocorr = this.autocorrelation(values.slice(-20));
        const periodicity = Math.max(...autocorr.slice(1, 10));
        
        // Check for trends
        const trend = this.detectTrend(values.slice(-10));
        
        return (periodicity + trend.confidence) / 2;
    }

    extractPatterns(dataArray) {
        return dataArray.map((data, index) => ({
            index,
            type: this.classifyPattern(data),
            strength: this.calculatePatternStrength(data),
            complexity: this.calculateComplexity(data)
        }));
    }

    classifyPattern(data) {
        const values = Object.values(data).filter(v => typeof v === 'number');
        if (values.length < 3) return 'unknown';
        
        const mean = values.reduce((a, b) => a + b) / values.length;
        const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
        
        if (variance < 0.01) return 'constant';
        if (this.isPeriodic(values)) return 'periodic';
        if (this.isTrending(values)) return 'trending';
        if (variance > 0.1) return 'chaotic';
        
        return 'irregular';
    }

    calculatePatternStrength(data) {
        const values = Object.values(data).filter(v => typeof v === 'number');
        if (values.length < 3) return 0;
        
        const autocorr = this.autocorrelation(values);
        return Math.max(...autocorr.slice(1));
    }

    calculateComplexity(data) {
        const values = Object.values(data).filter(v => typeof v === 'number');
        if (values.length < 3) return 0;
        
        // Approximate Kolmogorov complexity via compression
        const str = values.map(v => v.toFixed(2)).join('');
        const compressed = this.compress(str);
        return 1 - (compressed.length / str.length);
    }

    calculateStability(dataArray) {
        if (dataArray.length < 5) return 0;
        
        const patterns = dataArray.map(d => this.classifyPattern(d));
        const changes = patterns.slice(1).filter((p, i) => p !== patterns[i]).length;
        
        return 1 - (changes / (patterns.length - 1));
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

    detectTrend(values) {
        if (values.length < 3) return { type: 'none', confidence: 0 };
        
        // Simple linear regression
        const n = values.length;
        let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
        
        for (let i = 0; i < n; i++) {
            sumX += i;
            sumY += values[i];
            sumXY += i * values[i];
            sumX2 += i * i;
        }
        
        const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
        const r = this.calculateCorrelation(values.map((v, i) => [i, v]));
        
        return {
            type: slope > 0.01 ? 'rising' : slope < -0.01 ? 'falling' : 'stable',
            confidence: Math.abs(r),
            slope
        };
    }

    calculateCorrelation(points) {
        const n = points.length;
        const x = points.map(p => p[0]);
        const y = points.map(p => p[1]);
        
        const meanX = x.reduce((a, b) => a + b) / n;
        const meanY = y.reduce((a, b) => a + b) / n;
        
        let numerator = 0, denomX = 0, denomY = 0;
        
        for (let i = 0; i < n; i++) {
            numerator += (x[i] - meanX) * (y[i] - meanY);
            denomX += Math.pow(x[i] - meanX, 2);
            denomY += Math.pow(y[i] - meanY, 2);
        }
        
        return numerator / Math.sqrt(denomX * denomY);
    }

    isPeriodic(values) {
        if (values.length < 4) return false;
        
        const autocorr = this.autocorrelation(values);
        const maxCorr = Math.max(...autocorr.slice(1, Math.floor(values.length / 2)));
        return maxCorr > 0.7;
    }

    isTrending(values) {
        const trend = this.detectTrend(values);
        return trend.confidence > 0.8;
    }

    compress(str) {
        // Simple run-length encoding for complexity estimation
        let compressed = '';
        let count = 1;
        let prev = str[0];
        
        for (let i = 1; i < str.length; i++) {
            if (str[i] === prev) {
                count++;
            } else {
                compressed += prev + (count > 1 ? count : '');
                prev = str[i];
                count = 1;
            }
        }
        
        compressed += prev + (count > 1 ? count : '');
        return compressed;
    }
}

export default CrystallizationEngine;