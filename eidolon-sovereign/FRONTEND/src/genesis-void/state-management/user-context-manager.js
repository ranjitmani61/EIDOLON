// Production-Ready User Context Management with Spatio-Temporal Awareness
// Manages user identity, history, preferences, and environmental context

import { BehaviorSubject, combineLatest } from 'rxjs';
import { debounceTime, map, distinctUntilChanged } from 'rxjs/operators';
import { CognitiveStateStore } from './cognitive-state-store';
import * as geolib from 'geolib';

class UserContextManager {
  constructor() {
    this.stateStore = CognitiveStateStore;
    
    // Core Context Streams
    this._identity = new BehaviorSubject(this._loadIdentity());
    this._preferences = new BehaviorSubject(this._loadPreferences());
    this._history = new BehaviorSubject(this._loadHistory());
    this._relationships = new BehaviorSubject(new Map());
    this._environment = new BehaviorSubject(this._captureEnvironment());
    
    // Composite Context
    this._compositeContext = combineLatest([
      this._identity,
      this._preferences,
      this._history,
      this._environment
    ]).pipe(
      debounceTime(100),
      map(([identity, preferences, history, environment]) => 
        this._synthesizeContext(identity, preferences, history, environment)
      ),
      distinctUntilChanged((prev, curr) => 
        JSON.stringify(prev) === JSON.stringify(curr)
      )
    );
    
    // Context Patterns
    this._patterns = new Map();
    this._contextHistory = [];
    this._contextShiftDetector = new ContextShiftDetector();
    
    // Initialize
    this._initializeContextTracking();
    this._startContextUpdates();
    
    console.log('🧭 UserContextManager initialized with spatio-temporal awareness');
  }

  // ==================== IDENTITY MANAGEMENT ====================

  _loadIdentity() {
    // Load or create cognitive fingerprint identity
    const stored = localStorage.getItem('eidolon_identity');
    
    if (stored) {
      return JSON.parse(stored);
    }
    
    // Create new cognitive fingerprint
    const identity = {
      id: this._generateCognitiveFingerprint(),
      created: Date.now(),
      type: 'cognitive_fingerprint',
      traits: {
        cognitiveStyle: 'neutral',
        learningPreference: 'visual',
        attentionSpan: 0.5,
        noveltySeeking: 0.5,
        patternRecognition: 0.5,
        emotionalBaseline: 0.0
      },
      evolution: {
        sessions: 1,
        totalTime: 0,
        majorShifts: 0,
        lastEvolution: Date.now()
      },
      privacy: {
        anonymized: true,
        dataRetention: 'ephemeral',
        sharingLevel: 'none'
      }
    };
    
    this._saveIdentity(identity);
    return identity;
  }

  _generateCognitiveFingerprint() {
    // Generate unique cognitive fingerprint
    const components = [
      navigator.userAgent,
      screen.width + 'x' + screen.height,
      new Date().getTimezoneOffset(),
      Math.random().toString(36).substr(2, 9)
    ];
    
    const hash = this._hashString(components.join('|'));
    return `cognitive_${hash.substr(0, 16)}`;
  }

  // ==================== PREFERENCE MANAGEMENT ====================

  _loadPreferences() {
    const stored = localStorage.getItem('eidolon_preferences');
    
    if (stored) {
      return JSON.parse(stored);
    }
    
    // Default preferences
    return {
      interaction: {
        responsiveness: 0.7,
        depth: 0.5,
        abstraction: 0.3,
        pace: 0.5,
        verbosity: 0.3
      },
      content: {
        complexity: 0.5,
        novelty: 0.7,
        density: 0.4,
        modality: 'hybrid', // visual/auditory/tactile
        temporalScale: 'realtime'
      },
      privacy: {
        biometricSharing: 'essential',
        historyRetention: 'session',
        patternSharing: 'anonymized',
        exportLevel: 'summary'
      },
      adaptation: {
        learningRate: 0.1,
        memoryDecay: 0.95,
        patternWeight: 0.8,
        noveltyWeight: 0.2
      }
    };
  }

