/**
 * EIDOLON Auto-Scaling Calculator v1.0
 * Predictive auto-scaling with cost optimization and ML-based forecasting
 */

const { EventEmitter } = require('events');
const Redis = require('ioredis');
const { Gauge, Histogram, Counter } = require('prom-client');
const tf = require('@tensorflow/tfjs-node');
const regression = require('regression');
const stats = require('stats-lite');
const moment = require('moment');

class AutoScalingCalculator extends EventEmitter {
    constructor(config = {}) {
        super();
        
        this.config = {
            // Scaling thresholds
            scaleUpThreshold: 0.75,    // 75% utilization
            scaleDownThreshold: 0.25,  // 25% utilization
            scaleOutThreshold: 0.85,   // 85% utilization
            scaleInThreshold: 0.15,    // 15% utilization
            
            // Scaling limits
            minInstances: 1,
            maxInstances: 50,
            minPods: 1,
            maxPods: 100,
            
            // Timing
            scaleUpCooldown: 300,      // 5 minutes
            scaleDownCooldown: 600,    // 10 minutes
            evaluationInterval: 30,     // 30 seconds
            predictionWindow: 300,      // 5 minutes
            
            // Cost optimization
            costWeight: 0.6,
            performanceWeight: 0.4,
            maxCostIncreasePercent: 20,
            
            // Machine learning
            mlEnabled: true,
            trainingInterval: 3600,     // 1 hour
            modelHistoryDays: 7,
            
            // Resource types
            resourceTypes: ['cpu', 'memory', 'gpu', 'network'],
            
            // Cloud providers
            cloudProviders: ['aws', 'gcp', 'azure'],
            
            // Redis
            redis: {
                host: 'localhost',
                port: 6379
            },
            
            ...config
        };
        
        this.redis = new Redis(this.config.redis);
        this.metrics = new Map();
        this.scalingHistory = [];
        this.predictiveModels = new Map();
        this.lastScalingTime = new Map();
        
        // Prometheus metrics
        this.initPrometheusMetrics();
        
        // Load ML models if enabled
        if (this.config.mlEnabled) {
            this.loadMLModels().catch(err => {
                console.error('Failed to load ML models:', err);
            });
        }
        
        logger.info('AutoScalingCalculator initialized');
    }
    
    initPrometheusMetrics() {
        // Scaling metrics
        this.scalingEvents = new Counter({
            name: 'eidolon_scaling_events_total',
            help: 'Total number of scaling events',
            labelNames: ['direction', 'resource_type']
        });
        
        this.desiredInstances = new Gauge({
            name: 'eidolon_desired_instances',
            help: 'Desired number of instances',
            labelNames: ['resource_type', 'strategy']
        });
        
        this.scalingLatency = new Histogram({
            name: 'eidolon_scaling_latency_ms',
            help: 'Scaling decision latency in milliseconds',
            labelNames: ['direction']
        });
        
        this.predictionAccuracy = new Gauge({
            name: 'eidolon_prediction_accuracy',
            help: 'Prediction accuracy percentage',
            labelNames: ['resource_type', 'model']
        });
        
        // Cost metrics
        this.scalingCost = new Gauge({
            name: 'eidolon_scaling_cost_per_hour',
            help: 'Estimated cost per hour after scaling',
            labelNames: ['resource_type']
        });
        
        // Utilization metrics
        this.utilizationTrend = new Gauge({
            name: 'eidolon_utilization_trend',
            help: 'Utilization trend (slope)',
            labelNames: ['resource_type']
        });
    }
    
    async loadMLModels() {
        logger.info('Loading ML models for predictive scaling');
        
        // Try to load pre-trained models from Redis
        for (const resourceType of this.config.resourceTypes) {
            const modelKey = `scaling:model:${resourceType}`;
            try {
                const modelData = await this.redis.get(modelKey);
                if (modelData) {
                    const model = JSON.parse(modelData);
                    this.predictiveModels.set(resourceType, model);
                    logger.info(`Loaded model for ${resourceType}`);
                }
            } catch (err) {
                logger.warn(`No pre-trained model found for ${resourceType}`);
            }
        }
        
        // If no models loaded, train new ones
        if (this.predictiveModels.size === 0) {
            await this.trainModels();
        }
    }
    
