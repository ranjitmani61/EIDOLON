/**
 * EIDOLON Sovereign - Phase Shift Unit Tests
 * Tests system phase transitions and state machine logic.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// ============================================================================
// Phase Shift Manager Mock Implementation
// ============================================================================

const PHASES = {
    DORMANT: 'dormant',
    LISTENING: 'listening',
    TRACKING: 'tracking',
    CRYSTALLIZING: 'crystallizing',
    MANIFESTED: 'manifested',
    DISSOLVING: 'dissolving'
};

const PHASE_TRANSITIONS = {
    [PHASES.DORMANT]: [PHASES.LISTENING],
    [PHASES.LISTENING]: [PHASES.TRACKING, PHASES.DORMANT],
    [PHASES.TRACKING]: [PHASES.CRYSTALLIZING, PHASES.LISTENING],
    [PHASES.CRYSTALLIZING]: [PHASES.MANIFESTED, PHASES.DISSOLVING],
    [PHASES.MANIFESTED]: [PHASES.DISSOLVING],
    [PHASES.DISSOLVING]: [PHASES.LISTENING]
};

class MockPhaseShiftManager {
    constructor(config = {}) {
        this.config = {
            stillnessThreshold: 1200,
            crystallizationDuration: 2000,
            dissolutionDuration: 500,
            transitionEasing: 'ease-out',
            ...config
        };

        this.currentPhase = PHASES.DORMANT;
        this.previousPhase = null;
        this.phaseProgress = 0;
        this.phaseStartTime = null;
        this.callbacks = new Map();
        this.transitionHistory = [];
        this.isTransitioning = false;
    }

    getCurrentPhase() {
        return this.currentPhase;
    }

    getPhaseProgress() {
        return this.phaseProgress;
    }

    canTransitionTo(targetPhase) {
        const allowedTransitions = PHASE_TRANSITIONS[this.currentPhase] || [];
        return allowedTransitions.includes(targetPhase);
    }

    transitionTo(targetPhase, immediate = false) {
        if (!this.canTransitionTo(targetPhase)) {
            return {
                success: false,
                error: `Cannot transition from ${this.currentPhase} to ${targetPhase}`
            };
        }

        this.previousPhase = this.currentPhase;
        this.currentPhase = targetPhase;
        this.phaseStartTime = performance.now();
        this.phaseProgress = 0;
        this.isTransitioning = !immediate;

        this.transitionHistory.push({
            from: this.previousPhase,
            to: targetPhase,
            timestamp: this.phaseStartTime,
            immediate
        });

        this._emitEvent('phaseChange', {
            from: this.previousPhase,
            to: targetPhase,
            timestamp: this.phaseStartTime
        });

        if (immediate) {
            this.phaseProgress = 1;
            this.isTransitioning = false;
            this._emitEvent('phaseComplete', { phase: targetPhase });
        }

        return { success: true, phase: targetPhase };
    }

    updateProgress(deltaTime) {
        if (!this.isTransitioning) return;

        const phaseDuration = this._getPhaseDuration(this.currentPhase);
        this.phaseProgress = Math.min(1, this.phaseProgress + (deltaTime / phaseDuration));

        if (this.phaseProgress >= 1) {
            this.isTransitioning = false;
            this._emitEvent('phaseComplete', { phase: this.currentPhase });
        }
    }

    _getPhaseDuration(phase) {
        switch (phase) {
            case PHASES.CRYSTALLIZING:
                return this.config.crystallizationDuration;
            case PHASES.DISSOLVING:
                return this.config.dissolutionDuration;
            default:
                return 300; // Default transition duration
        }
    }

    on(event, callback) {
        if (!this.callbacks.has(event)) {
            this.callbacks.set(event, []);
        }
        this.callbacks.get(event).push(callback);
    }

    off(event, callback) {
        const callbacks = this.callbacks.get(event);
        if (callbacks) {
            const index = callbacks.indexOf(callback);
            if (index > -1) {
                callbacks.splice(index, 1);
            }
        }
    }

    _emitEvent(event, data) {
        const callbacks = this.callbacks.get(event) || [];
        for (const callback of callbacks) {
            callback(data);
        }
    }

    getTransitionHistory() {
        return [...this.transitionHistory];
    }

    getState() {
        return {
            currentPhase: this.currentPhase,
            previousPhase: this.previousPhase,
            phaseProgress: this.phaseProgress,
            isTransitioning: this.isTransitioning,
            transitionCount: this.transitionHistory.length
        };
    }

    reset() {
        this.currentPhase = PHASES.DORMANT;
        this.previousPhase = null;
        this.phaseProgress = 0;
        this.phaseStartTime = null;
        this.transitionHistory = [];
        this.isTransitioning = false;
    }
}

// ============================================================================
// Phase Shift Manager Tests
// ============================================================================

describe('PhaseShiftManager', () => {
    let manager;

    beforeEach(() => {
        manager = new MockPhaseShiftManager();
    });

    describe('Initialization', () => {
        it('should start in dormant phase', () => {
            expect(manager.getCurrentPhase()).toBe(PHASES.DORMANT);
        });

        it('should have zero progress initially', () => {
            expect(manager.getPhaseProgress()).toBe(0);
        });

        it('should not be transitioning initially', () => {
            expect(manager.isTransitioning).toBe(false);
        });

        it('should accept custom config', () => {
            const custom = new MockPhaseShiftManager({ stillnessThreshold: 2000 });
            expect(custom.config.stillnessThreshold).toBe(2000);
        });
    });

    describe('Transition Validation', () => {
        it('should allow valid transitions', () => {
            expect(manager.canTransitionTo(PHASES.LISTENING)).toBe(true);
        });

        it('should reject invalid transitions', () => {
            expect(manager.canTransitionTo(PHASES.MANIFESTED)).toBe(false);
        });

        it('should reject transition to current phase', () => {
            expect(manager.canTransitionTo(PHASES.DORMANT)).toBe(false);
        });
    });

    describe('Phase Transitions', () => {
        it('should transition from dormant to listening', () => {
            const result = manager.transitionTo(PHASES.LISTENING);
            expect(result.success).toBe(true);
            expect(manager.getCurrentPhase()).toBe(PHASES.LISTENING);
        });

        it('should store previous phase', () => {
            manager.transitionTo(PHASES.LISTENING);
            expect(manager.previousPhase).toBe(PHASES.DORMANT);
        });

        it('should fail on invalid transition', () => {
            const result = manager.transitionTo(PHASES.MANIFESTED);
            expect(result.success).toBe(false);
            expect(result.error).toContain('Cannot transition');
        });

        it('should support immediate transitions', () => {
            manager.transitionTo(PHASES.LISTENING, true);
            expect(manager.getPhaseProgress()).toBe(1);
            expect(manager.isTransitioning).toBe(false);
        });
    });

    describe('Full Phase Cycle', () => {
        it('should complete full cycle: dormant -> listening -> tracking -> crystallizing -> manifested -> dissolving -> listening', () => {
            // dormant -> listening
            expect(manager.transitionTo(PHASES.LISTENING).success).toBe(true);
            
            // listening -> tracking
            expect(manager.transitionTo(PHASES.TRACKING).success).toBe(true);
            
            // tracking -> crystallizing
            expect(manager.transitionTo(PHASES.CRYSTALLIZING).success).toBe(true);
            
            // crystallizing -> manifested
            expect(manager.transitionTo(PHASES.MANIFESTED).success).toBe(true);
            
            // manifested -> dissolving
            expect(manager.transitionTo(PHASES.DISSOLVING).success).toBe(true);
            
            // dissolving -> listening
            expect(manager.transitionTo(PHASES.LISTENING).success).toBe(true);
            
            expect(manager.getCurrentPhase()).toBe(PHASES.LISTENING);
        });
    });

    describe('Progress Updates', () => {
        beforeEach(() => {
            manager.transitionTo(PHASES.LISTENING);
            manager.transitionTo(PHASES.TRACKING);
            manager.transitionTo(PHASES.CRYSTALLIZING);
        });

        it('should update progress over time', () => {
            const initialProgress = manager.getPhaseProgress();
            manager.updateProgress(500);
            expect(manager.getPhaseProgress()).toBeGreaterThan(initialProgress);
        });

        it('should cap progress at 1', () => {
            manager.updateProgress(5000); // More than crystallization duration
            expect(manager.getPhaseProgress()).toBe(1);
        });

        it('should stop transitioning when complete', () => {
            expect(manager.isTransitioning).toBe(true);
            manager.updateProgress(3000);
            expect(manager.isTransitioning).toBe(false);
        });
    });

    describe('Event Callbacks', () => {
        it('should emit phaseChange event', () => {
            const callback = vi.fn();
            manager.on('phaseChange', callback);
            manager.transitionTo(PHASES.LISTENING);

            expect(callback).toHaveBeenCalledWith(
                expect.objectContaining({
                    from: PHASES.DORMANT,
                    to: PHASES.LISTENING
                })
            );
        });

        it('should emit phaseComplete event on immediate transition', () => {
            const callback = vi.fn();
            manager.on('phaseComplete', callback);
            manager.transitionTo(PHASES.LISTENING, true);

            expect(callback).toHaveBeenCalledWith(
                expect.objectContaining({ phase: PHASES.LISTENING })
            );
        });

        it('should remove callback with off()', () => {
            const callback = vi.fn();
            manager.on('phaseChange', callback);
            manager.off('phaseChange', callback);
            manager.transitionTo(PHASES.LISTENING);

            expect(callback).not.toHaveBeenCalled();
        });
    });

    describe('Transition History', () => {
        it('should record transitions', () => {
            manager.transitionTo(PHASES.LISTENING);
            manager.transitionTo(PHASES.TRACKING);

            const history = manager.getTransitionHistory();
            expect(history.length).toBe(2);
            expect(history[0].from).toBe(PHASES.DORMANT);
            expect(history[0].to).toBe(PHASES.LISTENING);
            expect(history[1].from).toBe(PHASES.LISTENING);
            expect(history[1].to).toBe(PHASES.TRACKING);
        });

        it('should include timestamps', () => {
            manager.transitionTo(PHASES.LISTENING);
            
            const history = manager.getTransitionHistory();
            expect(history[0].timestamp).toBeGreaterThan(0);
        });
    });

    describe('State Reporting', () => {
        it('should return complete state', () => {
            manager.transitionTo(PHASES.LISTENING);
            
            const state = manager.getState();
            expect(state.currentPhase).toBe(PHASES.LISTENING);
            expect(state.previousPhase).toBe(PHASES.DORMANT);
            expect(state.transitionCount).toBe(1);
        });
    });

    describe('Reset', () => {
        it('should reset to initial state', () => {
            manager.transitionTo(PHASES.LISTENING);
            manager.transitionTo(PHASES.TRACKING);
            manager.reset();

            expect(manager.getCurrentPhase()).toBe(PHASES.DORMANT);
            expect(manager.previousPhase).toBeNull();
            expect(manager.getTransitionHistory().length).toBe(0);
        });
    });
});

// ============================================================================
// Phase-Triggered Actions Tests
// ============================================================================

describe('Phase-Triggered Actions', () => {
    let manager;

    beforeEach(() => {
        manager = new MockPhaseShiftManager();
    });

    describe('Stillness Detection Trigger', () => {
        class StillnessHandler {
            constructor(phaseManager) {
                this.phaseManager = phaseManager;
                this.stillnessStart = null;
                this.stillnessThreshold = phaseManager.config.stillnessThreshold;
            }

            onStillnessStart() {
                this.stillnessStart = performance.now();
                
                // Transition to tracking if in listening phase
                if (this.phaseManager.getCurrentPhase() === PHASES.LISTENING) {
                    this.phaseManager.transitionTo(PHASES.TRACKING);
                }
            }

            onStillnessUpdate(duration) {
                if (duration >= this.stillnessThreshold) {
                    if (this.phaseManager.getCurrentPhase() === PHASES.TRACKING) {
                        this.phaseManager.transitionTo(PHASES.CRYSTALLIZING);
                    }
                }
            }

            onStillnessEnd() {
                this.stillnessStart = null;
                
                const phase = this.phaseManager.getCurrentPhase();
                if (phase === PHASES.CRYSTALLIZING || phase === PHASES.MANIFESTED) {
                    this.phaseManager.transitionTo(PHASES.DISSOLVING);
                }
            }
        }

        let handler;

        beforeEach(() => {
            manager.transitionTo(PHASES.LISTENING);
            handler = new StillnessHandler(manager);
        });

        it('should transition to tracking on stillness start', () => {
            handler.onStillnessStart();
            expect(manager.getCurrentPhase()).toBe(PHASES.TRACKING);
        });

        it('should transition to crystallizing when threshold reached', () => {
            handler.onStillnessStart();
            handler.onStillnessUpdate(1500); // Above default 1200ms threshold
            expect(manager.getCurrentPhase()).toBe(PHASES.CRYSTALLIZING);
        });

        it('should not transition before threshold', () => {
            handler.onStillnessStart();
            handler.onStillnessUpdate(500);
            expect(manager.getCurrentPhase()).toBe(PHASES.TRACKING);
        });

        it('should transition to dissolving on stillness end', () => {
            handler.onStillnessStart();
            handler.onStillnessUpdate(1500);
            handler.onStillnessEnd();
            expect(manager.getCurrentPhase()).toBe(PHASES.DISSOLVING);
        });
    });

    describe('Pattern Crystallization Stages', () => {
        const CRYSTALLIZATION_STAGES = {
            NUCLEATION: { min: 0, max: 0.2 },
            GROWTH: { min: 0.2, max: 0.6 },
            STABILIZATION: { min: 0.6, max: 0.9 },
            MANIFESTATION: { min: 0.9, max: 1.0 }
        };

        function getCurrentStage(progress) {
            for (const [name, range] of Object.entries(CRYSTALLIZATION_STAGES)) {
                if (progress >= range.min && progress < range.max) {
                    return name;
                }
            }
            return 'MANIFESTATION'; // At 1.0
        }

        it('should start at nucleation stage', () => {
            expect(getCurrentStage(0)).toBe('NUCLEATION');
            expect(getCurrentStage(0.1)).toBe('NUCLEATION');
        });

        it('should progress to growth stage', () => {
            expect(getCurrentStage(0.2)).toBe('GROWTH');
            expect(getCurrentStage(0.4)).toBe('GROWTH');
        });

        it('should progress to stabilization stage', () => {
            expect(getCurrentStage(0.6)).toBe('STABILIZATION');
            expect(getCurrentStage(0.8)).toBe('STABILIZATION');
        });

        it('should reach manifestation stage', () => {
            expect(getCurrentStage(0.9)).toBe('MANIFESTATION');
            expect(getCurrentStage(1.0)).toBe('MANIFESTATION');
        });
    });
});

// ============================================================================
// Phase Animation Tests
// ============================================================================

describe('Phase Animation Helpers', () => {
    const easings = {
        linear: t => t,
        easeOut: t => 1 - Math.pow(1 - t, 3),
        easeIn: t => Math.pow(t, 3),
        easeInOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    };

    describe('Easing Functions', () => {
        it('should start at 0', () => {
            expect(easings.linear(0)).toBe(0);
            expect(easings.easeOut(0)).toBe(0);
            expect(easings.easeIn(0)).toBe(0);
            expect(easings.easeInOut(0)).toBe(0);
        });

        it('should end at 1', () => {
            expect(easings.linear(1)).toBe(1);
            expect(easings.easeOut(1)).toBeCloseTo(1);
            expect(easings.easeIn(1)).toBeCloseTo(1);
            expect(easings.easeInOut(1)).toBeCloseTo(1);
        });

        it('easeOut should be ahead of linear at midpoint', () => {
            expect(easings.easeOut(0.5)).toBeGreaterThan(easings.linear(0.5));
        });

        it('easeIn should be behind linear at midpoint', () => {
            expect(easings.easeIn(0.5)).toBeLessThan(easings.linear(0.5));
        });
    });

    describe('Progress Interpolation', () => {
        function interpolate(start, end, progress, easing = 'linear') {
            const easedProgress = easings[easing](progress);
            return start + (end - start) * easedProgress;
        }

        it('should interpolate values correctly', () => {
            expect(interpolate(0, 100, 0.5)).toBe(50);
            expect(interpolate(0, 100, 0)).toBe(0);
            expect(interpolate(0, 100, 1)).toBe(100);
        });

        it('should apply easing to interpolation', () => {
            const linear = interpolate(0, 100, 0.5, 'linear');
            const easeOut = interpolate(0, 100, 0.5, 'easeOut');

            expect(easeOut).toBeGreaterThan(linear);
        });
    });
});