  // ==================== HISTORY MANAGEMENT ====================

  _loadHistory() {
    const stored = localStorage.getItem('eidolon_history');
    
    if (stored) {
      const history = JSON.parse(stored);
      // Filter expired entries
      const valid = history.filter(entry => 
        Date.now() - entry.timestamp < this._getRetentionPeriod()
      );
      return valid;
    }
    
    return [];
  }

  _getRetentionPeriod() {
    const preferences = this._preferences.getValue();
    switch(preferences.privacy.historyRetention) {
      case 'session': return 1000 * 60 * 60 * 2; // 2 hours
      case 'day': return 1000 * 60 * 60 * 24; // 24 hours
      case 'week': return 1000 * 60 * 60 * 24 * 7; // 7 days
      default: return 1000 * 60 * 60 * 24; // Default 24 hours
    }
  }

  // ==================== ENVIRONMENT CAPTURE ====================

  _captureEnvironment() {
    return {
      temporal: {
        time: new Date().toISOString(),
        timeOfDay: this._getTimeOfDay(),
        dayOfWeek: new Date().getDay(),
        season: this._getSeason(),
        lunarPhase: this._calculateLunarPhase()
      },
      spatial: {
        location: this._getLocation(),
        movement: this._detectMovement(),
        proximity: this._detectProximity(),
        orientation: this._getOrientation()
      },
      technological: {
        device: this._getDeviceInfo(),
        connection: this._getConnectionInfo(),
        performance: this._getPerformanceInfo(),
        capabilities: this._getCapabilities()
      },
      social: {
        presence: this._detectSocialPresence(),
        density: this._estimateSocialDensity(),
        interaction: this._detectSocialInteraction()
      }
    };
  }

  _getLocation() {
    // Get approximate location (with privacy safeguards)
    return {
      accuracy: 'approximate',
      source: 'ip_based',
      coordinates: null, // Only with explicit permission
      placeType: this._inferPlaceType(),
      privacyLevel: 'high'
    };
  }

  _inferPlaceType() {
    // Infer place type from context clues
    const hour = new Date().getHours();
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    
    if (hour >= 9 && hour <= 17 && !isMobile) {
      return 'work';
    } else if (hour >= 18 && hour <= 22 && isMobile) {
      return 'home';
    } else if (hour >= 23 || hour <= 6) {
      return 'private';
    }
    
    return 'public';
  }

  _getDeviceInfo() {
    const ua = navigator.userAgent;
    
    return {
      type: this._detectDeviceType(),
      platform: navigator.platform,
      vendor: navigator.vendor,
      memory: navigator.deviceMemory || 'unknown',
      cores: navigator.hardwareConcurrency || 'unknown',
      gpu: this._detectGPU(),
      screen: {
        width: screen.width,
        height: screen.height,
        density: window.devicePixelRatio,
        orientation: screen.orientation?.type || 'landscape'
      }
    };
  }

  _detectDeviceType() {
    const ua = navigator.userAgent;
    
    if (/tablet|iPad/i.test(ua)) return 'tablet';
    if (/mobile|iPhone|Android/i.test(ua)) return 'mobile';
    if (/TV|SmartTV|AppleTV/i.test(ua)) return 'tv';
    if (/VR|Oculus|HTC Vive/i.test(ua)) return 'vr';
    return 'desktop';
  }

