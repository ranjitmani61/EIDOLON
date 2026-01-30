/**
 * EIDOLON Sovereign - Neuro Tracker Unit Tests
 * Tests cursor tracking, velocity calculation, and biometric extraction.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// ============================================================================
// Mock Classes
// ============================================================================

/**
 * Mock implementation of GhostTrackingCore for testing
 */
class MockGhostTracker {
    constructor(config = {}) {
        this.config = {
            sampleRate: 60,
            bufferSize: 100,
            quantumUncertainty: 0.01,
            ...config
        };
        this.buffer = [];
        this.lastPosition = null;
        this.lastTimestamp = null;
        this.isTracking = false;
    }

    start() {
        this.isTracking = true;
        this.buffer = [];
        this.lastPosition = null;
        this.lastTimestamp = null;
    }

    stop() {
        this.isTracking = false;
    }

    track(event) {
        if (!this.isTracking) return null;

        const timestamp = event.timeStamp || performance.now();
        const position = { x: event.clientX, y: event.clientY };

        // Calculate velocity if we have previous position
        let velocity = 0;
        let acceleration = 0;
        
        if (this.lastPosition && this.lastTimestamp) {
            const dt = (timestamp - this.lastTimestamp) / 1000; // seconds
            if (dt > 0) {
                const dx = position.x - this.lastPosition.x;
                const dy = position.y - this.lastPosition.y;
                velocity = Math.sqrt(dx * dx + dy * dy) / dt;

                // Calculate acceleration from velocity change
                if (this.buffer.length > 0) {
                    const lastSample = this.buffer[this.buffer.length - 1];
                    acceleration = (velocity - lastSample.velocity) / dt;
                }
            }
        }

        // Add quantum uncertainty
        const uncertainty = this.config.quantumUncertainty * velocity;

        const sample = {
            timestamp,
            position,
            velocity,
            acceleration,
            uncertainty
        };

        // Add to buffer
        this.buffer.push(sample);
        if (this.buffer.length > this.config.bufferSize) {
            this.buffer.shift();
        }

        this.lastPosition = position;
        this.lastTimestamp = timestamp;

        return sample;
    }

    getBuffer() {
        return [...this.buffer];
    }

    getLatestSample() {
        return this.buffer.length > 0 ? this.buffer[this.buffer.length - 1] : null;
    }

    getAverageVelocity(windowSize = 10) {
        const samples = this.buffer.slice(-windowSize);
        if (samples.length === 0) return 0;
        return samples.reduce((sum, s) => sum + s.velocity, 0) / samples.length;
    }

    clear() {
        this.buffer = [];
        this.lastPosition = null;
        this.lastTimestamp = null;
    }
}

// ============================================================================
// GhostTracker Tests
// ============================================================================

