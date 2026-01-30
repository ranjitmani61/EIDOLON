/**
 * EIDOLON Microphone Processor
 * Version: 2.5.1
 * 
 * Real-time audio analysis for breath patterns, vocal biomarkers,
 * and ambient sound processing with Web Audio API
 */

class MicrophoneProcessor {
  constructor(options = {}) {
    // Configuration with defaults
    this.config = {
      audio: {
        sampleRate: 44100,
        bufferSize: 2048,
        numChannels: 1,
        noiseThreshold: 0.01,
        silenceThreshold: 0.001,
        minDecibels: -100,
        maxDecibels: -30
      },
      analysis: {
        breathDetection: {
          enable: true,
          minFrequency: 0.1,
          maxFrequency: 2.0,
          minAmplitude: 0.05
        },
        vocalBiomarkers: {
          enable: true,
          pitchRange: { min: 85, max: 255 }, // Hz
          jitterThreshold: 0.03,
          shimmerThreshold: 0.15,
          hnrThreshold: 10 // dB
        },
        emotionFromVoice: {
          enable: true,
          features: ['pitch', 'intensity', 'spectrum', 'rate'],
          modelUpdateInterval: 5000
        },
        ambientAnalysis: {
          enable: true,
          classifySounds: true,
          noiseProfiling: true,
          environmentTypes: ['silent', 'office', 'street', 'nature', 'crowd']
        }
      },
      performance: {
        useWorkers: true,
        realTimePriority: true,
        fftSize: 2048,
        smoothingTimeConstant: 0.8
      },
      privacy: {
        localProcessing: true,
        voiceActivityDetection: true,
        speechToText: false,
        storeAudio: false,
        encryptStream: true
      },
      ...options
    };

    // State management
    this.state = {
      isInitialized: false,
      isRecording: false,
      isAnalyzing: false,
      hasPermission: false,
      audioContext: null,
      analyserNode: null,
      sourceNode: null,
      stream: null,
      microphone: null,
      lastUpdate: 0,
      metrics: {
        volume: 0,
        pitch: 0,
        clarity: 0,
        speechPresence: 0,
        emotionalArousal: 0,
        emotionalValence: 0,
        cognitiveLoad: 0,
        breathRate: 12,
        heartRate: 72,
        confidence: 0
      },
      buffers: {
        timeDomain: new Float32Array(this.config.audio.bufferSize),
        frequency: new Float32Array(this.config.analysis.performance.fftSize / 2),
        history: []
      },
      history: {
        volume: new Array(100).fill(0),
        pitch: new Array(100).fill(0),
        events: []
      },
      errors: []
    };

    // Audio processing components
    this.processors = {
      volume: null,
      pitch: null,
      mfcc: null,
      spectral: null,
      temporal: null
    };

    // Workers for heavy computation
    this.workers = {
      fft: null,
      featureExtraction: null,
      emotion: null
    };

    // Feature buffers
    this.features = {
      mfcc: new Array(13).fill(0),
      spectralCentroid: 0,
      spectralRolloff: 0,
      spectralFlux: 0,
      zeroCrossingRate: 0,
      rms: 0,
      peak: 0
    };

    // Event system
    this.events = new EventTarget();
    
    // Initialize
    this.init();
  }

  /**
   * Initialize audio system
   */
  async init() {
    try {
      console.log('[Eidolon Audio] Initializing...');
      
      // Check browser support
      if (!this.checkSupport()) {
        throw new Error('Web Audio API not supported');
      }
      
      // Create audio context
      this.state.audioContext = new (window.AudioContext || window.webkitAudioContext)({
        sampleRate: this.config.audio.sampleRate,
        latencyHint: 'interactive'
      });
      
      // Resume context if suspended
      if (this.state.audioContext.state === 'suspended') {
        await this.state.audioContext.resume();
      }
      
      // Create analyser node
      this.state.analyserNode = this.state.audioContext.createAnalyser();
      this.state.analyserNode.fftSize = this.config.performance.fftSize;
      this.state.analyserNode.smoothingTimeConstant = this.config.performance.smoothingTimeConstant;
      this.state.analyserNode.minDecibels = this.config.audio.minDecibels;
      this.state.analyserNode.maxDecibels = this.config.audio.maxDecibels;
      
      // Initialize processors
      await this.initProcessors();
      
      // Setup workers if enabled
      if (this.config.performance.useWorkers) {
        await this.initWorkers();
      }
      
      this.state.isInitialized = true;
      console.log('[Eidolon Audio] Initialized successfully');
      this.emit('initialized');
      
    } catch (error) {
      console.error('[Eidolon Audio] Initialization failed:', error);
      this.state.errors.push({ type: 'init', error: error.message, timestamp: Date.now() });
      this.emit('error', { type: 'init', error: error.message });
      throw error;
    }
  }

