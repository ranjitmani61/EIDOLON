// neural-lattices.js
// Neural network-inspired pattern generator with learning and adaptation

class NeuralLattices {
    constructor(config = {}) {
        this.config = {
            neuronCount: 100,
            connectionDensity: 0.3,
            learningRate: 0.01,
            plasticity: 0.1,
            spikeThreshold: 0.5,
            refractoryPeriod: 10,
            maxConnections: 10,
            ...config
        };
        
        this.state = {
            neurons: new Map(),
            connections: new Map(),
            activityHistory: [],
            spikeHistory: [],
            patternMemory: new Map(),
            learningState: {
                epoch: 0,
                error: 0,
                plasticity: this.config.plasticity,
                stability: 0.8
            }
        };
        
        this.neuronTypes = this.initializeNeuronTypes();
        this.connectionTypes = this.initializeConnectionTypes();
        this.learningRules = this.initializeLearningRules();
        
        this.initializeNeurons();
        this.initializeConnections();
    }

    initializeNeuronTypes() {
        return {
            EXCITATORY: {
                name: 'excitatory',
                properties: {
                    threshold: 0.5,
                    decay: 0.9,
                    recovery: 0.1,
                    maxPotential: 1.0,
                    refractory: 5
                },
                color: { r: 0.8, g: 0.2, b: 0.2 }
            },
            INHIBITORY: {
                name: 'inhibitory',
                properties: {
                    threshold: 0.6,
                    decay: 0.95,
                    recovery: 0.05,
                    maxPotential: -1.0,
                    refractory: 8
                },
                color: { r: 0.2, g: 0.2, b: 0.8 }
            },
            MODULATORY: {
                name: 'modulatory',
                properties: {
                    threshold: 0.4,
                    decay: 0.85,
                    recovery: 0.15,
                    maxPotential: 0.5,
                    refractory: 3
                },
                color: { r: 0.8, g: 0.8, b: 0.2 }
            },
            BURSTING: {
                name: 'bursting',
                properties: {
                    threshold: 0.3,
                    decay: 0.8,
                    recovery: 0.2,
                    maxPotential: 1.5,
                    refractory: 15
                },
                color: { r: 0.8, g: 0.4, b: 0.1 }
            },
            RESONANT: {
                name: 'resonant',
                properties: {
                    threshold: 0.7,
                    decay: 0.7,
                    recovery: 0.3,
                    maxPotential: 0.8,
                    refractory: 2
                },
                color: { r: 0.4, g: 0.8, b: 0.4 }
            }
        };
    }

    initializeConnectionTypes() {
        return {
            SYNAPTIC: {
                name: 'synaptic',
                properties: {
                    weight: 0.5,
                    plasticity: 0.1,
                    delay: 1,
                    type: 'excitatory'
                },
                color: { r: 0.5, g: 0.5, b: 0.5 }
            },
            GAP_JUNCTION: {
                name: 'gap_junction',
                properties: {
                    weight: 0.8,
                    plasticity: 0.05,
                    delay: 0,
                    type: 'electrical'
                },
                color: { r: 0.3, g: 0.7, b: 0.3 }
            },
            MODULATORY: {
                name: 'modulatory',
                properties: {
                    weight: 0.3,
                    plasticity: 0.2,
                    delay: 2,
                    type: 'modulatory'
                },
                color: { r: 0.7, g: 0.7, b: 0.3 }
            },
            BACKPROPAGATION: {
                name: 'backpropagation',
                properties: {
                    weight: 0.4,
                    plasticity: 0.15,
                    delay: 1,
                    type: 'bidirectional'
                },
                color: { r: 0.7, g: 0.3, b: 0.7 }
            }
        };
    }

    initializeLearningRules() {
        return {
            HEBBIAN: {
                name: 'hebbian',
                rule: this.hebbianRule,
                parameters: {
                    learningRate: 0.01,
                    decay: 0.001
                }
            },
            STDP: {
                name: 'stdp',
                rule: this.stdpRule,
                parameters: {
                    tauPlus: 20,
                    tauMinus: 20,
                    aPlus: 0.01,
                    aMinus: 0.0105
                }
            },
            BCM: {
                name: 'bcm',
                rule: this.bcmRule,
                parameters: {
                    theta: 0.1,
                    learningRate: 0.005
                }
            },
            OJA: {
                name: 'oja',
                rule: this.ojaRule,
                parameters: {
                    learningRate: 0.001,
                    normalization: 0.01
                }
            }
        };
    }

    initializeNeurons() {
        for (let i = 0; i < this.config.neuronCount; i++) {
            const neuronType = this.selectRandomNeuronType();
            const position = {
                x: Math.random(),
                y: Math.random(),
                z: Math.random() * 0.2
            };
            
            const neuron = {
                id: `neuron_${i}`,
                type: neuronType.name,
                position,
                potential: 0,
                threshold: neuronType.properties.threshold,
                refractory: 0,
                lastSpike: 0,
                properties: { ...neuronType.properties },
                state: {
                    active: false,
                    adapting: false,
                    fatigued: false
                },
                connections: new Set(),
                activityHistory: [],
                metadata: {
                    created: Date.now(),
                    spikeCount: 0,
                    averagePotential: 0
                }
            };
            
            this.state.neurons.set(neuron.id, neuron);
        }
    }

    selectRandomNeuronType() {
        const types = Object.values(this.neuronTypes);
        const weights = [0.4, 0.3, 0.15, 0.1, 0.05]; // Excitatory most common
        
        let total = 0;
        const random = Math.random();
        
        for (let i = 0; i < types.length; i++) {
            total += weights[i];
            if (random < total) {
                return types[i];
            }
        }
        
        return types[0];
    }