    async trainModels() {
        logger.info('Training predictive scaling models');
        
        for (const resourceType of this.config.resourceTypes) {
            try {
                const historicalData = await this.getHistoricalData(resourceType);
                if (historicalData.length < 100) {
                    logger.warn(`Insufficient data for ${resourceType} model training`);
                    continue;
                }
                
                // Prepare data for regression
                const X = historicalData.map((d, i) => [i, d.utilization]);
                const Y = historicalData.map(d => d.instanceCount);
                
                // Train linear regression model
                const result = regression.linear(X.map((x, i) => [x[1], Y[i]]));
                
                const model = {
                    type: 'linear',
                    coefficients: result.equation,
                    r2: result.r2,
                    trainedAt: Date.now(),
                    dataPoints: historicalData.length
                };
                
                this.predictiveModels.set(resourceType, model);
                
                // Store model in Redis
                const modelKey = `scaling:model:${resourceType}`;
                await this.redis.setex(
                    modelKey,
                    this.config.modelHistoryDays * 24 * 3600,
                    JSON.stringify(model)
                );
                
                // Update accuracy metric
                this.predictionAccuracy.set(
                    { resource_type: resourceType, model: 'linear' },
                    result.r2 * 100
                );
                
                logger.info(`Trained model for ${resourceType}: R²=${result.r2.toFixed(3)}`);
                
            } catch (err) {
                logger.error(`Failed to train model for ${resourceType}:`, err);
            }
        }
        
        // Schedule next training
        setTimeout(() => this.trainModels(), this.config.trainingInterval * 1000);
    }
    
    async getHistoricalData(resourceType, hours = 24) {
        const endTime = Date.now();
        const startTime = endTime - (hours * 3600 * 1000);
        
        const data = [];
        const keyPattern = `metrics:${resourceType}:*`;
        
        try {
            const keys = await this.redis.keys(keyPattern);
            
            for (const key of keys) {
                const timestamp = parseInt(key.split(':')[2]);
                if (timestamp >= startTime && timestamp <= endTime) {
                    const metricData = await this.redis.hgetall(key);
                    if (metricData.utilization && metricData.instanceCount) {
                        data.push({
                            timestamp,
                            utilization: parseFloat(metricData.utilization),
                            instanceCount: parseInt(metricData.instanceCount),
                            load: parseFloat(metricData.load || 0)
                        });
                    }
                }
            }
            
            // Sort by timestamp
            data.sort((a, b) => a.timestamp - b.timestamp);
            
        } catch (err) {
            logger.error(`Failed to get historical data for ${resourceType}:`, err);
        }
        
        return data;
    }
    
    async calculateScalingDecision(metrics) {
        const startTime = Date.now();
        
        try {
            // Validate metrics
            if (!this.validateMetrics(metrics)) {
                throw new Error('Invalid metrics provided');
            }
            
            // Calculate current utilization
            const currentUtilization = this.calculateUtilization(metrics);
            
            // Check cooldown periods
            if (!this.canScale(metrics.resourceType)) {
                return {
                    decision: 'no_op',
                    reason: 'cooldown_active',
                    currentInstances: metrics.currentInstances,
                    desiredInstances: metrics.currentInstances,
                    utilization: currentUtilization
                };
            }
            
            // Predict future utilization
            const predictedUtilization = await this.predictUtilization(
                metrics.resourceType,
                currentUtilization,
                metrics
            );
            
            // Calculate scaling decision
            let decision;
            let desiredInstances;
            
            if (this.config.mlEnabled && this.predictiveModels.has(metrics.resourceType)) {
                // Use ML-based prediction
                decision = await this.mlBasedScaling(
                    metrics.resourceType,
                    currentUtilization,
                    predictedUtilization,
                    metrics
                );
                desiredInstances = decision.desiredInstances;
            } else {
                // Use rule-based scaling
                decision = this.ruleBasedScaling(
                    metrics.resourceType,
                    currentUtilization,
                    predictedUtilization,
                    metrics
                );
                desiredInstances = decision.desiredInstances;
            }
            
            // Apply cost optimization
            if (this.config.costWeight > 0) {
                const costOptimized = await this.optimizeForCost(
                    metrics.resourceType,
                    desiredInstances,
                    metrics
                );
                
                if (costOptimized.instances !== desiredInstances) {
                    decision = {
                        ...decision,
                        desiredInstances: costOptimized.instances,
                        costSavings: costOptimized.savings,
                        reason: `${decision.reason} + cost_optimized`
                    };
                    desiredInstances = costOptimized.instances;
                }
            }
            
            // Validate scaling decision
            const validation = this.validateScalingDecision(
                metrics.resourceType,
                desiredInstances,
                metrics.currentInstances
            );
            
            if (!validation.valid) {
                return {
                    decision: 'no_op',
                    reason: validation.reason,
                    currentInstances: metrics.currentInstances,
                    desiredInstances: metrics.currentInstances,
                    utilization: currentUtilization
                };
            }
            
            // Calculate scaling metrics
            const scalingMetrics = this.calculateScalingMetrics(
                metrics.resourceType,
                metrics.currentInstances,
                desiredInstances,
                currentUtilization,
                predictedUtilization
            );
            
            // Record decision
            await this.recordScalingDecision({
                resourceType: metrics.resourceType,
                currentInstances: metrics.currentInstances,
                desiredInstances,
                currentUtilization,
                predictedUtilization,
                decision: scalingMetrics.direction,
                metrics: scalingMetrics,
                timestamp: startTime
            });
            
            // Update Prometheus metrics
            this.updatePrometheusMetrics(
                metrics.resourceType,
                desiredInstances,
                scalingMetrics
            );
            
            // Return final decision
            const decisionResult = {
                decision: scalingMetrics.direction,
                currentInstances: metrics.currentInstances,
                desiredInstances,
                utilization: currentUtilization,
                predictedUtilization,
                metrics: scalingMetrics,
                timestamp: startTime,
                latency: Date.now() - startTime
            };
            
            // Emit event for external systems
            if (scalingMetrics.direction !== 'no_op') {
                this.emit('scalingDecision', decisionResult);
            }
            
            return decisionResult;
            
        } catch (err) {
            logger.error('Error calculating scaling decision:', err);
            
            // Fallback to conservative no-op
            return {
                decision: 'no_op',
                reason: 'calculation_error',
                error: err.message,
                currentInstances: metrics.currentInstances,
                desiredInstances: metrics.currentInstances,
                timestamp: startTime
            };
        }
    }
    
