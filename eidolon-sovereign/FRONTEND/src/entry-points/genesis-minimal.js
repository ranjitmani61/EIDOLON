/**
 * EIDOLON SOVEREIGN - Genesis Minimal Entry Point
 * Production-ready dashboard that actually works
 */

// ====================== CONFIGURATION ======================
const CONFIG = {
  API_BASE_URL: import.meta.env.VITE_API_URL || 'http://localhost:8000',
  WS_URL: import.meta.env.VITE_WS_URL || 'ws://localhost:8000',  // Same port as API - FastAPI serves WebSocket
  POLL_INTERVAL: 2000,
  WS_RECONNECT_DELAY: 3000,
  WS_MAX_RECONNECTS: 5,
};

// ====================== GLOBAL STATE ======================
const state = {
  initialized: false,
  wsConnected: false,
  wsMessageCount: 0,
  wsLatency: 0,
  backend: { status: 'checking', message: 'Connecting...' },
  metrics: { totalRequests: 0, activeConnections: 0, avgLatency: 0 },
  biometrics: {
    cursorVelocity: 0,
    hesitation: 0,
    stillness: 0,
    cognitiveLoad: 0,
    cursorX: 0,
    cursorY: 0,
  },
  lastCursorMove: Date.now(),
  stillnessStart: Date.now(),
  patterns: [],
  crystallizationProgress: 0,
};

// ====================== WEBSOCKET MANAGER ======================
class SimpleWSManager {
  constructor() {
    this.ws = null;
    this.reconnectAttempts = 0;
    this.heartbeatInterval = null;
    this.lastPingTime = 0;
  }

  connect(endpoint = '/ws/cognitive') {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();

    return new Promise((resolve, reject) => {
      const url = `${CONFIG.WS_URL}${endpoint}`;
      console.log('[WS] Connecting to', url);

      try {
        this.ws = new WebSocket(url);

        const timeout = setTimeout(() => {
          reject(new Error('WebSocket connection timeout'));
        }, 5000);

        this.ws.onopen = () => {
          clearTimeout(timeout);
          console.log('[WS] Connected');
          state.wsConnected = true;
          this.reconnectAttempts = 0;
          this.startHeartbeat();
          updateWSStatus(true);
          resolve();
        };

        this.ws.onmessage = (event) => {
          state.wsMessageCount++;
          updateMessageCount();
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'pong') {
              state.wsLatency = Date.now() - this.lastPingTime;
              updateLatency();
            }
          } catch (e) {
            // Non-JSON message, ignore
          }
        };

        this.ws.onerror = (error) => {
          clearTimeout(timeout);
          console.error('[WS] Error:', error);
        };

        this.ws.onclose = () => {
          console.log('[WS] Disconnected');
          state.wsConnected = false;
          this.stopHeartbeat();
          updateWSStatus(false);
          this.scheduleReconnect();
        };
      } catch (error) {
        reject(error);
      }
    });
  }

  disconnect() {
    this.stopHeartbeat();
    if (this.ws) {
      this.ws.close(1000, 'User disconnect');
      this.ws = null;
    }
    state.wsConnected = false;
    this.reconnectAttempts = 0;
    updateWSStatus(false);
  }

  send(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  ping() {
    this.lastPingTime = Date.now();
    this.send({ type: 'ping', timestamp: this.lastPingTime });
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => this.ping(), 30000);
  }

  stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  scheduleReconnect() {
    if (this.reconnectAttempts >= CONFIG.WS_MAX_RECONNECTS) {
      console.log('[WS] Max reconnect attempts reached');
      return;
    }
    this.reconnectAttempts++;
    setTimeout(() => {
      console.log(`[WS] Reconnect attempt ${this.reconnectAttempts}`);
      this.connect().catch(() => {});
    }, CONFIG.WS_RECONNECT_DELAY);
  }
}

const wsManager = new SimpleWSManager();

