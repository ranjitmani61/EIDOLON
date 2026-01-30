// development-entry.js - Eidolon Sovereign Manifestation
// Development Entry Point: Hot Reload, Debug Tools, Analytics
// Version: 4.0.2-dev // Debug-Enabled Build

import { initiateGenesis } from './genesis-entry.js';
import { DevelopmentTools } from './development-tools.js';
import { HotReloadManager } from './hot-reload-manager.js';
import { PerformanceProfiler } from './performance-profiler.js';
import { VisualDebugger } from './visual-debugger.js';
import { NetworkMonitor } from './network-monitor.js';

// Development configuration
const DEV_CONFIG = {
  // Enhanced debugging
  debugMode: true,
  metricsEnabled: true,
  errorTracking: true,
  
  // Development features
  hotReload: true,
  liveEditing: true,
  componentInspector: true,
  stateTimeTravel: true,
  
  // Performance profiling
  profileGPU: true,
  profileMemory: true,
  profileNetwork: true,
  
  // Quality settings (reduced for faster iteration)
  qualityPreset: 'balanced',
  targetFPS: 60,
  memoryBudgetMB: 256,
  
  // Security relaxation (development only!)
  requireHTTPS: false,
  validateOrigin: false,
  
  // Telemetry
  sendTelemetry: true,
  logLevel: 'debug'
};

// Development tools instance
let devTools = null;
let genesisInstance = null;

class DevelopmentEntry {
  constructor() {
    this.state = {
      initialized: false,
      hotReloadActive: false,
      debugPanels: {},
      profiles: {},
      errors: [],
      warnings: []
    };
    
    // Patch console for better debugging
    this._patchConsole();
    
    // Setup global error handling
    this._setupErrorHandling();
    
    // Register service worker for hot reload
    this._registerServiceWorker();
  }
  
  async initialize() {
    console.log('🔧 EIDOLON Development Environment Initializing...');
    
    try {
      // 1. Initialize development tools
      devTools = new DevelopmentTools(DEV_CONFIG);
      await devTools.initialize();
      
      // 2. Initialize hot reload
      if (DEV_CONFIG.hotReload) {
        const hotReload = new HotReloadManager();
        await hotReload.initialize();
        this.state.hotReloadActive = true;
      }
      
      // 3. Initialize performance profiler
      const profiler = new PerformanceProfiler();
      await profiler.initialize();
      
      // 4. Initialize visual debugger
      const visualDebugger = new VisualDebugger();
      await visualDebugger.initialize();
      
      // 5. Initialize network monitor
      const networkMonitor = new NetworkMonitor();
      await networkMonitor.initialize();
      
      // 6. Start Genesis with development config
      genesisInstance = await initiateGenesis('eidolon-container', DEV_CONFIG);
      
      // 7. Setup development event listeners
      this._setupDevEventListeners();
      
      // 8. Inject development UI
      this._injectDevUI();
      
      this.state.initialized = true;
      console.log('✅ Development environment ready');
      
      // Log startup metrics
      this._logStartupMetrics();
      
    } catch (error) {
      console.error('❌ Development initialization failed:', error);
      this._handleDevError(error);
    }
  }
  