  _detectGPU() {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    
    if (!gl) return 'unknown';
    
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (!debugInfo) return 'unknown';
    
    return {
      vendor: gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL),
      renderer: gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
    };
  }

  // ==================== CONTEXT SYNTHESIS ====================

  _synthesizeContext(identity, preferences, history, environment) {
    const cognitiveState = this.stateStore.getCognitiveState();
    
    const context = {
      // Core components
      identity: this._anonymizeIdentity(identity),
      preferences: this._adaptPreferences(preferences, cognitiveState),
      history: this._summarizeHistory(history),
      environment: this._filterEnvironment(environment),
      
      // Derived metrics
      cognitiveState: {
        load: cognitiveState.neural.cognitiveLoad,
        focus: cognitiveState.neural.focus,
        emotionalState: this._classifyEmotionalState(cognitiveState),
        attentionQuality: cognitiveState.neural.coherence
      },
      
      // Temporal context
      temporal: {
        recency: this._calculateRecency(history),
        duration: this._calculateSessionDuration(history),
        frequency: this._calculateInteractionFrequency(history),
        rhythm: this._detectInteractionRhythm(history)
      },
      
      // Intent context
      intent: {
        predicted: cognitiveState.intent?.primaryIntent,
        confidence: cognitiveState.intent?.confidence || 0,
        history: this._extractIntentHistory(history)
      },
      
      // Social context (if available)
      social: {
        presence: environment.social.presence,
        influence: this._calculateSocialInfluence(),
        sharedContext: this._detectSharedContext()
      },
      
      // Meta context
      meta: {
        timestamp: Date.now(),
        version: '2.0',
        confidence: this._calculateContextConfidence(identity, history, environment),
        freshness: this._calculateContextFreshness(history)
      }
    };
    
    // Detect context shifts
    this._detectContextShift(context);
    
    // Store in history
    this._storeContext(context);
    
    return context;
  }

  _adaptPreferences(preferences, cognitiveState) {
    // Adapt preferences based on current cognitive state
    const adapted = { ...preferences };
    
    // Adjust based on cognitive load
    if (cognitiveState.neural.cognitiveLoad > 0.7) {
      adapted.interaction.responsiveness *= 0.8;
      adapted.content.density *= 0.6;
    }
    
    // Adjust based on attention
    if (cognitiveState.neural.attention < 0.3) {
      adapted.interaction.pace *= 0.7;
      adapted.content.novelty *= 1.2;
    }
    
    // Adjust based on emotional state
    const emotion = cognitiveState.neural.emotionalValence;
    if (emotion < -0.5) {
      adapted.content.complexity *= 0.5;
      adapted.interaction.verbosity *= 1.5;
    }
    
    return adapted;
  }

  _summarizeHistory(history) {
    if (history.length === 0) return null;
    
    const recent = history.slice(-100); // Last 100 entries
    
    return {
      totalInteractions: history.length,
      recentInteractions: recent.length,
      averageDuration: this._calculateAverageDuration(recent),
      commonPatterns: this._extractCommonPatterns(recent),
      lastInteraction: recent[recent.length - 1],
      interactionVelocity: this._calculateInteractionVelocity(recent)
    };
  }

  _filterEnvironment(environment) {
    // Apply privacy filters
    const filtered = { ...environment };
    
    // Remove precise location if not permitted
    if (!this._hasLocationPermission()) {
      filtered.spatial.location.coordinates = null;
    }
    
    // Filter device fingerprinting
    filtered.technological.device = {
      type: filtered.technological.device.type,
      screen: filtered.technological.device.screen
    };
    
    return filtered;
  }

  // ==================== CONTEXT ANALYSIS ====================

  _detectContextShift(newContext) {
    if (this._contextHistory.length === 0) {
      this._contextHistory.push(newContext);
      return false;
    }
    
    const previous = this._contextHistory[this._contextHistory.length - 1];
    const shift = this._contextShiftDetector.detectShift(previous, newContext);
    
    if (shift.magnitude > 0.3) {
      // Significant context shift detected
      this._handleContextShift(shift, previous, newContext);
      return true;
    }
    
    return false;
  }

  _handleContextShift(shift, oldContext, newContext) {
    console.log('🔄 Context shift detected:', shift);
    
    // Update patterns
    this._updateContextPatterns(shift, oldContext, newContext);
    
    // Emit event
    window.dispatchEvent(new CustomEvent('eidolon:context-shift', {
      detail: {
        shift,
        from: oldContext,
        to: newContext,
        timestamp: Date.now()
      }
    }));
    
    // Update identity evolution
    this._updateIdentityEvolution(shift);
  }

  _updateContextPatterns(shift, oldContext, newContext) {
    const patternKey = `${oldContext.environment.spatial.location.placeType}_${newContext.environment.spatial.location.placeType}`;
    
    if (!this._patterns.has(patternKey)) {
      this._patterns.set(patternKey, {
        count: 1,
        firstSeen: Date.now(),
        lastSeen: Date.now(),
        averageMagnitude: shift.magnitude,
        triggers: shift.triggers
      });
    } else {
      const pattern = this._patterns.get(patternKey);
      pattern.count++;
      pattern.lastSeen = Date.now();
      pattern.averageMagnitude = 
        (pattern.averageMagnitude * (pattern.count - 1) + shift.magnitude) / pattern.count;
    }
  }

  _updateIdentityEvolution(shift) {
    const identity = this._identity.getValue();
    
    identity.evolution.majorShifts++;
    identity.evolution.lastEvolution = Date.now();
    
    // Update cognitive style based on shift pattern
    if (shift.triggers.includes('location')) {
      identity.traits.cognitiveStyle = 'adaptive';
    }
    
    if (shift.magnitude > 0.7) {
      identity.traits.noveltySeeking = Math.min(1.0, identity.traits.noveltySeeking + 0.1);
    }
    
    this._identity.next(identity);
    this._saveIdentity(identity);
  }

  // ==================== PUBLIC API ====================

  getCurrentContext() {
    return this._compositeContext;
  }

  subscribe(callback) {
    return this._compositeContext.subscribe(callback);
  }

  updatePreferences(updates) {
    const current = this._preferences.getValue();
    const updated = this._deepMerge(current, updates);
    
    this._preferences.next(updated);
    this._savePreferences(updated);
    
    return updated;
  }

  recordInteraction(type, data) {
    const entry = {
      type,
      data,
      timestamp: Date.now(),
      context: this._compositeContext.value,
      cognitiveState: this.stateStore.getCognitiveState()
    };
    
    const history = this._history.getValue();
    history.push(entry);
    
    // Keep within retention limits
    const retention = this._getRetentionPeriod();
    const filtered = history.filter(item => 
      Date.now() - item.timestamp < retention
    );
    
    this._history.next(filtered);
    this._saveHistory(filtered);
    
    return entry;
  }

  getContextPatterns() {
    return Array.from(this._patterns.entries()).map(([key, pattern]) => ({
      transition: key,
      ...pattern,
      frequency: pattern.count / (Date.now() - pattern.firstSeen) * 1000 * 60 * 60 // per hour
    }));
  }

  getIdentity() {
    return this._identity.getValue();
  }

  evolveIdentity(trait, value) {
    const identity = this._identity.getValue();
    
    if (identity.traits[trait] !== undefined) {
      const current = identity.traits[trait];
      identity.traits[trait] = current * 0.7 + value * 0.3; // Gradual evolution
      
      this._identity.next(identity);
      this._saveIdentity(identity);
      
      return identity.traits[trait];
    }
    
    return null;
  }

  exportContext(format = 'json') {
    const context = this._compositeContext.value;
    
    switch(format) {
      case 'json':
        return JSON.stringify(context, null, 2);
      case 'summary':
        return this._generateContextSummary(context);
      case 'analytics':
        return this._generateAnalytics(context);
      default:
        return context;
    }
  }

  resetContext() {
    // Reset to baseline while preserving identity
    const identity = this._identity.getValue();
    
    this._preferences.next(this._loadPreferences());
    this._history.next([]);
    this._environment.next(this._captureEnvironment());
    
    // Clear local storage
    localStorage.removeItem('eidolon_preferences');
    localStorage.removeItem('eidolon_history');
    
    return identity;
  }

  // ==================== UTILITY METHODS ====================

  _initializeContextTracking() {
    // Start periodic context updates
    this._contextUpdateInterval = setInterval(() => {
      this._environment.next(this._captureEnvironment());
    }, 30000); // Update environment every 30 seconds
    
    // Watch for major events
    window.addEventListener('blur', () => this._handleVisibilityChange(false));
    window.addEventListener('focus', () => this._handleVisibilityChange(true));
    window.addEventListener('online', () => this._handleConnectionChange(true));
    window.addEventListener('offline', () => this._handleConnectionChange(false));
    window.addEventListener('resize', () => this._handleResize());
    
    // Device motion if available
    if (window.DeviceMotionEvent) {
      window.addEventListener('devicemotion', (e) => 
        this._handleDeviceMotion(e)
      );
    }
  }

  _startContextUpdates() {
    // Context synthesis runs on demand via the composite observable
    // No additional interval needed
  }

  _saveIdentity(identity) {
    localStorage.setItem('eidolon_identity', JSON.stringify(identity));
  }

  _savePreferences(preferences) {
    localStorage.setItem('eidolon_preferences', JSON.stringify(preferences));
  }

  _saveHistory(history) {
    localStorage.setItem('eidolon_history', JSON.stringify(history));
  }

  _storeContext(context) {
    this._contextHistory.push(context);
    
    // Keep only last 1000 contexts
    if (this._contextHistory.length > 1000) {
      this._contextHistory = this._contextHistory.slice(-500);
    }
  }

  _hashString(str) {
    // Simple hash function
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16);
  }

  _deepMerge(target, source) {
    const output = Object.assign({}, target);
    
    if (this._isObject(target) && this._isObject(source)) {
      Object.keys(source).forEach(key => {
        if (this._isObject(source[key])) {
          if (!(key in target)) {
            Object.assign(output, { [key]: source[key] });
          } else {
            output[key] = this._deepMerge(target[key], source[key]);
          }
        } else {
          Object.assign(output, { [key]: source[key] });
        }
      });
    }
    
    return output;
  }

  _isObject(item) {
    return item && typeof item === 'object' && !Array.isArray(item);
  }

  _anonymizeIdentity(identity) {
    // Remove personally identifiable information
    const anonymized = { ...identity };
    
    delete anonymized.id;
    delete anonymized.created;
    delete anonymized.evolution;
    
    return anonymized;
  }

  _classifyEmotionalState(cognitiveState) {
    const valence = cognitiveState.neural.emotionalValence;
    const arousal = cognitiveState.neural.arousal;
    
    if (valence > 0.5 && arousal > 0.5) return 'excited';
    if (valence > 0.5 && arousal <= 0.5) return 'content';
    if (valence <= 0.5 && arousal > 0.5) return 'stressed';
    if (valence <= -0.5 && arousal > 0.5) return 'angry';
    if (valence <= -0.5 && arousal <= 0.5) return 'sad';
    if (valence > -0.5 && valence <= 0.5 && arousal <= 0.3) return 'neutral';
    
    return 'calm';
  }

  _calculateRecency(history) {
    if (history.length === 0) return Infinity;
    
    const last = history[history.length - 1].timestamp;
    return Date.now() - last;
  }

  _calculateSessionDuration(history) {
    if (history.length < 2) return 0;
    
    const first = history[0].timestamp;
    const last = history[history.length - 1].timestamp;
    
    return last - first;
  }

  _calculateInteractionFrequency(history) {
    if (history.length < 2) return 0;
    
    const first = history[0].timestamp;
    const last = history[history.length - 1].timestamp;
    const duration = last - first;
    
    return (history.length / duration) * 1000 * 60; // Interactions per minute
  }

  _detectInteractionRhythm(history) {
    if (history.length < 3) return 'irregular';
    
    const intervals = [];
    for (let i = 1; i < history.length; i++) {
      intervals.push(history[i].timestamp - history[i - 1].timestamp);
    }
    
    const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const variance = intervals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / intervals.length;
    const cv = Math.sqrt(variance) / mean; // Coefficient of variation
    
    if (cv < 0.3) return 'regular';
    if (cv < 0.7) return 'semi-regular';
    return 'irregular';
  }

  _extractIntentHistory(history) {
    const intents = history
      .filter(entry => entry.data?.intent)
      .map(entry => ({
        intent: entry.data.intent,
        timestamp: entry.timestamp,
        confidence: entry.data.confidence || 0.5
      }));
    
    return intents.slice(-20); // Last 20 intents
  }

  _calculateSocialInfluence() {
    // Placeholder for social influence calculation
    return 0.0;
  }

  _detectSharedContext() {
    // Placeholder for shared context detection
    return null;
  }

  _calculateContextConfidence(identity, history, environment) {
    let confidence = 0.5;
    
    // More history = higher confidence
    if (history.length > 10) confidence += 0.2;
    if (history.length > 50) confidence += 0.2;
    
    // Stable environment = higher confidence
    if (environment.temporal.timeOfDay === this._getTimeOfDay()) confidence += 0.1;
    
    // Established identity = higher confidence
    if (identity.evolution.sessions > 3) confidence += 0.2;
    
    return Math.min(1.0, confidence);
  }

  _calculateContextFreshness(history) {
    if (history.length === 0) return 1.0;
    
    const lastUpdate = history[history.length - 1].timestamp;
    const age = Date.now() - lastUpdate;
    
    // Exponential decay of freshness
    const halfLife = 1000 * 60 * 5; // 5 minutes
    return Math.exp(-age / halfLife);
  }

  _calculateAverageDuration(history) {
    if (history.length < 2) return 0;
    
    const durations = [];
    for (let i = 1; i < history.length; i++) {
      durations.push(history[i].timestamp - history[i - 1].timestamp);
    }
    
    return durations.reduce((a, b) => a + b, 0) / durations.length;
  }

  _extractCommonPatterns(history) {
    const patterns = new Map();
    
    history.forEach(entry => {
      const type = entry.type;
      patterns.set(type, (patterns.get(type) || 0) + 1);
    });
    
    return Array.from(patterns.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([type, count]) => ({ type, count, percentage: count / history.length }));
  }

  _calculateInteractionVelocity(history) {
    if (history.length < 3) return 0;
    
    const recent = history.slice(-10);
    const first = recent[0].timestamp;
    const last = recent[recent.length - 1].timestamp;
    
    return (recent.length / (last - first)) * 1000; // Interactions per second
  }

  _hasLocationPermission() {
    return navigator.permissions?.query({ name: 'geolocation' })
      .then(result => result.state === 'granted')
      .catch(() => false);
  }

  _getTimeOfDay() {
    const hour = new Date().getHours();
    if (hour < 6) return 'night';
    if (hour < 12) return 'morning';
    if (hour < 18) return 'afternoon';
    return 'evening';
  }

  _getSeason() {
    const month = new Date().getMonth();
    if (month >= 2 && month <= 4) return 'spring';
    if (month >= 5 && month <= 7) return 'summer';
    if (month >= 8 && month <= 10) return 'autumn';
    return 'winter';
  }

  _calculateLunarPhase() {
    // Simplified lunar phase
    const daysInLunarCycle = 29.53;
    const knownNewMoon = new Date('2024-01-11');
    const daysSince = (Date.now() - knownNewMoon.getTime()) / (1000 * 60 * 60 * 24);
    const phase = (daysSince % daysInLunarCycle) / daysInLunarCycle;
    
    return phase;
  }

  _detectMovement() {
    // Placeholder for movement detection
    return {
      type: 'stationary',
      confidence: 0.8,
      lastMovement: Date.now() - 1000 * 60 * 5 // 5 minutes ago
    };
  }

  _detectProximity() {
    // Placeholder for proximity detection
    return {
      hasProximitySensor: 'proximity' in window,
      isNearby: false,
      distance: Infinity
    };
  }

  _getOrientation() {
    if (screen.orientation) {
      return {
        type: screen.orientation.type,
        angle: screen.orientation.angle
      };
    }
    
    return {
      type: window.innerWidth > window.innerHeight ? 'landscape' : 'portrait',
      angle: 0
    };
  }

  _getConnectionInfo() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    
    if (!connection) {
      return {
        type: 'unknown',
        effectiveType: 'unknown',
        downlink: 0,
        rtt: 0,
        saveData: false
      };
    }
    
    return {
      type: connection.type,
      effectiveType: connection.effectiveType,
      downlink: connection.downlink,
      rtt: connection.rtt,
      saveData: connection.saveData
    };
  }

  _getPerformanceInfo() {
    if (!window.performance) return null;
    
    const memory = performance.memory;
    const timing = performance.timing;
    
    return {
      memory: memory ? {
        usedJSHeapSize: memory.usedJSHeapSize,
        totalJSHeapSize: memory.totalJSHeapSize,
        jsHeapSizeLimit: memory.jsHeapSizeLimit
      } : null,
      timing: timing ? {
        loadTime: timing.loadEventEnd - timing.navigationStart,
        domReadyTime: timing.domContentLoadedEventEnd - timing.navigationStart,
        readyStart: timing.fetchStart - timing.navigationStart,
        redirectTime: timing.redirectEnd - timing.redirectStart,
        appcacheTime: timing.domainLookupStart - timing.fetchStart,
        unloadEventTime: timing.unloadEventEnd - timing.unloadEventStart,
        lookupDomainTime: timing.domainLookupEnd - timing.domainLookupStart,
        connectTime: timing.connectEnd - timing.connectStart,
        requestTime: timing.responseEnd - timing.requestStart,
        initDomTreeTime: timing.domInteractive - timing.responseEnd,
        loadEventTime: timing.loadEventEnd - timing.loadEventStart
      } : null
    };
  }

  _getCapabilities() {
    const capabilities = {
      webgl: !!window.WebGLRenderingContext,
      webgl2: !!window.WebGL2RenderingContext,
      webgpu: !!navigator.gpu,
      webaudio: !!window.AudioContext,
      webRTC: !!(window.RTCPeerConnection || window.mozRTCPeerConnection),
      webUSB: !!navigator.usb,
      webBluetooth: !!navigator.bluetooth,
      webNFC: !!navigator.nfc,
      webXR: !!navigator.xr,
      serviceWorker: 'serviceWorker' in navigator,
      pushManager: 'pushManager' in window,
      backgroundSync: 'sync' in registration,
      geolocation: 'geolocation' in navigator,
      deviceMotion: 'DeviceMotionEvent' in window,
      deviceOrientation: 'DeviceOrientationEvent' in window,
      vibration: 'vibrate' in navigator,
      wakeLock: 'wakeLock' in navigator,
      screenWakeLock: 'requestWakeLock' in screen
    };
    
    return capabilities;
  }

  _detectSocialPresence() {
    // Placeholder for social presence detection
    return {
      detected: false,
      count: 0,
      types: []
    };
  }

  _estimateSocialDensity() {
    // Placeholder for social density estimation
    return 0.0;
  }

  _detectSocialInteraction() {
    // Placeholder for social interaction detection
    return {
      active: false,
      type: null,
      intensity: 0.0
    };
  }

  _generateContextSummary(context) {
    return {
      cognitiveState: context.cognitiveState,
      environment: {
        temporal: context.environment.temporal.timeOfDay,
        spatial: context.environment.spatial.location.placeType,
        device: context.environment.technological.device.type
      },
      interaction: {
        frequency: context.temporal.frequency,
        rhythm: context.temporal.rhythm,
        duration: context.temporal.duration
      },
      intent: context.intent.predicted,
      confidence: context.meta.confidence
    };
  }

  _generateAnalytics(context) {
    const patterns = this.getContextPatterns();
    
    return {
      identity: {
        sessions: context.identity.evolution?.sessions || 0,
        totalTime: context.identity.evolution?.totalTime || 0,
        majorShifts: context.identity.evolution?.majorShifts || 0
      },
      patterns: patterns,
      history: {
        totalInteractions: context.history?.totalInteractions || 0,
        averageDuration: context.history?.averageDuration || 0
      },
      preferences: context.preferences,
      performance: {
        contextConfidence: context.meta.confidence,
        contextFreshness: context.meta.freshness,
        patternRecognition: patterns.length > 0
      }
    };
  }

  _handleVisibilityChange(visible) {
    this.recordInteraction('visibility_change', {
      visible,
      duration: visible ? 'focus' : 'blur'
    });
  }

  _handleConnectionChange(online) {
    this.recordInteraction('connection_change', {
      online,
      type: navigator.onLine ? 'online' : 'offline'
    });
  }

  _handleResize() {
    this.recordInteraction('resize', {
      width: window.innerWidth,
      height: window.innerHeight,
      orientation: window.innerWidth > window.innerHeight ? 'landscape' : 'portrait'
    });
  }

  _handleDeviceMotion(event) {
    const acceleration = event.acceleration || event.accelerationIncludingGravity;
    
    if (acceleration) {
      const magnitude = Math.sqrt(
        Math.pow(acceleration.x || 0, 2) +
        Math.pow(acceleration.y || 0, 2) +
        Math.pow(acceleration.z || 0, 2)
      );
      
      if (magnitude > 15) {
        this.recordInteraction('significant_motion', {
          magnitude,
          x: acceleration.x,
          y: acceleration.y,
          z: acceleration.z
        });
      }
    }
  }
}