  /**
   * Request microphone permission and start processing
   */
  async start() {
    if (!this.state.isInitialized) {
      throw new Error('Processor not initialized');
    }
    
    if (this.state.isRecording) {
      console.warn('[Eidolon Audio] Already recording');
      return;
    }
    
    try {
      console.log('[Eidolon Audio] Requesting microphone access...');
      
      // Request microphone with constraints
      const constraints = {
        audio: {
          sampleRate: { ideal: this.config.audio.sampleRate },
          channelCount: { ideal: this.config.audio.numChannels },
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          latency: { ideal: 0.01 }
        }
      };
      
      this.state.stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.state.hasPermission = true;
      
      // Create source node
      this.state.sourceNode = this.state.audioContext.createMediaStreamSource(this.state.stream);
      
      // Connect to analyser
      this.state.sourceNode.connect(this.state.analyserNode);
      
      // Start processing loop
      this.state.isRecording = true;
      this.startAnalysisLoop();
      
      console.log('[Eidolon Audio] Recording started');
      this.emit('recordingStarted', {
        sampleRate: this.state.audioContext.sampleRate,
        constraints: this.state.stream.getAudioTracks()[0].getSettings()
      });
      
    } catch (error) {
      console.error('[Eidolon Audio] Failed to start recording:', error);
      this.state.errors.push({ type: 'permission', error: error.message, timestamp: Date.now() });
      this.emit('error', { type: 'permission', error: error.message });
      
      // Try fallback constraints
      if (error.name === 'OverconstrainedError') {
        console.log('[Eidolon Audio] Trying fallback constraints...');
        return this.startWithFallback();
      }
      
      throw error;
    }
  }

  /**
   * Start with fallback constraints
   */
  async startWithFallback() {
    try {
      const fallbackConstraints = {
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      };
      
      this.state.stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
      this.state.sourceNode = this.state.audioContext.createMediaStreamSource(this.state.stream);
      this.state.sourceNode.connect(this.state.analyserNode);
      this.state.isRecording = true;
      this.startAnalysisLoop();
      
      this.emit('recordingStarted', { usingFallback: true });
      
    } catch (fallbackError) {
      console.error('[Eidolon Audio] Fallback also failed:', fallbackError);
      throw fallbackError;
    }
  }

  /**
   * Main analysis loop
   */
  startAnalysisLoop() {
    const process = () => {
      if (!this.state.isRecording) return;
      
      const frameStart = performance.now();
      
      try {
        // Get fresh audio data
        this.updateAudioBuffers();
        
        // Extract features
        this.extractFeatures();
        
        // Analyze features
        this.analyzeFeatures();
        
        // Update metrics
        this.updateMetrics();
        
        // Detect events
        this.detectEvents();
        
        // Emit metrics
        this.emitMetrics();
        
        // Performance monitoring
        const processingTime = performance.now() - frameStart;
        this.monitorPerformance(processingTime);
        
        // Schedule next frame
        const targetInterval = 1000 / 30; // 30Hz
        const delay = Math.max(0, targetInterval - processingTime);
        
        setTimeout(() => requestAnimationFrame(process), delay);
        
      } catch (error) {
        console.error('[Eidolon Audio] Processing error:', error);
        this.state.errors.push({ type: 'processing', error: error.message, timestamp: Date.now() });
        
        // Exponential backoff on repeated errors
        if (this.state.errors.length > 10) {
          this.stop();
          this.emit('error', { type: 'fatal', error: 'Too many processing errors' });
        }
      }
    };
    
    // Start loop
    requestAnimationFrame(process);
  }

