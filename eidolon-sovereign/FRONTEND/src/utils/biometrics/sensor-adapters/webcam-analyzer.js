/**
 * EIDOLON Webcam Analyzer
 * Version: 2.8.3
 * 
 * Real-time facial expression, eye tracking, and micro-expression analysis
 * with WebRTC and Canvas2D/WebGL acceleration
 */

class WebcamAnalyzer {
  constructor(options = {}) {
    // Configuration with defaults
    this.config = {
      fps: 30,
      resolution: { width: 640, height: 480 },
      faceDetection: {
        enable: true,
        confidenceThreshold: 0.7,
        maxFaces: 1
      },
      eyeTracking: {
        enable: true,
        pupilSizeRange: { min: 2.0, max: 8.0 }, // mm
        calibrationPoints: 9,
        samplingRate: 60 // Hz
      },
      expressionAnalysis: {
        enable: true,
        emotions: ['neutral', 'happy', 'sad', 'angry', 'surprised', 'fearful', 'disgusted'],
        microExpressionThreshold: 0.3,
        persistenceFrames: 5
      },
      performance: {
        useWebGL: true,
        useWorker: true,
        gpuAcceleration: true,
        fallbackToCanvas: true
      },
      privacy: {
        localProcessing: true,
        dataRetention: 'none',
        blurBackground: true,
        faceBlurring: false
      },
      ...options
    };

    // State management
    this.state = {
      isInitialized: false,
      isStreaming: false,
      isCalibrated: false,
      calibrationStep: 0,
      currentFace: null,
      currentExpression: 'neutral',
      attentionScore: 0,
      cognitiveLoad: 0,
      emotionalValence: 0,
      lastMetrics: {},
      frameHistory: [],
      errorCount: 0,
      sessionStart: null,
      framesProcessed: 0
    };

    // DOM elements
    this.videoElement = null;
    this.canvasElement = null;
    this.canvasContext = null;
    this.canvasOverlay = null;
    this.overlayContext = null;

    // Media streams
    this.mediaStream = null;
    this.videoTrack = null;

    // Analysis components
    this.faceDetector = null;
    this.eyeTracker = null;
    this.expressionAnalyzer = null;
    this.performanceMonitor = null;

    // Buffers and caches
    this.faceBuffer = new Array(10).fill(null);
    this.expressionBuffer = new Array(5).fill('neutral');
    this.metricsBuffer = new Array(30).fill({});
    this.calibrationData = {
      eyeCenters: [],
      pupilBaseline: null,
      faceBaseline: null,
      lightingBaseline: null
    };

    // Performance tracking
    this.frameTimes = [];
    this.processingLatency = 0;
    this.startTime = performance.now();

    // Callbacks and events
    this.eventListeners = new Map();
    
    // Web Worker for off-thread processing
    this.worker = null;
    
    // Initialize
    this.initialize();
  }

  /**
   * Initialize the analyzer with all components
   */
  async initialize() {
    try {
      console.log('[Eidolon Webcam] Initializing...');
      
      // Check browser compatibility
      if (!this.checkCompatibility()) {
        throw new Error('Browser does not support required APIs');
      }

      // Create DOM elements if not provided
      this.createDOMElements();

      // Initialize face detection
      await this.initializeFaceDetection();

      // Initialize eye tracking
      await this.initializeEyeTracking();

      // Initialize expression analysis
      await this.initializeExpressionAnalysis();

      // Setup performance monitoring
      this.setupPerformanceMonitoring();

      // Setup worker if enabled
      if (this.config.performance.useWorker) {
        await this.setupWorker();
      }

      this.state.isInitialized = true;
      this.state.sessionStart = Date.now();
      
      console.log('[Eidolon Webcam] Initialized successfully');
      this.emit('initialized', { success: true, timestamp: Date.now() });

    } catch (error) {
      console.error('[Eidolon Webcam] Initialization failed:', error);
      this.emit('error', { type: 'initialization', error: error.message });
      throw error;
    }
  }