  _patchConsole() {
    const originalConsole = { ...console };
    
    // Enhanced log with timestamps and component info
    console.log = (...args) => {
      const timestamp = new Date().toISOString();
      const stack = new Error().stack;
      const caller = stack.split('\n')[2]?.trim() || 'unknown';
      
      originalConsole.log(
        `%c[${timestamp}]%c %c${caller}%c`,
        'color: #888;',
        '',
        'color: #4a6fff;',
        '',
        ...args
      );
      
      // Send to dev tools if available
      if (devTools) {
        devTools.log('log', { timestamp, caller, args });
      }
    };
    
    // Enhanced error logging
    console.error = (...args) => {
      const timestamp = new Date().toISOString();
      originalConsole.error(`[${timestamp}]`, ...args);
      
      this.state.errors.push({
        timestamp,
        args,
        stack: new Error().stack
      });
      
      if (devTools) {
        devTools.log('error', { timestamp, args });
      }
    };
    
    // Enhanced warning logging
    console.warn = (...args) => {
      const timestamp = new Date().toISOString();
      originalConsole.warn(`[${timestamp}]`, ...args);
      
      this.state.warnings.push({
        timestamp,
        args
      });
      
      if (devTools) {
        devTools.log('warn', { timestamp, args });
      }
    };
    
    // Memory usage logging
    console.memory = () => {
      if (window.performance && performance.memory) {
        const mem = performance.memory;
        originalConsole.log('Memory:', {
          usedJSHeapSize: (mem.usedJSHeapSize / 1024 / 1024).toFixed(2) + 'MB',
          totalJSHeapSize: (mem.totalJSHeapSize / 1024 / 1024).toFixed(2) + 'MB',
          jsHeapSizeLimit: (mem.jsHeapSizeLimit / 1024 / 1024).toFixed(2) + 'MB'
        });
      }
    };
  }
  
  _setupErrorHandling() {
    // Global error handler
    window.addEventListener('error', (event) => {
      console.error('Global error:', event.error);
      
      if (devTools) {
        devTools.captureError(event.error, {
          type: 'global',
          filename: event.filename,
          lineno: event.lineno,
          colno: event.colno
        });
      }
    });
    
    // Unhandled promise rejection handler
    window.addEventListener('unhandledrejection', (event) => {
      console.error('Unhandled promise rejection:', event.reason);
      
      if (devTools) {
        devTools.captureError(event.reason, {
          type: 'promise',
          promise: event.promise
        });
      }
    });
    
    // WebGL/WebGPU context loss
    window.addEventListener('webglcontextlost', (event) => {
      console.error('WebGL context lost:', event);
      devTools?.log('gpu', { event: 'context-lost', timestamp: Date.now() });
    });
    
    window.addEventListener('webgpucontextlost', (event) => {
      console.error('WebGPU context lost:', event);
      devTools?.log('gpu', { event: 'context-lost', timestamp: Date.now() });
    });
  }
  
  _registerServiceWorker() {
    if ('serviceWorker' in navigator && DEV_CONFIG.hotReload) {
      navigator.serviceWorker.register('/service-worker-dev.js', {
        scope: '/'
      }).then((registration) => {
        console.log('ServiceWorker registered:', registration);
        
        // Check for updates
        registration.addEventListener('updatefound', () => {
          console.log('ServiceWorker update found');
        });
        
      }).catch((error) => {
        console.warn('ServiceWorker registration failed:', error);
      });
    }
  }
  
  _setupDevEventListeners() {
    if (!genesisInstance) return;
    
    // Monitor cognitive events
    genesisInstance.on('cognitive-intent', (data) => {
      console.debug('Cognitive intent:', data);
      devTools?.log('cognitive', data);
    });
    
    genesisInstance.on('phase-shift', (data) => {
      console.debug('Phase shift:', data);
      devTools?.log('phase', data);
    });
    
    genesisInstance.on('critical-error', (data) => {
      console.error('Critical error from Genesis:', data);
      devTools?.captureError(new Error(data.error), data);
    });
  }
  
  _injectDevUI() {
    // Create development toolbar
    const toolbar = document.createElement('div');
    toolbar.id = 'eidolon-dev-toolbar';
    toolbar.innerHTML = this._getDevToolbarHTML();
    document.body.appendChild(toolbar);
    
    // Create debug panels container
    const panelsContainer = document.createElement('div');
    panelsContainer.id = 'eidolon-debug-panels';
    document.body.appendChild(panelsContainer);
    
    // Add styles
    this._injectDevStyles();
    
    // Setup toolbar event listeners
    this._setupToolbarEvents();
  }
  