  /**
   * Update audio buffers from analyser
   */
  updateAudioBuffers() {
    if (!this.state.analyserNode) return;
    
    // Get time domain data
    this.state.analyserNode.getFloatTimeDomainData(this.state.buffers.timeDomain);
    
    // Get frequency data
    this.state.analyserNode.getFloatFrequencyData(this.state.buffers.frequency);
    
    // Convert frequency data to linear scale
    const linearFrequency = new Float32Array(this.state.buffers.frequency.length);
    for (let i = 0; i < this.state.buffers.frequency.length; i++) {
      linearFrequency[i] = Math.pow(10, this.state.buffers.frequency[i] / 20);
    }
    
    // Update history
    this.state.buffers.history.push({
      timeDomain: this.state.buffers.timeDomain.slice(),
      frequency: linearFrequency.slice(),
      timestamp: Date.now()
    });
    
    // Keep only recent history
    if (this.state.buffers.history.length > 100) {
      this.state.buffers.history.shift();
    }
  }

  /**
   * Extract audio features
   */
  extractFeatures() {
    const buffer = this.state.buffers.timeDomain;
    
    // Basic features
    this.features.rms = this.calculateRMS(buffer);
    this.features.peak = this.calculatePeak(buffer);
    this.features.zeroCrossingRate = this.calculateZeroCrossingRate(buffer);
    
    // Spectral features if we have frequency data
    if (this.state.buffers.frequency.length > 0) {
      const linearFreq = new Float32Array(this.state.buffers.frequency.length);
      for (let i = 0; i < this.state.buffers.frequency.length; i++) {
        linearFreq[i] = Math.pow(10, this.state.buffers.frequency[i] / 20);
      }
      
      this.features.spectralCentroid = this.calculateSpectralCentroid(linearFreq);
      this.features.spectralRolloff = this.calculateSpectralRolloff(linearFreq, 0.85);
      this.features.spectralFlux = this.calculateSpectralFlux(linearFreq);
    }
    
    // MFCC features (simplified)
    this.features.mfcc = this.calculateMFCC(buffer);
  }

  /**
   * Analyze extracted features
   */
  analyzeFeatures() {
    const now = Date.now();
    
    // Voice activity detection
    const isSpeech = this.detectVoiceActivity();
    
    // Pitch detection
    if (isSpeech && this.config.analysis.vocalBiomarkers.enable) {
      this.state.metrics.pitch = this.estimatePitch();
    }
    
    // Breath detection
    if (this.config.analysis.breathDetection.enable) {
      this.detectBreathPatterns();
    }
    
    // Emotion from voice
    if (this.config.analysis.emotionFromVoice.enable && isSpeech) {
      this.estimateEmotionFromVoice();
    }
    
    // Ambient analysis
    if (this.config.analysis.ambientAnalysis.enable) {
      this.analyzeAmbientSound();
    }
    
    // Update confidence
    this.state.metrics.confidence = this.calculateConfidence();
    
    this.state.lastUpdate = now;
  }

  /**
   * Update metrics with smoothing
   */
  updateMetrics() {
    const smooth = (current, target, alpha = 0.3) => {
      return alpha * target + (1 - alpha) * current;
    };
    
    // Volume metrics
    this.state.metrics.volume = smooth(
      this.state.metrics.volume,
      Math.min(1, this.features.rms * 10)
    );
    
    // Update history
    this.state.history.volume.shift();
    this.state.history.volume.push(this.state.metrics.volume);
    
    this.state.history.pitch.shift();
    this.state.history.pitch.push(this.state.metrics.pitch);
  }

  /**
   * Detect significant audio events
   */
  detectEvents() {
    const volume = this.state.metrics.volume;
    const volumeHistory = this.state.history.volume.slice(-5);
    const volumeAvg = volumeHistory.reduce((a, b) => a + b) / volumeHistory.length;
    
    // Detect sudden volume changes
    if (Math.abs(volume - volumeAvg) > 0.3) {
      this.state.history.events.push({
        type: volume > volumeAvg ? 'volume_spike' : 'volume_drop',
        magnitude: Math.abs(volume - volumeAvg),
        timestamp: Date.now()
      });
      
      // Keep only recent events
      if (this.state.history.events.length > 50) {
        this.state.history.events.shift();
      }
      
      this.emit('audioEvent', {
        type: volume > volumeAvg ? 'volume_spike' : 'volume_drop',
        magnitude: Math.abs(volume - volumeAvg)
      });
    }
    
    // Detect speech onset
    if (this.detectSpeechOnset()) {
      this.emit('speechOnset', {
        confidence: this.state.metrics.speechPresence,
        pitch: this.state.metrics.pitch
      });
    }
    
    // Detect breath
    if (this.detectBreathEvent()) {
      this.emit('breathDetected', {
        rate: this.state.metrics.breathRate,
        depth: this.features.rms
      });
    }
  }

