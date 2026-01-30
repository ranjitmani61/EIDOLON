// genesis-void/cognitive-engines/pattern-crystallization-orchestrator.js
// Pattern Crystallization Orchestrator - Stillness → Manifestation Pipeline
// Transforms biometric stillness into quantum pattern emergence

import { GPUAccelerationOrchestrator } from './gpu-acceleration-orchestrator.js';

export class PatternCrystallizationOrchestrator {
    constructor(config = {}) {
        this.version = '1.0.0';
        this.config = {
            stillnessThreshold: config.stillnessThreshold || 1200, // ms
            crystallizationSpeed: config.crystallizationSpeed || 0.5,
            patternComplexity: config.patternComplexity || 0.7,
            entropyThreshold: config.entropyThreshold || 0.3,
            quantumNoiseLevel: config.quantumNoiseLevel || 0.15,
            ...config
        };

        this.state = {
            isStill: false,
            stillnessDuration: 0,
            lastMovementTime: 0,
            crystallizationProgress: 0,
            activePatterns: [],
            emergingPatterns: [],
            dissolvingPatterns: []
        };

        this.gpuOrchestrator = new GPUAccelerationOrchestrator({
            preferredBackend: 'auto',
            batchSize: 64
        });

        this.biometricData = {
            cursorVelocity: 0,
            cursorAcceleration: 0,
            hesitationIndex: 0,
            attentionFocus: { x: 0, y: 0 },
            intentVector: { x: 0, y: 0, magnitude: 0 }
        };

        this.patternLibrary = {
            voronoi: this.generateVoronoiPattern.bind(this),
            quantum: this.generateQuantumPattern.bind(this),
            neural: this.generateNeuralLatticePattern.bind(this),
            fractal: this.generateFractalPattern.bind(this),
            crystalline: this.generateCrystallinePattern.bind(this),
            organic: this.generateOrganicPattern.bind(this)
        };

        this.crystallizationStages = [
            'nucleation',      // 0-20%: Pattern seeds emerge
            'growth',          // 20-60%: Patterns expand
            'stabilization',   // 60-90%: Patterns solidify
            'manifestation'    // 90-100%: Full realization
        ];
    }

    async initialize() {
        console.log('❄️ Initializing Pattern Crystallization Orchestrator v' + this.version);
        
        // Initialize GPU acceleration
        await this.gpuOrchestrator.initialize();
        
        // Start stillness monitoring
        this.startStillnessMonitoring();
        
        // Initialize pattern generation
        await this.initializePatternGeneration();
        
        // Start crystallization loop
        this.startCrystallizationLoop();
        
        console.log('❄️ Crystallization Orchestrator Active');
        
        return {
            version: this.version,
            config: this.config,
            gpu: this.gpuOrchestrator.getStatus()
        };
    }

    startStillnessMonitoring() {
        // Track mouse/touch movement
        let lastX = 0, lastY = 0, lastTime = performance.now();

        const updateBiometrics = (x, y) => {
            const now = performance.now();
            const dt = (now - lastTime) / 1000; // seconds
            
            if (dt > 0) {
                const dx = x - lastX;
                const dy = y - lastY;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                // Calculate velocity and acceleration
                const velocity = distance / dt;
                const acceleration = (velocity - this.biometricData.cursorVelocity) / dt;
                
                this.biometricData.cursorVelocity = velocity;
                this.biometricData.cursorAcceleration = acceleration;
                this.biometricData.attentionFocus = { x, y };
                
                // Update stillness state
                if (velocity < 10) { // pixels/second
                    if (!this.state.isStill) {
                        this.state.isStill = true;
                        this.state.lastMovementTime = now;
                        this.onStillnessBegin();
                    }
                    this.state.stillnessDuration = now - this.state.lastMovementTime;
                } else {
                    if (this.state.isStill) {
                        this.onStillnessEnd();
                    }
                    this.state.isStill = false;
                    this.state.stillnessDuration = 0;
                    this.state.lastMovementTime = now;
                }
            }
            
            lastX = x;
            lastY = y;
            lastTime = now;
        };

        document.addEventListener('mousemove', (e) => {
            updateBiometrics(e.clientX, e.clientY);
        });

        document.addEventListener('touchmove', (e) => {
            if (e.touches.length > 0) {
                const touch = e.touches[0];
                updateBiometrics(touch.clientX, touch.clientY);
            }
        });

        // Keyboard activity also breaks stillness
        document.addEventListener('keydown', () => {
            if (this.state.isStill) {
                this.onStillnessEnd();
            }
            this.state.isStill = false;
            this.state.stillnessDuration = 0;
            this.state.lastMovementTime = performance.now();
        });
    }

    onStillnessBegin() {
        console.log('🧘 Stillness detected - beginning crystallization');
        this.state.crystallizationProgress = 0;
        
        // Emit event for other systems
        this.emit('stillness:begin', {
            time: performance.now(),
            focus: this.biometricData.attentionFocus
        });
    }

