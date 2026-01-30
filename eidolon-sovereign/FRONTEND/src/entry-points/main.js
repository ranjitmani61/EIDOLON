/**
 * EIDOLON Production Dashboard
 * Real-time monitoring and control interface
 */

import { apiClient } from '../utils/api-client.js';
import { wsManager } from '../utils/ws-manager.js';

// Global state
window.__EIDOLON__ = {
  version: '0.1.0-production',
  status: 'initializing',
  apiClient,
  wsManager,
};

// Biometric tracking
const biometrics = {
  cursorVelocity: 0,
  hesitation: 0,
  stillness: 0,
  cognitiveLoad: 0,
  lastCursorPos: { x: 0, y: 0 },
  lastMoveTime: 0,
};

// System state
const systemState = {
  frontend: { status: 'ok', message: 'Running' },
  backend: { status: 'checking', message: 'Connecting...' },
  websocket: { status: 'disconnected', latency: 0 },
  metrics: { totalRequests: 0, activeConnections: 0, avgLatency: 0 },
};

/**
 * Initialize dashboard
 */
async function initializeDashboard() {
  try {
    console.log('[EIDOLON] Dashboard initializing...');
    
    const container = document.getElementById('eidolon-root');
    if (!container) throw new Error('Root container not found');

    // Create blank void background
    container.style.background = '#000000';
    container.style.position = 'fixed';
    container.style.top = '0';
    container.style.left = '0';
    container.style.width = '100vw';
    container.style.height = '100vh';

    // Create dashboard UI
    createDashboardUI();
    
    // Start biometric tracking
    startBiometricTracking();
    
    // Start API polling
    startAPIPolling();
    
    // Setup WebSocket listeners
    setupWebSocketListeners();

    window.__EIDOLON__.status = 'active';
    console.log('[EIDOLON] Dashboard active');

  } catch (error) {
    console.error('[EIDOLON] Dashboard initialization failed:', error);
    showError(error.message);
  }
}

/**
 * Create dashboard UI overlay
 */