  _getDevToolbarHTML() {
    return `
      <div class="dev-toolbar">
        <div class="toolbar-left">
          <button class="toolbar-btn" id="dev-toggle-panels" title="Toggle Debug Panels">
            🐛
          </button>
          <button class="toolbar-btn" id="dev-performance" title="Performance Monitor">
            📊
          </button>
          <button class="toolbar-btn" id="dev-memory" title="Memory Profiler">
            💾
          </button>
          <button class="toolbar-btn" id="dev-network" title="Network Monitor">
            🌐
          </button>
          <button class="toolbar-btn" id="dev-state" title="State Inspector">
            🔍
          </button>
        </div>
        
        <div class="toolbar-center">
          <span class="dev-status" id="dev-status">🟢 DEV MODE</span>
          <span class="fps-counter" id="dev-fps">-- FPS</span>
          <span class="memory-counter" id="dev-memory">-- MB</span>
        </div>
        
        <div class="toolbar-right">
          <button class="toolbar-btn" id="dev-reload" title="Hot Reload">
            🔄
          </button>
          <button class="toolbar-btn" id="dev-screenshot" title="Take Screenshot">
            📸
          </button>
          <button class="toolbar-btn" id="dev-export" title="Export Session">
            💾
          </button>
          <button class="toolbar-btn danger" id="dev-crash" title="Force Crash (Test)">
            💥
          </button>
        </div>
      </div>
      
      <div class="dev-panel-container" id="dev-panel-container">
        <!-- Panels will be injected here -->
      </div>
    `;
  }
  
  _injectDevStyles() {
    const styles = `
      .dev-toolbar {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        height: 40px;
        background: rgba(20, 20, 30, 0.95);
        border-bottom: 1px solid rgba(100, 100, 255, 0.3);
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 20px;
        z-index: 10000;
        font-family: 'Monaco', 'Menlo', monospace;
        font-size: 12px;
        backdrop-filter: blur(10px);
      }
      
      .toolbar-left, .toolbar-right {
        display: flex;
        gap: 10px;
      }
      
      .toolbar-center {
        display: flex;
        gap: 20px;
        color: #8a9bff;
      }
      
      .toolbar-btn {
        background: rgba(40, 40, 60, 0.8);
        border: 1px solid rgba(100, 100, 255, 0.2);
        color: #ccd9ff;
        padding: 5px 12px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
        transition: all 0.2s;
      }
      
      .toolbar-btn:hover {
        background: rgba(60, 60, 100, 0.8);
        border-color: rgba(140, 140, 255, 0.4);
      }
      
      .toolbar-btn.danger {
        background: rgba(100, 40, 40, 0.8);
        border-color: rgba(255, 100, 100, 0.3);
      }
      
      .toolbar-btn.danger:hover {
        background: rgba(140, 60, 60, 0.8);
      }
      
      .dev-status {
        color: #4caf50;
        font-weight: bold;
      }
      
      .fps-counter, .memory-counter {
        color: #888;
      }
      
      .dev-panel-container {
        position: fixed;
        top: 40px;
        right: 20px;
        width: 400px;
        max-height: calc(100vh - 60px);
        background: rgba(15, 15, 25, 0.95);
        border: 1px solid rgba(100, 100, 255, 0.2);
        border-radius: 8px;
        z-index: 9999;
        overflow-y: auto;
        display: none;
        backdrop-filter: blur(10px);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
      }
      
      .dev-panel {
        padding: 20px;
      }
      
      .dev-panel h3 {
        color: #8a9bff;
        margin-top: 0;
        border-bottom: 1px solid rgba(100, 100, 255, 0.2);
        padding-bottom: 10px;
      }
      
      .dev-panel-content {
        color: #ccd9ff;
        font-size: 12px;
      }
      
      .dev-metric {
        display: flex;
        justify-content: space-between;
        margin: 8px 0;
        padding: 4px 0;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      }
      
      .dev-metric-label {
        color: #888;
      }
      
      .dev-metric-value {
        color: #4caf50;
        font-weight: bold;
      }
      
      .dev-metric-value.warning {
        color: #ff9800;
      }
      
      .dev-metric-value.danger {
        color: #f44336;
      }
      
      .dev-json-viewer {
        background: rgba(0, 0, 0, 0.3);
        border-radius: 4px;
        padding: 10px;
        margin: 10px 0;
        max-height: 300px;
        overflow-y: auto;
        font-family: 'Monaco', 'Menlo', monospace;
        font-size: 11px;
      }
      
      .dev-controls {
        display: flex;
        gap: 10px;
        margin: 15px 0;
      }
      
      .dev-control-btn {
        flex: 1;
        padding: 8px;
        background: rgba(40, 40, 60, 0.8);
        border: 1px solid rgba(100, 100, 255, 0.2);
        color: #ccd9ff;
        border-radius: 4px;
        cursor: pointer;
        font-size: 11px;
      }
      
      .dev-control-btn:hover {
        background: rgba(60, 60, 100, 0.8);
      }
    `;
    
    const styleSheet = document.createElement('style');
    styleSheet.textContent = styles;
    document.head.appendChild(styleSheet);
  }
  
