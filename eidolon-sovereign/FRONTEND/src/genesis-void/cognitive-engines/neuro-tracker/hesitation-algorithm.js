// frontend/src/genesis-void/cognitive-engines/neuro-tracker/hesitation-algorithm.js
// Quantum Hesitation Engine: Milliseconds-scale uncertainty quantification

class HesitationAlgorithm {
    constructor() {
        this.version = '1.3.0';
        this.hesitationThreshold = 300; // ms
        this.uncertaintyThreshold = 0.7;
        this.microHesitationThreshold = 50; // ms
        
        this.hesitationPoints = new Map();
        this.uncertaintyField = new Map();
        this.decisionBoundaries = [];
        this.cognitiveFriction = 0;
        
        this.microHesitations = [];
        this.macroHesitations = [];
        this.hesitationPatterns = [];
        
        this.initializeHesitationEngine();
    }
    
    initializeHesitationEngine() {
        console.log('𓁹 Initializing Quantum Hesitation Engine');
        
        // Start hesitation monitoring
        this.startHesitationMonitoring();
        
        // Initialize uncertainty field
        this.initializeUncertaintyField();
        
        // Start pattern analysis
        this.startPatternAnalysis();
        
        console.log('𓁹 Hesitation Engine Active - Uncertainty quantification ready');
    }
    
    startHesitationMonitoring() {
        // Monitor cursor movement for hesitation patterns
        document.addEventListener('mousemove', (e) => this.analyzeMovement(e));
        document.addEventListener('mousedown', (e) => this.analyzeClick(e));
        document.addEventListener('mouseup', (e) => this.analyzeRelease(e));
        
        // Touch events for mobile
        document.addEventListener('touchstart', (e) => this.analyzeTouch(e));
        document.addEventListener('touchend', (e) => this.analyzeTouchEnd(e));
        
        // Keyboard hesitation
        document.addEventListener('keydown', (e) => this.analyzeKeyPress(e));
        document.addEventListener('keyup', (e) => this.analyzeKeyRelease(e));
    }
    
    analyzeMovement(event) {
        const position = {
            x: event.clientX,
            y: event.clientY,
            t: performance.now(),
            velocity: this.calculateVelocity(event),
            acceleration: this.calculateAcceleration(event)
        };
        
        // Check for hesitation (low velocity with position stability)
        const isHesitating = this.detectHesitation(position);
        
        if (isHesitating) {
            this.recordHesitation(position, 'movement');
            this.updateUncertaintyField(position);
            this.analyzeHesitationType(position);
        }
        
        // Update cognitive friction
        this.updateCognitiveFriction(position);
    }
    
    calculateVelocity(event) {
        // Calculate instantaneous velocity
        if (!this.lastPosition) {
            this.lastPosition = { x: event.clientX, y: event.clientY, t: performance.now() };
            return 0;
        }
        
        const dx = event.clientX - this.lastPosition.x;
        const dy = event.clientY - this.lastPosition.y;
        const dt = performance.now() - this.lastPosition.t;
        
        this.lastPosition = { x: event.clientX, y: event.clientY, t: performance.now() };
        
        return dt > 0 ? Math.sqrt(dx * dx + dy * dy) / dt : 0;
    }
    
    calculateAcceleration(event) {
        // Calculate instantaneous acceleration
        if (!this.lastVelocity) {
            this.lastVelocity = this.calculateVelocity(event);
            return 0;
        }
        
        const currentVelocity = this.calculateVelocity(event);
        const dt = performance.now() - (this.lastPosition?.t || performance.now());
        
        const acceleration = dt > 0 ? (currentVelocity - this.lastVelocity) / dt : 0;
        this.lastVelocity = currentVelocity;
        
        return acceleration;
    }
    
    detectHesitation(position) {
        // Detect hesitation based on velocity and acceleration patterns
        const velocity = position.velocity || 0;
        const acceleration = position.acceleration || 0;
        
        // Primary hesitation: very low velocity
        if (velocity < 0.1) {
            // Check if we're in a hesitation zone
            const zoneKey = this.getZoneKey(position.x, position.y);
            const zoneHistory = this.hesitationPoints.get(zoneKey);
            
            if (zoneHistory) {
                const dwellTime = position.t - zoneHistory.lastSeen;
                return dwellTime > this.microHesitationThreshold;
            }
            return true;
        }
        
        // Secondary hesitation: negative acceleration (deceleration) with low velocity
        if (acceleration < -0.1 && velocity < 1.0) {
            return true;
        }
        
        // Tertiary hesitation: oscillation pattern
        if (this.detectOscillation()) {
            return true;
        }
        
        return false;
    }
    
