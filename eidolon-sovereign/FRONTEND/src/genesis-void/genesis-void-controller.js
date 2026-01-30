// genesis-void/genesis-void-controller.js
// GENESIS VOID - Master Controller
// Orchestrates the complete cognitive symbiosis system
// "Be still. The page is listening."

import { GhostTrackingCore } from './cognitive-engines/neuro-tracker/ghost-tracking-core.js';
import { HesitationAlgorithm } from './cognitive-engines/neuro-tracker/hesitation-algorithm.js';
import { GPUAccelerationOrchestrator } from './cognitive-engines/gpu-acceleration-orchestrator.js';
import { PatternCrystallizationOrchestrator } from './cognitive-engines/pattern-crystallization-orchestrator.js';
import { initializeWebSocket } from '../utils/websocket-client.js';

export class GenesisVoidController {
    constructor(config = {}) {
        this.version = '2.1.0';
        this.config = {
            enableGhostTracking: config.enableGhostTracking !== false,
            enableHesitation: config.enableHesitation !== false,
            enableGPUAcceleration: config.enableGPUAcceleration !== false,
            enableCrystallization: config.enableCrystallization !== false,
            enableBiometricEncryption: config.enableBiometricEncryption !== false,
            voidColor: config.voidColor || '#FFFFFF',
            transitionDuration: config.transitionDuration || 2000,
            ...config
        };

        this.state = {
            initialized: false,
            phase: 'void', // 'void', 'listening', 'crystallizing', 'manifested'
            ready: false,
            biometricsActive: false,
            patternsActive: false
        };

        // Core engines
        this.ghostTracker = null;
        this.hesitationEngine = null;
        this.gpuOrchestrator = null;
        this.crystallizationEngine = null;

        // Biometric state
        this.biometrics = {
            cursorPosition: { x: 0, y: 0 },
            cursorVelocity: 0,
            cursorAcceleration: 0,
            hesitationIndex: 0,
            stillnessDuration: 0,
            intentVector: { x: 0, y: 0, magnitude: 0 },
            attentionFocus: { x: 0, y: 0 },
            cognitiveLoad: 0
        };

        // Event listeners
        this.eventListeners = new Map();
    }

    async initialize() {
        console.log('🌌 GENESIS VOID INITIALIZING v' + this.version);
        console.log('🌌 "I command you to build what doesn\'t exist"');
        
        try {
            // Phase 1: Initialize void canvas
            await this.initializeVoidCanvas();
            
            // Phase 2: Initialize cognitive engines
            await this.initializeCognitiveEngines();
            
            // Phase 3: Connect biometric streams
            await this.connectBiometricStreams();
            
            // Phase 4: Start listening loop
            this.startListeningLoop();
            
            // Phase 5: Display entry message
            this.displayEntryMessage();
            
            this.state.initialized = true;
            this.state.ready = true;
            
            console.log('🌌 GENESIS VOID MANIFESTED');
            console.log('🌌 Status:', this.getStatus());
            
            this.emit('genesis:ready', { version: this.version });
            
            return {
                success: true,
                version: this.version,
                status: this.getStatus()
            };
            
        } catch (error) {
            console.error('❌ Genesis Void initialization failed:', error);
            this.emit('genesis:error', { error: error.message });
            throw error;
        }
    }

    async initializeVoidCanvas() {
        console.log('  → Initializing void canvas...');
        
        // Create or get canvas element
        let canvas = document.getElementById('genesis-void-canvas');
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.id = 'genesis-void-canvas';
            canvas.style.position = 'fixed';
            canvas.style.top = '0';
            canvas.style.left = '0';
            canvas.style.width = '100vw';
            canvas.style.height = '100vh';
            canvas.style.zIndex = '1000';
            canvas.style.backgroundColor = this.config.voidColor;
            canvas.style.cursor = 'none'; // Hide cursor for full telepathic immersion
            document.body.appendChild(canvas);
        }
        
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d', { alpha: false });
        
        // Set canvas resolution
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
        
