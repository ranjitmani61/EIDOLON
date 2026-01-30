// silence-pattern-analyzer.js
// Advanced silence and pause pattern detection for cognitive inference

class SilencePatternAnalyzer {
    constructor(config = {}) {
        this.config = {
            silenceThreshold: 0.01,          // RMS threshold for silence
            minSilenceDuration: 100,         // ms
            maxSilenceDuration: 5000,        // ms
            analysisWindow: 30000,           // 30-second window
            patternMemory: 100,              // Number of patterns to remember
            ...config
        };
        
        this.state = {
            isSilent: false,
            silenceStart: null,
            currentSilenceDuration: 0,
            speakingStart: null,
            currentSpeechDuration: 0,
            patterns: [],
            lastUpdate: Date.now()
        };
        
        this.statistics = {
            totalSilenceTime: 0,
            totalSpeechTime: 0,
            silenceCount: 0,
            speechCount: 0,
            avgSilenceLength: 0,
            avgSpeechLength: 0,
            silenceRatio: 0
        };
        
        this.patternTypes = {
            CONTEMPLATIVE: 'contemplative',      // Long, infrequent silences
            CONVERSATIONAL: 'conversational',    // Regular speech-silence alternation
            MONOLOGUE: 'monologue',              // Long speech, short silences
            HESITANT: 'hesitant',                // Frequent, irregular silences
            FLUID: 'fluid'                       // Smooth, rhythmic pattern
        };
        
        this.buffer = [];
        this.bufferSize = 1000;
        this.patternDetector = new PatternDetector();
    }

    analyzeAmplitude(amplitude, timestamp = Date.now()) {
        const isCurrentlySilent = amplitude < this.config.silenceThreshold;
        
        // Buffer for pattern analysis
        this.buffer.push({
            timestamp,
            amplitude,
            isSilent: isCurrentlySilent
        });
        
        if (this.buffer.length > this.bufferSize) {
            this.buffer.shift();
        }
        
        // State transition detection
        if (isCurrentlySilent !== this.state.isSilent) {
            this.handleStateTransition(isCurrentlySilent, timestamp);
        }
        
        // Update current durations
        if (isCurrentlySilent) {
            this.state.currentSilenceDuration = timestamp - this.state.silenceStart;
        } else {
            this.state.currentSpeechDuration = timestamp - this.state.speakingStart;
        }
        
        this.state.lastUpdate = timestamp;
        
        // Periodic analysis
        if (timestamp % 1000 < 16) { // ~60fps
            this.updateStatistics();
            this.detectPatterns();
        }
        
        return this.getCurrentAnalysis();
    }

    handleStateTransition(toSilent, timestamp) {
        if (toSilent) {
            // Speech -> Silence transition
            const speechDuration = this.state.speakingStart ? 
                timestamp - this.state.speakingStart : 0;
            
            if (speechDuration > 50) { // Ignore ultra-short speech
                this.recordSpeechSegment(speechDuration, timestamp);
            }
            
            this.state.silenceStart = timestamp;
            this.state.isSilent = true;
            this.state.currentSpeechDuration = 0;
        } else {
            // Silence -> Speech transition
            const silenceDuration = this.state.silenceStart ? 
                timestamp - this.state.silenceStart : 0;
            
            if (silenceDuration > this.config.minSilenceDuration) {
                this.recordSilenceSegment(silenceDuration, timestamp);
            }
            
            this.state.speakingStart = timestamp;
            this.state.isSilent = false;
            this.state.currentSilenceDuration = 0;
        }
    }

    recordSilenceSegment(duration, timestamp) {
        const segment = {
            type: 'silence',
            duration,
            start: timestamp - duration,
            end: timestamp,
            context: this.getContext()
        };
        
        this.state.patterns.push(segment);
        this.statistics.silenceCount++;
        this.statistics.totalSilenceTime += duration;
        
        // Trim old patterns
        const cutoff = timestamp - this.config.analysisWindow;
        this.state.patterns = this.state.patterns.filter(p => p.end > cutoff);
    }

    recordSpeechSegment(duration, timestamp) {
        const segment = {
            type: 'speech',
            duration,
            start: timestamp - duration,
            end: timestamp,
            amplitude: this.calculateAverageAmplitude(timestamp - duration, timestamp)
        };
        
        this.state.patterns.push(segment);
        this.statistics.speechCount++;
        this.statistics.totalSpeechTime += duration;
    }

    calculateAverageAmplitude(startTime, endTime) {
        const relevant = this.buffer.filter(
            entry => entry.timestamp >= startTime && entry.timestamp <= endTime
        );
        
        if (relevant.length === 0) return 0;
        
        return relevant.reduce((sum, entry) => sum + entry.amplitude, 0) / relevant.length;
    }

