// keyboard-navigation.js
// Non-traditional keyboard navigation for EIDOLON's cognitive interface

class KeyboardNavigation {
    constructor(config = {}) {
        this.config = {
            navigationModes: ['cognitive', 'pattern', 'system', 'utility'],
            defaultMode: 'cognitive',
            focusTrapsEnabled: true,
            keyboardDelay: 50, // ms between key repeats
            keyRepeatRate: 10, // keys per second when holding
            cognitiveMapping: {
                'focus': { key: 'F', description: 'Focus cognitive state' },
                'creativity': { key: 'C', description: 'Creativity control' },
                'engagement': { key: 'E', description: 'Engagement adjustment' },
                'entropy': { key: 'N', description: 'Entropy navigation' },
                'exploration': { key: 'X', description: 'Exploration mode' },
                'pattern': { key: 'P', description: 'Pattern interaction' }
            },
            chordCombinations: this.initializeChordCombinations(),
            ...config
        };
        
        this.state = {
            currentMode: this.config.defaultMode,
            modeHistory: [],
            focusStack: [],
            chordBuffer: [],
            lastKeyPress: 0,
            keyRepeatTimer: null,
            pressedKeys: new Set(),
            cognitiveShortcuts: new Map(),
            navigationContext: null,
            userAdaptation: {
                learnedShortcuts: new Map(),
                preferenceWeights: {},
                adaptationRate: 0.1
            }
        };
        
        this.focusManager = new CognitiveFocusManager();
        this.chordRecognizer = new ChordRecognizer();
        this.modeHandler = new ModeHandler();
        this.adaptationEngine = new AdaptationEngine();
        
        this.initializeNavigation();
        this.setupKeyboardListeners();
        this.loadAdaptationData();
    }
    
    initializeChordCombinations() {
        // Define chord combinations for complex actions
        return {
            'ctrl+shift+f': {
                action: 'deep_focus',
                description: 'Enter deep focus mode',
                cognitiveEffect: { focus: 0.9, creativity: 0.3 }
            },
            'ctrl+shift+c': {
                action: 'creative_flow',
                description: 'Activate creative flow state',
                cognitiveEffect: { creativity: 0.9, entropy: 0.7 }
            },
            'ctrl+shift+e': {
                action: 'exploration_burst',
                description: 'Rapid exploration mode',
                cognitiveEffect: { engagement: 0.8, entropy: 0.9 }
            },
            'ctrl+alt+p': {
                action: 'pattern_acceleration',
                description: 'Accelerate pattern evolution',
                cognitiveEffect: { patternSpeed: 2.0 }
            },
            'alt+shift+r': {
                action: 'cognitive_reset',
                description: 'Full cognitive reset',
                cognitiveEffect: { reset: true }
            },
            'ctrl+shift+space': {
                action: 'cognitive_pulse',
                description: 'Send cognitive pulse',
                cognitiveEffect: { pulse: true }
            }
        };
    }
    
    initializeNavigation() {
        // Create navigation structure
        this.createNavigationMesh();
        
        // Initialize focus targets
        this.createFocusTargets();
        
        // Set up mode transitions
        this.initializeModeTransitions();
        
        // Create keyboard overlay for visual feedback
        this.createKeyboardOverlay();
    }
    
    createNavigationMesh() {
        // Create a mesh of navigable cognitive regions
        this.navigationMesh = {
            cognitive: {
                id: 'cognitive-mesh',
                type: 'cognitive',
                nodes: this.createCognitiveNodes(),
                edges: this.createCognitiveEdges(),
                navigationRules: this.createCognitiveNavigationRules()
            },
            pattern: {
                id: 'pattern-mesh',
                type: 'pattern',
                nodes: this.createPatternNodes(),
                edges: this.createPatternEdges(),
                navigationRules: this.createPatternNavigationRules()
            },
            system: {
                id: 'system-mesh',
                type: 'system',
                nodes: this.createSystemNodes(),
                edges: this.createSystemEdges(),
                navigationRules: this.createSystemNavigationRules()
            }
        };
    }
    
    createCognitiveNodes() {
        // Define cognitive state nodes for navigation
        return [
            {
                id: 'focus-node',
                type: 'cognitive_state',
                state: 'focus',
                position: { x: 0, y: 0 },
                connections: ['creativity-node', 'engagement-node', 'entropy-node'],
                keyboardShortcut: 'F',
                description: 'Focus control node'
            },
            {
                id: 'creativity-node',
                type: 'cognitive_state',
                state: 'creativity',
                position: { x: 100, y: 0 },
                connections: ['focus-node', 'entropy-node', 'exploration-node'],
                keyboardShortcut: 'C',
                description: 'Creativity control node'
            },
            {
                id: 'engagement-node',
                type: 'cognitive_state',
                state: 'engagement',
                position: { x: 0, y: 100 },
                connections: ['focus-node', 'entropy-node', 'pattern-node'],
                keyboardShortcut: 'E',
                description: 'Engagement control node'
            },
            {
                id: 'entropy-node',
                type: 'cognitive_state',
                state: 'entropy',
                position: { x: 100, y: 100 },
                connections: ['focus-node', 'creativity-node', 'engagement-node', 'exploration-node'],
                keyboardShortcut: 'N',
                description: 'Entropy control node'
            },
            {
                id: 'exploration-node',
                type: 'mode',
                state: 'exploration',
                position: { x: 50, y: 50 },
                connections: ['creativity-node', 'entropy-node', 'pattern-node'],
                keyboardShortcut: 'X',
                description: 'Exploration mode node'
            },
            {
                id: 'pattern-node',
                type: 'pattern_access',
                state: 'pattern',
                position: { x: 50, y: 150 },
                connections: ['engagement-node', 'exploration-node'],
                keyboardShortcut: 'P',
                description: 'Pattern access node'
            }
        ];
    }
    
