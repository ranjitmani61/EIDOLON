// screen-reader-adapter.js
// Cognitive interface to screen reader bridge for EIDOLON's non-visual experience

class ScreenReaderAdapter {
    constructor(config = {}) {
        this.config = {
            announcementDelay: 100, // ms between announcements
            maxAnnouncements: 5,    // Max simultaneous announcements
            descriptionDepth: 3,    // Level of detail (1=basic, 5=detailed)
            language: 'en-US',
            voiceRate: 1.0,
            voicePitch: 1.0,
            voiceVolume: 1.0,
            ...config
        };
        
        this.state = {
            isActive: false,
            currentFocus: null,
            focusHistory: [],
            announcementQueue: [],
            activeAnnouncements: new Set(),
            virtualDom: this.createVirtualDom(),
            cognitiveContext: null,
            lastInteraction: Date.now(),
            userPreferences: this.loadUserPreferences()
        };
        
        this.cognitiveMapper = new CognitiveMapper();
        this.voiceManager = new VoiceManager();
        this.gestureRecognizer = new GestureRecognizer();
        
        this.initializeAccessibilityTree();
        this.setupEventListeners();
    }
    
    createVirtualDom() {
        // Create a virtual DOM structure for screen readers
        return {
            root: {
                id: 'eidolon-root',
                role: 'main',
                label: 'EIDOLON Cognitive Interface',
                children: new Map(),
                cognitiveRegions: new Map(),
                liveRegions: new Map()
            },
            regions: {
                cognitiveState: this.createCognitiveRegion(),
                patternSpace: this.createPatternRegion(),
                navigationSpace: this.createNavigationRegion(),
                utilitySpace: this.createUtilityRegion()
            }
        };
    }
    
    createCognitiveRegion() {
        return {
            id: 'cognitive-state',
            role: 'region',
            label: 'Cognitive State Monitor',
            description: 'Shows your current cognitive state including focus, creativity, and engagement levels.',
            children: [],
            cognitiveBindings: {
                focus: { 
                    path: ['states', 'cognitive', 'focus'],
                    description: (value) => `Focus level: ${Math.round(value * 100)} percent`
                },
                creativity: {
                    path: ['states', 'cognitive', 'creativity'],
                    description: (value) => `Creativity level: ${Math.round(value * 100)} percent`
                },
                engagement: {
                    path: ['states', 'cognitive', 'engagement'],
                    description: (value) => `Engagement level: ${Math.round(value * 100)} percent`
                },
                entropy: {
                    path: ['states', 'cognitive', 'entropy'],
                    description: (value) => `Cognitive entropy: ${Math.round(value * 100)} percent`
                }
            }
        };
    }
    
    createPatternRegion() {
        return {
            id: 'pattern-space',
            role: 'region',
            label: 'Pattern Space',
            description: 'Interactive pattern visualization area where cognitive patterns emerge and evolve.',
            children: [],
            cognitiveBindings: {
                activePatterns: {
                    path: ['patterns', 'active'],
                    description: (count) => `${count} active pattern${count !== 1 ? 's' : ''} currently evolving`
                },
                patternComplexity: {
                    path: ['patterns', 'averageComplexity'],
                    description: (value) => `Pattern complexity at ${Math.round(value * 100)} percent`
                },
                crystallization: {
                    path: ['patterns', 'crystallizationProgress'],
                    description: (value) => `Crystallization progress: ${Math.round(value * 100)} percent`
                }
            }
        };
    }
    
    createNavigationRegion() {
        return {
            id: 'navigation-space',
            role: 'navigation',
            label: 'Cognitive Navigation',
            description: 'Navigate through cognitive states and patterns using non-traditional methods.',
            children: [
                {
                    id: 'cognitive-explore',
                    role: 'button',
                    label: 'Explore Cognitive Space',
                    description: 'Enter exploration mode to discover patterns through cognitive state changes',
                    keyboardShortcut: 'E',
                    cognitiveTrigger: 'exploration'
                },
                {
                    id: 'pattern-focus',
                    role: 'button',
                    label: 'Focus on Pattern',
                    description: 'Focus attention on the most prominent pattern',
                    keyboardShortcut: 'F',
                    cognitiveTrigger: 'pattern_focus'
                },
                {
                    id: 'state-reset',
                    role: 'button',
                    label: 'Reset Cognitive State',
                    description: 'Return to baseline cognitive state',
                    keyboardShortcut: 'R',
                    cognitiveTrigger: 'reset'
                },
                {
                    id: 'detail-toggle',
                    role: 'switch',
                    label: 'Detail Level',
                    description: 'Toggle between basic and detailed descriptions',
                    keyboardShortcut: 'D',
                    cognitiveTrigger: 'toggle_detail'
                }
            ]
        };
    }
    