    getZoneKey(x, y, zoneSize = 10) {
        // Create zone key for spatial grouping
        const zoneX = Math.floor(x / zoneSize);
        const zoneY = Math.floor(y / zoneSize);
        return `${zoneX},${zoneY}`;
    }
    
    recordHesitation(position, type) {
        const zoneKey = this.getZoneKey(position.x, position.y);
        const now = performance.now();
        
        let zoneData = this.hesitationPoints.get(zoneKey);
        if (!zoneData) {
            zoneData = {
                x: position.x,
                y: position.y,
                firstSeen: now,
                lastSeen: now,
                duration: 0,
                intensity: 0,
                type: type,
                uncertainty: 0.5
            };
        } else {
            const dwellTime = now - zoneData.lastSeen;
            zoneData.duration += dwellTime;
            zoneData.intensity += dwellTime / 1000; // Intensity in seconds
            zoneData.lastSeen = now;
            
            // Update uncertainty based on hesitation duration
            zoneData.uncertainty = Math.min(1, zoneData.duration / 1000);
        }
        
        this.hesitationPoints.set(zoneKey, zoneData);
        
        // Classify hesitation duration
        if (zoneData.duration >= this.hesitationThreshold) {
            this.recordMacroHesitation(zoneData);
        } else if (zoneData.duration >= this.microHesitationThreshold) {
            this.recordMicroHesitation(zoneData);
        }
    }
    
    recordMicroHesitation(hesitation) {
        // Record micro-hesitation (50-300ms)
        const microHesitation = {
            ...hesitation,
            classification: 'micro',
            cognitiveLoad: this.estimateCognitiveLoad(hesitation),
            decisionComplexity: this.estimateDecisionComplexity(hesitation)
        };
        
        this.microHesitations.push(microHesitation);
        
        // Keep only recent micro-hesitations
        if (this.microHesitations.length > 100) {
            this.microHesitations.shift();
        }
        
        // Trigger micro-hesitation event
        this.onMicroHesitation(microHesitation);
    }
    
    recordMacroHesitation(hesitation) {
        // Record macro-hesitation (>300ms)
        const macroHesitation = {
            ...hesitation,
            classification: 'macro',
            cognitiveLoad: this.estimateCognitiveLoad(hesitation),
            decisionComplexity: this.estimateDecisionComplexity(hesitation),
            potentialDecisions: this.analyzePotentialDecisions(hesitation)
        };
        
        this.macroHesitations.push(macroHesitation);
        
        // Keep only recent macro-hesitations
        if (this.macroHesitations.length > 50) {
            this.macroHesitations.shift();
        }
        
        // Trigger macro-hesitation event
        this.onMacroHesitation(macroHesitation);
    }
    
    estimateCognitiveLoad(hesitation) {
        // Estimate cognitive load based on hesitation patterns
        let load = 0;
        
        // Duration contributes to load
        load += Math.min(1, hesitation.duration / 5000);
        
        // Recent hesitations in same area increase load
        const recentSameZone = this.macroHesitations.filter(h => 
            Math.abs(h.x - hesitation.x) < 50 && 
            Math.abs(h.y - hesitation.y) < 50 &&
            performance.now() - h.lastSeen < 10000
        );
        
        load += recentSameZone.length * 0.1;
        
        // Velocity before hesitation indicates urgency
        if (hesitation.velocityBefore) {
            load += Math.min(1, hesitation.velocityBefore / 10);
        }
        
        return Math.min(1, load);
    }
    
    estimateDecisionComplexity(hesitation) {
        // Estimate decision complexity based on hesitation context
        let complexity = 0;
        
        // Long hesitations suggest complex decisions
        complexity += Math.min(0.5, hesitation.duration / 2000);
        
        // Multiple potential paths increase complexity
        if (hesitation.potentialDecisions) {
            complexity += Math.min(0.3, hesitation.potentialDecisions.length / 10);
        }
        
        // Position relative to decision boundaries
        const boundaryProximity = this.calculateBoundaryProximity(hesitation.x, hesitation.y);
        complexity += boundaryProximity;
        
        return Math.min(1, complexity);
    }
    