    createCognitiveEdges() {
        // Define connections between cognitive nodes
        return [
            { from: 'focus-node', to: 'creativity-node', weight: 0.8, bidirectional: true },
            { from: 'focus-node', to: 'engagement-node', weight: 0.7, bidirectional: true },
            { from: 'focus-node', to: 'entropy-node', weight: 0.5, bidirectional: true },
            { from: 'creativity-node', to: 'entropy-node', weight: 0.9, bidirectional: true },
            { from: 'creativity-node', to: 'exploration-node', weight: 0.8, bidirectional: true },
            { from: 'engagement-node', to: 'entropy-node', weight: 0.6, bidirectional: true },
            { from: 'engagement-node', to: 'pattern-node', weight: 0.7, bidirectional: true },
            { from: 'entropy-node', to: 'exploration-node', weight: 0.9, bidirectional: true },
            { from: 'exploration-node', to: 'pattern-node', weight: 0.8, bidirectional: true }
        ];
    }
    
    createCognitiveNavigationRules() {
        return {
            movement: {
                'ArrowUp': 'north',
                'ArrowDown': 'south',
                'ArrowLeft': 'west',
                'ArrowRight': 'east',
                'W': 'north',
                'S': 'south',
                'A': 'west',
                'D': 'east'
            },
            actions: {
                'Enter': 'activate_node',
                'Space': 'activate_node',
                'Escape': 'exit_mesh',
                'Tab': 'next_node',
                'Shift+Tab': 'previous_node'
            },
            shortcuts: {
                'F': 'jump_to_focus',
                'C': 'jump_to_creativity',
                'E': 'jump_to_engagement',
                'N': 'jump_to_entropy',
                'X': 'jump_to_exploration',
                'P': 'jump_to_pattern'
            }
        };
    }
    
    createPatternNodes() {
        // Define pattern space nodes
        return [
            {
                id: 'pattern-viewer',
                type: 'viewer',
                description: 'Pattern visualization area',
                keyboardShortcut: 'V',
                actions: ['zoom', 'rotate', 'explode']
            },
            {
                id: 'pattern-controls',
                type: 'controls',
                description: 'Pattern manipulation controls',
                keyboardShortcut: 'M',
                actions: ['mutate', 'crystallize', 'dissolve']
            },
            {
                id: 'pattern-library',
                type: 'library',
                description: 'Pattern history and library',
                keyboardShortcut: 'L',
                actions: ['browse', 'recall', 'compare']
            },
            {
                id: 'pattern-generator',
                type: 'generator',
                description: 'Pattern generation controls',
                keyboardShortcut: 'G',
                actions: ['generate', 'evolve', 'combine']
            }
        ];
    }
    
    createPatternEdges() {
        return [
            { from: 'pattern-viewer', to: 'pattern-controls', weight: 1.0 },
            { from: 'pattern-viewer', to: 'pattern-library', weight: 0.8 },
            { from: 'pattern-controls', to: 'pattern-generator', weight: 0.9 },
            { from: 'pattern-library', to: 'pattern-generator', weight: 0.7 }
        ];
    }
    
    createPatternNavigationRules() {
        return {
            movement: {
                'ArrowUp': 'previous_control',
                'ArrowDown': 'next_control',
                'ArrowLeft': 'previous_pattern',
                'ArrowRight': 'next_pattern',
                'PageUp': 'zoom_in',
                'PageDown': 'zoom_out',
                'Home': 'first_pattern',
                'End': 'last_pattern'
            },
            actions: {
                'Enter': 'select_pattern',
                'Space': 'toggle_view',
                'Delete': 'delete_pattern',
                'Insert': 'new_pattern',
                '+': 'increase_complexity',
                '-': 'decrease_complexity',
                '*': 'mutate_pattern',
                '/': 'crystallize_pattern'
            }
        };
    }
    
    createSystemNodes() {
        return [
            {
                id: 'system-settings',
                type: 'settings',
                description: 'System settings and configuration',
                keyboardShortcut: 'O',
                actions: ['configure', 'reset', 'export']
            },
            {
                id: 'accessibility-controls',
                type: 'accessibility',
                description: 'Accessibility settings',
                keyboardShortcut: 'A',
                actions: ['adjust', 'toggle', 'calibrate']
            },
            {
                id: 'performance-monitor',
                type: 'monitor',
                description: 'Performance monitoring',
                keyboardShortcut: 'P',
                actions: ['monitor', 'optimize', 'diagnose']
            },
            {
                id: 'help-system',
                type: 'help',
                description: 'Help and documentation',
                keyboardShortcut: 'H',
                actions: ['search', 'tutorial', 'reference']
            }
        ];
    }
    
    createSystemEdges() {
        return [
            { from: 'system-settings', to: 'accessibility-controls', weight: 0.9 },
            { from: 'system-settings', to: 'performance-monitor', weight: 0.8 },
            { from: 'accessibility-controls', to: 'help-system', weight: 0.7 },
            { from: 'performance-monitor', to: 'help-system', weight: 0.6 }
        ];
    }
    
    createSystemNavigationRules() {
        return {
            movement: {
                'Tab': 'next_section',
                'Shift+Tab': 'previous_section',
                'ArrowUp': 'previous_option',
                'ArrowDown': 'next_option'
            },
            actions: {
                'Enter': 'select_option',
                'Space': 'toggle_option',
                'Escape': 'back',
                'F1': 'show_help',
                'F2': 'show_settings',
                'F3': 'show_monitor',
                'F12': 'show_advanced'
            }
        };
    }
    