    updateStatistics() {
        const totalTime = this.statistics.totalSilenceTime + this.statistics.totalSpeechTime;
        
        if (totalTime > 0) {
            this.statistics.silenceRatio = this.statistics.totalSilenceTime / totalTime;
        }
        
        if (this.statistics.silenceCount > 0) {
            this.statistics.avgSilenceLength = 
                this.statistics.totalSilenceTime / this.statistics.silenceCount;
        }
        
        if (this.statistics.speechCount > 0) {
            this.statistics.avgSpeechLength = 
                this.statistics.totalSpeechTime / this.statistics.speechCount;
        }
    }

    detectPatterns() {
        const recentPatterns = this.state.patterns.slice(-20);
        
        if (recentPatterns.length < 5) return null;
        
        const patterns = {
            dominant: this.patternDetector.identifyDominantPattern(recentPatterns),
            transitions: this.analyzeTransitions(recentPatterns),
            rhythm: this.analyzeRhythm(recentPatterns),
            anomalies: this.detectAnomalies(recentPatterns)
        };
        
        return patterns;
    }

    analyzeTransitions(patterns) {
        const transitions = [];
        
        for (let i = 1; i < patterns.length; i++) {
            const prev = patterns[i - 1];
            const curr = patterns[i];
            
            if (prev.type !== curr.type) {
                const transition = {
                    from: prev.type,
                    to: curr.type,
                    pauseDuration: prev.type === 'speech' && curr.type === 'silence' ? 
                        curr.duration : 0,
                    gap: curr.start - prev.end
                };
                
                transitions.push(transition);
            }
        }
        
        return {
            count: transitions.length,
            averageGap: transitions.reduce((sum, t) => sum + t.gap, 0) / transitions.length || 0,
            hesitationScore: this.calculateHesitationScore(transitions),
            flowScore: this.calculateFlowScore(transitions)
        };
    }

    calculateHesitationScore(transitions) {
        // High hesitation = many short silences during speech
        const hesitationTransitions = transitions.filter(t => 
            t.from === 'speech' && t.to === 'silence' && t.pauseDuration < 500
        );
        
        return hesitationTransitions.length / transitions.length || 0;
    }

    calculateFlowScore(transitions) {
        // High flow = regular, predictable patterns
        const gaps = transitions.map(t => t.gap);
        if (gaps.length < 2) return 0;
        
        const mean = gaps.reduce((a, b) => a + b) / gaps.length;
        const variance = gaps.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / gaps.length;
        
        // Low variance = high flow
        return Math.max(0, 1 - (variance / 1000));
    }

    analyzeRhythm(patterns) {
        const silencePatterns = patterns.filter(p => p.type === 'silence');
        const speechPatterns = patterns.filter(p => p.type === 'speech');
        
        if (silencePatterns.length < 3 || speechPatterns.length < 3) {
            return { hasRhythm: false, period: 0, confidence: 0 };
        }
        
        const silenceIntervals = this.calculateIntervals(silencePatterns);
        const speechIntervals = this.calculateIntervals(speechPatterns);
        
        const silenceRegularity = this.calculateRegularity(silenceIntervals);
        const speechRegularity = this.calculateRegularity(speechIntervals);
        
        return {
            hasRhythm: (silenceRegularity + speechRegularity) / 2 > 0.7,
            period: (this.calculateAverage(silenceIntervals) + 
                    this.calculateAverage(speechIntervals)) / 2,
            confidence: (silenceRegularity + speechRegularity) / 2,
            crossCorrelation: this.calculateCrossCorrelation(silencePatterns, speechPatterns)
        };
    }

    calculateIntervals(patterns) {
        const intervals = [];
        for (let i = 1; i < patterns.length; i++) {
            intervals.push(patterns[i].start - patterns[i - 1].start);
        }
        return intervals;
    }

    calculateRegularity(intervals) {
        if (intervals.length < 2) return 0;
        
        const mean = intervals.reduce((a, b) => a + b) / intervals.length;
        const variance = intervals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / intervals.length;
        
        // Convert to regularity score (0-1)
        return Math.exp(-variance / (mean * mean));
    }

    calculateAverage(arr) {
        return arr.reduce((a, b) => a + b, 0) / arr.length;
    }

    calculateCrossCorrelation(silencePatterns, speechPatterns) {
        // Simple cross-correlation between silence and speech patterns
        const minLength = Math.min(silencePatterns.length, speechPatterns.length);
        let correlation = 0;
        
        for (let i = 0; i < minLength; i++) {
            const silence = silencePatterns[i];
            const speech = speechPatterns[i];
            
            // Negative correlation expected: longer silence = shorter speech and vice versa
            correlation += (silence.duration - this.statistics.avgSilenceLength) * 
                          (speech.duration - this.statistics.avgSpeechLength);
        }
        
        return correlation / minLength;
    }

