// color-contrast-validator.js
// Real-time WCAG color contrast validation and adaptation for EIDOLON's dynamic interface

class ColorContrastValidator {
    constructor(config = {}) {
        this.config = {
            wcagLevel: 'AA', // 'A', 'AA', 'AAA'
            complianceThreshold: 4.5, // Minimum contrast ratio for AA
            enhancedThreshold: 7.0,   // Minimum contrast ratio for AAA
            largeTextThreshold: 3.1,  // Minimum for large text (AA)
            largeTextEnhanced: 4.5,   // Minimum for large text (AAA)
            textSizeThreshold: 18,    // px for normal text
            largeTextSize: 24,        // px for large text
            boldTextSize: 14,         // px for bold text
            autoFixEnabled: true,
            fixMethod: 'adaptive',    // 'adaptive', 'invert', 'darken', 'lighten'
            monitoringInterval: 2000, // ms
            tolerance: 0.1,           // Allowance for near-compliant colors
            cognitiveAdaptation: true, // Adjust based on cognitive state
            ...config
        };
        
        this.state = {
            violations: new Map(),
            fixedElements: new Map(),
            complianceScore: 1.0,
            contrastHistory: [],
            colorPalette: new Map(),
            elementRegistry: new Map(),
            userPreferences: this.loadPreferences(),
            adaptationContext: {
                cognitiveState: null,
                environmental: null,
                userAdjustments: {}
            }
        };
        
        this.colorCache = new Map();
        this.observer = null;
        this.monitoringActive = false;
        
        this.algorithms = {
            contrast: new ContrastAlgorithm(),
            adaptation: new ColorAdaptationAlgorithm(),
            perception: new ColorPerceptionModel(),
            harmony: new ColorHarmonyEngine()
        };
        
        this.initializeValidator();
    }
    
    initializeValidator() {
        // Create style override container
        this.createStyleOverride();
        
        // Initialize color perception model
        this.algorithms.perception.calibrate();
        
        // Start monitoring
        this.startMonitoring();
        
        // Listen for cognitive state changes
        this.setupEventListeners();
        
        // Initial scan
        this.scheduleValidation();
    }
    
    createStyleOverride() {
        // Create a style element for contrast overrides
        this.styleElement = document.createElement('style');
        this.styleElement.id = 'eidolon-contrast-overrides';
        this.styleElement.textContent = `
            .eidolon-contrast-fixed {
                transition: color 0.3s ease, background-color 0.3s ease;
            }
            
            .eidolon-contrast-violation {
                outline: 2px dashed #ff0000 !important;
                outline-offset: 2px !important;
            }
            
            .eidolon-contrast-highlight {
                animation: contrast-pulse 2s ease-in-out;
            }
            
            @keyframes contrast-pulse {
                0%, 100% { opacity: 1; }
                50% { opacity: 0.7; }
            }
        `;
        
        document.head.appendChild(this.styleElement);
    }
    
    loadPreferences() {
        try {
            const saved = localStorage.getItem('eidolon-contrast-preferences');
            return saved ? JSON.parse(saved) : {
                preferredContrast: 4.5,
                colorBlindness: 'none',
                brightnessPreference: 0.5,
                saturationPreference: 0.7
            };
        } catch (e) {
            console.warn('Could not load contrast preferences:', e);
            return {};
        }
    }
    
    savePreferences() {
        try {
            localStorage.setItem('eidolon-contrast-preferences', 
                JSON.stringify(this.state.userPreferences));
        } catch (e) {
            console.warn('Could not save contrast preferences:', e);
        }
    }
    