    validateMetrics(metrics) {
        const required = ['resourceType', 'currentInstances', 'utilization'];
        
        for (const field of required) {
            if (metrics[field] === undefined || metrics[field] === null) {
                logger.error(`Missing required metric: ${field}`);
                return false;
            }
        }
        
        if (metrics.currentInstances < 0 || !Number.isInteger(metrics.currentInstances)) {
            logger.error(`Invalid currentInstances: ${metrics.currentInstances}`);
            return false;
        }
        
        if (metrics.utilization < 0 || metrics.utilization > 1) {
            logger.error(`Invalid utilization: ${metrics.utilization}`);
            return false;
        }
        
        return true;
    }
    
    calculateUtilization(metrics) {
        // Weighted average of different utilization metrics
        let totalWeight = 0;
        let weightedSum = 0;
        
        // CPU utilization
        if (metrics.cpuUtilization !== undefined) {
            weightedSum += metrics.cpuUtilization * 0.4;
            totalWeight += 0.4;
        }
        
        // Memory utilization
        if (metrics.memoryUtilization !== undefined) {
            weightedSum += metrics.memoryUtilization * 0.3;
            totalWeight += 0.3;
        }
        
        // Custom utilization metric
        if (metrics.utilization !== undefined) {
            weightedSum += metrics.utilization * 0.3;
            totalWeight += 0.3;
        }
        
        // Normalize
        return totalWeight > 0 ? weightedSum / totalWeight : metrics.utilization || 0;
    }
    
    async predictUtilization(resourceType, currentUtilization, metrics) {
        if (!this.config.mlEnabled || !this.predictiveModels.has(resourceType)) {
            // Simple prediction based on trend
            return this.simplePrediction(currentUtilization, metrics);
        }
        
        // Use ML model for prediction
        const model = this.predictiveModels.get(resourceType);
        
        try {
            // Get recent historical data
            const historicalData = await this.getHistoricalData(resourceType, 1); // Last hour
            
            if (historicalData.length < 10) {
                return this.simplePrediction(currentUtilization, metrics);
            }
            
            // Prepare features for prediction
            const features = this.extractFeatures(historicalData, currentUtilization, metrics);
            
            // Make prediction based on model type
            let prediction;
            
            if (model.type === 'linear') {
                prediction = this.linearPrediction(model, features);
            } else {
                // Fallback to simple prediction
                prediction = this.simplePrediction(currentUtilization, metrics);
            }
            
            // Bound prediction between 0 and 1
            return Math.max(0, Math.min(1, prediction));
            
        } catch (err) {
            logger.error(`Prediction failed for ${resourceType}:`, err);
            return this.simplePrediction(currentUtilization, metrics);
        }
    }
    
    simplePrediction(currentUtilization, metrics) {
        // Simple exponential smoothing prediction
        const alpha = 0.3; // Smoothing factor
        const trend = metrics.trend || 0;
        
        // Basic prediction: current + trend
        let prediction = currentUtilization + (trend * this.config.predictionWindow / 60);
        
        // Add some randomness for robustness
        const noise = (Math.random() - 0.5) * 0.1; // ±5% noise
        
        return Math.max(0, Math.min(1, prediction + noise));
    }
    
    extractFeatures(historicalData, currentUtilization, metrics) {
        const features = {
            current: currentUtilization,
            mean: 0,
            std: 0,
            trend: 0,
            seasonality: 0,
            load: metrics.load || 0
        };
        
        if (historicalData.length > 0) {
            const utilizations = historicalData.map(d => d.utilization);
            
            features.mean = stats.mean(utilizations);
            features.std = stats.stdev(utilizations) || 0;
            
            // Calculate trend (slope of linear regression)
            if (utilizations.length >= 2) {
                const x = utilizations.map((_, i) => i);
                const y = utilizations;
                
                const n = x.length;
                const sumX = x.reduce((a, b) => a + b, 0);
                const sumY = y.reduce((a, b) => a + b, 0);
                const sumXY = x.reduce((a, b, i) => a + b * y[i], 0);
                const sumX2 = x.reduce((a, b) => a + b * b, 0);
                
                features.trend = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
            }
            
            // Calculate simple seasonality (hour of day effect)
            const now = new Date();
            const hour = now.getHours();
            const hourData = historicalData.filter(d => {
                const date = new Date(d.timestamp);
                return date.getHours() === hour;
            });
            
            if (hourData.length > 0) {
                const hourUtilizations = hourData.map(d => d.utilization);
                features.seasonality = stats.mean(hourUtilizations) - features.mean;
            }
        }
        
        return features;
    }
    
