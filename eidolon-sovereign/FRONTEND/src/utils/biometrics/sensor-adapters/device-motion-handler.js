/**
 * EIDOLON Device Motion Handler
 * Version: 2.3.4
 * 
 * Real-time device motion, orientation, and environmental sensor processing
 * with adaptive calibration and cognitive state inference
 */

class DeviceMotionHandler {
  constructor(options = {}) {
    // Configuration with defaults
    this.config = {
      sensors: {
        motion: {
          enable: true,
          frequency: 60, // Hz
          threshold: 0.1, // g
          calibrationSamples: 100
        },
        orientation: {
          enable: true,
          absolute: false,
          calibration: true
        },
        environment: {
          enable: true,
          light: true,
          proximity: true,
          temperature: false,
          humidity: false
        },
        performance: {
          enable: false, // Device performance metrics
          battery: true
        }
      },
      processing: {
        smoothing: {
          alpha: 0.3, // EMA smoothing factor
          windowSize: 10 // Moving average window
        },
        features: {
          activityLevel: true,
          engagement: true,
          cognitiveLoad: true,
          stress: true,
          focus: true
        },
        thresholds: {
          highActivity: 0.7,
          lowActivity: 0.2,
          highStress: 0.6,
          highFocus: 0.8
        }
      },
      privacy: {
        anonymize: true,
        localStorage: false,
        maxHistory: 1000,
        encryption: true
      },
      compatibility: {
        fallbackToDeviceOrientation: true,
        usePolyfills: true,
        gracefulDegradation: true
      },
      ...options
    };

    // State management
    this.state = {
      isInitialized: false,
      isMonitoring: false,
      hasPermission: false,
      calibration: {
        motion: { x: 0, y: 0, z: 0, alpha: 0, beta: 0, gamma: 0 },
        orientation: { alpha: 0, beta: 0, gamma: 0 },
        completed: false,
        samples: 0,
        variance: { x: 0, y: 0, z: 0 }
      },
      metrics: {
        activity: {
          level: 0, // 0-1
          intensity: 0, // g
          frequency: 0, // Hz
          type: 'stationary' // stationary, walking, running, shaking
        },
        engagement: {
          level: 0, // 0-1
          stability: 0, // 0-1
          focus: 0, // 0-1
          distraction: 0 // 0-1
        },
        cognitive: {
          load: 0, // 0-1
          stress: 0, // 0-1
          arousal: 0, // 0-1
          valence: 0 // -1 to 1
        },
        environment: {
          light: 0, // 0-1
          proximity: 0, // 0-1
          temperature: null,
          humidity: null
        },
        device: {
          battery: null,
          performance: null,
          orientation: null,
          movement: null
        },
        confidence: 0.5 // 0-1
      },
      history: {
        motion: [],
        orientation: [],
        activity: [],
        events: []
      },
      buffers: {
        acceleration: [],
        rotation: [],
        interval: []
      },
      errors: [],
      startTime: null,
      updateCount: 0
    };

    // Sensor instances
    this.sensors = {
      motion: null,
      orientation: null,
      light: null,
      proximity: null,
      battery: null
    };

    // Processing algorithms
    this.processors = {
      activity: null,
      engagement: null,
      cognitive: null,
      environment: null
    };

    // Event system
    this.events = new EventTarget();
    
    // Initialize
    this.init();
  }

  /**
   * Initialize sensor system
   */
  async init() {
    try {
      console.log('[Eidolon Motion] Initializing...');
      
      // Check compatibility
      if (!this.checkCompatibility()) {
        throw new Error('Device sensors not supported');
      }
      
      // Initialize processors
      this.initProcessors();
      
      // Setup event listeners
      this.setupEventListeners();
      
      // Request permissions
      await this.requestPermissions();
      
      // Start calibration
      await this.startCalibration();
      
      this.state.isInitialized = true;
      console.log('[Eidolon Motion] Initialized successfully');
      this.emit('initialized');
      
    } catch (error) {
      console.error('[Eidolon Motion] Initialization failed:', error);
      this.state.errors.push({ type: 'init', error: error.message, timestamp: Date.now() });
      this.emit('error', { type: 'init', error: error.message });
      
      // Try graceful degradation
      if (this.config.compatibility.gracefulDegradation) {
        this.setupFallbackMode();
      }
    }
  }