    setupEventListeners() {
        // Cognitive state changes
        window.addEventListener('cognitive-state-change', (e) => {
            this.state.adaptationContext.cognitiveState = e.detail;
            this.adaptToCognitiveState(e.detail);
        });
        
        // Environmental changes
        window.addEventListener('environmental-change', (e) => {
            this.state.adaptationContext.environmental = e.detail;
            this.adaptToEnvironment(e.detail);
        });
        
        // User adjustments
        window.addEventListener('contrast-adjustment', (e) => {
            this.handleUserAdjustment(e.detail);
        });
        
        // DOM changes
        this.setupMutationObserver();
        
        // Window resize (affects text size calculations)
        window.addEventListener('resize', () => {
            this.debouncedValidation();
        });
        
        // Screen color scheme changes
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
            this.handleColorSchemeChange(e.matches);
        });
        
        // Reduced motion preference
        window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
            this.handleReducedMotion(e.matches);
        });
        
        // High contrast preference
        window.matchMedia('(prefers-contrast: more)').addEventListener('change', (e) => {
            this.handleHighContrastPreference(e.matches);
        });
    }
    
    setupMutationObserver() {
        this.observer = new MutationObserver((mutations) => {
            const needsValidation = mutations.some(mutation => {
                return mutation.type === 'childList' || 
                       mutation.type === 'attributes' && 
                       (mutation.attributeName === 'style' || 
                        mutation.attributeName === 'class');
            });
            
            if (needsValidation) {
                this.debouncedValidation();
            }
        });
        
        this.observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['style', 'class', 'data-contrast']
        });
    }
    
    startMonitoring() {
        if (this.monitoringActive) return;
        
        this.monitoringActive = true;
        this.monitoringInterval = setInterval(() => {
            this.performValidation();
        }, this.config.monitoringInterval);
    }
    
    stopMonitoring() {
        if (this.monitoringInterval) {
            clearInterval(this.monitoringInterval);
            this.monitoringActive = false;
        }
    }
    
    debouncedValidation() {
        if (this.validationTimeout) {
            clearTimeout(this.validationTimeout);
        }
        
        this.validationTimeout = setTimeout(() => {
            this.performValidation();
        }, 500);
    }
    
    scheduleValidation() {
        // Schedule initial validation after page load
        setTimeout(() => {
            this.performValidation();
        }, 1000);
    }
    
    performValidation() {
        const startTime = performance.now();
        
        // Collect elements to validate
        const elements = this.collectTextElements();
        
        // Validate each element
        const results = this.validateElements(elements);
        
        // Update state
        this.updateViolations(results.violations);
        this.updateComplianceScore(results);
        
        // Apply fixes if enabled
        if (this.config.autoFixEnabled && results.violations.length > 0) {
            this.applyContrastFixes(results.violations);
        }
        
        // Update history
        this.updateValidationHistory(results, performance.now() - startTime);
        
        // Dispatch results
        this.dispatchValidationResults(results);
    }
    
    collectTextElements() {
        const selectors = [
            'p', 'span', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
            'a', 'button', 'label', 'li', 'td', 'th', 'input[type="text"]',
            'input[type="email"]', 'input[type="password"]', 'textarea',
            '[role="button"]', '[role="link"]', '[role="heading"]',
            '[data-text]', '[aria-label]'
        ];
        
        const elements = [];
        const visited = new Set();
        
        selectors.forEach(selector => {
            const found = document.querySelectorAll(selector);
            found.forEach(element => {
                if (!visited.has(element) && this.isVisible(element)) {
                    visited.add(element);
                    elements.push(element);
                }
            });
        });
        
        return elements;
    }
    
    isVisible(element) {
        if (!element) return false;
        
        const style = window.getComputedStyle(element);
        if (style.display === 'none' || 
            style.visibility === 'hidden' || 
            style.opacity === '0') {
            return false;
        }
        
        // Check if element has dimensions
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
            return false;
        }
        
        // Check if element has text content
        const text = this.getTextContent(element);
        if (!text || text.trim().length === 0) {
            return false;
        }
        
        return true;
    }
    
    getTextContent(element) {
        // Get visible text content
        if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
            return element.value || element.placeholder || '';
        }
        
        return element.textContent || 
               element.getAttribute('aria-label') || 
               element.getAttribute('alt') || 
               '';
    }
    
    validateElements(elements) {
        const violations = [];
        const compliant = [];
        const elementsByPriority = [];
        
        elements.forEach(element => {
            const validation = this.validateElement(element);
            
            if (validation.compliant) {
                compliant.push(validation);
            } else {
                violations.push(validation);
                
                // Calculate priority based on severity and element importance
                const priority = this.calculateViolationPriority(validation);
                elementsByPriority.push({ element, validation, priority });
            }
        });
        
        // Sort violations by priority
        elementsByPriority.sort((a, b) => b.priority - a.priority);
        
        return {
            violations: elementsByPriority.map(item => item.validation),
            compliant,
            totalElements: elements.length,
            violationCount: violations.length
        };
    }
    
    validateElement(element) {
        const text = this.getTextContent(element);
        if (!text || text.trim().length === 0) {
            return { element, compliant: true };
        }
        
        // Get colors
        const textColor = this.getTextColor(element);
        const bgColor = this.getBackgroundColor(element);
        
        if (!textColor || !bgColor) {
            return { element, compliant: true };
        }
        
        // Calculate contrast ratio
        const contrastRatio = this.algorithms.contrast.calculate(textColor, bgColor);
        
        // Determine text size category
        const textSize = this.getTextSize(element);
        const isLargeText = this.isLargeText(element, textSize);
        const isBoldText = this.isBoldText(element);
        
        // Get required contrast
        const requiredContrast = this.getRequiredContrast(isLargeText, isBoldText);
        
        // Check compliance
        const compliant = contrastRatio >= (requiredContrast - this.config.tolerance);
        const severity = this.calculateSeverity(contrastRatio, requiredContrast);
        
        const validation = {
            element,
            text,
            textColor,
            bgColor,
            contrastRatio: parseFloat(contrastRatio.toFixed(2)),
            requiredContrast,
            compliant,
            severity,
            textSize,
            isLargeText,
            isBoldText,
            elementType: element.tagName.toLowerCase(),
            position: this.getElementPosition(element),
            context: this.getElementContext(element)
        };
        
        // Cache color pair
        this.cacheColorPair(textColor, bgColor, validation);
        
        return validation;
    }
    
    getTextColor(element) {
        // Get computed text color
        const style = window.getComputedStyle(element);
        let color = style.color;
        
        // Convert to RGB
        color = this.normalizeColor(color);
        
        // Check for transparent or inherited colors
        if (this.isTransparent(color) || color === 'inherit') {
            // Traverse up DOM to find actual color
            return this.findParentColor(element, 'color');
        }
        
        return color;
    }
    
    getBackgroundColor(element) {
        // Traverse up DOM to find background color
        let current = element;
        let bgColor = null;
        
        while (current && current !== document.documentElement) {
            const style = window.getComputedStyle(current);
            let color = style.backgroundColor;
            
            color = this.normalizeColor(color);
            
            if (!this.isTransparent(color) && color !== 'inherit') {
                bgColor = color;
                break;
            }
            
            current = current.parentElement;
        }
        
        // If no background found, use document background
        if (!bgColor || this.isTransparent(bgColor)) {
            const docStyle = window.getComputedStyle(document.documentElement);
            bgColor = this.normalizeColor(docStyle.backgroundColor);
        }
        
        // Fallback to white
        if (this.isTransparent(bgColor)) {
            bgColor = { r: 255, g: 255, b: 255, a: 1 };
        }
        
        return bgColor;
    }
    
    normalizeColor(color) {
        if (!color || color === 'transparent') {
            return { r: 0, g: 0, b: 0, a: 0 };
        }
        
        // Parse color string
        if (typeof color === 'string') {
            return this.parseColorString(color);
        }
        
        // Already an object
        if (color.r !== undefined) {
            return color;
        }
        
        // Default fallback
        return { r: 0, g: 0, b: 0, a: 1 };
    }
    
    parseColorString(colorStr) {
        // Remove whitespace
        colorStr = colorStr.trim().toLowerCase();
        
        // RGB/RGBA
        if (colorStr.startsWith('rgb')) {
            return this.parseRGB(colorStr);
        }
        
        // HEX
        if (colorStr.startsWith('#')) {
            return this.parseHex(colorStr);
        }
        
        // HSL/HSLA
        if (colorStr.startsWith('hsl')) {
            return this.parseHSL(colorStr);
        }
        
        // Named colors
        const namedColor = this.colorNameToRGB(colorStr);
        if (namedColor) {
            return namedColor;
        }
        
        // Default to black
        return { r: 0, g: 0, b: 0, a: 1 };
    }
    
    parseRGB(rgbStr) {
        const match = rgbStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        if (match) {
            return {
                r: parseInt(match[1]),
                g: parseInt(match[2]),
                b: parseInt(match[3]),
                a: match[4] ? parseFloat(match[4]) : 1
            };
        }
        return { r: 0, g: 0, b: 0, a: 1 };
    }
    
    parseHex(hexStr) {
        hexStr = hexStr.replace('#', '');
        
        let r, g, b, a = 1;
        
        if (hexStr.length === 3) {
            r = parseInt(hexStr[0] + hexStr[0], 16);
            g = parseInt(hexStr[1] + hexStr[1], 16);
            b = parseInt(hexStr[2] + hexStr[2], 16);
        } else if (hexStr.length === 6) {
            r = parseInt(hexStr.substr(0, 2), 16);
            g = parseInt(hexStr.substr(2, 2), 16);
            b = parseInt(hexStr.substr(4, 2), 16);
        } else if (hexStr.length === 8) {
            r = parseInt(hexStr.substr(0, 2), 16);
            g = parseInt(hexStr.substr(2, 2), 16);
            b = parseInt(hexStr.substr(4, 2), 16);
            a = parseInt(hexStr.substr(6, 2), 16) / 255;
        } else {
            return { r: 0, g: 0, b: 0, a: 1 };
        }
        
        return { r, g, b, a };
    }
    
    parseHSL(hslStr) {
        const match = hslStr.match(/hsla?\((\d+),\s*([\d.]+)%,\s*([\d.]+)%(?:,\s*([\d.]+))?\)/);
        if (match) {
            const h = parseInt(match[1]) / 360;
            const s = parseFloat(match[2]) / 100;
            const l = parseFloat(match[3]) / 100;
            const a = match[4] ? parseFloat(match[4]) : 1;
            
            // Convert HSL to RGB
            return this.hslToRGB(h, s, l, a);
        }
        return { r: 0, g: 0, b: 0, a: 1 };
    }
    
    hslToRGB(h, s, l, a = 1) {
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
            r: Math.round(r * 255),
            g: Math.round(g * 255),
            b: Math.round(b * 255),
            a
        };
    }
    
    colorNameToRGB(name) {
        const colors = {
            'black': { r: 0, g: 0, b: 0, a: 1 },
            'white': { r: 255, g: 255, b: 255, a: 1 },
            'red': { r: 255, g: 0, b: 0, a: 1 },
            'green': { r: 0, g: 255, b: 0, a: 1 },
            'blue': { r: 0, g: 0, b: 255, a: 1 },
            'yellow': { r: 255, g: 255, b: 0, a: 1 },
            'cyan': { r: 0, g: 255, b: 255, a: 1 },
            'magenta': { r: 255, g: 0, b: 255, a: 1 },
            'gray': { r: 128, g: 128, b: 128, a: 1 },
            'grey': { r: 128, g: 128, b: 128, a: 1 },
            'transparent': { r: 0, g: 0, b: 0, a: 0 }
        };
        
        return colors[name] || null;
    }
    
    isTransparent(color) {
        return color.a === 0 || 
               (color.r === 0 && color.g === 0 && color.b === 0 && color.a === 0);
    }
    
    findParentColor(element, property) {
        let current = element.parentElement;
        
        while (current && current !== document.documentElement) {
            const style = window.getComputedStyle(current);
            const color = style[property];
            
            if (color && color !== 'inherit' && !this.isTransparent(this.normalizeColor(color))) {
                return this.normalizeColor(color);
            }
            
            current = current.parentElement;
        }
        
        // Default based on property
        if (property === 'color') {
            return { r: 0, g: 0, b: 0, a: 1 }; // Black
        } else {
            return { r: 255, g: 255, b: 255, a: 1 }; // White
        }
    }
    
    getTextSize(element) {
        const style = window.getComputedStyle(element);
        const fontSize = parseFloat(style.fontSize);
        
        // Convert to pixels if needed
        if (style.fontSize.includes('em') || style.fontSize.includes('rem')) {
            // Approximate conversion
            return fontSize * 16; // Assuming 16px base
        }
        
        return fontSize;
    }
    
    isLargeText(element, textSize) {
        const style = window.getComputedStyle(element);
        const fontWeight = style.fontWeight;
        
        // WCAG definition of large text:
        // - 18pt (24px) and above for normal weight
        // - 14pt (18.66px) and above for bold weight
        const isBold = fontWeight === 'bold' || 
                      parseInt(fontWeight) >= 700 ||
                      this.isBoldText(element);
        
        if (isBold) {
            return textSize >= this.config.boldTextSize;
        } else {
            return textSize >= this.config.largeTextSize;
        }
    }
    
    isBoldText(element) {
        const style = window.getComputedStyle(element);
        const fontWeight = style.fontWeight;
        
        // Check font weight
        if (fontWeight === 'bold' || parseInt(fontWeight) >= 700) {
            return true;
        }
        
        // Check font family for bold variants
        const fontFamily = style.fontFamily.toLowerCase();
        if (fontFamily.includes('bold') || fontFamily.includes('black')) {
            return true;
        }
        
        // Check element tag
        const boldTags = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'b', 'strong', 'th'];
        if (boldTags.includes(element.tagName.toLowerCase())) {
            return true;
        }
        
        return false;
    }
    
    getRequiredContrast(isLargeText, isBold) {
        switch (this.config.wcagLevel) {
            case 'AAA':
                if (isLargeText || isBold) {
                    return this.config.largeTextEnhanced;
                }
                return this.config.enhancedThreshold;
                
            case 'AA':
            default:
                if (isLargeText || isBold) {
                    return this.config.largeTextThreshold;
                }
                return this.config.complianceThreshold;
        }
    }
    
    calculateSeverity(actualContrast, requiredContrast) {
        const difference = requiredContrast - actualContrast;
        
        if (difference <= 0) {
            return 'none';
        } else if (difference <= 0.5) {
            return 'low';
        } else if (difference <= 1.5) {
            return 'medium';
        } else {
            return 'high';
        }
    }
    
    calculateViolationPriority(validation) {
        let priority = 0;
        
        // Base priority on severity
        switch (validation.severity) {
            case 'high': priority += 100; break;
            case 'medium': priority += 50; break;
            case 'low': priority += 10; break;
        }
        
        // Element importance
        const importantElements = ['button', 'a', 'input', 'label', 'h1', 'h2', 'h3'];
        if (importantElements.includes(validation.elementType)) {
            priority += 30;
        }
        
        // Interactive elements
        if (validation.elementType === 'button' || 
            validation.elementType === 'a' ||
            validation.element.getAttribute('role') === 'button') {
            priority += 40;
        }
        
        // Form elements
        if (validation.elementType === 'input' || 
            validation.elementType === 'textarea' ||
            validation.elementType === 'label') {
            priority += 35;
        }
        
        // Headings
        if (validation.elementType.startsWith('h') && 
            validation.elementType.length === 2) {
            priority += 25;
        }
        
        // Position in viewport
        if (validation.position.inViewport) {
            priority += 20;
        }
        
        // Cognitive importance (from context)
        if (validation.context.cognitiveImportance) {
            priority += validation.context.cognitiveImportance * 10;
        }
        
        return priority;
    }
    
    getElementPosition(element) {
        const rect = element.getBoundingClientRect();
        const viewportHeight = window.innerHeight;
        const viewportWidth = window.innerWidth;
        
        return {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            inViewport: rect.top >= 0 && 
                       rect.left >= 0 && 
                       rect.bottom <= viewportHeight && 
                       rect.right <= viewportWidth,
            area: rect.width * rect.height
        };
    }
    
    getElementContext(element) {
        const context = {
            parentType: element.parentElement?.tagName.toLowerCase(),
            cognitiveImportance: 0,
            interactionFrequency: 0,
            visualProminence: 0
        };
        
        // Check for cognitive importance markers
        const dataImportance = element.getAttribute('data-cognitive-importance');
        if (dataImportance) {
            context.cognitiveImportance = parseFloat(dataImportance);
        }
        
        // Check for interaction patterns
        const interactionCount = this.getElementInteractionCount(element);
        context.interactionFrequency = interactionCount;
        
        // Calculate visual prominence
        context.visualProminence = this.calculateVisualProminence(element);
        
        return context;
    }
    
    getElementInteractionCount(element) {
        // This would track actual interactions in production
        // For now, estimate based on element type
        const interactiveTypes = ['button', 'a', 'input', 'select', 'textarea'];
        return interactiveTypes.includes(element.tagName.toLowerCase()) ? 1 : 0;
    }
    
    calculateVisualProminence(element) {
        const rect = element.getBoundingClientRect();
        const area = rect.width * rect.height;
        const viewportArea = window.innerWidth * window.innerHeight;
        
        // Normalize area to 0-1
        const areaRatio = area / viewportArea;
        
        // Consider font size
        const fontSize = this.getTextSize(element);
        const fontSizeRatio = fontSize / 32; // Normalize to max 32px
        
        // Consider color contrast with surroundings
        const surroundingsContrast = this.getSurroundingsContrast(element);
        
        return (areaRatio * 0.4 + fontSizeRatio * 0.4 + surroundingsContrast * 0.2);
    }
    
    getSurroundingsContrast(element) {
        // Get contrast with immediate parent
        const parent = element.parentElement;
        if (!parent) return 0.5;
        
        const elementColor = this.getTextColor(element);
        const parentBg = this.getBackgroundColor(parent);
        
        if (!elementColor || !parentBg) return 0.5;
        
        const contrast = this.algorithms.contrast.calculate(elementColor, parentBg);
        
        // Normalize to 0-1 (assuming contrast range 1-21)
        return (contrast - 1) / 20;
    }
    
    cacheColorPair(textColor, bgColor, validation) {
        const key = `${this.colorToString(textColor)}_${this.colorToString(bgColor)}`;
        
        if (!this.colorCache.has(key)) {
            this.colorCache.set(key, {
                textColor,
                bgColor,
                contrastRatio: validation.contrastRatio,
                compliant: validation.compliant,
                usageCount: 0,
                lastUsed: Date.now(),
                suggestedFixes: []
            });
        }
        
        const entry = this.colorCache.get(key);
        entry.usageCount++;
        entry.lastUsed = Date.now();
    }
    
    colorToString(color) {
        if (color.a === 1) {
            return `rgb(${color.r},${color.g},${color.b})`;
        } else {
            return `rgba(${color.r},${color.g},${color.b},${color.a.toFixed(2)})`;
        }
    }
    
    updateViolations(newViolations) {
        // Clear previous violations
        this.state.violations.clear();
        
        // Add new violations
        newViolations.forEach(violation => {
            const elementId = this.getElementId(violation.element);
            this.state.violations.set(elementId, {
                ...violation,
                timestamp: Date.now(),
                fixed: false
            });
        });
        
        // Mark fixed elements that are no longer violations
        this.updateFixedElements();
    }
    
    updateFixedElements() {
        const stillFixed = new Map();
        
        for (const [elementId, fix] of this.state.fixedElements) {
            const element = this.getElementById(elementId);
            if (element && this.isElementFixed(element)) {
                stillFixed.set(elementId, fix);
            }
        }
        
        this.state.fixedElements = stillFixed;
    }
    
    isElementFixed(element) {
        const validation = this.validateElement(element);
        return validation.compliant;
    }
    
    getElementId(element) {
        if (element.id) {
            return element.id;
        }
        
        // Generate a unique ID based on element's position in DOM
        const path = [];
        let current = element;
        
        while (current && current !== document.body) {
            const parent = current.parentElement;
            if (parent) {
                const index = Array.from(parent.children).indexOf(current);
                path.unshift(`${current.tagName.toLowerCase()}:${index}`);
            }
            current = parent;
        }
        
        return `element_${path.join('_')}`;
    }
    
    getElementById(elementId) {
        if (elementId.startsWith('element_')) {
            const path = elementId.replace('element_', '').split('_');
            let element = document.body;
            
            for (const segment of path) {
                const [tag, index] = segment.split(':');
                const children = Array.from(element.children).filter(child => 
                    child.tagName.toLowerCase() === tag
                );
                
                if (children[index]) {
                    element = children[index];
                } else {
                    return null;
                }
            }
            
            return element;
        } else {
            return document.getElementById(elementId);
        }
    }
    
    updateComplianceScore(results) {
        const total = results.totalElements;
        const compliant = total - results.violationCount;
        
        if (total > 0) {
            this.state.complianceScore = compliant / total;
        } else {
            this.state.complianceScore = 1.0;
        }
    }
    
    updateValidationHistory(results, duration) {
        const entry = {
            timestamp: Date.now(),
            duration,
            totalElements: results.totalElements,
            violationCount: results.violationCount,
            complianceScore: this.state.complianceScore,
            violationsBySeverity: this.countViolationsBySeverity(results.violations)
        };
        
        this.state.contrastHistory.push(entry);
        
        if (this.state.contrastHistory.length > 100) {
            this.state.contrastHistory.shift();
        }
    }
    
    countViolationsBySeverity(violations) {
        const counts = { high: 0, medium: 0, low: 0 };
        
        violations.forEach(violation => {
            if (counts[violation.severity] !== undefined) {
                counts[violation.severity]++;
            }
        });
        
        return counts;
    }
    
    applyContrastFixes(violations) {
        violations.forEach(violation => {
            if (!this.shouldFixViolation(violation)) {
                return;
            }
            
            const fix = this.generateContrastFix(violation);
            if (fix) {
                this.applyFix(violation.element, fix);
            }
        });
    }
    
    shouldFixViolation(violation) {
        // Check if element should be fixed
        const element = violation.element;
        
        // Don't fix elements with data-no-contrast-fix attribute
        if (element.hasAttribute('data-no-contrast-fix')) {
            return false;
        }
        
        // Don't fix elements that are part of complex visualizations
        if (element.closest('[data-cognitive-visualization]')) {
            return false;
        }
        
        // Check cognitive context
        if (this.state.adaptationContext.cognitiveState) {
            const { focus, creativity } = this.state.adaptationContext.cognitiveState;
            
            // Less aggressive fixing during high creativity
            if (creativity > 0.8) {
                return violation.severity === 'high';
            }
            
            // More aggressive fixing during high focus
            if (focus > 0.7) {
                return true;
            }
        }
        
        // Fix based on severity
        return violation.severity !== 'low' || 
               this.config.autoFixEnabled;
    }
    
    generateContrastFix(violation) {
        const { textColor, bgColor, requiredContrast, contrastRatio } = violation;
        
        // Check cache for existing fixes
        const cacheKey = `${this.colorToString(textColor)}_${this.colorToString(bgColor)}`;
        const cached = this.colorCache.get(cacheKey);
        
        if (cached && cached.suggestedFixes.length > 0) {
            // Use cached fix
            return cached.suggestedFixes[0];
        }
        
        // Generate new fix based on configuration
        switch (this.config.fixMethod) {
            case 'invert':
                return this.generateInvertFix(textColor, bgColor, requiredContrast);
                
            case 'darken':
                return this.generateDarkenFix(textColor, bgColor, requiredContrast, contrastRatio);
                
            case 'lighten':
                return this.generateLightenFix(textColor, bgColor, requiredContrast, contrastRatio);
                
            case 'adaptive':
            default:
                return this.generateAdaptiveFix(violation);
        }
    }
    
    generateInvertFix(textColor, bgColor, requiredContrast) {
        // Simply invert colors
        return {
            type: 'invert',
            newTextColor: bgColor,
            newBgColor: textColor,
            method: 'invert'
        };
    }
    
    generateDarkenFix(textColor, bgColor, requiredContrast, currentContrast) {
        // Darken text or lighten background to increase contrast
        const needsMoreContrast = requiredContrast - currentContrast;
        
        if (this.algorithms.contrast.getLuminance(textColor) > 
            this.algorithms.contrast.getLuminance(bgColor)) {
            // Text is lighter than background, darken text
            const newTextColor = this.algorithms.adaptation.darken(
                textColor, 
                needsMoreContrast * 0.3
            );
            
            return {
                type: 'darken-text',
                newTextColor,
                newBgColor: bgColor,
                method: 'darken'
            };
        } else {
            // Text is darker than background, lighten background
            const newBgColor = this.algorithms.adaptation.lighten(
                bgColor,
                needsMoreContrast * 0.3
            );
            
            return {
                type: 'lighten-background',
                newTextColor: textColor,
                newBgColor,
                method: 'lighten'
            };
        }
    }
    
    generateLightenFix(textColor, bgColor, requiredContrast, currentContrast) {
        // Lighten text or darken background
        const needsMoreContrast = requiredContrast - currentContrast;
        
        if (this.algorithms.contrast.getLuminance(textColor) < 
            this.algorithms.contrast.getLuminance(bgColor)) {
            // Text is darker than background, lighten text
            const newTextColor = this.algorithms.adaptation.lighten(
                textColor,
                needsMoreContrast * 0.3
            );
            
            return {
                type: 'lighten-text',
                newTextColor,
                newBgColor: bgColor,
                method: 'lighten'
            };
        } else {
            // Text is lighter than background, darken background
            const newBgColor = this.algorithms.adaptation.darken(
                bgColor,
                needsMoreContrast * 0.3
            );
            
            return {
                type: 'darken-background',
                newTextColor: textColor,
                newBgColor,
                method: 'darken'
            };
        }
    }
    
    generateAdaptiveFix(violation) {
        // Use color harmony and perception to generate best fix
        const { textColor, bgColor, element, requiredContrast, contrastRatio } = violation;
        
        // Get element context
        const context = this.getElementContext(element);
        
        // Generate multiple potential fixes
        const potentialFixes = [
            this.generateDarkenFix(textColor, bgColor, requiredContrast, contrastRatio),
            this.generateLightenFix(textColor, bgColor, requiredContrast, contrastRatio),
            this.generateInvertFix(textColor, bgColor, requiredContrast)
        ];
        
        // Score each fix
        const scoredFixes = potentialFixes.map(fix => {
            const score = this.scoreFix(fix, context);
            return { fix, score };
        });
        
        // Select best fix
        scoredFixes.sort((a, b) => b.score - a.score);
        
        // Cache the best fix
        const cacheKey = `${this.colorToString(textColor)}_${this.colorToString(bgColor)}`;
        const cached = this.colorCache.get(cacheKey);
        if (cached) {
            cached.suggestedFixes = scoredFixes.map(sf => sf.fix);
        }
        
        return scoredFixes[0].fix;
    }
    
    scoreFix(fix, context) {
        let score = 0;
        
        // Color harmony score
        const harmonyScore = this.algorithms.harmony.evaluate(
            fix.newTextColor, 
            fix.newBgColor
        );
        score += harmonyScore * 0.4;
        
        // Contrast improvement score
        const newContrast = this.algorithms.contrast.calculate(
            fix.newTextColor, 
            fix.newBgColor
        );
        const contrastScore = Math.min(1, newContrast / 21); // Normalize to 0-1
        score += contrastScore * 0.3;
        
        // Preservation score (how much original colors are preserved)
        const preservationScore = this.calculatePreservationScore(fix);
        score += preservationScore * 0.2;
        
        // Contextual appropriateness
        const contextScore = this.evaluateContextualAppropriateness(fix, context);
        score += contextScore * 0.1;
        
        return score;
    }
    
    calculatePreservationScore(fix) {
        // Calculate how much the fix preserves original colors
        // Simple implementation: inverse of color change magnitude
        const textChange = this.colorDistance(fix.originalTextColor, fix.newTextColor);
        const bgChange = this.colorDistance(fix.originalBgColor, fix.newBgColor);
        
        const maxDistance = Math.sqrt(3 * 255 * 255); // Max RGB distance
        const textPreservation = 1 - (textChange / maxDistance);
        const bgPreservation = 1 - (bgChange / maxDistance);
        
        return (textPreservation + bgPreservation) / 2;
    }
    
    colorDistance(color1, color2) {
        const dr = color1.r - color2.r;
        const dg = color1.g - color2.g;
        const db = color1.b - color2.b;
        
        return Math.sqrt(dr * dr + dg * dg + db * db);
    }
    
    evaluateContextualAppropriateness(fix, context) {
        // Evaluate if fix is appropriate for element context
        let score = 0.5; // Neutral base
        
        // Interactive elements should have clear, distinct colors
        if (context.interactionFrequency > 0) {
            const contrast = this.algorithms.contrast.calculate(
                fix.newTextColor, 
                fix.newBgColor
            );
            if (contrast > 7) score += 0.3;
        }
        
        // Consider cognitive importance
        if (context.cognitiveImportance > 0.7) {
            // Important elements should maintain brand colors if possible
            // This is simplified - would check against brand palette in production
            score += 0.2;
        }
        
        return Math.min(1, score);
    }
    
    applyFix(element, fix) {
        if (!element || !fix) return;
        
        const elementId = this.getElementId(element);
        
        // Mark element as fixed
        this.state.fixedElements.set(elementId, {
            fix,
            appliedAt: Date.now(),
            originalStyle: this.getOriginalStyle(element)
        });
        
        // Add CSS class for styling
        element.classList.add('eidolon-contrast-fixed');
        
        // Apply the fix
        switch (fix.type) {
            case 'invert':
            case 'darken-text':
            case 'lighten-text':
                element.style.color = this.colorToCSS(fix.newTextColor);
                break;
                
            case 'lighten-background':
            case 'darken-background':
                element.style.backgroundColor = this.colorToCSS(fix.newBgColor);
                break;
        }
        
        // Add data attribute for tracking
        element.setAttribute('data-contrast-fixed', 'true');
        element.setAttribute('data-contrast-method', fix.method);
        
        // Dispatch fix applied event
        this.dispatchFixApplied(element, fix);
    }
    
    getOriginalStyle(element) {
        return {
            color: element.style.color,
            backgroundColor: element.style.backgroundColor,
            className: element.className
        };
    }
    
    colorToCSS(color) {
        if (color.a === 1) {
            return `rgb(${color.r}, ${color.g}, ${color.b})`;
        } else {
            return `rgba(${color.r}, ${color.g}, ${color.b}, ${color.a})`;
        }
    }
    
    dispatchFixApplied(element, fix) {
        const event = new CustomEvent('contrast-fix-applied', {
            detail: {
                element,
                fix,
                timestamp: Date.now()
            }
        });
        
        window.dispatchEvent(event);
    }
    
    dispatchValidationResults(results) {
        const event = new CustomEvent('contrast-validation-results', {
            detail: {
                ...results,
                complianceScore: this.state.complianceScore,
                timestamp: Date.now(),
                violationsBySeverity: this.countViolationsBySeverity(results.violations)
            }
        });
        
        window.dispatchEvent(event);
    }
    
    adaptToCognitiveState(state) {
        if (!this.config.cognitiveAdaptation) return;
        
        const { focus, creativity, engagement, entropy } = state;
        
        // Adjust validation parameters based on cognitive state
        if (focus > 0.8) {
            // High focus: stricter compliance
            this.config.tolerance = 0.05;
            this.config.autoFixEnabled = true;
        } else if (creativity > 0.7) {
            // High creativity: more tolerant to allow creative expression
            this.config.tolerance = 0.2;
            this.config.autoFixEnabled = false;
        } else if (entropy > 0.6) {
            // High entropy: adaptive fixing
            this.config.fixMethod = 'adaptive';
        }
        
        // Re-validate with new parameters
        this.debouncedValidation();
    }
    
    adaptToEnvironment(environment) {
        if (!environment) return;
        
        const { light, timeOfDay } = environment;
        
        // Adjust for lighting conditions
        if (light < 0.3) { // Low light
            // Prefer higher contrast in low light
            this.config.complianceThreshold = Math.max(4.5, this.config.complianceThreshold);
            this.config.enhancedThreshold = Math.max(7.0, this.config.enhancedThreshold);
        } else if (light > 0.7) { // Bright light
            // Can be more tolerant in good lighting
            this.config.tolerance = 0.15;
        }
        
        // Time of day adjustments
        if (timeOfDay === 'night') {
            // Prefer darker themes at night
            this.preferDarkTheme();
        }
    }
    
    preferDarkTheme() {
        // Adjust color preferences for dark theme
        this.state.userPreferences.brightnessPreference = 0.3;
        this.savePreferences();
    }
    
    handleUserAdjustment(adjustment) {
        const { type, value } = adjustment;
        
        switch (type) {
            case 'contrast':
                this.config.complianceThreshold = value;
                break;
                
            case 'brightness':
                this.state.userPreferences.brightnessPreference = value;
                this.adjustBrightness(value);
                break;
                
            case 'saturation':
                this.state.userPreferences.saturationPreference = value;
                this.adjustSaturation(value);
                break;
        }
        
        this.savePreferences();
        this.debouncedValidation();
    }
    
    adjustBrightness(level) {
        // Adjust overall brightness
        document.documentElement.style.setProperty(
            '--brightness-filter', 
            `brightness(${0.5 + level * 0.5})`
        );
    }
    
    adjustSaturation(level) {
        // Adjust color saturation
        document.documentElement.style.setProperty(
            '--saturation-filter',
            `saturate(${0.5 + level * 0.5})`
        );
    }
    
    handleColorSchemeChange(isDark) {
        if (isDark) {
            this.preferDarkTheme();
        } else {
            this.state.userPreferences.brightnessPreference = 0.5;
        }
        
        this.debouncedValidation();
    }
    
    handleReducedMotion(reduced) {
        if (reduced) {
            this.styleElement.textContent += `
                .eidolon-contrast-fixed {
                    transition: none !important;
                }
                
                .eidolon-contrast-highlight {
                    animation: none !important;
                }
            `;
        }
    }
    
    handleHighContrastPreference(enabled) {
        if (enabled) {
            this.config.wcagLevel = 'AAA';
            this.config.complianceThreshold = 7.0;
            this.config.enhancedThreshold = 7.0;
        }
        
        this.debouncedValidation();
    }
    
    highlightViolations() {
        // Visually highlight contrast violations
        this.state.violations.forEach((violation, elementId) => {
            const element = this.getElementById(elementId);
            if (element) {
                element.classList.add('eidolon-contrast-violation');
                element.classList.add('eidolon-contrast-highlight');
                
                // Remove highlight after animation
                setTimeout(() => {
                    element.classList.remove('eidolon-contrast-highlight');
                }, 2000);
            }
        });
    }
    
    getViolationReport() {
        const violations = Array.from(this.state.violations.values());
        
        return {
            timestamp: Date.now(),
            totalViolations: violations.length,
            complianceScore: this.state.complianceScore,
            violationsBySeverity: this.countViolationsBySeverity(violations),
            violationsByElementType: this.groupViolationsByType(violations),
            worstOffenders: this.getWorstOffenders(violations),
            suggestedImprovements: this.generateImprovementSuggestions(violations)
        };
    }
    
    groupViolationsByType(violations) {
        const groups = {};
        
        violations.forEach(violation => {
            const type = violation.elementType;
            if (!groups[type]) groups[type] = 0;
            groups[type]++;
        });
        
        return groups;
    }
    
    getWorstOffenders(violations, limit = 5) {
        return violations
            .sort((a, b) => {
                // Sort by contrast deficit
                const deficitA = a.requiredContrast - a.contrastRatio;
                const deficitB = b.requiredContrast - b.contrastRatio;
                return deficitB - deficitA;
            })
            .slice(0, limit)
            .map(v => ({
                element: v.element.tagName,
                text: v.text.substring(0, 50) + (v.text.length > 50 ? '...' : ''),
                contrastRatio: v.contrastRatio,
                requiredContrast: v.requiredContrast,
                deficit: (v.requiredContrast - v.contrastRatio).toFixed(2)
            }));
    }
    
    generateImprovementSuggestions(violations) {
        const suggestions = [];
        
        // Group similar violations
        const colorPairs = new Map();
        
        violations.forEach(violation => {
            const key = `${this.colorToString(violation.textColor)}_${this.colorToString(violation.bgColor)}`;
            
            if (!colorPairs.has(key)) {
                colorPairs.set(key, {
                    textColor: violation.textColor,
                    bgColor: violation.bgColor,
                    count: 0,
                    averageContrast: 0,
                    elements: []
                });
            }
            
            const pair = colorPairs.get(key);
            pair.count++;
            pair.averageContrast = (pair.averageContrast * (pair.count - 1) + violation.contrastRatio) / pair.count;
            pair.elements.push(violation.elementType);
        });
        
        // Generate suggestions for common color pairs
        colorPairs.forEach((pair, key) => {
            if (pair.count > 2) { // Only suggest for recurring patterns
                const fix = this.generateAdaptiveFix({
                    textColor: pair.textColor,
                    bgColor: pair.bgColor,
                    requiredContrast: this.config.complianceThreshold,
                    contrastRatio: pair.averageContrast
                });
                
                suggestions.push({
                    affectedElements: pair.count,
                    elementTypes: [...new Set(pair.elements)],
                    currentContrast: pair.averageContrast.toFixed(2),
                    suggestedColors: {
                        text: this.colorToCSS(fix.newTextColor),
                        background: this.colorToCSS(fix.newBgColor)
                    },
                    expectedImprovement: (this.algorithms.contrast.calculate(fix.newTextColor, fix.newBgColor) - pair.averageContrast).toFixed(2)
                });
            }
        });
        
        return suggestions;
    }
    
    exportComplianceReport() {
        const report = {
            metadata: {
                generatedAt: new Date().toISOString(),
                validatorVersion: '1.0.0',
                wcagLevel: this.config.wcagLevel
            },
            summary: this.getViolationReport(),
            detailedViolations: Array.from(this.state.violations.values()).map(v => ({
                element: v.element.tagName,
                elementId: v.element.id || this.getElementId(v.element),
                text: v.text,
                textColor: this.colorToString(v.textColor),
                backgroundColor: this.colorToString(v.bgColor),
                contrastRatio: v.contrastRatio,
                requiredContrast: v.requiredContrast,
                severity: v.severity,
                isLargeText: v.isLargeText,
                isBoldText: v.isBoldText,
                position: v.position
            })),
            history: this.state.contrastHistory.slice(-10),
            colorPalette: Array.from(this.colorCache.entries()).map(([key, value]) => ({
                colorPair: key,
                usageCount: value.usageCount,
                compliant: value.compliant,
                contrastRatio: value.contrastRatio
            }))
        };
        
        return report;
    }
    
    getDiagnostics() {
        return {
            state: {
                violations: this.state.violations.size,
                fixedElements: this.state.fixedElements.size,
                complianceScore: this.state.complianceScore,
                colorCache: this.colorCache.size,
                contrastHistory: this.state.contrastHistory.length
            },
            config: {
                wcagLevel: this.config.wcagLevel,
                complianceThreshold: this.config.complianceThreshold,
                autoFixEnabled: this.config.autoFixEnabled,
                fixMethod: this.config.fixMethod,
                monitoringActive: this.monitoringActive
            },
            performance: {
                averageValidationTime: this.calculateAverageValidationTime(),
                cacheHitRate: this.calculateCacheHitRate(),
                fixSuccessRate: this.calculateFixSuccessRate()
            }
        };
    }
    
    calculateAverageValidationTime() {
        if (this.state.contrastHistory.length === 0) return 0;
        
        const totalTime = this.state.contrastHistory.reduce((sum, entry) => sum + entry.duration, 0);
        return totalTime / this.state.contrastHistory.length;
    }
    
    calculateCacheHitRate() {
        const totalValidations = this.state.contrastHistory.reduce((sum, entry) => sum + entry.totalElements, 0);
        const cachedPairs = this.colorCache.size;
        
        return totalValidations > 0 ? cachedPairs / totalValidations : 0;
    }
    
    calculateFixSuccessRate() {
        const fixedCount = this.state.fixedElements.size;
        const totalFixedAttempts = this.state.contrastHistory.reduce((sum, entry) => sum + entry.violationCount, 0);
        
        return totalFixedAttempts > 0 ? fixedCount / totalFixedAttempts : 0;
    }
    
    reset() {
        // Remove all applied fixes
        this.state.fixedElements.forEach((fix, elementId) => {
            const element = this.getElementById(elementId);
            if (element && fix.originalStyle) {
                element.style.color = fix.originalStyle.color;
                element.style.backgroundColor = fix.originalStyle.backgroundColor;
                element.classList.remove('eidolon-contrast-fixed');
                element.removeAttribute('data-contrast-fixed');
                element.removeAttribute('data-contrast-method');
            }
        });
        
        // Clear state
        this.state.violations.clear();
        this.state.fixedElements.clear();
        this.state.complianceScore = 1.0;
        this.state.contrastHistory = [];
        this.colorCache.clear();
        
        // Reset config
        this.config.tolerance = 0.1;
        this.config.autoFixEnabled = true;
        this.config.fixMethod = 'adaptive';
        
        // Re-validate
        this.debouncedValidation();
    }
    
    destroy() {
        // Stop monitoring
        this.stopMonitoring();
        
        // Disconnect observer
        if (this.observer) {
            this.observer.disconnect();
        }
        
        // Remove style element
        if (this.styleElement && this.styleElement.parentNode) {
            this.styleElement.parentNode.removeChild(this.styleElement);
        }
        
        // Remove event listeners
        window.removeEventListener('resize', this.debouncedValidation);
        
        // Save preferences
        this.savePreferences();
        
        // Reset DOM changes
        this.reset();
    }
}