    detectAnomalies(patterns) {
        const anomalies = [];
        const recentDuration = patterns.slice(-10).map(p => p.duration);
        const mean = this.calculateAverage(recentDuration);
        const std = this.calculateStdDev(recentDuration);
        
        for (const pattern of patterns.slice(-5)) {
            const zScore = Math.abs((pattern.duration - mean) / std);
            
            if (zScore > 2) { // More than 2 standard deviations
                anomalies.push({
                    pattern,
                    zScore,
                    type: pattern.duration > mean ? 'prolonged' : 'brief',
                    significance: Math.min(1, zScore / 5)
                });
            }
        }
        
        return anomalies;
    }

    calculateStdDev(arr) {
        const mean = this.calculateAverage(arr);
        const variance = arr.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / arr.length;
        return Math.sqrt(variance);
    }

    getContext() {
        return {
            currentState: this.state.isSilent ? 'silent' : 'speaking',
            currentDuration: this.state.isSilent ? 
                this.state.currentSilenceDuration : this.state.currentSpeechDuration,
            statistics: { ...this.statistics },
            bufferSize: this.buffer.length
        };
    }

    getCurrentAnalysis() {
        return {
            isSilent: this.state.isSilent,
            currentDuration: this.state.isSilent ? 
                this.state.currentSilenceDuration : this.state.currentSpeechDuration,
            statistics: { ...this.statistics },
            patterns: this.detectPatterns(),
            cognitiveInference: this.inferCognitiveState()
        };
    }

    inferCognitiveState() {
        const patterns = this.detectPatterns();
        
        if (!patterns) return { confidence: 0 };
        
        const inference = {
            confidence: 0,
            states: []
        };
        
        // Contemplative: Long silences, few transitions
        if (this.statistics.avgSilenceLength > 2000 && 
            this.statistics.silenceRatio > 0.7) {
            inference.states.push({
                type: 'contemplative',
                confidence: Math.min(1, this.statistics.avgSilenceLength / 5000)
            });
        }
        
        // Hesitant: Many short silences
        const hesitationScore = patterns.transitions?.hesitationScore || 0;
        if (hesitationScore > 0.3) {
            inference.states.push({
                type: 'hesitant',
                confidence: hesitationScore
            });
        }
        
        // Fluid: Regular rhythm, high flow
        if (patterns.rhythm?.hasRhythm && patterns.transitions?.flowScore > 0.8) {
            inference.states.push({
                type: 'fluid',
                confidence: patterns.rhythm.confidence * patterns.transitions.flowScore
            });
        }
        
        // Conversational: Balanced pattern
        if (this.statistics.silenceRatio > 0.3 && 
            this.statistics.silenceRatio < 0.7 &&
            patterns.transitions?.count > 5) {
            inference.states.push({
                type: 'conversational',
                confidence: 0.7
            });
        }
        
        if (inference.states.length > 0) {
            inference.confidence = Math.max(...inference.states.map(s => s.confidence));
            inference.dominant = inference.states.reduce((prev, current) => 
                prev.confidence > current.confidence ? prev : current
            );
        }
        
        return inference;
    }

    reset() {
        this.state = {
            isSilent: false,
            silenceStart: null,
            currentSilenceDuration: 0,
            speakingStart: null,
            currentSpeechDuration: 0,
            patterns: [],
            lastUpdate: Date.now()
        };
        
        this.statistics = {
            totalSilenceTime: 0,
            totalSpeechTime: 0,
            silenceCount: 0,
            speechCount: 0,
            avgSilenceLength: 0,
            avgSpeechLength: 0,
            silenceRatio: 0
        };
        
        this.buffer = [];
    }
}

// Helper class for pattern detection
class PatternDetector {
    identifyDominantPattern(patterns) {
        const analysis = {
            silenceDurations: patterns.filter(p => p.type === 'silence').map(p => p.duration),
            speechDurations: patterns.filter(p => p.type === 'speech').map(p => p.duration),
            transitions: patterns.length > 0 ? patterns.length - 1 : 0
        };
        
        const silenceAvg = analysis.silenceDurations.length > 0 ? 
            analysis.silenceDurations.reduce((a, b) => a + b, 0) / analysis.silenceDurations.length : 0;
        const speechAvg = analysis.speechDurations.length > 0 ? 
            analysis.speechDurations.reduce((a, b) => a + b, 0) / analysis.speechDurations.length : 0;
        
        const silenceRatio = silenceAvg / (silenceAvg + speechAvg) || 0;
        
        if (silenceRatio > 0.8 && silenceAvg > 2000) {
            return { type: 'CONTEMPLATIVE', confidence: silenceRatio };
        } else if (analysis.transitions > 10 && silenceAvg < 500) {
            return { type: 'CONVERSATIONAL', confidence: 0.8 };
        } else if (speechAvg > 3000 && silenceAvg < 300) {
            return { type: 'MONOLOGUE', confidence: Math.min(1, speechAvg / 5000) };
        } else if (analysis.transitions > 15 && silenceAvg > 100 && silenceAvg < 800) {
            return { type: 'HESITANT', confidence: 0.7 };
        } else {
            return { type: 'FLUID', confidence: 0.6 };
        }
    }
}

export default SilencePatternAnalyzer;