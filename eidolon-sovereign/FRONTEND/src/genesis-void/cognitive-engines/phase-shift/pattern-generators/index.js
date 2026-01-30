// pattern-generators/index.js
// Main orchestrator for all pattern generators

import QuantumPatterns from './quantum-patterns.js';
import FractalRenderer from './fractal-renderer.js';
import NeuralLattices from './neural-lattices.js';

class PatternGeneratorOrchestrator {
    constructor(config = {}) {
        this.config = {
            generatorWeights: {
                quantum: 0.4,
                fractal: 0.3,
                neural: 0.3
            },
            blendingMode: 'adaptive',
            mutationRate: 0.1,
            ...config
        };
        
        this.generators = {
            quantum: new QuantumPatterns(config.quantum || {}),
            fractal: new FractalRenderer(config.fractal || {}),
            neural: new NeuralLattices(config.neural || {})
        };
        
        this.state = {
            activeGenerators: new Set(['quantum', 'fractal', 'neural']),
            lastPatterns: new Map(),
            blendingHistory: [],
            performanceMetrics: new Map()
        };
        
        this.initializeGenerators();
    }
    
    initializeGenerators() {
        // Initialize all generators
        for (const [name, generator] of Object.entries(this.generators)) {
            if (generator.initialize) {
                generator.initialize();
            }
        }
    }
    
    generatePattern(seedData, preferences = {}) {
        const timestamp = Date.now();
        
        // Analyze seed data to determine generator mix
        const generatorMix = this.determineGeneratorMix(seedData, preferences);
        
        // Generate patterns from selected generators
        const patterns = this.generateFromGenerators(generatorMix, seedData);
        
        // Blend patterns if multiple generators were used
        const blendedPattern = this.blendPatterns(patterns, generatorMix, seedData);
        
        // Apply final mutations and enhancements
        const finalPattern = this.applyFinalEnhancements(blendedPattern, seedData, timestamp);
        
        // Update state and metrics
        this.updateState(finalPattern, patterns, timestamp);
        
        return finalPattern;
    }
    
    determineGeneratorMix(seedData, preferences) {
        const { chaos = 0.5, coherence = 0.5 } = seedData;
        const mix = {};
        
        // Base weights from config
        mix.quantum = this.config.generatorWeights.quantum;
        mix.fractal = this.config.generatorWeights.fractal;
        mix.neural = this.config.generatorWeights.neural;
        
        // Adjust based on seed data
        if (chaos > 0.7) {
            // High chaos favors quantum patterns
            mix.quantum *= 1.5;
            mix.fractal *= 0.7;
            mix.neural *= 0.8;
        }
        
        if (coherence > 0.7) {
            // High coherence favors fractal patterns
            mix.fractal *= 1.5;
            mix.quantum *= 0.8;
            mix.neural *= 0.9;
        }
        
        // Apply user preferences if provided
        if (preferences.generatorBias) {
            for (const [generator, bias] of Object.entries(preferences.generatorBias)) {
                if (mix[generator] !== undefined) {
                    mix[generator] *= bias;
                }
            }
        }
        
        // Normalize
        const total = Object.values(mix).reduce((a, b) => a + b, 0);
        for (const generator in mix) {
            mix[generator] /= total;
        }
        
        // Convert to selection probabilities
        const selectedGenerators = this.selectGenerators(mix);
        
        return {
            mix,
            selectedGenerators,
            timestamp: Date.now()
        };
    }
    
    selectGenerators(mix) {
        const selected = [];
        const threshold = 0.1; // Minimum weight to be selected
        
        for (const [generator, weight] of Object.entries(mix)) {
            if (weight > threshold && this.state.activeGenerators.has(generator)) {
                // Weighted random selection
                if (Math.random() < weight) {
                    selected.push(generator);
                }
            }
        }
        
        // Ensure at least one generator is selected
        if (selected.length === 0) {
            // Pick the generator with highest weight
            const maxWeight = Math.max(...Object.values(mix));
            for (const [generator, weight] of Object.entries(mix)) {
                if (weight === maxWeight) {
                    selected.push(generator);
                    break;
                }
            }
        }
        
        return selected;
    }
    
    generateFromGenerators(generatorMix, seedData) {
        const patterns = {};
        
        for (const generatorName of generatorMix.selectedGenerators) {
            const generator = this.generators[generatorName];
            
            if (generator && typeof generator.generate === 'function') {
                try {
                    const startTime = performance.now();
                    const pattern = generator.generate(seedData);
                    const endTime = performance.now();
                    
                    patterns[generatorName] = {
                        pattern,
                        generationTime: endTime - startTime,
                        generator: generatorName
                    };
                    
                    // Update performance metrics
                    this.updatePerformanceMetrics(generatorName, endTime - startTime);
                    
                } catch (error) {
                    console.error(`Generator ${generatorName} failed:`, error);
                    // Fallback to default pattern
                    patterns[generatorName] = this.createFallbackPattern(generatorName, seedData);
                }
            }
        }
        
        return patterns;
    }
    
