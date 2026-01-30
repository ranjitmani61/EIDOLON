// frontend/src/genesis-void/cognitive-engines/entropy-listener/ambient-audio-processor.js
// Ambient Audio Processor: Converts room acoustics to emotional entropy

class AmbientAudioProcessor {
    constructor() {
        this.version = '1.4.0';
        this.sampleRate = 44100;
        this.fftSize = 2048;
        this.bufferSize = 4096;
        
        this.audioContext = null;
        this.analyser = null;
        this.microphone = null;
        this.processor = null;
        
        this.frequencyData = null;
        this.timeDomainData = null;
        this.spectralEntropy = 0;
        this.temporalEntropy = 0;
        this.emotionalEntropy = 0;
        
        this.audioFeatures = {
            spectralCentroid: 0,
            spectralSpread: 0,
            spectralSkewness: 0,
            spectralKurtosis: 0,
            spectralRolloff: 0,
            spectralFlux: 0,
            zeroCrossingRate: 0,
            rms: 0,
            loudness: 0
        };
        
        this.emotionalStates = new Map();
        this.acousticEvents = [];
        this.roomSignature = null;
        
        this.initializeAudioProcessing();
    }
    
    async initializeAudioProcessing() {
        console.log('𓂀 Initializing Ambient Audio Processor');
        
        try {
            // Request microphone permission
            await this.requestMicrophonePermission();
            
            // Initialize audio context
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)({
                sampleRate: this.sampleRate,
                latencyHint: 'interactive'
            });
            
            // Create analyser
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = this.fftSize;
            this.analyser.smoothingTimeConstant = 0.8;
            
            // Create buffers
            this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
            this.timeDomainData = new Uint8Array(this.analyser.fftSize);
            
            // Create microphone stream
            await this.createMicrophoneStream();
            
            // Create audio processor
            this.createAudioProcessor();
            
            // Start processing
            this.startAudioProcessing();
            
            console.log('𓂀 Ambient Audio Processor Active - Listening to room acoustics');
            
        } catch (error) {
            console.error('Failed to initialize audio processor:', error);
            this.initializeFallbackMode();
        }
    }
    
    async requestMicrophonePermission() {
        // Request microphone permission with detailed explanation
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false,
                    channelCount: 1,
                    sampleRate: this.sampleRate
                }
            });
            
            // Stop stream immediately - we'll create our own
            stream.getTracks().forEach(track => track.stop());
            
            return true;
        } catch (error) {
            console.warn('Microphone permission denied:', error);
            throw error;
        }
    }
    
    async createMicrophoneStream() {
        // Create microphone stream with optimal settings
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
                channelCount: 1,
                sampleRate: this.sampleRate,
                latency: 0
            },
            video: false
        });
        
        this.microphone = this.audioContext.createMediaStreamSource(stream);
        this.microphone.connect(this.analyser);
        
        // Create gain node for level control
        this.gainNode = this.audioContext.createGain();
        this.gainNode.gain.value = 1.0;
        this.analyser.connect(this.gainNode);
        
        // Connect to destination (required for some browsers)
        this.gainNode.connect(this.audioContext.destination);
        
        return stream;
    }
    
    createAudioProcessor() {
        // Create script processor for custom audio analysis
        this.processor = this.audioContext.createScriptProcessor(
            this.bufferSize,
            1,
            1
        );
        
        this.processor.onaudioprocess = (event) => {
            this.processAudioBuffer(event);
        };
        
        this.analyser.connect(this.processor);
        this.processor.connect(this.audioContext.destination);
    }
    
    processAudioBuffer(event) {
        // Process audio buffer in real-time
        const inputBuffer = event.inputBuffer;
        const channelData = inputBuffer.getChannelData(0);
        
        // Update analyser data
        this.analyser.getByteFrequencyData(this.frequencyData);
        this.analyser.getByteTimeDomainData(this.timeDomainData);
        
        // Extract audio features
        this.extractAudioFeatures(channelData);
        
        // Calculate entropy measures
        this.calculateSpectralEntropy();
        this.calculateTemporalEntropy();
        this.calculateEmotionalEntropy();
        
        // Detect acoustic events
        this.detectAcousticEvents(channelData);
        
        // Analyze room acoustics
        this.analyzeRoomAcoustics();
        
        // Update emotional states
        this.updateEmotionalStates();
    }
    
    extractAudioFeatures(channelData) {
        // Extract comprehensive audio features
        const features = this.audioFeatures;
        
        // Convert frequency data to array
        const frequencies = Array.from(this.frequencyData);
        
        // Spectral centroid (brightness)
        let total = 0;
        let weightedSum = 0;
        
        for (let i = 0; i < frequencies.length; i++) {
            const magnitude = frequencies[i];
            total += magnitude;
            weightedSum += i * magnitude;
        }
        
        features.spectralCentroid = total > 0 ? weightedSum / total : 0;
        
        // Spectral spread (variance)
        let variance = 0;
        for (let i = 0; i < frequencies.length; i++) {
            const magnitude = frequencies[i];
            const diff = i - features.spectralCentroid;
            variance += magnitude * diff * diff;
        }
        
        features.spectralSpread = total > 0 ? Math.sqrt(variance / total) : 0;
        
        // Spectral skewness (asymmetry)
        let skewness = 0;
        for (let i = 0; i < frequencies.length; i++) {
            const magnitude = frequencies[i];
            const diff = i - features.spectralCentroid;
            skewness += magnitude * Math.pow(diff, 3);
        }
        
        features.spectralSkewness = total > 0 ? skewness / (total * Math.pow(features.spectralSpread, 3)) : 0;
        
        // Spectral kurtosis (peakedness)
        let kurtosis = 0;
        for (let i = 0; i < frequencies.length; i++) {
            const magnitude = frequencies[i];
            const diff = i - features.spectralCentroid;
            kurtosis += magnitude * Math.pow(diff, 4);
        }
        
        features.spectralKurtosis = total > 0 ? kurtosis / (total * Math.pow(features.spectralSpread, 4)) - 3 : 0;
        
        // Spectral rolloff (85th percentile)
        let rolloffSum = 0;
        const rolloffThreshold = total * 0.85;
        let rolloffIndex = 0;
        
        for (let i = 0; i < frequencies.length; i++) {
            rolloffSum += frequencies[i];
            if (rolloffSum >= rolloffThreshold) {
                rolloffIndex = i;
                break;
            }
        }
        
        features.spectralRolloff = rolloffIndex;
        
        // Spectral flux (change from previous frame)
        if (!this.previousFrequencies) {
            this.previousFrequencies = frequencies.slice();
        }
        
        let flux = 0;
        for (let i = 0; i < frequencies.length; i++) {
            const diff = frequencies[i] - this.previousFrequencies[i];
            flux += diff * diff;
        }
        
        features.spectralFlux = Math.sqrt(flux);
        this.previousFrequencies = frequencies.slice();
        
        // Zero crossing rate
        let zeroCrossings = 0;
        for (let i = 1; i < channelData.length; i++) {
            if ((channelData[i-1] >= 0 && channelData[i] < 0) || 
                (channelData[i-1] < 0 && channelData[i] >= 0)) {
                zeroCrossings++;
            }
        }
        
        features.zeroCrossingRate = zeroCrossings / channelData.length;
        
        // RMS and loudness
        let sumSquares = 0;
        for (let i = 0; i < channelData.length; i++) {
            sumSquares += channelData[i] * channelData[i];
        }
        
        features.rms = Math.sqrt(sumSquares / channelData.length);
        features.loudness = 20 * Math.log10(features.rms + 1e-10);
    }
    
    calculateSpectralEntropy() {
        // Calculate spectral entropy (Shannon entropy of frequency distribution)
        const frequencies = Array.from(this.frequencyData);
        const total = frequencies.reduce((sum, val) => sum + val, 0);
        
        if (total === 0) {
            this.spectralEntropy = 0;
            return;
        }
        
        let entropy = 0;
        for (const magnitude of frequencies) {
            if (magnitude > 0) {
                const probability = magnitude / total;
                entropy -= probability * Math.log2(probability);
            }
        }
        
        // Normalize by maximum entropy (log2(N))
        const maxEntropy = Math.log2(frequencies.length);
        this.spectralEntropy = entropy / maxEntropy;
    }
    
    calculateTemporalEntropy() {
        // Calculate temporal entropy from time domain data
        const timeData = Array.from(this.timeDomainData);
        
        // Bin the data into histogram
        const bins = 256;
        const histogram = new Array(bins).fill(0);
        
        for (const value of timeData) {
            const bin = Math.floor(value / 256 * bins);
            histogram[bin]++;
        }
        
        // Calculate entropy
        const total = timeData.length;
        let entropy = 0;
        
        for (const count of histogram) {
            if (count > 0) {
                const probability = count / total;
                entropy -= probability * Math.log2(probability);
            }
        }
        
        // Normalize
        const maxEntropy = Math.log2(bins);
        this.temporalEntropy = entropy / maxEntropy;
    }
    
    calculateEmotionalEntropy() {
        // Calculate emotional entropy from audio features
        const features = this.audioFeatures;
        
        // Map features to emotional dimensions
        const arousal = this.calculateArousal(features);
        const valence = this.calculateValence(features);
        const dominance = this.calculateDominance(features);
        
        // Calculate emotional entropy as unpredictability in emotion space
        const emotionalState = { arousal, valence, dominance };
        this.updateEmotionalHistory(emotionalState);
        
        // Calculate entropy from emotional state transitions
        if (this.emotionalHistory.length >= 10) {
            const transitions = this.analyzeEmotionalTransitions();
            this.emotionalEntropy = transitions.entropy;
        } else {
            this.emotionalEntropy = 0.5; // Default
        }
        
        // Store current emotional state
        this.currentEmotionalState = emotionalState;
    }
    
    calculateArousal(features) {
        // Calculate arousal (energy level) from audio features
        let arousal = 0;
        
        // Loudness contributes to arousal
        arousal += Math.min(1, (features.loudness + 60) / 60) * 0.3;
        
        // Spectral centroid (brightness) contributes
        arousal += Math.min(1, features.spectralCentroid / 128) * 0.3;
        
        // Spectral flux (activity) contributes
        arousal += Math.min(1, features.spectralFlux / 100) * 0.2;
        
        // RMS energy contributes
        arousal += Math.min(1, features.rms * 10) * 0.2;
        
        return Math.min(1, arousal);
    }
    
    calculateValence(features) {
        // Calculate valence (positive/negative emotion) from audio features
        let valence = 0.5; // Neutral baseline
        
        // Spectral centroid: brighter sounds more positive
        valence += (features.spectralCentroid / 128 - 0.5) * 0.3;
        
        // Spectral skewness: right-skewed more positive
        valence += Math.max(-0.2, Math.min(0.2, features.spectralSkewness)) * 0.2;
        
        // Zero crossing rate: more crossings more agitated (negative)
        valence -= features.zeroCrossingRate * 0.2;
        
        // Spectral flux: sudden changes more negative
        valence -= Math.min(0.2, features.spectralFlux / 200) * 0.2;
        
        return Math.max(0, Math.min(1, valence));
    }
    
    calculateDominance(features) {
        // Calculate dominance (control/power) from audio features
        let dominance = 0;
        
        // Low frequency content contributes to dominance
        let lowFreqEnergy = 0;
        for (let i = 0; i < 10; i++) {
            lowFreqEnergy += this.frequencyData[i];
        }
        
        dominance += Math.min(1, lowFreqEnergy / 1000) * 0.4;
        
        // RMS energy contributes
        dominance += Math.min(1, features.rms * 15) * 0.3;
        
        // Spectral spread contributes
        dominance += Math.min(1, features.spectralSpread / 64) * 0.3;
        
        return Math.min(1, dominance);
    }
    
    updateEmotionalHistory(state) {
        // Update emotional state history
        if (!this.emotionalHistory) {
            this.emotionalHistory = [];
        }
        
        this.emotionalHistory.push({
            ...state,
            timestamp: performance.now()
        });
        
        // Keep only recent history
        if (this.emotionalHistory.length > 100) {
            this.emotionalHistory.shift();
        }
    }
    
    analyzeEmotionalTransitions() {
        // Analyze emotional state transitions
        if (this.emotionalHistory.length < 2) {
            return { entropy: 0, patterns: [] };
        }
        
        // Quantize emotional states
        const quantizedStates = this.emotionalHistory.map(state => ({
            arousal: Math.floor(state.arousal * 4), // 0-3
            valence: Math.floor(state.valence * 4), // 0-3
            dominance: Math.floor(state.dominance * 4) // 0-3
        }));
        
        // Count transitions
        const transitionCounts = new Map();
        
        for (let i = 1; i < quantizedStates.length; i++) {
            const from = quantizedStates[i-1];
            const to = quantizedStates[i];
            
            const transitionKey = `${from.arousal},${from.valence},${from.dominance}-${to.arousal},${to.valence},${to.dominance}`;
            
            transitionCounts.set(
                transitionKey,
                (transitionCounts.get(transitionKey) || 0) + 1
            );
        }
        
        // Calculate entropy of transitions
        const totalTransitions = quantizedStates.length - 1;
        let entropy = 0;
        
        for (const count of transitionCounts.values()) {
            const probability = count / totalTransitions;
            entropy -= probability * Math.log2(probability);
        }
        
        // Normalize by maximum possible entropy
        const maxEntropy = Math.log2(transitionCounts.size || 1);
        const normalizedEntropy = maxEntropy > 0 ? entropy / maxEntropy : 0;
        
        // Detect patterns
        const patterns = this.detectEmotionalPatterns(quantizedStates);
        
        return {
            entropy: normalizedEntropy,
            patterns,
            transitionCount: totalTransitions,
            uniqueTransitions: transitionCounts.size
        };
    }
    
    detectEmotionalPatterns(states) {
        // Detect emotional patterns
        const patterns = [];
        
        // Check for oscillations
        const oscillationPattern = this.detectOscillationPattern(states);
        if (oscillationPattern) patterns.push(oscillationPattern);
        
        // Check for trends
        const trendPattern = this.detectTrendPattern(states);
        if (trendPattern) patterns.push(trendPattern);
        
        // Check for stability
        const stabilityPattern = this.detectStabilityPattern(states);
        if (stabilityPattern) patterns.push(stabilityPattern);
        
        return patterns;
    }
    
    detectAcousticEvents(channelData) {
        // Detect significant acoustic events
        const features = this.audioFeatures;
        
        // Check for sudden loudness increase
        if (!this.previousLoudness) {
            this.previousLoudness = features.loudness;
        }
        
        const loudnessChange = Math.abs(features.loudness - this.previousLoudness);
        
        if (loudnessChange > 20) { // 20dB change
            this.recordAcousticEvent('loudness_spike', {
                loudness: features.loudness,
                change: loudnessChange,
                timestamp: performance.now()
            });
        }
        
        this.previousLoudness = features.loudness;
        
        // Check for silence
        if (features.rms < 0.001) {
            if (!this.silenceStart) {
                this.silenceStart = performance.now();
            }
            
            const silenceDuration = performance.now() - this.silenceStart;
            if (silenceDuration > 1000) { // 1 second of silence
                this.recordAcousticEvent('silence', {
                    duration: silenceDuration,
                    timestamp: performance.now()
                });
            }
        } else {
            this.silenceStart = null;
        }
        
        // Check for tonal sounds
        const tonality = this.calculateTonality();
        if (tonality > 0.8) {
            this.recordAcousticEvent('tonal_sound', {
                tonality,
                frequency: this.estimateFundamentalFrequency(),
                timestamp: performance.now()
            });
        }
    }
    
    calculateTonality() {
        // Calculate tonality (harmonic content)
        const frequencies = Array.from(this.frequencyData);
        
        // Find peaks
        const peaks = [];
        for (let i = 1; i < frequencies.length - 1; i++) {
            if (frequencies[i] > frequencies[i-1] && frequencies[i] > frequencies[i+1]) {
                peaks.push({ index: i, magnitude: frequencies[i] });
            }
        }
        
        // Sort by magnitude
        peaks.sort((a, b) => b.magnitude - a.magnitude);
        
        // Check for harmonic relationships
        let harmonicScore = 0;
        if (peaks.length >= 2) {
            const fundamental = peaks[0].index;
            
            for (let i = 1; i < Math.min(5, peaks.length); i++) {
                const ratio = peaks[i].index / fundamental;
                const nearestInteger = Math.round(ratio);
                
                if (Math.abs(ratio - nearestInteger) < 0.1) {
                    harmonicScore += 0.2;
                }
            }
        }
        
        return Math.min(1, harmonicScore);
    }
    
    estimateFundamentalFrequency() {
        // Estimate fundamental frequency using autocorrelation
        const timeData = Array.from(this.timeDomainData).map(v => (v - 128) / 128);
        
        let maxCorrelation = 0;
        let fundamentalPeriod = 0;
        
        for (let lag = 10; lag < timeData.length / 2; lag++) {
            let correlation = 0;
            
            for (let i = 0; i < timeData.length - lag; i++) {
                correlation += timeData[i] * timeData[i + lag];
            }
            
            correlation /= (timeData.length - lag);
            
            if (correlation > maxCorrelation) {
                maxCorrelation = correlation;
                fundamentalPeriod = lag;
            }
        }
        
        if (fundamentalPeriod > 0) {
            return this.audioContext.sampleRate / fundamentalPeriod;
        }
        
        return 0;
    }
    
    recordAcousticEvent(type, data) {
        const event = {
            type,
            ...data,
            id: `audio_event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
        };
        
        this.acousticEvents.push(event);
        
        // Keep only recent events
        if (this.acousticEvents.length > 50) {
            this.acousticEvents.shift();
        }
        
        // Trigger event notification
        this.onAcousticEvent(event);
    }
    
    analyzeRoomAcoustics() {
        // Analyze room acoustics (reverberation, room modes)
        if (!this.roomSignature) {
            this.roomSignature = {
                reverberationTime: this.estimateReverberationTime(),
                roomModes: this.detectRoomModes(),
                backgroundNoise: this.measureBackgroundNoise(),
                lastUpdated: performance.now()
            };
        }
        
        // Update periodically
        if (performance.now() - this.roomSignature.lastUpdated > 10000) {
            this.roomSignature.reverberationTime = this.estimateReverberationTime();
            this.roomSignature.backgroundNoise = this.measureBackgroundNoise();
            this.roomSignature.lastUpdated = performance.now();
        }
    }
    
    estimateReverberationTime() {
        // Estimate RT60 (reverberation time) using decay analysis
        // Simplified: measure how long it takes for sound to decay 60dB
        const frequencies = Array.from(this.frequencyData);
        const currentLevel = Math.max(...frequencies);
        
        if (!this.previousMaxLevel) {
            this.previousMaxLevel = currentLevel;
            this.decayStartTime = null;
        }
        
        // Check for sound onset
        if (currentLevel > this.previousMaxLevel * 1.5) {
            this.decayStartTime = performance.now();
            this.decayStartLevel = currentLevel;
        }
        
        // Check for decay
        if (this.decayStartTime && currentLevel < this.decayStartLevel) {
            const decay = 20 * Math.log10(this.decayStartLevel / (currentLevel + 1));
            const elapsed = performance.now() - this.decayStartTime;
            
            if (decay >= 60) {
                const rt60 = elapsed * (60 / decay);
                this.decayStartTime = null;
                return rt60 / 1000; // Convert to seconds
            }
        }
        
        this.previousMaxLevel = currentLevel;
        return this.roomSignature?.reverberationTime || 0.5; // Default
    }
    
    updateEmotionalStates() {
        // Update emotional state classification
        const state = this.currentEmotionalState;
        if (!state) return;
        
        // Classify emotion based on arousal-valence space
        const emotion = this.classifyEmotion(state.arousal, state.valence);
        
        // Update emotional state map
        this.emotionalStates.set(emotion.name, {
            ...emotion,
            confidence: emotion.confidence,
            duration: (this.emotionalStates.get(emotion.name)?.duration || 0) + 16, // ms
            lastUpdated: performance.now()
        });
        
        // Clean up old states
        const now = performance.now();
        for (const [name, data] of this.emotionalStates.entries()) {
            if (now - data.lastUpdated > 5000) { // 5 seconds
                this.emotionalStates.delete(name);
            }
        }
    }
    
    classifyEmotion(arousal, valence) {
        // Classify emotion in arousal-valence space
        const emotions = [
            { name: 'excited', arousal: 0.75, valence: 0.75 },
            { name: 'happy', arousal: 0.5, valence: 0.75 },
            { name: 'relaxed', arousal: 0.25, valence: 0.75 },
            { name: 'calm', arousal: 0.25, valence: 0.5 },
            { name: 'bored', arousal: 0.25, valence: 0.25 },
            { name: 'sad', arousal: 0.5, valence: 0.25 },
            { name: 'stressed', arousal: 0.75, valence: 0.25 },
            { name: 'angry', arousal: 0.75, valence: 0.5 },
            { name: 'neutral', arousal: 0.5, valence: 0.5 }
        ];
        
        let bestMatch = emotions[0];
        let minDistance = Infinity;
        
        for (const emotion of emotions) {
            const distance = Math.sqrt(
                Math.pow(arousal - emotion.arousal, 2) +
                Math.pow(valence - emotion.valence, 2)
            );
            
            if (distance < minDistance) {
                minDistance = distance;
                bestMatch = emotion;
            }
        }
        
        // Confidence based on distance (inverse)
        const confidence = Math.max(0, 1 - minDistance * 2);
        
        return {
            name: bestMatch.name,
            confidence,
            arousal,
            valence
        };
    }
    
    startAudioProcessing() {
        // Start continuous audio processing
        this.processingInterval = setInterval(() => {
            // Update metrics
            this.updateAudioMetrics();
            
            // Detect long-term patterns
            this.detectLongTermPatterns();
        }, 1000); // Update every second
    }
    
    updateAudioMetrics() {
        // Update comprehensive audio metrics
        this.audioMetrics = {
            spectralEntropy: this.spectralEntropy,
            temporalEntropy: this.temporalEntropy,
            emotionalEntropy: this.emotionalEntropy,
            features: { ...this.audioFeatures },
            emotionalState: this.currentEmotionalState,
            dominantEmotion: this.getDominantEmotion(),
            roomSignature: this.roomSignature,
            recentEvents: this.acousticEvents.slice(-5)
        };
    }
    
    getDominantEmotion() {
        // Get dominant emotional state
        if (this.emotionalStates.size === 0) return null;
        
        let dominant = null;
        let maxDuration = 0;
        
        for (const [name, data] of this.emotionalStates.entries()) {
            if (data.duration > maxDuration) {
                maxDuration = data.duration;
                dominant = { name, ...data };
            }
        }
        
        return dominant;
    }
    
    getAudioData() {
        // Get current audio data for visualization
        return {
            frequencyData: Array.from(this.frequencyData),
            timeDomainData: Array.from(this.timeDomainData),
            features: this.audioFeatures,
            metrics: this.audioMetrics,
            emotionalStates: Array.from(this.emotionalStates.entries()),
            acousticEvents: this.acousticEvents
        };
    }
    
    cleanup() {
        // Clean up audio resources
        if (this.processingInterval) {
            clearInterval(this.processingInterval);
        }
        
        if (this.processor) {
            this.processor.disconnect();
            this.processor = null;
        }
        
        if (this.microphone) {
            this.microphone.disconnect();
            this.microphone = null;
        }
        
        if (this.audioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }
        
        console.log('Ambient Audio Processor cleaned up');
    }
}

// Export singleton
const ambientAudioProcessor = new AmbientAudioProcessor();
export { ambientAudioProcessor };