  _setupToolbarEvents() {
    // Toggle debug panels
    document.getElementById('dev-toggle-panels').addEventListener('click', () => {
      const container = document.getElementById('dev-panel-container');
      container.style.display = container.style.display === 'none' ? 'block' : 'none';
    });
    
    // Performance panel
    document.getElementById('dev-performance').addEventListener('click', () => {
      this._showPerformancePanel();
    });
    
    // Memory panel
    document.getElementById('dev-memory').addEventListener('click', () => {
      this._showMemoryPanel();
    });
    
    // Network panel
    document.getElementById('dev-network').addEventListener('click', () => {
      this._showNetworkPanel();
    });
    
    // State inspector
    document.getElementById('dev-state').addEventListener('click', () => {
      this._showStatePanel();
    });
    
    // Hot reload
    document.getElementById('dev-reload').addEventListener('click', () => {
      this._hotReload();
    });
    
    // Screenshot
    document.getElementById('dev-screenshot').addEventListener('click', () => {
      genesisInstance?.renderer?.takeScreenshot();
    });
    
    // Export session
    document.getElementById('dev-export').addEventListener('click', () => {
      genesisInstance?.exportSessionData();
    });
    
    // Force crash (for testing)
    document.getElementById('dev-crash').addEventListener('click', () => {
      this._forceCrashTest();
    });
    
    // Update FPS and memory counters
    this._startMetricsUpdate();
  }
  
  _showPerformancePanel() {
    const container = document.getElementById('dev-panel-container');
    const metrics = genesisInstance?.getPerformanceReport() || {};
    
    container.innerHTML = `
      <div class="dev-panel">
        <h3>🎮 Performance Metrics</h3>
        <div class="dev-panel-content">
          <div class="dev-metric">
            <span class="dev-metric-label">FPS:</span>
            <span class="dev-metric-value ${metrics.fps < 30 ? 'danger' : metrics.fps < 60 ? 'warning' : ''}">
              ${metrics.fps || '--'}
            </span>
          </div>
          
          <div class="dev-metric">
            <span class="dev-metric-label">Frame Time:</span>
            <span class="dev-metric-value">${metrics.frameTime ? metrics.frameTime.toFixed(2) + 'ms' : '--'}</span>
          </div>
          
          <div class="dev-metric">
            <span class="dev-metric-label">GPU Time:</span>
            <span class="dev-metric-value">${metrics.gpuTime ? metrics.gpuTime.toFixed(2) + 'ms' : '--'}</span>
          </div>
          
          <div class="dev-metric">
            <span class="dev-metric-label">Draw Calls:</span>
            <span class="dev-metric-value">${metrics.drawCalls || '--'}</span>
          </div>
          
          <div class="dev-metric">
            <span class="dev-metric-label">Triangles:</span>
            <span class="dev-metric-value">${metrics.triangles ? (metrics.triangles / 1000).toFixed(1) + 'K' : '--'}</span>
          </div>
          
          <div class="dev-metric">
            <span class="dev-metric-label">Texture Memory:</span>
            <span class="dev-metric-value">${metrics.textureMemory ? (metrics.textureMemory / 1024 / 1024).toFixed(2) + 'MB' : '--'}</span>
          </div>
          
          <div class="dev-controls">
            <button class="dev-control-btn" id="dev-profile-gpu">Profile GPU</button>
            <button class="dev-control-btn" id="dev-profile-cpu">Profile CPU</button>
            <button class="dev-control-btn" id="dev-export-profile">Export Profile</button>
          </div>
          
          <div class="dev-json-viewer" id="dev-performance-details">
            ${JSON.stringify(metrics, null, 2)}
          </div>
        </div>
      </div>
    `;
    
    container.style.display = 'block';
    
    // Add panel-specific event listeners
    document.getElementById('dev-profile-gpu')?.addEventListener('click', () => {
      this._startGPUProfiling();
    });
  }
  