    initializeConnections() {
        const neuronIds = Array.from(this.state.neurons.keys());
        const targetConnections = Math.floor(
            this.config.neuronCount * this.config.neuronCount * this.config.connectionDensity
        );
        
        let connectionsMade = 0;
        
        while (connectionsMade < targetConnections) {
            const sourceId = neuronIds[Math.floor(Math.random() * neuronIds.length)];
            let targetId;
            
            do {
                targetId = neuronIds[Math.floor(Math.random() * neuronIds.length)];
            } while (sourceId === targetId);
            
            const sourceNeuron = this.state.neurons.get(sourceId);
            const targetNeuron = this.state.neurons.get(targetId);
            
            // Check if connection already exists or if neurons have too many connections
            if (sourceNeuron.connections.has(targetId) || 
                sourceNeuron.connections.size >= this.config.maxConnections ||
                targetNeuron.connections.size >= this.config.maxConnections) {
                continue;
            }
            
            const connectionType = this.selectConnectionType(sourceNeuron, targetNeuron);
            const connection = this.createConnection(sourceId, targetId, connectionType);
            
            sourceNeuron.connections.add(targetId);
            connectionsMade++;
        }
    }

    selectConnectionType(sourceNeuron, targetNeuron) {
        const types = Object.values(this.connectionTypes);
        
        // Prefer synaptic connections between excitatory neurons
        if (sourceNeuron.type === 'excitatory' && targetNeuron.type === 'excitatory') {
            return this.connectionTypes.SYNAPTIC;
        }
        
        // Prefer gap junctions between inhibitory neurons
        if (sourceNeuron.type === 'inhibitory' && targetNeuron.type === 'inhibitory') {
            return this.connectionTypes.GAP_JUNCTION;
        }
        
        // Modulatory connections for modulatory neurons
        if (sourceNeuron.type === 'modulatory' || targetNeuron.type === 'modulatory') {
            return this.connectionTypes.MODULATORY;
        }
        
        // Random selection otherwise
        return types[Math.floor(Math.random() * types.length)];
    }

    createConnection(sourceId, targetId, connectionType) {
        const connectionId = `connection_${sourceId}_${targetId}`;
        
        const connection = {
            id: connectionId,
            source: sourceId,
            target: targetId,
            type: connectionType.name,
            weight: connectionType.properties.weight + (Math.random() - 0.5) * 0.2,
            plasticity: connectionType.properties.plasticity,
            delay: connectionType.properties.delay,
            state: {
                active: false,
                lastActive: 0,
                efficacy: 1.0
            },
            history: [],
            metadata: {
                created: Date.now(),
                spikeCount: 0,
                averageWeight: 0
            }
        };
        
        this.state.connections.set(connectionId, connection);
        return connection;
    }

    generate(seedData) {
        const timestamp = Date.now();
        
        // Process seed data to determine stimulation pattern
        const stimulation = this.processSeedData(seedData);
        
        // Stimulate network
        this.stimulateNetwork(stimulation, timestamp);
        
        // Evolve network state
        this.evolveNetwork(timestamp);
        
        // Apply learning rules
        this.applyLearning(timestamp);
        
        // Generate pattern from network state
        const pattern = this.createPattern(timestamp, seedData);
        
        // Update learning state
        this.updateLearningState(pattern, timestamp);
        
        // Store activity history
        this.storeActivityHistory(timestamp);
        
        return pattern;
    }

    processSeedData(seedData) {
        const { chaos = 0.5, coherence = 0.5, frequencies = {}, patterns = [] } = seedData;
        
        const stimulation = {
            intensity: chaos,
            pattern: coherence > 0.6 ? 'structured' : 'random',
            frequency: frequencies.dominant?.value || 0.5,
            rhythm: this.calculateRhythm(frequencies),
            targets: this.selectStimulationTargets(chaos, coherence)
        };
        
        return stimulation;
    }

    calculateRhythm(frequencies) {
        if (!frequencies.harmonicity) return null;
        
        return {
            period: 1000 / (frequencies.dominant?.value * 100 || 10),
            phase: Math.random() * Math.PI * 2,
            amplitude: frequencies.harmonicity
        };
    }

    selectStimulationTargets(chaos, coherence) {
        const neuronIds = Array.from(this.state.neurons.keys());
        const targetCount = Math.floor(
            this.config.neuronCount * (0.1 + chaos * 0.3)
        );
        
        // Select neurons based on coherence
        let targets;
        if (coherence > 0.7) {
            // Coherent: select neurons with specific properties
            targets = neuronIds.filter(id => {
                const neuron = this.state.neurons.get(id);
                return neuron.type === 'excitatory' || neuron.type === 'resonant';
            }).slice(0, targetCount);
        } else if (chaos > 0.7) {
            // Chaotic: random selection
            targets = [];
            while (targets.length < targetCount) {
                const randomId = neuronIds[Math.floor(Math.random() * neuronIds.length)];
                if (!targets.includes(randomId)) {
                    targets.push(randomId);
                }
            }
        } else {
            // Balanced: select based on activity history
            targets = neuronIds.sort((a, b) => {
                const neuronA = this.state.neurons.get(a);
                const neuronB = this.state.neurons.get(b);
                return neuronA.metadata.spikeCount - neuronB.metadata.spikeCount;
            }).slice(0, targetCount);
        }
        
        return targets;
    }

    stimulateNetwork(stimulation, timestamp) {
        const { intensity, pattern, frequency, rhythm, targets } = stimulation;
        
        for (const neuronId of targets) {
            const neuron = this.state.neurons.get(neuronId);
            if (!neuron) continue;
            
            let stimulus = 0;
            
            switch (pattern) {
                case 'structured':
                    // Structured stimulation with rhythm
                    if (rhythm) {
                        const phase = (timestamp / rhythm.period + rhythm.phase) % (2 * Math.PI);
                        stimulus = Math.sin(phase) * intensity * rhythm.amplitude;
                    } else {
                        stimulus = intensity * 0.5;
                    }
                    break;
                    
                case 'random':
                    // Random stimulation
                    stimulus = (Math.random() - 0.5) * intensity * 2;
                    break;
                    
                default:
                    // Frequency-based stimulation
                    stimulus = Math.sin(timestamp * frequency * 0.001) * intensity;
            }
            
            // Apply stimulus to neuron
            this.stimulateNeuron(neuron, stimulus, timestamp);
        }
    }