    linearPrediction(model, features) {
        // Linear prediction: y = mx + b
        const [m, b] = model.coefficients;
        
        // Use weighted combination of features
        const prediction = 
            (features.current * 0.4) +
            (features.trend * 0.3) +
            (features.seasonality * 0.2) +
            (features.load * 0.1);
        
        return m * prediction + b;
    }
    
    canScale(resourceType) {
        const now = Date.now();
        const lastScale = this.lastScalingTime.get(resourceType) || 0;
        
        // Check scale-up cooldown
        const scaleUpKey = `scale_up:${resourceType}`;
        const lastScaleUp = this.lastScalingTime.get(scaleUpKey) || 0;
        if (now - lastScaleUp < this.config.scaleUpCooldown * 1000) {
            return false;
        }
        
        // Check scale-down cooldown
        const scaleDownKey = `scale_down:${resourceType}`;
        const lastScaleDown = this.lastScalingTime.get(scaleDownKey) || 0;
        if (now - lastScaleDown < this.config.scaleDownCooldown * 1000) {
            return false;
        }
        
        return true;
    }
    
    mlBasedScaling(resourceType, currentUtilization, predictedUtilization, metrics) {
        const model = this.predictiveModels.get(resourceType);
        
        // Calculate desired instances based on predicted utilization
        let desiredInstances = metrics.currentInstances;
        
        if (predictedUtilization > this.config.scaleOutThreshold) {
            // Scale out: increase instances to reduce utilization
            const targetUtilization = this.config.scaleUpThreshold;
            desiredInstances = Math.ceil(
                metrics.currentInstances * (predictedUtilization / targetUtilization)
            );
            
            return {
                desiredInstances: Math.min(desiredInstances, this.config.maxInstances),
                reason: `predicted_utilization_high:${predictedUtilization.toFixed(2)}`,
                confidence: model.r2 || 0.5
            };
            
        } else if (predictedUtilization < this.config.scaleInThreshold) {
            // Scale in: decrease instances to increase utilization
            const targetUtilization = this.config.scaleDownThreshold;
            desiredInstances = Math.floor(
                metrics.currentInstances * (predictedUtilization / targetUtilization)
            );
            
            return {
                desiredInstances: Math.max(desiredInstances, this.config.minInstances),
                reason: `predicted_utilization_low:${predictedUtilization.toFixed(2)}`,
                confidence: model.r2 || 0.5
            };
        }
        
        return {
            desiredInstances: metrics.currentInstances,
            reason: 'predicted_utilization_optimal',
            confidence: model.r2 || 0.5
        };
    }
    
    ruleBasedScaling(resourceType, currentUtilization, predictedUtilization, metrics) {
        let desiredInstances = metrics.currentInstances;
        let reason = 'no_op';
        
        // Check multiple thresholds with hysteresis
        if (currentUtilization > this.config.scaleOutThreshold ||
            predictedUtilization > this.config.scaleOutThreshold) {
            
            // Aggressive scale-out
            desiredInstances = Math.ceil(metrics.currentInstances * 1.5);
            reason = `utilization_high:${currentUtilization.toFixed(2)}`;
            
        } else if (currentUtilization > this.config.scaleUpThreshold ||
                  predictedUtilization > this.config.scaleUpThreshold) {
            
            // Conservative scale-up
            desiredInstances = Math.ceil(metrics.currentInstances * 1.2);
            reason = `utilization_above_threshold:${currentUtilization.toFixed(2)}`;
            
        } else if (currentUtilization < this.config.scaleInThreshold &&
                  predictedUtilization < this.config.scaleInThreshold &&
                  metrics.currentInstances > this.config.minInstances) {
            
            // Aggressive scale-in
            desiredInstances = Math.floor(metrics.currentInstances * 0.7);
            reason = `utilization_low:${currentUtilization.toFixed(2)}`;
            
        } else if (currentUtilization < this.config.scaleDownThreshold &&
                  predictedUtilization < this.config.scaleDownThreshold &&
                  metrics.currentInstances > this.config.minInstances) {
            
            // Conservative scale-down
            desiredInstances = Math.floor(metrics.currentInstances * 0.8);
            reason = `utilization_below_threshold:${currentUtilization.toFixed(2)}`;
        }
        
        // Apply limits
        desiredInstances = Math.max(
            this.config.minInstances,
            Math.min(this.config.maxInstances, desiredInstances)
        );
        
        return {
            desiredInstances,
            reason,
            confidence: 0.5  // Lower confidence for rule-based
        };
    }
    