    createFocusTargets() {
        // Create focusable elements for keyboard navigation
        const focusTargets = [];
        
        // Cognitive state targets
        Object.keys(this.config.cognitiveMapping).forEach(state => {
            const target = this.createFocusTarget({
                id: `cognitive-target-${state}`,
                type: 'cognitive_state',
                state: state,
                label: this.config.cognitiveMapping[state].description,
                shortcut: this.config.cognitiveMapping[state].key
            });
            focusTargets.push(target);
        });
        
        // Mode targets
        this.config.navigationModes.forEach(mode => {
            const target = this.createFocusTarget({
                id: `mode-target-${mode}`,
                type: 'navigation_mode',
                mode: mode,
                label: `${mode.charAt(0).toUpperCase() + mode.slice(1)} mode`,
                shortcut: mode.charAt(0).toUpperCase()
            });
            focusTargets.push(target);
        });
        
        // System targets
        ['help', 'settings', 'exit', 'reset'].forEach(action => {
            const target = this.createFocusTarget({
                id: `system-target-${action}`,
                type: 'system_action',
                action: action,
                label: `${action.charAt(0).toUpperCase() + action.slice(1)}`,
                shortcut: action === 'exit' ? 'Esc' : action.charAt(0).toUpperCase()
            });
            focusTargets.push(target);
        });
        
        this.focusTargets = focusTargets;
        this.updateFocusOrder();
    }
    