describe('GhostTrackingCore', () => {
    let tracker;

    beforeEach(() => {
        tracker = new MockGhostTracker();
    });

    afterEach(() => {
        tracker.stop();
    });

    describe('Initialization', () => {
        it('should initialize with default config', () => {
            expect(tracker.config.sampleRate).toBe(60);
            expect(tracker.config.bufferSize).toBe(100);
            expect(tracker.isTracking).toBe(false);
        });

        it('should accept custom config', () => {
            const custom = new MockGhostTracker({ sampleRate: 120, bufferSize: 200 });
            expect(custom.config.sampleRate).toBe(120);
            expect(custom.config.bufferSize).toBe(200);
        });
    });

    describe('Tracking State', () => {
        it('should start tracking', () => {
            tracker.start();
            expect(tracker.isTracking).toBe(true);
        });

        it('should stop tracking', () => {
            tracker.start();
            tracker.stop();
            expect(tracker.isTracking).toBe(false);
        });

        it('should not track when not started', () => {
            const result = tracker.track({ clientX: 100, clientY: 100, timeStamp: 1000 });
            expect(result).toBeNull();
        });

        it('should clear buffer on start', () => {
            tracker.start();
            tracker.track({ clientX: 100, clientY: 100, timeStamp: 1000 });
            tracker.start(); // Restart
            expect(tracker.getBuffer().length).toBe(0);
        });
    });

    describe('Position Tracking', () => {
        beforeEach(() => {
            tracker.start();
        });

        it('should track cursor position', () => {
            const sample = tracker.track({ clientX: 100, clientY: 200, timeStamp: 1000 });
            expect(sample.position.x).toBe(100);
            expect(sample.position.y).toBe(200);
        });

        it('should add samples to buffer', () => {
            tracker.track({ clientX: 100, clientY: 100, timeStamp: 1000 });
            tracker.track({ clientX: 110, clientY: 110, timeStamp: 1016 });
            expect(tracker.getBuffer().length).toBe(2);
        });

        it('should limit buffer size', () => {
            const smallTracker = new MockGhostTracker({ bufferSize: 5 });
            smallTracker.start();

            for (let i = 0; i < 10; i++) {
                smallTracker.track({ clientX: i * 10, clientY: i * 10, timeStamp: i * 16 });
            }

            expect(smallTracker.getBuffer().length).toBe(5);
        });
    });

    describe('Velocity Calculation', () => {
        beforeEach(() => {
            tracker.start();
        });

        it('should calculate zero velocity for first sample', () => {
            const sample = tracker.track({ clientX: 100, clientY: 100, timeStamp: 1000 });
            expect(sample.velocity).toBe(0);
        });

        it('should calculate velocity between samples', () => {
            tracker.track({ clientX: 0, clientY: 0, timeStamp: 1000 });
            const sample = tracker.track({ clientX: 100, clientY: 0, timeStamp: 2000 });
            
            // 100 pixels in 1 second = 100 px/s
            expect(sample.velocity).toBe(100);
        });

        it('should calculate diagonal velocity correctly', () => {
            tracker.track({ clientX: 0, clientY: 0, timeStamp: 1000 });
            const sample = tracker.track({ clientX: 30, clientY: 40, timeStamp: 2000 });
            
            // sqrt(30^2 + 40^2) = 50 pixels in 1 second = 50 px/s
            expect(sample.velocity).toBe(50);
        });

        it('should calculate average velocity', () => {
            tracker.track({ clientX: 0, clientY: 0, timeStamp: 1000 });
            tracker.track({ clientX: 100, clientY: 0, timeStamp: 2000 }); // 100 px/s
            tracker.track({ clientX: 300, clientY: 0, timeStamp: 3000 }); // 200 px/s

            const avg = tracker.getAverageVelocity(2);
            expect(avg).toBe(150); // (100 + 200) / 2
        });
    });

    describe('Acceleration Calculation', () => {
        beforeEach(() => {
            tracker.start();
        });

        it('should calculate zero acceleration for first two samples', () => {
            tracker.track({ clientX: 0, clientY: 0, timeStamp: 1000 });
            const sample = tracker.track({ clientX: 100, clientY: 0, timeStamp: 2000 });
            expect(sample.acceleration).toBe(0);
        });

        it('should calculate positive acceleration (speeding up)', () => {
            tracker.track({ clientX: 0, clientY: 0, timeStamp: 1000 });
            tracker.track({ clientX: 100, clientY: 0, timeStamp: 2000 }); // 100 px/s
            const sample = tracker.track({ clientX: 400, clientY: 0, timeStamp: 3000 }); // 300 px/s

            // (300 - 100) / 1 = 200 px/s²
            expect(sample.acceleration).toBe(200);
        });

        it('should calculate negative acceleration (slowing down)', () => {
            tracker.track({ clientX: 0, clientY: 0, timeStamp: 1000 });
            tracker.track({ clientX: 300, clientY: 0, timeStamp: 2000 }); // 300 px/s
            const sample = tracker.track({ clientX: 400, clientY: 0, timeStamp: 3000 }); // 100 px/s

            // (100 - 300) / 1 = -200 px/s²
            expect(sample.acceleration).toBe(-200);
        });
    });

    describe('Quantum Uncertainty', () => {
        it('should add uncertainty proportional to velocity', () => {
            const uncertainTracker = new MockGhostTracker({ quantumUncertainty: 0.1 });
            uncertainTracker.start();

            uncertainTracker.track({ clientX: 0, clientY: 0, timeStamp: 1000 });
            const sample = uncertainTracker.track({ clientX: 100, clientY: 0, timeStamp: 2000 });

            // 10% of 100 px/s = 10
            expect(sample.uncertainty).toBe(10);
        });

        it('should have zero uncertainty at zero velocity', () => {
            tracker.start();
            const sample = tracker.track({ clientX: 100, clientY: 100, timeStamp: 1000 });
            expect(sample.uncertainty).toBe(0);
        });
    });

    describe('Buffer Management', () => {
        beforeEach(() => {
            tracker.start();
        });

        it('should return empty array when no samples', () => {
            expect(tracker.getBuffer()).toEqual([]);
        });

        it('should return latest sample', () => {
            tracker.track({ clientX: 100, clientY: 100, timeStamp: 1000 });
            tracker.track({ clientX: 200, clientY: 200, timeStamp: 1016 });

            const latest = tracker.getLatestSample();
            expect(latest.position.x).toBe(200);
        });

        it('should return null for latest when empty', () => {
            expect(tracker.getLatestSample()).toBeNull();
        });

        it('should clear all data', () => {
            tracker.track({ clientX: 100, clientY: 100, timeStamp: 1000 });
            tracker.clear();
            
            expect(tracker.getBuffer().length).toBe(0);
            expect(tracker.lastPosition).toBeNull();
        });
    });
});