// Algorithm Implementations

class ContrastAlgorithm {
    calculate(color1, color2) {
        const l1 = this.getRelativeLuminance(color1);
        const l2 = this.getRelativeLuminance(color2);
        
        const lighter = Math.max(l1, l2);
        const darker = Math.min(l1, l2);
        
        return (lighter + 0.05) / (darker + 0.05);
    }
    
    getRelativeLuminance(color) {
        const r = this.normalizeChannel(color.r);
        const g = this.normalizeChannel(color.g);
        const b = this.normalizeChannel(color.b);
        
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    
    normalizeChannel(value) {
        let channel = value / 255;
        
        if (channel <= 0.03928) {
            return channel / 12.92;
        } else {
            return Math.pow((channel + 0.055) / 1.055, 2.4);
        }
    }
    
    getLuminance(color) {
        return this.getRelativeLuminance(color);
    }
}

class ColorAdaptationAlgorithm {
    darken(color, amount) {
        const factor = 1 - Math.min(amount, 0.8);
        return {
            r: Math.round(color.r * factor),
            g: Math.round(color.g * factor),
            b: Math.round(color.b * factor),
            a: color.a
        };
    }
    
    lighten(color, amount) {
        const factor = 1 + Math.min(amount, 0.8);
        return {
            r: Math.min(255, Math.round(color.r * factor)),
            g: Math.min(255, Math.round(color.g * factor)),
            b: Math.min(255, Math.round(color.b * factor)),
            a: color.a
        };
    }
    
