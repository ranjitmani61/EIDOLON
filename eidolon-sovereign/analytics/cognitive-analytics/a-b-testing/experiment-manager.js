/**
 * EIDOLON Sovereign - A/B Testing Experiment Manager
 * Manages experiments for cognitive interface optimization.
 */

class ExperimentManager {
    constructor(config = {}) {
        this.config = {
            storageKey: 'eidolon_experiments',
            reportingEndpoint: '/api/v1/analytics/experiments',
            sampleRate: 1.0, // 100% of users by default
            ...config
        };

        this.experiments = new Map();
        this.assignments = new Map();
        this.events = [];
        this.initialized = false;
    }

    /**
     * Initialize experiment manager
     */
    async init() {
        // Load existing assignments from storage
        this._loadAssignments();
        
        // Load experiment configurations
        await this._loadExperiments();
        
        this.initialized = true;
        console.log('[ExperimentManager] Initialized with', this.experiments.size, 'experiments');
    }

    /**
     * Define a new experiment
     */
    defineExperiment(experiment) {
        const validated = this._validateExperiment(experiment);
        this.experiments.set(validated.id, validated);
        return validated;
    }

    _validateExperiment(experiment) {
        if (!experiment.id) {
            throw new Error('Experiment must have an id');
        }
        if (!experiment.variants || experiment.variants.length < 2) {
            throw new Error('Experiment must have at least 2 variants');
        }

        // Validate weights sum to 1
        const totalWeight = experiment.variants.reduce((sum, v) => sum + (v.weight || 0), 0);
        if (Math.abs(totalWeight - 1) > 0.001) {
            throw new Error('Variant weights must sum to 1');
        }

        return {
            id: experiment.id,
            name: experiment.name || experiment.id,
            description: experiment.description || '',
            variants: experiment.variants,
            startDate: experiment.startDate || new Date().toISOString(),
            endDate: experiment.endDate || null,
            targetMetric: experiment.targetMetric || 'conversion',
            minimumSampleSize: experiment.minimumSampleSize || 1000,
            status: experiment.status || 'draft'
        };
    }

    /**
     * Get assigned variant for a user
     */
    getVariant(experimentId, userId) {
        const key = `${experimentId}_${userId}`;
        
        // Check existing assignment
        if (this.assignments.has(key)) {
            return this.assignments.get(key);
        }

        const experiment = this.experiments.get(experimentId);
        if (!experiment) {
            console.warn(`[ExperimentManager] Unknown experiment: ${experimentId}`);
            return null;
        }

        // Check if experiment is active
        if (experiment.status !== 'active') {
            return experiment.variants[0]; // Return control
        }

        // Assign variant based on weights
        const variant = this._assignVariant(experiment, userId);
        this.assignments.set(key, variant);
        this._saveAssignments();

        this._trackEvent({
            type: 'assignment',
            experimentId,
            userId,
            variant: variant.id,
            timestamp: Date.now()
        });

        return variant;
    }

    _assignVariant(experiment, userId) {
        // Deterministic assignment based on user ID hash
        const hash = this._hashString(`${experiment.id}_${userId}`);
        const normalizedHash = hash / 0xFFFFFFFF;

        let cumulative = 0;
        for (const variant of experiment.variants) {
            cumulative += variant.weight;
            if (normalizedHash < cumulative) {
                return variant;
            }
        }

        return experiment.variants[experiment.variants.length - 1];
    }

