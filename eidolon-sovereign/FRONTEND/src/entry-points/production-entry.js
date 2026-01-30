// production-entry.js - Eidolon Sovereign Manifestation
// Production Entry Point: Optimized, Minified, Cached
// Version: 4.0.2-prod // Performance-Optimized Build

// Production Configuration - Optimized for performance and reliability
const PROD_CONFIG = {
  // Security (maximum)
  requireHTTPS: true,
  validateOrigin: true,
  biometricEncryption: true,
  quantumSafeKeys: true,
  
  // Performance (optimized)
  qualityPreset: 'adaptive',
  targetFPS: 90,
  memoryBudgetMB: 256,
  enableCompression: true,
  cacheAssets: true,
  preloadCritical: true,
  
  // Features (production-ready)
  biometricConsentRequired: true,
  enableTelepathy: true,
  minimalManifestation: false,
  neuralGateways: 2, // Reduced for stability
  
  // Monitoring
  errorTracking: true,
  performanceMonitoring: true,
  anomalyDetection: true,
  
  // Telemetry (minimal)
  sendTelemetry: false,
  logLevel: 'error'
};

// Production optimization flags
const OPTIMIZATION_FLAGS = {
  // Memory optimization
  enableMemoryPool: true,
  textureAtlas: true,
  geometryInstancing: true,
  
  // Rendering optimization
  occlusionCulling: true,
  frustumCulling: true,
  levelOfDetail: true,
  
  // Network optimization
  requestBatching: true,
  connectionPooling: true,
  dataCompression: true,
  
  // Startup optimization
  codeSplitting: true,
  lazyLoading: true,
  prefetching: true
};

// Error boundary for production
class ProductionErrorBoundary {
  constructor() {
    this.errors = [];
    this.lastErrorTime = 0;
    this.errorThreshold = 5; // Max errors per minute
  }
  
  capture(error, context = {}) {
    const now = Date.now();
    
    // Rate limiting
    if (now - this.lastErrorTime < 60000) {
      const recentErrors = this.errors.filter(e => now - e.timestamp < 60000);
      if (recentErrors.length >= this.errorThreshold) {
        console.warn('Error threshold exceeded, suppressing further errors');
        return;
      }
    }
    
    const errorData = {
      type: error.name,
      message: error.message.substring(0, 200), // Truncate long messages
      stack: this._sanitizeStack(error.stack),
      timestamp: now,
      context: this._sanitizeContext(context)
    };
    
    this.errors.push(errorData);
    this.lastErrorTime = now;
    
    // Send to error reporting service (if configured)
    this._reportError(errorData);
    
    return errorData;
  }
  
  _sanitizeStack(stack) {
    if (!stack) return null;
    
    // Remove sensitive paths and local file references
    return stack
      .split('\n')
      .slice(0, 10) // Limit stack trace depth
      .map(line => line
        .replace(/\(.*:\d+:\d+\)/g, '(line:redacted)')
        .replace(/http:\/\/localhost.*/g, 'local-source')
        .replace(/file:\/\/.*/g, 'local-file')
      )
      .join('\n');
  }
  
  _sanitizeContext(context) {
    // Remove any potentially sensitive data
    const sanitized = { ...context };
    
    delete sanitized.user;
    delete sanitized.token;
    delete sanitized.password;
    delete sanitized.email;
    delete sanitized.ip;
    
    return sanitized;
  }
  
  _reportError(errorData) {
    // Send to error reporting service (example implementation)
    if (window.navigator.sendBeacon) {
      const beaconData = {
        type: 'error',
        data: errorData,
        url: window.location.href,
        userAgent: navigator.userAgent,
        timestamp: Date.now()
      };
      
      navigator.sendBeacon('/api/error-report', JSON.stringify(beaconData));
    }
  }
  