    createFocusTarget(config) {
        const element = document.createElement('div');
        element.id = config.id;
        element.setAttribute('tabindex', '0');
        element.setAttribute('role', 'button');
        element.setAttribute('aria-label', config.label);
        element.dataset.navType = config.type;
        element.dataset.navTarget = config.state || config.mode || config.action;
        element.dataset.shortcut = config.shortcut;
        
        element.style.cssText = `
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
        `;
        
        element.addEventListener('focus', () => {
            this.handleFocusChange(config);
        });
        
        element.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                this.activateFocusTarget(config);
            }
        });
        
        document.body.appendChild(element);
        return element;
    }
    
    updateFocusOrder() {
        // Set tabindex order based on navigation context
        this.focusTargets.forEach((target, index) => {
            target.tabIndex = index + 1;
        });
    }
    
    initializeModeTransitions() {
        // Define transitions between navigation modes
        this.modeTransitions = {
            cognitive: {
                next: 'pattern',
                previous: 'system',
                enter: () => this.enterCognitiveMode(),
                exit: () => this.exitCognitiveMode()
            },
            pattern: {
                next: 'system',
                previous: 'cognitive',
                enter: () => this.enterPatternMode(),
                exit: () => this.exitPatternMode()
            },
            system: {
                next: 'cognitive',
                previous: 'pattern',
                enter: () => this.enterSystemMode(),
                exit: () => this.exitSystemMode()
            },
            utility: {
                next: 'cognitive',
                previous: 'system',
                enter: () => this.enterUtilityMode(),
                exit: () => this.exitUtilityMode()
            }
        };
    }
    
    createKeyboardOverlay() {
        // Create visual overlay showing keyboard shortcuts
        this.overlay = document.createElement('div');
        this.overlay.id = 'keyboard-navigation-overlay';
        this.overlay.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: rgba(0, 0, 0, 0.8);
            color: white;
            padding: 15px;
            border-radius: 8px;
            font-family: monospace;
            font-size: 12px;
            z-index: 10000;
            display: none;
            max-width: 300px;
            backdrop-filter: blur(10px);
        `;
        
        document.body.appendChild(this.overlay);
    }
    
    showKeyboardOverlay() {
        const shortcuts = this.getCurrentShortcuts();
        let html = `<div style="margin-bottom: 10px;"><strong>${this.state.currentMode.toUpperCase()} MODE</strong></div>`;
        
        shortcuts.forEach(shortcut => {
            html += `<div style="margin: 5px 0;">
                <span style="color: #4fc3f7;">${shortcut.key}</span>
                <span style="margin-left: 10px;">${shortcut.description}</span>
            </div>`;
        });
        
        this.overlay.innerHTML = html;
        this.overlay.style.display = 'block';
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            this.hideKeyboardOverlay();
        }, 5000);
    }
    
    hideKeyboardOverlay() {
        this.overlay.style.display = 'none';
    }
    
    getCurrentShortcuts() {
        const mode = this.state.currentMode;
        const shortcuts = [];
        
        // Add mode-specific shortcuts
        switch (mode) {
            case 'cognitive':
                Object.entries(this.config.cognitiveMapping).forEach(([state, config]) => {
                    shortcuts.push({
                        key: config.key,
                        description: config.description
                    });
                });
                shortcuts.push({ key: 'Tab', description: 'Next cognitive state' });
                shortcuts.push({ key: 'Shift+Tab', description: 'Previous cognitive state' });
                break;
                
            case 'pattern':
                shortcuts.push({ key: 'Arrow Keys', description: 'Navigate patterns' });
                shortcuts.push({ key: 'Enter/Space', description: 'Select pattern' });
                shortcuts.push({ key: '+/-', description: 'Adjust complexity' });
                shortcuts.push({ key: '*', description: 'Mutate pattern' });
                shortcuts.push({ key: '/', description: 'Crystallize pattern' });
                break;
                
            case 'system':
                shortcuts.push({ key: 'F1', description: 'Help' });
                shortcuts.push({ key: 'F2', description: 'Settings' });
                shortcuts.push({ key: 'F3', description: 'Monitor' });
                shortcuts.push({ key: 'F12', description: 'Advanced' });
                shortcuts.push({ key: 'Tab', description: 'Next section' });
                break;
        }
        
        // Add universal shortcuts
        shortcuts.push({ key: 'Ctrl+H', description: 'Toggle help overlay' });
        shortcuts.push({ key: 'Ctrl+M', description: 'Change mode' });
        shortcuts.push({ key: 'Ctrl+Shift+H', description: 'Show all shortcuts' });
        
        return shortcuts;
    }
    
    setupKeyboardListeners() {
        // Main keyboard listener
        document.addEventListener('keydown', this.handleKeyDown.bind(this));
        document.addEventListener('keyup', this.handleKeyUp.bind(this));
        
        // Prevent default for handled keys
        document.addEventListener('keydown', (e) => {
            if (this.isKeyHandled(e)) {
                e.preventDefault();
                e.stopPropagation();
            }
        });
        
        // Focus management
        document.addEventListener('focusin', this.handleFocusIn.bind(this));
        document.addEventListener('focusout', this.handleFocusOut.bind(this));
    }
    
    handleKeyDown(event) {
        const now = Date.now();
        const timeSinceLastPress = now - this.state.lastKeyPress;
        
        // Add to pressed keys
        this.state.pressedKeys.add(event.key.toLowerCase());
        
        // Update last key press time
        this.state.lastKeyPress = now;
        
        // Clear repeat timer
        if (this.state.keyRepeatTimer) {
            clearTimeout(this.state.keyRepeatTimer);
        }
        
        // Handle chord combinations
        this.chordBuffer.push({
            key: event.key,
            code: event.code,
            timestamp: now,
            modifiers: {
                ctrl: event.ctrlKey,
                shift: event.shiftKey,
                alt: event.altKey,
                meta: event.metaKey
            }
        });
        
        // Process chord buffer (clear after 1 second)
        setTimeout(() => {
            if (this.chordBuffer.length > 0) {
                this.processChordBuffer();
            }
        }, 1000);
        
        // Handle key based on current mode
        this.handleKeyByMode(event);
        
        // Start repeat timer for held keys
        if (!event.repeat) {
            this.state.keyRepeatTimer = setTimeout(() => {
                this.startKeyRepeat(event);
            }, this.config.keyboardDelay);
        }
        
        // Show overlay for help key
        if (event.ctrlKey && event.key.toLowerCase() === 'h') {
            event.preventDefault();
            this.showKeyboardOverlay();
        }
        
        // Record for adaptation
        this.adaptationEngine.recordKeyPress(event, this.state.currentMode);
    }
    
    handleKeyUp(event) {
        // Remove from pressed keys
        this.state.pressedKeys.delete(event.key.toLowerCase());
        
        // Clear repeat timer
        if (this.state.keyRepeatTimer) {
            clearTimeout(this.state.keyRepeatTimer);
            this.state.keyRepeatTimer = null;
        }
        
        // Clear chord buffer if no modifiers are pressed
        if (!event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey) {
            this.chordBuffer = [];
        }
    }
    
    startKeyRepeat(event) {
        // Simulate key repeat for held keys
        const repeatHandler = () => {
            if (this.state.pressedKeys.has(event.key.toLowerCase())) {
                this.handleKeyByMode(event);
                setTimeout(repeatHandler, 1000 / this.config.keyRepeatRate);
            }
        };
        
        repeatHandler();
    }
    
    processChordBuffer() {
        if (this.chordBuffer.length < 2) return;
        
        // Look for chord combinations
        const chord = this.chordBuffer.map(press => {
            const parts = [];
            if (press.modifiers.ctrl) parts.push('ctrl');
            if (press.modifiers.shift) parts.push('shift');
            if (press.modifiers.alt) parts.push('alt');
            if (press.modifiers.meta) parts.push('meta');
            parts.push(press.key.toLowerCase());
            return parts.join('+');
        }).join(' ');
        
        // Check for known chord combinations
        const chordAction = this.config.chordCombinations[chord];
        if (chordAction) {
            this.executeChordAction(chordAction);
        }
        
        // Clear buffer
        this.chordBuffer = [];
    }
    
    executeChordAction(action) {
        // Execute chord-based cognitive action
        window.dispatchEvent(new CustomEvent('cognitive-chord-action', {
            detail: {
                action: action.action,
                description: action.description,
                cognitiveEffect: action.cognitiveEffect,
                timestamp: Date.now()
            }
        }));
        
        // Provide feedback
        this.provideChordFeedback(action);
    }
    
    provideChordFeedback(action) {
        // Visual feedback for chord activation
        const feedback = document.createElement('div');
        feedback.textContent = `✓ ${action.description}`;
        feedback.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(0, 150, 255, 0.9);
            color: white;
            padding: 20px 40px;
            border-radius: 10px;
            font-size: 18px;
            z-index: 10001;
            animation: chord-feedback 2s ease-out;
            pointer-events: none;
        `;
        
        // Add animation
        const style = document.createElement('style');
        style.textContent = `
            @keyframes chord-feedback {
                0% { opacity: 0; transform: translate(-50%, -50%) scale(0.5); }
                20% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
                40% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
                80% { opacity: 1; }
                100% { opacity: 0; transform: translate(-50%, -50%) scale(1); }
            }
        `;
        document.head.appendChild(style);
        
        document.body.appendChild(feedback);
        
        setTimeout(() => {
            document.body.removeChild(feedback);
            document.head.removeChild(style);
        }, 2000);
    }
    
    handleKeyByMode(event) {
        const mode = this.state.currentMode;
        const key = event.key;
        const modifiers = {
            ctrl: event.ctrlKey,
            shift: event.shiftKey,
            alt: event.altKey,
            meta: event.metaKey
        };
        
        switch (mode) {
            case 'cognitive':
                this.handleCognitiveModeKey(key, modifiers);
                break;
                
            case 'pattern':
                this.handlePatternModeKey(key, modifiers);
                break;
                
            case 'system':
                this.handleSystemModeKey(key, modifiers);
                break;
                
            case 'utility':
                this.handleUtilityModeKey(key, modifiers);
                break;
        }
    }
    
    handleCognitiveModeKey(key, modifiers) {
        const rules = this.navigationMesh.cognitive.navigationRules;
        
        // Movement keys
        if (rules.movement[key]) {
            this.navigateCognitiveMesh(rules.movement[key]);
            return;
        }
        
        // Action keys
        if (rules.actions[key]) {
            this.executeCognitiveAction(rules.actions[key]);
            return;
        }
        
        // Shortcut keys
        if (rules.shortcuts[key]) {
            this.executeCognitiveShortcut(rules.shortcuts[key]);
            return;
        }
        
        // Mode switching
        if (key === 'M' && modifiers.ctrl) {
            this.switchMode('pattern');
            return;
        }
        
        // Cognitive state adjustment
        if (key === '+' || key === '=') {
            this.adjustCognitiveState('increase');
            return;
        }
        
        if (key === '-' || key === '_') {
            this.adjustCognitiveState('decrease');
            return;
        }
    }
    
    navigateCognitiveMesh(direction) {
        const mesh = this.navigationMesh.cognitive;
        const currentNode = this.state.navigationContext?.currentNode || 'focus-node';
        
        // Find current node
        const node = mesh.nodes.find(n => n.id === currentNode);
        if (!node) return;
        
        // Find connected nodes in the given direction
        const connectedNodes = node.connections.map(connId => 
            mesh.nodes.find(n => n.id === connId)
        ).filter(n => n);
        
        // Simple directional navigation (in production, would use actual positions)
        if (connectedNodes.length > 0) {
            const nextIndex = (mesh.nodes.indexOf(node) + 1) % mesh.nodes.length;
            const nextNode = mesh.nodes[nextIndex];
            
            this.setCognitiveFocus(nextNode.id);
        }
    }
    
    setCognitiveFocus(nodeId) {
        const node = this.navigationMesh.cognitive.nodes.find(n => n.id === nodeId);
        if (!node) return;
        
        // Update navigation context
        this.state.navigationContext = {
            currentNode: nodeId,
            nodeType: node.type,
            state: node.state,
            timestamp: Date.now()
        };
        
        // Focus the corresponding target
        const target = document.getElementById(`cognitive-target-${node.state}`);
        if (target) {
            target.focus();
        }
        
        // Provide feedback
        this.announceFocusChange(`Focused on ${node.state} control`);
    }
    
    executeCognitiveAction(action) {
        switch (action) {
            case 'activate_node':
                this.activateCurrentCognitiveNode();
                break;
                
            case 'exit_mesh':
                this.switchMode('system');
                break;
                
            case 'next_node':
                this.navigateCognitiveMesh('next');
                break;
                
            case 'previous_node':
                this.navigateCognitiveMesh('previous');
                break;
        }
    }
    
    activateCurrentCognitiveNode() {
        const context = this.state.navigationContext;
        if (!context) return;
        
        // Activate the cognitive state
        window.dispatchEvent(new CustomEvent('activate-cognitive-state', {
            detail: {
                state: context.state,
                nodeId: context.currentNode,
                timestamp: Date.now()
            }
        }));
        
        // Provide feedback
        this.announceFocusChange(`Activated ${context.state} state`);
    }
    
    executeCognitiveShortcut(shortcut) {
        const nodeId = `${shortcut.replace('jump_to_', '')}-node`;
        this.setCognitiveFocus(nodeId);
    }
    
    adjustCognitiveState(direction) {
        const context = this.state.navigationContext;
        if (!context || !context.state) return;
        
        const adjustment = direction === 'increase' ? 0.1 : -0.1;
        
        window.dispatchEvent(new CustomEvent('adjust-cognitive-state', {
            detail: {
                state: context.state,
                adjustment: adjustment,
                direction: direction,
                timestamp: Date.now()
            }
        }));
        
        this.announceFocusChange(`${context.state} ${direction}d`);
    }
    
    handlePatternModeKey(key, modifiers) {
        const rules = this.navigationMesh.pattern.navigationRules;
        
        // Movement
        if (rules.movement[key]) {
            this.navigatePatternSpace(rules.movement[key]);
            return;
        }
        
        // Actions
        if (rules.actions[key]) {
            this.executePatternAction(rules.actions[key]);
            return;
        }
        
        // Mode switching
        if (key === 'M' && modifiers.ctrl) {
            this.switchMode('cognitive');
            return;
        }
    }
    
    navigatePatternSpace(action) {
        // Navigate pattern space
        window.dispatchEvent(new CustomEvent('pattern-navigation', {
            detail: {
                action: action,
                timestamp: Date.now()
            }
        }));
        
        this.announceFocusChange(`Pattern navigation: ${action}`);
    }
    
    executePatternAction(action) {
        // Execute pattern-related action
        window.dispatchEvent(new CustomEvent('pattern-action', {
            detail: {
                action: action,
                timestamp: Date.now()
            }
        }));
        
        this.announceFocusChange(`Pattern action: ${action}`);
    }
    
    handleSystemModeKey(key, modifiers) {
        const rules = this.navigationMesh.system.navigationRules;
        
        // Movement
        if (rules.movement[key]) {
            this.navigateSystemMenu(rules.movement[key]);
            return;
        }
        
        // Actions
        if (rules.actions[key]) {
            this.executeSystemAction(rules.actions[key]);
            return;
        }
        
        // Function keys
        if (key.startsWith('F')) {
            const fNumber = parseInt(key.substring(1));
            this.handleFunctionKey(fNumber);
            return;
        }
        
        // Mode switching
        if (key === 'M' && modifiers.ctrl) {
            this.switchMode('utility');
            return;
        }
    }
    
    navigateSystemMenu(action) {
        // Navigate system menu
        window.dispatchEvent(new CustomEvent('system-navigation', {
            detail: {
                action: action,
                timestamp: Date.now()
            }
        }));
    }
    
    executeSystemAction(action) {
        // Execute system action
        switch (action) {
            case 'show_help':
                this.showHelp();
                break;
                
            case 'show_settings':
                this.showSettings();
                break;
                
            case 'show_monitor':
                this.showMonitor();
                break;
                
            case 'show_advanced':
                this.showAdvanced();
                break;
                
            case 'back':
                this.switchMode('cognitive');
                break;
        }
    }
    
    handleFunctionKey(fNumber) {
        switch (fNumber) {
            case 1:
                this.showHelp();
                break;
            case 2:
                this.showSettings();
                break;
            case 3:
                this.showMonitor();
                break;
            case 12:
                this.showAdvanced();
                break;
        }
    }
    
    showHelp() {
        window.dispatchEvent(new CustomEvent('show-help', {
            detail: { timestamp: Date.now() }
        }));
    }
    
    showSettings() {
        window.dispatchEvent(new CustomEvent('show-settings', {
            detail: { timestamp: Date.now() }
        }));
    }
    
    showMonitor() {
        window.dispatchEvent(new CustomEvent('show-monitor', {
            detail: { timestamp: Date.now() }
        }));
    }
    
    showAdvanced() {
        window.dispatchEvent(new CustomEvent('show-advanced', {
            detail: { timestamp: Date.now() }
        }));
    }
    
    handleUtilityModeKey(key, modifiers) {
        // Utility mode key handling
        if (key === 'M' && modifiers.ctrl) {
            this.switchMode('system');
            return;
        }
    }
    
    switchMode(newMode) {
        if (!this.config.navigationModes.includes(newMode)) return;
        
        const oldMode = this.state.currentMode;
        
        // Exit old mode
        const exitHandler = this.modeTransitions[oldMode]?.exit;
        if (exitHandler) exitHandler();
        
        // Update state
        this.state.currentMode = newMode;
        this.state.modeHistory.push({
            from: oldMode,
            to: newMode,
            timestamp: Date.now()
        });
        
        // Limit history size
        if (this.state.modeHistory.length > 10) {
            this.state.modeHistory.shift();
        }
        
        // Enter new mode
        const enterHandler = this.modeTransitions[newMode]?.enter;
        if (enterHandler) enterHandler();
        
        // Update focus targets
        this.updateFocusForMode(newMode);
        
        // Announce mode change
        this.announceFocusChange(`Switched to ${newMode} mode`);
        
        // Show overlay for mode change
        this.showKeyboardOverlay();
    }
    
    updateFocusForMode(mode) {
        // Update which focus targets are accessible
        this.focusTargets.forEach(target => {
            const type = target.dataset.navType;
            let shouldBeFocusable = false;
            
            switch (mode) {
                case 'cognitive':
                    shouldBeFocusable = type === 'cognitive_state' || type === 'navigation_mode';
                    break;
                    
                case 'pattern':
                    shouldBeFocusable = type === 'navigation_mode';
                    break;
                    
                case 'system':
                    shouldBeFocusable = type === 'system_action' || type === 'navigation_mode';
                    break;
                    
                case 'utility':
                    shouldBeFocusable = type === 'system_action';
                    break;
            }
            
            target.tabIndex = shouldBeFocusable ? '0' : '-1';
        });
        
        // Set initial focus
        this.setInitialFocusForMode(mode);
    }
    
    setInitialFocusForMode(mode) {
        let initialFocusId;
        
        switch (mode) {
            case 'cognitive':
                initialFocusId = 'cognitive-target-focus';
                break;
                
            case 'pattern':
                initialFocusId = 'mode-target-pattern';
                break;
                
            case 'system':
                initialFocusId = 'system-target-help';
                break;
                
            case 'utility':
                initialFocusId = 'system-target-settings';
                break;
        }
        
        const target = document.getElementById(initialFocusId);
        if (target) {
            setTimeout(() => target.focus(), 100);
        }
    }
    
    enterCognitiveMode() {
        // Setup cognitive mode
        this.state.navigationContext = {
            currentNode: 'focus-node',
            nodeType: 'cognitive_state',
            state: 'focus',
            timestamp: Date.now()
        };
        
        // Announce entry
        this.announceFocusChange('Entered cognitive navigation mode');
    }
    
    exitCognitiveMode() {
        // Clean up cognitive mode
        this.state.navigationContext = null;
    }
    
    enterPatternMode() {
        this.announceFocusChange('Entered pattern navigation mode');
    }
    
    exitPatternMode() {
        // Pattern mode cleanup
    }
    
    enterSystemMode() {
        this.announceFocusChange('Entered system navigation mode');
    }
    
    exitSystemMode() {
        // System mode cleanup
    }
    
    enterUtilityMode() {
        this.announceFocusChange('Entered utility navigation mode');
    }
    
    exitUtilityMode() {
        // Utility mode cleanup
    }
    
    handleFocusChange(config) {
        // Update focus stack
        this.state.focusStack.push({
            id: config.id,
            type: config.type,
            target: config.state || config.mode || config.action,
            timestamp: Date.now()
        });
        
        // Limit stack size
        if (this.state.focusStack.length > 20) {
            this.state.focusStack.shift();
        }
        
        // Update current focus
        this.state.currentFocus = config.id;
        
        // Provide auditory feedback for focus change
        this.provideFocusFeedback(config);
    }
    
    provideFocusFeedback(config) {
        // Play subtle audio cue for focus change
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        // Different frequencies for different focus types
        let frequency = 440; // Default A4
        
        switch (config.type) {
            case 'cognitive_state':
                frequency = 523.25; // C5
                break;
            case 'navigation_mode':
                frequency = 659.25; // E5
                break;
            case 'system_action':
                frequency = 392; // G4
                break;
        }
        
        oscillator.frequency.value = frequency;
        oscillator.type = 'sine';
        
        gainNode.gain.value = 0.1;
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.1);
        
        oscillator.start();
        oscillator.stop(audioContext.currentTime + 0.1);
    }
    
    activateFocusTarget(config) {
        // Activate the focused target
        window.dispatchEvent(new CustomEvent('activate-navigation-target', {
            detail: {
                ...config,
                timestamp: Date.now()
            }
        }));
        
        // Provide activation feedback
        this.announceFocusChange(`Activated ${config.label}`);
    }
    
    handleFocusIn(event) {
        // Track focus changes
        const target = event.target;
        if (target.dataset.navType) {
            this.state.currentFocus = target.id;
        }
    }
    
    handleFocusOut(event) {
        // Handle focus loss
        // Could implement focus recovery logic here
    }
    
    announceFocusChange(message) {
        // Announce focus changes for screen readers
        const announcement = new CustomEvent('accessibility-announcement', {
            detail: {
                message: message,
                priority: 'low',
                politeness: 'polite'
            }
        });
        
        window.dispatchEvent(announcement);
    }
    
    isKeyHandled(event) {
        // Check if key should be handled by navigation system
        const handledKeys = new Set([
            'Tab', 'Enter', 'Space', 'Escape', 'ArrowUp', 'ArrowDown', 
            'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End',
            'Delete', 'Insert', 'F1', 'F2', 'F3', 'F12'
        ]);
        
        // Add cognitive mapping keys
        Object.values(this.config.cognitiveMapping).forEach(mapping => {
            handledKeys.add(mapping.key.toUpperCase());
        });
        
        // Add mode switching keys
        if (event.ctrlKey && event.key.toLowerCase() === 'm') {
            return true;
        }
        
        // Add chord keys
        if (event.ctrlKey || event.shiftKey || event.altKey) {
            return true;
        }
        
        return handledKeys.has(event.key);
    }
    
    loadAdaptationData() {
        // Load learned adaptations
        try {
            const saved = localStorage.getItem('eidolon-keyboard-adaptation');
            if (saved) {
                const data = JSON.parse(saved);
                this.state.userAdaptation.learnedShortcuts = new Map(data.learnedShortcuts);
                this.state.userAdaptation.preferenceWeights = data.preferenceWeights;
            }
        } catch (e) {
            console.warn('Could not load keyboard adaptation data:', e);
        }
    }
    
    saveAdaptationData() {
        // Save learned adaptations
        try {
            const data = {
                learnedShortcuts: Array.from(this.state.userAdaptation.learnedShortcuts.entries()),
                preferenceWeights: this.state.userAdaptation.preferenceWeights
            };
            localStorage.setItem('eidolon-keyboard-adaptation', JSON.stringify(data));
        } catch (e) {
            console.warn('Could not save keyboard adaptation data:', e);
        }
    }
    
    getDiagnostics() {
        return {
            state: {
                currentMode: this.state.currentMode,
                modeHistory: this.state.modeHistory.length,
                focusStack: this.state.focusStack.length,
                currentFocus: this.state.currentFocus,
                pressedKeys: Array.from(this.state.pressedKeys),
                chordBuffer: this.chordBuffer.length
            },
            config: {
                navigationModes: this.config.navigationModes,
                focusTrapsEnabled: this.config.focusTrapsEnabled
            },
            adaptation: {
                learnedShortcuts: this.state.userAdaptation.learnedShortcuts.size,
                adaptationRate: this.state.userAdaptation.adaptationRate
            }
        };
    }
    
    destroy() {
        // Clean up event listeners
        document.removeEventListener('keydown', this.handleKeyDown);
        document.removeEventListener('keyup', this.handleKeyUp);
        
        // Remove overlay
        if (this.overlay && this.overlay.parentNode) {
            this.overlay.parentNode.removeChild(this.overlay);
        }
        
        // Remove focus targets
        this.focusTargets.forEach(target => {
            if (target.parentNode) {
                target.parentNode.removeChild(target);
            }
        });
        
        // Save adaptation data
        this.saveAdaptationData();
    }
}