    stimulateNeuron(neuron, stimulus, timestamp) {
        // Check refractory period
        if (neuron.refractory > 0) {
            neuron.refractory--;
            return;
        }
        
        // Update potential
        const decay = neuron.properties.decay;
        neuron.potential = neuron.potential * decay + stimulus;
        
        // Check for spike
        if (neuron.potential > neuron.threshold) {
            this.fireNeuron(neuron, timestamp);
        }
        
        // Update activity history
        neuron.activityHistory.push({
            timestamp,
            potential: neuron.potential,
            stimulus
        });
        
        if (neuron.activityHistory.length > 100) {
            neuron.activityHistory.shift();
        }
    }

    fireNeuron(neuron, timestamp) {
        // Generate spike
        neuron.potential = 0;
        neuron.refractory = neuron.properties.refractory;
        neuron.lastSpike = timestamp;
        neuron.metadata.spikeCount++;
        
        // Propagate spike to connected neurons
        this.propagateSpike(neuron, timestamp);
        
        // Store spike in history
        this.state.spikeHistory.push({
            timestamp,
            neuronId: neuron.id,
            neuronType: neuron.type,
            position: { ...neuron.position }
        });
        
        if (this.state.spikeHistory.length > 1000) {
            this.state.spikeHistory.shift();
        }
        
        // Update neuron state
        neuron.state.active = true;
        
        // Fatigue effect
        if (neuron.metadata.spikeCount > 100) {
            neuron.state.fatigued = true;
            neuron.threshold *= 1.05;
        }
    }

    propagateSpike(neuron, timestamp) {
        for (const targetId of neuron.connections) {
            const connectionId = `connection_${neuron.id}_${targetId}`;
            const connection = this.state.connections.get(connectionId);
            
            if (!connection) continue;
            
            // Check connection delay
            const deliveryTime = timestamp + connection.delay;
            
            // Queue spike delivery
            setTimeout(() => {
                this.deliverSpike(neuron.id, targetId, connection, deliveryTime);
            }, connection.delay);
            
            // Update connection state
            connection.state.active = true;
            connection.state.lastActive = timestamp;
            connection.metadata.spikeCount++;
            
            // Update connection history
            connection.history.push({
                timestamp,
                weight: connection.weight,
                efficacy: connection.state.efficacy
            });
            
            if (connection.history.length > 50) {
                connection.history.shift();
            }
        }
    }

    deliverSpike(sourceId, targetId, connection, timestamp) {
        const targetNeuron = this.state.neurons.get(targetId);
        if (!targetNeuron) return;
        
        // Calculate delivered stimulus
        let stimulus = connection.weight * connection.state.efficacy;
        
        // Adjust based on connection type
        if (connection.type === 'inhibitory') {
            stimulus = -stimulus;
        } else if (connection.type === 'modulatory') {
            // Modulatory connections affect plasticity
            targetNeuron.state.adapting = true;
            stimulus *= 0.5;
        }
        
        // Apply to target neuron
        this.stimulateNeuron(targetNeuron, stimulus, timestamp);
        
        // Update connection efficacy (short-term plasticity)
        connection.state.efficacy *= 0.95; // Depression
        connection.state.efficacy = Math.max(0.1, Math.min(1.0, connection.state.efficacy));
    }

    evolveNetwork(timestamp) {
        // Update all neurons (background activity, recovery, etc.)
        for (const [id, neuron] of this.state.neurons) {
            // Background noise
            const noise = (Math.random() - 0.5) * 0.01 * this.config.plasticity;
            neuron.potential += noise;
            
            // Recovery from fatigue
            if (neuron.state.fatigued && Math.random() < 0.01) {
                neuron.state.fatigued = false;
                neuron.threshold *= 0.99;
            }
            
            // Update average potential
            const alpha = 0.01;
            neuron.metadata.averagePotential = 
                alpha * Math.abs(neuron.potential) + 
                (1 - alpha) * neuron.metadata.averagePotential;
            
            // Decay activity state
            if (neuron.state.active && timestamp - neuron.lastSpike > 100) {
                neuron.state.active = false;
            }
        }
        
        // Update connections (weight normalization, etc.)
        for (const [id, connection] of this.state.connections) {
            // Weight normalization
            const sourceNeuron = this.state.neurons.get(connection.source);
            if (sourceNeuron && sourceNeuron.connections.size > 0) {
                // Simple normalization: keep total outgoing weight roughly constant
                const totalWeight = Array.from(sourceNeuron.connections)
                    .reduce((sum, targetId) => {
                        const connId = `connection_${sourceNeuron.id}_${targetId}`;
                        const conn = this.state.connections.get(connId);
                        return sum + (conn ? conn.weight : 0);
                    }, 0);
                
                if (totalWeight > 1.0) {
                    connection.weight *= 0.99;
                }
            }
            
            // Update average weight
            const alpha = 0.01;
            connection.metadata.averageWeight = 
                alpha * connection.weight + 
                (1 - alpha) * connection.metadata.averageWeight;
        }
    }

    applyLearning(timestamp) {
        // Apply different learning rules to different connections
        const learningRule = this.selectLearningRule();
        
        for (const [id, connection] of this.state.connections) {
            const sourceNeuron = this.state.neurons.get(connection.source);
            const targetNeuron = this.state.neurons.get(connection.target);
            
            if (!sourceNeuron || !targetNeuron) continue;
            
            // Apply learning rule
            const weightChange = learningRule.rule(
                sourceNeuron,
                targetNeuron,
                connection,
                learningRule.parameters,
                timestamp
            );
            
            // Apply weight change with plasticity
            connection.weight += weightChange * connection.plasticity;
            connection.weight = Math.max(-1.0, Math.min(1.0, connection.weight));
        }
        
        // Update learning state
        this.state.learningState.epoch++;
    }