function createDashboardUI() {
  const dashboardHTML = `
    <div id="dashboard-overlay" style="
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      pointer-events: none;
      z-index: 1000;
      font-family: 'Courier New', monospace;
      color: rgba(255, 255, 255, 0.7);
      font-size: 11px;
    ">
      <!-- Top Status Bar -->
      <div id="status-bar" style="
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 40px;
        background: rgba(0, 0, 0, 0.85);
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 20px;
        pointer-events: auto;
      ">
        <div>EIDOLON v0.1.0</div>
        <div style="display: flex; gap: 20px;">
          <div id="frontend-status">Frontend: <span style="color: #0f0;">OK</span></div>
          <div id="backend-status">Backend: <span>Connecting...</span></div>
          <div id="ws-status">WS: <span style="color: #f00;">Disconnected</span></div>
          <div id="ws-latency">Latency: <span>--</span>ms</div>
        </div>
      </div>

      <!-- Left Panel: Biometrics -->
      <div id="biometrics-panel" style="
        position: absolute;
        top: 60px;
        left: 20px;
        width: 220px;
        background: rgba(0, 0, 0, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.1);
        padding: 15px;
        pointer-events: auto;
      ">
        <div style="margin-bottom: 10px; color: rgba(255, 255, 255, 0.5);">BIOMETRIC SIGNALS</div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div>Cursor Velocity: <span id="cursor-velocity">0</span> px/s</div>
          <div>Hesitation: <span id="hesitation">0</span>ms</div>
          <div>Stillness: <span id="stillness">0</span>s</div>
          <div>Cognitive Load: <span id="cognitive-load">0</span>%</div>
        </div>
      </div>

      <!-- Right Panel: System Status -->
      <div id="system-panel" style="
        position: absolute;
        top: 60px;
        right: 20px;
        width: 280px;
        background: rgba(0, 0, 0, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.1);
        padding: 15px;
        pointer-events: auto;
        max-height: 400px;
        overflow-y: auto;
      ">
        <div style="margin-bottom: 10px; color: rgba(255, 255, 255, 0.5);">SYSTEM STATUS</div>
        <div id="system-status-content">Loading...</div>
      </div>

      <!-- Bottom Panel: Metrics & Controls -->
      <div id="controls-panel" style="
        position: absolute;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        width: 600px;
        background: rgba(0, 0, 0, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.1);
        padding: 15px;
        pointer-events: auto;
      ">
        <div style="margin-bottom: 10px; color: rgba(255, 255, 255, 0.5);">METRICS & CONTROLS</div>
        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; margin-bottom: 15px;">
          <div>Total Requests: <span id="total-requests">0</span></div>
          <div>Active Connections: <span id="active-connections">0</span></div>
          <div>Avg Latency: <span id="avg-latency">0</span>ms</div>
        </div>
        <div style="display: flex; gap: 10px; align-items: center;">
          <button id="ws-connect" style="
            background: rgba(0, 255, 0, 0.2);
            border: 1px solid #0f0;
            color: #0f0;
            padding: 8px 16px;
            cursor: pointer;
            font-family: inherit;
            font-size: 11px;
          ">Connect WS</button>
          <button id="ws-disconnect" style="
            background: rgba(255, 0, 0, 0.2);
            border: 1px solid #f00;
            color: #f00;
            padding: 8px 16px;
            cursor: pointer;
            font-family: inherit;
            font-size: 11px;
          " disabled>Disconnect WS</button>
          <div style="flex: 1; text-align: right;">
            WS Messages: <span id="ws-message-count">0</span>
          </div>
          <button id="purge-session" style="
            background: rgba(255, 100, 0, 0.2);
            border: 1px solid #f80;
            color: #f80;
            padding: 8px 16px;
            cursor: pointer;
            font-family: inherit;
            font-size: 11px;
          ">Purge Session</button>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', dashboardHTML);
  
  // Setup button handlers
  document.getElementById('ws-connect').addEventListener('click', connectWebSocket);
  document.getElementById('ws-disconnect').addEventListener('click', disconnectWebSocket);
  document.getElementById('purge-session').addEventListener('click', purgeSession);
}

/**
 * Start biometric tracking
 */
function startBiometricTracking() {
  let lastX = 0, lastY = 0, lastTime = Date.now();
  let stillnessStart = Date.now();
  let hesitationTimer = null;

  document.addEventListener('mousemove', (e) => {
    const now = Date.now();
    const dt = (now - lastTime) / 1000;
    
    if (dt > 0) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      biometrics.cursorVelocity = Math.round(distance / dt);
      
      if (biometrics.cursorVelocity < 10) {
        biometrics.stillness = (now - stillnessStart) / 1000;
      } else {
        stillnessStart = now;
        biometrics.stillness = 0;
      }
    }

    // Hesitation detection
    if (hesitationTimer) clearTimeout(hesitationTimer);
    hesitationTimer = setTimeout(() => {
      biometrics.hesitation = Date.now() - now;
    }, 100);

    lastX = e.clientX;
    lastY = e.clientY;
    lastTime = now;

    // Cognitive load (simplified heuristic)
    biometrics.cognitiveLoad = Math.min(100, Math.round(
      (biometrics.cursorVelocity / 10) + (biometrics.hesitation / 10)
    ));

    updateBiometricDisplay();
  });

  // Update display every 100ms
  setInterval(updateBiometricDisplay, 100);
}

/**
 * Update biometric display
 */
function updateBiometricDisplay() {
  const velocityEl = document.getElementById('cursor-velocity');
  const hesitationEl = document.getElementById('hesitation');
  const stillnessEl = document.getElementById('stillness');
  const loadEl = document.getElementById('cognitive-load');
  
  if (velocityEl) velocityEl.textContent = biometrics.cursorVelocity;
  if (hesitationEl) hesitationEl.textContent = Math.round(biometrics.hesitation);
  if (stillnessEl) stillnessEl.textContent = biometrics.stillness.toFixed(1);
  if (loadEl) loadEl.textContent = biometrics.cognitiveLoad;
}

/**
 * Start API polling
 */
function startAPIPolling() {
  // Health check every 2s
  setInterval(async () => {
    try {
      const health = await apiClient.getHealth();
      
      if (health.status === 'offline') {
        systemState.backend = { status: 'error', message: health.error };
        updateStatusDisplay('backend-status', 'Backend: <span style="color: #f00;">Offline</span>');
      } else {
        systemState.backend = { status: 'ok', message: 'Connected' };
        updateStatusDisplay('backend-status', 'Backend: <span style="color: #0f0;">OK</span>');
      }
    } catch (error) {
      systemState.backend = { status: 'error', message: error.message };
      updateStatusDisplay('backend-status', 'Backend: <span style="color: #f00;">Error</span>');
    }
  }, 2000);

  // Status check every 5s
  setInterval(async () => {
    try {
      const status = await apiClient.getStatus();
      updateSystemPanel(status);
    } catch (error) {
      console.error('[EIDOLON] Status fetch failed:', error);
    }
  }, 5000);

  // Metrics check every 10s
  setInterval(async () => {
    try {
      const metrics = await apiClient.getMetrics();
      if (!metrics.error) {
        systemState.metrics = metrics;
        updateMetricsDisplay();
      }
    } catch (error) {
      console.error('[EIDOLON] Metrics fetch failed:', error);
    }
  }, 10000);

  // Trigger initial fetch
  setTimeout(() => {
    apiClient.getStatus().then(updateSystemPanel).catch(console.error);
    apiClient.getMetrics().then(metrics => {
      if (!metrics.error) {
        systemState.metrics = metrics;
        updateMetricsDisplay();
      }
    }).catch(console.error);
  }, 1000);
}

/**
 * Update status display
 */
function updateStatusDisplay(elementId, html) {
  const element = document.getElementById(elementId);
  if (element) element.innerHTML = html;
}

/**
 * Update system panel
 */
function updateSystemPanel(status) {
  const contentEl = document.getElementById('system-status-content');
  if (!contentEl) return;

  if (status.error) {
    contentEl.innerHTML = `
      <div style="color: #f00;">Error: ${status.error}</div>
    `;
    return;
  }

  const html = `
    <div style="display: flex; flex-direction: column; gap: 6px;">
      <div>Uptime: ${status.uptime ? status.uptime.toFixed(0) : 0}s</div>
      <div>Redis: <span style="color: ${status.redis_connected ? '#0f0' : '#f00'};">${status.redis_connected ? 'Connected' : 'Disconnected'}</span></div>
      <div>PostgreSQL: <span style="color: ${status.postgres_connected ? '#0f0' : '#f00'};">${status.postgres_connected ? 'Connected' : 'Disconnected'}</span></div>
      <div>Active Connections: ${status.active_connections || 0}</div>
      <div>CPU: ${status.cpu_percent ? status.cpu_percent.toFixed(1) : 0}%</div>
      <div>Memory: ${status.memory_percent ? status.memory_percent.toFixed(1) : 0}%</div>
      <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.1);">
        <div style="color: rgba(255,255,255,0.5); margin-bottom: 4px;">API Endpoints</div>
        <div style="font-size: 10px; color: rgba(255,255,255,0.4);">
          /health | /status | /metrics<br/>
          /cognitive/intent | /cognitive/patterns<br/>
          /ws/cognitive
        </div>
      </div>
    </div>
  `;

  contentEl.innerHTML = html;
}

/**
 * Update metrics display
 */
function updateMetricsDisplay() {
  const requestsEl = document.getElementById('total-requests');
  const connectionsEl = document.getElementById('active-connections');
  const latencyEl = document.getElementById('avg-latency');
  
  if (requestsEl) requestsEl.textContent = systemState.metrics.totalRequests;
  if (connectionsEl) connectionsEl.textContent = systemState.metrics.activeConnections;
  if (latencyEl) latencyEl.textContent = (systemState.metrics.avgLatency * 1000).toFixed(0);
}

/**
 * Setup WebSocket listeners
 */
function setupWebSocketListeners() {
  wsManager.on('connected', () => {
    systemState.websocket.status = 'connected';
    updateStatusDisplay('ws-status', 'WS: <span style="color: #0f0;">Connected</span>');
    const connectBtn = document.getElementById('ws-connect');
    const disconnectBtn = document.getElementById('ws-disconnect');
    if (connectBtn) connectBtn.disabled = true;
    if (disconnectBtn) disconnectBtn.disabled = false;
  });

  wsManager.on('disconnected', () => {
    systemState.websocket.status = 'disconnected';
    updateStatusDisplay('ws-status', 'WS: <span style="color: #f00;">Disconnected</span>');
    updateStatusDisplay('ws-latency', 'Latency: <span>--</span>ms');
    const connectBtn = document.getElementById('ws-connect');
    const disconnectBtn = document.getElementById('ws-disconnect');
    if (connectBtn) connectBtn.disabled = false;
    if (disconnectBtn) disconnectBtn.disabled = true;
  });

  wsManager.on('pong', ({ latency }) => {
    systemState.websocket.latency = latency;
    updateStatusDisplay('ws-latency', `Latency: <span>${latency}</span>ms`);
  });

  wsManager.on('message', (data) => {
    const stats = wsManager.getStats();
    const countEl = document.getElementById('ws-message-count');
    if (countEl) countEl.textContent = stats.messageCount;
  });

  wsManager.on('error', (error) => {
    console.error('[EIDOLON] WebSocket error:', error);
  });
}

/**
 * Connect WebSocket
 */
async function connectWebSocket() {
  try {
    await wsManager.connect();
  } catch (error) {
    console.error('[EIDOLON] WebSocket connection failed:', error);
    alert('WebSocket connection failed. Check backend status.');
  }
}

/**
 * Disconnect WebSocket
 */
function disconnectWebSocket() {
  wsManager.disconnect();
}

/**
 * Purge session (unregister service workers, clear storage)
 */
async function purgeSession() {
  if (!confirm('Purge all session data and reload?')) return;

  try {
    // Unregister service workers
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const registration of registrations) {
        await registration.unregister();
        console.log('[EIDOLON] Unregistered service worker:', registration);
      }
    }

    // Clear all storage
    localStorage.clear();
    sessionStorage.clear();
    
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      for (const name of cacheNames) {
        await caches.delete(name);
        console.log('[EIDOLON] Deleted cache:', name);
      }
    }

    console.log('[EIDOLON] Session purged, reloading...');
    window.location.reload(true);
    
  } catch (error) {
    console.error('[EIDOLON] Purge failed:', error);
    alert('Purge failed: ' + error.message);
  }
}

/**
 * Show error
 */
function showError(message) {
  const container = document.getElementById('eidolon-root');
  if (container) {
    container.innerHTML = `
      <div style="
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        color: rgba(255, 100, 100, 0.8);
        font-family: 'Courier New', monospace;
        font-size: 12px;
        text-align: center;
      ">
        <div style="margin-bottom: 20px;">DASHBOARD INITIALIZATION FAILED</div>
        <div style="font-size: 10px; color: rgba(255, 100, 100, 0.5);">
          ${message}
        </div>
      </div>
    `;
  }
}

// Initialize on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeDashboard);
} else {
  initializeDashboard();
}

// Cleanup on unload
window.addEventListener('beforeunload', () => {
  if (wsManager) wsManager.disconnect();
  window.__EIDOLON__.status = 'shutdown';
});