  /**
   * Start webcam stream and analysis
   */
  async startStream(constraints = {}) {
    if (!this.state.isInitialized) {
      throw new Error('Analyzer not initialized');
    }

    if (this.state.isStreaming) {
      console.warn('[Eidolon Webcam] Already streaming');
      return;
    }

    try {
      console.log('[Eidolon Webcam] Requesting camera access...');
      
      // Request camera with fallbacks
      const streamConstraints = {
        video: {
          width: { ideal: this.config.resolution.width },
          height: { ideal: this.config.resolution.height },
          frameRate: { ideal: this.config.fps },
          facingMode: 'user',
          ...constraints.video
        },
        audio: false
      };

      this.mediaStream = await navigator.mediaDevices.getUserMedia(streamConstraints);
      this.videoTrack = this.mediaStream.getVideoTracks()[0];
      
      // Apply privacy settings
      this.applyPrivacySettings();
      
      // Connect stream to video element
      this.videoElement.srcObject = this.mediaStream;
      
      // Wait for video to be ready
      await new Promise((resolve) => {
        this.videoElement.onloadedmetadata = () => {
          this.videoElement.play();
          resolve();
        };
      });

      // Start analysis loop
      this.state.isStreaming = true;
      this.startAnalysisLoop();
      
      console.log('[Eidolon Webcam] Stream started');
      this.emit('streamStarted', {
        trackSettings: this.videoTrack.getSettings(),
        timestamp: Date.now()
      });

    } catch (error) {
      console.error('[Eidolon Webcam] Failed to start stream:', error);
      this.emit('error', { type: 'stream', error: error.message });
      
      // Try fallback constraints
      if (error.name === 'OverconstrainedError') {
        console.log('[Eidolon Webcam] Trying fallback constraints...');
        return this.startStream({
          video: {
            width: { min: 320, ideal: 640 },
            height: { min: 240, ideal: 480 },
            frameRate: { min: 15, ideal: 30 }
          }
        });
      }
      throw error;
    }
  }

  /**
   * Main analysis loop
   */
  startAnalysisLoop() {
    const processFrame = async () => {
      if (!this.state.isStreaming) return;

      const frameStart = performance.now();
      
      try {
        // Capture current frame
        const frameData = this.captureFrame();
        
        // Process frame based on configuration
        let analysisResults = {};
        
        if (this.config.performance.useWorker && this.worker) {
          // Offload to worker
          analysisResults = await this.processFrameInWorker(frameData);
        } else {
          // Process in main thread
          analysisResults = await this.processFrame(frameData);
        }
        
        // Update state with analysis results
        this.updateState(analysisResults);
        
        // Calculate metrics
        const metrics = this.calculateMetrics(analysisResults);
        
        // Buffer metrics for smoothing
        this.metricsBuffer.shift();
        this.metricsBuffer.push(metrics);
        
        // Calculate smoothed metrics
        const smoothedMetrics = this.smoothMetrics();
        
        // Store last metrics
        this.state.lastMetrics = smoothedMetrics;
        
        // Emit metrics event
        this.emit('metrics', {
          ...smoothedMetrics,
          frameNumber: this.state.framesProcessed,
          processingLatency: performance.now() - frameStart,
          timestamp: Date.now()
        });
        
        // Update frame history
        this.updateFrameHistory(analysisResults, smoothedMetrics);
        
        // Handle calibration if needed
        if (!this.state.isCalibrated) {
          await this.handleCalibration(smoothedMetrics);
        }
        
        this.state.framesProcessed++;
        
        // Performance monitoring
        const frameTime = performance.now() - frameStart;
        this.frameTimes.push(frameTime);
        if (this.frameTimes.length > 60) this.frameTimes.shift();
        
        this.processingLatency = this.frameTimes.reduce((a, b) => a + b) / this.frameTimes.length;
        
        // Adaptive frame rate based on performance
        const targetFrameTime = 1000 / this.config.fps;
        const delay = Math.max(0, targetFrameTime - frameTime);
        
        // Schedule next frame
        setTimeout(() => requestAnimationFrame(processFrame), delay);
        
      } catch (error) {
        console.error('[Eidolon Webcam] Frame processing error:', error);
        this.state.errorCount++;
        
        if (this.state.errorCount > 10) {
          this.emit('error', { type: 'processing', error: 'Too many consecutive errors' });
          this.stopStream();
        } else {
          // Continue with next frame
          requestAnimationFrame(processFrame);
        }
      }
    };
    
    // Start the loop
    requestAnimationFrame(processFrame);
  }