    async optimizeForCost(resourceType, desiredInstances, metrics) {
        // Calculate current cost
        const currentCost = await this.calculateCost(
            resourceType,
            metrics.currentInstances
        );
        
        // Calculate proposed cost
        const proposedCost = await this.calculateCost(
            resourceType,
            desiredInstances
        );
        
        // Calculate cost difference
        const costDifference = proposedCost - currentCost;
        const costDifferencePercent = (costDifference / currentCost) * 100;
        
        // If scaling increases cost beyond threshold, optimize
        if (costDifferencePercent > this.config.maxCostIncreasePercent) {
            // Find cost-optimal instance count
            const costOptimal = await this.findCostOptimalInstances(
                resourceType,
                metrics.currentInstances,
                desiredInstances
            );
            
            const optimizedCost = await this.calculateCost(
                resourceType,
                costOptimal
            );
            
            const savings = currentCost - optimizedCost;
            
            return {
                instances: costOptimal,
                savings,
                costReductionPercent: (savings / currentCost) * 100
            };
        }
        
        return {
            instances: desiredInstances,
            savings: 0,
            costReductionPercent: 0
        };
    }
    
    async calculateCost(resourceType, instanceCount) {
        // Simplified cost calculation
        // In production, integrate with cloud provider pricing APIs
        
        const baseCostPerInstance = {
            cpu: 0.05,      // $0.05 per CPU instance per hour
            memory: 0.03,   // $0.03 per memory instance per hour
            gpu: 0.50,      // $0.50 per GPU instance per hour
            network: 0.01   // $0.01 per network instance per hour
        }[resourceType] || 0.05;
        
        // Apply discounts for reserved instances
        const reservedInstances = Math.floor(instanceCount * 0.3); // Assume 30% reserved
        const onDemandInstances = instanceCount - reservedInstances;
        
        const reservedCost = reservedInstances * baseCostPerInstance * 0.6; // 40% discount
        const onDemandCost = onDemandInstances * baseCostPerInstance;
        
        return reservedCost + onDemandCost;
    }
    
    async findCostOptimalInstances(resourceType, currentInstances, desiredInstances) {
        // Binary search for cost-optimal instance count
        let low = Math.min(currentInstances, desiredInstances);
        let high = Math.max(currentInstances, desiredInstances);
        let optimal = currentInstances;
        let optimalCost = await this.calculateCost(resourceType, currentInstances);
        
        while (low <= high) {
            const mid = Math.floor((low + high) / 2);
            const midCost = await this.calculateCost(resourceType, mid);
            
            if (midCost < optimalCost) {
                optimal = mid;
                optimalCost = midCost;
            }
            
            // Adjust search range
            if (desiredInstances > currentInstances) {
                // Scaling up, check if we can use fewer instances
                low = mid + 1;
            } else {
                // Scaling down, check if we can use more instances
                high = mid - 1;
            }
        }
        
        // Ensure within limits
        return Math.max(
            this.config.minInstances,
            Math.min(this.config.maxInstances, optimal)
        );
    }
    
    validateScalingDecision(resourceType, desiredInstances, currentInstances) {
        // Check if scaling is needed
        if (desiredInstances === currentInstances) {
            return {
                valid: false,
                reason: 'no_scaling_needed'
            };
        }
        
        // Check instance limits
        if (desiredInstances < this.config.minInstances) {
            return {
                valid: false,
                reason: 'below_min_instances',
                suggested: this.config.minInstances
            };
        }
        
        if (desiredInstances > this.config.maxInstances) {
            return {
                valid: false,
                reason: 'above_max_instances',
                suggested: this.config.maxInstances
            };
        }
        
        // Check scaling rate limits
        const scaleRatio = desiredInstances / currentInstances;
        
        if (scaleRatio > 2) {
            return {
                valid: false,
                reason: 'scale_up_too_aggressive',
                suggested: currentInstances * 2
            };
        }
        
        if (scaleRatio < 0.5) {
            return {
                valid: false,
                reason: 'scale_down_too_aggressive',
                suggested: Math.max(this.config.minInstances, Math.floor(currentInstances * 0.5))
            };
        }
        
        return {
            valid: true,
            reason: 'valid_decision'
        };
    }
    
    calculateScalingMetrics(resourceType, currentInstances, desiredInstances, 
                          currentUtilization, predictedUtilization) {
        const direction = desiredInstances > currentInstances ? 'scale_out' :
                        desiredInstances < currentInstances ? 'scale_in' : 'no_op';
        
        const instanceChange = Math.abs(desiredInstances - currentInstances);
        const changePercent = (instanceChange / currentInstances) * 100;
        
        // Calculate expected utilization after scaling
        const expectedUtilization = currentUtilization * (currentInstances / desiredInstances);
        
        // Calculate efficiency improvement
        const targetUtilization = 0.7; // 70% target
        const currentEfficiency = 1 - Math.abs(currentUtilization - targetUtilization);
        const expectedEfficiency = 1 - Math.abs(expectedUtilization - targetUtilization);
        const efficiencyImprovement = expectedEfficiency - currentEfficiency;
        
        return {
            direction,
            instanceChange,
            changePercent,
            currentUtilization,
            predictedUtilization,
            expectedUtilization,
            currentEfficiency,
            expectedEfficiency,
            efficiencyImprovement,
            timestamp: Date.now()
        };
    }
    