    adjustContrast(foreground, background, targetContrast) {
        const currentContrast = new ContrastAlgorithm().calculate(foreground, background);
        
        if (currentContrast >= targetContrast) {
            return { foreground, background };
        }
        
        const needsIncrease = targetContrast - currentContrast;
        const isTextLighter = new ContrastAlgorithm().getLuminance(foreground) > 
                              new ContrastAlgorithm().getLuminance(background);
        
        if (isTextLighter) {
            // Darken text or lighten background
            const newForeground = this.darken(foreground, needsIncrease * 0.2);
            const newBackground = this.lighten(background, needsIncrease * 0.1);
            
            return { foreground: newForeground, background: newBackground };
        } else {
            // Lighten text or darken background
            const newForeground = this.lighten(foreground, needsIncrease * 0.2);
            const newBackground = this.darken(background, needsIncrease * 0.1);
            
            return { foreground: newForeground, background: newBackground };
        }
    }
    
    findOptimalColor(baseColor, targetLuminance, maxIterations = 20) {
        let current = { ...baseColor };
        let currentLuminance = new ContrastAlgorithm().getLuminance(current);
        let iteration = 0;
        
        while (Math.abs(currentLuminance - targetLuminance) > 0.01 && iteration < maxIterations) {
            const factor = targetLuminance > currentLuminance ? 1.1 : 0.9;
            
            current = {
                r: Math.min(255, Math.max(0, Math.round(current.r * factor))),
                g: Math.min(255, Math.max(0, Math.round(current.g * factor))),
                b: Math.min(255, Math.max(0, Math.round(current.b * factor))),
                a: current.a
            };
            
            currentLuminance = new ContrastAlgorithm().getLuminance(current);
            iteration++;
        }
        
        return current;
    }
}

class ColorPerceptionModel {
    constructor() {
        this.calibrationData = {
            brightness: 1.0,
            contrast: 1.0,
            colorDeficiency: 'none',
            ageFactor: 1.0
        };
    }
    