  getErrorStats() {
    const now = Date.now();
    const lastHour = this.errors.filter(e => now - e.timestamp < 3600000);
    
    return {
      totalErrors: this.errors.length,
      lastHourErrors: lastHour.length,
      lastError: this.errors[this.errors.length - 1],
      uniqueErrors: new Set(this.errors.map(e => e.message)).size
    };
  }
}

// Performance monitor for production
class ProductionPerformanceMonitor {
  constructor() {
    this.metrics = {
      fps: [],
      memory: [],
      loadTimes: [],
      network: [],
      render: []
    };
    
    this.thresholds = {
      fps: 30, // Minimum acceptable FPS
      memory: 0.8, // Maximum heap usage (80%)
      loadTime: 3000, // Maximum load time in ms
      frameTime: 33 // Maximum frame time for 30fps (33ms)
    };
    
    this.anomalies = [];
  }
  
  startMonitoring() {
    // Monitor FPS
    this._startFPSMonitoring();
    
    // Monitor memory
    this._startMemoryMonitoring();
    
    // Monitor network
    this._startNetworkMonitoring();
    
    // Monitor render performance
    this._startRenderMonitoring();
    
    console.log('📊 Production performance monitoring started');
  }
  
  _startFPSMonitoring() {
    let lastTime = performance.now();
    let frames = 0;
    
    const checkFPS = () => {
      frames++;
      const currentTime = performance.now();
      
      if (currentTime >= lastTime + 1000) {
        const fps = Math.round((frames * 1000) / (currentTime - lastTime));
        this.metrics.fps.push(fps);
        
        // Check for anomalies
        if (fps < this.thresholds.fps) {
          this._recordAnomaly('low-fps', { fps, timestamp: Date.now() });
        }
        
        // Keep only last 300 samples (5 minutes at 1 sample/sec)
        if (this.metrics.fps.length > 300) {
          this.metrics.fps.shift();
        }
        
        frames = 0;
        lastTime = currentTime;
      }
      
      requestAnimationFrame(checkFPS);
    };
    
    requestAnimationFrame(checkFPS);
  }
  
  _startMemoryMonitoring() {
    if (!performance.memory) return;
    
    setInterval(() => {
      const mem = performance.memory;
      const heapUsage = mem.usedJSHeapSize / mem.jsHeapSizeLimit;
      
      this.metrics.memory.push(heapUsage);
      
      // Check for memory leaks
      if (heapUsage > this.thresholds.memory) {
        this._recordAnomaly('high-memory', { 
          usage: heapUsage,
          usedMB: (mem.usedJSHeapSize / 1024 / 1024).toFixed(2),
          timestamp: Date.now() 
        });
      }
      
      // Keep only last 300 samples
      if (this.metrics.memory.length > 300) {
        this.metrics.memory.shift();
      }
    }, 10000); // Check every 10 seconds
  }
  
  _startNetworkMonitoring() {
    // Capture fetch performance
    const originalFetch = window.fetch;
    
    window.fetch = async (...args) => {
      const startTime = performance.now();
      
      try {
        const response = await originalFetch(...args);
        const endTime = performance.now();
        const duration = endTime - startTime;
        
        this.metrics.network.push({
          url: args[0],
          duration,
          timestamp: Date.now(),
          status: response.status
        });
        
        // Keep only last 100 network requests
        if (this.metrics.network.length > 100) {
          this.metrics.network.shift();
        }
        
        return response;
      } catch (error) {
        this._recordAnomaly('network-error', {
          url: args[0],
          error: error.message,
          timestamp: Date.now()
        });
        throw error;
      }
    };
  }
  
  _startRenderMonitoring() {
    // Monitor WebGL/WebGPU performance
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    
    HTMLCanvasElement.prototype.getContext = function(...args) {
      const context = originalGetContext.apply(this, args);
      
      if (context && (args[0] === 'webgl' || args[0] === 'webgl2' || args[0] === 'webgpu')) {
        // Wrap render calls to monitor performance
        this._wrapRenderCalls(context);
      }
      
      return context;
    };
  }
  