    selectLearningRule() {
        const rules = Object.values(this.learningRules);
        const epoch = this.state.learningState.epoch;
        
        // Cycle through learning rules
        const ruleIndex = epoch % rules.length;
        return rules[ruleIndex];
    }

    hebbianRule(source, target, connection, params, timestamp) {
        // Hebbian learning: "Neurons that fire together, wire together"
        const { learningRate, decay } = params;
        
        const sourceActive = source.state.active;
        const targetActive = target.state.active;
        
        let weightChange = 0;
        
        if (sourceActive && targetActive) {
            // Both active: strengthen connection
            weightChange = learningRate * (1 - connection.weight);
        } else if (sourceActive && !targetActive) {
            // Only source active: weaken connection
            weightChange = -learningRate * connection.weight * 0.5;
        }
        
        // Weight decay
        weightChange -= decay * connection.weight;
        
        return weightChange;
    }

    stdpRule(source, target, connection, params, timestamp) {
        // Spike-timing dependent plasticity
        const { tauPlus, tauMinus, aPlus, aMinus } = params;
        
        const deltaT = target.lastSpike - source.lastSpike;
        let weightChange = 0;
        
        if (deltaT > 0) {
            // Target fired after source: potentiation
            weightChange = aPlus * Math.exp(-deltaT / tauPlus);
        } else if (deltaT < 0) {
            // Source fired after target: depression
            weightChange = -aMinus * Math.exp(deltaT / tauMinus);
        }
        
        return weightChange;
    }

    bcmRule(source, target, connection, params, timestamp) {
        // Bienenstock-Cooper-Munro rule
        const { theta, learningRate } = params;
        
        const targetActivity = target.metadata.averagePotential;
        const sourceActivity = source.metadata.averagePotential;
        
        let weightChange = 0;
        
        if (targetActivity > theta && sourceActivity > 0) {
            // High target activity: potentiation
            weightChange = learningRate * sourceActivity * (targetActivity - theta);
        } else if (targetActivity < theta && sourceActivity > 0) {
            // Low target activity: depression
            weightChange = learningRate * sourceActivity * (targetActivity - theta);
        }
        
        return weightChange;
    }

    ojaRule(source, target, connection, params, timestamp) {
        // Oja's rule (normalized Hebbian)
        const { learningRate, normalization } = params;
        
        const sourceActivity = source.metadata.averagePotential;
        const targetActivity = target.metadata.averagePotential;
        
        // Δw = η * (y * x - y² * w)
        let weightChange = learningRate * (
            targetActivity * sourceActivity - 
            targetActivity * targetActivity * connection.weight
        );
        
        // Normalization term
        weightChange -= normalization * connection.weight;
        
        return weightChange;
    }

    createPattern(timestamp, seedData) {
        // Extract network state as pattern
        const networkState = this.extractNetworkState();
        
        // Calculate pattern properties
        const properties = this.calculatePatternProperties(networkState, seedData);
        
        // Generate visualization data
        const visualization = this.generateVisualization(networkState);
        
        // Create pattern object
        const pattern = {
            id: `neural_pattern_${timestamp}_${Math.random().toString(36).substr(2, 9)}`,
            type: 'neural_lattice',
            data: {
                neurons: this.compressNeuronData(networkState.neurons),
                connections: this.compressConnectionData(networkState.connections),
                activity: networkState.activity,
                visualization
            },
            properties: {
                complexity: properties.complexity,
                connectivity: properties.connectivity,
                synchrony: properties.synchrony,
                plasticity: properties.plasticity,
                entropy: properties.entropy,
                stability: properties.stability,
                emergence: properties.emergence
            },
            structure: {
                topology: this.analyzeTopology(networkState),
                dynamics: this.analyzeDynamics(networkState),
                clusters: this.identifyClusters(networkState)
            },
            timestamp,
            version: 1,
            learningState: { ...this.state.learningState }
        };
        
        // Store in memory
        this.storePatternMemory(pattern, timestamp);
        
        return pattern;
    }

    extractNetworkState() {
        const neurons = Array.from(this.state.neurons.values()).map(n => ({
            id: n.id,
            type: n.type,
            position: { ...n.position },
            potential: n.potential,
            active: n.state.active,
            spikeCount: n.metadata.spikeCount,
            connections: Array.from(n.connections)
        }));
        
        const connections = Array.from(this.state.connections.values()).map(c => ({
            id: c.id,
            source: c.source,
            target: c.target,
            type: c.type,
            weight: c.weight,
            efficacy: c.state.efficacy,
            active: c.state.active
        }));
        
        const activity = {
            activeNeurons: neurons.filter(n => n.active).length,
            totalSpikes: neurons.reduce((sum, n) => sum + n.spikeCount, 0),
            averagePotential: neurons.reduce((sum, n) => sum + Math.abs(n.potential), 0) / neurons.length,
            connectionActivity: connections.filter(c => c.active).length
        };
        
        return { neurons, connections, activity };
    }