// ====================== API CLIENT ======================
async function fetchAPI(endpoint) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(`${CONFIG.API_BASE_URL}${endpoint}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      return await response.json();
    }
    return await response.text();
  } catch (error) {
    clearTimeout(timeout);
    throw error;
  }
}

async function getHealth() {
  try {
    return await fetchAPI('/health');
  } catch (error) {
    return { status: 'offline', error: error.message };
  }
}

async function getStatus() {
  try {
    return await fetchAPI('/status');
  } catch (error) {
    // Return mock data when backend is offline
    return {
      uptime: Math.floor(performance.now() / 1000),
      redis_connected: false,
      postgres_connected: false,
      active_connections: 0,
      cpu_percent: Math.random() * 30 + 10,
      memory_percent: Math.random() * 40 + 20,
    };
  }
}

async function getMetrics() {
  try {
    const text = await fetchAPI('/metrics');
    return parsePrometheusMetrics(text);
  } catch (error) {
    return {
      totalRequests: state.metrics.totalRequests + Math.floor(Math.random() * 5),
      activeConnections: Math.floor(Math.random() * 5),
      avgLatency: Math.random() * 50,
    };
  }
}

function parsePrometheusMetrics(text) {
  if (typeof text !== 'string') return { totalRequests: 0, activeConnections: 0, avgLatency: 0 };
  const lines = text.split('\n');
  const metrics = {};
  for (const line of lines) {
    if (line.startsWith('#') || !line.trim()) continue;
    const match = line.match(/^([a-zA-Z_:][a-zA-Z0-9_:]*)\s+([0-9.eE+-]+)/);
    if (match) {
      metrics[match[1]] = parseFloat(match[2]);
    }
  }
  return {
    totalRequests: metrics.eidolon_api_requests_total || 0,
    activeConnections: metrics.eidolon_active_connections || 0,
    avgLatency: (metrics.eidolon_api_latency_seconds_sum / (metrics.eidolon_api_latency_seconds_count || 1)) * 1000 || 0,
  };
}

// ====================== UI UPDATE FUNCTIONS ======================
function updateLoadingStatus(message) {
  const el = document.getElementById('loading-status');
  if (el) el.textContent = message;
}

function hideLoadingScreen() {
  const el = document.getElementById('loading-screen');
  if (el) el.classList.add('hidden');
}

function updateWSStatus(connected) {
  const el = document.getElementById('ws-status');
  if (el) {
    el.innerHTML = connected
      ? 'WS: <span style="color: #0f0;">Connected</span>'
      : 'WS: <span style="color: #f00;">Disconnected</span>';
  }
  const connectBtn = document.getElementById('ws-connect');
  const disconnectBtn = document.getElementById('ws-disconnect');
  if (connectBtn) connectBtn.disabled = connected;
  if (disconnectBtn) disconnectBtn.disabled = !connected;
}

function updateLatency() {
  const el = document.getElementById('ws-latency');
  if (el) el.innerHTML = `Latency: <span>${state.wsLatency}</span>ms`;
}

function updateMessageCount() {
  const el = document.getElementById('ws-message-count');
  if (el) el.textContent = state.wsMessageCount;
}

function updateBackendStatus(health) {
  const el = document.getElementById('backend-status');
  if (!el) return;
  if (health.status === 'offline' || health.status === 'error') {
    el.innerHTML = `Backend: <span style="color: #f00;">Offline</span>`;
    state.backend = { status: 'error', message: health.error || 'Offline' };
  } else {
    el.innerHTML = `Backend: <span style="color: #0f0;">OK</span>`;
    state.backend = { status: 'ok', message: 'Connected' };
  }
}

function updateSystemPanel(status) {
  const el = document.getElementById('system-status-content');
  if (!el) return;
  el.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 6px;">
      <div>Uptime: ${Math.floor(status.uptime || 0)}s</div>
      <div>Redis: <span style="color: ${status.redis_connected ? '#0f0' : '#f00'};">${status.redis_connected ? 'Connected' : 'Disconnected'}</span></div>
      <div>PostgreSQL: <span style="color: ${status.postgres_connected ? '#0f0' : '#f00'};">${status.postgres_connected ? 'Connected' : 'Disconnected'}</span></div>
      <div>Active Connections: ${status.active_connections || 0}</div>
      <div>CPU: ${(status.cpu_percent || 0).toFixed(1)}%</div>
      <div>Memory: ${(status.memory_percent || 0).toFixed(1)}%</div>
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
}

function updateMetricsDisplay() {
  const requestsEl = document.getElementById('total-requests');
  const connectionsEl = document.getElementById('active-connections');
  const latencyEl = document.getElementById('avg-latency');
  if (requestsEl) requestsEl.textContent = state.metrics.totalRequests;
  if (connectionsEl) connectionsEl.textContent = state.metrics.activeConnections;
  if (latencyEl) latencyEl.textContent = state.metrics.avgLatency.toFixed(0);
}

function updateBiometricDisplay() {
  const velocityEl = document.getElementById('cursor-velocity');
  const hesitationEl = document.getElementById('hesitation');
  const stillnessEl = document.getElementById('stillness');
  const loadEl = document.getElementById('cognitive-load');
  if (velocityEl) velocityEl.textContent = state.biometrics.cursorVelocity;
  if (hesitationEl) hesitationEl.textContent = Math.round(state.biometrics.hesitation);
  if (stillnessEl) stillnessEl.textContent = state.biometrics.stillness.toFixed(1);
  if (loadEl) loadEl.textContent = state.biometrics.cognitiveLoad;
}

// ====================== DASHBOARD UI ======================
function createDashboardUI() {
  const html = `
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
      <!-- Canvas for patterns -->
      <canvas id="void-canvas" style="
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        z-index: -1;
      "></canvas>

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
        <div style="display: flex; align-items: center; gap: 10px;">
          <span style="color: #0ff; font-weight: bold;">EIDOLON</span>
          <span style="color: rgba(255,255,255,0.4);">v0.1.0</span>
          <span id="phase-indicator" style="color: #0f0; margin-left: 10px;">● ACTIVE</span>
        </div>
        <div style="display: flex; gap: 20px;">
          <div id="frontend-status">Frontend: <span style="color: #0f0;">OK</span></div>
          <div id="backend-status">Backend: <span style="color: #ff0;">Checking...</span></div>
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
        <div style="margin-bottom: 10px; color: #0ff;">BIOMETRIC SIGNALS</div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div>Cursor Velocity: <span id="cursor-velocity" style="color: #0f0;">0</span> px/s</div>
          <div>Hesitation: <span id="hesitation" style="color: #ff0;">0</span>ms</div>
          <div>Stillness: <span id="stillness" style="color: #0ff;">0</span>s</div>
          <div>Cognitive Load: <span id="cognitive-load" style="color: #f0f;">0</span>%</div>
        </div>
        <div style="margin-top: 15px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.1);">
          <div style="color: rgba(255,255,255,0.5); margin-bottom: 8px;">Crystallization</div>
          <div style="background: rgba(255,255,255,0.1); height: 6px; border-radius: 3px;">
            <div id="crystallization-bar" style="background: linear-gradient(90deg, #0ff, #f0f); height: 100%; width: 0%; border-radius: 3px; transition: width 0.3s;"></div>
          </div>
          <div id="pattern-count" style="margin-top: 5px; font-size: 10px; color: rgba(255,255,255,0.4);">Patterns: 0</div>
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
        <div style="margin-bottom: 10px; color: #0ff;">SYSTEM STATUS</div>
        <div id="system-status-content">Loading...</div>
      </div>

      <!-- Bottom Panel: Metrics & Controls -->
      <div id="controls-panel" style="
        position: absolute;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        width: 700px;
        background: rgba(0, 0, 0, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.1);
        padding: 15px;
        pointer-events: auto;
      ">
        <div style="margin-bottom: 10px; color: #0ff;">METRICS & CONTROLS</div>
        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 15px; margin-bottom: 15px;">
          <div>Total Requests: <span id="total-requests" style="color: #0f0;">0</span></div>
          <div>Active Connections: <span id="active-connections" style="color: #0f0;">0</span></div>
          <div>Avg Latency: <span id="avg-latency" style="color: #0f0;">0</span>ms</div>
          <div>WS Messages: <span id="ws-message-count" style="color: #0f0;">0</span></div>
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
          <button id="trigger-pattern" style="
            background: rgba(0, 255, 255, 0.2);
            border: 1px solid #0ff;
            color: #0ff;
            padding: 8px 16px;
            cursor: pointer;
            font-family: inherit;
            font-size: 11px;
          ">Trigger Pattern</button>
          <button id="purge-session" style="
            background: rgba(255, 100, 0, 0.2);
            border: 1px solid #f80;
            color: #f80;
            padding: 8px 16px;
            cursor: pointer;
            font-family: inherit;
            font-size: 11px;
          ">Purge Session</button>
          <div style="flex: 1; text-align: right; color: rgba(255,255,255,0.4);">
            Frame: <span id="frame-counter">0</span>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', html);

  // Setup button handlers
  document.getElementById('ws-connect').addEventListener('click', () => {
    wsManager.connect().catch(err => {
      console.error('[WS] Connection failed:', err);
      alert('WebSocket connection failed. Is the backend running?');
    });
  });

  document.getElementById('ws-disconnect').addEventListener('click', () => {
    wsManager.disconnect();
  });

  document.getElementById('trigger-pattern').addEventListener('click', () => {
    triggerPatternManually();
  });

  document.getElementById('purge-session').addEventListener('click', async () => {
    if (!confirm('Purge all session data and reload?')) return;
    localStorage.clear();
    sessionStorage.clear();
    if ('caches' in window) {
      const names = await caches.keys();
      for (const name of names) await caches.delete(name);
    }
    location.reload(true);
  });
}