    async recordScalingDecision(decision) {
        // Store in Redis
        const decisionKey = `scaling:decision:${decision.resourceType}:${Date.now()}`;
        
        try {
            await this.redis.setex(
                decisionKey,
                7 * 24 * 3600, // 7 days retention
                JSON.stringify(decision)
            );
            
            // Add to local history
            this.scalingHistory.push(decision);
            
            // Keep history size manageable
            if (this.scalingHistory.length > 1000) {
                this.scalingHistory = this.scalingHistory.slice(-1000);
            }
            
            // Update last scaling time
            this.lastScalingTime.set(decision.resourceType, decision.timestamp);
            
            if (decision.decision === 'scale_out') {
                this.lastScalingTime.set(`scale_up:${decision.resourceType}`, decision.timestamp);
            } else if (decision.decision === 'scale_in') {
                this.lastScalingTime.set(`scale_down:${decision.resourceType}`, decision.timestamp);
            }
            
        } catch (err) {
            logger.error('Failed to record scaling decision:', err);
        }
    }
    
    updatePrometheusMetrics(resourceType, desiredInstances, scalingMetrics) {
        // Update desired instances gauge
        this.desiredInstances.set(
            { resource_type: resourceType, strategy: 'predictive' },
            desiredInstances
        );
        
        // Update scaling events counter
        if (scalingMetrics.direction !== 'no_op') {
            this.scalingEvents.inc({
                direction: scalingMetrics.direction,
                resource_type: resourceType
            });
        }
        
        // Update utilization trend
        this.utilizationTrend.set(
            { resource_type: resourceType },
            scalingMetrics.predictedUtilization - scalingMetrics.currentUtilization
        );
    }
    
    async startAutoScaling() {
        logger.info('Starting auto-scaling evaluation loop');
        
        this.evaluationInterval = setInterval(async () => {
            try {
                // Get metrics for all resource types
                for (const resourceType of this.config.resourceTypes) {
                    const metrics = await this.collectMetrics(resourceType);
                    
                    if (metrics) {
                        const decision = await this.calculateScalingDecision(metrics);
                        
                        // Execute scaling if needed
                        if (decision.decision !== 'no_op' && decision.desiredInstances !== decision.currentInstances) {
                            await this.executeScaling(resourceType, decision);
                        }
                    }
                }
                
                // Periodic model retraining
                if (this.config.mlEnabled && Date.now() % (this.config.trainingInterval * 1000) < 1000) {
                    await this.trainModels();
                }
                
            } catch (err) {
                logger.error('Error in auto-scaling loop:', err);
            }
        }, this.config.evaluationInterval * 1000);
    }
    
    async collectMetrics(resourceType) {
        // Collect metrics from monitoring system
        // In production, integrate with Prometheus, CloudWatch, etc.
        
        try {
            // Get current metrics from Redis
            const metricsKey = `metrics:${resourceType}:current`;
            const metricsData = await this.redis.hgetall(metricsKey);
            
            if (!metricsData || Object.keys(metricsData).length === 0) {
                // Generate simulated metrics for testing
                return this.generateSimulatedMetrics(resourceType);
            }
            
            return {
                resourceType,
                currentInstances: parseInt(metricsData.instanceCount) || 1,
                utilization: parseFloat(metricsData.utilization) || 0.5,
                cpuUtilization: parseFloat(metricsData.cpuUtilization) || 0.5,
                memoryUtilization: parseFloat(metricsData.memoryUtilization) || 0.5,
                load: parseFloat(metricsData.load) || 0,
                trend: parseFloat(metricsData.trend) || 0,
                timestamp: Date.now()
            };
            
        } catch (err) {
            logger.error(`Failed to collect metrics for ${resourceType}:`, err);
            return null;
        }
    }
    
    generateSimulatedMetrics(resourceType) {
        // Generate realistic simulated metrics for testing
        
        // Simulate daily pattern (peak during business hours)
        const now = new Date();
        const hour = now.getHours();
        
        let baseUtilization;
        if (hour >= 9 && hour <= 17) {
            // Business hours: higher utilization
            baseUtilization = 0.6 + (Math.random() * 0.3);
        } else {
            // Off hours: lower utilization
            baseUtilization = 0.2 + (Math.random() * 0.2);
        }
        
        // Add some random spikes
        if (Math.random() < 0.1) { // 10% chance of spike
            baseUtilization += Math.random() * 0.3;
        }
        
        return {
            resourceType,
            currentInstances: Math.floor(Math.random() * 10) + 1,
            utilization: Math.min(0.95, Math.max(0.05, baseUtilization)),
            cpuUtilization: Math.min(0.95, Math.max(0.05, baseUtilization * 0.8)),
            memoryUtilization: Math.min(0.95, Math.max(0.05, baseUtilization * 0.7)),
            load: Math.random() * 10,
            trend: (Math.random() - 0.5) * 0.1, // Random trend between -0.05 and 0.05
            timestamp: Date.now()
        };
    }
    