        console.log('  ✓ Void canvas ready');
    }

    resizeCanvas() {
        this.canvas.width = window.innerWidth * window.devicePixelRatio;
        this.canvas.height = window.innerHeight * window.devicePixelRatio;
        this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    }

    async initializeCognitiveEngines() {
        console.log('  → Initializing cognitive engines...');
        
        // Initialize in parallel
        const initPromises = [];
        
        if (this.config.enableGPUAcceleration) {
            this.gpuOrchestrator = new GPUAccelerationOrchestrator({
                preferredBackend: 'auto',
                batchSize: 32
            });
            initPromises.push(this.gpuOrchestrator.initialize());
        }
        
        if (this.config.enableCrystallization) {
            this.crystallizationEngine = new PatternCrystallizationOrchestrator({
                stillnessThreshold: 1200,
                crystallizationSpeed: 0.5,
                patternComplexity: 0.7
            });
            initPromises.push(this.crystallizationEngine.initialize());
        }
        
        if (this.config.enableGhostTracking) {
            this.ghostTracker = new GhostTrackingCore();
            initPromises.push(this.ghostTracker.initializeQuantumTracking());
        }
        
        if (this.config.enableHesitation) {
            this.hesitationEngine = new HesitationAlgorithm();
            // Hesitation engine initializes synchronously
        }
        
        await Promise.all(initPromises);
        
        console.log('  ✓ Cognitive engines active');
    }

    async connectBiometricStreams() {
        console.log('  → Connecting biometric streams...');
        
        // Initialize WebSocket connection to backend
        try {
            this.wsClient = initializeWebSocket(
                import.meta.env.VITE_WS_URL || 'ws://localhost:8001',
                localStorage.getItem('auth_token')
            );
            
            await this.wsClient.connect();
            
            // Subscribe to real-time cognitive analysis
            this.wsClient.subscribeToCognitiveState((state) => {
                this.onCognitiveStateUpdate(state);
            });
            
            // Subscribe to pattern detection
            this.wsClient.subscribeToPatterns((pattern) => {
                this.onPatternDetected(pattern);
            });
            
            console.log('  ✓ WebSocket connected to neural processor');
            
        } catch (error) {
            console.warn('  ⚠ WebSocket connection failed, continuing in offline mode:', error);
        }
        
        // Listen to crystallization events
        if (this.crystallizationEngine) {
            document.addEventListener('eidolon:stillness:begin', (e) => {
                this.onStillnessBegin(e.detail);
            });
            
            document.addEventListener('eidolon:stillness:end', (e) => {
                this.onStillnessEnd(e.detail);
            });
            
            document.addEventListener('eidolon:crystallization:progress', (e) => {
                this.onCrystallizationProgress(e.detail);
            });
            
            document.addEventListener('eidolon:crystallization:complete', (e) => {
                this.onCrystallizationComplete(e.detail);
            });
        }
        
        // Connect to ghost tracker
        if (this.ghostTracker) {
            // Ghost tracker already has its own event listeners
            // We'll query its state in the render loop
        }
        
        this.state.biometricsActive = true;
        console.log('  ✓ Biometric streams connected');
    }

    startListeningLoop() {
        console.log('  → Starting listening loop...');
        
        // Main render loop at 60 FPS
        const render = () => {
            if (!this.state.ready) return;
            
            // Update biometric state
            this.updateBiometricState();
            
            // Render void
            this.renderVoid();
            
            // Render patterns if active
            if (this.state.patternsActive) {
                this.renderPatterns();
            }
            
            requestAnimationFrame(render);
        };
        
        requestAnimationFrame(render);
        this.state.phase = 'listening';
        
        console.log('  ✓ Listening loop active');
    }

    updateBiometricState() {
        // Aggregate biometric data from all engines
        if (this.crystallizationEngine) {
            const crystalData = this.crystallizationEngine.biometricData;
            this.biometrics.cursorVelocity = crystalData.cursorVelocity;
            this.biometrics.cursorAcceleration = crystalData.cursorAcceleration;
            this.biometrics.attentionFocus = crystalData.attentionFocus;
            this.biometrics.stillnessDuration = this.crystallizationEngine.state.stillnessDuration;
        }
        
        if (this.hesitationEngine) {
            this.biometrics.hesitationIndex = this.hesitationEngine.cognitiveFriction || 0;
        }
        
        // Calculate cognitive load (0-1)
        this.biometrics.cognitiveLoad = Math.min(
            (this.biometrics.hesitationIndex * 0.3 + 
             this.biometrics.cursorVelocity / 1000 * 0.3 +
             (this.biometrics.stillnessDuration > 1000 ? 0.4 : 0)),
            1.0
        );
    }

    renderVoid() {
        const { width, height } = this.canvas;
        const w = width / window.devicePixelRatio;
        const h = height / window.devicePixelRatio;
        
        // Clear with void color
        this.ctx.fillStyle = this.config.voidColor;
        this.ctx.fillRect(0, 0, w, h);
        
        // Subtle ambient glow based on biometric activity
        if (this.biometrics.cognitiveLoad > 0.1) {
            const gradient = this.ctx.createRadialGradient(
                this.biometrics.attentionFocus.x,
                this.biometrics.attentionFocus.y,
                0,
                this.biometrics.attentionFocus.x,
                this.biometrics.attentionFocus.y,
                300
            );
            
            const alpha = this.biometrics.cognitiveLoad * 0.05;
            gradient.addColorStop(0, `rgba(200, 220, 255, ${alpha})`);
            gradient.addColorStop(1, 'rgba(200, 220, 255, 0)');
            
            this.ctx.fillStyle = gradient;
            this.ctx.fillRect(0, 0, w, h);
        }
    }

    renderPatterns() {
        if (!this.crystallizationEngine) return;
        
        const patterns = this.crystallizationEngine.getAllPatterns();
        const { width, height } = this.canvas;
        const w = width / window.devicePixelRatio;
        const h = height / window.devicePixelRatio;
        
        // Render emerging patterns
        patterns.emerging.forEach(pattern => {
            this.renderPattern(pattern, w, h);
        });
        
        // Render active patterns
        patterns.active.forEach(pattern => {
            this.renderPattern(pattern, w, h);
        });
        
        // Render dissolving patterns
        patterns.dissolving.forEach(pattern => {
            this.renderPattern(pattern, w, h);
        });
    }

    renderPattern(pattern, w, h) {
        const ctx = this.ctx;
        const x = pattern.center.x * w;
        const y = pattern.center.y * h;
        const radius = pattern.radius * Math.min(w, h);
        
        ctx.save();
        
        // Render based on pattern type
        switch (pattern.type) {
            case 'quantum':
                this.renderQuantumPattern(pattern, x, y, radius);
                break;
            case 'voronoi':
                this.renderVoronoiPattern(pattern, x, y, radius);
                break;
            case 'neural':
                this.renderNeuralPattern(pattern, x, y, radius);
                break;
            case 'fractal':
                this.renderFractalPattern(pattern, x, y, radius);
                break;
            case 'crystalline':
                this.renderCrystallinePattern(pattern, x, y, radius);
                break;
            case 'organic':
                this.renderOrganicPattern(pattern, x, y, radius);
                break;
            default:
                this.renderDefaultPattern(pattern, x, y, radius);
        }
        
        ctx.restore();
    }

    renderQuantumPattern(pattern, x, y, radius) {
        const ctx = this.ctx;
        
        // Quantum interference circles
        for (let i = 1; i <= 5; i++) {
            ctx.beginPath();
            ctx.arc(x, y, radius * i / 5, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(128, 64, 255, ${pattern.intensity * (1 - i / 6)})`;
            ctx.lineWidth = 2;
            ctx.stroke();
        }
    }

    renderVoronoiPattern(pattern, x, y, radius) {
        const ctx = this.ctx;
        
        // Simplified Voronoi visualization
        const points = 8;
        for (let i = 0; i < points; i++) {
            const angle = (i / points) * Math.PI * 2;
            const px = x + Math.cos(angle) * radius * 0.7;
            const py = y + Math.sin(angle) * radius * 0.7;
            
            ctx.beginPath();
            ctx.arc(px, py, 3, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(64, 180, 255, ${pattern.intensity})`;
            ctx.fill();
            
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(px, py);
            ctx.strokeStyle = `rgba(64, 180, 255, ${pattern.intensity * 0.3})`;
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    }

    renderNeuralPattern(pattern, x, y, radius) {
        const ctx = this.ctx;
        
        // Neural lattice
        const nodes = 6;
        const nodePositions = [];
        
        for (let i = 0; i < nodes; i++) {
            const angle = (i / nodes) * Math.PI * 2;
            const px = x + Math.cos(angle) * radius;
            const py = y + Math.sin(angle) * radius;
            nodePositions.push({ x: px, y: py });
            
            ctx.beginPath();
            ctx.arc(px, py, 4, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(0, 255, 180, ${pattern.intensity})`;
            ctx.fill();
        }
        
        // Connections
        for (let i = 0; i < nodes; i++) {
            for (let j = i + 1; j < nodes; j++) {
                if (Math.random() > 0.5) {
                    ctx.beginPath();
                    ctx.moveTo(nodePositions[i].x, nodePositions[i].y);
                    ctx.lineTo(nodePositions[j].x, nodePositions[j].y);
                    ctx.strokeStyle = `rgba(0, 255, 180, ${pattern.intensity * 0.2})`;
                    ctx.lineWidth = 1;
                    ctx.stroke();
                }
            }
        }
    }

    renderFractalPattern(pattern, x, y, radius) {
        const ctx = this.ctx;
        
        // Simple fractal tree
        const drawBranch = (x1, y1, angle, depth, len) => {
            if (depth === 0) return;
            
            const x2 = x1 + Math.cos(angle) * len;
            const y2 = y1 + Math.sin(angle) * len;
            
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.strokeStyle = `rgba(255, 140, 0, ${pattern.intensity * depth / 5})`;
            ctx.lineWidth = depth / 2;
            ctx.stroke();
            
            drawBranch(x2, y2, angle - 0.5, depth - 1, len * 0.7);
            drawBranch(x2, y2, angle + 0.5, depth - 1, len * 0.7);
        };
        
        drawBranch(x, y, -Math.PI / 2, 5, radius / 3);
    }

    renderCrystallinePattern(pattern, x, y, radius) {
        const ctx = this.ctx;
        
        // Hexagonal crystal
        const sides = 6;
        ctx.beginPath();
        
        for (let i = 0; i <= sides; i++) {
            const angle = (i / sides) * Math.PI * 2;
            const px = x + Math.cos(angle) * radius;
            const py = y + Math.sin(angle) * radius;
            
            if (i === 0) {
                ctx.moveTo(px, py);
            } else {
                ctx.lineTo(px, py);
            }
        }
        
        ctx.strokeStyle = `rgba(128, 200, 255, ${pattern.intensity})`;
        ctx.lineWidth = 2;
        ctx.stroke();
        
        ctx.fillStyle = `rgba(128, 200, 255, ${pattern.intensity * 0.1})`;
        ctx.fill();
    }

    renderOrganicPattern(pattern, x, y, radius) {
        const ctx = this.ctx;
        
        // Organic blob using bezier curves
        ctx.beginPath();
        const points = 8;
        
        for (let i = 0; i <= points; i++) {
            const angle = (i / points) * Math.PI * 2;
            const r = radius * (1 + Math.sin(angle * 3 + pattern.age * 2) * 0.3);
            const px = x + Math.cos(angle) * r;
            const py = y + Math.sin(angle) * r;
            
            if (i === 0) {
                ctx.moveTo(px, py);
            } else {
                ctx.lineTo(px, py);
            }
        }
        
        ctx.closePath();
        ctx.strokeStyle = `rgba(64, 255, 100, ${pattern.intensity})`;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = `rgba(64, 255, 100, ${pattern.intensity * 0.1})`;
        ctx.fill();
    }

    renderDefaultPattern(pattern, x, y, radius) {
        const ctx = this.ctx;
        
        // Default circular pattern
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(200, 200, 255, ${pattern.intensity})`;
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    displayEntryMessage() {
        // Display "Be still. The page is listening." message
        const messageElement = document.createElement('div');
        messageElement.id = 'genesis-entry-message';
        messageElement.style.position = 'fixed';
        messageElement.style.top = '50%';
        messageElement.style.left = '50%';
        messageElement.style.transform = 'translate(-50%, -50%)';
        messageElement.style.color = '#888';
        messageElement.style.fontSize = '24px';
        messageElement.style.fontFamily = 'monospace';
        messageElement.style.textAlign = 'center';
        messageElement.style.zIndex = '1001';
        messageElement.style.opacity = '0';
        messageElement.style.transition = 'opacity 2s';
        messageElement.textContent = 'Be still. The page is listening.';
        
        document.body.appendChild(messageElement);
        
        // Fade in
        setTimeout(() => {
            messageElement.style.opacity = '1';
        }, 100);
        
        // Fade out after 5 seconds
        setTimeout(() => {
            messageElement.style.opacity = '0';
            setTimeout(() => {
                messageElement.remove();
            }, 2000);
        }, 5000);
    }

    onStillnessBegin(detail) {
        console.log('🧘 Stillness detected at', detail.time);
        this.state.phase = 'crystallizing';
        this.state.patternsActive = true;
        this.emit('void:stillness:begin', detail);
    }

    onStillnessEnd(detail) {
        console.log('🌊 Movement detected, duration:', detail.duration, 'ms');
        this.state.phase = 'listening';
        
        // Patterns will fade out naturally through dissolving state
        setTimeout(() => {
            if (this.state.phase === 'listening') {
                this.state.patternsActive = false;
            }
        }, 2000);
        
        this.emit('void:stillness:end', detail);
    }

    onCrystallizationProgress(detail) {
        this.emit('void:crystallization:progress', detail);
    }

    onCrystallizationComplete(detail) {
        console.log('❄️ Crystallization complete:', detail.patterns.length, 'patterns');
        this.state.phase = 'manifested';
        this.emit('void:crystallization:complete', detail);
        
        // Send to backend for analysis if connected
        if (this.wsClient && this.wsClient.isConnected()) {
            this.wsClient.detectPatterns({
                patterns: detail.patterns,
                stillnessDuration: detail.duration,
                timestamp: Date.now()
            }).catch(error => {
                console.warn('Failed to send patterns to backend:', error);
            });
        }
    }
    
    onCognitiveStateUpdate(state) {
        console.log('🧠 Cognitive state update:', state);
        this.biometrics.cognitiveLoad = state.cognitive_load || 0;
        this.emit('void:cognitive:update', state);
    }
    
    onPatternDetected(pattern) {
        console.log('🎨 Backend pattern detected:', pattern);
        this.emit('void:pattern:detected', pattern);
    }

    getStatus() {
        return {
            version: this.version,
            initialized: this.state.initialized,
            ready: this.state.ready,
            phase: this.state.phase,
            biometrics: this.biometrics,
            engines: {
                ghostTracker: !!this.ghostTracker,
                hesitation: !!this.hesitationEngine,
                gpu: this.gpuOrchestrator?.getStatus(),
                crystallization: this.crystallizationEngine?.getStatus()
            }
        };
    }

    // Event system
    emit(event, data) {
        const customEvent = new CustomEvent(`genesis:${event}`, { detail: data });
        document.dispatchEvent(customEvent);
    }

    on(event, callback) {
        const fullEvent = `genesis:${event}`;
        document.addEventListener(fullEvent, callback);
        
        if (!this.eventListeners.has(fullEvent)) {
            this.eventListeners.set(fullEvent, []);
        }
        this.eventListeners.get(fullEvent).push(callback);
    }

    destroy() {
        console.log('🌌 Destroying Genesis Void...');
        
        // Disconnect WebSocket
        if (this.wsClient) {
            this.wsClient.disconnect();
        }
        
        // Cleanup engines
        this.gpuOrchestrator?.destroy();
        this.crystallizationEngine?.destroy();
        
        // Remove event listeners
        this.eventListeners.forEach((callbacks, event) => {
            callbacks.forEach(callback => {
                document.removeEventListener(event, callback);
            });
        });
        
        // Remove canvas
        this.canvas?.remove();
        
        console.log('🌌 Genesis Void destroyed');
    }
}

// Auto-initialize if configured
if (typeof window !== 'undefined') {
    window.GenesisVoidController = GenesisVoidController;
    
    // Expose for console debugging
    window.__EIDOLON__ = {
        version: '2.1.0',
        create: (config) => new GenesisVoidController(config)
    };
}