  /**
   * Start monitoring sensors
   */
  async start() {
    if (!this.state.isInitialized) {
      throw new Error('Handler not initialized');
    }
    
    if (this.state.isMonitoring) {
      console.warn('[Eidolon Motion] Already monitoring');
      return;
    }
    
    try {
      console.log('[Eidolon Motion] Starting monitoring...');
      
      // Start motion tracking
      if (this.config.sensors.motion.enable) {
        await this.startMotionTracking();
      }
      
      // Start orientation tracking
      if (this.config.sensors.orientation.enable) {
        await this.startOrientationTracking();
      }
      
      // Start environmental sensors
      if (this.config.sensors.environment.enable) {
        await this.startEnvironmentalSensors();
      }
      
      // Start performance monitoring
      if (this.config.sensors.performance.enable) {
        await this.startPerformanceMonitoring();
      }
      
      this.state.isMonitoring = true;
      this.state.startTime = Date.now();
      
      // Start processing loop
      this.startProcessingLoop();
      
      console.log('[Eidolon Motion] Monitoring started');
      this.emit('monitoringStarted');
      
    } catch (error) {
      console.error('[Eidolon Motion] Failed to start monitoring:', error);
      this.emit('error', { type: 'monitoring', error: error.message });
    }
  }

  /**
   * Start motion tracking
   */
  async startMotionTracking() {
    return new Promise((resolve, reject) => {
      if (!('DeviceMotionEvent' in window)) {
        if (this.config.compatibility.fallbackToDeviceOrientation) {
          console.warn('[Eidolon Motion] DeviceMotion not available, falling back');
          this.setupOrientationFallback();
          resolve();
          return;
        }
        reject(new Error('DeviceMotionEvent not supported'));
        return;
      }
      
      const handleMotion = (event) => {
        this.handleMotionEvent(event);
      };
      
      const handleError = (error) => {
        console.error('[Eidolon Motion] Motion error:', error);
        reject(error);
      };
      
      // Request permission if needed (iOS 13+)
      if (typeof DeviceMotionEvent.requestPermission === 'function') {
        DeviceMotionEvent.requestPermission()
          .then(permission => {
            if (permission === 'granted') {
              window.addEventListener('devicemotion', handleMotion);
              this.sensors.motion = { handler: handleMotion };
              this.state.hasPermission = true;
              resolve();
            } else {
              reject(new Error('Motion permission denied'));
            }
          })
          .catch(reject);
      } else {
        // No permission required
        window.addEventListener('devicemotion', handleMotion);
        this.sensors.motion = { handler: handleMotion };
        this.state.hasPermission = true;
        resolve();
      }
    });
  }