    updatePerformanceMetrics(generatorName, generationTime) {
        if (!this.state.performanceMetrics.has(generatorName)) {
            this.state.performanceMetrics.set(generatorName, {
                totalTime: 0,
                count: 0,
                averageTime: 0,
                lastUpdate: Date.now()
            });
        }
        
        const metrics = this.state.performanceMetrics.get(generatorName);
        metrics.totalTime += generationTime;
        metrics.count++;
        metrics.averageTime = metrics.totalTime / metrics.count;
        metrics.lastUpdate = Date.now();
    }
    
    createFallbackPattern(generatorName, seedData) {
        // Simple fallback pattern when generator fails
        const timestamp = Date.now();
        
        const basePattern = {
            id: `fallback_${generatorName}_${timestamp}`,
            type: generatorName,
            data: { fallback: true, seedData },
            properties: {
                complexity: 0.3,
                stability: 0.9,
                energy: 0.5,
                coherence: 0.5
            },
            timestamp,
            version: 1
        };
        
        return {
            pattern: basePattern,
            generationTime: 10, // Fast fallback
            generator: generatorName
        };
    }
    
    blendPatterns(patterns, generatorMix, seedData) {
        const patternCount = Object.keys(patterns).length;
        
        if (patternCount === 0) {
            return this.createFallbackPattern('orchestrator', seedData).pattern;
        }
        
        if (patternCount === 1) {
            // Single pattern, no blending needed
            const [pattern] = Object.values(patterns);
            return pattern.pattern;
        }
        
        // Multiple patterns, blend them
        return this.blendMultiplePatterns(patterns, generatorMix, seedData);
    }
    
    blendMultiplePatterns(patterns, generatorMix, seedData) {
        const timestamp = Date.now();
        const patternEntries = Object.entries(patterns);
        
        // Extract properties from all patterns
        const allProperties = patternEntries.map(([name, data]) => ({
            name,
            properties: data.pattern.properties,
            weight: generatorMix.mix[name] || 0.33
        }));
        
        // Calculate blended properties
        const blendedProperties = this.blendProperties(allProperties);
        
        // Create combined data structure
        const blendedData = {
            sources: patternEntries.map(([name, data]) => ({
                generator: name,
                patternId: data.pattern.id,
                contribution: generatorMix.mix[name] || 0.33
            })),
            components: patternEntries.reduce((acc, [name, data]) => {
                acc[name] = {
                    type: data.pattern.type,
                    complexity: data.pattern.properties.complexity,
                    generationTime: data.generationTime
                };
                return acc;
            }, {}),
            seedData: { ...seedData }
        };
        
        // Create blended pattern
        const blendedPattern = {
            id: `blended_${timestamp}_${Math.random().toString(36).substr(2, 9)}`,
            type: 'blended',
            subtype: 'multi_generator',
            data: blendedData,
            properties: blendedProperties,
            structure: this.analyzeBlendedStructure(patternEntries),
            timestamp,
            version: 1,
            metadata: {
                generatorCount: patternEntries.length,
                blendMode: this.config.blendingMode,
                originalPatterns: patternEntries.map(([name, data]) => data.pattern.id)
            }
        };
        
        return blendedPattern;
    }
    
    blendProperties(propertySets) {
        const blended = {};
        const propertyNames = new Set();
        
        // Collect all property names
        for (const set of propertySets) {
            Object.keys(set.properties).forEach(name => propertyNames.add(name));
        }
        
        // Blend each property
        for (const propertyName of propertyNames) {
            let weightedSum = 0;
            let totalWeight = 0;
            
            for (const set of propertySets) {
                const value = set.properties[propertyName];
                if (value !== undefined) {
                    weightedSum += value * set.weight;
                    totalWeight += set.weight;
                }
            }
            
            if (totalWeight > 0) {
                blended[propertyName] = weightedSum / totalWeight;
            }
        }
        
        // Add blend-specific properties
        blended.blendQuality = this.calculateBlendQuality(propertySets);
        blended.diversity = this.calculatePropertyDiversity(propertySets);
        
        return blended;
    }
    