  /**
   * Process a single frame
   */
  async processFrame(frameData) {
    const results = {
      faces: [],
      eyes: { left: null, right: null },
      expressions: [],
      attention: 0,
      timestamp: Date.now()
    };
    
    // Face detection
    if (this.config.faceDetection.enable && this.faceDetector) {
      results.faces = await this.detectFaces(frameData);
      
      if (results.faces.length > 0) {
        const primaryFace = results.faces[0];
        this.state.currentFace = primaryFace;
        
        // Eye tracking
        if (this.config.eyeTracking.enable && primaryFace.landmarks) {
          results.eyes = await this.trackEyes(frameData, primaryFace);
        }
        
        // Expression analysis
        if (this.config.expressionAnalysis.enable) {
          results.expressions = await this.analyzeExpressions(frameData, primaryFace);
          results.primaryExpression = this.determinePrimaryExpression(results.expressions);
        }
        
        // Calculate attention score
        results.attention = this.calculateAttentionScore(results);
      }
    }
    
    return results;
  }

  /**
   * Detect faces in frame
   */
  async detectFaces(frameData) {
    try {
      // Use TensorFlow.js or native Face Detection API
      if ('FaceDetector' in window) {
        const faceDetector = new FaceDetector({
          maxDetectedFaces: this.config.faceDetection.maxFaces,
          fastMode: true
        });
        
        const faces = await faceDetector.detect(frameData);
        return faces.map(face => ({
          boundingBox: face.boundingBox,
          landmarks: face.landmarks,
          confidence: 1.0 // Native API doesn't provide confidence
        }));
      } else if (this.faceDetector) {
        // Use TensorFlow.js model
        const predictions = await this.faceDetector.estimateFaces(frameData, false);
        return predictions
          .filter(p => p.probability[0] > this.config.faceDetection.confidenceThreshold)
          .map(p => ({
            boundingBox: {
              x: p.topLeft[0],
              y: p.topLeft[1],
              width: p.bottomRight[0] - p.topLeft[0],
              height: p.bottomRight[1] - p.topLeft[1]
            },
            landmarks: p.landmarks,
            confidence: p.probability[0]
          }));
      }
      
      return [];
    } catch (error) {
      console.warn('[Eidolon Webcam] Face detection failed:', error);
      return [];
    }
  }

  /**
   * Track eye movements and pupil dilation
   */
  async trackEyes(frameData, face) {
    const eyes = {
      left: { position: null, pupilSize: null, gaze: null, confidence: 0 },
      right: { position: null, pupilSize: null, gaze: null, confidence: 0 }
    };
    
    if (!face.landmarks || face.landmarks.length < 10) {
      return eyes;
    }
    
    try {
      // Extract eye regions from landmarks
      const leftEyeRegion = this.extractEyeRegion(frameData, face.landmarks, 'left');
      const rightEyeRegion = this.extractEyeRegion(frameData, face.landmarks, 'right');
      
      // Process each eye
      if (leftEyeRegion) {
        eyes.left = await this.analyzeEye(leftEyeRegion, 'left');
      }
      
      if (rightEyeRegion) {
        eyes.right = await this.analyzeEye(rightEyeRegion, 'right');
      }
      
      // Calculate gaze direction
      if (eyes.left.gaze && eyes.right.gaze) {
        const combinedGaze = this.combineGaze(eyes.left.gaze, eyes.right.gaze);
        eyes.combinedGaze = combinedGaze;
      }
      
    } catch (error) {
      console.warn('[Eidolon Webcam] Eye tracking failed:', error);
    }
    
    return eyes;
  }