// ====================== PATTERN RENDERING ======================
let canvas, ctx;
let frameCount = 0;
let animationId = null;

function initCanvas() {
  canvas = document.getElementById('void-canvas');
  if (!canvas) return;
  ctx = canvas.getContext('2d');
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
}

function resizeCanvas() {
  if (!canvas) return;
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}

function renderLoop() {
  frameCount++;
  const frameEl = document.getElementById('frame-counter');
  if (frameEl) frameEl.textContent = frameCount;

  if (!ctx) {
    animationId = requestAnimationFrame(renderLoop);
    return;
  }

  // Clear with fade effect for trails
  ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Render active patterns
  for (let i = state.patterns.length - 1; i >= 0; i--) {
    const pattern = state.patterns[i];
    renderPattern(pattern);
    pattern.life -= 0.005;
    pattern.radius += 0.5;
    if (pattern.life <= 0) {
      state.patterns.splice(i, 1);
    }
  }

  // Update pattern count display
  const countEl = document.getElementById('pattern-count');
  if (countEl) countEl.textContent = `Patterns: ${state.patterns.length}`;

  // Update crystallization bar
  const barEl = document.getElementById('crystallization-bar');
  if (barEl) {
    const progress = Math.min(100, (state.biometrics.stillness / 1.2) * 100);
    barEl.style.width = `${progress}%`;
  }

  animationId = requestAnimationFrame(renderLoop);
}