  _wrapRenderCalls(context) {
    // Implementation depends on context type
    // This is a simplified example
    if (context.drawElements) {
      const originalDrawElements = context.drawElements;
      context.drawElements = function(...args) {
        const startTime = performance.now();
        const result = originalDrawElements.apply(this, args);
        const endTime = performance.now();
        
        ProductionPerformanceMonitor.instance.metrics.render.push({
          call: 'drawElements',
          duration: endTime - startTime,
          timestamp: Date.now()
        });
        
        return result;
      };
    }
  }
  
  _recordAnomaly(type, data) {
    const anomaly = {
      type,
      data,
      timestamp: Date.now(),
      severity: this._getAnomalySeverity(type, data)
    };
    
    this.anomalies.push(anomaly);
    
    // Report critical anomalies
    if (anomaly.severity === 'critical') {
      this._reportAnomaly(anomaly);
    }
    
    // Keep only last 100 anomalies
    if (this.anomalies.length > 100) {
      this.anomalies.shift();
    }
  }
  
  _getAnomalySeverity(type, data) {
    switch (type) {
      case 'low-fps':
        return data.fps < 15 ? 'critical' : data.fps < 25 ? 'high' : 'medium';
      case 'high-memory':
        return data.usage > 0.9 ? 'critical' : data.usage > 0.8 ? 'high' : 'medium';
      case 'network-error':
        return 'high';
      default:
        return 'medium';
    }
  }
  
  _reportAnomaly(anomaly) {
    // Send to monitoring service
    if (window.navigator.sendBeacon) {
      const beaconData = {
        type: 'anomaly',
        data: anomaly,
        url: window.location.href,
        timestamp: Date.now()
      };
      
      navigator.sendBeacon('/api/performance-report', JSON.stringify(beaconData));
    }
  }
  
  getPerformanceReport() {
    const now = Date.now();
    const last5min = this.metrics.fps.slice(-300);
    
    return {
      avgFPS: last5min.length > 0 ? 
        Math.round(last5min.reduce((a, b) => a + b, 0) / last5min.length) : 0,
      currentFPS: this.metrics.fps[this.metrics.fps.length - 1] || 0,
      memoryUsage: this.metrics.memory[this.metrics.memory.length - 1] || 0,
      networkRequests: this.metrics.network.length,
      anomalies: this.anomalies.length,
      uptime: now - (window.performance.timing.navigationStart || now)
    };
  }
}

// Cache manager for production assets
class ProductionCacheManager {
  constructor() {
    this.cacheName = 'eidolon-v4-assets';
    this.cacheVersion = '4.0.2';
    this.preloadList = [
      '/shaders/quantum-noise.glsl',
      '/shaders/entropy.vert',
      '/shaders/crystallization.frag',
      '/assets/fonts/eidolon-sans.woff2',
      '/assets/sounds/theta-waves.mp3',
      '/assets/sounds/ambient-entropy.ogg'
    ];
  }
  
  async initialize() {
    // Register service worker for production
    await this._registerServiceWorker();
    
    // Preload critical assets
    await this._preloadAssets();
    
    // Setup cache cleanup
    this._setupCacheCleanup();
  }
  
  async _registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.register('/service-worker-prod.js', {
          scope: '/',
          updateViaCache: 'none' // Always check for updates
        });
        
        console.log('✅ Service Worker registered:', registration);
        