    createUtilityRegion() {
        return {
            id: 'utility-space',
            role: 'region',
            label: 'Utility Controls',
            description: 'Accessibility and interface controls',
            children: [
                {
                    id: 'voice-control',
                    role: 'menu',
                    label: 'Voice Settings',
                    description: 'Adjust voice rate, pitch, and volume',
                    children: [
                        {
                            id: 'voice-rate',
                            role: 'slider',
                            label: 'Voice Rate',
                            value: this.config.voiceRate,
                            min: 0.5,
                            max: 2.0,
                            step: 0.1,
                            description: (value) => `Voice rate: ${value.toFixed(1)} times normal`
                        },
                        {
                            id: 'voice-pitch',
                            role: 'slider',
                            label: 'Voice Pitch',
                            value: this.config.voicePitch,
                            min: 0.5,
                            max: 2.0,
                            step: 0.1,
                            description: (value) => `Voice pitch: ${value.toFixed(1)} times normal`
                        },
                        {
                            id: 'voice-volume',
                            role: 'slider',
                            label: 'Voice Volume',
                            value: this.config.voiceVolume,
                            min: 0.0,
                            max: 1.0,
                            step: 0.05,
                            description: (value) => `Voice volume: ${Math.round(value * 100)} percent`
                        }
                    ]
                },
                {
                    id: 'description-depth',
                    role: 'slider',
                    label: 'Description Depth',
                    value: this.config.descriptionDepth,
                    min: 1,
                    max: 5,
                    step: 1,
                    description: (value) => `Description level ${value} of 5`
                },
                {
                    id: 'announcement-frequency',
                    role: 'slider',
                    label: 'Announcement Frequency',
                    value: 1.0,
                    min: 0.1,
                    max: 3.0,
                    step: 0.1,
                    description: (value) => `Announcement frequency: ${value.toFixed(1)} times normal`
                }
            ]
        };
    }
    
    initializeAccessibilityTree() {
        // Inject ARIA attributes and create live regions
        this.injectAriaAttributes();
        this.createLiveRegions();
        
        // Announce initialization
        this.announce({
            message: 'EIDOLON cognitive interface initialized. This is an experimental cognitive computing environment.',
            priority: 'high',
            politeness: 'assertive'
        });
        
        // Initial system description
        setTimeout(() => {
            this.announce({
                message: 'The interface uses cognitive tracking and pattern generation. Navigate using cognitive focus, exploration, and pattern interaction.',
                priority: 'medium',
                politeness: 'polite'
            });
        }, 2000);
    }
    
    injectAriaAttributes() {
        // Create hidden elements for screen reader navigation
        this.createHiddenNavigationElements();
        
        // Add ARIA landmarks
        this.addAriaLandmarks();
        
        // Set up focus traps and navigation boundaries
        this.setupFocusManagement();
    }
    
    createHiddenNavigationElements() {
        // Create off-screen navigation elements for screen readers
        const hiddenContainer = document.createElement('div');
        hiddenContainer.id = 'eidolon-hidden-navigation';
        hiddenContainer.style.cssText = `
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            margin: -1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
        `;
        
        // Add skip link
        const skipLink = document.createElement('a');
        skipLink.href = '#eidolon-main-content';
        skipLink.textContent = 'Skip to main content';
        skipLink.id = 'skip-to-main';
        hiddenContainer.appendChild(skipLink);
        
        // Add hidden headings for structure
        const mainHeading = document.createElement('h1');
        mainHeading.id = 'eidolon-main-heading';
        mainHeading.textContent = 'EIDOLON Cognitive Computing Interface';
        hiddenContainer.appendChild(mainHeading);
        
        document.body.prepend(hiddenContainer);
    }
    
    addAriaLandmarks() {
        // Create landmark roles for screen readers
        const landmarks = [
            { id: 'eidolon-cognitive-main', role: 'main', label: 'Cognitive Processing Area' },
            { id: 'eidolon-pattern-visualization', role: 'region', label: 'Pattern Visualization' },
            { id: 'eidolon-cognitive-controls', role: 'navigation', label: 'Cognitive Controls' },
            { id: 'eidolon-status-feed', role: 'status', label: 'Cognitive Status Updates' },
            { id: 'eidolon-live-alerts', role: 'alert', label: 'Cognitive Alerts' }
        ];
        
        landmarks.forEach(landmark => {
            const element = document.createElement('div');
            element.id = landmark.id;
            element.setAttribute('role', landmark.role);
            element.setAttribute('aria-label', landmark.label);
            element.setAttribute('aria-live', landmark.role === 'status' ? 'polite' : 'off');
            element.style.cssText = 'position: absolute; width: 1px; height: 1px; overflow: hidden;';
            document.body.appendChild(element);
        });
    }
    
    setupFocusManagement() {
        // Create focus traps for cognitive regions
        this.createFocusTraps();
        
        // Set up focus cycling
        this.setupFocusCycling();
        
        // Handle focus for non-traditional elements
        this.setupNonTraditionalFocus();
    }
    
