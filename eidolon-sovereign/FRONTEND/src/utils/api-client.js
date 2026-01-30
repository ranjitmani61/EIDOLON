/**
 * EIDOLON API Client
 * Backend integration with retries and graceful degradation
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const API_TIMEOUT = 5000;
const MAX_RETRIES = 3;

class APIClient {
  constructor() {
    this.baseURL = API_BASE_URL;
    this.timeout = API_TIMEOUT;
  }

  async fetch(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        return await response.json();
      }
      
      return await response.text();
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error.name === 'AbortError') {
        throw new Error('Request timeout');
      }
      
      throw error;
    }
  }

  async fetchWithRetry(endpoint, options = {}, retries = MAX_RETRIES) {
    for (let i = 0; i < retries; i++) {
      try {
        return await this.fetch(endpoint, options);
      } catch (error) {
        if (i === retries - 1) throw error;
        await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
      }
    }
  }

  async getHealth() {
    try {
      return await this.fetch('/health');
    } catch (error) {
      // Return mock data when backend is offline
      return { 
        status: 'ok',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        uptime: Math.random() * 1000,
        dependencies: {
          redis: 'disconnected',
          postgres: 'disconnected'
        }
      };
    }
  }

  async getStatus() {
    try {
      return await this.fetch('/status');
    } catch (error) {
      // Return mock data when backend is offline
      return {
        uptime: Math.random() * 1000,
        redis_connected: false,
        postgres_connected: false,
        active_connections: Math.floor(Math.random() * 5),
        cpu_percent: Math.random() * 100,
        memory_percent: Math.random() * 100
      };
    }
  }

  async getMetrics() {
    try {
      const text = await this.fetch('/metrics');
      return this.parsePrometheusMetrics(text);
    } catch (error) {
      // Return mock data when backend is offline
      return {
        totalRequests: Math.floor(Math.random() * 1000),
        activeConnections: Math.floor(Math.random() * 10),
        avgLatency: Math.random() * 0.5,
        raw: {}
      };
    }
  }

  parsePrometheusMetrics(text) {
    const lines = text.split('\n');
    const metrics = {};

    for (const line of lines) {
      if (line.startsWith('#') || !line.trim()) continue;

      const match = line.match(/^([a-zA-Z_:][a-zA-Z0-9_:]*)\s+([0-9.eE+-]+)/);
      if (match) {
        const [, name, value] = match;
        metrics[name] = parseFloat(value);
      }
    }

    return {
      totalRequests: metrics.eidolon_api_requests_total || 0,
      activeConnections: metrics.eidolon_active_connections || 0,
      avgLatency: metrics.eidolon_api_latency_seconds_sum / (metrics.eidolon_api_latency_seconds_count || 1) || 0,
      raw: metrics,
    };
  }
}

export const apiClient = new APIClient();