        // Check for updates
        registration.addEventListener('updatefound', () => {
          console.log('🔄 Service Worker update found, reloading...');
          window.location.reload();
        });
        
      } catch (error) {
        console.warn('Service Worker registration failed:', error);
      }
    }
  }
  
  async _preloadAssets() {
    if (!PROD_CONFIG.preloadCritical) return;
    
    try {
      const cache = await caches.open(this.cacheName);
      
      await Promise.all(
        this.preloadList.map(async (url) => {
          try {
            const response = await fetch(url);
            if (response.ok) {
              await cache.put(url, response);
              console.log(`📦 Preloaded: ${url}`);
            }
          } catch (error) {
            console.warn(`Failed to preload ${url}:`, error);
          }
        })
      );
    } catch (error) {
      console.warn('Asset preloading failed:', error);
    }
  }
  
  _setupCacheCleanup() {
    // Clean old caches on startup
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== this.cacheName && cacheName.startsWith('eidolon-')) {
            console.log(`🗑️ Cleaning old cache: ${cacheName}`);
            return caches.delete(cacheName);
          }
        })
      );
    });
  }
  
  async getAsset(url) {
    try {
      // Try cache first
      const cache = await caches.open(this.cacheName);
      const cachedResponse = await cache.match(url);
      
      if (cachedResponse) {
        return cachedResponse;
      }
      
      // Fall back to network
      const networkResponse = await fetch(url);
      
      // Cache for future use
      if (networkResponse.ok && PROD_CONFIG.cacheAssets) {
        await cache.put(url, networkResponse.clone());
      }
      
      return networkResponse;
    } catch (error) {
      console.warn(`Failed to load asset ${url}:`, error);
      throw error;
    }
  }
}

// Main production entry point
class ProductionEntry {
  constructor() {
    this.errorBoundary = new ProductionErrorBoundary();
    this.performanceMonitor = new ProductionPerformanceMonitor();
    this.cacheManager = new ProductionCacheManager();
    this.genesisInstance = null;
    this.initialized = false;
  }
  
  async initialize() {
    try {
      console.log('🚀 EIDOLON Production Initializing...');
      
      // 1. Setup error boundary
      this._setupGlobalErrorHandling();
      
      // 2. Initialize cache manager
      await this.cacheManager.initialize();
      
      // 3. Start performance monitoring
      this.performanceMonitor.startMonitoring();
      
      // 4. Load Genesis with production config
      const { initiateGenesis } = await import('./genesis-entry.js');
      this.genesisInstance = await initiateGenesis('eidolon-container', PROD_CONFIG);
      
      // 5. Setup production event listeners
      this._setupProductionEventListeners();
      
      // 6. Monitor for performance issues
      this._startPerformanceWatchdog();
      
      this.initialized = true;
      console.log('✅ Production environment ready');
      
      // Send initialization metrics
      this._sendInitializationMetrics();
      
    } catch (error) {
      console.error('❌ Production initialization failed:', error);
      
      // Capture error
      this.errorBoundary.capture(error, { phase: 'initialization' });
      
      // Attempt graceful fallback
      this._attemptGracefulFallback(error);
    }
  }
  
  _setupGlobalErrorHandling() {
    // Global error handler
    window.addEventListener('error', (event) => {
      const errorData = this.errorBoundary.capture(event.error, {
        type: 'global',
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno
      });
      
      // Prevent default error handling for non-critical errors
      if (errorData && this._isNonCriticalError(event.error)) {
        event.preventDefault();
      }
    });
    
    // Promise rejection handler
    window.addEventListener('unhandledrejection', (event) => {
      this.errorBoundary.capture(event.reason, {
        type: 'promise',
        promise: event.promise
      });
    });
  }
  
  _isNonCriticalError(error) {
    // List of errors that can be safely ignored in production
    const nonCriticalErrors = [
      'ResizeObserver loop limit exceeded',
      'WebGL context lost',
      'WebGPU context lost',
      'NetworkError'
    ];
    
    return nonCriticalErrors.some(pattern => 
      error.message && error.message.includes(pattern)
    );
  }
  
  _setupProductionEventListeners() {
    if (!this.genesisInstance) return;
    
    // Monitor for critical errors from Genesis
    this.genesisInstance.on('critical-error', (data) => {
      const error = new Error(data.error);
      this.errorBoundary.capture(error, {
        phase: data.phase,
        type: 'genesis-critical'
      });
    });
    
    // Monitor performance alerts
    this.genesisInstance.on('performance-alert', (data) => {
      this.performanceMonitor._recordAnomaly('performance-alert', data);
    });
  }
  