    calibrate() {
        // Simulate calibration - in production would use actual user data
        this.calibrationData = {
            brightness: this.estimateBrightnessPreference(),
            contrast: this.estimateContrastSensitivity(),
            colorDeficiency: this.detectColorDeficiency(),
            ageFactor: this.estimateAgeFactor()
        };
    }
    
    estimateBrightnessPreference() {
        // Check system brightness preference
        const isDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
        return isDarkMode ? 0.7 : 1.0;
    }
    
    estimateContrastSensitivity() {
        // Check system contrast preference
        const highContrast = window.matchMedia('(prefers-contrast: more)').matches;
        return highContrast ? 1.3 : 1.0;
    }
    
    detectColorDeficiency() {
        // Simplified detection - would use actual tests in production
        // Check for common color deficiency patterns
        return 'none'; // 'protanopia', 'deuteranopia', 'tritanopia'
    }
    
    estimateAgeFactor() {
        // Simulate age-related vision changes
        // Younger users have better contrast sensitivity
        return 1.0; // Would be adjusted based on user data
    }
    
    adjustForPerception(color) {
        // Adjust color based on perception model
        const adjusted = { ...color };
        
        // Apply brightness adjustment
        adjusted.r = Math.min(255, Math.round(color.r * this.calibrationData.brightness));
        adjusted.g = Math.min(255, Math.round(color.g * this.calibrationData.brightness));
        adjusted.b = Math.min(255, Math.round(color.b * this.calibrationData.brightness));
        
        // Apply color deficiency simulation
        if (this.calibrationData.colorDeficiency !== 'none') {
            return this.simulateColorDeficiency(adjusted, this.calibrationData.colorDeficiency);
        }
        
        return adjusted;
    }
    