// Helper classes
class CognitiveFocusManager {
    constructor() {
        this.focusHistory = [];
        this.focusWeights = new Map();
    }
    
    recordFocus(target, duration) {
        this.focusHistory.push({
            target,
            duration,
            timestamp: Date.now()
        });
        
        // Update weights
        const currentWeight = this.focusWeights.get(target) || 0;
        this.focusWeights.set(target, currentWeight + duration);
        
        // Limit history
        if (this.focusHistory.length > 100) {
            this.focusHistory.shift();
        }
    }
    
    getPreferredFocus() {
        // Return most frequently focused target
        let maxWeight = 0;
        let preferredTarget = null;
        
        for (const [target, weight] of this.focusWeights) {
            if (weight > maxWeight) {
                maxWeight = weight;
                preferredTarget = target;
            }
        }
        
        return preferredTarget;
    }
    
    getFocusPattern() {
        // Analyze focus patterns
        const pattern = {
            totalFocusTime: Array.from(this.focusWeights.values()).reduce((a, b) => a + b, 0),
            uniqueTargets: this.focusWeights.size,
            averageDuration: this.focusHistory.reduce((sum, entry) => sum + entry.duration, 0) / 
                           Math.max(1, this.focusHistory.length),
            recentTargets: this.focusHistory.slice(-5).map(entry => entry.target)
        };
        
        return pattern;
    }
}