  _showMemoryPanel() {
    const container = document.getElementById('dev-panel-container');
    
    if (window.performance && performance.memory) {
      const mem = performance.memory;
      const metrics = {
        usedJSHeapSize: (mem.usedJSHeapSize / 1024 / 1024).toFixed(2) + ' MB',
        totalJSHeapSize: (mem.totalJSHeapSize / 1024 / 1024).toFixed(2) + ' MB',
        jsHeapSizeLimit: (mem.jsHeapSizeLimit / 1024 / 1024).toFixed(2) + ' MB',
        heapUsage: ((mem.usedJSHeapSize / mem.jsHeapSizeLimit) * 100).toFixed(1) + '%'
      };
      
      container.innerHTML = `
        <div class="dev-panel">
          <h3>💾 Memory Usage</h3>
          <div class="dev-panel-content">
            <div class="dev-metric">
              <span class="dev-metric-label">Used Heap:</span>
              <span class="dev-metric-value ${mem.usedJSHeapSize > mem.jsHeapSizeLimit * 0.8 ? 'danger' : mem.usedJSHeapSize > mem.jsHeapSizeLimit * 0.6 ? 'warning' : ''}">
                ${metrics.usedJSHeapSize}
              </span>
            </div>
            
            <div class="dev-metric">
              <span class="dev-metric-label">Total Heap:</span>
              <span class="dev-metric-value">${metrics.totalJSHeapSize}</span>
            </div>
            
            <div class="dev-metric">
              <span class="dev-metric-label">Heap Limit:</span>
              <span class="dev-metric-value">${metrics.jsHeapSizeLimit}</span>
            </div>
            
            <div class="dev-metric">
              <span class="dev-metric-label">Usage:</span>
              <span class="dev-metric-value ${parseFloat(metrics.heapUsage) > 80 ? 'danger' : parseFloat(metrics.heapUsage) > 60 ? 'warning' : ''}">
                ${metrics.heapUsage}
              </span>
            </div>
            
            <div class="dev-controls">
              <button class="dev-control-btn" id="dev-gc">Force GC</button>
              <button class="dev-control-btn" id="dev-heap-snapshot">Heap Snapshot</button>
              <button class="dev-control-btn" id="dev-memory-history">Show History</button>
            </div>
            
            <div class="dev-json-viewer">
              ${JSON.stringify({
                timestamp: new Date().toISOString(),
                ...metrics
              }, null, 2)}
            </div>
          </div>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="dev-panel">
          <h3>💾 Memory Usage</h3>
          <div class="dev-panel-content">
            <p style="color: #ff9800;">Memory API not available in this browser.</p>
          </div>
        </div>
      `;
    }
    
    container.style.display = 'block';
  }
  