    simulateColorDeficiency(color, deficiency) {
        // Simplified color deficiency simulation
        switch (deficiency) {
            case 'protanopia':
                // Red deficiency
                return {
                    r: Math.round(color.r * 0.56667 + color.g * 0.43333 + color.b * 0),
                    g: Math.round(color.r * 0.55833 + color.g * 0.44167 + color.b * 0),
                    b: Math.round(color.r * 0 + color.g * 0.24167 + color.b * 0.75833),
                    a: color.a
                };
                
            case 'deuteranopia':
                // Green deficiency
                return {
                    r: Math.round(color.r * 0.625 + color.g * 0.375 + color.b * 0),
                    g: Math.round(color.r * 0.7 + color.g * 0.3 + color.b * 0),
                    b: Math.round(color.r * 0 + color.g * 0.3 + color.b * 0.7),
                    a: color.a
                };
                
            case 'tritanopia':
                // Blue deficiency
                return {
                    r: Math.round(color.r * 0.95 + color.g * 0.05 + color.b * 0),
                    g: Math.round(color.r * 0 + color.g * 0.43333 + color.b * 0.56667),
                    b: Math.round(color.r * 0 + color.g * 0.475 + color.b * 0.525),
                    a: color.a
                };
                
            default:
                return color;
        }
    }
    