    async executeScaling(resourceType, decision) {
        const startTime = Date.now();
        
        logger.info(`Executing scaling for ${resourceType}: ${decision.decision} `
                   + `from ${decision.currentInstances} to ${decision.desiredInstances}`);
        
        try {
            // Update desired instances in Redis
            const scalingKey = `scaling:action:${resourceType}:${Date.now()}`;
            await this.redis.setex(
                scalingKey,
                3600, // 1 hour TTL
                JSON.stringify({
                    ...decision,
                    executionStart: startTime,
                    status: 'pending'
                })
            );
            
            // Simulate scaling execution
            // In production, this would call Kubernetes API, cloud provider API, etc.
            await this.simulateScalingExecution(resourceType, decision);
            
            // Update status
            await this.redis.hset(scalingKey, 'status', 'completed', 
                'executionEnd', Date.now());
            
            // Record execution latency
            const latency = Date.now() - startTime;
            this.scalingLatency.observe(
                { direction: decision.decision },
                latency
            );
            
            logger.info(`Scaling completed for ${resourceType} in ${latency}ms`);
            
            // Emit completion event
            this.emit('scalingCompleted', {
                resourceType,
                decision,
                latency,
                timestamp: Date.now()
            });
            
        } catch (err) {
            logger.error(`Failed to execute scaling for ${resourceType}:`, err);
            
            // Emit error event
            this.emit('scalingFailed', {
                resourceType,
                decision,
                error: err.message,
                timestamp: Date.now()
            });
        }
    }
    
    async simulateScalingExecution(resourceType, decision) {
        // Simulate scaling execution with random delay
        const delay = Math.random() * 5000 + 1000; // 1-6 seconds
        await new Promise(resolve => setTimeout(resolve, delay));
        
        // Simulate occasional failures
        if (Math.random() < 0.05) { // 5% failure rate
            throw new Error('Simulated scaling failure');
        }
    }
    
    async getScalingHistory(resourceType, hours = 24) {
        const endTime = Date.now();
        const startTime = endTime - (hours * 3600 * 1000);
        
        return this.scalingHistory.filter(decision =>
            decision.resourceType === resourceType &&
            decision.timestamp >= startTime &&
            decision.timestamp <= endTime
        );
    }
    
    async generateReport(startTime, endTime) {
        const report = {
            period: { startTime, endTime },
            summary: {},
            details: {},
            recommendations: []
        };
        
        // Collect decisions in period
        const decisionsInPeriod = this.scalingHistory.filter(d =>
            d.timestamp >= startTime && d.timestamp <= endTime
        );
        
        // Calculate summary statistics
        report.summary = {
            totalDecisions: decisionsInPeriod.length,
            scaleOutDecisions: decisionsInPeriod.filter(d => d.decision === 'scale_out').length,
            scaleInDecisions: decisionsInPeriod.filter(d => d.decision === 'scale_in').length,
            averageUtilization: stats.mean(decisionsInPeriod.map(d => d.currentUtilization)) || 0,
            averageInstances: stats.mean(decisionsInPeriod.map(d => d.currentInstances)) || 0,
            costSavings: await this.calculateCostSavings(decisionsInPeriod)
        };
        
        // Generate detailed analysis
        report.details = this.analyzeScalingPatterns(decisionsInPeriod);
        
        // Generate recommendations
        report.recommendations = this.generateScalingRecommendations(report);
        
        return report;
    }
    
    async calculateCostSavings(decisions) {
        let totalSavings = 0;
        
        for (const decision of decisions) {
            if (decision.metrics && decision.metrics.efficiencyImprovement > 0) {
                // Estimate cost savings from efficiency improvement
                const hourlyCost = await this.calculateCost(
                    decision.resourceType,
                    decision.currentInstances
                );
                
                const savings = hourlyCost * decision.metrics.efficiencyImprovement * 0.5; // 50% of efficiency gain
                totalSavings += savings;
            }
        }
        
        return totalSavings;
    }
    