    calculateBoundaryProximity(x, y) {
        // Calculate proximity to known decision boundaries
        if (this.decisionBoundaries.length === 0) return 0;
        
        let minDistance = Infinity;
        for (const boundary of this.decisionBoundaries) {
            const distance = this.pointToLineDistance(x, y, boundary);
            minDistance = Math.min(minDistance, distance);
        }
        
        // Inverse relationship: closer to boundary = higher proximity
        return Math.max(0, 1 - minDistance / 100);
    }
    
    pointToLineDistance(px, py, line) {
        // Calculate distance from point to line segment
        const [x1, y1, x2, y2] = line;
        
        const A = px - x1;
        const B = py - y1;
        const C = x2 - x1;
        const D = y2 - y1;
        
        const dot = A * C + B * D;
        const lenSq = C * C + D * D;
        let param = -1;
        
        if (lenSq !== 0) {
            param = dot / lenSq;
        }
        
        let xx, yy;
        
        if (param < 0) {
            xx = x1;
            yy = y1;
        } else if (param > 1) {
            xx = x2;
            yy = y2;
        } else {
            xx = x1 + param * C;
            yy = y1 + param * D;
        }
        
        const dx = px - xx;
        const dy = py - yy;
        
        return Math.sqrt(dx * dx + dy * dy);
    }
    
    analyzePotentialDecisions(hesitation) {
        // Analyze potential decisions at hesitation point
        const decisions = [];
        const directions = [
            { dx: 1, dy: 0, decision: 'move_right' },
            { dx: -1, dy: 0, decision: 'move_left' },
            { dx: 0, dy: 1, decision: 'move_down' },
            { dx: 0, dy: -1, decision: 'move_up' },
            { dx: 1, dy: 1, decision: 'move_down_right' },
            { dx: -1, dy: 1, decision: 'move_down_left' },
            { dx: 1, dy: -1, decision: 'move_up_right' },
            { dx: -1, dy: -1, decision: 'move_up_left' }
        ];
        
        for (const dir of directions) {
            const targetX = hesitation.x + dir.dx * 50;
            const targetY = hesitation.y + dir.dy * 50;
            
            // Check if target is within screen bounds
            if (targetX >= 0 && targetX <= window.innerWidth &&
                targetY >= 0 && targetY <= window.innerHeight) {
                
                const decision = {
                    direction: dir.decision,
                    target: { x: targetX, y: targetY },
                    confidence: this.calculateDecisionConfidence(hesitation, dir),
                    entropy: this.calculateDecisionEntropy(hesitation, dir)
                };
                
                decisions.push(decision);
            }
        }
        
        return decisions;
    }
    
    calculateDecisionConfidence(hesitation, direction) {
        // Calculate confidence for potential decision
        let confidence = 0.5;
        
        // Longer hesitations reduce confidence
        confidence -= Math.min(0.3, hesitation.duration / 3000);
        
        // Previous movement in same direction increases confidence
        if (this.lastMovementDirection === direction.decision) {
            confidence += 0.2;
        }
        
        // Screen edge proximity reduces confidence
        const edgeProximity = this.calculateEdgeProximity(
            hesitation.x + direction.dx * 50,
            hesitation.y + direction.dy * 50
        );
        
        confidence -= edgeProximity * 0.3;
        
        return Math.max(0.1, Math.min(0.9, confidence));
    }
    
    calculateDecisionEntropy(hesitation, direction) {
        // Calculate entropy (uncertainty) of decision
        let entropy = 0;
        
        // Multiple similar-confidence decisions increase entropy
        const similarDecisions = this.macroHesitations.filter(h =>
            Math.abs(h.x - hesitation.x) < 100 &&
            Math.abs(h.y - hesitation.y) < 100 &&
            h.potentialDecisions?.some(d => d.confidence > 0.4)
        );
        
        entropy += Math.min(0.5, similarDecisions.length / 10);
        
        // Hesitation duration increases entropy
        entropy += Math.min(0.3, hesitation.duration / 2000);
        
        return Math.min(1, entropy);
    }
    
    calculateEdgeProximity(x, y) {
        // Calculate proximity to screen edges (0 to 1)
        const left = x / window.innerWidth;
        const right = 1 - left;
        const top = y / window.innerHeight;
        const bottom = 1 - top;
        
        // Minimum distance to any edge
        const minDistance = Math.min(left, right, top, bottom);
        
        // Inverse: closer to edge = higher proximity
        return Math.max(0, 1 - minDistance * 2);
    }
    
