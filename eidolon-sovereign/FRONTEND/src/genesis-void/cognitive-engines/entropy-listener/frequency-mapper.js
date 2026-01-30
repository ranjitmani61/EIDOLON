// frequency-mapper.js
// Real-time audio frequency analysis for cognitive state mapping

class FrequencyMapper {
    constructor(options = {}) {
        this.audioContext = null;
        this.analyser = null;
        this.microphone = null;
        this.scriptProcessor = null;
        this.isListening = false;
        
        this.config = {
            fftSize: 2048,
            smoothingTimeConstant: 0.8,
            minDecibels: -90,
            maxDecibels: -10,
            ...options
        };
        
        this.frequencyBands = {
            delta: [0.5, 4],     // Deep sleep, unconscious
            theta: [4, 8],       // Meditation, creativity
            alpha: [8, 12],      // Relaxed focus
            beta: [12, 30],      // Active thinking
            gamma: [30, 100]     // High-level processing
        };
        
        this.cognitiveState = {
            focus: 0,
            relaxation: 0,
            creativity: 0,
            agitation: 0,
            engagement: 0
        };
        
        this.bufferSize = 1024;
        this.frequencyBuffer = new Float32Array(this.bufferSize);
        this.history = [];
        this.maxHistory = 1000;
    }