    calculatePatternProperties(networkState, seedData) {
        const { chaos = 0.5, coherence = 0.5 } = seedData;
        const { neurons, connections, activity } = networkState;
        
        // Complexity: based on connection diversity and activity patterns
        const connectionTypes = new Set(connections.map(c => c.type));
        const complexity = Math.min(1, 
            (connectionTypes.size / 4) * 0.3 + 
            (activity.activeNeurons / neurons.length) * 0.4 + 
            chaos * 0.3
        );
        
        // Connectivity: density and distribution of connections
        const totalConnections = connections.length;
        const maxPossible = neurons.length * (neurons.length - 1);
        const density = totalConnections / maxPossible;
        
        const degreeDistribution = neurons.map(n => n.connections.length);
        const degreeVariance = this.calculateVariance(degreeDistribution);
        const connectivity = density * (1 - Math.min(1, degreeVariance));
        
        // Synchrony: how synchronized is the network
        const activeNeurons = neurons.filter(n => n.active);
        const synchrony = activeNeurons.length > 0 ? 
            Math.min(1, activeNeurons.length / neurons.length * 2) : 0;
        
        // Plasticity: learning and adaptation capability
        const weightChanges = connections.map(c => Math.abs(c.weight - 0.5));
        const plasticity = Math.min(1, 
            this.state.learningState.plasticity * 0.6 + 
            (this.calculateAverage(weightChanges) * 2) * 0.4
        );
        
        // Entropy: randomness in activity patterns
        const potentials = neurons.map(n => Math.abs(n.potential));
        const entropy = this.calculateEntropy(potentials);
        
        // Stability: resistance to change
        const stability = Math.min(1, 
            (1 - chaos) * 0.4 + 
            coherence * 0.4 + 
            (1 - plasticity) * 0.2
        );
        
        // Emergence: emergent pattern formation
        const clusterCount = this.identifyClusters(networkState).length;
        const emergence = Math.min(1, 
            (clusterCount / 5) * 0.4 + 
            synchrony * 0.3 + 
            complexity * 0.3
        );
        
        return {
            complexity,
            connectivity,
            synchrony,
            plasticity,
            entropy,
            stability,
            emergence
        };
    }

    calculateVariance(values) {
        if (values.length === 0) return 0;
        const mean = values.reduce((a, b) => a + b) / values.length;
        return values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
    }

    calculateAverage(values) {
        if (values.length === 0) return 0;
        return values.reduce((a, b) => a + b) / values.length;
    }

    calculateEntropy(values) {
        if (values.length === 0) return 0;
        
        // Normalize values
        const max = Math.max(...values);
        if (max === 0) return 0;
        
        const normalized = values.map(v => v / max);
        
        // Bin values
        const bins = new Array(10).fill(0);
        for (const value of normalized) {
            const bin = Math.min(9, Math.floor(value * 10));
            bins[bin]++;
        }
        
        // Calculate entropy
        let entropy = 0;
        const total = values.length;
        
        for (const count of bins) {
            if (count > 0) {
                const probability = count / total;
                entropy -= probability * Math.log2(probability);
            }
        }
        
        // Normalize to 0-1
        return entropy / Math.log2(bins.length);
    }

    generateVisualization(networkState) {
        const { neurons, connections } = networkState;
        
        // Generate 2D projection of 3D positions
        const projection = neurons.map(neuron => ({
            id: neuron.id,
            x: neuron.position.x,
            y: neuron.position.y,
            size: 0.02 + Math.abs(neuron.potential) * 0.1,
            color: this.getNeuronColor(neuron),
            alpha: 0.5 + Math.abs(neuron.potential) * 0.5,
            active: neuron.active
        }));
        
        // Generate connection lines
        const lines = connections.map(connection => {
            const sourceNeuron = neurons.find(n => n.id === connection.source);
            const targetNeuron = neurons.find(n => n.id === connection.target);
            
            if (!sourceNeuron || !targetNeuron) return null;
            
            return {
                source: { x: sourceNeuron.position.x, y: sourceNeuron.position.y },
                target: { x: targetNeuron.position.x, y: targetNeuron.position.y },
                width: 0.002 + Math.abs(connection.weight) * 0.01,
                color: this.getConnectionColor(connection),
                alpha: 0.3 + connection.efficacy * 0.7,
                active: connection.active
            };
        }).filter(line => line !== null);
        
        // Generate activity field (density map)
        const field = this.generateActivityField(neurons);
        
        return {
            projection,
            lines,
            field,
            timestamp: Date.now()
        };
    }

    getNeuronColor(neuron) {
        const type = this.neuronTypes[neuron.type.toUpperCase()];
        if (type && type.color) {
            const baseColor = type.color;
            const intensity = 0.5 + Math.abs(neuron.potential) * 0.5;
            
            return {
                r: baseColor.r * intensity,
                g: baseColor.g * intensity,
                b: baseColor.b * intensity
            };
        }
        
        // Default color based on potential
        const hue = neuron.potential > 0 ? 0 : 240; // Red for positive, blue for negative
        return this.hslToRgb(hue, 0.8, 0.5);
    }

    getConnectionColor(connection) {
        const type = this.connectionTypes[connection.type.toUpperCase()];
        if (type && type.color) {
            const baseColor = type.color;
            const intensity = 0.5 + Math.abs(connection.weight) * 0.5;
            
            return {
                r: baseColor.r * intensity,
                g: baseColor.g * intensity,
                b: baseColor.b * intensity
            };
        }
        
        // Default color based on weight
        const hue = connection.weight > 0 ? 120 : 0; // Green for positive, red for negative
        return this.hslToRgb(hue, 0.8, 0.5);
    }

    hslToRgb(h, s, l) {
        h /= 360;
        s /= 100;
        l /= 100;
        
        let r, g, b;
        
        if (s === 0) {
            r = g = b = l;
        } else {
            const hue2rgb = (p, q, t) => {
                if (t < 0) t += 1;
                if (t > 1) t -= 1;
                if (t < 1/6) return p + (q - p) * 6 * t;
                if (t < 1/2) return q;
                if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
                return p;
            };
            
            const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
            const p = 2 * l - q;
            
            r = hue2rgb(p, q, h + 1/3);
            g = hue2rgb(p, q, h);
            b = hue2rgb(p, q, h - 1/3);
        }
        
        return {
            r: Math.round(r * 255) / 255,
            g: Math.round(g * 255) / 255,
            b: Math.round(b * 255) / 255
        };
    }

    generateActivityField(neurons) {
        // Create a 32x32 density map of neural activity
        const size = 32;
        const field = new Array(size * size).fill(0);
        
        for (const neuron of neurons) {
            const x = Math.floor(neuron.position.x * size);
            const y = Math.floor(neuron.position.y * size);
            
            if (x >= 0 && x < size && y >= 0 && y < size) {
                const index = y * size + x;
                const contribution = Math.abs(neuron.potential) * (neuron.active ? 2 : 1);
                field[index] = Math.min(1, field[index] + contribution);
            }
        }
        
        // Apply Gaussian blur
        const blurred = this.applyGaussianBlur(field, size, 1.5);
        
        return blurred;
    }

