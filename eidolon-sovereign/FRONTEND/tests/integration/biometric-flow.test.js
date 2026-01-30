/**
 * EIDOLON Sovereign - Biometric Flow Integration Tests
 * Tests end-to-end biometric data collection, processing, and pattern triggering.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// ============================================================================
// Mock Biometric Pipeline
// ============================================================================

class MockBiometricCollector {
    constructor() {
        this.isCollecting = false;
        this.buffer = [];
        this.maxBufferSize = 100;
    }

    start() { this.isCollecting = true; }
    stop() { this.isCollecting = false; }

    collect(event) {
        if (!this.isCollecting) return null;

        const sample = {
            timestamp: performance.now(),
            x: event.clientX || 0,
            y: event.clientY || 0,
            type: event.type || 'unknown'
        };

        this.buffer.push(sample);
        if (this.buffer.length > this.maxBufferSize) {
            this.buffer.shift();
        }

        return sample;
    }

    getBuffer() { return [...this.buffer]; }
    clear() { this.buffer = []; }
}

class MockBiometricProcessor {
    process(samples) {
        if (samples.length < 2) {
            return {
                velocity: 0,
                acceleration: 0,
                hesitation: 0,
                direction: null,
                stillness: true
            };
        }

        // Calculate velocity
        const velocities = [];
        for (let i = 1; i < samples.length; i++) {
            const dx = samples[i].x - samples[i-1].x;
            const dy = samples[i].y - samples[i-1].y;
            const dt = (samples[i].timestamp - samples[i-1].timestamp) / 1000;
            if (dt > 0) {
                velocities.push(Math.sqrt(dx*dx + dy*dy) / dt);
            }
        }

        const avgVelocity = velocities.reduce((a, b) => a + b, 0) / velocities.length || 0;

        // Calculate acceleration
        const accelerations = [];
        for (let i = 1; i < velocities.length; i++) {
            const dv = velocities[i] - velocities[i-1];
            const dt = (samples[i+1].timestamp - samples[i].timestamp) / 1000;
            if (dt > 0) {
                accelerations.push(dv / dt);
            }
        }

        const avgAcceleration = accelerations.reduce((a, b) => a + b, 0) / accelerations.length || 0;

        // Calculate direction
        const lastSample = samples[samples.length - 1];
        const firstSample = samples[0];
        const direction = Math.atan2(lastSample.y - firstSample.y, lastSample.x - firstSample.x);

        // Calculate hesitation (variance in velocity)
        const velocityMean = avgVelocity;
        const velocityVariance = velocities.reduce((sum, v) => sum + Math.pow(v - velocityMean, 2), 0) / velocities.length || 0;
        const hesitation = Math.min(1, velocityVariance / 10000);

        return {
            velocity: avgVelocity,
            acceleration: avgAcceleration,
            hesitation,
            direction,
            stillness: avgVelocity < 10
        };
    }
}

class MockPatternTrigger {
    constructor(config = {}) {
        this.config = {
            stillnessThreshold: 1200,
            velocityTrigger: 50,
            hesitationTrigger: 0.3,
            ...config
        };

        this.state = 'idle';
        this.stillnessStart = null;
        this.triggeredPatterns = [];
    }

    evaluate(biometrics) {
        const triggers = [];

        // Stillness-based pattern trigger
        if (biometrics.stillness) {
            if (!this.stillnessStart) {
                this.stillnessStart = performance.now();
            } else {
                const stillnessDuration = performance.now() - this.stillnessStart;
                if (stillnessDuration >= this.config.stillnessThreshold) {
                    triggers.push({ type: 'stillness', duration: stillnessDuration });
                }
            }
        } else {
            this.stillnessStart = null;
        }

        // High velocity pattern trigger
        if (biometrics.velocity > this.config.velocityTrigger) {
            triggers.push({ type: 'velocity', value: biometrics.velocity });
        }

        // Hesitation pattern trigger
        if (biometrics.hesitation > this.config.hesitationTrigger) {
            triggers.push({ type: 'hesitation', value: biometrics.hesitation });
        }

        this.triggeredPatterns.push(...triggers);
        return triggers;
    }

    getTriggeredPatterns() { return [...this.triggeredPatterns]; }
    reset() { 
        this.state = 'idle'; 
        this.stillnessStart = null;
        this.triggeredPatterns = [];
    }
}

class MockBiometricPipeline {
    constructor() {
        this.collector = new MockBiometricCollector();
        this.processor = new MockBiometricProcessor();
        this.trigger = new MockPatternTrigger();
        this.eventHistory = [];
    }

    start() {
        this.collector.start();
    }

    stop() {
        this.collector.stop();
    }

    processEvent(event) {
        const sample = this.collector.collect(event);
        if (!sample) return null;

        const samples = this.collector.getBuffer();
        const biometrics = this.processor.process(samples);
        const triggers = this.trigger.evaluate(biometrics);

        const result = { sample, biometrics, triggers };
        this.eventHistory.push(result);

        return result;
    }

    getState() {
        return {
            collecting: this.collector.isCollecting,
            bufferSize: this.collector.getBuffer().length,
            triggeredCount: this.trigger.getTriggeredPatterns().length
        };
    }

    reset() {
        this.collector.clear();
        this.trigger.reset();
        this.eventHistory = [];
    }
}

// ============================================================================
// Integration Tests
// ============================================================================

describe('Biometric Flow Integration', () => {
    let pipeline;

    beforeEach(() => {
        pipeline = new MockBiometricPipeline();
        pipeline.start();
    });

    afterEach(() => {
        pipeline.stop();
    });

    describe('Data Collection', () => {
        it('should collect mouse events when started', () => {
            pipeline.processEvent({ clientX: 100, clientY: 100, type: 'mousemove' });
            pipeline.processEvent({ clientX: 150, clientY: 150, type: 'mousemove' });

            expect(pipeline.collector.getBuffer().length).toBe(2);
        });

        it('should not collect when stopped', () => {
            pipeline.stop();
            pipeline.processEvent({ clientX: 100, clientY: 100, type: 'mousemove' });

            expect(pipeline.collector.getBuffer().length).toBe(0);
        });
    });

    describe('Biometric Processing', () => {
        it('should calculate velocity from movement', () => {
            // Simulate movement
            const events = [];
            const baseTime = performance.now();

            for (let i = 0; i < 10; i++) {
                events.push({
                    clientX: 100 + i * 20,
                    clientY: 100 + i * 10,
                    type: 'mousemove'
                });
            }

            let result;
            for (const event of events) {
                result = pipeline.processEvent(event);
            }

            expect(result.biometrics.velocity).toBeGreaterThan(0);
        });

        it('should detect stillness with no movement', () => {
            // Same position events
            for (let i = 0; i < 10; i++) {
                pipeline.processEvent({ clientX: 100, clientY: 100, type: 'mousemove' });
            }

            const samples = pipeline.collector.getBuffer();
            const biometrics = pipeline.processor.process(samples);

            expect(biometrics.stillness).toBe(true);
        });

        it('should calculate hesitation from erratic movement', () => {
            // Erratic movement (varying velocities)
            const events = [
                { clientX: 100, clientY: 100 },
                { clientX: 200, clientY: 100 }, // Fast
                { clientX: 201, clientY: 100 }, // Slow
                { clientX: 350, clientY: 100 }, // Fast
                { clientX: 352, clientY: 100 }, // Slow
                { clientX: 500, clientY: 100 }, // Fast
            ];

            for (const event of events) {
                pipeline.processEvent({ ...event, type: 'mousemove' });
            }

            const samples = pipeline.collector.getBuffer();
            const biometrics = pipeline.processor.process(samples);

            expect(biometrics.hesitation).toBeGreaterThan(0);
        });
    });

    describe('Pattern Triggering', () => {
        it('should trigger stillness pattern after threshold', async () => {
            const trigger = new MockPatternTrigger({ stillnessThreshold: 100 }); // Short for testing

            // Simulate stillness
            for (let i = 0; i < 5; i++) {
                trigger.evaluate({ stillness: true, velocity: 0, hesitation: 0 });
            }

            // Wait for threshold
            await new Promise(resolve => setTimeout(resolve, 150));

            const triggers = trigger.evaluate({ stillness: true, velocity: 0, hesitation: 0 });

            expect(triggers.some(t => t.type === 'stillness')).toBe(true);
        });

        it('should trigger velocity pattern on fast movement', () => {
            const result = pipeline.trigger.evaluate({
                stillness: false,
                velocity: 100,
                hesitation: 0
            });

            expect(result.some(t => t.type === 'velocity')).toBe(true);
        });

        it('should trigger hesitation pattern on uncertain movement', () => {
            const result = pipeline.trigger.evaluate({
                stillness: false,
                velocity: 20,
                hesitation: 0.5
            });

            expect(result.some(t => t.type === 'hesitation')).toBe(true);
        });
    });

    describe('Full Pipeline Flow', () => {
        it('should process event end-to-end', () => {
            const result = pipeline.processEvent({
                clientX: 100,
                clientY: 100,
                type: 'mousemove'
            });

            expect(result).not.toBeNull();
            expect(result.sample).toBeDefined();
            expect(result.biometrics).toBeDefined();
            expect(result.triggers).toBeDefined();
        });

        it('should track event history', () => {
            for (let i = 0; i < 5; i++) {
                pipeline.processEvent({
                    clientX: 100 + i * 10,
                    clientY: 100,
                    type: 'mousemove'
                });
            }

            expect(pipeline.eventHistory.length).toBe(5);
        });

        it('should reset state correctly', () => {
            pipeline.processEvent({ clientX: 100, clientY: 100, type: 'mousemove' });
            pipeline.reset();

            expect(pipeline.collector.getBuffer().length).toBe(0);
            expect(pipeline.trigger.getTriggeredPatterns().length).toBe(0);
            expect(pipeline.eventHistory.length).toBe(0);
        });
    });

    describe('State Reporting', () => {
        it('should report pipeline state', () => {
            pipeline.processEvent({ clientX: 100, clientY: 100, type: 'mousemove' });

            const state = pipeline.getState();

            expect(state.collecting).toBe(true);
            expect(state.bufferSize).toBe(1);
        });
    });
});

// ============================================================================
// Mock WebSocket Integration Tests
// ============================================================================

describe('WebSocket Biometric Streaming', () => {
    class MockWebSocketClient {
        constructor() {
            this.messages = [];
            this.connected = false;
            this.messageHandler = null;
        }

        connect() {
            this.connected = true;
        }

        disconnect() {
            this.connected = false;
        }

        send(data) {
            if (!this.connected) throw new Error('Not connected');
            this.messages.push(data);
        }

        onMessage(handler) {
            this.messageHandler = handler;
        }

        simulateMessage(data) {
            if (this.messageHandler) {
                this.messageHandler(data);
            }
        }
    }

    class BiometricStreamer {
        constructor(wsClient, pipeline) {
            this.ws = wsClient;
            this.pipeline = pipeline;
            this.batchSize = 10;
            this.batch = [];
        }

        stream(biometrics) {
            this.batch.push(biometrics);

            if (this.batch.length >= this.batchSize) {
                this.flush();
            }
        }

        flush() {
            if (this.batch.length > 0 && this.ws.connected) {
                this.ws.send({
                    type: 'biometric_batch',
                    data: this.batch,
                    timestamp: performance.now()
                });
                this.batch = [];
            }
        }
    }

    let wsClient;
    let pipeline;
    let streamer;

    beforeEach(() => {
        wsClient = new MockWebSocketClient();
        pipeline = new MockBiometricPipeline();
        streamer = new BiometricStreamer(wsClient, pipeline);
        wsClient.connect();
        pipeline.start();
    });

    it('should batch biometric data', () => {
        for (let i = 0; i < 5; i++) {
            streamer.stream({ velocity: i * 10, hesitation: 0.1 });
        }

        expect(streamer.batch.length).toBe(5);
        expect(wsClient.messages.length).toBe(0); // Not flushed yet
    });

    it('should flush batch when full', () => {
        for (let i = 0; i < 10; i++) {
            streamer.stream({ velocity: i * 10, hesitation: 0.1 });
        }

        expect(wsClient.messages.length).toBe(1);
        expect(wsClient.messages[0].type).toBe('biometric_batch');
        expect(wsClient.messages[0].data.length).toBe(10);
        expect(streamer.batch.length).toBe(0);
    });

    it('should not send when disconnected', () => {
        wsClient.disconnect();

        for (let i = 0; i < 15; i++) {
            streamer.stream({ velocity: i * 10, hesitation: 0.1 });
        }

        streamer.flush();
        expect(wsClient.messages.length).toBe(0);
    });
});

// ============================================================================
// Performance Tests
// ============================================================================

describe('Biometric Pipeline Performance', () => {
    let pipeline;

    beforeEach(() => {
        pipeline = new MockBiometricPipeline();
        pipeline.start();
    });

    it('should handle high-frequency events', () => {
        const eventCount = 1000;
        const startTime = performance.now();

        for (let i = 0; i < eventCount; i++) {
            pipeline.processEvent({
                clientX: Math.random() * 1920,
                clientY: Math.random() * 1080,
                type: 'mousemove'
            });
        }

        const duration = performance.now() - startTime;

        // Should process 1000 events in under 100ms
        expect(duration).toBeLessThan(100);
    });

    it('should maintain buffer size limit', () => {
        for (let i = 0; i < 500; i++) {
            pipeline.processEvent({
                clientX: i,
                clientY: i,
                type: 'mousemove'
            });
        }

        expect(pipeline.collector.getBuffer().length).toBe(100); // maxBufferSize
    });
});