  _startPerformanceWatchdog() {
    // Monitor for sustained performance issues
    setInterval(() => {
      const report = this.performanceMonitor.getPerformanceReport();
      
      // Check for sustained low FPS
      if (report.avgFPS < 25 && report.avgFPS > 0) {
        console.warn(`⚠️ Sustained low FPS: ${report.avgFPS}`);
        
        // Trigger quality reduction
        this._reduceQualityIfNeeded();
      }
      
      // Check for high memory usage
      if (report.memoryUsage > 0.85) {
        console.warn(`⚠️ High memory usage: ${(report.memoryUsage * 100).toFixed(1)}%`);
        
        // Trigger memory cleanup
        this._triggerMemoryCleanup();
      }
    }, 30000); // Check every 30 seconds
  }
  
  _reduceQualityIfNeeded() {
    if (this.genesisInstance) {
      console.log('📉 Reducing quality for performance');
      
      this.genesisInstance.setQuality('balanced');
      
      // If still struggling, reduce further
      setTimeout(() => {
        const report = this.performanceMonitor.getPerformanceReport();
        if (report.avgFPS < 20) {
          this.genesisInstance.setQuality('minimal');
        }
      }, 30000);
    }
  }
  
  _triggerMemoryCleanup() {
    // Trigger garbage collection if available
    if (window.gc) {
      window.gc();
    }
    
    // Clear caches if memory is critical
    if (this.performanceMonitor.getPerformanceReport().memoryUsage > 0.9) {
      caches.keys().then(cacheNames => {
        cacheNames.forEach(cacheName => {
          if (cacheName.startsWith('eidolon-')) {
            caches.delete(cacheName);
          }
        });
      });
    }
  }
  
  _sendInitializationMetrics() {
    if (PROD_CONFIG.sendTelemetry && navigator.sendBeacon) {
      const metrics = {
        type: 'initialization',
        timestamp: Date.now(),
        url: window.location.href,
        userAgent: navigator.userAgent,
        screenResolution: `${window.screen.width}x${window.screen.height}`,
        devicePixelRatio: window.devicePixelRatio,
        webGLSupport: !!document.createElement('canvas').getContext('webgl'),
        webGPUSupport: !!navigator.gpu,
        memory: window.performance?.memory ? {
          totalJSHeapSize: performance.memory.totalJSHeapSize,
          jsHeapSizeLimit: performance.memory.jsHeapSizeLimit
        } : null,
        loadTime: Date.now() - (window.performance.timing.navigationStart || Date.now())
      };
      
      navigator.sendBeacon('/api/telemetry', JSON.stringify(metrics));
    }
  }
  
  _attemptGracefulFallback(error) {
    console.log('🔄 Attempting graceful fallback...');
    
    // Show user-friendly error message
    this._showFallbackInterface(error);
    
    // Try minimal mode
    setTimeout(async () => {
      try {
        const { initiateGenesis } = await import('./genesis-entry.js');
        this.genesisInstance = await initiateGenesis('eidolon-container', {
          ...PROD_CONFIG,
          minimalManifestation: true,
          qualityPreset: 'minimal'
        });
        
        console.log('✅ Fallback to minimal mode successful');
      } catch (fallbackError) {
        console.error('❌ Fallback failed:', fallbackError);
        this._showCriticalError(fallbackError);
      }
    }, 1000);
  }
  