    calculateBlendQuality(propertySets) {
        if (propertySets.length < 2) return 1;
        
        // Measure how well properties blend together
        let compatibility = 0;
        let comparisons = 0;
        
        for (let i = 0; i < propertySets.length; i++) {
            for (let j = i + 1; j < propertySets.length; j++) {
                const props1 = propertySets[i].properties;
                const props2 = propertySets[j].properties;
                
                // Calculate property compatibility
                const commonProps = Object.keys(props1).filter(key => props2[key] !== undefined);
                
                if (commonProps.length > 0) {
                    let propCompatibility = 0;
                    for (const prop of commonProps) {
                        propCompatibility += 1 - Math.abs(props1[prop] - props2[prop]);
                    }
                    compatibility += propCompatibility / commonProps.length;
                    comparisons++;
                }
            }
        }
        
        return comparisons > 0 ? compatibility / comparisons : 1;
    }
    
    calculatePropertyDiversity(propertySets) {
        if (propertySets.length < 2) return 0;
        
        // Calculate diversity of properties
        const allProperties = propertySets.map(set => set.properties);
        let totalDiversity = 0;
        
        const propertyNames = new Set();
        for (const props of allProperties) {
            Object.keys(props).forEach(name => propertyNames.add(name));
        }
        
        for (const propertyName of propertyNames) {
            const values = allProperties.map(props => props[propertyName] || 0);
            const mean = values.reduce((a, b) => a + b, 0) / values.length;
            const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
            
            totalDiversity += variance;
        }
        
        // Normalize
        return Math.min(1, totalDiversity / propertyNames.size);
    }
    
    analyzeBlendedStructure(patternEntries) {
        const structures = patternEntries.map(([name, data]) => data.pattern.structure || {});
        
        return {
            componentCount: patternEntries.length,
            complexity: structures.reduce((sum, s) => sum + (s.complexity || 0.5), 0) / structures.length,
            harmony: this.calculateStructuralHarmony(structures),
            integration: this.calculateStructuralIntegration(structures)
        };
    }
    
    calculateStructuralHarmony(structures) {
        if (structures.length < 2) return 1;
        
        // Measure how well structures harmonize
        let harmony = 0;
        let comparisons = 0;
        
        for (let i = 0; i < structures.length; i++) {
            for (let j = i + 1; j < structures.length; j++) {
                const struct1 = structures[i];
                const struct2 = structures[j];
                
                // Compare common structural elements
                const commonKeys = Object.keys(struct1).filter(key => struct2[key] !== undefined);
                
                if (commonKeys.length > 0) {
                    let keyHarmony = 0;
                    for (const key of commonKeys) {
                        if (typeof struct1[key] === 'number' && typeof struct2[key] === 'number') {
                            keyHarmony += 1 - Math.abs(struct1[key] - struct2[key]);
                        }
                    }
                    harmony += keyHarmony / commonKeys.length;
                    comparisons++;
                }
            }
        }
        
        return comparisons > 0 ? harmony / comparisons : 1;
    }
    
    calculateStructuralIntegration(structures) {
        // Measure how integrated the structures are
        if (structures.length === 0) return 0;
        
        // Count overlapping elements
        const allElements = new Set();
        const commonElements = new Set();
        
        for (const structure of structures) {
            const elements = Object.keys(structure);
            elements.forEach(el => {
                if (allElements.has(el)) {
                    commonElements.add(el);
                } else {
                    allElements.add(el);
                }
            });
        }
        
        return allElements.size > 0 ? commonElements.size / allElements.size : 0;
    }
    
    applyFinalEnhancements(pattern, seedData, timestamp) {
        const enhanced = { ...pattern };
        
        // Apply mutations based on mutation rate
        if (Math.random() < this.config.mutationRate) {
            enhanced.properties = this.mutateProperties(enhanced.properties, seedData);
        }
        
        // Add enhancement metadata
        enhanced.metadata = enhanced.metadata || {};
        enhanced.metadata.enhancements = {
            timestamp,
            mutationApplied: enhanced !== pattern,
            seedDataHash: this.hashSeedData(seedData)
        };
        
        // Add quality score
        enhanced.quality = this.calculatePatternQuality(enhanced, seedData);
        
        return enhanced;
    }
    
    mutateProperties(properties, seedData) {
        const mutated = { ...properties };
        const { chaos = 0.5 } = seedData;
        
        // Mutation strength based on chaos
        const mutationStrength = chaos * 0.1;
        
        // Mutate random properties
        const propertyNames = Object.keys(properties);
        const propsToMutate = Math.max(1, Math.floor(propertyNames.length * mutationStrength));
        
        for (let i = 0; i < propsToMutate; i++) {
            const propName = propertyNames[Math.floor(Math.random() * propertyNames.length)];
            const currentValue = mutated[propName];
            
            if (typeof currentValue === 'number') {
                const mutation = (Math.random() - 0.5) * mutationStrength * 2;
                mutated[propName] = Math.max(0, Math.min(1, currentValue + mutation));
            }
        }
        
        return mutated;
    }
    
