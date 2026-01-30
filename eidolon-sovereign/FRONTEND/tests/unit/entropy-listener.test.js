/**
 * EIDOLON Sovereign - Entropy Listener Unit Tests
 * Tests random event collection and entropy generation for pattern seeding.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// ============================================================================
// Entropy Listener Mock Implementation
// ============================================================================

class MockEntropyListener {
    constructor(config = {}) {
        this.config = {
            bufferSize: 256,
            sampleInterval: 100,
            sources: ['mouse', 'keyboard', 'timing'],
            ...config
        };
        
        this.entropyPool = [];
        this.isCollecting = false;
        this.eventCount = 0;
        this.lastCollectionTime = null;
    }

    start() {
        this.isCollecting = true;
        this.lastCollectionTime = performance.now();
    }

    stop() {
        this.isCollecting = false;
    }

    collectMouseEntropy(event) {
        if (!this.isCollecting) return;
        
        const entropy = this._extractMouseEntropy(event);
        this._addToPool(entropy);
    }

    collectKeyboardEntropy(event) {
        if (!this.isCollecting) return;
        
        const entropy = this._extractKeyboardEntropy(event);
        this._addToPool(entropy);
    }

    collectTimingEntropy() {
        if (!this.isCollecting) return;
        
        const now = performance.now();
        const entropy = {
            source: 'timing',
            value: (now % 1000) / 1000, // Fractional part of time
            timestamp: now
        };
        this._addToPool(entropy);
    }

    _extractMouseEntropy(event) {
        // Extract entropy from mouse position low bits and timing
        const xLowBits = event.clientX & 0xFF;
        const yLowBits = event.clientY & 0xFF;
        const timeLowBits = Math.floor(event.timeStamp || performance.now()) & 0xFF;

        return {
            source: 'mouse',
            value: (xLowBits ^ yLowBits ^ timeLowBits) / 255,
            timestamp: event.timeStamp || performance.now(),
            raw: { x: xLowBits, y: yLowBits, t: timeLowBits }
        };
    }

    _extractKeyboardEntropy(event) {
        const timeLowBits = Math.floor(event.timeStamp || performance.now()) & 0xFF;
        const keyLowBits = event.keyCode & 0xFF;

        return {
            source: 'keyboard',
            value: (timeLowBits ^ keyLowBits) / 255,
            timestamp: event.timeStamp || performance.now(),
            raw: { key: keyLowBits, t: timeLowBits }
        };
    }

    _addToPool(entropy) {
        this.entropyPool.push(entropy);
        this.eventCount++;

        if (this.entropyPool.length > this.config.bufferSize) {
            this.entropyPool.shift();
        }
    }

    getEntropyValue() {
        if (this.entropyPool.length === 0) return 0;

        // Mix all entropy values
        let mixed = 0;
        for (const entry of this.entropyPool) {
            mixed = this._mixEntropy(mixed, entry.value);
        }

        return mixed;
    }

    _mixEntropy(a, b) {
        // Simple mixing function
        return ((a * 31337) + (b * 65537)) % 1;
    }

    getEntropyBytes(count) {
        const bytes = [];
        const baseValue = this.getEntropyValue();

        for (let i = 0; i < count; i++) {
            const value = (baseValue * (i + 1) * 65537) % 256;
            bytes.push(Math.floor(value));
        }

        return bytes;
    }

    getEntropyStats() {
        return {
            poolSize: this.entropyPool.length,
            maxPoolSize: this.config.bufferSize,
            eventCount: this.eventCount,
            isCollecting: this.isCollecting,
            sourceBreakdown: this._getSourceBreakdown()
        };
    }

    _getSourceBreakdown() {
        const breakdown = { mouse: 0, keyboard: 0, timing: 0 };
        
        for (const entry of this.entropyPool) {
            if (breakdown[entry.source] !== undefined) {
                breakdown[entry.source]++;
            }
        }

        return breakdown;
    }

    clear() {
        this.entropyPool = [];
        this.eventCount = 0;
    }
}

// ============================================================================
// Entropy Listener Tests
// ============================================================================

describe('EntropyListener', () => {
    let listener;

    beforeEach(() => {
        listener = new MockEntropyListener();
    });

    afterEach(() => {
        listener.stop();
    });

    describe('Initialization', () => {
        it('should initialize with default config', () => {
            expect(listener.config.bufferSize).toBe(256);
            expect(listener.isCollecting).toBe(false);
            expect(listener.entropyPool.length).toBe(0);
        });

        it('should accept custom config', () => {
            const custom = new MockEntropyListener({ bufferSize: 512 });
            expect(custom.config.bufferSize).toBe(512);
        });
    });

    describe('Collection State', () => {
        it('should start collecting', () => {
            listener.start();
            expect(listener.isCollecting).toBe(true);
        });

        it('should stop collecting', () => {
            listener.start();
            listener.stop();
            expect(listener.isCollecting).toBe(false);
        });

        it('should not collect when stopped', () => {
            listener.collectMouseEntropy({ clientX: 100, clientY: 200, timeStamp: 1000 });
            expect(listener.entropyPool.length).toBe(0);
        });
    });

    describe('Mouse Entropy', () => {
        beforeEach(() => {
            listener.start();
        });

        it('should collect entropy from mouse events', () => {
            listener.collectMouseEntropy({ clientX: 100, clientY: 200, timeStamp: 1000 });
            expect(listener.entropyPool.length).toBe(1);
            expect(listener.entropyPool[0].source).toBe('mouse');
        });

        it('should extract low bits for entropy', () => {
            listener.collectMouseEntropy({ clientX: 257, clientY: 513, timeStamp: 1000 });
            
            const entry = listener.entropyPool[0];
            expect(entry.raw.x).toBe(1); // 257 & 0xFF = 1
            expect(entry.raw.y).toBe(1); // 513 & 0xFF = 1
        });

        it('should produce values between 0 and 1', () => {
            listener.collectMouseEntropy({ clientX: 500, clientY: 600, timeStamp: 5000 });
            
            const entry = listener.entropyPool[0];
            expect(entry.value).toBeGreaterThanOrEqual(0);
            expect(entry.value).toBeLessThanOrEqual(1);
        });
    });

    describe('Keyboard Entropy', () => {
        beforeEach(() => {
            listener.start();
        });

        it('should collect entropy from keyboard events', () => {
            listener.collectKeyboardEntropy({ keyCode: 65, timeStamp: 1000 });
            expect(listener.entropyPool.length).toBe(1);
            expect(listener.entropyPool[0].source).toBe('keyboard');
        });

        it('should produce different values for different keys', () => {
            listener.collectKeyboardEntropy({ keyCode: 65, timeStamp: 1000 });
            listener.collectKeyboardEntropy({ keyCode: 66, timeStamp: 1000 });

            expect(listener.entropyPool[0].value).not.toBe(listener.entropyPool[1].value);
        });
    });

    describe('Timing Entropy', () => {
        beforeEach(() => {
            listener.start();
        });

        it('should collect timing entropy', () => {
            listener.collectTimingEntropy();
            expect(listener.entropyPool.length).toBe(1);
            expect(listener.entropyPool[0].source).toBe('timing');
        });

        it('should produce values between 0 and 1', () => {
            listener.collectTimingEntropy();
            
            const entry = listener.entropyPool[0];
            expect(entry.value).toBeGreaterThanOrEqual(0);
            expect(entry.value).toBeLessThan(1);
        });
    });

    describe('Entropy Pool', () => {
        beforeEach(() => {
            listener.start();
        });

        it('should limit pool size', () => {
            const smallListener = new MockEntropyListener({ bufferSize: 5 });
            smallListener.start();

            for (let i = 0; i < 10; i++) {
                smallListener.collectMouseEntropy({ clientX: i, clientY: i, timeStamp: i });
            }

            expect(smallListener.entropyPool.length).toBe(5);
        });

        it('should count all events', () => {
            const smallListener = new MockEntropyListener({ bufferSize: 5 });
            smallListener.start();

            for (let i = 0; i < 10; i++) {
                smallListener.collectMouseEntropy({ clientX: i, clientY: i, timeStamp: i });
            }

            expect(smallListener.eventCount).toBe(10);
        });

        it('should clear pool', () => {
            listener.collectMouseEntropy({ clientX: 100, clientY: 100, timeStamp: 1000 });
            listener.clear();

            expect(listener.entropyPool.length).toBe(0);
            expect(listener.eventCount).toBe(0);
        });
    });

    describe('Entropy Value Generation', () => {
        beforeEach(() => {
            listener.start();
        });

        it('should return 0 for empty pool', () => {
            expect(listener.getEntropyValue()).toBe(0);
        });

        it('should return value between 0 and 1', () => {
            for (let i = 0; i < 10; i++) {
                listener.collectMouseEntropy({ clientX: Math.random() * 1000, clientY: Math.random() * 1000, timeStamp: i });
            }

            const value = listener.getEntropyValue();
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThan(1);
        });

        it('should produce different values for different inputs', () => {
            listener.collectMouseEntropy({ clientX: 100, clientY: 100, timeStamp: 1000 });
            const value1 = listener.getEntropyValue();

            listener.clear();
            listener.collectMouseEntropy({ clientX: 500, clientY: 500, timeStamp: 2000 });
            const value2 = listener.getEntropyValue();

            expect(value1).not.toBe(value2);
        });
    });

    describe('Entropy Bytes', () => {
        beforeEach(() => {
            listener.start();
            for (let i = 0; i < 20; i++) {
                listener.collectMouseEntropy({ clientX: i * 50, clientY: i * 30, timeStamp: i * 16 });
            }
        });

        it('should generate requested number of bytes', () => {
            const bytes = listener.getEntropyBytes(16);
            expect(bytes.length).toBe(16);
        });

        it('should generate values between 0 and 255', () => {
            const bytes = listener.getEntropyBytes(32);
            
            for (const byte of bytes) {
                expect(byte).toBeGreaterThanOrEqual(0);
                expect(byte).toBeLessThan(256);
            }
        });

        it('should be deterministic for same pool', () => {
            const bytes1 = listener.getEntropyBytes(8);
            const bytes2 = listener.getEntropyBytes(8);

            expect(bytes1).toEqual(bytes2);
        });
    });

    describe('Statistics', () => {
        beforeEach(() => {
            listener.start();
        });

        it('should provide entropy stats', () => {
            listener.collectMouseEntropy({ clientX: 100, clientY: 100, timeStamp: 1000 });
            listener.collectKeyboardEntropy({ keyCode: 65, timeStamp: 1100 });
            listener.collectTimingEntropy();

            const stats = listener.getEntropyStats();

            expect(stats.poolSize).toBe(3);
            expect(stats.eventCount).toBe(3);
            expect(stats.isCollecting).toBe(true);
        });

        it('should breakdown by source', () => {
            listener.collectMouseEntropy({ clientX: 100, clientY: 100, timeStamp: 1000 });
            listener.collectMouseEntropy({ clientX: 200, clientY: 200, timeStamp: 1100 });
            listener.collectKeyboardEntropy({ keyCode: 65, timeStamp: 1200 });

            const stats = listener.getEntropyStats();

            expect(stats.sourceBreakdown.mouse).toBe(2);
            expect(stats.sourceBreakdown.keyboard).toBe(1);
            expect(stats.sourceBreakdown.timing).toBe(0);
        });
    });
});

// ============================================================================
// Pattern Seeding Tests
// ============================================================================

describe('Pattern Seeding from Entropy', () => {
    let listener;

    beforeEach(() => {
        listener = new MockEntropyListener();
        listener.start();
    });

    function generatePatternSeed(entropyBytes) {
        // Convert entropy bytes to pattern parameters
        if (entropyBytes.length < 8) {
            throw new Error('Need at least 8 bytes for pattern seed');
        }

        return {
            type: ['quantum', 'voronoi', 'neural', 'fractal', 'crystalline', 'organic'][entropyBytes[0] % 6],
            baseHue: (entropyBytes[1] / 255) * 360,
            complexity: entropyBytes[2] / 255,
            symmetry: entropyBytes[3] % 8,
            seedX: entropyBytes[4] / 255,
            seedY: entropyBytes[5] / 255,
            growth: entropyBytes[6] / 255,
            decay: entropyBytes[7] / 255
        };
    }

    it('should generate pattern seed from entropy', () => {
        for (let i = 0; i < 20; i++) {
            listener.collectMouseEntropy({ clientX: i * 100, clientY: i * 50, timeStamp: i * 16 });
        }

        const bytes = listener.getEntropyBytes(8);
        const seed = generatePatternSeed(bytes);

        expect(seed.type).toMatch(/^(quantum|voronoi|neural|fractal|crystalline|organic)$/);
        expect(seed.baseHue).toBeGreaterThanOrEqual(0);
        expect(seed.baseHue).toBeLessThan(360);
        expect(seed.complexity).toBeGreaterThanOrEqual(0);
        expect(seed.complexity).toBeLessThanOrEqual(1);
    });

    it('should produce different seeds for different entropy', () => {
        for (let i = 0; i < 10; i++) {
            listener.collectMouseEntropy({ clientX: 100, clientY: 100, timeStamp: i * 16 });
        }
        const seed1 = generatePatternSeed(listener.getEntropyBytes(8));

        listener.clear();
        for (let i = 0; i < 10; i++) {
            listener.collectMouseEntropy({ clientX: 500, clientY: 500, timeStamp: i * 16 + 1000 });
        }
        const seed2 = generatePatternSeed(listener.getEntropyBytes(8));

        // At least some parameters should differ
        const different = seed1.type !== seed2.type || 
                         seed1.baseHue !== seed2.baseHue ||
                         seed1.complexity !== seed2.complexity;
        expect(different).toBe(true);
    });
});