  /**
   * Emit metrics to listeners
   */
  emitMetrics() {
    this.emit('metrics', {
      ...this.state.metrics,
      features: { ...this.features },
      timestamp: Date.now(),
      bufferSize: this.state.buffers.timeDomain.length
    });
  }

  /**
   * Stop recording and cleanup
   */
  stop() {
    if (!this.state.isRecording) return;
    
    console.log('[Eidolon Audio] Stopping...');
    
    // Stop stream tracks
    if (this.state.stream) {
      this.state.stream.getTracks().forEach(track => {
        track.stop();
        track.enabled = false;
      });
      this.state.stream = null;
    }
    
    // Disconnect nodes
    if (this.state.sourceNode) {
      this.state.sourceNode.disconnect();
      this.state.sourceNode = null;
    }
    
    // Clear analyser
    if (this.state.analyserNode) {
      this.state.analyserNode.disconnect();
    }
    
    // Update state
    this.state.isRecording = false;
    this.state.isAnalyzing = false;
    
    // Terminate workers
    this.terminateWorkers();
    
    console.log('[Eidolon Audio] Stopped');
    this.emit('recordingStopped');
  }

  /**
   * Audio processing algorithms
   */
  
  calculateRMS(buffer) {
    let sum = 0;
    for (let i = 0; i < buffer.length; i++) {
      sum += buffer[i] * buffer[i];
    }
    return Math.sqrt(sum / buffer.length);
  }

  calculatePeak(buffer) {
    let peak = 0;
    for (let i = 0; i < buffer.length; i++) {
      const abs = Math.abs(buffer[i]);
      if (abs > peak) peak = abs;
    }
    return peak;
  }

  calculateZeroCrossingRate(buffer) {
    let crossings = 0;
    for (let i = 1; i < buffer.length; i++) {
      if ((buffer[i-1] >= 0 && buffer[i] < 0) || (buffer[i-1] < 0 && buffer[i] >= 0)) {
        crossings++;
      }
    }
    return crossings / buffer.length;
  }

  calculateSpectralCentroid(spectrum) {
    let numerator = 0;
    let denominator = 0;
    
    for (let i = 0; i < spectrum.length; i++) {
      numerator += i * spectrum[i];
      denominator += spectrum[i];
    }
    
    return denominator > 0 ? numerator / denominator : 0;
  }

  calculateSpectralRolloff(spectrum, percentile = 0.85) {
    let total = 0;
    for (let i = 0; i < spectrum.length; i++) {
      total += spectrum[i];
    }
    
    const threshold = total * percentile;
    let cumulative = 0;
    
    for (let i = 0; i < spectrum.length; i++) {
      cumulative += spectrum[i];
      if (cumulative >= threshold) {
        return i;
      }
    }
    
    return spectrum.length - 1;
  }

  calculateSpectralFlux(spectrum) {
    if (!this.state.previousSpectrum) {
      this.state.previousSpectrum = new Float32Array(spectrum.length);
      return 0;
    }
    
    let flux = 0;
    for (let i = 0; i < spectrum.length; i++) {
      const diff = spectrum[i] - this.state.previousSpectrum[i];
      flux += diff > 0 ? diff : 0;
    }
    
    this.state.previousSpectrum = spectrum.slice();
    return flux;
  }

  calculateMFCC(buffer) {
    // Simplified MFCC calculation
    // In production, this would use a proper MFCC algorithm
    const mfcc = new Array(13).fill(0);
    
    // Dummy implementation - replace with actual MFCC
    for (let i = 0; i < Math.min(13, buffer.length); i++) {
      mfcc[i] = Math.abs(buffer[i] * 0.1);
    }
    
    return mfcc;
  }

  detectVoiceActivity() {
    const rms = this.features.rms;
    const zcr = this.features.zeroCrossingRate;
    
    // Simple VAD based on energy and zero-crossing rate
    const isSpeech = rms > this.config.audio.noiseThreshold * 3 && 
                     zcr > 0.1 && zcr < 0.5;
    
    this.state.metrics.speechPresence = isSpeech ? 1 : 0;
    return isSpeech;
  }

  detectSpeechOnset() {
    const recentVolumes = this.state.history.volume.slice(-10);
    if (recentVolumes.length < 10) return false;
    
    const current = recentVolumes[recentVolumes.length - 1];
    const previousAvg = recentVolumes.slice(0, 5).reduce((a, b) => a + b) / 5;
    
    return current > previousAvg * 2 && current > 0.1;
  }