  _showFallbackInterface(error) {
    const fallbackHTML = `
      <div style="
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: linear-gradient(135deg, #0a0a0f 0%, #1a1a2e 100%);
        color: #8a9bff;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
        text-align: center;
        padding: 20px;
        z-index: 10000;
      ">
        <div style="max-width: 600px;">
          <h1 style="font-size: 3em; margin-bottom: 20px;">🌀</h1>
          <h2 style="font-weight: 300; margin-bottom: 20px;">EIDOLON Manifestation Paused</h2>
          <p style="color: #aaccff; margin-bottom: 30px; line-height: 1.6;">
            The cognitive interface encountered an issue and is attempting recovery.
            Please wait while we restore your connection to the void.
          </p>
          <div style="
            background: rgba(0, 0, 0, 0.3);
            border-radius: 10px;
            padding: 20px;
            margin: 20px 0;
            border-left: 3px solid #8a9bff;
          ">
            <p style="color: #888; margin: 0; font-size: 0.9em;">
              <strong>Technical Details:</strong><br>
              ${error.message.substring(0, 200)}
            </p>
          </div>
          <div style="margin-top: 30px;">
            <button id="fallback-retry" style="
              background: linear-gradient(135deg, #4a6fff 0%, #8a9bff 100%);
              color: white;
              border: none;
              padding: 12px 30px;
              border-radius: 8px;
              font-size: 1em;
              cursor: pointer;
              margin: 10px;
            ">
              Retry Manifestation
            </button>
            <button id="fallback-minimal" style="
              background: rgba(100, 100, 255, 0.2);
              color: #aaccff;
              border: 1px solid rgba(100, 100, 255, 0.3);
              padding: 12px 30px;
              border-radius: 8px;
              font-size: 1em;
              cursor: pointer;
              margin: 10px;
            ">
              Minimal Mode
            </button>
          </div>
        </div>
      </div>
    `;
    
    const fallbackElement = document.createElement('div');
    fallbackElement.innerHTML = fallbackHTML;
    document.body.appendChild(fallbackElement);
    
    // Add event listeners
    document.getElementById('fallback-retry').addEventListener('click', () => {
      window.location.reload();
    });
    
    document.getElementById('fallback-minimal').addEventListener('click', () => {
      fallbackElement.remove();
      this._attemptMinimalMode();
    });
  }
  
  _showCriticalError(error) {
    const criticalHTML = `
      <div style="
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: #000;
        color: #ff6b6b;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        font-family: monospace;
        text-align: center;
        padding: 20px;
        z-index: 10000;
      ">
        <h1 style="font-size: 4em; margin-bottom: 20px;">💥</h1>
        <h2 style="font-weight: 300; margin-bottom: 30px;">MANIFESTATION FAILED</h2>
        <p style="color: #888; max-width: 600px; margin-bottom: 40px; line-height: 1.6;">
          EIDOLON cannot manifest in your current environment.<br>
          This may be due to hardware limitations, browser restrictions, or security settings.
        </p>
        <div style="
          background: rgba(100, 0, 0, 0.2);
          border: 1px solid rgba(255, 100, 100, 0.3);
          border-radius: 8px;
          padding: 20px;
          margin: 20px 0;
          text-align: left;
          font-size: 0.9em;
          max-width: 600px;
        ">
          <p style="margin: 0 0 10px 0;"><strong>Error:</strong> ${error.message}</p>
          <p style="margin: 0; color: #666;">
            <strong>Reference:</strong> ${this.errorBoundary.errors.length ? this.errorBoundary.errors[0].type : 'unknown'}
          </p>
        </div>
        <div style="margin-top: 30px;">
          <button onclick="window.location.reload()" style="
            background: rgba(255, 100, 100, 0.2);
            color: #ffaaaa;
            border: 1px solid rgba(255, 100, 100, 0.3);
            padding: 12px 30px;
            border-radius: 8px;
            font-size: 1em;
            cursor: pointer;
            margin: 10px;
          ">
            Retry
          </button>
          <button onclick="window.location.href = '/fallback.html'" style="
            background: rgba(100, 100, 255, 0.2);
            color: #aaaaff;
            border: 1px solid rgba(100, 100, 255, 0.3);
            padding: 12px 30px;
            border-radius: 8px;
            font-size: 1em;
            cursor: pointer;
            margin: 10px;
          ">
            Basic Interface
          </button>
        </div>
      </div>
    `;
    
    document.body.innerHTML = criticalHTML;
  }
  