class ChordRecognizer {
    constructor() {
        this.activeChords = new Set();
        this.chordHistory = [];
    }
    
    recognize(pressedKeys) {
        // Convert pressed keys to chord signature
        const signature = Array.from(pressedKeys).sort().join('+');
        
        // Check if this is a known chord
        const isChord = pressedKeys.size >= 2;
        
        if (isChord && !this.activeChords.has(signature)) {
            this.activeChords.add(signature);
            this.chordHistory.push({
                signature,
                keys: Array.from(pressedKeys),
                timestamp: Date.now()
            });
            
            return signature;
        }
        
        return null;
    }
    
    clear() {
        this.activeChords.clear();
    }
    
    getChordStatistics() {
        const stats = {
            totalChords: this.chordHistory.length,
            uniqueChords: new Set(this.chordHistory.map(chord => chord.signature)).size,
            averageChordSize: this.chordHistory.reduce((sum, chord) => sum + chord.keys.length, 0) / 
                            Math.max(1, this.chordHistory.length)
        };
        
        return stats;
    }
}

class ModeHandler {
    constructor() {
        this.modeStates = new Map();
        this.transitionHistory = [];
    }
    
    handleTransition(from, to, context) {
        const transition = {
            from,
            to,
            context,
            timestamp: Date.now()
        };
        
        this.transitionHistory.push(transition);
        
        // Limit history
        if (this.transitionHistory.length > 50) {
            this.transitionHistory.shift();
        }
        
        // Update mode state
        this.modeStates.set(to, {
            entered: Date.now(),
            context
        });
        
        return transition;
    }
    