  /**
   * Analyze facial expressions
   */
  async analyzeExpressions(frameData, face) {
    const expressions = [];
    
    if (!this.expressionAnalyzer || !face.boundingBox) {
      return expressions;
    }
    
    try {
      // Extract face region
      const faceRegion = this.extractFaceRegion(frameData, face.boundingBox);
      
      if (!faceRegion) return expressions;
      
      // Use expression analysis model
      const predictions = await this.expressionAnalyzer.predict(faceRegion);
      
      // Map predictions to configured emotions
      this.config.expressionAnalysis.emotions.forEach((emotion, index) => {
        if (index < predictions.length) {
          expressions.push({
            emotion,
            confidence: predictions[index],
            isMicroExpression: predictions[index] > this.config.expressionAnalysis.microExpressionThreshold &&
                              predictions[index] < 0.7
          });
        }
      });
      
      // Sort by confidence
      expressions.sort((a, b) => b.confidence - a.confidence);
      
    } catch (error) {
      console.warn('[Eidolon Webcam] Expression analysis failed:', error);
    }
    
    return expressions;
  }

  /**
   * Calculate attention score based on multiple factors
   */
  calculateAttentionScore(analysisResults) {
    let score = 0.5; // Baseline
    
    if (analysisResults.faces.length === 0) {
      return 0.1; // No face detected
    }
    
    const face = analysisResults.faces[0];
    
    // Factor 1: Face confidence
    score += face.confidence * 0.2;
    
    // Factor 2: Eye focus (if available)
    if (analysisResults.eyes.left.confidence > 0.5 && analysisResults.eyes.right.confidence > 0.5) {
      const eyeFocus = (analysisResults.eyes.left.confidence + analysisResults.eyes.right.confidence) / 2;
      score += eyeFocus * 0.2;
    }
    
    // Factor 3: Expression stability
    if (analysisResults.primaryExpression === 'neutral') {
      score += 0.1;
    }
    
    // Factor 4: Head movement (simplified)
    if (this.faceBuffer.filter(f => f !== null).length > 5) {
      const movement = this.calculateHeadMovement();
      score -= movement * 0.1;
    }
    
    // Update buffer
    this.faceBuffer.shift();
    this.faceBuffer.push(face.boundingBox);
    
    return Math.max(0, Math.min(1, score));
  }

  /**
   * Handle calibration process
   */
  async handleCalibration(metrics) {
    if (this.state.calibrationStep >= this.config.eyeTracking.calibrationPoints) {
      this.state.isCalibrated = true;
      this.calibrationData.pupilBaseline = this.calculatePupilBaseline();
      this.emit('calibrationComplete', this.calibrationData);
      return;
    }
    
    // Gather calibration data
    if (this.state.currentFace && this.state.currentFace.landmarks) {
      const eyeCenters = this.extractEyeCenters(this.state.currentFace.landmarks);
      
      if (eyeCenters.left && eyeCenters.right) {
        this.calibrationData.eyeCenters.push({
          step: this.state.calibrationStep,
          left: eyeCenters.left,
          right: eyeCenters.right,
          timestamp: Date.now()
        });
        
        this.state.calibrationStep++;
        this.emit('calibrationProgress', {
          step: this.state.calibrationStep,
          total: this.config.eyeTracking.calibrationPoints
        });
      }
    }
  }