    initializeUncertaintyField() {
        // Initialize quantum uncertainty field
        const gridSize = 50;
        const cols = Math.ceil(window.innerWidth / gridSize);
        const rows = Math.ceil(window.innerHeight / gridSize);
        
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                const key = `${x},${y}`;
                this.uncertaintyField.set(key, {
                    x: x * gridSize,
                    y: y * gridSize,
                    uncertainty: 0.5,
                    lastUpdate: 0,
                    hesitationCount: 0
                });
            }
        }
    }
    
    updateUncertaintyField(position) {
        // Update quantum uncertainty based on hesitation
        const gridSize = 50;
        const gridX = Math.floor(position.x / gridSize);
        const gridY = Math.floor(position.y / gridSize);
        const key = `${gridX},${gridY}`;
        
        const cell = this.uncertaintyField.get(key);
        if (cell) {
            // Heisenberg: measuring position increases momentum uncertainty
            cell.uncertainty = Math.min(1, cell.uncertainty + 0.05);
            cell.hesitationCount++;
            cell.lastUpdate = performance.now();
        }
        
        // Propagate uncertainty to neighboring cells
        this.propagateUncertainty(gridX, gridY, 0.01);
    }
    
    propagateUncertainty(centerX, centerY, amount) {
        // Propagate uncertainty wave to neighboring cells
        const radius = 2;
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                if (dx === 0 && dy === 0) continue;
                
                const key = `${centerX + dx},${centerY + dy}`;
                const cell = this.uncertaintyField.get(key);
                
                if (cell) {
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    const propagation = amount / (distance + 1);
                    cell.uncertainty = Math.min(1, cell.uncertainty + propagation);
                }
            }
        }
    }
    
    updateCognitiveFriction(position) {
        // Update cognitive friction metric
        const velocity = position.velocity || 0;
        const acceleration = position.acceleration || 0;
        
        // High acceleration after hesitation indicates friction
        if (acceleration > 10 && velocity < 1) {
            this.cognitiveFriction = Math.min(1, this.cognitiveFriction + 0.1);
        }
        
        // Smooth movement reduces friction
        if (velocity > 1 && Math.abs(acceleration) < 5) {
            this.cognitiveFriction = Math.max(0, this.cognitiveFriction - 0.01);
        }
        
        // Time decay
        this.cognitiveFriction *= 0.99;
    }
    
    detectOscillation() {
        // Detect oscillation patterns in cursor movement
        if (this.positionHistory && this.positionHistory.length >= 10) {
            const recent = this.positionHistory.slice(-10);
            const xValues = recent.map(p => p.x);
            const yValues = recent.map(p => p.y);
            
            // Calculate oscillation in X and Y directions
            const xOscillation = this.calculateOscillationScore(xValues);
            const yOscillation = this.calculateOscillationScore(yValues);
            
            return (xOscillation + yOscillation) / 2 > 0.7;
        }
        return false;
    }
    
    calculateOscillationScore(values) {
        // Calculate how oscillatory a sequence is
        if (values.length < 3) return 0;
        
        let directionChanges = 0;
        let lastDirection = 0;
        
        for (let i = 1; i < values.length; i++) {
            const change = values[i] - values[i-1];
            const direction = Math.sign(change);
            
            if (direction !== 0 && direction !== lastDirection) {
                if (lastDirection !== 0) directionChanges++;
                lastDirection = direction;
            }
        }
        
        // Normalize by sequence length
        return Math.min(1, directionChanges / (values.length - 2));
    }
    
    startPatternAnalysis() {
        // Analyze hesitation patterns over time
        this.patternAnalysisInterval = setInterval(() => {
            this.analyzeHesitationPatterns();
            this.updateDecisionBoundaries();
            this.detectCognitivePatterns();
        }, 5000); // Every 5 seconds
    }
    
    analyzeHesitationPatterns() {
        // Analyze patterns in hesitation data
        const patterns = [];
        
        // Temporal patterns
        const temporalPattern = this.analyzeTemporalPattern();
        if (temporalPattern) patterns.push(temporalPattern);
        
        // Spatial patterns
        const spatialPattern = this.analyzeSpatialPattern();
        if (spatialPattern) patterns.push(spatialPattern);
        
        // Behavioral patterns
        const behavioralPattern = this.analyzeBehavioralPattern();
        if (behavioralPattern) patterns.push(behavioralPattern);
        
        // Update patterns array
        this.hesitationPatterns = patterns;
        
        // Trigger pattern events
        if (patterns.length > 0) {
            this.onPatternsDetected(patterns);
        }
    }
    
    analyzeTemporalPattern() {
        // Analyze temporal patterns in hesitations
        if (this.macroHesitations.length < 5) return null;
        
        const intervals = [];
        for (let i = 1; i < this.macroHesitations.length; i++) {
            const interval = this.macroHesitations[i].lastSeen - 
                           this.macroHesitations[i-1].lastSeen;
            intervals.push(interval);
        }
        
        // Check for regular intervals (rhythmic hesitation)
        const meanInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        const variance = intervals.reduce((sum, interval) => {
            return sum + Math.pow(interval - meanInterval, 2);
        }, 0) / intervals.length;
        
        const regularity = 1 - Math.min(1, variance / (meanInterval * meanInterval));
        
        if (regularity > 0.7) {
            return {
                type: 'temporal_regularity',
                confidence: regularity,
                meanInterval: meanInterval,
                description: 'Regular hesitation intervals detected'
            };
        }
        
        return null;
    }
    
    analyzeSpatialPattern() {
        // Analyze spatial patterns in hesitations
        if (this.macroHesitations.length < 5) return null;
        
        // Cluster hesitations by position
        const clusters = this.clusterHesitations(this.macroHesitations, 100);
        
        if (clusters.length >= 2) {
            // Check for patterns between clusters
            const pattern = this.analyzeClusterPattern(clusters);
            
            if (pattern.confidence > 0.6) {
                return {
                    type: 'spatial_pattern',
                    confidence: pattern.confidence,
                    pattern: pattern.type,
                    clusters: clusters.length,
                    description: `Spatial pattern detected: ${pattern.type}`
                };
            }
        }
        
        return null;
    }
    
    clusterHesitations(hesitations, maxDistance) {
        // Cluster hesitations by spatial proximity
        const clusters = [];
        
        for (const hesitation of hesitations) {
            let assigned = false;
            
            for (const cluster of clusters) {
                const distance = Math.sqrt(
                    Math.pow(hesitation.x - cluster.center.x, 2) +
                    Math.pow(hesitation.y - cluster.center.y, 2)
                );
                
                if (distance < maxDistance) {
                    cluster.points.push(hesitation);
                    // Update cluster center
                    cluster.center.x = cluster.points.reduce((sum, p) => sum + p.x, 0) / cluster.points.length;
                    cluster.center.y = cluster.points.reduce((sum, p) => sum + p.y, 0) / cluster.points.length;
                    assigned = true;
                    break;
                }
            }
            
            if (!assigned) {
                clusters.push({
                    center: { x: hesitation.x, y: hesitation.y },
                    points: [hesitation]
                });
            }
        }
        
        return clusters;
    }
    
    analyzeClusterPattern(clusters) {
        // Analyze patterns between hesitation clusters
        if (clusters.length < 2) return { type: 'none', confidence: 0 };
        
        // Calculate cluster positions
        const positions = clusters.map(c => c.center);
        
        // Check for linear pattern
        const linearity = this.calculateLinearity(positions);
        if (linearity > 0.8) {
            return { type: 'linear', confidence: linearity };
        }
        
        // Check for circular pattern
        const circularity = this.calculateCircularity(positions);
        if (circularity > 0.8) {
            return { type: 'circular', confidence: circularity };
        }
        
        // Check for grid pattern
        const gridness = this.calculateGridness(positions);
        if (gridness > 0.7) {
            return { type: 'grid', confidence: gridness };
        }
        
        return { type: 'random', confidence: 0.1 };
    }
    
    calculateLinearity(positions) {
        // Calculate how linear the positions are
        if (positions.length < 3) return 0;
        
        // Fit line using linear regression
        const n = positions.length;
        let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
        
        for (const pos of positions) {
            sumX += pos.x;
            sumY += pos.y;
            sumXY += pos.x * pos.y;
            sumX2 += pos.x * pos.x;
        }
        
        const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
        const intercept = (sumY - slope * sumX) / n;
        
        // Calculate R² (coefficient of determination)
        let ssTot = 0, ssRes = 0;
        const meanY = sumY / n;
        
        for (const pos of positions) {
            const predicted = slope * pos.x + intercept;
            ssTot += Math.pow(pos.y - meanY, 2);
            ssRes += Math.pow(pos.y - predicted, 2);
        }
        
        const rSquared = 1 - (ssRes / (ssTot || 1));
        return Math.max(0, rSquared);
    }
    
    updateDecisionBoundaries() {
        // Update decision boundaries based on hesitation patterns
        if (this.macroHesitations.length < 3) return;
        
        // Find lines separating hesitation clusters
        const boundaries = [];
        const clusters = this.clusterHesitations(this.macroHesitations, 150);
        
        if (clusters.length >= 2) {
            for (let i = 0; i < clusters.length; i++) {
                for (let j = i + 1; j < clusters.length; j++) {
                    const boundary = this.calculateBoundary(clusters[i], clusters[j]);
                    if (boundary) {
                        boundaries.push(boundary);
                    }
                }
            }
        }
        
        this.decisionBoundaries = boundaries.slice(0, 10); // Keep top 10 boundaries
    }
    
    calculateBoundary(clusterA, clusterB) {
        // Calculate decision boundary between two clusters
        const centerA = clusterA.center;
        const centerB = clusterB.center;
        
        // Midpoint
        const midX = (centerA.x + centerB.x) / 2;
        const midY = (centerA.y + centerB.y) / 2;
        
        // Perpendicular direction
        const dx = centerB.x - centerA.x;
        const dy = centerB.y - centerA.y;
        
        // Length of boundary line (100 pixels in perpendicular direction)
        const length = 100;
        const perpX = -dy;
        const perpY = dx;
        const norm = Math.sqrt(perpX * perpX + perpY * perpY) || 1;
        
        const startX = midX - (perpX / norm) * length / 2;
        const startY = midY - (perpY / norm) * length / 2;
        const endX = midX + (perpX / norm) * length / 2;
        const endY = midY + (perpY / norm) * length / 2;
        
        return [startX, startY, endX, endY];
    }
    
    detectCognitivePatterns() {
        // Detect high-level cognitive patterns
        const patterns = [];
        
        // Indecision pattern
        const indecisionScore = this.calculateIndecisionScore();
        if (indecisionScore > 0.7) {
            patterns.push({
                type: 'indecision',
                score: indecisionScore,
                description: 'High level of indecision detected'
            });
        }
        
        // Exploration pattern
        const explorationScore = this.calculateExplorationScore();
        if (explorationScore > 0.7) {
            patterns.push({
                type: 'exploration',
                score: explorationScore,
                description: 'Exploratory behavior detected'
            });
        }
        
        // Focus pattern
        const focusScore = this.calculateFocusScore();
        if (focusScore > 0.7) {
            patterns.push({
                type: 'focus',
                score: focusScore,
                description: 'Focused, deliberate behavior detected'
            });
        }
        
        // Update cognitive patterns
        this.cognitivePatterns = patterns;
        
        // Trigger cognitive pattern events
        if (patterns.length > 0) {
            this.onCognitivePatternsDetected(patterns);
        }
    }
    
    calculateIndecisionScore() {
        // Calculate indecision score based on hesitation patterns
        let score = 0;
        
        // Many hesitations increase score
        score += Math.min(0.4, this.macroHesitations.length / 20);
        
        // Long hesitations increase score
        const totalHesitationTime = this.macroHesitations.reduce((sum, h) => sum + h.duration, 0);
        score += Math.min(0.3, totalHesitationTime / 10000);
        
        // Back-and-forth movement increases score
        if (this.detectOscillation()) {
            score += 0.3;
        }
        
        return Math.min(1, score);
    }
    
    getHesitationPoints() {
        return Array.from(this.hesitationPoints.values());
    }
    
    getUncertaintyField() {
        return Array.from(this.uncertaintyField.values());
    }
    
    getCognitiveMetrics() {
        return {
            cognitiveFriction: this.cognitiveFriction,
            indecisionScore: this.calculateIndecisionScore(),
            explorationScore: this.calculateExplorationScore(),
            focusScore: this.calculateFocusScore(),
            microHesitations: this.microHesitations.length,
            macroHesitations: this.macroHesitations.length,
            patterns: this.hesitationPatterns
        };
    }
    
    cleanup() {
        clearInterval(this.patternAnalysisInterval);
        this.hesitationPoints.clear();
        this.uncertaintyField.clear();
        console.log('Hesitation Algorithm cleaned up');
    }
}

// Export singleton
const hesitationAlgorithm = new HesitationAlgorithm();
export { hesitationAlgorithm };