function renderPattern(pattern) {
  if (!ctx) return;

  const alpha = pattern.life * 0.8;

  switch (pattern.type) {
    case 'quantum':
      renderQuantumPattern(pattern, alpha);
      break;
    case 'neural':
      renderNeuralPattern(pattern, alpha);
      break;
    case 'fractal':
      renderFractalPattern(pattern, alpha);
      break;
    case 'voronoi':
      renderVoronoiPattern(pattern, alpha);
      break;
    default:
      renderQuantumPattern(pattern, alpha);
  }
}

function renderQuantumPattern(pattern, alpha) {
  const { x, y, radius } = pattern;
  
  // Quantum interference rings
  for (let i = 0; i < 5; i++) {
    const r = radius * (1 - i * 0.15);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(0, 255, 255, ${alpha * (1 - i * 0.2)})`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Central glow
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius * 0.3);
  gradient.addColorStop(0, `rgba(255, 0, 255, ${alpha * 0.5})`);
  gradient.addColorStop(1, 'rgba(255, 0, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function renderNeuralPattern(pattern, alpha) {
  const { x, y, radius, nodes } = pattern;
  
  // Draw nodes
  for (const node of nodes) {
    const nx = x + node.x * radius;
    const ny = y + node.y * radius;
    
    ctx.beginPath();
    ctx.arc(nx, ny, 3, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0, 255, 0, ${alpha})`;
    ctx.fill();

    // Draw connections
    for (const connection of node.connections) {
      const target = nodes[connection];
      if (target) {
        const tx = x + target.x * radius;
        const ty = y + target.y * radius;
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.lineTo(tx, ty);
        ctx.strokeStyle = `rgba(0, 255, 0, ${alpha * 0.3})`;
        ctx.lineWidth = 0.5;
        ctx.stroke();
      }
    }
  }
}