    async initialize() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false
                }
            });
            
            this.microphone = this.audioContext.createMediaStreamSource(stream);
            this.analyser = this.audioContext.createAnalyser();
            
            this.analyser.fftSize = this.config.fftSize;
            this.analyser.smoothingTimeConstant = this.config.smoothingTimeConstant;
            this.analyser.minDecibels = this.config.minDecibels;
            this.analyser.maxDecibels = this.config.maxDecibels;
            
            this.scriptProcessor = this.audioContext.createScriptProcessor(2048, 1, 1);
            
            this.microphone.connect(this.analyser);
            this.analyser.connect(this.scriptProcessor);
            this.scriptProcessor.connect(this.audioContext.destination);
            
            this.scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
                this.processAudio(audioProcessingEvent);
            };
            
            this.isListening = true;
            return true;
        } catch (error) {
            console.error('FrequencyMapper initialization failed:', error);
            return false;
        }
    }

    processAudio(audioProcessingEvent) {
        const inputBuffer = audioProcessingEvent.inputBuffer;
        const inputData = inputBuffer.getChannelData(0);
        const frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
        
        this.analyser.getByteFrequencyData(frequencyData);
        
        // Update frequency buffer (sliding window)
        this.frequencyBuffer.copyWithin(0, 1);
        this.frequencyBuffer[this.bufferSize - 1] = this.calculateRMS(inputData);
        
        // Analyze frequency bands
        this.analyzeBands(frequencyData);
        
        // Calculate cognitive metrics
        this.updateCognitiveState(frequencyData);
        
        // Store in history
        this.history.push({
            timestamp: Date.now(),
            frequencies: [...frequencyData],
            state: { ...this.cognitiveState }
        });
        
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
    }

    calculateRMS(data) {
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
            sum += data[i] * data[i];
        }
        return Math.sqrt(sum / data.length);
    }

    analyzeBands(frequencyData) {
        const sampleRate = this.audioContext.sampleRate;
        const binSize = sampleRate / this.analyser.fftSize;
        
        Object.keys(this.frequencyBands).forEach(band => {
            const [low, high] = this.frequencyBands[band];
            const startBin = Math.floor(low / binSize);
            const endBin = Math.floor(high / binSize);
            
            let bandSum = 0;
            for (let i = startBin; i <= endBin && i < frequencyData.length; i++) {
                bandSum += frequencyData[i];
            }
            
            this.frequencyBands[band].power = bandSum / (endBin - startBin + 1);
        });
    }

    updateCognitiveState(frequencyData) {
        const totalPower = frequencyData.reduce((sum, val) => sum + val, 0);
        const avgPower = totalPower / frequencyData.length;
        
        // Focus: Beta band dominance
        const betaPower = this.frequencyBands.beta.power || 0;
        this.cognitiveState.focus = this.normalize(betaPower, 0, 255);
        
        // Relaxation: Alpha/Theta balance
        const alphaPower = this.frequencyBands.alpha.power || 0;
        const thetaPower = this.frequencyBands.theta.power || 0;
        this.cognitiveState.relaxation = this.normalize(
            (alphaPower + thetaPower) / 2, 0, 255
        );
        
        // Creativity: Theta dominance with Gamma presence
        const gammaPower = this.frequencyBands.gamma.power || 0;
        this.cognitiveState.creativity = this.normalize(
            thetaPower * 0.7 + gammaPower * 0.3, 0, 255
        );
        
        // Agitation: High frequency variance
        const variance = this.calculateVariance(frequencyData);
        this.cognitiveState.agitation = this.normalize(variance, 0, 10000);
        
        // Overall engagement
        this.cognitiveState.engagement = this.normalize(avgPower, 0, 255);
    }

    calculateVariance(data) {
        const mean = data.reduce((sum, val) => sum + val, 0) / data.length;
        const variance = data.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / data.length;
        return variance;
    }

    normalize(value, min, max) {
        return Math.min(1, Math.max(0, (value - min) / (max - min)));
    }

    getState() {
        return {
            ...this.cognitiveState,
            bands: { ...this.frequencyBands },
            entropy: this.calculateEntropy()
        };
    }

    calculateEntropy() {
        if (this.frequencyBuffer.length === 0) return 0;
        
        const frequencies = Array.from(this.frequencyBuffer);
        const unique = [...new Set(frequencies.map(f => Math.round(f * 100)))];
        const probabilities = unique.map(val => {
            return frequencies.filter(f => Math.round(f * 100) === val).length / frequencies.length;
        });
        
        return -probabilities.reduce((sum, p) => sum + (p > 0 ? p * Math.log2(p) : 0), 0);
    }

    getPatterns() {
        if (this.history.length < 10) return null;
        
        const recentStates = this.history.slice(-50);
        const patterns = {
            rhythmic: this.detectRhythmicPatterns(recentStates),
            chaotic: this.detectChaoticPatterns(recentStates),
            silent: this.detectSilentPeriods(recentStates),
            resonant: this.detectResonance(recentStates)
        };
        
        return patterns;
    }

    detectRhythmicPatterns(states) {
        const focusValues = states.map(s => s.state.focus);
        const autocorrelation = this.calculateAutocorrelation(focusValues);
        
        let maxCorrelation = 0;
        let period = 0;
        for (let lag = 5; lag < autocorrelation.length; lag++) {
            if (autocorrelation[lag] > maxCorrelation) {
                maxCorrelation = autocorrelation[lag];
                period = lag;
            }
        }
        
        return {
            hasRhythm: maxCorrelation > 0.7,
            period: period,
            strength: maxCorrelation
        };
    }

    calculateAutocorrelation(data) {
        const n = data.length;
        const mean = data.reduce((a, b) => a + b) / n;
        const variance = data.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
        
        const acf = new Array(n).fill(0);
        for (let lag = 0; lag < n; lag++) {
            let sum = 0;
            for (let i = 0; i < n - lag; i++) {
                sum += (data[i] - mean) * (data[i + lag] - mean);
            }
            acf[lag] = sum / ((n - lag) * variance);
        }
        
        return acf;
    }

    stop() {
        if (this.scriptProcessor) {
            this.scriptProcessor.disconnect();
            this.scriptProcessor.onaudioprocess = null;
        }
        if (this.microphone) {
            this.microphone.disconnect();
        }
        if (this.audioContext) {
            this.audioContext.close();
        }
        this.isListening = false;
    }
}

export default FrequencyMapper;