    _hashString(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32bit integer
        }
        return Math.abs(hash);
    }

    /**
     * Track experiment event
     */
    trackEvent(experimentId, userId, eventType, metadata = {}) {
        const experiment = this.experiments.get(experimentId);
        if (!experiment) return;

        const assignment = this.assignments.get(`${experimentId}_${userId}`);
        if (!assignment) return;

        this._trackEvent({
            type: eventType,
            experimentId,
            userId,
            variant: assignment.id,
            metadata,
            timestamp: Date.now()
        });
    }

    _trackEvent(event) {
        this.events.push(event);

        // Batch send events
        if (this.events.length >= 10) {
            this._flushEvents();
        }
    }

    async _flushEvents() {
        if (this.events.length === 0) return;

        const eventsToSend = [...this.events];
        this.events = [];

        try {
            // In production, send to analytics endpoint
            console.log('[ExperimentManager] Flushing', eventsToSend.length, 'events');
        } catch (error) {
            // Re-queue events on failure
            this.events = [...eventsToSend, ...this.events];
            console.error('[ExperimentManager] Failed to flush events:', error);
        }
    }

    /**
     * Calculate experiment results
     */
    calculateResults(experimentId) {
        const experiment = this.experiments.get(experimentId);
        if (!experiment) return null;

        const experimentEvents = this.events.filter(e => e.experimentId === experimentId);

        // Group by variant
        const variantMetrics = {};
        for (const variant of experiment.variants) {
            variantMetrics[variant.id] = {
                assignments: 0,
                conversions: 0,
                totalValue: 0,
                events: []
            };
        }

        for (const event of experimentEvents) {
            const metrics = variantMetrics[event.variant];
            if (!metrics) continue;

            metrics.events.push(event);
            
            if (event.type === 'assignment') {
                metrics.assignments++;
            } else if (event.type === 'conversion') {
                metrics.conversions++;
                metrics.totalValue += event.metadata?.value || 1;
            }
        }

        // Calculate statistics
        const results = {
            experimentId,
            name: experiment.name,
            status: experiment.status,
            variants: []
        };

        for (const variant of experiment.variants) {
            const metrics = variantMetrics[variant.id];
            const conversionRate = metrics.assignments > 0 
                ? metrics.conversions / metrics.assignments 
                : 0;

            results.variants.push({
                id: variant.id,
                name: variant.name,
                assignments: metrics.assignments,
                conversions: metrics.conversions,
                conversionRate,
                averageValue: metrics.conversions > 0 
                    ? metrics.totalValue / metrics.conversions 
                    : 0
            });
        }

        // Calculate statistical significance
        if (results.variants.length >= 2) {
            results.significance = this._calculateSignificance(
                results.variants[0],
                results.variants[1]
            );
        }

        return results;
    }

    _calculateSignificance(control, treatment) {
        // Simplified z-test for conversion rate
        const n1 = control.assignments;
        const n2 = treatment.assignments;
        const p1 = control.conversionRate;
        const p2 = treatment.conversionRate;

        if (n1 === 0 || n2 === 0) {
            return { significant: false, pValue: 1, zScore: 0 };
        }

        const pooledP = (p1 * n1 + p2 * n2) / (n1 + n2);
        const se = Math.sqrt(pooledP * (1 - pooledP) * (1/n1 + 1/n2));
        const zScore = se > 0 ? (p2 - p1) / se : 0;
        
        // Approximate p-value from z-score
        const pValue = 2 * (1 - this._normalCDF(Math.abs(zScore)));

        return {
            significant: pValue < 0.05,
            pValue,
            zScore,
            uplift: p1 > 0 ? (p2 - p1) / p1 : 0
        };
    }

    _normalCDF(x) {
        const t = 1 / (1 + 0.2316419 * Math.abs(x));
        const d = 0.3989423 * Math.exp(-x * x / 2);
        const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
        return x > 0 ? 1 - p : p;
    }

    /**
     * Storage helpers
     */
    _loadAssignments() {
        try {
            const stored = localStorage.getItem(this.config.storageKey);
            if (stored) {
                const data = JSON.parse(stored);
                this.assignments = new Map(Object.entries(data));
            }
        } catch (error) {
            console.warn('[ExperimentManager] Failed to load assignments:', error);
        }
    }

    _saveAssignments() {
        try {
            const data = Object.fromEntries(this.assignments);
            localStorage.setItem(this.config.storageKey, JSON.stringify(data));
        } catch (error) {
            console.warn('[ExperimentManager] Failed to save assignments:', error);
        }
    }

    async _loadExperiments() {
        // In production, fetch from backend
        // For now, define default experiments
        this.defineExperiment({
            id: 'stillness_threshold',
            name: 'Optimal Stillness Threshold',
            description: 'Test different stillness thresholds for pattern crystallization',
            variants: [
                { id: 'control', name: 'Default (1200ms)', weight: 0.34, value: 1200 },
                { id: 'shorter', name: 'Shorter (800ms)', weight: 0.33, value: 800 },
                { id: 'longer', name: 'Longer (1600ms)', weight: 0.33, value: 1600 }
            ],
            targetMetric: 'pattern_completion_rate',
            status: 'active'
        });

        this.defineExperiment({
            id: 'pattern_complexity',
            name: 'Pattern Visual Complexity',
            description: 'Test different pattern complexity levels',
            variants: [
                { id: 'simple', name: 'Simple', weight: 0.5, value: 0.3 },
                { id: 'complex', name: 'Complex', weight: 0.5, value: 0.8 }
            ],
            targetMetric: 'engagement_time',
            status: 'active'
        });
    }

    /**
     * Get all experiments
     */
    getExperiments() {
        return Array.from(this.experiments.values());
    }

    /**
     * Activate/deactivate experiment
     */
    setExperimentStatus(experimentId, status) {
        const experiment = this.experiments.get(experimentId);
        if (experiment) {
            experiment.status = status;
        }
    }
}

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ExperimentManager };
}

// Export for ES modules
export { ExperimentManager };