  estimatePitch() {
    const buffer = this.state.buffers.timeDomain;
    
    // Autocorrelation pitch detection
    const correlation = new Float32Array(buffer.length);
    
    for (let lag = 0; lag < buffer.length / 2; lag++) {
      let sum = 0;
      for (let i = 0; i < buffer.length - lag; i++) {
        sum += buffer[i] * buffer[i + lag];
      }
      correlation[lag] = sum;
    }
    
    // Find peak in correlation (excluding zero lag)
    let maxCorrelation = 0;
    let peakLag = 0;
    
    for (let lag = 20; lag < correlation.length / 2; lag++) {
      if (correlation[lag] > maxCorrelation) {
        maxCorrelation = correlation[lag];
        peakLag = lag;
      }
    }
    
    if (peakLag === 0) return 0;
    
    const pitch = this.state.audioContext.sampleRate / peakLag;
    
    // Constrain to human voice range
    if (pitch < this.config.analysis.vocalBiomarkers.pitchRange.min ||
        pitch > this.config.analysis.vocalBiomarkers.pitchRange.max) {
      return 0;
    }
    
    return pitch;
  }

  detectBreathPatterns() {
    // Analyze volume patterns for breathing
    const volumeHistory = this.state.history.volume;
    if (volumeHistory.length < 30) return;
    
    // Simple breath rate estimation from volume oscillations
    let zeroCrossings = 0;
    let lastSign = volumeHistory[0] > 0 ? 1 : -1;
    
    for (let i = 1; i < volumeHistory.length; i++) {
      const currentSign = volumeHistory[i] > 0 ? 1 : -1;
      if (currentSign !== lastSign) {
        zeroCrossings++;
        lastSign = currentSign;
      }
    }
    
    // Convert to breaths per minute
    const breathRate = (zeroCrossings / 2) * (60 / (volumeHistory.length / 30));
    
    // Smooth the breath rate
    const alpha = 0.1;
    this.state.metrics.breathRate = 
      alpha * breathRate + (1 - alpha) * this.state.metrics.breathRate;
  }

  detectBreathEvent() {
    // Detect individual breath events
    const recentFeatures = this.state.buffers.history.slice(-5);
    if (recentFeatures.length < 5) return false;
    
    // Look for characteristic breath patterns
    const spectralCentroids = recentFeatures.map(f => 
      this.calculateSpectralCentroid(f.frequency)
    );
    
    // Breath typically has low spectral centroid
    const avgCentroid = spectralCentroids.reduce((a, b) => a + b) / spectralCentroids.length;
    return avgCentroid < 100 && this.features.rms > 0.05;
  }

  estimateEmotionFromVoice() {
    // Simplified emotion estimation from vocal features
    const pitch = this.state.metrics.pitch;
    const intensity = this.features.rms;
    const spectralCentroid = this.features.spectralCentroid;
    
    // Emotional arousal (energy level)
    this.state.metrics.emotionalArousal = Math.min(1, intensity * 5);
    
    // Emotional valence (positive/negative)
    // Higher pitch and brighter spectrum → more positive
    const pitchNorm = (pitch - 100) / 155; // Normalize 85-255 to 0-1
    const centroidNorm = spectralCentroid / 2000; // Normalize
    
    this.state.metrics.emotionalValence = (pitchNorm + centroidNorm) / 2;
    
    // Cognitive load estimation (from vocal strain)
    const jitter = this.calculateJitter();
    this.state.metrics.cognitiveLoad = Math.min(1, jitter * 10);
  }

  calculateJitter() {
    // Simplified jitter calculation (pitch variability)
    const pitchHistory = this.state.history.pitch.filter(p => p > 0);
    if (pitchHistory.length < 3) return 0;
    
    let sumDiff = 0;
    for (let i = 1; i < pitchHistory.length; i++) {
      sumDiff += Math.abs(pitchHistory[i] - pitchHistory[i-1]);
    }
    
    const avgPitch = pitchHistory.reduce((a, b) => a + b) / pitchHistory.length;
    return avgPitch > 0 ? sumDiff / (pitchHistory.length - 1) / avgPitch : 0;
  }