  /**
   * Stop webcam stream
   */
  stopStream() {
    if (!this.state.isStreaming) return;
    
    console.log('[Eidolon Webcam] Stopping stream...');
    
    // Stop media stream
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => {
        track.stop();
        track.enabled = false;
      });
      this.mediaStream = null;
    }
    
    // Clear video element
    if (this.videoElement) {
      this.videoElement.srcObject = null;
      this.videoElement.pause();
    }
    
    // Stop analysis loop
    this.state.isStreaming = false;
    
    // Clean up resources
    this.cleanup();
    
    console.log('[Eidolon Webcam] Stream stopped');
    this.emit('streamStopped', { timestamp: Date.now() });
  }

  /**
   * Get current metrics
   */
  getCurrentMetrics() {
    return {
      ...this.state.lastMetrics,
      isCalibrated: this.state.isCalibrated,
      framesProcessed: this.state.framesProcessed,
      processingLatency: this.processingLatency,
      errorCount: this.state.errorCount,
      sessionDuration: Date.now() - this.state.sessionStart
    };
  }

  /**
   * Get raw data for debugging
   */
  getRawData() {
    return {
      state: { ...this.state },
      config: { ...this.config },
      calibrationData: { ...this.calibrationData },
      performance: {
        frameTimes: [...this.frameTimes],
        processingLatency: this.processingLatency
      }
    };
  }

  /**
   * Event handling
   */
  on(event, callback) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event).push(callback);
  }

  off(event, callback) {
    if (this.eventListeners.has(event)) {
      const listeners = this.eventListeners.get(event);
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

  emit(event, data) {
    if (this.eventListeners.has(event)) {
      this.eventListeners.get(event).forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`[Eidolon Webcam] Error in event listener for ${event}:`, error);
        }
      });
    }
  }

  /**
   * Utility methods
   */
  checkCompatibility() {
    const requiredAPIs = [
      'navigator.mediaDevices',
      'navigator.mediaDevices.getUserMedia',
      'HTMLVideoElement',
      'HTMLCanvasElement',
      'CanvasRenderingContext2D'
    ];
    
    for (const api of requiredAPIs) {
      try {
        if (!eval(`typeof ${api} !== 'undefined'`)) {
          console.error(`[Eidolon Webcam] Missing API: ${api}`);
          return false;
        }
      } catch {
        return false;
      }
    }
    
    return true;
  }

  createDOMElements() {
    // Create hidden video element
    if (!this.videoElement) {
      this.videoElement = document.createElement('video');
      this.videoElement.autoplay = true;
      this.videoElement.playsinline = true;
      this.videoElement.muted = true;
      this.videoElement.style.position = 'absolute';
      this.videoElement.style.top = '-9999px';
      this.videoElement.style.left = '-9999px';
      this.videoElement.style.opacity = '0';
      document.body.appendChild(this.videoElement);
    }
    
    // Create canvas for processing
    if (!this.canvasElement) {
      this.canvasElement = document.createElement('canvas');
      this.canvasElement.width = this.config.resolution.width;
      this.canvasElement.height = this.config.resolution.height;
      this.canvasElement.style.display = 'none';
      document.body.appendChild(this.canvasElement);
      this.canvasContext = this.canvasElement.getContext('2d', {
        alpha: false,
        willReadFrequently: !this.config.performance.useWebGL
      });
    }
    
    // Create overlay canvas for debugging
    if (!this.canvasOverlay) {
      this.canvasOverlay = document.createElement('canvas');
      this.canvasOverlay.width = this.config.resolution.width;
      this.canvasOverlay.height = this.config.resolution.height;
      this.canvasOverlay.style.position = 'fixed';
      this.canvasOverlay.style.top = '0';
      this.canvasOverlay.style.left = '0';
      this.canvasOverlay.style.zIndex = '9999';
      this.canvasOverlay.style.pointerEvents = 'none';
      this.canvasOverlay.style.display = 'none';
      document.body.appendChild(this.canvasOverlay);
      this.overlayContext = this.canvasOverlay.getContext('2d');
    }
  }

  captureFrame() {
    if (!this.videoElement || !this.canvasContext) {
      throw new Error('Video or canvas not initialized');
    }
    
    // Draw current video frame to canvas
    this.canvasContext.drawImage(
      this.videoElement,
      0, 0,
      this.canvasElement.width,
      this.canvasElement.height
    );
    
    // Get image data
    return this.canvasContext.getImageData(
      0, 0,
      this.canvasElement.width,
      this.canvasElement.height
    );
  }

  applyPrivacySettings() {
    if (this.config.privacy.blurBackground && this.videoTrack) {
      // Apply background blur if supported
      if (this.videoTrack.applyConstraints && 'backgroundBlur' in navigator.mediaDevices.getSupportedConstraints()) {
        this.videoTrack.applyConstraints({
          advanced: [{ backgroundBlur: true }]
        }).catch(() => {
          console.warn('[Eidolon Webcam] Background blur not supported');
        });
      }
    }
    
    // Apply face blurring in post-processing if enabled
    if (this.config.privacy.faceBlurring) {
      this.enableFaceBlurring();
    }
  }

  enableFaceBlurring() {
    // Override frame processing to blur faces
    const originalProcessFrame = this.processFrame.bind(this);
    this.processFrame = async function(frameData) {
      const results = await originalProcessFrame(frameData);
      
      // Blur detected faces in the frame
      if (results.faces.length > 0 && this.canvasContext) {
        results.faces.forEach(face => {
          this.blurRegion(face.boundingBox);
        });
      }
      
      return results;
    };
  }

  blurRegion(boundingBox) {
    if (!this.overlayContext) return;
    
    const blurRadius = 15;
    this.overlayContext.filter = `blur(${blurRadius}px)`;
    this.overlayContext.drawImage(
      this.canvasElement,
      boundingBox.x, boundingBox.y, boundingBox.width, boundingBox.height,
      boundingBox.x, boundingBox.y, boundingBox.width, boundingBox.height
    );
    this.overlayContext.filter = 'none';
  }

  /**
   * Performance optimization methods
   */
  async setupWorker() {
    if (!window.Worker) {
      console.warn('[Eidolon Webcam] Web Workers not supported');
      return;
    }
    
    try {
      // Create worker from blob URL to avoid separate file
      const workerCode = `
        self.onmessage = async function(e) {
          const { type, data, id } = e.data;
          
          if (type === 'processFrame') {
            // Process frame data in worker
            const result = await processFrameInWorker(data);
            self.postMessage({ type: 'frameProcessed', result, id });
          }
        };
        
        async function processFrameInWorker(frameData) {
          // Implement frame processing logic here
          // This runs in a separate thread
          return {
            processed: true,
            timestamp: Date.now()
          };
        }
      `;
      
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      this.worker = new Worker(URL.createObjectURL(blob));
      
      this.worker.onmessage = (e) => {
        const { type, result, id } = e.data;
        if (type === 'frameProcessed') {
          // Handle processed result
          this.emit('workerResult', { result, id });
        }
      };
      
    } catch (error) {
      console.warn('[Eidolon Webcam] Worker setup failed:', error);
    }
  }

  setupPerformanceMonitoring() {
    this.performanceMonitor = {
      frameCount: 0,
      startTime: performance.now(),
      metrics: {
        fps: 0,
        memoryUsage: 0,
        cpuLoad: 0
      },
      
      update: () => {
        const now = performance.now();
        const elapsed = now - this.performanceMonitor.startTime;
        
        if (elapsed > 1000) {
          this.performanceMonitor.metrics.fps = 
            (this.performanceMonitor.frameCount * 1000) / elapsed;
          
          this.performanceMonitor.frameCount = 0;
          this.performanceMonitor.startTime = now;
          
          // Update memory usage if available
          if (performance.memory) {
            this.performanceMonitor.metrics.memoryUsage = 
              performance.memory.usedJSHeapSize / 1024 / 1024; // MB
          }
          
          // Emit performance metrics
          this.emit('performance', { ...this.performanceMonitor.metrics });
        }
        
        this.performanceMonitor.frameCount++;
      }
    };
  }

  /**
   * Cleanup and resource management
   */
  cleanup() {
    // Stop worker
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    
    // Clear buffers
    this.faceBuffer.fill(null);
    this.expressionBuffer.fill('neutral');
    this.metricsBuffer.fill({});
    this.frameTimes = [];
    
    // Remove DOM elements
    if (this.videoElement && this.videoElement.parentNode) {
      this.videoElement.parentNode.removeChild(this.videoElement);
    }
    if (this.canvasElement && this.canvasElement.parentNode) {
      this.canvasElement.parentNode.removeChild(this.canvasElement);
    }
    if (this.canvasOverlay && this.canvasOverlay.parentNode) {
      this.canvasOverlay.parentNode.removeChild(this.canvasOverlay);
    }
    
    // Reset state
    this.state = {
      isInitialized: false,
      isStreaming: false,
      isCalibrated: false,
      calibrationStep: 0,
      currentFace: null,
      currentExpression: 'neutral',
      attentionScore: 0,
      cognitiveLoad: 0,
      emotionalValence: 0,
      lastMetrics: {},
      frameHistory: [],
      errorCount: 0,
      sessionStart: null,
      framesProcessed: 0
    };
  }

  /**
   * Public API methods
   */
  async calibrate() {
    this.state.isCalibrated = false;
    this.state.calibrationStep = 0;
    this.calibrationData = {
      eyeCenters: [],
      pupilBaseline: null,
      faceBaseline: null,
      lightingBaseline: null
    };
    
    this.emit('calibrationStarted');
    return new Promise((resolve) => {
      const checkCalibration = () => {
        if (this.state.isCalibrated) {
          resolve(this.calibrationData);
        } else {
          setTimeout(checkCalibration, 100);
        }
      };
      checkCalibration();
    });
  }

  showDebugOverlay(show = true) {
    if (this.canvasOverlay) {
      this.canvasOverlay.style.display = show ? 'block' : 'none';
    }
  }

  getVideoTrack() {
    return this.videoTrack;
  }

  getConfiguration() {
    return { ...this.config };
  }

  updateConfiguration(newConfig) {
    this.config = { ...this.config, ...newConfig };
    this.emit('configurationUpdated', this.config);
  }

  destroy() {
    this.stopStream();
    this.cleanup();
    this.eventListeners.clear();
    console.log('[Eidolon Webcam] Destroyed');
  }
}