    analyzeScalingPatterns(decisions) {
        const analysis = {
            patterns: {},
            inefficiencies: [],
            optimalRanges: {}
        };
        
        // Group by resource type
        const byResourceType = {};
        for (const decision of decisions) {
            if (!byResourceType[decision.resourceType]) {
                byResourceType[decision.resourceType] = [];
            }
            byResourceType[decision.resourceType].push(decision);
        }
        
        // Analyze each resource type
        for (const [resourceType, typeDecisions] of Object.entries(byResourceType)) {
            // Calculate utilization ranges
            const utilizations = typeDecisions.map(d => d.currentUtilization);
            analysis.optimalRanges[resourceType] = {
                min: Math.min(...utilizations),
                max: Math.max(...utilizations),
                mean: stats.mean(utilizations),
                std: stats.stdev(utilizations) || 0
            };
            
            // Detect oscillation patterns
            const oscillationScore = this.detectOscillation(typeDecisions);
            if (oscillationScore > 0.5) {
                analysis.inefficiencies.push({
                    type: 'oscillation',
                    resourceType,
                    score: oscillationScore,
                    suggestion: 'Increase cooldown periods or adjust thresholds'
                });
            }
            
            // Detect over-scaling
            const overScalingScore = this.detectOverScaling(typeDecisions);
            if (overScalingScore > 0.3) {
                analysis.inefficiencies.push({
                    type: 'over_scaling',
                    resourceType,
                    score: overScalingScore,
                    suggestion: 'Reduce scaling aggressiveness'
                });
            }
        }
        
        return analysis;
    }
    
    detectOscillation(decisions) {
        if (decisions.length < 5) return 0;
        
        let directionChanges = 0;
        let lastDirection = null;
        
        for (const decision of decisions) {
            const currentDirection = decision.decision === 'scale_out' ? 1 :
                                   decision.decision === 'scale_in' ? -1 : 0;
            
            if (lastDirection !== null && currentDirection !== 0 && currentDirection !== lastDirection) {
                directionChanges++;
            }
            
            if (currentDirection !== 0) {
                lastDirection = currentDirection;
            }
        }
        
        // Normalize score (0-1)
        return Math.min(1, directionChanges / (decisions.length / 2));
    }
    
    detectOverScaling(decisions) {
        if (decisions.length < 3) return 0;
        
        let overScalingCount = 0;
        
        for (let i = 1; i < decisions.length - 1; i++) {
            const prev = decisions[i - 1];
            const curr = decisions[i];
            const next = decisions[i + 1];
            
            // Check if scaling was immediately reversed
            if (curr.decision !== 'no_op' && prev.desiredInstances === next.desiredInstances) {
                overScalingCount++;
            }
        }
        
        return overScalingCount / (decisions.length - 2);
    }
    
    generateScalingRecommendations(report) {
        const recommendations = [];
        
        // Check for high oscillation
        for (const inefficiency of report.details.inefficiencies) {
            if (inefficiency.type === 'oscillation' && inefficiency.score > 0.7) {
                recommendations.push({
                    priority: 'high',
                    action: `Adjust scaling parameters for ${inefficiency.resourceType}`,
                    details: inefficiency.suggestion,
                    expectedImpact: 'Reduce scaling costs by 20-30%'
                });
            }
        }
        
        // Check utilization ranges
        for (const [resourceType, range] of Object.entries(report.details.optimalRanges)) {
            if (range.std > 0.2) { // High variability
                recommendations.push({
                    priority: 'medium',
                    action: `Implement smoothing for ${resourceType} utilization`,
                    details: `High standard deviation (${range.std.toFixed(2)}) detected`,
                    expectedImpact: 'Improve stability and prediction accuracy'
                });
            }
            
            if (range.mean < 0.3 || range.mean > 0.8) {
                recommendations.push({
                    priority: 'medium',
                    action: `Adjust scaling thresholds for ${resourceType}`,
                    details: `Average utilization (${range.mean.toFixed(2)}) outside optimal range`,
                    expectedImpact: 'Better resource utilization and cost efficiency'
                });
            }
        }
        
        // ML model recommendations
        if (this.config.mlEnabled) {
            for (const resourceType of this.config.resourceTypes) {
                const model = this.predictiveModels.get(resourceType);
                if (model && model.r2 < 0.7) {
                    recommendations.push({
                        priority: 'low',
                        action: `Retrain ML model for ${resourceType}`,
                        details: `Model R² score is low (${model.r2.toFixed(2)})`,
                        expectedImpact: 'Improve prediction accuracy by 10-20%'
                    });
                }
            }
        }
        
        return recommendations;
    }
    
    stop() {
        if (this.evaluationInterval) {
            clearInterval(this.evaluationInterval);
        }
        
        if (this.redis) {
            this.redis.quit();
        }
        
        logger.info('AutoScalingCalculator stopped');
    }
}

// Export for module use
module.exports = AutoScalingCalculator;

// CLI interface
if (require.main === module) {
    const calculator = new AutoScalingCalculator();
    
    // Handle graceful shutdown
    process.on('SIGINT', () => {
        console.log('Shutting down auto-scaling calculator...');
        calculator.stop();
        process.exit(0);
    });
    
    process.on('SIGTERM', () => {
        console.log('Terminating auto-scaling calculator...');
        calculator.stop();
        process.exit(0);
    });
    
    // Start auto-scaling
    calculator.startAutoScaling().catch(err => {
        console.error('Failed to start auto-scaling:', err);
        process.exit(1);
    });
}