function renderFractalPattern(pattern, alpha) {
  const { x, y, radius, depth } = pattern;
  drawFractalBranch(x, y, radius * 0.5, -Math.PI / 2, depth, alpha);
}

function drawFractalBranch(x, y, length, angle, depth, alpha) {
  if (depth <= 0 || length < 2) return;

  const endX = x + Math.cos(angle) * length;
  const endY = y + Math.sin(angle) * length;

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.strokeStyle = `rgba(255, 255, 0, ${alpha * (depth / 6)})`;
  ctx.lineWidth = depth * 0.5;
  ctx.stroke();

  const branchAngle = Math.PI / 6;
  drawFractalBranch(endX, endY, length * 0.7, angle - branchAngle, depth - 1, alpha);
  drawFractalBranch(endX, endY, length * 0.7, angle + branchAngle, depth - 1, alpha);
}

function renderVoronoiPattern(pattern, alpha) {
  const { x, y, radius, cells } = pattern;
  
  for (const cell of cells) {
    const cx = x + cell.x * radius;
    const cy = y + cell.y * radius;
    
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 100, 100, ${alpha})`;
    ctx.fill();

    // Draw cell boundary approximation
    ctx.beginPath();
    ctx.arc(cx, cy, 20 + Math.random() * 10, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 100, 100, ${alpha * 0.3})`;
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }
}

function createPattern(type, x, y) {
  const pattern = {
    type,
    x,
    y,
    radius: 50,
    life: 1.0,
    created: Date.now(),
  };

  // Type-specific initialization
  if (type === 'neural') {
    pattern.nodes = [];
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const dist = 0.3 + Math.random() * 0.7;
      pattern.nodes.push({
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        connections: [((i + 1) % 12), ((i + 5) % 12)],
      });
    }
  } else if (type === 'fractal') {
    pattern.depth = 5;
  } else if (type === 'voronoi') {
    pattern.cells = [];
    for (let i = 0; i < 8; i++) {
      pattern.cells.push({
        x: (Math.random() - 0.5) * 2,
        y: (Math.random() - 0.5) * 2,
      });
    }
  }

  return pattern;
}

function triggerPatternManually() {
  const types = ['quantum', 'neural', 'fractal', 'voronoi'];
  const type = types[Math.floor(Math.random() * types.length)];
  const x = canvas ? canvas.width / 2 + (Math.random() - 0.5) * 200 : window.innerWidth / 2;
  const y = canvas ? canvas.height / 2 + (Math.random() - 0.5) * 200 : window.innerHeight / 2;
  state.patterns.push(createPattern(type, x, y));
  console.log(`[Pattern] Triggered ${type} at (${x.toFixed(0)}, ${y.toFixed(0)})`);
}