// Helper functions (would be in separate module in production)
WebcamAnalyzer.prototype.extractEyeRegion = function(frameData, landmarks, side) {
  // Implementation for extracting eye region from landmarks
  return null;
};

WebcamAnalyzer.prototype.analyzeEye = async function(eyeRegion, side) {
  // Implementation for analyzing eye region
  return {
    position: { x: 0, y: 0 },
    pupilSize: 4.0,
    gaze: { x: 0, y: 0 },
    confidence: 0.8
  };
};

WebcamAnalyzer.prototype.combineGaze = function(leftGaze, rightGaze) {
  return {
    x: (leftGaze.x + rightGaze.x) / 2,
    y: (leftGaze.y + rightGaze.y) / 2,
    convergence: Math.abs(leftGaze.x - rightGaze.x)
  };
};

WebcamAnalyzer.prototype.extractFaceRegion = function(frameData, boundingBox) {
  // Implementation for extracting face region
  return null;
};

WebcamAnalyzer.prototype.determinePrimaryExpression = function(expressions) {
  if (expressions.length === 0) return 'neutral';
  return expressions[0].emotion;
};

WebcamAnalyzer.prototype.extractEyeCenters = function(landmarks) {
  // Implementation for extracting eye centers from landmarks
  return { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } };
};