  analyzeAmbientSound() {
    const spectralCentroid = this.features.spectralCentroid;
    const spectralRolloff = this.features.spectralRolloff;
    const zeroCrossingRate = this.features.zeroCrossingRate;
    
    // Classify environment based on audio features
    let environmentType = 'unknown';
    
    if (this.features.rms < this.config.audio.silenceThreshold) {
      environmentType = 'silent';
    } else if (spectralCentroid < 500 && zeroCrossingRate < 0.1) {
      environmentType = 'office';
    } else if (spectralCentroid > 1000 && zeroCrossingRate > 0.3) {
      environmentType = 'street';
    } else if (spectralRolloff > 1000 && spectralCentroid > 800) {
      environmentType = 'nature';
    } else if (this.features.rms > 0.2 && zeroCrossingRate > 0.2) {
      environmentType = 'crowd';
    }
    
    this.state.metrics.environment = environmentType;
  }

  calculateConfidence() {
    // Calculate confidence based on signal quality and feature stability
    let confidence = 0.5; // Base confidence
    
    // Signal quality
    const snr = this.features.rms / this.config.audio.noiseThreshold;
    confidence += Math.min(0.3, snr * 0.1);
    
    // Feature stability
    const volumeVariance = this.calculateVariance(this.state.history.volume.slice(-10));
    confidence -= volumeVariance * 0.5;
    
    // Recent activity
    const recentActivity = this.state.history.volume.slice(-5).reduce((a, b) => a + b) / 5;
    confidence += recentActivity * 0.2;
    
    return Math.max(0, Math.min(1, confidence));
  }

  calculateVariance(array) {
    if (array.length === 0) return 0;
    const mean = array.reduce((a, b) => a + b) / array.length;
    const variance = array.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / array.length;
    return variance;
  }

  monitorPerformance(processingTime) {
    // Track and optimize performance
    if (!this.state.performance) {
      this.state.performance = {
        frameTimes: [],
        startTime: Date.now(),
        frameCount: 0
      };
    }
    
    this.state.performance.frameTimes.push(processingTime);
    if (this.state.performance.frameTimes.length > 60) {
      this.state.performance.frameTimes.shift();
    }
    
    this.state.performance.frameCount++;
    
    // Adjust processing based on performance
    const avgFrameTime = this.state.performance.frameTimes.reduce((a, b) => a + b) / 
                         this.state.performance.frameTimes.length;
    
    // If we're taking too long, simplify processing
    if (avgFrameTime > 16) { // Can't maintain 60fps
      this.config.performance.realTimePriority = false;
      this.emit('performanceWarning', { avgFrameTime, recommendation: 'simplify processing' });
    }
  }

  /**
   * Worker management
   */
  async initWorkers() {
    if (!this.config.performance.useWorkers) return;
    
    try {
      // FFT Worker
      this.workers.fft = new Worker(this.createFFTWorker());
      
      // Feature extraction worker
      this.workers.featureExtraction = new Worker(this.createFeatureExtractionWorker());
      
      // Set up message handlers
      this.setupWorkerHandlers();
      
    } catch (error) {
      console.warn('[Eidolon Audio] Worker initialization failed:', error);
      this.config.performance.useWorkers = false;
    }
  }

  createFFTWorker() {
    const workerCode = `
      self.onmessage = function(e) {
        const { buffer, sampleRate, type } = e.data;
        
        if (type === 'fft') {
          // Perform FFT (simplified - use proper FFT in production)
          const fftResult = new Array(buffer.length / 2).fill(0);
          
          // Dummy FFT implementation
          for (let i = 0; i < fftResult.length; i++) {
            fftResult[i] = Math.random() * 0.1; // Replace with actual FFT
          }
          
          self.postMessage({
            type: 'fftResult',
            result: fftResult,
            timestamp: Date.now()
          });
        }
      };
    `;
    
    return URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' }));
  }

  createFeatureExtractionWorker() {
    const workerCode = `
      self.onmessage = function(e) {
        const { buffer, features } = e.data;
        
        // Extract features in worker
        const extracted = {
          mfcc: extractMFCC(buffer),
          spectral: extractSpectralFeatures(buffer),
          temporal: extractTemporalFeatures(buffer)
        };
        
        self.postMessage({
          type: 'featuresExtracted',
          features: extracted,
          timestamp: Date.now()
        });
      };
      
      function extractMFCC(buffer) {
        return new Array(13).fill(0);
      }
      
      function extractSpectralFeatures(buffer) {
        return { centroid: 0, rolloff: 0, flux: 0 };
      }
      
      function extractTemporalFeatures(buffer) {
        return { rms: 0, zcr: 0, peak: 0 };
      }
    `;
    
    return URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' }));
  }