    createFocusTraps() {
        // Create invisible focus traps to keep screen reader within cognitive regions
        const traps = [
            {
                id: 'cognitive-region-trap-before',
                before: '#eidolon-cognitive-main',
                label: 'Exit cognitive processing area'
            },
            {
                id: 'cognitive-region-trap-after',
                after: '#eidolon-cognitive-main',
                label: 'Enter cognitive processing area'
            }
        ];
        
        traps.forEach(trap => {
            const element = document.createElement('div');
            element.id = trap.id;
            element.setAttribute('tabindex', '0');
            element.setAttribute('aria-label', trap.label);
            element.style.cssText = 'position: absolute; width: 1px; height: 1px; overflow: hidden;';
            
            element.addEventListener('focus', (e) => {
                // Redirect focus appropriately
                if (trap.before) {
                    document.querySelector(trap.before)?.focus();
                } else if (trap.after) {
                    document.querySelector(trap.after)?.focus();
                }
            });
            
            document.body.appendChild(element);
        });
    }
    
    setupFocusCycling() {
        // Implement custom focus cycling for cognitive interface
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Tab' || e.key === 'Escape') {
                this.handleFocusNavigation(e);
            }
        });
    }
    
    setupNonTraditionalFocus() {
        // Map cognitive states to focusable elements
        this.createCognitiveFocusTargets();
        
        // Set up gesture-based focus
        this.setupGestureFocus();
    }
    
    createCognitiveFocusTargets() {
        // Create invisible focus targets for cognitive states
        const cognitiveStates = ['focus', 'creativity', 'engagement', 'entropy', 'relaxation', 'agitation'];
        
        cognitiveStates.forEach(state => {
            const target = document.createElement('div');
            target.id = `cognitive-focus-${state}`;
            target.setAttribute('role', 'button');
            target.setAttribute('tabindex', '0');
            target.setAttribute('aria-label', `${state} level`);
            target.setAttribute('data-cognitive-state', state);
            target.style.cssText = 'position: absolute; width: 1px; height: 1px; overflow: hidden;';
            
            target.addEventListener('focus', () => {
                this.handleCognitiveFocus(state);
            });
            
            target.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    this.activateCognitiveState(state);
                }
            });
            
            document.body.appendChild(target);
        });
    }
    
    setupGestureFocus() {
        // Map gestures to focus navigation
        this.gestureRecognizer.on('swipeLeft', () => {
            this.navigateFocus('previous');
        });
        
        this.gestureRecognizer.on('swipeRight', () => {
            this.navigateFocus('next');
        });
        
        this.gestureRecognizer.on('doubleTap', () => {
            this.activateCurrentFocus();
        });
        
        this.gestureRecognizer.on('longPress', () => {
            this.showContextMenu();
        });
    }
    
    setupEventListeners() {
        // Listen for cognitive state changes
        window.addEventListener('cognitive-state-change', (e) => {
            this.handleCognitiveStateChange(e.detail);
        });
        
        // Listen for pattern events
        window.addEventListener('pattern-emergence', (e) => {
            this.handlePatternEvent(e.detail);
        });
        
        // Listen for user interactions
        window.addEventListener('cognitive-interaction', (e) => {
            this.handleUserInteraction(e.detail);
        });
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            this.handleKeyboardShortcuts(e);
        });
        
        // Screen reader detection
        this.detectScreenReader();
    }
    
    detectScreenReader() {
        // Detect if a screen reader is active
        const testElement = document.createElement('div');
        testElement.id = 'screen-reader-test';
        testElement.style.cssText = `
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
        `;
        testElement.textContent = 'Screen reader test';
        document.body.appendChild(testElement);
        
        // Check for screen reader specific behaviors
        setTimeout(() => {
            const computedStyle = window.getComputedStyle(testElement);
            this.state.isActive = computedStyle.visibility === 'hidden' || 
                                 computedStyle.display === 'none' ||
                                 testElement.offsetParent === null;
            
            document.body.removeChild(testElement);
            
            if (this.state.isActive) {
                this.announce({
                    message: 'Screen reader detected. Enhanced accessibility features enabled.',
                    priority: 'high',
                    politeness: 'assertive'
                });
            }
        }, 100);
    }
    
    handleCognitiveStateChange(stateData) {
        // Update cognitive state descriptions
        this.updateCognitiveDescriptions(stateData);
        
        // Announce significant state changes
        this.announceSignificantChanges(stateData);
        
        // Update virtual DOM bindings
        this.updateVirtualDomBindings(stateData);
    }
    
    updateCognitiveDescriptions(stateData) {
        const descriptions = [];
        const threshold = 0.15; // 15% change threshold for announcements
        
        // Check each cognitive metric
        const metrics = ['focus', 'creativity', 'engagement', 'entropy', 'relaxation', 'agitation'];
        
        metrics.forEach(metric => {
            const newValue = stateData[metric] || 0;
            const oldValue = this.state.cognitiveContext?.[metric] || 0;
            const change = Math.abs(newValue - oldValue);
            
            if (change > threshold) {
                const direction = newValue > oldValue ? 'increased' : 'decreased';
                const magnitude = change > 0.3 ? 'significantly' : 
                                 change > 0.15 ? 'moderately' : 'slightly';
                
                descriptions.push({
                    metric,
                    description: `${metric} ${direction} ${magnitude}`,
                    priority: change > 0.3 ? 'high' : 'medium'
                });
            }
        });
        
        // Announce changes
        descriptions.forEach(desc => {
            this.announce({
                message: desc.description,
                priority: desc.priority,
                politeness: 'polite'
            });
        });
        
        // Store current state
        this.state.cognitiveContext = { ...stateData };
    }
    
    announceSignificantChanges(stateData) {
        // Check for major cognitive events
        const events = [];
        
        // High focus (> 80%)
        if (stateData.focus > 0.8) {
            events.push({
                message: 'High focus detected. Entering deep cognitive processing mode.',
                priority: 'high',
                politeness: 'assertive'
            });
        }
        
        // High creativity (> 75%)
        if (stateData.creativity > 0.75) {
            events.push({
                message: 'Creative state activated. New patterns may emerge.',
                priority: 'medium',
                politeness: 'polite'
            });
        }
        
        // Low engagement (< 30%)
        if (stateData.engagement < 0.3) {
            events.push({
                message: 'Low engagement detected. Consider cognitive reset or exploration.',
                priority: 'medium',
                politeness: 'polite'
            });
        }
        
        // High entropy (> 70%)
        if (stateData.entropy > 0.7) {
            events.push({
                message: 'High cognitive entropy. Pattern formation likely.',
                priority: 'medium',
                politeness: 'polite'
            });
        }
        
        // Announce events
        events.forEach(event => {
            this.announce(event);
        });
    }
    
    updateVirtualDomBindings(stateData) {
        // Update all cognitive bindings in virtual DOM
        Object.values(this.state.virtualDom.regions).forEach(region => {
            if (region.cognitiveBindings) {
                Object.entries(region.cognitiveBindings).forEach(([key, binding]) => {
                    // Navigate to value in state data
                    const value = binding.path.reduce((obj, prop) => obj?.[prop], stateData);
                    if (value !== undefined) {
                        binding.currentValue = value;
                        binding.lastUpdated = Date.now();
                        
                        // Update aria attributes if element exists
                        const element = document.getElementById(region.id);
                        if (element) {
                            element.setAttribute('aria-valuenow', value);
                            element.setAttribute('aria-valuetext', binding.description(value));
                        }
                    }
                });
            }
        });
    }
    
    handlePatternEvent(patternData) {
        // Announce pattern events
        const announcements = this.cognitiveMapper.mapPatternToDescription(patternData);
        
        announcements.forEach(announcement => {
            this.announce({
                message: announcement.message,
                priority: announcement.priority,
                politeness: announcement.politeness
            });
        });
        
        // Update pattern region
        this.updatePatternRegion(patternData);
    }
    
    updatePatternRegion(patternData) {
        const region = this.state.virtualDom.regions.patternSpace;
        
        // Update pattern counts
        if (patternData.activePatterns !== undefined) {
            region.cognitiveBindings.activePatterns.currentValue = patternData.activePatterns;
        }
        
        if (patternData.complexity !== undefined) {
            region.cognitiveBindings.patternComplexity.currentValue = patternData.complexity;
        }
        
        if (patternData.crystallizationProgress !== undefined) {
            region.crystallization.currentValue = patternData.crystallizationProgress;
        }
        
        // Announce significant pattern events
        if (patternData.event === 'crystallization') {
            this.announce({
                message: `New pattern crystallized. Complexity: ${Math.round(patternData.complexity * 100)} percent.`,
                priority: 'high',
                politeness: 'assertive'
            });
        }
        
        if (patternData.event === 'mutation') {
            this.announce({
                message: 'Pattern mutated. New structure emerging.',
                priority: 'medium',
                politeness: 'polite'
            });
        }
    }
    
    handleUserInteraction(interactionData) {
        this.state.lastInteraction = Date.now();
        
        // Map interaction to accessibility feedback
        const feedback = this.cognitiveMapper.mapInteractionToFeedback(interactionData);
        
        // Provide haptic/audio feedback if available
        this.provideInteractionFeedback(feedback);
        
        // Announce interaction results
        if (feedback.announcement) {
            this.announce({
                message: feedback.announcement,
                priority: feedback.priority,
                politeness: feedback.politeness
            });
        }
        
        // Update focus if interaction changed it
        if (interactionData.focusTarget) {
            this.setFocus(interactionData.focusTarget);
        }
    }
    
    provideInteractionFeedback(feedback) {
        // Provide multimodal feedback
        if (window.navigator.vibrate && feedback.haptic) {
            window.navigator.vibrate(feedback.haptic);
        }
        
        if (feedback.audio) {
            this.playAudioFeedback(feedback.audio);
        }
        
        if (feedback.visual && !this.state.isActive) {
            this.showVisualFeedback(feedback.visual);
        }
    }
    
    playAudioFeedback(audioConfig) {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.type = audioConfig.type || 'sine';
        oscillator.frequency.value = audioConfig.frequency || 440;
        
        gainNode.gain.value = audioConfig.volume || 0.1;
        gainNode.gain.exponentialRampToValueAtTime(
            0.001,
            audioContext.currentTime + (audioConfig.duration || 0.1)
        );
        
        oscillator.start();
        oscillator.stop(audioContext.currentTime + (audioConfig.duration || 0.1));
    }
    
    showVisualFeedback(visualConfig) {
        // Create temporary visual feedback element
        const feedbackElement = document.createElement('div');
        feedbackElement.style.cssText = `
            position: fixed;
            top: ${visualConfig.y || '50%'};
            left: ${visualConfig.x || '50%'};
            width: ${visualConfig.size || '100px'};
            height: ${visualConfig.size || '100px'};
            background: ${visualConfig.color || 'rgba(0, 150, 255, 0.3)'};
            border-radius: 50%;
            pointer-events: none;
            z-index: 10000;
            transform: translate(-50%, -50%);
            animation: pulse ${visualConfig.duration || 0.5}s ease-out;
        `;
        
        // Add animation
        const style = document.createElement('style');
        style.textContent = `
            @keyframes pulse {
                0% { transform: translate(-50%, -50%) scale(0); opacity: 1; }
                100% { transform: translate(-50%, -50%) scale(1); opacity: 0; }
            }
        `;
        document.head.appendChild(style);
        
        document.body.appendChild(feedbackElement);
        
        setTimeout(() => {
            document.body.removeChild(feedbackElement);
            document.head.removeChild(style);
        }, (visualConfig.duration || 0.5) * 1000);
    }
    
    handleKeyboardShortcuts(event) {
        // Cognitive interface keyboard shortcuts
        const shortcuts = {
            'E': () => this.triggerCognitiveAction('exploration'),
            'F': () => this.triggerCognitiveAction('pattern_focus'),
            'R': () => this.triggerCognitiveAction('reset'),
            'D': () => this.toggleDescriptionDepth(),
            'H': () => this.showHelp(),
            '?': () => this.showHelp(),
            'Escape': () => this.exitCurrentMode(),
            'ArrowUp': () => this.adjustCognitiveState('increase'),
            'ArrowDown': () => this.adjustCognitiveState('decrease'),
            'ArrowLeft': () => this.navigateFocus('previous'),
            'ArrowRight': () => this.navigateFocus('next'),
            'Space': () => this.activateCurrentFocus(),
            'Enter': () => this.activateCurrentFocus(),
            'Tab': (e) => {
                e.preventDefault();
                this.navigateFocus(e.shiftKey ? 'previous' : 'next');
            }
        };
        
        const handler = shortcuts[event.key];
        if (handler) {
            event.preventDefault();
            event.stopPropagation();
            handler(event);
        }
    }
    
    triggerCognitiveAction(action) {
        // Dispatch cognitive action event
        const event = new CustomEvent('cognitive-command', {
            detail: {
                action,
                timestamp: Date.now(),
                source: 'keyboard'
            }
        });
        
        window.dispatchEvent(event);
        
        // Announce action
        this.announce({
            message: `Action triggered: ${action.replace('_', ' ')}`,
            priority: 'medium',
            politeness: 'polite'
        });
    }
    
    toggleDescriptionDepth() {
        this.config.descriptionDepth = this.config.descriptionDepth === 1 ? 3 : 1;
        
        this.announce({
            message: `Description depth set to level ${this.config.descriptionDepth}`,
            priority: 'medium',
            politeness: 'polite'
        });
    }
    
    showHelp() {
        const helpMessage = `
            EIDOLON Cognitive Interface Help:
            Navigation: Use arrow keys to navigate cognitive states
            Space/Enter: Activate current focus
            E: Enter exploration mode
            F: Focus on pattern
            R: Reset cognitive state
            D: Toggle description depth
            H or ?: Show this help
            Escape: Exit current mode
            Tab: Navigate between cognitive regions
        `.replace(/\s+/g, ' ').trim();
        
        this.announce({
            message: helpMessage,
            priority: 'high',
            politeness: 'assertive'
        });
    }
    
    exitCurrentMode() {
        // Exit any active cognitive modes
        window.dispatchEvent(new CustomEvent('exit-mode', {
            detail: { timestamp: Date.now() }
        }));
        
        this.announce({
            message: 'Exited current mode',
            priority: 'medium',
            politeness: 'polite'
        });
    }
    
    adjustCognitiveState(direction) {
        const adjustment = direction === 'increase' ? 0.1 : -0.1;
        
        window.dispatchEvent(new CustomEvent('adjust-cognitive-state', {
            detail: {
                adjustment,
                direction,
                timestamp: Date.now()
            }
        }));
        
        this.announce({
            message: `Cognitive state ${direction}d`,
            priority: 'low',
            politeness: 'polite'
        });
    }
    
    navigateFocus(direction) {
        const focusableElements = Array.from(
            document.querySelectorAll('[tabindex], [role="button"], [role="link"], [role="menuitem"]')
        ).filter(el => 
            el.tabIndex >= 0 && 
            !el.disabled && 
            el.offsetParent !== null
        );
        
        if (focusableElements.length === 0) return;
        
        let currentIndex = focusableElements.indexOf(document.activeElement);
        
        if (direction === 'next') {
            currentIndex = (currentIndex + 1) % focusableElements.length;
        } else {
            currentIndex = currentIndex <= 0 ? focusableElements.length - 1 : currentIndex - 1;
        }
        
        focusableElements[currentIndex].focus();
        
        // Announce focused element
        const label = focusableElements[currentIndex].getAttribute('aria-label') ||
                     focusableElements[currentIndex].textContent ||
                     focusableElements[currentIndex].getAttribute('role');
        
        this.announce({
            message: `Focused on ${label}`,
            priority: 'low',
            politeness: 'off'
        });
    }
    
    setFocus(targetId) {
        const target = document.getElementById(targetId);
        if (target) {
            target.focus();
            this.state.currentFocus = targetId;
            this.state.focusHistory.push(targetId);
            
            if (this.state.focusHistory.length > 10) {
                this.state.focusHistory.shift();
            }
        }
    }
    
    activateCurrentFocus() {
        const current = document.activeElement;
        if (current) {
            current.click();
            
            const label = current.getAttribute('aria-label') ||
                         current.textContent ||
                         current.getAttribute('role');
            
            this.announce({
                message: `Activated ${label}`,
                priority: 'medium',
                politeness: 'polite'
            });
        }
    }
    
    handleCognitiveFocus(state) {
        // Update cognitive focus state
        this.state.currentFocus = `cognitive-state-${state}`;
        
        // Get current value
        const value = this.state.cognitiveContext?.[state] || 0;
        
        this.announce({
            message: `Cognitive state: ${state}, current level: ${Math.round(value * 100)} percent`,
            priority: 'medium',
            politeness: 'polite'
        });
    }
    
    activateCognitiveState(state) {
        window.dispatchEvent(new CustomEvent('activate-cognitive-state', {
            detail: {
                state,
                timestamp: Date.now()
            }
        }));
        
        this.announce({
            message: `Activated ${state} cognitive state`,
            priority: 'medium',
            politeness: 'polite'
        });
    }
    
    announce(announcement) {
        const announcementId = `announcement-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        
        // Add to queue
        this.state.announcementQueue.push({
            id: announcementId,
            ...announcement,
            timestamp: Date.now()
        });
        
        // Process queue
        this.processAnnouncementQueue();
    }
    
    processAnnouncementQueue() {
        if (this.state.announcementQueue.length === 0) return;
        
        // Check if we can announce more
        const availableSlots = this.config.maxAnnouncements - this.state.activeAnnouncements.size;
        if (availableSlots <= 0) return;
        
        // Sort by priority and timestamp
        this.state.announcementQueue.sort((a, b) => {
            const priorityOrder = { high: 0, medium: 1, low: 2 };
            if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
                return priorityOrder[a.priority] - priorityOrder[b.priority];
            }
            return a.timestamp - b.timestamp;
        });
        
        // Announce next items
        const toAnnounce = this.state.announcementQueue.splice(0, availableSlots);
        
        toAnnounce.forEach(item => {
            this.state.activeAnnouncements.add(item.id);
            this.performAnnouncement(item);
        });
    }
    
    performAnnouncement(item) {
        // Use speech synthesis
        if (window.speechSynthesis && this.config.voiceRate > 0) {
            this.voiceManager.speak({
                text: item.message,
                rate: this.config.voiceRate,
                pitch: this.config.voicePitch,
                volume: this.config.voiceVolume,
                lang: this.config.language
            }).then(() => {
                this.state.activeAnnouncements.delete(item.id);
                setTimeout(() => this.processAnnouncementQueue(), this.config.announcementDelay);
            });
        } else {
            // Fallback to aria-live region
            this.useAriaLiveRegion(item);
        }
    }
    
    useAriaLiveRegion(item) {
        const liveRegion = document.getElementById('eidolon-live-alerts');
        if (liveRegion) {
            // Clear previous content
            liveRegion.textContent = '';
            
            // Set politeness
            liveRegion.setAttribute('aria-live', item.politeness);
            
            // Add new message
            setTimeout(() => {
                liveRegion.textContent = item.message;
                
                // Clear after delay
                setTimeout(() => {
                    liveRegion.textContent = '';
                    this.state.activeAnnouncements.delete(item.id);
                    setTimeout(() => this.processAnnouncementQueue(), this.config.announcementDelay);
                }, 3000);
            }, 100);
        }
    }
    
    createLiveRegions() {
        // Create aria-live regions for different politeness levels
        const regions = [
            { id: 'eidolon-assertive', politeness: 'assertive', label: 'Critical alerts' },
            { id: 'eidolon-polite', politeness: 'polite', label: 'Status updates' },
            { id: 'eidolon-off', politeness: 'off', label: 'Hidden updates' }
        ];
        
        regions.forEach(region => {
            const element = document.createElement('div');
            element.id = region.id;
            element.setAttribute('aria-live', region.politeness);
            element.setAttribute('aria-label', region.label);
            element.setAttribute('aria-atomic', 'true');
            element.style.cssText = `
                position: absolute;
                width: 1px;
                height: 1px;
                overflow: hidden;
                clip: rect(0, 0, 0, 0);
                white-space: nowrap;
            `;
            
            document.body.appendChild(element);
            this.state.virtualDom.root.liveRegions.set(region.id, element);
        });
    }
    
    loadUserPreferences() {
        // Load saved accessibility preferences
        try {
            const saved = localStorage.getItem('eidolon-accessibility-preferences');
            return saved ? JSON.parse(saved) : {};
        } catch (e) {
            console.warn('Could not load accessibility preferences:', e);
            return {};
        }
    }
    
    saveUserPreferences() {
        // Save current preferences
        try {
            localStorage.setItem('eidolon-accessibility-preferences', 
                JSON.stringify(this.state.userPreferences));
        } catch (e) {
            console.warn('Could not save accessibility preferences:', e);
        }
    }
    
    getDiagnostics() {
        return {
            state: {
                isActive: this.state.isActive,
                currentFocus: this.state.currentFocus,
                focusHistory: this.state.focusHistory.length,
                announcementQueue: this.state.announcementQueue.length,
                activeAnnouncements: this.state.activeAnnouncements.size,
                lastInteraction: this.state.lastInteraction
            },
            config: {
                descriptionDepth: this.config.descriptionDepth,
                voiceRate: this.config.voiceRate,
                voicePitch: this.config.voicePitch,
                voiceVolume: this.config.voiceVolume
            },
            virtualDom: {
                regions: Object.keys(this.state.virtualDom.regions).length,
                liveRegions: this.state.virtualDom.root.liveRegions.size
            }
        };
    }
    
    destroy() {
        // Clean up event listeners and elements
        this.voiceManager.destroy();
        this.gestureRecognizer.destroy();
        
        // Remove injected elements
        const elements = document.querySelectorAll(
            '#eidolon-hidden-navigation, ' +
            '#eidolon-cognitive-main, ' +
            '#eidolon-pattern-visualization, ' +
            '#eidolon-cognitive-controls, ' +
            '#eidolon-status-feed, ' +
            '#eidolon-live-alerts, ' +
            '#eidolon-assertive, ' +
            '#eidolon-polite, ' +
            '#eidolon-off, ' +
            '[id^="cognitive-focus-"], ' +
            '[id^="cognitive-region-trap-"]'
        );
        
        elements.forEach(el => el.remove());
        
        // Save preferences
        this.saveUserPreferences();
    }
}

// Helper classes
class CognitiveMapper {
    mapPatternToDescription(patternData) {
        const announcements = [];
        
        // Map pattern properties to descriptions
        if (patternData.type === 'quantum') {
            announcements.push({
                message: 'Quantum pattern detected. Superposition state active.',
                priority: 'medium',
                politeness: 'polite'
            });
        } else if (patternData.type === 'fractal') {
            announcements.push({
                message: 'Fractal pattern forming. Self-similar structure emerging.',
                priority: 'medium',
                politeness: 'polite'
            });
        } else if (patternData.type === 'neural') {
            announcements.push({
                message: 'Neural lattice pattern. Network connections forming.',
                priority: 'medium',
                politeness: 'polite'
            });
        }
        
        // Complexity description
        if (patternData.complexity > 0.8) {
            announcements.push({
                message: 'Highly complex pattern structure.',
                priority: 'low',
                politeness: 'polite'
            });
        }
        
        // Stability description
        if (patternData.stability < 0.3) {
            announcements.push({
                message: 'Unstable pattern. May mutate soon.',
                priority: 'medium',
                politeness: 'polite'
            });
        }
        
        return announcements;
    }
    
    mapInteractionToFeedback(interactionData) {
        const feedback = {
            announcement: null,
            priority: 'low',
            politeness: 'polite',
            haptic: null,
            audio: null,
            visual: null
        };
        
        switch (interactionData.type) {
            case 'cognitive_focus':
                feedback.announcement = `Focused on cognitive state: ${interactionData.state}`;
                feedback.haptic = [50];
                feedback.audio = { frequency: 440, duration: 0.1 };
                break;
                
            case 'pattern_interaction':
                feedback.announcement = `Interacting with ${interactionData.patternType} pattern`;
                feedback.haptic = [30, 50, 30];
                feedback.audio = { frequency: 660, duration: 0.2 };
                break;
                
            case 'mode_change':
                feedback.announcement = `Entered ${interactionData.mode} mode`;
                feedback.priority = 'medium';
                feedback.haptic = [100];
                break;
                
            case 'crystallization':
                feedback.announcement = 'Pattern crystallization complete';
                feedback.priority = 'high';
                feedback.haptic = [100, 50, 100];
                feedback.audio = { frequency: 880, duration: 0.3 };
                feedback.visual = { color: '#00ff88', size: 200, duration: 0.5 };
                break;
        }
        
        return feedback;
    }
}

class VoiceManager {
    constructor() {
        this.synthesis = window.speechSynthesis;
        this.voices = [];
        this.currentVoice = null;
        
        this.loadVoices();
    }
    
    loadVoices() {
        if (this.synthesis) {
            this.voices = this.synthesis.getVoices();
            
            // Try to find a natural-sounding voice
            this.currentVoice = this.voices.find(v => 
                v.lang.startsWith('en') && 
                v.name.toLowerCase().includes('natural')
            ) || this.voices[0];
        }
    }
    
    speak(options) {
        return new Promise((resolve, reject) => {
            if (!this.synthesis || !this.currentVoice) {
                reject(new Error('Speech synthesis not available'));
                return;
            }
            
            // Cancel any ongoing speech
            this.synthesis.cancel();
            
            const utterance = new SpeechSynthesisUtterance(options.text);
            utterance.voice = this.currentVoice;
            utterance.rate = options.rate || 1.0;
            utterance.pitch = options.pitch || 1.0;
            utterance.volume = options.volume || 1.0;
            utterance.lang = options.lang || 'en-US';
            
            utterance.onend = resolve;
            utterance.onerror = reject;
            
            this.synthesis.speak(utterance);
        });
    }
    
    destroy() {
        if (this.synthesis) {
            this.synthesis.cancel();
        }
    }
}

class GestureRecognizer {
    constructor() {
        this.handlers = new Map();
        this.setupGestureDetection();
    }
    
    setupGestureDetection() {
        // Simplified gesture detection for accessibility
        // In production, this would use more sophisticated gesture recognition
        
        let touchStartX = 0;
        let touchStartY = 0;
        let touchStartTime = 0;
        let tapCount = 0;
        let tapTimer = null;
        
        document.addEventListener('touchstart', (e) => {
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
            touchStartTime = Date.now();
            
            // Detect double tap
            tapCount++;
            if (tapCount === 1) {
                tapTimer = setTimeout(() => {
                    tapCount = 0;
                    this.trigger('singleTap', { x: touchStartX, y: touchStartY });
                }, 300);
            } else if (tapCount === 2) {
                clearTimeout(tapTimer);
                tapCount = 0;
                this.trigger('doubleTap', { x: touchStartX, y: touchStartY });
            }
        });
        
        document.addEventListener('touchend', (e) => {
            const touchEndX = e.changedTouches[0].clientX;
            const touchEndY = e.changedTouches[0].clientY;
            const touchEndTime = Date.now();
            
            const deltaX = touchEndX - touchStartX;
            const deltaY = touchEndY - touchStartY;
            const duration = touchEndTime - touchStartTime;
            
            // Detect swipes
            if (duration < 500) {
                if (Math.abs(deltaX) > 50 && Math.abs(deltaY) < 30) {
                    if (deltaX > 0) {
                        this.trigger('swipeRight', { deltaX, deltaY, duration });
                    } else {
                        this.trigger('swipeLeft', { deltaX, deltaY, duration });
                    }
                } else if (Math.abs(deltaY) > 50 && Math.abs(deltaX) < 30) {
                    if (deltaY > 0) {
                        this.trigger('swipeDown', { deltaX, deltaY, duration });
                    } else {
                        this.trigger('swipeUp', { deltaX, deltaY, duration });
                    }
                }
            }
            
            // Detect long press
            if (duration > 1000) {
                this.trigger('longPress', { x: touchStartX, y: touchStartY, duration });
            }
        });
    }
    
    on(event, handler) {
        if (!this.handlers.has(event)) {
            this.handlers.set(event, []);
        }
        this.handlers.get(event).push(handler);
    }
    
    trigger(event, data) {
        const handlers = this.handlers.get(event);
        if (handlers) {
            handlers.forEach(handler => handler(data));
        }
    }
    
    destroy() {
        // Clean up event listeners
        this.handlers.clear();
    }
}

export default ScreenReaderAdapter;