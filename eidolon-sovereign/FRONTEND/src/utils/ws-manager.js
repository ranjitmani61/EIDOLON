/**
 * EIDOLON WebSocket Manager
 * Real-time connection with backend
 */

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8001';

class WebSocketManager {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.reconnectAttempts = 0;
    this.maxReconnects = 5;
    this.reconnectDelay = 3000;
    this.messageCount = 0;
    this.lastPingTime = 0;
    this.latency = 0;
    this.listeners = new Map();
  }

  connect(endpoint = '/ws/cognitive') {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      try {
        const url = `${WS_URL}${endpoint}`;
        this.ws = new WebSocket(url);

        this.ws.onopen = () => {
          this.connected = true;
          this.reconnectAttempts = 0;
          this.emit('connected');
          this.startHeartbeat();
          resolve();
        };

        this.ws.onmessage = (event) => {
          this.messageCount++;
          
          try {
            const data = JSON.parse(event.data);
            
            if (data.type === 'pong') {
              this.latency = Date.now() - this.lastPingTime;
              this.emit('pong', { latency: this.latency });
              return;
            }

            this.emit('message', data);
          } catch (error) {
            this.emit('error', { message: 'Failed to parse message', error });
          }
        };

        this.ws.onerror = (error) => {
          this.emit('error', error);
          reject(error);
        };

        this.ws.onclose = () => {
          this.connected = false;
          this.emit('disconnected');
          this.stopHeartbeat();
          this.attemptReconnect();
        };

      } catch (error) {
        reject(error);
      }
    });
  }

  disconnect() {
    this.stopHeartbeat();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.reconnectAttempts = 0;
  }

  send(data) {
    if (!this.connected || !this.ws) {
      throw new Error('WebSocket not connected');
    }

    this.ws.send(JSON.stringify(data));
  }

  ping() {
    if (!this.connected) return;
    
    this.lastPingTime = Date.now();
    this.send({ type: 'ping', timestamp: this.lastPingTime });
  }

  startHeartbeat() {
    this.heartbeatInterval = setInterval(() => this.ping(), 30000);
  }

  stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  attemptReconnect() {
    if (this.reconnectAttempts >= this.maxReconnects) {
      this.emit('reconnect_failed');
      return;
    }

    this.reconnectAttempts++;
    setTimeout(() => {
      this.connect().catch(() => {});
    }, this.reconnectDelay);
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
  }

  off(event, callback) {
    if (!this.listeners.has(event)) return;
    const callbacks = this.listeners.get(event);
    const index = callbacks.indexOf(callback);
    if (index > -1) callbacks.splice(index, 1);
  }

  emit(event, data) {
    if (!this.listeners.has(event)) return;
    this.listeners.get(event).forEach(callback => callback(data));
  }

  getStats() {
    return {
      connected: this.connected,
      messageCount: this.messageCount,
      latency: this.latency,
      reconnectAttempts: this.reconnectAttempts,
    };
  }
}

export const wsManager = new WebSocketManager();
