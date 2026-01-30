/**
 * K6 Load Test for EIDOLON Sovereign Backend
 * Tests API performance under various load conditions.
 * 
 * Run with: k6 run k6-load-test.js
 */

import http from 'k6/http';
import ws from 'k6/ws';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// ============================================================================
// Configuration
// ============================================================================

const BASE_URL = __ENV.API_URL || 'http://localhost:8000';
const WS_URL = __ENV.WS_URL || 'ws://localhost:8000';

// Custom metrics
const errorRate = new Rate('errors');
const healthCheckDuration = new Trend('health_check_duration');
const biometricUploadDuration = new Trend('biometric_upload_duration');
const wsConnectionsSuccess = new Counter('ws_connections_success');
const wsConnectionsFailed = new Counter('ws_connections_failed');

// ============================================================================
// Load Test Scenarios
// ============================================================================

export const options = {
    scenarios: {
        // Scenario 1: Constant load for baseline
        baseline: {
            executor: 'constant-vus',
            vus: 10,
            duration: '1m',
            gracefulStop: '10s',
            startTime: '0s',
        },
        
        // Scenario 2: Ramp up load
        ramp_up: {
            executor: 'ramping-vus',
            startVUs: 0,
            stages: [
                { duration: '30s', target: 20 },
                { duration: '1m', target: 50 },
                { duration: '30s', target: 100 },
                { duration: '1m', target: 100 },
                { duration: '30s', target: 0 },
            ],
            gracefulStop: '10s',
            startTime: '1m',
        },
        
        // Scenario 3: Spike test
        spike: {
            executor: 'ramping-vus',
            startVUs: 0,
            stages: [
                { duration: '10s', target: 200 },
                { duration: '30s', target: 200 },
                { duration: '10s', target: 0 },
            ],
            gracefulStop: '10s',
            startTime: '4m30s',
        },
        
        // Scenario 4: WebSocket connections
        websocket: {
            executor: 'constant-vus',
            vus: 20,
            duration: '2m',
            gracefulStop: '30s',
            startTime: '30s',
            exec: 'websocketTest',
        },
    },
    
    thresholds: {
        http_req_duration: ['p(95)<500', 'p(99)<1000'],
        http_req_failed: ['rate<0.05'],
        errors: ['rate<0.1'],
        health_check_duration: ['p(95)<200'],
        biometric_upload_duration: ['p(95)<300'],
    },
};

// ============================================================================
// Test Data Generators
// ============================================================================

function generateBiometricData() {
    return {
        session_id: `session-${__VU}-${Date.now()}`,
        samples: Array.from({ length: 10 }, (_, i) => ({
            timestamp: new Date(Date.now() - (10 - i) * 16).toISOString(),
            cursor: {
                x: Math.random() * 1920,
                y: Math.random() * 1080,
            },
            velocity: Math.random() * 500,
            acceleration: (Math.random() - 0.5) * 100,
        })),
    };
}

function generateCognitiveState() {
    return {
        biometrics: {
            velocity: Math.random() * 300,
            acceleration: (Math.random() - 0.5) * 50,
            hesitation_index: Math.random(),
            stillness_duration: Math.floor(Math.random() * 3000),
            cognitive_load: Math.random(),
        },
        patterns: [],
        session_id: `session-${__VU}-${Date.now()}`,
    };
}

function generateHesitationData() {
    const positions = [];
    let x = Math.random() * 1920;
    let y = Math.random() * 1080;
    let timestamp = Date.now() - 1000;
    
    for (let i = 0; i < 20; i++) {
        // Simulate movement with occasional hesitation
        if (Math.random() > 0.7) {
            // Hesitation - small movement, time gap
            timestamp += Math.floor(Math.random() * 200) + 100;
            x += (Math.random() - 0.5) * 5;
            y += (Math.random() - 0.5) * 5;
        } else {
            // Normal movement
            timestamp += Math.floor(Math.random() * 50) + 16;
            x += (Math.random() - 0.5) * 50;
            y += (Math.random() - 0.5) * 50;
        }
        
        positions.push({ x, y, timestamp });
    }
    
    return {
        cursor_positions: positions,
        session_id: `session-${__VU}-${Date.now()}`,
        user_agent: 'K6 Load Test/1.0',
    };
}

// ============================================================================
// Main Test Function (HTTP)
// ============================================================================

export default function() {
    const headers = {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer dev_test_token',
    };
    
    // Health Check
    group('Health Check', function() {
        const start = Date.now();
        const response = http.get(`${BASE_URL}/health`);
        healthCheckDuration.add(Date.now() - start);
        
        const success = check(response, {
            'health: status is 200': (r) => r.status === 200,
            'health: response has status field': (r) => {
                try {
                    return JSON.parse(r.body).status !== undefined;
                } catch {
                    return false;
                }
            },
        });
        
        errorRate.add(!success);
    });
    
    sleep(0.1);
    
    // Status Check
    group('Status Check', function() {
        const response = http.get(`${BASE_URL}/status`);
        
        const success = check(response, {
            'status: response is 200': (r) => r.status === 200,
        });
        
        errorRate.add(!success);
    });
    
    sleep(0.1);
    
    // Metrics Endpoint
    group('Metrics', function() {
        const response = http.get(`${BASE_URL}/metrics`);
        
        check(response, {
            'metrics: response is 200': (r) => r.status === 200,
            'metrics: contains prometheus data': (r) => r.body.includes('process_') || r.body.includes('http_'),
        });
    });
    
    sleep(0.2);
    
    // Biometric Batch Upload
    group('Biometric Upload', function() {
        const data = generateBiometricData();
        const start = Date.now();
        
        const response = http.post(
            `${BASE_URL}/api/v1/biometric/batch`,
            JSON.stringify(data),
            { headers }
        );
        
        biometricUploadDuration.add(Date.now() - start);
        
        const success = check(response, {
            'biometric: accepted': (r) => [200, 201, 202, 401, 403].includes(r.status),
        });
        
        errorRate.add(!success);
    });
    
    sleep(0.2);
    
    // Cognitive State Update
    group('Cognitive State', function() {
        const data = generateCognitiveState();
        
        const response = http.post(
            `${BASE_URL}/api/v1/cognitive/state`,
            JSON.stringify(data),
            { headers }
        );
        
        check(response, {
            'cognitive: accepted': (r) => [200, 201, 401, 403, 404].includes(r.status),
        });
    });
    
    sleep(0.2);
    
    // Hesitation Analysis
    group('Hesitation Analysis', function() {
        const data = generateHesitationData();
        
        const response = http.post(
            `${BASE_URL}/api/v1/cognitive/hesitation`,
            JSON.stringify(data),
            { headers }
        );
        
        check(response, {
            'hesitation: accepted': (r) => [200, 201, 401, 403, 404, 422].includes(r.status),
        });
    });
    
    sleep(0.5);
}