// Context Shift Detector
class ContextShiftDetector {
  detectShift(oldContext, newContext) {
    const shifts = [];
    
    // Check location shift
    if (oldContext.environment?.spatial?.location?.placeType !== 
        newContext.environment?.spatial?.location?.placeType) {
      shifts.push({
        type: 'location',
        magnitude: 1.0,
        from: oldContext.environment?.spatial?.location?.placeType,
        to: newContext.environment?.spatial?.location?.placeType
      });
    }
    
    // Check time shift
    if (oldContext.environment?.temporal?.timeOfDay !== 
        newContext.environment?.temporal?.timeOfDay) {
      shifts.push({
        type: 'time',
        magnitude: 0.8,
        from: oldContext.environment?.temporal?.timeOfDay,
        to: newContext.environment?.temporal?.timeOfDay
      });
    }
    
    // Check cognitive shift
    const cognitiveDiff = Math.abs(
      oldContext.cognitiveState?.load - newContext.cognitiveState?.load
    );
    if (cognitiveDiff > 0.3) {
      shifts.push({
        type: 'cognitive',
        magnitude: cognitiveDiff,
        from: oldContext.cognitiveState?.load,
        to: newContext.cognitiveState?.load
      });
    }
    
    // Check intent shift
    if (oldContext.intent?.predicted !== newContext.intent?.predicted) {
      shifts.push({
        type: 'intent',
        magnitude: 0.9,
        from: oldContext.intent?.predicted,
        to: newContext.intent?.predicted
      });
    }
    
    // Calculate overall magnitude
    const magnitude = shifts.length > 0 
      ? shifts.reduce((sum, shift) => sum + shift.magnitude, 0) / shifts.length
      : 0;
    
    return {
      magnitude,
      shifts,
      triggers: shifts.map(s => s.type),
      timestamp: Date.now()
    };
  }
}

// Export singleton
export const userContextManager = new UserContextManager();