    calculatePerceivedContrast(color1, color2) {
        const adjusted1 = this.adjustForPerception(color1);
        const adjusted2 = this.adjustForPerception(color2);
        
        return new ContrastAlgorithm().calculate(adjusted1, adjusted2);
    }
}

class ColorHarmonyEngine {
    evaluate(color1, color2) {
        let score = 0;
        
        // Complementary harmony
        const complementaryScore = this.evaluateComplementary(color1, color2);
        score = Math.max(score, complementaryScore);
        
        // Analogous harmony
        const analogousScore = this.evaluateAnalogous(color1, color2);
        score = Math.max(score, analogousScore);
        
        // Triadic harmony
        const triadicScore = this.evaluateTriadic(color1, color2);
        score = Math.max(score, triadicScore);
        
        // Monochromatic harmony
        const monochromaticScore = this.evaluateMonochromatic(color1, color2);
        score = Math.max(score, monochromaticScore);
        
        return score;
    }
    
    evaluateComplementary(color1, color2) {
        // Complementary colors are opposite on the color wheel
        const hue1 = this.getHue(color1);
        const hue2 = this.getHue(color2);
        
        const difference = Math.abs(hue1 - hue2);
        const complementarity = 1 - Math.min(difference, 360 - difference) / 180;
        
        return complementarity;
    }
    