WebcamAnalyzer.prototype.calculateHeadMovement = function() {
  // Implementation for calculating head movement
  return 0;
};

WebcamAnalyzer.prototype.calculatePupilBaseline = function() {
  // Implementation for calculating pupil baseline
  return { left: 4.0, right: 4.0 };
};

WebcamAnalyzer.prototype.updateState = function(analysisResults) {
  this.state.currentExpression = analysisResults.primaryExpression || 'neutral';
  this.state.attentionScore = analysisResults.attention || 0;
};

WebcamAnalyzer.prototype.calculateMetrics = function(analysisResults) {
  return {
    attentionScore: analysisResults.attention,
    cognitiveLoad: this.estimateCognitiveLoad(analysisResults),
    emotionalValence: this.calculateEmotionalValence(analysisResults.expressions),
    engagement: this.calculateEngagement(analysisResults),
    presence: analysisResults.faces.length > 0 ? 1 : 0,
    stability: this.calculateStability(analysisResults)
  };
};

WebcamAnalyzer.prototype.smoothMetrics = function() {
  const validMetrics = this.metricsBuffer.filter(m => Object.keys(m).length > 0);
  if (validMetrics.length === 0) return {};
  
  const smoothed = {};
  const keys = Object.keys(validMetrics[0]);
  
  keys.forEach(key => {
    const values = validMetrics.map(m => m[key]).filter(v => v !== undefined);
    if (values.length > 0) {
      // Weighted average with more weight to recent values
      let sum = 0;
      let totalWeight = 0;
      
      values.forEach((value, index) => {
        const weight = Math.pow(0.9, values.length - index - 1);
        sum += value * weight;
        totalWeight += weight;
      });
      
      smoothed[key] = sum / totalWeight;
    }
  });
  
  return smoothed;
};

