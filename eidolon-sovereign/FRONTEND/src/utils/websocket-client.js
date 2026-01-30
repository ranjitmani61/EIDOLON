/**
 * EIDOLON WebSocket Client (pure JS / ESM)
 */
import { EventEmitter } from './event-emitter.js';

export class EidolonWebSocketClient extends EventEmitter {
  constructor(config) {
    super();
    this.ws = null;

    this.config = {
      url: config.url,
      reconnectInterval: config.reconnectInterval ?? 3000,
      maxReconnectAttempts: config.maxReconnectAttempts ?? 10,
      heartbeatInterval: config.heartbeatInterval ?? 30000,
      token: config.token ?? ''
    };

    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    this.isConnecting = false;
    this.isAuthenticated = false;
    this.messageQueue = [];
    this.pendingRequests = new Map();
  }

  async connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.isConnecting = true;

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.config.url);

        this.ws.onopen = () => {
          this.isConnecting = false;
          this.reconnectAttempts = 0;
          this.emit('connected');

          this._authenticate()
            .then(() => {
              this._startHeartbeat();
              this._flushMessageQueue();
              resolve();
            })
            .catch(reject);
        };

        this.ws.onmessage = (event) => this._handleMessage(event.data);

        this.ws.onerror = (error) => {
          this.emit('error', error);
          reject(error);
        };

        this.ws.onclose = (event) => {
          this.isConnecting = false;
          this.isAuthenticated = false;
          this._stopHeartbeat();
          this.emit('disconnected', { code: event.code, reason: event.reason });

          if (!event.wasClean && this.reconnectAttempts < this.config.maxReconnectAttempts) {
            this._scheduleReconnect();
          }
        };
      } catch (err) {
        this.isConnecting = false;
        reject(err);
      }
    });
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this._stopHeartbeat();

    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }

    this.isAuthenticated = false;
    this.messageQueue = [];
  }

  _scheduleReconnect() {
    if (this.reconnectTimer) return;

    this.reconnectAttempts++;
    const delay = Math.min(
      this.config.reconnectInterval * Math.pow(2, this.reconnectAttempts - 1),
      30000
    );

    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch(() => {});
    }, delay);
  }

  async _authenticate() {
    if (!this.config.token) {
      this.isAuthenticated = true;
      return;
    }

    const res = await this._sendRequest('authenticate', { token: this.config.token });
    if (res && res.success) {
      this.isAuthenticated = true;
      this.emit('authenticated');
      return;
    }
    throw new Error('Authentication failed');
  }

  _startHeartbeat() {
    this._stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (this.isConnected()) {
        this._send({ type: 'ping', data: {}, timestamp: Date.now() });
      }
    }, this.config.heartbeatInterval);
  }

  _stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  _handleMessage(rawData) {
    try {
      const message = JSON.parse(rawData);

      if (message.requestId && this.pendingRequests.has(message.requestId)) {
        const pending = this.pendingRequests.get(message.requestId);
        clearTimeout(pending.timeout);
        this.pendingRequests.delete(message.requestId);

        if (message.type === 'error') pending.reject(new Error(message.data?.message || 'WS error'));
        else pending.resolve(message.data);

        return;
      }

      switch (message.type) {
        case 'pong':
          this.emit('heartbeat', message.data);
          break;
        case 'biometric_data':
          this.emit('biometric', message.data);
          break;
        case 'cognitive_state':
          this.emit('cognitive', message.data);
          break;
        case 'pattern_detected':
          this.emit('pattern', message.data);
          break;
        case 'analysis_result':
          this.emit('analysis', message.data);
          break;
        case 'error':
          this.emit('error', new Error(message.data?.message || 'WS error'));
          break;
        default:
          this.emit('message', message);
      }
    } catch (err) {
      this.emit('error', err);
    }
  }

  _send(message) {
    if (!this.isConnected() || !this.isAuthenticated) {
      this.messageQueue.push(message);
      return;
    }

    try {
      if (this.ws) this.ws.send(JSON.stringify(message));
    } catch (err) {
      this.messageQueue.push(message);
    }
  }

  _flushMessageQueue() {
    while (this.messageQueue.length > 0 && this.isConnected() && this.isAuthenticated) {
      const msg = this.messageQueue.shift();
      if (msg) this._send(msg);
    }
  }

  _sendRequest(type, data, timeout = 10000) {
    return new Promise((resolve, reject) => {
      const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2)}`;

      const timeoutTimer = window.setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error(`Request timeout: ${type}`));
      }, timeout);

      this.pendingRequests.set(requestId, { resolve, reject, timeout: timeoutTimer });

      this._send({ type, data, timestamp: Date.now(), requestId });
    });
  }

  isConnected() {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN && this.isAuthenticated;
  }

  streamBiometricData(data) {
    this._send({ type: 'biometric_data', data, timestamp: Date.now() });
  }

  analyzeCognitiveState(data) {
    return this._sendRequest('analyze_cognitive_state', data);
  }

  detectPatterns(data) {
    return this._sendRequest('detect_patterns', data);
  }

  predictIntent(behavioralData) {
    return this._sendRequest('predict_intent', { behavioral_data: behavioralData });
  }

  analyzeHesitation(cursorData) {
    return this._sendRequest('analyze_hesitation', { cursor_data: cursorData });
  }

  subscribeToCognitiveState(callback) {
    this.on('cognitive', callback);
    this._send({ type: 'subscribe', data: { channel: 'cognitive' }, timestamp: Date.now() });
    return () => {
      this.off('cognitive', callback);
      this._send({ type: 'unsubscribe', data: { channel: 'cognitive' }, timestamp: Date.now() });
    };
  }

  subscribeToPatterns(callback) {
    this.on('pattern', callback);
    this._send({ type: 'subscribe', data: { channel: 'patterns' }, timestamp: Date.now() });
    return () => {
      this.off('pattern', callback);
      this._send({ type: 'unsubscribe', data: { channel: 'patterns' }, timestamp: Date.now() });
    };
  }
}

let wsClient = null;

export function getWebSocketClient(config) {
  if (!wsClient && config) wsClient = new EidolonWebSocketClient(config);
  if (!wsClient) throw new Error('WebSocket client not initialized. Provide config on first call.');
  return wsClient;
}

export function initializeWebSocket(url, token) {
  wsClient = new EidolonWebSocketClient({
    url: url || import.meta.env.VITE_WS_URL || 'ws://localhost:8001',
    token: token || localStorage.getItem('auth_token') || '',
    reconnectInterval: 3000,
    maxReconnectAttempts: 10,
    heartbeatInterval: 30000
  });
  return wsClient;
}