    onStillnessEnd() {
        console.log('🌊 Movement detected - dissolving patterns');
        
        // Move active patterns to dissolving
        this.state.dissolvingPatterns = [...this.state.activePatterns];
        this.state.activePatterns = [];
        this.state.crystallizationProgress = 0;
        
        this.emit('stillness:end', {
            time: performance.now(),
            duration: this.state.stillnessDuration
        });
    }

    async initializePatternGeneration() {
        // Pre-generate base noise fields using GPU
        this.baseNoiseField = await this.generateBaseNoiseField();
        
        // Pre-compile pattern generators
        for (const [name, generator] of Object.entries(this.patternLibrary)) {
            // Warm up each generator
            await generator({ x: 0.5, y: 0.5, t: 0, intensity: 0.5 });
        }
        
        console.log('✓ Pattern generators initialized');
    }

    async generateBaseNoiseField() {
        // Generate Perlin/Simplex noise field on GPU
        const size = 512;
        const noiseData = new Float32Array(size * size);
        
        // Use GPU for noise generation
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const idx = y * size + x;
                // Simplified Perlin noise (would use GPU compute shader in production)
                noiseData[idx] = this.perlinNoise(x / 64, y / 64);
            }
        }
        
        return noiseData;
    }

    perlinNoise(x, y) {
        // Simplified Perlin noise implementation
        const xi = Math.floor(x) & 255;
        const yi = Math.floor(y) & 255;
        const xf = x - Math.floor(x);
        const yf = y - Math.floor(y);
        
        const u = this.fade(xf);
        const v = this.fade(yf);
        
        // Hash coordinates of 4 corners
        const aa = this.hash(xi, yi);
        const ab = this.hash(xi, yi + 1);
        const ba = this.hash(xi + 1, yi);
        const bb = this.hash(xi + 1, yi + 1);
        
        // Interpolate
        const x1 = this.lerp(aa, ba, u);
        const x2 = this.lerp(ab, bb, u);
        return this.lerp(x1, x2, v);
    }

    fade(t) {
        return t * t * t * (t * (t * 6 - 15) + 10);
    }

    lerp(a, b, t) {
        return a + t * (b - a);
    }

    hash(x, y) {
        // Simple hash function
        return ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) / 2;
    }

    startCrystallizationLoop() {
        // 60 FPS update loop
        const update = () => {
            if (this.state.isStill && this.state.stillnessDuration >= this.config.stillnessThreshold) {
                this.updateCrystallization();
            }
            
            // Update dissolving patterns
            this.updateDissolvingPatterns();
            
            requestAnimationFrame(update);
        };
        
        requestAnimationFrame(update);
    }

    updateCrystallization() {
        const dt = 1 / 60; // Frame delta time
        const progress = Math.min(
            this.state.crystallizationProgress + (this.config.crystallizationSpeed * dt),
            1.0
        );
        
        this.state.crystallizationProgress = progress;
        
        // Determine current stage
        const stage = this.getCurrentStage(progress);
        
        // Generate patterns based on stage
        if (progress < 0.2) {
            this.nucleatePatterns();
        } else if (progress < 0.6) {
            this.growPatterns();
        } else if (progress < 0.9) {
            this.stabilizePatterns();
        } else {
            this.manifestPatterns();
        }
        
        // Emit progress event
        this.emit('crystallization:progress', {
            progress,
            stage,
            patterns: this.state.activePatterns.length
        });
    }

    getCurrentStage(progress) {
        if (progress < 0.2) return 'nucleation';
        if (progress < 0.6) return 'growth';
        if (progress < 0.9) return 'stabilization';
        return 'manifestation';
    }

    nucleatePatterns() {
        // Create seed patterns at attention focus
        const { x, y } = this.biometricData.attentionFocus;
        const screenX = x / window.innerWidth;
        const screenY = y / window.innerHeight;
        
        // Randomly select pattern type based on biometrics
        const patternTypes = Object.keys(this.patternLibrary);
        const selectedType = patternTypes[Math.floor(Math.random() * patternTypes.length)];
        
        // Create new emerging pattern
        if (this.state.emergingPatterns.length < 3) {
            const pattern = {
                id: Date.now() + Math.random(),
                type: selectedType,
                center: { x: screenX, y: screenY },
                intensity: this.state.crystallizationProgress,
                radius: 0.05,
                age: 0
            };
            
            this.state.emergingPatterns.push(pattern);
        }
    }

    growPatterns() {
        // Expand emerging patterns
        this.state.emergingPatterns.forEach(pattern => {
            pattern.radius += 0.01;
            pattern.intensity = this.state.crystallizationProgress;
            pattern.age += 1 / 60;
            
            // Move to active patterns when sufficiently grown
            if (pattern.radius > 0.2 && !this.state.activePatterns.find(p => p.id === pattern.id)) {
                this.state.activePatterns.push(pattern);
            }
        });
    }

    stabilizePatterns() {
        // Solidify patterns, reduce noise
        this.state.activePatterns.forEach(pattern => {
            pattern.intensity = Math.min(pattern.intensity * 1.05, 1.0);
            pattern.noise = Math.max((pattern.noise || this.config.quantumNoiseLevel) * 0.95, 0.05);
        });
    }

    manifestPatterns() {
        // Full realization - patterns become stable and vivid
        this.state.activePatterns.forEach(pattern => {
            pattern.intensity = 1.0;
            pattern.stable = true;
        });
        
        // Can trigger secondary effects here
        if (this.state.crystallizationProgress >= 0.99 && this.state.activePatterns.length > 0) {
            this.emit('crystallization:complete', {
                patterns: this.state.activePatterns,
                duration: this.state.stillnessDuration
            });
        }
    }

    updateDissolvingPatterns() {
        // Fade out dissolving patterns
        this.state.dissolvingPatterns = this.state.dissolvingPatterns.filter(pattern => {
            pattern.intensity = Math.max(pattern.intensity - 0.02, 0);
            return pattern.intensity > 0;
        });
        
        // Also clean up emerging patterns if movement detected
        if (!this.state.isStill) {
            this.state.emergingPatterns = this.state.emergingPatterns.filter(pattern => {
                pattern.intensity = Math.max(pattern.intensity - 0.05, 0);
                return pattern.intensity > 0;
            });
        }
    }

    // Pattern Generators
    async generateVoronoiPattern(params) {
        const { x, y, t, intensity } = params;
        // Voronoi cell pattern
        return {
            type: 'voronoi',
            vertices: this.generateVoronoiCells(x, y, 20),
            color: [0.2, 0.6, 1.0, intensity],
            time: t
        };
    }

    generateVoronoiCells(cx, cy, numCells) {
        const cells = [];
        for (let i = 0; i < numCells; i++) {
            cells.push({
                x: cx + (Math.random() - 0.5) * 0.5,
                y: cy + (Math.random() - 0.5) * 0.5
            });
        }
        return cells;
    }

    async generateQuantumPattern(params) {
        const { x, y, t, intensity } = params;
        // Quantum interference pattern
        return {
            type: 'quantum',
            wavelength: 0.05,
            phase: t * 2 * Math.PI,
            center: { x, y },
            color: [0.8, 0.2, 1.0, intensity],
            noise: this.config.quantumNoiseLevel
        };
    }

    async generateNeuralLatticePattern(params) {
        const { x, y, t, intensity } = params;
        // Neural network-like lattice
        return {
            type: 'neural',
            nodes: this.generateLatticeNodes(x, y, 15),
            connections: this.generateLatticeConnections(15),
            color: [0.0, 1.0, 0.6, intensity],
            pulse: Math.sin(t * 3)
        };
    }

    generateLatticeNodes(cx, cy, numNodes) {
        const nodes = [];
        const radius = 0.3;
        for (let i = 0; i < numNodes; i++) {
            const angle = (i / numNodes) * Math.PI * 2;
            nodes.push({
                x: cx + Math.cos(angle) * radius,
                y: cy + Math.sin(angle) * radius
            });
        }
        return nodes;
    }

    generateLatticeConnections(numNodes) {
        const connections = [];
        for (let i = 0; i < numNodes; i++) {
            for (let j = i + 1; j < numNodes; j++) {
                if (Math.random() > 0.7) {
                    connections.push([i, j]);
                }
            }
        }
        return connections;
    }

    async generateFractalPattern(params) {
        const { x, y, t, intensity } = params;
        return {
            type: 'fractal',
            center: { x, y },
            iterations: 5,
            scale: 1.0 + Math.sin(t) * 0.2,
            color: [1.0, 0.5, 0.0, intensity]
        };
    }

    async generateCrystallinePattern(params) {
        const { x, y, t, intensity } = params;
        return {
            type: 'crystalline',
            center: { x, y },
            symmetry: 6,
            growth: intensity,
            color: [0.5, 0.8, 1.0, intensity]
        };
    }

    async generateOrganicPattern(params) {
        const { x, y, t, intensity } = params;
        return {
            type: 'organic',
            center: { x, y },
            flow: { x: Math.sin(t * 0.5), y: Math.cos(t * 0.5) },
            turbulence: 0.3,
            color: [0.2, 1.0, 0.3, intensity]
        };
    }

    // Get current patterns for rendering
    getAllPatterns() {
        return {
            active: this.state.activePatterns,
            emerging: this.state.emergingPatterns,
            dissolving: this.state.dissolvingPatterns,
            progress: this.state.crystallizationProgress,
            stage: this.getCurrentStage(this.state.crystallizationProgress)
        };
    }

    getStatus() {
        return {
            isStill: this.state.isStill,
            stillnessDuration: this.state.stillnessDuration,
            crystallizationProgress: (this.state.crystallizationProgress * 100).toFixed(1) + '%',
            stage: this.getCurrentStage(this.state.crystallizationProgress),
            activePatterns: this.state.activePatterns.length,
            emergingPatterns: this.state.emergingPatterns.length,
            gpu: this.gpuOrchestrator.getStatus()
        };
    }

    // Simple event emitter
    emit(event, data) {
        const customEvent = new CustomEvent(`eidolon:${event}`, { detail: data });
        document.dispatchEvent(customEvent);
    }

    destroy() {
        this.gpuOrchestrator.destroy();
        console.log('❄️ Crystallization Orchestrator destroyed');
    }
}