  _showNetworkPanel() {
    const container = document.getElementById('dev-panel-container');
    
    container.innerHTML = `
      <div class="dev-panel">
        <h3>🌐 Network Monitor</h3>
        <div class="dev-panel-content">
          <div class="dev-metric">
            <span class="dev-metric-label">WebSocket Status:</span>
            <span class="dev-metric-value" id="dev-ws-status">--</span>
          </div>
          
          <div class="dev-metric">
            <span class="dev-metric-label">WebSocket Messages:</span>
            <span class="dev-metric-value" id="dev-ws-messages">0</span>
          </div>
          
          <div class="dev-metric">
            <span class="dev-metric-label">Biometric Stream:</span>
            <span class="dev-metric-value" id="dev-biometric-status">--</span>
          </div>
          
          <div class="dev-metric">
            <span class="dev-metric-label">Telepathy Status:</span>
            <span class="dev-metric-value" id="dev-telepathy-status">--</span>
          </div>
          
          <div class="dev-controls">
            <button class="dev-control-btn" id="dev-network-test">Test Connection</button>
            <button class="dev-control-btn" id="dev-ws-reconnect">Reconnect WS</button>
            <button class="dev-control-btn" id="dev-network-log">Show Log</button>
          </div>
          
          <div class="dev-json-viewer" id="dev-network-log-container">
            <!-- Network log will appear here -->
          </div>
        </div>
      </div>
    `;
    
    container.style.display = 'block';
  }
  
  _showStatePanel() {
    const container = document.getElementById('dev-panel-container');
    const state = genesisInstance?.getState() || {};
    
    container.innerHTML = `
      <div class="dev-panel">
        <h3>🔍 State Inspector</h3>
        <div class="dev-panel-content">
          <div class="dev-metric">
            <span class="dev-metric-label">Current Phase:</span>
            <span class="dev-metric-value">${state.state?.phase || 'unknown'}</span>
          </div>
          
          <div class="dev-metric">
            <span class="dev-metric-label">Consciousness:</span>
            <span class="dev-metric-value">${state.state?.consciousnessLevel?.toFixed(2) || '0.00'}</span>
          </div>
          
          <div class="dev-metric">
            <span class="dev-metric-label">Coherence:</span>
            <span class="dev-metric-value">${state.state?.cognitiveCoherence?.toFixed(2) || '0.00'}</span>
          </div>
          
          <div class="dev-metric">
            <span class="dev-metric-label">Entropy:</span>
            <span class="dev-metric-value">${state.state?.entropyAccumulation?.toFixed(2) || '0.00'}</span>
          </div>
          
          <div class="dev-controls">
            <button class="dev-control-btn" id="dev-state-snapshot">Take Snapshot</button>
            <button class="dev-control-btn" id="dev-state-time-travel">Time Travel</button>
            <button class="dev-control-btn" id="dev-state-reset">Reset State</button>
          </div>
          
          <div class="dev-json-viewer">
            ${JSON.stringify(state, null, 2)}
          </div>
        </div>
      </div>
    `;
    
    container.style.display = 'block';
  }
  
  _startMetricsUpdate() {
    setInterval(() => {
      // Update FPS counter
      const fpsElement = document.getElementById('dev-fps');
      if (fpsElement && genesisInstance) {
        const metrics = genesisInstance.getPerformanceReport();
        fpsElement.textContent = `${metrics.fps || '--'} FPS`;
      }
      
      // Update memory counter
      const memoryElement = document.getElementById('dev-memory');
      if (memoryElement && window.performance?.memory) {
        const mem = performance.memory;
        const usedMB = (mem.usedJSHeapSize / 1024 / 1024).toFixed(1);
        memoryElement.textContent = `${usedMB} MB`;
      }
    }, 1000);
  }
  