    getTimeInMode(mode) {
        const state = this.modeStates.get(mode);
        if (!state) return 0;
        
        return Date.now() - state.entered;
    }
    
    getTransitionPattern() {
        const pattern = {
            totalTransitions: this.transitionHistory.length,
            modeDistribution: {},
            averageTimeBetweenTransitions: 0
        };
        
        // Calculate mode distribution
        this.transitionHistory.forEach(transition => {
            pattern.modeDistribution[transition.to] = (pattern.modeDistribution[transition.to] || 0) + 1;
        });
        
        // Calculate average time between transitions
        if (this.transitionHistory.length >= 2) {
            let totalTime = 0;
            for (let i = 1; i < this.transitionHistory.length; i++) {
                totalTime += this.transitionHistory[i].timestamp - this.transitionHistory[i-1].timestamp;
            }
            pattern.averageTimeBetweenTransitions = totalTime / (this.transitionHistory.length - 1);
        }
        
        return pattern;
    }
}

class AdaptationEngine {
    constructor() {
        this.keyPressHistory = [];
        this.shortcutUsage = new Map();
        this.adaptationRate = 0.1;
    }
    
    recordKeyPress(event, mode) {
        const keyPress = {
            key: event.key,
            code: event.code,
            mode,
            modifiers: {
                ctrl: event.ctrlKey,
                shift: event.shiftKey,
                alt: event.altKey,
                meta: event.metaKey
            },
            timestamp: Date.now()
        };
        
        this.keyPressHistory.push(keyPress);
        
        // Update shortcut usage
        const shortcut = this.getShortcutSignature(event);
        const currentUsage = this.shortcutUsage.get(shortcut) || { count: 0, lastUsed: 0 };
        currentUsage.count++;
        currentUsage.lastUsed = Date.now();
        this.shortcutUsage.set(shortcut, currentUsage);
        
        // Limit history
        if (this.keyPressHistory.length > 1000) {
            this.keyPressHistory.shift();
        }
        
        // Limit shortcut tracking
        if (this.shortcutUsage.size > 100) {
            // Remove least recently used
            const entries = Array.from(this.shortcutUsage.entries());
            entries.sort((a, b) => a[1].lastUsed - b[1].lastUsed);
            this.shortcutUsage.delete(entries[0][0]);
        }
    }
    