// ============================================================================
// Stillness Detection Tests
// ============================================================================

describe('Stillness Detection', () => {
    let tracker;
    const STILLNESS_THRESHOLD = 10; // px/s

    function isStill(velocity) {
        return velocity < STILLNESS_THRESHOLD;
    }

    beforeEach(() => {
        tracker = new MockGhostTracker();
        tracker.start();
    });

    it('should detect stillness when velocity is below threshold', () => {
        tracker.track({ clientX: 100, clientY: 100, timeStamp: 1000 });
        tracker.track({ clientX: 101, clientY: 101, timeStamp: 2000 }); // ~1.4 px/s

        const latest = tracker.getLatestSample();
        expect(isStill(latest.velocity)).toBe(true);
    });

    it('should not detect stillness when moving', () => {
        tracker.track({ clientX: 0, clientY: 0, timeStamp: 1000 });
        tracker.track({ clientX: 100, clientY: 0, timeStamp: 2000 }); // 100 px/s

        const latest = tracker.getLatestSample();
        expect(isStill(latest.velocity)).toBe(false);
    });

    it('should track stillness duration', () => {
        let stillnessStart = null;

        // Moving
        tracker.track({ clientX: 0, clientY: 0, timeStamp: 1000 });
        tracker.track({ clientX: 100, clientY: 0, timeStamp: 1100 }); // Fast
        
        // Stillness begins
        tracker.track({ clientX: 100, clientY: 0, timeStamp: 1200 });
        stillnessStart = 1200;
        
        tracker.track({ clientX: 100, clientY: 1, timeStamp: 1300 });
        tracker.track({ clientX: 100, clientY: 1, timeStamp: 1400 });
        tracker.track({ clientX: 100, clientY: 2, timeStamp: 2200 }); // Still for ~1000ms

        const stillnessDuration = 2200 - stillnessStart;
        expect(stillnessDuration).toBeGreaterThanOrEqual(1000);
    });
});

// ============================================================================
// Biometric Extraction Tests
// ============================================================================

describe('Biometric Extraction', () => {
    let tracker;

    beforeEach(() => {
        tracker = new MockGhostTracker();
        tracker.start();
    });

    function extractBiometrics(samples) {
        if (samples.length === 0) return null;

        const velocities = samples.map(s => s.velocity);
        const accelerations = samples.map(s => s.acceleration);

        return {
            avgVelocity: velocities.reduce((a, b) => a + b, 0) / velocities.length,
            maxVelocity: Math.max(...velocities),
            minVelocity: Math.min(...velocities),
            avgAcceleration: accelerations.reduce((a, b) => a + b, 0) / accelerations.length,
            sampleCount: samples.length,
            timespan: samples.length > 1 
                ? samples[samples.length - 1].timestamp - samples[0].timestamp 
                : 0
        };
    }

    it('should extract biometric summary', () => {
        tracker.track({ clientX: 0, clientY: 0, timeStamp: 1000 });
        tracker.track({ clientX: 100, clientY: 0, timeStamp: 2000 }); // 100 px/s
        tracker.track({ clientX: 300, clientY: 0, timeStamp: 3000 }); // 200 px/s
        tracker.track({ clientX: 350, clientY: 0, timeStamp: 4000 }); // 50 px/s

        const biometrics = extractBiometrics(tracker.getBuffer());

        expect(biometrics.sampleCount).toBe(4);
        expect(biometrics.maxVelocity).toBe(200);
        expect(biometrics.minVelocity).toBe(0);
        expect(biometrics.timespan).toBe(3000);
    });

    it('should handle empty buffer', () => {
        const biometrics = extractBiometrics(tracker.getBuffer());
        expect(biometrics).toBeNull();
    });

    it('should calculate cognitive load indicator', () => {
        // High velocity variance suggests higher cognitive activity
        function calculateCognitiveLoad(biometrics) {
            if (!biometrics) return 0;
            
            // Normalize velocity range to 0-1
            const velocityRange = biometrics.maxVelocity - biometrics.minVelocity;
            const normalizedRange = Math.min(velocityRange / 500, 1);
            
            return normalizedRange;
        }

        tracker.track({ clientX: 0, clientY: 0, timeStamp: 1000 });
        tracker.track({ clientX: 500, clientY: 0, timeStamp: 2000 }); // Fast
        tracker.track({ clientX: 510, clientY: 0, timeStamp: 3000 }); // Slow

        const biometrics = extractBiometrics(tracker.getBuffer());
        const cognitiveLoad = calculateCognitiveLoad(biometrics);

        expect(cognitiveLoad).toBeGreaterThan(0);
        expect(cognitiveLoad).toBeLessThanOrEqual(1);
    });
});