    hashSeedData(seedData) {
        // Simple hash for seed data identification
        const str = JSON.stringify(seedData);
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return hash.toString(36);
    }
    
    calculatePatternQuality(pattern, seedData) {
        const { chaos = 0.5, coherence = 0.5 } = seedData;
        const { properties = {} } = pattern;
        
        // Quality factors
        const factors = {
            complexityBalance: 1 - Math.abs(properties.complexity - 0.7),
            stability: properties.stability || 0.5,
            coherenceMatch: 1 - Math.abs((properties.coherence || 0.5) - coherence),
            energyMatch: 1 - Math.abs((properties.energy || 0.5) - chaos),
            blendQuality: properties.blendQuality || 1
        };
        
        // Weighted average
        const weights = {
            complexityBalance: 0.25,
            stability: 0.2,
            coherenceMatch: 0.2,
            energyMatch: 0.2,
            blendQuality: 0.15
        };
        
        let quality = 0;
        let totalWeight = 0;
        
        for (const [factor, value] of Object.entries(factors)) {
            quality += value * (weights[factor] || 0);
            totalWeight += weights[factor] || 0;
        }
        
        return totalWeight > 0 ? quality / totalWeight : 0.5;
    }
    
    updateState(finalPattern, sourcePatterns, timestamp) {
        // Store last pattern
        this.state.lastPatterns.set(finalPattern.id, {
            pattern: finalPattern,
            timestamp,
            sourcePatterns: Object.keys(sourcePatterns)
        });
        
        // Limit stored patterns
        if (this.state.lastPatterns.size > 50) {
            const oldestKey = Array.from(this.state.lastPatterns.entries())
                .sort((a, b) => a[1].timestamp - b[1].timestamp)[0][0];
            this.state.lastPatterns.delete(oldestKey);
        }
        
        // Update blending history
        this.state.blendingHistory.push({
            timestamp,
            patternId: finalPattern.id,
            generatorCount: Object.keys(sourcePatterns).length,
            quality: finalPattern.quality || 0.5
        });
        
        if (this.state.blendingHistory.length > 100) {
            this.state.blendingHistory.shift();
        }
    }
    
    getDiagnostics() {
        return {
            generators: {
                active: Array.from(this.state.activeGenerators),
                performance: Object.fromEntries(this.state.performanceMetrics)
            },
            state: {
                lastPatterns: this.state.lastPatterns.size,
                blendingHistory: this.state.blendingHistory.length,
                config: this.config
            },
            quality: {
                averageQuality: this.calculateAverageQuality(),
                generatorUsage: this.calculateGeneratorUsage(),
                blendEffectiveness: this.calculateBlendEffectiveness()
            }
        };
    }
    
    calculateAverageQuality() {
        if (this.state.blendingHistory.length === 0) return 0.5;
        
        const totalQuality = this.state.blendingHistory.reduce((sum, entry) => sum + entry.quality, 0);
        return totalQuality / this.state.blendingHistory.length;
    }
    
    calculateGeneratorUsage() {
        const usage = {};
        const totalPatterns = this.state.blendingHistory.length;
        
        if (totalPatterns === 0) return usage;
        
        for (const entry of this.state.blendingHistory) {
            const pattern = this.state.lastPatterns.get(entry.patternId);
            if (pattern) {
                for (const generator of pattern.sourcePatterns) {
                    usage[generator] = (usage[generator] || 0) + 1;
                }
            }
        }
        
        // Convert to percentages
        for (const generator in usage) {
            usage[generator] = usage[generator] / totalPatterns;
        }
        
        return usage;
    }
    
    calculateBlendEffectiveness() {
        const blended = this.state.blendingHistory.filter(entry => entry.generatorCount > 1);
        if (blended.length === 0) return 0;
        
        const totalQuality = blended.reduce((sum, entry) => sum + entry.quality, 0);
        return totalQuality / blended.length;
    }
    
    setGeneratorWeights(weights) {
        this.config.generatorWeights = { ...this.config.generatorWeights, ...weights };
    }
    
    enableGenerator(generatorName) {
        this.state.activeGenerators.add(generatorName);
    }
    
    disableGenerator(generatorName) {
        this.state.activeGenerators.delete(generatorName);
    }
    
    reset() {
        this.state = {
            activeGenerators: new Set(['quantum', 'fractal', 'neural']),
            lastPatterns: new Map(),
            blendingHistory: [],
            performanceMetrics: new Map()
        };
        
        // Reset individual generators
        for (const generator of Object.values(this.generators)) {
            if (generator.reset && typeof generator.reset === 'function') {
                generator.reset();
            }
        }
    }
}

export {
    QuantumPatterns,
    FractalRenderer,
    NeuralLattices,
    PatternGeneratorOrchestrator
};

export default PatternGeneratorOrchestrator;