    getShortcutSignature(event) {
        const parts = [];
        if (event.ctrlKey) parts.push('Ctrl');
        if (event.shiftKey) parts.push('Shift');
        if (event.altKey) parts.push('Alt');
        if (event.metaKey) parts.push('Meta');
        parts.push(event.key);
        return parts.join('+');
    }
    
    getPreferredShortcuts(mode) {
        // Get most used shortcuts for a given mode
        const modeShortcuts = Array.from(this.shortcutUsage.entries())
            .filter(([shortcut, usage]) => {
                // Filter by mode if we had mode tracking
                return true;
            })
            .sort((a, b) => b[1].count - a[1].count)
            .slice(0, 10);
        
        return modeShortcuts.map(([shortcut, usage]) => ({
            shortcut,
            count: usage.count,
            lastUsed: usage.lastUsed
        }));
    }
    
    getTypingPattern() {
        const pattern = {
            totalKeyPresses: this.keyPressHistory.length,
            averageSpeed: this.calculateTypingSpeed(),
            mostUsedKeys: this.getMostUsedKeys(),
            modifierUsage: this.getModifierUsage()
        };
        
        return pattern;
    }
    
    calculateTypingSpeed() {
        if (this.keyPressHistory.length < 2) return 0;
        
        const first = this.keyPressHistory[0];
        const last = this.keyPressHistory[this.keyPressHistory.length - 1];
        const duration = last.timestamp - first.timestamp;
        
        return (this.keyPressHistory.length / duration) * 1000; // keys per second
    }
    
    getMostUsedKeys() {
        const keyCounts = new Map();
        
        this.keyPressHistory.forEach(press => {
            const count = keyCounts.get(press.key) || 0;
            keyCounts.set(press.key, count + 1);
        });
        
        return Array.from(keyCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10);
    }
    
    getModifierUsage() {
        const modifierCounts = {
            ctrl: 0,
            shift: 0,
            alt: 0,
            meta: 0
        };
        
        this.keyPressHistory.forEach(press => {
            if (press.modifiers.ctrl) modifierCounts.ctrl++;
            if (press.modifiers.shift) modifierCounts.shift++;
            if (press.modifiers.alt) modifierCounts.alt++;
            if (press.modifiers.meta) modifierCounts.meta++;
        });
        
        return modifierCounts;
    }
}

export default KeyboardNavigation;