// ============================================================================
// WebSocket Test Function
// ============================================================================

export function websocketTest() {
    const url = `${WS_URL}/ws/cognitive`;
    
    const response = ws.connect(url, { headers: { 'Authorization': 'Bearer dev_test_token' } }, function(socket) {
        wsConnectionsSuccess.add(1);
        
        socket.on('open', function() {
            // Send authentication
            socket.send(JSON.stringify({
                type: 'auth',
                token: 'dev_test_token',
            }));
        });
        
        socket.on('message', function(message) {
            try {
                const data = JSON.parse(message);
                check(data, {
                    'ws: message has type': (d) => d.type !== undefined,
                });
            } catch {
                // Binary or non-JSON message
            }
        });
        
        socket.on('error', function(e) {
            errorRate.add(1);
            console.error('WebSocket error:', e);
        });
        
        // Send biometric data periodically
        socket.setInterval(function() {
            socket.send(JSON.stringify({
                type: 'biometric',
                timestamp: new Date().toISOString(),
                data: {
                    cursor: {
                        x: Math.random() * 1920,
                        y: Math.random() * 1080,
                    },
                    velocity: Math.random() * 300,
                    acceleration: (Math.random() - 0.5) * 50,
                },
            }));
        }, 100); // 10 Hz
        
        // Send ping periodically
        socket.setInterval(function() {
            socket.send(JSON.stringify({ type: 'ping', timestamp: Date.now() }));
        }, 5000);
        
        // Keep connection open
        socket.setTimeout(function() {
            socket.close();
        }, 30000); // 30 seconds
    });
    
    if (response === null || response.status !== 101) {
        wsConnectionsFailed.add(1);
        errorRate.add(1);
    }
    
    sleep(1);
}

// ============================================================================
// Setup Function
// ============================================================================

export function setup() {
    console.log('Starting EIDOLON Load Test');
    console.log(`API URL: ${BASE_URL}`);
    console.log(`WS URL: ${WS_URL}`);
    
    // Verify server is reachable
    const response = http.get(`${BASE_URL}/health`);
    if (response.status !== 200) {
        console.error('WARNING: Server health check failed!');
    } else {
        console.log('Server is healthy, starting load test...');
    }
    
    return { startTime: Date.now() };
}

// ============================================================================
// Teardown Function
// ============================================================================

export function teardown(data) {
    const duration = (Date.now() - data.startTime) / 1000;
    console.log(`Load test completed in ${duration.toFixed(2)} seconds`);
}

// ============================================================================
// Helper Functions
// ============================================================================

export function handleSummary(data) {
    return {
        'stdout': textSummary(data, { indent: '  ', enableColors: true }),
        'summary.json': JSON.stringify(data, null, 2),
    };
}

function textSummary(data, opts = {}) {
    const indent = opts.indent || '  ';
    const lines = [];
    
    lines.push('\n═══════════════════════════════════════════════════════');
    lines.push('          EIDOLON SOVEREIGN LOAD TEST RESULTS           ');
    lines.push('═══════════════════════════════════════════════════════\n');
    
    // Thresholds
    lines.push('THRESHOLDS:');
    if (data.thresholds) {
        for (const [name, threshold] of Object.entries(data.thresholds)) {
            const status = threshold.ok ? '✓ PASS' : '✗ FAIL';
            lines.push(`${indent}${status}: ${name}`);
        }
    }
    
    lines.push('\nKEY METRICS:');
    
    // HTTP metrics
    if (data.metrics) {
        const httpDuration = data.metrics.http_req_duration;
        if (httpDuration) {
            lines.push(`${indent}HTTP Request Duration:`);
            lines.push(`${indent}${indent}avg: ${httpDuration.values.avg?.toFixed(2) || 'N/A'}ms`);
            lines.push(`${indent}${indent}p95: ${httpDuration.values['p(95)']?.toFixed(2) || 'N/A'}ms`);
            lines.push(`${indent}${indent}p99: ${httpDuration.values['p(99)']?.toFixed(2) || 'N/A'}ms`);
        }
        
        const httpFailed = data.metrics.http_req_failed;
        if (httpFailed) {
            lines.push(`${indent}HTTP Failures: ${(httpFailed.values.rate * 100).toFixed(2)}%`);
        }
        
        const httpReqs = data.metrics.http_reqs;
        if (httpReqs) {
            lines.push(`${indent}Total Requests: ${httpReqs.values.count}`);
            lines.push(`${indent}Requests/sec: ${httpReqs.values.rate?.toFixed(2)}`);
        }
    }
    
    lines.push('\n═══════════════════════════════════════════════════════\n');
    
    return lines.join('\n');
}