  setupWorkerHandlers() {
    if (this.workers.fft) {
      this.workers.fft.onmessage = (e) => {
        const { type, result } = e.data;
        if (type === 'fftResult') {
          this.handleFFTResult(result);
        }
      };
    }
    
    if (this.workers.featureExtraction) {
      this.workers.featureExtraction.onmessage = (e) => {
        const { type, features } = e.data;
        if (type === 'featuresExtracted') {
          this.handleExtractedFeatures(features);
        }
      };
    }
  }

  terminateWorkers() {
    Object.values(this.workers).forEach(worker => {
      if (worker) {
        worker.terminate();
      }
    });
    this.workers = {};
  }

  /**
   * Utility methods
   */
  checkSupport() {
    const requiredAPIs = [
      'navigator.mediaDevices',
      'navigator.mediaDevices.getUserMedia',
      'AudioContext',
      'AnalyserNode'
    ];
    
    for (const api of requiredAPIs) {
      try {
        if (!eval(`typeof ${api} !== 'undefined'`)) {
          console.error(`[Eidolon Audio] Missing API: ${api}`);
          return false;
        }
      } catch {
        return false;
      }
    }
    
    return true;
  }

  async initProcessors() {
    // Initialize various audio processors
    this.processors.volume = this.createVolumeProcessor();
    this.processors.pitch = this.createPitchProcessor();
    this.processors.spectral = this.createSpectralProcessor();
    this.processors.temporal = this.createTemporalProcessor();
  }

  createVolumeProcessor() {
    return {
      history: new Array(100).fill(0),
      update: (value) => {
        this.processors.volume.history.shift();
        this.processors.volume.history.push(value);
        return value;
      }
    };
  }

  createPitchProcessor() {
    return {
      candidates: [],
      confidence: 0,
      update: (buffer) => {
        // Pitch detection logic
        return 0;
      }
    };
  }

  createSpectralProcessor() {
    return {
      features: {},
      update: (spectrum) => {
        // Spectral analysis
        return {};
      }
    };
  }

  createTemporalProcessor() {
    return {
      features: {},
      update: (buffer) => {
        // Temporal analysis
        return {};
      }
    };
  }

  /**
   * Event system
   */
  emit(event, data) {
    const customEvent = new CustomEvent(event, { detail: data });
    this.events.dispatchEvent(customEvent);
  }

  on(event, handler) {
    this.events.addEventListener(event, handler);
  }

  off(event, handler) {
    this.events.removeEventListener(event, handler);
  }

  /**
   * Public API
   */
  getMetrics() {
    return {
      ...this.state.metrics,
      features: { ...this.features },
      environment: this.state.metrics.environment,
      confidence: this.state.metrics.confidence,
      timestamp: Date.now()
    };
  }

  getRawData() {
    return {
      buffers: {
        timeDomain: this.state.buffers.timeDomain.slice(),
        frequency: this.state.buffers.frequency.slice(),
        historySize: this.state.buffers.history.length
      },
      features: { ...this.features },
      history: {
        volume: [...this.state.history.volume],
        pitch: [...this.state.history.pitch],
        events: [...this.state.history.events]
      },
      state: { ...this.state },
      config: { ...this.config }
    };
  }

  getConfiguration() {
    return { ...this.config };
  }

  updateConfiguration(newConfig) {
    this.config = { ...this.config, ...newConfig };
    this.emit('configurationUpdated', this.config);
  }

  isRecording() {
    return this.state.isRecording;
  }

  hasMicrophonePermission() {
    return this.state.hasPermission;
  }

  getAudioContext() {
    return this.state.audioContext;
  }

  getAnalyserNode() {
    return this.state.analyserNode;
  }

  destroy() {
    this.stop();
    
    // Close audio context
    if (this.state.audioContext) {
      this.state.audioContext.close();
      this.state.audioContext = null;
    }
    
    // Clear all buffers
    this.state.buffers.timeDomain = new Float32Array(0);
    this.state.buffers.frequency = new Float32Array(0);
    this.state.buffers.history = [];
    
    // Clear events
    this.events = new EventTarget();
    
    console.log('[Eidolon Audio] Destroyed');
  }
}

// Factory function
export function createMicrophoneProcessor(options = {}) {
  return new MicrophoneProcessor(options);
}

// Default export
export default MicrophoneProcessor;