    applyGaussianBlur(data, size, radius) {
        const kernel = this.createGaussianKernel(radius);
        const kSize = kernel.length;
        const halfK = Math.floor(kSize / 2);
        
        const result = new Array(data.length).fill(0);
        
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                let sum = 0;
                let weightSum = 0;
                
                for (let ky = -halfK; ky <= halfK; ky++) {
                    for (let kx = -halfK; kx <= halfK; kx++) {
                        const px = x + kx;
                        const py = y + ky;
                        
                        if (px >= 0 && px < size && py >= 0 && py < size) {
                            const kernelValue = kernel[ky + halfK][kx + halfK];
                            const pixelValue = data[py * size + px];
                            
                            sum += pixelValue * kernelValue;
                            weightSum += kernelValue;
                        }
                    }
                }
                
                result[y * size + x] = sum / weightSum;
            }
        }
        
        return result;
    }

    createGaussianKernel(radius) {
        const size = Math.ceil(radius * 2) + 1;
        const kernel = Array(size).fill().map(() => Array(size).fill(0));
        const sigma = radius / 2;
        const center = (size - 1) / 2;
        
        let sum = 0;
        
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const dx = x - center;
                const dy = y - center;
                const value = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma)) / 
                             (2 * Math.PI * sigma * sigma);
                kernel[y][x] = value;
                sum += value;
            }
        }
        
        // Normalize
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                kernel[y][x] /= sum;
            }
        }
        
        return kernel;
    }

    analyzeTopology(networkState) {
        const { neurons, connections } = networkState;
        
        // Calculate basic topology metrics
        const degrees = neurons.map(n => n.connections.length);
        const avgDegree = this.calculateAverage(degrees);
        const degreeVariance = this.calculateVariance(degrees);
        
        // Clustering coefficient
        const clustering = this.calculateClusteringCoefficient(networkState);
        
        // Path length
        const avgPathLength = this.calculateAveragePathLength(networkState);
        
        // Small-worldness
        const smallWorldness = this.calculateSmallWorldness(
            clustering, avgPathLength, avgDegree
        );
        
        return {
            avgDegree,
            degreeVariance,
            clustering,
            avgPathLength,
            smallWorldness,
            scaleFree: degreeVariance > avgDegree * 2
        };
    }

    calculateClusteringCoefficient(networkState) {
        const { neurons } = networkState;
        let totalClustering = 0;
        let count = 0;
        
        for (const neuron of neurons) {
            const neighbors = neuron.connections;
            const k = neighbors.length;
            
            if (k < 2) {
                totalClustering += 0;
                count++;
                continue;
            }
            
            // Count connections between neighbors
            let connectionsBetween = 0;
            const neighborArray = Array.from(neighbors);
            
            for (let i = 0; i < neighborArray.length; i++) {
                for (let j = i + 1; j < neighborArray.length; j++) {
                    const neighborA = neurons.find(n => n.id === neighborArray[i]);
                    const neighborB = neurons.find(n => n.id === neighborArray[j]);
                    
                    if (neighborA && neighborB && 
                        neighborA.connections.includes(neighborB.id)) {
                        connectionsBetween++;
                    }
                }
            }
            
            const maxPossible = k * (k - 1) / 2;
            const clustering = connectionsBetween / maxPossible;
            
            totalClustering += clustering;
            count++;
        }
        
        return count > 0 ? totalClustering / count : 0;
    }

    calculateAveragePathLength(networkState) {
        const { neurons } = networkState;
        const n = neurons.length;
        
        if (n < 2) return 0;
        
        // Simple approximation (full Floyd-Warshall would be expensive)
        let totalDistance = 0;
        let pairs = 0;
        
        // Sample some pairs
        const samples = Math.min(100, n * (n - 1) / 2);
        
        for (let s = 0; s < samples; s++) {
            const i = Math.floor(Math.random() * n);
            let j;
            
            do {
                j = Math.floor(Math.random() * n);
            } while (i === j);
            
            const distance = this.calculateDistance(neurons[i], neurons[j], networkState);
            if (distance > 0) {
                totalDistance += distance;
                pairs++;
            }
        }
        
        return pairs > 0 ? totalDistance / pairs : 0;
    }

    calculateDistance(source, target, networkState) {
        // BFS to find shortest path
        const visited = new Set();
        const queue = [{ neuron: source, distance: 0 }];
        
        while (queue.length > 0) {
            const { neuron, distance } = queue.shift();
            
            if (neuron.id === target.id) {
                return distance;
            }
            
            if (visited.has(neuron.id)) continue;
            visited.add(neuron.id);
            
            for (const neighborId of neuron.connections) {
                const neighbor = networkState.neurons.find(n => n.id === neighborId);
                if (neighbor && !visited.has(neighbor.id)) {
                    queue.push({ neuron: neighbor, distance: distance + 1 });
                }
            }
        }
        
        return -1; // No path found
    }

    calculateSmallWorldness(clustering, pathLength, avgDegree) {
        // Compare to equivalent random network
        const randomClustering = avgDegree / (neurons.length - 1);
        const randomPathLength = Math.log(neurons.length) / Math.log(avgDegree);
        
        if (randomClustering === 0 || randomPathLength === 0) return 0;
        
        const sigma = (clustering / randomClustering) / (pathLength / randomPathLength);
        return sigma;
    }

    analyzeDynamics(networkState) {
        const { neurons, activity } = networkState;
        
        // Oscillation detection
        const oscillations = this.detectOscillations(neurons);
        
        // Burst detection
        const bursts = this.detectBursts();
        
        // Synchronization patterns
        const synchronization = this.analyzeSynchronization(neurons);
        
        // Information flow
        const informationFlow = this.calculateInformationFlow(networkState);
        
        return {
            oscillations,
            bursts,
            synchronization,
            informationFlow,
            activeRatio: activity.activeNeurons / neurons.length,
            spikeRate: activity.totalSpikes / (neurons.length * 1000) // Normalized
        };
    }

    detectOscillations(neurons) {
        // Simple oscillation detection based on potential history
        const oscillatingNeurons = neurons.filter(neuron => {
            if (neuron.activityHistory.length < 10) return false;
            
            const potentials = neuron.activityHistory.map(h => h.potential);
            const autocorr = this.calculateAutocorrelation(potentials, 5);
            
            // Check for periodic pattern
            const maxAutocorr = Math.max(...autocorr.slice(1));
            return maxAutocorr > 0.7;
        });
        
        return {
            count: oscillatingNeurons.length,
            ratio: oscillatingNeurons.length / neurons.length,
            frequency: this.estimateOscillationFrequency(oscillatingNeurons)
        };
    }

    calculateAutocorrelation(data, maxLag) {
        const n = data.length;
        const mean = data.reduce((a, b) => a + b) / n;
        const variance = data.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
        
        const acf = new Array(maxLag + 1).fill(0);
        for (let lag = 0; lag <= maxLag; lag++) {
            let sum = 0;
            for (let i = 0; i < n - lag; i++) {
                sum += (data[i] - mean) * (data[i + lag] - mean);
            }
            acf[lag] = variance > 0 ? sum / ((n - lag) * variance) : 0;
        }
        
        return acf;
    }

    estimateOscillationFrequency(oscillatingNeurons) {
        if (oscillatingNeurons.length === 0) return 0;
        
        // Average time between spikes
        const intervals = [];
        for (const neuron of oscillatingNeurons) {
            if (neuron.activityHistory.length >= 2) {
                for (let i = 1; i < neuron.activityHistory.length; i++) {
                    const interval = neuron.activityHistory[i].timestamp - 
                                   neuron.activityHistory[i-1].timestamp;
                    if (interval > 10) { // Ignore very short intervals
                        intervals.push(interval);
                    }
                }
            }
        }
        
        if (intervals.length === 0) return 0;
        
        const avgInterval = intervals.reduce((a, b) => a + b) / intervals.length;
        return 1000 / avgInterval; // Convert to Hz
    }

    detectBursts() {
        // Analyze spike history for burst patterns
        const spikeHistory = this.state.spikeHistory;
        if (spikeHistory.length < 10) return { count: 0, rate: 0 };
        
        let burstCount = 0;
        let inBurst = false;
        let burstStart = 0;
        
        for (let i = 1; i < spikeHistory.length; i++) {
            const interval = spikeHistory[i].timestamp - spikeHistory[i-1].timestamp;
            
            if (!inBurst && interval < 50) { // Start of burst
                inBurst = true;
                burstStart = spikeHistory[i-1].timestamp;
            } else if (inBurst && interval > 100) { // End of burst
                inBurst = false;
                burstCount++;
            }
        }
        
        if (inBurst) burstCount++; // Count ongoing burst
        
        const totalTime = spikeHistory.length > 0 ? 
            spikeHistory[spikeHistory.length - 1].timestamp - spikeHistory[0].timestamp : 0;
        
        return {
            count: burstCount,
            rate: totalTime > 0 ? burstCount / (totalTime / 1000) : 0
        };
    }

    analyzeSynchronization(neurons) {
        const activeNeurons = neurons.filter(n => n.active);
        if (activeNeurons.length < 2) return 0;
        
        // Measure synchronization using potential correlation
        let totalCorrelation = 0;
        let pairs = 0;
        
        for (let i = 0; i < activeNeurons.length; i++) {
            for (let j = i + 1; j < activeNeurons.length; j++) {
                const pot1 = activeNeurons[i].potential;
                const pot2 = activeNeurons[j].potential;
                
                const correlation = 1 - Math.abs(pot1 - pot2) / 2;
                totalCorrelation += correlation;
                pairs++;
            }
        }
        
        return pairs > 0 ? totalCorrelation / pairs : 0;
    }

    calculateInformationFlow(networkState) {
        const { neurons, connections } = networkState;
        
        // Simple measure of information flow based on connection weights and activity
        let totalFlow = 0;
        
        for (const connection of connections) {
            const source = neurons.find(n => n.id === connection.source);
            const target = neurons.find(n => n.id === connection.target);
            
            if (source && target) {
                const flow = Math.abs(connection.weight) * 
                           Math.abs(source.potential) * 
                           connection.efficacy;
                totalFlow += flow;
            }
        }
        
        // Normalize by number of connections
        return connections.length > 0 ? totalFlow / connections.length : 0;
    }

    identifyClusters(networkState) {
        const { neurons } = networkState;
        const visited = new Set();
        const clusters = [];
        
        for (const neuron of neurons) {
            if (!visited.has(neuron.id)) {
                const cluster = this.dfsCluster(neuron, networkState, visited);
                if (cluster.length > 1) { // Ignore single neurons
                    clusters.push(cluster);
                }
            }
        }
        
        return clusters.map(cluster => ({
            size: cluster.length,
            neurons: cluster,
            activity: this.calculateClusterActivity(cluster, networkState)
        }));
    }

    dfsCluster(startNeuron, networkState, visited) {
        const stack = [startNeuron];
        const cluster = [];
        
        while (stack.length > 0) {
            const neuron = stack.pop();
            
            if (visited.has(neuron.id)) continue;
            visited.add(neuron.id);
            cluster.push(neuron.id);
            
            for (const neighborId of neuron.connections) {
                const neighbor = networkState.neurons.find(n => n.id === neighborId);
                if (neighbor && !visited.has(neighbor.id)) {
                    stack.push(neighbor);
                }
            }
        }
        
        return cluster;
    }

    calculateClusterActivity(cluster, networkState) {
        const neurons = networkState.neurons.filter(n => cluster.includes(n.id));
        if (neurons.length === 0) return 0;
        
        const totalPotential = neurons.reduce((sum, n) => sum + Math.abs(n.potential), 0);
        const activeCount = neurons.filter(n => n.active).length;
        
        return {
            avgPotential: totalPotential / neurons.length,
            activeRatio: activeCount / neurons.length,
            synchrony: this.analyzeSynchronization(neurons)
        };
    }

    compressNeuronData(neurons) {
        // Simple compression for transmission/storage
        return neurons.map(n => ({
            i: n.id.substr(7), // Remove 'neuron_' prefix
            t: n.type[0], // First letter of type
            p: [Math.round(n.position.x * 100), Math.round(n.position.y * 100)],
            v: Math.round(n.potential * 100) / 100,
            a: n.active ? 1 : 0,
            s: n.spikeCount
        }));
    }

    compressConnectionData(connections) {
        return connections.map(c => ({
            s: c.source.substr(7),
            t: c.target.substr(7),
            w: Math.round(c.weight * 100) / 100,
            e: Math.round(c.efficacy * 100) / 100,
            a: c.active ? 1 : 0
        }));
    }

    storePatternMemory(pattern, timestamp) {
        const key = `pattern_${pattern.properties.complexity.toFixed(2)}_${timestamp}`;
        this.state.patternMemory.set(key, {
            pattern,
            timestamp,
            accessCount: 0,
            similarity: this.calculatePatternSimilarity(pattern)
        });
        
        // Limit memory size
        if (this.state.patternMemory.size > 100) {
            const oldestKey = Array.from(this.state.patternMemory.entries())
                .sort((a, b) => a[1].timestamp - b[1].timestamp)[0][0];
            this.state.patternMemory.delete(oldestKey);
        }
    }

    calculatePatternSimilarity(pattern) {
        // Compare with previous patterns
        let maxSimilarity = 0;
        
        for (const [key, memory] of this.state.patternMemory) {
            const similarity = this.comparePatterns(pattern, memory.pattern);
            maxSimilarity = Math.max(maxSimilarity, similarity);
        }
        
        return maxSimilarity;
    }

    comparePatterns(pattern1, pattern2) {
        // Simple pattern comparison
        const props1 = pattern1.properties;
        const props2 = pattern2.properties;
        
        const differences = [
            Math.abs(props1.complexity - props2.complexity),
            Math.abs(props1.connectivity - props2.connectivity),
            Math.abs(props1.synchrony - props2.synchrony),
            Math.abs(props1.plasticity - props2.plasticity)
        ];
        
        const avgDifference = differences.reduce((a, b) => a + b) / differences.length;
        return 1 - avgDifference;
    }

    storeActivityHistory(timestamp) {
        const snapshot = {
            timestamp,
            activeNeurons: Array.from(this.state.neurons.values()).filter(n => n.state.active).length,
            totalSpikes: Array.from(this.state.neurons.values()).reduce((sum, n) => sum + n.metadata.spikeCount, 0),
            avgPotential: Array.from(this.state.neurons.values()).reduce((sum, n) => sum + Math.abs(n.potential), 0) / this.state.neurons.size,
            learningEpoch: this.state.learningState.epoch
        };
        
        this.state.activityHistory.push(snapshot);
        
        if (this.state.activityHistory.length > 1000) {
            this.state.activityHistory.shift();
        }
    }

    updateLearningState(pattern, timestamp) {
        this.state.learningState.error = 1 - pattern.properties.stability;
        this.state.learningState.plasticity *= 0.999; // Slow decay
        this.state.learningState.plasticity = Math.max(0.01, this.state.learningState.plasticity);
        
        // Adjust stability based on pattern properties
        const stabilityChange = (pattern.properties.stability - 0.5) * 0.01;
        this.state.learningState.stability += stabilityChange;
        this.state.learningState.stability = Math.max(0.1, Math.min(0.9, this.state.learningState.stability));
    }

    getDiagnostics() {
        return {
            network: {
                neurons: this.state.neurons.size,
                connections: this.state.connections.size,
                activeNeurons: Array.from(this.state.neurons.values()).filter(n => n.state.active).length,
                patternMemory: this.state.patternMemory.size
            },
            activity: {
                spikeHistory: this.state.spikeHistory.length,
                activityHistory: this.state.activityHistory.length,
                recentSpikes: this.state.spikeHistory.slice(-10).length
            },
            learning: {
                ...this.state.learningState,
                rules: Object.keys(this.learningRules)
            },
            performance: {
                averageActivation: this.calculateAverageActivation(),
                connectionEfficiency: this.calculateConnectionEfficiency(),
                patternDiversity: this.calculatePatternDiversity()
            }
        };
    }

    calculateAverageActivation() {
        const total = Array.from(this.state.neurons.values())
            .reduce((sum, n) => sum + Math.abs(n.potential), 0);
        return total / this.state.neurons.size;
    }

    calculateConnectionEfficiency() {
        const total = Array.from(this.state.connections.values())
            .reduce((sum, c) => sum + Math.abs(c.weight), 0);
        return this.state.connections.size > 0 ? total / this.state.connections.size : 0;
    }

    calculatePatternDiversity() {
        if (this.state.patternMemory.size < 2) return 0;
        
        const patterns = Array.from(this.state.patternMemory.values());
        let totalSimilarity = 0;
        let comparisons = 0;
        
        for (let i = 0; i < patterns.length; i++) {
            for (let j = i + 1; j < patterns.length; j++) {
                totalSimilarity += patterns[i].similarity || 0;
                comparisons++;
            }
        }
        
        return comparisons > 0 ? 1 - (totalSimilarity / comparisons) : 1;
    }

    reset() {
        this.state = {
            neurons: new Map(),
            connections: new Map(),
            activityHistory: [],
            spikeHistory: [],
            patternMemory: new Map(),
            learningState: {
                epoch: 0,
                error: 0,
                plasticity: this.config.plasticity,
                stability: 0.8
            }
        };
        
        this.initializeNeurons();
        this.initializeConnections();
    }
}

export default NeuralLattices;