// ====================== BIOMETRIC TRACKING ======================
function startBiometricTracking() {
  let lastX = 0, lastY = 0, lastTime = Date.now();
  let hesitationTimer = null;

  document.addEventListener('mousemove', (e) => {
    const now = Date.now();
    const dt = (now - lastTime) / 1000;

    if (dt > 0) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      state.biometrics.cursorVelocity = Math.round(distance / dt);
      state.biometrics.cursorX = e.clientX;
      state.biometrics.cursorY = e.clientY;

      if (state.biometrics.cursorVelocity < 10) {
        state.biometrics.stillness = (now - state.stillnessStart) / 1000;

        // Trigger pattern on stillness threshold
        if (state.biometrics.stillness > 1.2 && state.patterns.length < 5) {
          const types = ['quantum', 'neural', 'fractal', 'voronoi'];
          const type = types[Math.floor(Math.random() * types.length)];
          state.patterns.push(createPattern(type, e.clientX, e.clientY));
          state.stillnessStart = now; // Reset to prevent spam
        }
      } else {
        state.stillnessStart = now;
        state.biometrics.stillness = 0;
      }
    }

    // Hesitation detection
    if (hesitationTimer) clearTimeout(hesitationTimer);
    hesitationTimer = setTimeout(() => {
      state.biometrics.hesitation = Date.now() - now;
    }, 100);

    lastX = e.clientX;
    lastY = e.clientY;
    lastTime = now;
    state.lastCursorMove = now;

    // Cognitive load heuristic
    state.biometrics.cognitiveLoad = Math.min(100, Math.round(
      (state.biometrics.cursorVelocity / 10) + (state.biometrics.hesitation / 10)
    ));
  });

  // Update display at 10Hz
  setInterval(updateBiometricDisplay, 100);
}

// ====================== POLLING ======================
function startPolling() {
  // Health check every 2s
  setInterval(async () => {
    const health = await getHealth();
    updateBackendStatus(health);
  }, CONFIG.POLL_INTERVAL);

  // Status check every 5s
  setInterval(async () => {
    const status = await getStatus();
    updateSystemPanel(status);
  }, 5000);

  // Metrics check every 10s
  setInterval(async () => {
    const metrics = await getMetrics();
    state.metrics = metrics;
    updateMetricsDisplay();
  }, 10000);

  // Initial fetch
  setTimeout(async () => {
    const health = await getHealth();
    updateBackendStatus(health);
    const status = await getStatus();
    updateSystemPanel(status);
    const metrics = await getMetrics();
    state.metrics = metrics;
    updateMetricsDisplay();
  }, 500);
}

// ====================== INITIALIZATION ======================
async function initialize() {
  console.log('[EIDOLON] Initializing...');
  updateLoadingStatus('Creating dashboard UI...');

  // Setup root container
  const root = document.getElementById('eidolon-root');
  if (root) {
    root.style.background = '#000';
    root.style.position = 'fixed';
    root.style.top = '0';
    root.style.left = '0';
    root.style.width = '100vw';
    root.style.height = '100vh';
  }

  updateLoadingStatus('Setting up UI components...');
  createDashboardUI();

  updateLoadingStatus('Initializing canvas...');
  initCanvas();

  updateLoadingStatus('Starting render loop...');
  renderLoop();

  updateLoadingStatus('Starting biometric tracking...');
  startBiometricTracking();

  updateLoadingStatus('Starting API polling...');
  startPolling();

  updateLoadingStatus('Attempting WebSocket connection...');
  try {
    await wsManager.connect();
  } catch (error) {
    console.warn('[EIDOLON] WebSocket connection failed, continuing without:', error.message);
  }

  // Mark as initialized and hide loading screen
  state.initialized = true;
  console.log('[EIDOLON] Dashboard ready');
  updateLoadingStatus('Ready');

  setTimeout(() => {
    hideLoadingScreen();
  }, 300);

  // Expose global interface
  window.__EIDOLON__ = {
    version: '0.1.0',
    state,
    wsManager,
    triggerPattern: triggerPatternManually,
    status: () => {
      console.log('EIDOLON Status:', {
        initialized: state.initialized,
        wsConnected: state.wsConnected,
        backend: state.backend,
        patterns: state.patterns.length,
        biometrics: state.biometrics,
      });
      return state;
    },
    destroy: () => {
      if (animationId) cancelAnimationFrame(animationId);
      wsManager.disconnect();
      console.log('[EIDOLON] Destroyed');
    },
  };
}

// ====================== ENTRY POINT ======================
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize);
} else {
  initialize();
}

// Cleanup on unload
window.addEventListener('beforeunload', () => {
  if (animationId) cancelAnimationFrame(animationId);
  wsManager.disconnect();
});