  /**
   * Start orientation tracking
   */
  async startOrientationTracking() {
    return new Promise((resolve, reject) => {
      if (!('DeviceOrientationEvent' in window)) {
        reject(new Error('DeviceOrientationEvent not supported'));
        return;
      }
      
      const handleOrientation = (event) => {
        this.handleOrientationEvent(event);
      };
      
      const handleError = (error) => {
        console.error('[Eidolon Motion] Orientation error:', error);
        reject(error);
      };
      
      // Request permission if needed (iOS 13+)
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission()
          .then(permission => {
            if (permission === 'granted') {
              window.addEventListener('deviceorientation', handleOrientation);
              this.sensors.orientation = { handler: handleOrientation };
              resolve();
            } else {
              reject(new Error('Orientation permission denied'));
            }
          })
          .catch(reject);
      } else {
        // No permission required
        window.addEventListener('deviceorientation', handleOrientation);
        this.sensors.orientation = { handler: handleOrientation };
        resolve();
      }
    });
  }

  /**
   * Start environmental sensors
   */
  async startEnvironmentalSensors() {
    try {
      // Ambient Light Sensor
      if (this.config.sensors.environment.light && 'AmbientLightSensor' in window) {
        const sensor = new AmbientLightSensor({ frequency: 10 });
        sensor.addEventListener('reading', () => {
          this.handleLightEvent(sensor.illuminance);
        });
        sensor.start();
        this.sensors.light = sensor;
      }
      
      // Proximity Sensor
      if (this.config.sensors.environment.proximity && 'ProximitySensor' in window) {
        const sensor = new ProximitySensor({ frequency: 10 });
        sensor.addEventListener('reading', () => {
          this.handleProximityEvent(sensor.distance);
        });
        sensor.start();
        this.sensors.proximity = sensor;
      }
      
      // Battery API
      if (this.config.sensors.performance.battery && 'getBattery' in navigator) {
        const battery = await navigator.getBattery();
        battery.addEventListener('levelchange', () => {
          this.handleBatteryEvent(battery.level, battery.charging);
        });
        this.sensors.battery = battery;
        this.handleBatteryEvent(battery.level, battery.charging);
      }
      
    } catch (error) {
      console.warn('[Eidolon Motion] Environmental sensors not available:', error);
    }
  }

  /**
   * Start performance monitoring
   */
  async startPerformanceMonitoring() {
    // Monitor frame rate
    this.performanceMonitor = {
      frameCount: 0,
      lastTime: performance.now(),
      fps: 60,
      
      update: () => {
        this.performanceMonitor.frameCount++;
        const now = performance.now();
        const elapsed = now - this.performanceMonitor.lastTime;
        
        if (elapsed >= 1000) {
          this.performanceMonitor.fps = 
            (this.performanceMonitor.frameCount * 1000) / elapsed;
          this.performanceMonitor.frameCount = 0;
          this.performanceMonitor.lastTime = now;
          
          this.state.metrics.device.performance = {
            fps: this.performanceMonitor.fps,
            timestamp: Date.now()
          };
        }
      }
    };
  }

  /**
   * Main processing loop
   */
  startProcessingLoop() {
    const process = () => {
      if (!this.state.isMonitoring) return;
      
      const frameStart = performance.now();
      
      try {
        // Update performance monitor
        if (this.performanceMonitor) {
          this.performanceMonitor.update();
        }
        
        // Process buffered sensor data
        this.processBufferedData();
        
        // Calculate metrics
        this.calculateMetrics();
        
        // Detect events
        this.detectEvents();
        
        // Emit updates
        this.emitMetrics();
        
        // Clean up old data
        this.cleanupHistory();
        
        // Schedule next frame
        const processingTime = performance.now() - frameStart;
        const targetInterval = 1000 / 30; // 30Hz
        const delay = Math.max(0, targetInterval - processingTime);
        
        setTimeout(() => requestAnimationFrame(process), delay);
        
      } catch (error) {
        console.error('[Eidolon Motion] Processing error:', error);
        this.state.errors.push({ 
          type: 'processing', 
          error: error.message, 
          timestamp: Date.now() 
        });
      }
    };
    
    // Start loop
    requestAnimationFrame(process);
  }

  /**
   * Handle motion events
   */
  handleMotionEvent(event) {
    const now = Date.now();
    
    // Extract acceleration data
    const acceleration = event.acceleration || 
                        event.accelerationIncludingGravity || 
                        { x: 0, y: 0, z: 0 };
    
    // Extract rotation data
    const rotation = event.rotationRate || 
                    { alpha: 0, beta: 0, gamma: 0 };
    
    // Apply calibration if available
    const calibratedAcceleration = this.applyCalibration(acceleration, 'motion');
    const calibratedRotation = this.applyCalibration(rotation, 'rotation');
    
    // Store in buffers
    this.state.buffers.acceleration.push({
      ...calibratedAcceleration,
      timestamp: now
    });
    
    this.state.buffers.rotation.push({
      ...calibratedRotation,
      timestamp: now
    });
    
    // Limit buffer size
    if (this.state.buffers.acceleration.length > 100) {
      this.state.buffers.acceleration.shift();
    }
    if (this.state.buffers.rotation.length > 100) {
      this.state.buffers.rotation.shift();
    }
    
    // Update interval tracking
    if (this.state.buffers.interval.length > 0) {
      const lastTime = this.state.buffers.interval[this.state.buffers.interval.length - 1];
      this.state.buffers.interval.push(now - lastTime);
      if (this.state.buffers.interval.length > 50) {
        this.state.buffers.interval.shift();
      }
    } else {
      this.state.buffers.interval.push(now);
    }
    
    this.state.updateCount++;
  }

  /**
   * Handle orientation events
   */
  handleOrientationEvent(event) {
    const orientation = {
      alpha: event.alpha || 0, // Z-axis rotation [0, 360]
      beta: event.beta || 0,   // X-axis rotation [-180, 180]
      gamma: event.gamma || 0, // Y-axis rotation [-90, 90]
      absolute: event.absolute || false,
      timestamp: Date.now()
    };
    
    // Apply calibration
    const calibrated = this.applyCalibration(orientation, 'orientation');
    
    // Store in history
    this.state.history.orientation.push(calibrated);
    if (this.state.history.orientation.length > 100) {
      this.state.history.orientation.shift();
    }
    
    // Update device orientation in metrics
    this.state.metrics.device.orientation = calibrated;
  }

  /**
   * Handle light events
   */
  handleLightEvent(illuminance) {
    // Convert illuminance (lux) to normalized value [0, 1]
    // Typical ranges: dark room 10-50, office 300-500, sunlight 10,000-100,000
    const normalized = Math.min(1, Math.log10(illuminance + 1) / 5);
    
    this.state.metrics.environment.light = normalized;
    
    // Store in history
    this.state.history.environment = this.state.history.environment || [];
    this.state.history.environment.push({
      type: 'light',
      value: normalized,
      raw: illuminance,
      timestamp: Date.now()
    });
  }

  /**
   * Handle proximity events
   */
  handleProximityEvent(distance) {
    // Distance is usually null (far) or a small number (near)
    const normalized = distance === null ? 0 : 1;
    
    this.state.metrics.environment.proximity = normalized;
    
    // Store in history
    this.state.history.environment.push({
      type: 'proximity',
      value: normalized,
      raw: distance,
      timestamp: Date.now()
    });
  }

  /**
   * Handle battery events
   */
  handleBatteryEvent(level, charging) {
    this.state.metrics.device.battery = {
      level, // 0-1
      charging,
      timestamp: Date.now()
    };
  }

  /**
   * Process buffered sensor data
   */
  processBufferedData() {
    // Process acceleration buffer
    if (this.state.buffers.acceleration.length > 0) {
      const recentAcceleration = this.state.buffers.acceleration.slice(-10);
      
      // Calculate activity metrics
      this.processors.activity.update(recentAcceleration);
      
      // Calculate engagement metrics
      this.processors.engagement.update(recentAcceleration);
      
      // Calculate cognitive metrics
      this.processors.cognitive.update(recentAcceleration);
    }
    
    // Process orientation buffer
    if (this.state.history.orientation.length > 0) {
      const recentOrientation = this.state.history.orientation.slice(-10);
      this.processors.engagement.updateOrientation(recentOrientation);
    }
  }

  /**
   * Calculate comprehensive metrics
   */
  calculateMetrics() {
    // Activity level from acceleration
    this.state.metrics.activity.level = this.calculateActivityLevel();
    this.state.metrics.activity.intensity = this.calculateActivityIntensity();
    this.state.metrics.activity.frequency = this.calculateActivityFrequency();
    this.state.metrics.activity.type = this.classifyActivityType();
    
    // Engagement from motion patterns
    this.state.metrics.engagement.level = this.calculateEngagementLevel();
    this.state.metrics.engagement.stability = this.calculateStability();
    this.state.metrics.engagement.focus = this.calculateFocus();
    this.state.metrics.engagement.distraction = this.calculateDistraction();
    
    // Cognitive state inference
    this.state.metrics.cognitive.load = this.estimateCognitiveLoad();
    this.state.metrics.cognitive.stress = this.estimateStressLevel();
    this.state.metrics.cognitive.arousal = this.estimateArousal();
    this.state.metrics.cognitive.valence = this.estimateValence();
    
    // Confidence score
    this.state.metrics.confidence = this.calculateConfidence();
  }

  /**
   * Calculate activity level (0-1)
   */
  calculateActivityLevel() {
    if (this.state.buffers.acceleration.length < 5) return 0;
    
    const recent = this.state.buffers.acceleration.slice(-5);
    let totalMovement = 0;
    
    for (const acc of recent) {
      const magnitude = Math.sqrt(
        Math.pow(acc.x, 2) + 
        Math.pow(acc.y, 2) + 
        Math.pow(acc.z, 2)
      );
      totalMovement += magnitude;
    }
    
    const avgMovement = totalMovement / recent.length;
    
    // Normalize: 0g = 0, >2g = 1
    return Math.min(1, avgMovement / 2);
  }

  /**
   * Calculate activity intensity (in g)
   */
  calculateActivityIntensity() {
    if (this.state.buffers.acceleration.length === 0) return 0;
    
    const magnitudes = this.state.buffers.acceleration.map(acc => 
      Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z)
    );
    
    // Use 90th percentile to ignore spikes
    magnitudes.sort((a, b) => a - b);
    const index = Math.floor(magnitudes.length * 0.9);
    
    return magnitudes[index] || 0;
  }

  /**
   * Calculate activity frequency (Hz)
   */
  calculateActivityFrequency() {
    if (this.state.buffers.interval.length < 10) return 0;
    
    // Calculate average interval
    const intervals = this.state.buffers.interval;
    const avgInterval = intervals.reduce((a, b) => a + b) / intervals.length;
    
    // Convert to frequency
    return avgInterval > 0 ? 1000 / avgInterval : 0;
  }

  /**
   * Classify activity type
   */
  classifyActivityType() {
    const activityLevel = this.state.metrics.activity.level;
    const intensity = this.state.metrics.activity.intensity;
    const frequency = this.state.metrics.activity.frequency;
    
    if (activityLevel < this.config.processing.thresholds.lowActivity) {
      return 'stationary';
    } else if (activityLevel > this.config.processing.thresholds.highActivity) {
      if (frequency > 3 && intensity > 1.5) {
        return 'running';
      } else if (frequency > 2) {
        return 'walking';
      } else {
        return 'shaking';
      }
    } else {
      return 'light_activity';
    }
  }

  /**
   * Calculate engagement level (0-1)
   */
  calculateEngagementLevel() {
    // Engagement inferred from motion patterns
    const stability = this.state.metrics.engagement.stability;
    const focus = this.state.metrics.engagement.focus;
    
    // High engagement = stable but not too stable (some movement)
    const optimalStability = 0.7;
    const stabilityScore = 1 - Math.abs(stability - optimalStability) * 2;
    
    // Combine with focus
    return Math.min(1, (stabilityScore + focus) / 2);
  }

  /**
   * Calculate stability (0-1, 1 = completely stable)
   */
  calculateStability() {
    if (this.state.buffers.acceleration.length < 10) return 1;
    
    const recent = this.state.buffers.acceleration.slice(-10);
    const variances = { x: 0, y: 0, z: 0 };
    
    // Calculate means
    const means = { x: 0, y: 0, z: 0 };
    for (const acc of recent) {
      means.x += acc.x;
      means.y += acc.y;
      means.z += acc.z;
    }
    means.x /= recent.length;
    means.y /= recent.length;
    means.z /= recent.length;
    
    // Calculate variances
    for (const acc of recent) {
      variances.x += Math.pow(acc.x - means.x, 2);
      variances.y += Math.pow(acc.y - means.y, 2);
      variances.z += Math.pow(acc.z - means.z, 2);
    }
    variances.x /= recent.length;
    variances.y /= recent.length;
    variances.z /= recent.length;
    
    // Combine variances
    const totalVariance = (variances.x + variances.y + variances.z) / 3;
    
    // Convert to stability score (inverse of variance)
    // Variance < 0.01 = very stable, > 0.1 = very unstable
    return Math.max(0, 1 - (totalVariance * 10));
  }

  /**
   * Calculate focus level (0-1)
   */
  calculateFocus() {
    // Focus inferred from orientation stability and minimal movements
    const stability = this.state.metrics.engagement.stability;
    const activity = this.state.metrics.activity.level;
    
    // High focus = high stability, low activity
    const stabilityContribution = stability * 0.7;
    const activityContribution = (1 - activity) * 0.3;
    
    return Math.min(1, stabilityContribution + activityContribution);
  }

  /**
   * Calculate distraction level (0-1)
   */
  calculateDistraction() {
    // Distraction = high activity or low stability
    const activity = this.state.metrics.activity.level;
    const stability = this.state.metrics.engagement.stability;
    
    const activityContribution = activity * 0.6;
    const stabilityContribution = (1 - stability) * 0.4;
    
    return Math.min(1, activityContribution + stabilityContribution);
  }

  /**
   * Estimate cognitive load (0-1)
   */
  estimateCognitiveLoad() {
    // Cognitive load inferred from micro-movements and instability
    const distraction = this.state.metrics.engagement.distraction;
    const activityType = this.state.metrics.activity.type;
    
    let load = distraction * 0.7;
    
    // Adjust based on activity type
    if (activityType === 'shaking') {
      load += 0.2; // Nervous movements
    } else if (activityType === 'stationary') {
      load -= 0.1; // Calm state
    }
    
    return Math.max(0, Math.min(1, load));
  }

  /**
   * Estimate stress level (0-1)
   */
  estimateStressLevel() {
    // Stress inferred from erratic movements and high frequency
    const activityLevel = this.state.metrics.activity.level;
    const activityFrequency = this.state.metrics.activity.frequency;
    const stability = this.state.metrics.engagement.stability;
    
    let stress = 0;
    
    // High frequency, low stability = more stress
    stress += Math.min(1, activityFrequency / 5) * 0.4;
    stress += (1 - stability) * 0.4;
    
    // Sudden movements increase stress
    if (this.detectSuddenMovements()) {
      stress += 0.2;
    }
    
    return Math.max(0, Math.min(1, stress));
  }

  /**
   * Estimate arousal (0-1)
   */
  estimateArousal() {
    // Arousal = overall activation level
    return this.state.metrics.activity.level;
  }

  /**
   * Estimate valence (-1 to 1)
   */
  estimateValence() {
    // Valence from motion patterns (positive = smooth, negative = erratic)
    const stability = this.state.metrics.engagement.stability;
    const activityType = this.state.metrics.activity.type;
    
    let valence = (stability - 0.5) * 2; // -1 to 1
    
    // Adjust based on activity type
    if (activityType === 'walking') {
      valence += 0.2; // Positive rhythmic movement
    } else if (activityType === 'shaking') {
      valence -= 0.3; // Negative nervous movement
    }
    
    return Math.max(-1, Math.min(1, valence));
  }

  /**
   * Detect sudden movements
   */
  detectSuddenMovements() {
    if (this.state.buffers.acceleration.length < 5) return false;
    
    const recent = this.state.buffers.acceleration.slice(-5);
    let suddenCount = 0;
    
    for (let i = 1; i < recent.length; i++) {
      const prev = recent[i-1];
      const curr = recent[i];
      
      const delta = Math.sqrt(
        Math.pow(curr.x - prev.x, 2) +
        Math.pow(curr.y - prev.y, 2) +
        Math.pow(curr.z - prev.z, 2)
      );
      
      if (delta > 0.5) { // Sudden movement threshold
        suddenCount++;
      }
    }
    
    return suddenCount >= 2;
  }

  /**
   * Detect significant events
   */
  detectEvents() {
    const now = Date.now();
    const metrics = this.state.metrics;
    
    // Detect high stress events
    if (metrics.cognitive.stress > this.config.processing.thresholds.highStress) {
      this.recordEvent('high_stress', {
        level: metrics.cognitive.stress,
        duration: this.getEventDuration('high_stress')
      });
    }
    
    // Detect high focus events
    if (metrics.engagement.focus > this.config.processing.thresholds.highFocus) {
      this.recordEvent('high_focus', {
        level: metrics.engagement.focus,
        duration: this.getEventDuration('high_focus')
      });
    }
    
    // Detect activity changes
    const lastActivity = this.state.history.activity[this.state.history.activity.length - 1];
    if (lastActivity && Math.abs(metrics.activity.level - lastActivity.level) > 0.3) {
      this.recordEvent('activity_change', {
        from: lastActivity.type,
        to: metrics.activity.type,
        delta: metrics.activity.level - lastActivity.level
      });
    }
    
    // Store current activity in history
    this.state.history.activity.push({
      level: metrics.activity.level,
      type: metrics.activity.type,
      timestamp: now
    });
    
    if (this.state.history.activity.length > 100) {
      this.state.history.activity.shift();
    }
  }

  /**
   * Record an event
   */
  recordEvent(type, data) {
    const event = {
      type,
      ...data,
      timestamp: Date.now(),
      metrics: { ...this.state.metrics }
    };
    
    this.state.history.events.push(event);
    
    // Keep only recent events
    if (this.state.history.events.length > 50) {
      this.state.history.events.shift();
    }
    
    // Emit event
    this.emit('event', event);
  }

  /**
   * Get duration of ongoing event
   */
  getEventDuration(eventType) {
    const events = this.state.history.events.filter(e => e.type === eventType);
    if (events.length === 0) return 0;
    
    const lastEvent = events[events.length - 1];
    return Date.now() - lastEvent.timestamp;
  }

  /**
   * Calculate confidence score
   */
  calculateConfidence() {
    let confidence = 0.5; // Base confidence
    
    // More data = more confidence
    const dataAmount = Math.min(1, this.state.updateCount / 100);
    confidence += dataAmount * 0.3;
    
    // Stable readings = more confidence
    const stability = this.state.metrics.engagement.stability;
    confidence += stability * 0.2;
    
    // Recent updates = more confidence
    const lastUpdate = this.state.buffers.acceleration.length > 0 ? 
      Date.now() - this.state.buffers.acceleration[this.state.buffers.acceleration.length - 1].timestamp : 
      1000;
    
    const recency = Math.max(0, 1 - (lastUpdate / 5000)); // 5 second window
    confidence += recency * 0.2;
    
    return Math.max(0, Math.min(1, confidence));
  }

  /**
   * Emit metrics to listeners
   */
  emitMetrics() {
    this.emit('metrics', {
      ...this.state.metrics,
      timestamp: Date.now(),
      updateCount: this.state.updateCount,
      monitoringDuration: Date.now() - this.state.startTime
    });
  }

  /**
   * Clean up old history data
   */
  cleanupHistory() {
    const now = Date.now();
    const maxAge = 60000; // 1 minute
    
    // Clean motion history
    this.state.history.motion = this.state.history.motion.filter(
      entry => now - entry.timestamp < maxAge
    );
    
    // Clean orientation history
    this.state.history.orientation = this.state.history.orientation.filter(
      entry => now - entry.timestamp < maxAge
    );
  }

  /**
   * Stop monitoring
   */
  stop() {
    if (!this.state.isMonitoring) return;
    
    console.log('[Eidolon Motion] Stopping monitoring...');
    
    // Remove event listeners
    if (this.sensors.motion) {
      window.removeEventListener('devicemotion', this.sensors.motion.handler);
    }
    
    if (this.sensors.orientation) {
      window.removeEventListener('deviceorientation', this.sensors.orientation.handler);
    }
    
    // Stop environmental sensors
    Object.values(this.sensors).forEach(sensor => {
      if (sensor && typeof sensor.stop === 'function') {
        sensor.stop();
      }
    });
    
    // Clear sensors
    this.sensors = {};
    
    // Update state
    this.state.isMonitoring = false;
    
    console.log('[Eidolon Motion] Monitoring stopped');
    this.emit('monitoringStopped');
  }

  /**
   * Calibration methods
   */
  async startCalibration() {
    if (this.state.calibration.completed) return;
    
    console.log('[Eidolon Motion] Starting calibration...');
    this.emit('calibrationStarted');
    
    return new Promise((resolve) => {
      const calibrationInterval = setInterval(() => {
        if (this.state.calibration.samples >= this.config.sensors.motion.calibrationSamples) {
          clearInterval(calibrationInterval);
          this.finalizeCalibration();
          console.log('[Eidolon Motion] Calibration completed');
          this.emit('calibrationCompleted', this.state.calibration);
          resolve();
        } else {
          this.collectCalibrationSample();
        }
      }, 10); // 100Hz sampling for calibration
    });
  }

  collectCalibrationSample() {
    if (this.state.buffers.acceleration.length === 0) return;
    
    const latest = this.state.buffers.acceleration[this.state.buffers.acceleration.length - 1];
    
    // Update running averages
    const n = this.state.calibration.samples;
    this.state.calibration.motion.x = (this.state.calibration.motion.x * n + latest.x) / (n + 1);
    this.state.calibration.motion.y = (this.state.calibration.motion.y * n + latest.y) / (n + 1);
    this.state.calibration.motion.z = (this.state.calibration.motion.z * n + latest.z) / (n + 1);
    
    // Update variance
    if (n > 0) {
      const dx = latest.x - this.state.calibration.motion.x;
      const dy = latest.y - this.state.calibration.motion.y;
      const dz = latest.z - this.state.calibration.motion.z;
      
      this.state.calibration.variance.x = (this.state.calibration.variance.x * n + dx * dx) / (n + 1);
      this.state.calibration.variance.y = (this.state.calibration.variance.y * n + dy * dy) / (n + 1);
      this.state.calibration.variance.z = (this.state.calibration.variance.z * n + dz * dz) / (n + 1);
    }
    
    this.state.calibration.samples++;
    
    // Emit progress
    if (this.state.calibration.samples % 10 === 0) {
      this.emit('calibrationProgress', {
        samples: this.state.calibration.samples,
        total: this.config.sensors.motion.calibrationSamples,
        progress: this.state.calibration.samples / this.config.sensors.motion.calibrationSamples
      });
    }
  }

  finalizeCalibration() {
    // Calculate final calibration values
    this.state.calibration.completed = true;
    
    // Gravity calibration for z-axis (assuming device is flat during calibration)
    this.state.calibration.motion.z -= 9.81; // Remove gravity
    
    console.log('[Eidolon Motion] Calibration values:', this.state.calibration);
  }

  applyCalibration(data, type) {
    if (!this.state.calibration.completed) return data;
    
    const calibrated = { ...data };
    
    if (type === 'motion' || type === 'rotation') {
      calibrated.x -= this.state.calibration.motion.x;
      calibrated.y -= this.state.calibration.motion.y;
      calibrated.z -= this.state.calibration.motion.z;
    } else if (type === 'orientation') {
      calibrated.alpha -= this.state.calibration.orientation.alpha;
      calibrated.beta -= this.state.calibration.orientation.beta;
      calibrated.gamma -= this.state.calibration.orientation.gamma;
    }
    
    return calibrated;
  }

  /**
   * Utility methods
   */
  checkCompatibility() {
    const requiredAPIs = [
      'DeviceMotionEvent',
      'DeviceOrientationEvent'
    ];
    
    for (const api of requiredAPIs) {
      if (!(api in window)) {
        console.warn(`[Eidolon Motion] ${api} not supported`);
        
        if (this.config.compatibility.fallbackToDeviceOrientation && api === 'DeviceMotionEvent') {
          // We can fallback to orientation only
          continue;
        }
        
        if (this.config.compatibility.gracefulDegradation) {
          return false; // Will trigger fallback mode
        }
        
        throw new Error(`${api} not supported`);
      }
    }
    
    return true;
  }

  setupFallbackMode() {
    console.log('[Eidolon Motion] Setting up fallback mode');
    
    // Use only orientation data
    this.config.sensors.motion.enable = false;
    this.config.sensors.orientation.enable = true;
    
    // Reduce feature extraction
    this.config.processing.features.activityLevel = false;
    this.config.processing.features.cognitiveLoad = false;
    
    this.state.isInitialized = true;
    this.emit('fallbackModeActivated');
  }

  setupOrientationFallback() {
    // Use orientation events to infer motion
    const handleOrientation = (event) => {
      // Convert orientation changes to pseudo-acceleration
      const pseudoAcceleration = {
        x: Math.sin(event.beta * Math.PI / 180),
        y: Math.sin(event.gamma * Math.PI / 180),
        z: Math.cos(event.beta * Math.PI / 180) * Math.cos(event.gamma * Math.PI / 180),
        timestamp: Date.now()
      };
      
      this.state.buffers.acceleration.push(pseudoAcceleration);
      if (this.state.buffers.acceleration.length > 100) {
        this.state.buffers.acceleration.shift();
      }
      
      this.handleOrientationEvent(event);
    };
    
    window.addEventListener('deviceorientation', handleOrientation);
    this.sensors.orientation = { handler: handleOrientation };
  }

  async requestPermissions() {
    // iOS 13+ requires explicit permission
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        const motionPermission = await DeviceMotionEvent.requestPermission();
        const orientationPermission = await DeviceOrientationEvent.requestPermission();
        
        this.state.hasPermission = 
          motionPermission === 'granted' && 
          orientationPermission === 'granted';
        
        if (!this.state.hasPermission) {
          throw new Error('Sensor permissions denied');
        }
      } catch (error) {
        throw new Error(`Permission request failed: ${error.message}`);
      }
    }
  }

  initProcessors() {
    this.processors.activity = {
      buffer: [],
      update: (data) => {
        this.processors.activity.buffer = data;
      }
    };
    
    this.processors.engagement = {
      buffer: [],
      update: (data) => {
        this.processors.engagement.buffer = data;
      },
      updateOrientation: (data) => {
        // Process orientation for engagement
      }
    };
    
    this.processors.cognitive = {
      buffer: [],
      update: (data) => {
        this.processors.cognitive.buffer = data;
      }
    };
    
    this.processors.environment = {
      buffer: [],
      update: (data) => {
        this.processors.environment.buffer = data;
      }
    };
  }

  setupEventListeners() {
    // Setup global event listeners if needed
    window.addEventListener('blur', () => {
      this.recordEvent('window_blur', {});
    });
    
    window.addEventListener('focus', () => {
      this.recordEvent('window_focus', {});
    });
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
      calibration: this.state.calibration.completed,
      confidence: this.state.metrics.confidence,
      timestamp: Date.now()
    };
  }

  getRawData() {
    return {
      buffers: {
        acceleration: [...this.state.buffers.acceleration],
        rotation: [...this.state.buffers.rotation],
        interval: [...this.state.buffers.interval]
      },
      history: {
        motion: [...this.state.history.motion],
        orientation: [...this.state.history.orientation],
        activity: [...this.state.history.activity],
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

  isMonitoring() {
    return this.state.isMonitoring;
  }

  hasSensorPermission() {
    return this.state.hasPermission;
  }

  recalibrate() {
    this.state.calibration = {
      motion: { x: 0, y: 0, z: 0, alpha: 0, beta: 0, gamma: 0 },
      orientation: { alpha: 0, beta: 0, gamma: 0 },
      completed: false,
      samples: 0,
      variance: { x: 0, y: 0, z: 0 }
    };
    
    return this.startCalibration();
  }

  destroy() {
    this.stop();
    
    // Clear all buffers and state
    this.state.buffers.acceleration = [];
    this.state.buffers.rotation = [];
    this.state.buffers.interval = [];
    this.state.history.motion = [];
    this.state.history.orientation = [];
    this.state.history.activity = [];
    this.state.history.events = [];
    
    // Clear events
    this.events = new EventTarget();
    
    console.log('[Eidolon Motion] Destroyed');
  }
}

// Factory function
export function createDeviceMotionHandler(options = {}) {
  return new DeviceMotionHandler(options);
}

// Polyfills for older browsers
if (typeof window !== 'undefined') {
  if (!window.DeviceMotionEvent && typeof window.orientation !== 'undefined') {
    // Polyfill for devices without DeviceMotionEvent but with orientation
    window.DeviceMotionEvent = class {
      static requestPermission() {
        return Promise.resolve('granted');
      }
    };
  }
}

// Default export
export default DeviceMotionHandler;