    evaluateAnalogous(color1, color2) {
        // Analogous colors are close on the color wheel
        const hue1 = this.getHue(color1);
        const hue2 = this.getHue(color2);
        
        const difference = Math.abs(hue1 - hue2);
        if (difference <= 30 || difference >= 330) {
            return 0.8;
        }
        
        return 0;
    }
    
    evaluateTriadic(color1, color2) {
        // Triadic colors are evenly spaced on the color wheel
        const hue1 = this.getHue(color1);
        const hue2 = this.getHue(color2);
        
        const difference = Math.abs(hue1 - hue2);
        if (Math.abs(difference - 120) <= 15 || Math.abs(difference - 240) <= 15) {
            return 0.7;
        }
        
        return 0;
    }
    
    evaluateMonochromatic(color1, color2) {
        // Monochromatic colors have the same hue, different saturation/brightness
        const hue1 = this.getHue(color1);
        const hue2 = this.getHue(color2);
        
        const hueDifference = Math.abs(hue1 - hue2);
        if (hueDifference <= 10 || hueDifference >= 350) {
            // Same hue, check saturation and brightness difference
            const sat1 = this.getSaturation(color1);
            const sat2 = this.getSaturation(color2);
            const bright1 = this.getBrightness(color1);
            const bright2 = this.getBrightness(color2);
            
            const satDifference = Math.abs(sat1 - sat2);
            const brightDifference = Math.abs(bright1 - bright2);
            
            if (satDifference > 0.2 && brightDifference > 0.2) {
                return 0.9; // Good monochromatic pair
            }
        }
        
        return 0;
    }
    
    getHue(color) {
        const r = color.r / 255;
        const g = color.g / 255;
        const b = color.b / 255;
        
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        
        if (max === min) return 0;
        
        let hue;
        if (max === r) {
            hue = (g - b) / (max - min);
        } else if (max === g) {
            hue = 2 + (b - r) / (max - min);
        } else {
            hue = 4 + (r - g) / (max - min);
        }
        
        hue *= 60;
        if (hue < 0) hue += 360;
        
        return hue;
    }
    
    getSaturation(color) {
        const r = color.r / 255;
        const g = color.g / 255;
        const b = color.b / 255;
        
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        
        if (max === 0) return 0;
        return (max - min) / max;
    }
    
    getBrightness(color) {
        const r = color.r / 255;
        const g = color.g / 255;
        const b = color.b / 255;
        
        return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
    }
    
    suggestHarmoniousColors(baseColor, count = 3) {
        const suggestions = [];
        const baseHue = this.getHue(baseColor);
        
        // Generate complementary color
        const complementaryHue = (baseHue + 180) % 360;
        suggestions.push(this.hueToColor(complementaryHue, baseColor));
        
        // Generate analogous colors
        const analogousHue1 = (baseHue + 30) % 360;
        const analogousHue2 = (baseHue - 30 + 360) % 360;
        suggestions.push(this.hueToColor(analogousHue1, baseColor));
        suggestions.push(this.hueToColor(analogousHue2, baseColor));
        
        return suggestions.slice(0, count);
    }
    
    hueToColor(hue, baseColor) {
        // Convert hue to RGB color, preserving saturation and brightness from base color
        const h = hue / 60;
        const c = 1;
        const x = c * (1 - Math.abs((h % 2) - 1));
        
        let r, g, b;
        
        if (h < 1) {
            [r, g, b] = [c, x, 0];
        } else if (h < 2) {
            [r, g, b] = [x, c, 0];
        } else if (h < 3) {
            [r, g, b] = [0, c, x];
        } else if (h < 4) {
            [r, g, b] = [0, x, c];
        } else if (h < 5) {
            [r, g, b] = [x, 0, c];
        } else {
            [r, g, b] = [c, 0, x];
        }
        
        // Adjust saturation and brightness to match base color
        const baseSat = this.getSaturation(baseColor);
        const baseBright = this.getBrightness(baseColor);
        
        // Convert to final RGB
        return {
            r: Math.round(r * 255),
            g: Math.round(g * 255),
            b: Math.round(b * 255),
            a: baseColor.a
        };
    }
}

export default ColorContrastValidator;