WebcamAnalyzer.prototype.updateFrameHistory = function(analysisResults, metrics) {
  this.frameHistory.push({
    timestamp: Date.now(),
    analysis: analysisResults,
    metrics: metrics
  });
  
  if (this.frameHistory.length > 300) { // Keep last 10 seconds at 30fps
    this.frameHistory.shift();
  }
};

WebcamAnalyzer.prototype.estimateCognitiveLoad = function(analysisResults) {
  // Simplified cognitive load estimation
  let load = 0.3; // Baseline
  
  if (analysisResults.eyes.left && analysisResults.eyes.right) {
    // Pupil dilation correlates with cognitive load
    const pupilAvg = (analysisResults.eyes.left.pupilSize + analysisResults.eyes.right.pupilSize) / 2;
    load += (pupilAvg - 4.0) * 0.1; // 4.0mm baseline
    
    // Rapid eye movements increase load
    const eyeMovement = this.calculateEyeMovement(analysisResults.eyes);
    load += eyeMovement * 0.2;
  }
  
  // Micro-expressions indicate cognitive processing
  if (analysisResults.expressions.some(e => e.isMicroExpression)) {
    load += 0.1;
  }
  
  return Math.max(0, Math.min(1, load));
};

WebcamAnalyzer.prototype.calculateEmotionalValence = function(expressions) {
  if (expressions.length === 0) return 0;
  
  const valenceMap = {
    happy: 1,
    surprised: 0.5,
    neutral: 0,
    sad: -0.5,
    fearful: -0.7,
    angry: -0.8,
    disgusted: -0.9
  };
  
  // Weighted average by confidence
  let weightedSum = 0;
  let totalConfidence = 0;
  
  expressions.forEach(expr => {
    const valence = valenceMap[expr.emotion] || 0;
    weightedSum += valence * expr.confidence;
    totalConfidence += expr.confidence;
  });
  
  return totalConfidence > 0 ? weightedSum / totalConfidence : 0;
};

WebcamAnalyzer.prototype.calculateEngagement = function(analysisResults) {
  if (analysisResults.faces.length === 0) return 0;
  
  let engagement = analysisResults.attention;
  
  // Add expression-based engagement
  if (analysisResults.primaryExpression === 'happy') {
    engagement += 0.1;
  } else if (analysisResults.primaryExpression === 'neutral') {
    engagement += 0.05;
  }
  
  // Eye contact detection (simplified)
  if (analysisResults.eyes.combinedGaze) {
    const gazeDistance = Math.sqrt(
      Math.pow(analysisResults.eyes.combinedGaze.x, 2) +
      Math.pow(analysisResults.eyes.combinedGaze.y, 2)
    );
    engagement += (1 - Math.min(1, gazeDistance * 2)) * 0.2;
  }
  
  return Math.max(0, Math.min(1, engagement));
};

WebcamAnalyzer.prototype.calculateStability = function(analysisResults) {
  // Calculate stability based on recent frame history
  if (this.frameHistory.length < 5) return 1;
  
  const recentFrames = this.frameHistory.slice(-5);
  const attentionValues = recentFrames.map(f => f.metrics.attentionScore || 0);
  
  // Calculate variance
  const mean = attentionValues.reduce((a, b) => a + b) / attentionValues.length;
  const variance = attentionValues.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / attentionValues.length;
  
  // Stability is inverse of normalized variance
  const stability = 1 - Math.min(1, variance * 10);
  
  return Math.max(0, Math.min(1, stability));
};

WebcamAnalyzer.prototype.calculateEyeMovement = function(eyes) {
  if (!eyes.left.position || !eyes.right.position) return 0;
  
  // Simplified eye movement calculation
  // In production, this would compare with previous frames
  return 0.1;
};

// Factory function for easier instantiation
export function createWebcamAnalyzer(options = {}) {
  return new WebcamAnalyzer(options);
}

// Default export
export default WebcamAnalyzer;