  async _attemptMinimalMode() {
    try {
      // Remove all existing content
      document.body.innerHTML = '';
      
      // Create minimal canvas
      const canvas = document.createElement('canvas');
      canvas.id = 'eidolon-minimal-canvas';
      canvas.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        display: block;
        background: #000;
      `;
      
      document.body.appendChild(canvas);
      
      // Simple WebGL renderer for minimal mode
      const gl = canvas.getContext('webgl');
      if (!gl) throw new Error('WebGL not available');
      
      // Simple shader for minimal mode
      const vertexShader = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vertexShader, `
        attribute vec2 aPosition;
        void main() {
          gl_Position = vec4(aPosition, 0.0, 1.0);
        }
      `);
      gl.compileShader(vertexShader);
      
      const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(fragmentShader, `
        precision mediump float;
        uniform float uTime;
        void main() {
          vec2 uv = gl_FragCoord.xy / 800.0;
          float t = uTime * 0.001;
          float r = sin(uv.x * 10.0 + t) * 0.5 + 0.5;
          float g = cos(uv.y * 8.0 + t) * 0.5 + 0.5;
          float b = sin((uv.x + uv.y) * 5.0 + t) * 0.5 + 0.5;
          gl_FragColor = vec4(r * 0.2, g * 0.3, b * 0.8, 1.0);
        }
      `);
      gl.compileShader(fragmentShader);
      
      const program = gl.createProgram();
      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);
      gl.linkProgram(program);
      gl.useProgram(program);
      
      // Simple animation loop
      const timeLoc = gl.getUniformLocation(program, 'uTime');
      const vertices = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      
      const positionLoc = gl.getAttribLocation(program, 'aPosition');
      gl.enableVertexAttribArray(positionLoc);
      gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);
      
      let lastTime = 0;
      const render = (time) => {
        gl.uniform1f(timeLoc, time);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        requestAnimationFrame(render);
      };
      
      requestAnimationFrame(render);
      
      console.log('✅ Minimal mode activated');
      
    } catch (error) {
      console.error('❌ Minimal mode failed:', error);
      this._showCriticalError(error);
    }
  }
  
  // Public API
  getGenesisInstance() {
    return this.genesisInstance;
  }
  
  getPerformanceReport() {
    return this.performanceMonitor.getPerformanceReport();
  }
  
  getErrorReport() {
    return this.errorBoundary.getErrorStats();
  }
  
  async cleanup() {
    console.log('🧹 Cleaning up production environment...');
    
    if (this.genesisInstance) {
      await this.genesisInstance.cleanup();
    }
    
    console.log('✅ Production environment cleaned up');
  }
}

// Auto-initialize production environment
if (typeof window !== 'undefined' && !window.EIDOLON_PROD_INITIALIZED) {
  window.EIDOLON_PROD_INITIALIZED = true;
  
  // Check if we're in production mode
  const isProduction = window.location.hostname !== 'localhost' && 
                      window.location.hostname !== '127.0.0.1' &&
                      !window.location.search.includes('dev=true');
  
  if (isProduction) {
    // Initialize production environment
    const prodEntry = new ProductionEntry();
    
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        prodEntry.initialize().catch(error => {
          console.error('Production initialization failed:', error);
          prodEntry._showCriticalError(error);
        });
      });
    } else {
      prodEntry.initialize().catch(error => {
        console.error('Production initialization failed:', error);
        prodEntry._showCriticalError(error);
      });
    }
    
    // Expose for debugging (minimal exposure)
    window.EIDOLON_PROD = {
      getPerformance: () => prodEntry.getPerformanceReport(),
      getErrors: () => prodEntry.getErrorReport(),
      version: '4.0.2-prod'
    };
  }
}

// Export for manual initialization
export { ProductionEntry };
export default ProductionEntry;