  _hotReload() {
    console.log('🔄 Hot reload triggered');
    
    // Send reload signal to service worker
    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'HOT_RELOAD',
        timestamp: Date.now()
      });
    }
    
    // Reload specific modules
    if (genesisInstance) {
      genesisInstance.restart().catch(console.error);
    }
  }
  
  _forceCrashTest() {
    console.warn('💥 Force crash test initiated');
    
    // Test error handling by throwing an error
    setTimeout(() => {
      throw new Error('DEV: Force crash test error');
    }, 100);
  }
  
  _startGPUProfiling() {
    console.log('🎮 Starting GPU profiling...');
    
    if (genesisInstance?.renderer?.startProfiling) {
      genesisInstance.renderer.startProfiling(5000); // Profile for 5 seconds
      
      setTimeout(() => {
        const profile = genesisInstance.renderer.stopProfiling();
        console.log('GPU Profile:', profile);
        
        // Show profile in panel
        const details = document.getElementById('dev-performance-details');
        if (details) {
          details.textContent = JSON.stringify(profile, null, 2);
        }
      }, 5000);
    }
  }
  
  _logStartupMetrics() {
    const metrics = {
      loadTime: Date.now() - performance.timing.navigationStart,
      userAgent: navigator.userAgent,
      screenResolution: `${window.screen.width}x${window.screen.height}`,
      devicePixelRatio: window.devicePixelRatio,
      webGLSupport: !!document.createElement('canvas').getContext('webgl'),
      webGPUSupport: !!navigator.gpu,
      memoryAPI: !!(window.performance && performance.memory),
      serviceWorker: !!navigator.serviceWorker
    };
    
    console.log('📊 Startup Metrics:', metrics);
    devTools?.log('startup', metrics);
  }
  
  _handleDevError(error) {
    console.error('Development error:', error);
    
    // Show error in UI
    const errorDiv = document.createElement('div');
    errorDiv.style.cssText = `
      position: fixed;
      top: 50px;
      left: 20px;
      right: 20px;
      background: rgba(200, 50, 50, 0.9);
      color: white;
      padding: 15px;
      border-radius: 8px;
      z-index: 10001;
      font-family: monospace;
      font-size: 12px;
      border: 2px solid rgba(255, 100, 100, 0.5);
      backdrop-filter: blur(10px);
    `;
    
    errorDiv.innerHTML = `
      <strong>🛑 Development Error:</strong><br>
      ${error.message}<br>
      <small>${error.stack}</small>
      <button style="
        position: absolute;
        top: 10px;
        right: 10px;
        background: rgba(255, 255, 255, 0.2);
        border: none;
        color: white;
        padding: 5px 10px;
        border-radius: 4px;
        cursor: pointer;
      " onclick="this.parentNode.remove()">×</button>
    `;
    
    document.body.appendChild(errorDiv);
    
    // Auto-remove after 10 seconds
    setTimeout(() => {
      if (errorDiv.parentNode) {
        errorDiv.parentNode.removeChild(errorDiv);
      }
    }, 10000);
  }
  
  // Public API for development
  getGenesisInstance() {
    return genesisInstance;
  }
  
  getDevTools() {
    return devTools;
  }
  
  getState() {
    return this.state;
  }
  
  async cleanup() {
    console.log('🧹 Cleaning up development environment...');
    
    if (genesisInstance) {
      await genesisInstance.cleanup();
    }
    
    if (devTools) {
      await devTools.cleanup();
    }
    
    // Remove dev UI
    const toolbar = document.getElementById('eidolon-dev-toolbar');
    if (toolbar) toolbar.remove();
    
    const panels = document.getElementById('eidolon-debug-panels');
    if (panels) panels.remove();
    
    console.log('✅ Development environment cleaned up');
  }
}

// Auto-initialize development environment
if (typeof window !== 'undefined' && !window.EIDOLON_DEV_INITIALIZED) {
  window.EIDOLON_DEV_INITIALIZED = true;
  
  // Check if we're in development mode
  const isDevelopment = window.location.hostname === 'localhost' || 
                       window.location.hostname === '127.0.0.1' ||
                       window.location.search.includes('dev=true');
  
  if (isDevelopment) {
    // Initialize development environment
    const devEntry = new DevelopmentEntry();
    
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        devEntry.initialize().catch(console.error);
      });
    } else {
      devEntry.initialize().catch(console.error);
    }
    
    // Expose for debugging
    window.EIDOLON_DEV = devEntry;
  }
}

// Export for manual initialization
export { DevelopmentEntry };
export default DevelopmentEntry;