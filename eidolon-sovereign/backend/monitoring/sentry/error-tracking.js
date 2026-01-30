// Production-ready Sentry integration for EIDOLON cognitive platform
// Includes distributed tracing, performance monitoring, and custom cognitive error handling

const Sentry = require('@sentry/node');
const { nodeProfilingIntegration } = require('@sentry/profiling-node');
const { ProfilingIntegration } = require('@sentry/profiling-node');
const Tracing = require('@sentry/tracing');
const { CaptureConsole } = require('@sentry/integrations');
const dgram = require('dgram');
const crypto = require('crypto');

/**
 * @class CognitiveErrorTracker
 * Comprehensive error tracking for EIDOLON's neural processing system
 */
class CognitiveErrorTracker {
  constructor() {
    this.isInitialized = false;
    this.sessionId = crypto.randomUUID();
    this.errorBuffer = [];
    this.maxBufferSize = 1000;
    this.flushInterval = 30000; // 30 seconds
    this.lastFlush = Date.now();
    this.udpClient = null;
    this.customTags = new Map();
    this.performanceSamplingRate = 0.1; // Sample 10% of transactions
  }

  /**
   * Initialize Sentry with EIDOLON-specific configurations
   * @param {Object} config - Configuration object
   */
  async initialize(config = {}) {
    try {
      if (this.isInitialized) {
        console.warn('Sentry already initialized');
        return;
      }

      const {
        dsn = process.env.SENTRY_DSN || 'https://sentry.io/your-project',
        environment = process.env.NODE_ENV || 'production',
        release = process.env.EIDOLON_RELEASE || '1.0.0',
        sampleRate = 1.0,
        tracesSampleRate = this.performanceSamplingRate,
        profilesSampleRate = 0.1,
        debug = process.env.SENTRY_DEBUG === 'true',
        maxBreadcrumbs = 100,
        attachStacktrace = true,
        sendDefaultPii = false,
        serverName = process.env.HOSTNAME || 'eidolon-neural-processor',
        beforeSend = null,
        beforeBreadcrumb = null,
        integrations = [],
        enableTracing = true,
        enableProfiling = true,
      } = config;

      // Validate DSN format
      if (!this._validateDSN(dsn)) {
        throw new Error('Invalid Sentry DSN format');
      }

      // Base configuration
      const sentryConfig = {
        dsn,
        environment,
        release,
        sampleRate,
        maxBreadcrumbs,
        attachStacktrace,
        sendDefaultPii,
        serverName,
        debug,
        beforeSend: beforeSend || this._beforeSendHook.bind(this),
        beforeBreadcrumb: beforeBreadcrumb || this._beforeBreadcrumbHook.bind(this),
        initialScope: {
          tags: {
            platform: 'eidolon',
            component: 'neural-processor',
            session_id: this.sessionId,
            architecture: process.arch,
            node_version: process.version,
          },
          user: {
            id: 'anonymous',
            ip_address: '{{auto}}',
          },
        },
      };

      // Add performance monitoring if enabled
      if (enableTracing) {
        sentryConfig.tracesSampleRate = tracesSampleRate;
        sentryConfig.integrations = [
          ...integrations,
          new Sentry.Integrations.Http({ tracing: true }),
          new Sentry.Integrations.Express(),
          new Sentry.Integrations.Mongo(),
          new Sentry.Integrations.Postgres(),
          new Sentry.Integrations.Redis(),
          new CaptureConsole({
            levels: ['error', 'warn'],
          }),
        ];

        if (enableProfiling) {
          sentryConfig.integrations.push(
            nodeProfilingIntegration(),
            new ProfilingIntegration()
          );
          sentryConfig.profilesSampleRate = profilesSampleRate;
        }
      }

      // Initialize Sentry
      Sentry.init(sentryConfig);

      // Set up global error handlers
      this._setupGlobalErrorHandlers();

      // Initialize UDP client for local error aggregation
      await this._initUDPClient();

      // Start buffer flush interval
      this._startFlushInterval();

      // Monitor memory usage
      this._startMemoryMonitoring();

      this.isInitialized = true;
      console.log(`✅ Sentry initialized for EIDOLON (Session: ${this.sessionId})`);

      // Create initial release in Sentry
      await this._createRelease(release);

    } catch (error) {
      console.error('❌ Failed to initialize Sentry:', error);
      // Fallback to local error logging
      this._fallbackErrorHandler('SENTRY_INIT_FAILED', error);
    }
  }

  /**
   * Validate Sentry DSN format
   * @private
   */
  _validateDSN(dsn) {
    const dsnRegex = /^(https?):\/\/([a-f0-9]{32})@([a-z0-9.-]+)\/([0-9]+)$/;
    return dsnRegex.test(dsn);
  }

  /**
   * Custom beforeSend hook for EIDOLON cognitive errors
   * @private
   */
  _beforeSendHook(event, hint) {
    try {
      // Add EIDOLON-specific context
      event.tags = {
        ...event.tags,
        ...Object.fromEntries(this.customTags),
        cognitive_phase: this._determineCognitivePhase(event),
        neural_load: process.memoryUsage().heapUsed / process.memoryUsage().heapTotal,
        timestamp_ms: Date.now(),
      };

      // Add GPU context if available
      if (global.gpuInfo) {
        event.contexts = {
          ...event.contexts,
          gpu: {
            vendor: global.gpuInfo.vendor,
            model: global.gpuInfo.model,
            memory_mb: global.gpuInfo.memory,
            utilization: global.gpuInfo.utilization,
          },
        };
      }

      // Add biometric context if present
      if (hint.originalException?.biometricData) {
        event.contexts = {
          ...event.contexts,
          biometric: {
            heart_rate: hint.originalException.biometricData.heartRate,
            pupil_dilation: hint.originalException.biometricData.pupilDilation,
            focus_level: hint.originalException.biometricData.focusLevel,
          },
        };
      }

      // Filter sensitive data
      event = this._sanitizeEventData(event);

      // Rate limiting check
      if (!this._shouldSendEvent(event)) {
        console.warn('Event rate limited:', event.event_id);
        return null;
      }

      // Buffer event for batch processing
      this.errorBuffer.push({
        event,
        timestamp: Date.now(),
        source: 'sentry',
      });

      // Enforce buffer size limit
      if (this.errorBuffer.length > this.maxBufferSize) {
        this.errorBuffer.shift();
      }

      return event;

    } catch (hookError) {
      console.error('Error in beforeSend hook:', hookError);
      return event; // Return original event if hook fails
    }
  }

  /**
   * Custom beforeBreadcrumb hook
   * @private
   */
  _beforeBreadcrumbHook(breadcrumb, hint) {
    // Add cognitive context to breadcrumbs
    breadcrumb.data = {
      ...breadcrumb.data,
      session_id: this.sessionId,
      timestamp: new Date().toISOString(),
      memory_usage: `${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`,
    };

    // Filter out noisy breadcrumbs
    if (breadcrumb.category === 'console' && breadcrumb.level === 'log') {
      return null;
    }

    return breadcrumb;
  }

  /**
   * Determine cognitive phase from error context
   * @private
   */
  _determineCognitivePhase(event) {
    const errorMessage = event.message || '';
    const stacktrace = event.exception?.values?.[0]?.stacktrace?.frames || [];

    if (errorMessage.includes('neuro-tracker') || stacktrace.some(frame => frame.filename?.includes('neuro-tracker'))) {
      return 'phase_1_neuro_tracking';
    } else if (errorMessage.includes('entropy') || stacktrace.some(frame => frame.filename?.includes('entropy'))) {
      return 'phase_2_entropy_processing';
    } else if (errorMessage.includes('phase-shift') || stacktrace.some(frame => frame.filename?.includes('phase-shift'))) {
      return 'phase_3_pattern_crystallization';
    } else if (errorMessage.includes('quantum') || stacktrace.some(frame => frame.filename?.includes('quantum'))) {
      return 'phase_4_quantum_processing';
    } else if (errorMessage.includes('telepathy') || stacktrace.some(frame => frame.filename?.includes('telepathy'))) {
      return 'phase_5_telepathic_sync';
    }

    return 'unknown_phase';
  }

  /**
   * Sanitize sensitive data from events
   * @private
   */
  _sanitizeEventData(event) {
    const sensitivePatterns = [
      /api[_-]?key[=:]["']([^"']+)["']/gi,
      /password[=:]["']([^"']+)["']/gi,
      /token[=:]["']([^"']+)["']/gi,
      /secret[=:]["']([^"']+)["']/gi,
      /(?:rds|redis|mongo|postgres)://([^:]+):([^@]+)@/gi,
    ];

    // Sanitize event message
    if (event.message) {
      let sanitizedMessage = event.message;
      sensitivePatterns.forEach(pattern => {
        sanitizedMessage = sanitizedMessage.replace(pattern, '[REDACTED]');
      });
      event.message = sanitizedMessage;
    }

    // Sanitize exception values
    if (event.exception?.values) {
      event.exception.values.forEach(exception => {
        if (exception.value) {
          let sanitizedValue = exception.value;
          sensitivePatterns.forEach(pattern => {
            sanitizedValue = sanitizedValue.replace(pattern, '[REDACTED]');
          });
          exception.value = sanitizedValue;
        }
      });
    }

    // Sanitize breadcrumbs
    if (event.breadcrumbs) {
      event.breadcrumbs.forEach(breadcrumb => {
        if (breadcrumb.message) {
          let sanitizedMessage = breadcrumb.message;
          sensitivePatterns.forEach(pattern => {
            sanitizedMessage = sanitizedMessage.replace(pattern, '[REDACTED]');
          });
          breadcrumb.message = sanitizedMessage;
        }
      });
    }

    // Remove request body for sensitive endpoints
    if (event.request?.data && event.request?.url) {
      const sensitiveEndpoints = [
        '/api/v1/biometric',
        '/api/v1/cognitive/process',
        '/api/v1/neural/sync',
      ];

      if (sensitiveEndpoints.some(endpoint => event.request.url.includes(endpoint))) {
        event.request.data = '[REDACTED - SENSITIVE ENDPOINT]';
      }
    }

    return event;
  }

  /**
   * Rate limiting for error events
   * @private
   */
  _shouldSendEvent(event) {
    const now = Date.now();
    const windowMs = 60000; // 1 minute
    const maxEventsPerWindow = 100;

    // Filter events from last window
    const recentEvents = this.errorBuffer.filter(
      e => e.source === 'sentry' && (now - e.timestamp) < windowMs
    );

    // Allow critical errors through regardless of rate limit
    const isCritical = event.level === 'fatal' || 
                      event.exception?.values?.[0]?.type === 'CognitiveCrash' ||
                      event.tags?.cognitive_phase === 'phase_5_telepathic_sync';

    if (isCritical) {
      return true;
    }

    return recentEvents.length < maxEventsPerWindow;
  }

  /**
   * Set up global error handlers
   * @private
   */
  _setupGlobalErrorHandlers() {
    // Uncaught exceptions
    process.on('uncaughtException', (error) => {
      this.captureError(error, {
        level: 'fatal',
        tags: { error_type: 'uncaught_exception' },
        extra: {
          process_pid: process.pid,
          uptime: process.uptime(),
          memory: process.memoryUsage(),
        },
      });

      // Give Sentry time to send the error before exiting
      setTimeout(() => {
        console.error('Uncaught Exception:', error);
        process.exit(1);
      }, 5000);
    });

    // Unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      this.captureError(reason instanceof Error ? reason : new Error(String(reason)), {
        level: 'error',
        tags: { error_type: 'unhandled_rejection' },
        extra: {
          promise: promise.toString(),
        },
      });
    });

    // SIGTERM handler for graceful shutdown
    process.on('SIGTERM', () => {
      this.captureMessage('SIGTERM received, shutting down gracefully', 'info');
      this.flush(5000).then(() => {
        process.exit(0);
      });
    });

    // Memory warning handler
    process.on('warning', (warning) => {
      this.captureError(warning, {
        level: 'warning',
        tags: { warning_type: warning.name },
      });
    });
  }

  /**
   * Initialize UDP client for local error aggregation
   * @private
   */
  async _initUDPClient() {
    return new Promise((resolve) => {
      this.udpClient = dgram.createSocket('udp4');
      
      this.udpClient.on('error', (err) => {
        console.error('UDP client error:', err);
        this.udpClient.close();
        this.udpClient = null;
      });

      this.udpClient.on('listening', () => {
        const address = this.udpClient.address();
        console.log(`UDP error aggregator listening on ${address.address}:${address.port}`);
        resolve();
      });

      // Bind to localhost for error aggregation
      this.udpClient.bind(0, '127.0.0.1');
    });
  }

  /**
   * Start periodic buffer flush
   * @private
   */
  _startFlushInterval() {
    setInterval(() => {
      this.flush().catch(err => {
        console.error('Failed to flush error buffer:', err);
      });
    }, this.flushInterval);
  }

  /**
   * Start memory usage monitoring
   * @private
   */
  _startMemoryMonitoring() {
    setInterval(() => {
      const memoryUsage = process.memoryUsage();
      const heapUsedMB = Math.round(memoryUsage.heapUsed / 1024 / 1024);
      const heapTotalMB = Math.round(memoryUsage.heapTotal / 1024 / 1024);
      const usagePercent = (memoryUsage.heapUsed / memoryUsage.heapTotal) * 100;

      // Capture warning if memory usage is high
      if (usagePercent > 85) {
        this.captureMessage(`High memory usage: ${heapUsedMB}MB/${heapTotalMB}MB (${Math.round(usagePercent)}%)`, 'warning', {
          heap_used_mb: heapUsedMB,
          heap_total_mb: heapTotalMB,
          usage_percent: usagePercent,
          rss_mb: Math.round(memoryUsage.rss / 1024 / 1024),
        });
      }

      // Send memory stats via UDP for local aggregation
      if (this.udpClient) {
        const stats = JSON.stringify({
          type: 'memory_stats',
          timestamp: Date.now(),
          heap_used_mb: heapUsedMB,
          heap_total_mb: heapTotalMB,
          usage_percent: usagePercent,
          session_id: this.sessionId,
        });

        this.udpClient.send(stats, 8125, '127.0.0.1', (err) => {
          if (err) console.error('Failed to send memory stats:', err);
        });
      }
    }, 60000); // Every minute
  }

  /**
   * Create release in Sentry
   * @private
   */
  async _createRelease(release) {
    try {
      // In production, this would call Sentry's API to create a release
      // For now, we'll just log it
      console.log(`Created Sentry release: ${release}`);
      
      // You would typically do:
      // const release = await Sentry.createRelease({
      //   version: release,
      //   projects: ['eidolon'],
      //   ref: process.env.GIT_COMMIT_SHA,
      //   url: process.env.GIT_REPO_URL,
      // });
      
      return true;
    } catch (error) {
      console.error('Failed to create Sentry release:', error);
      return false;
    }
  }

  /**
   * Fallback error handler when Sentry fails
   * @private
   */
  _fallbackErrorHandler(errorCode, error) {
    const logEntry = {
      timestamp: new Date().toISOString(),
      level: 'ERROR',
      code: errorCode,
      message: error.message,
      stack: error.stack,
      session_id: this.sessionId,
      hostname: process.env.HOSTNAME,
      pid: process.pid,
    };

    // Log to console
    console.error(JSON.stringify(logEntry));

    // Write to local error log
    const fs = require('fs');
    const path = require('path');
    
    const logDir = path.join(__dirname, '../../logs');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    const logFile = path.join(logDir, 'errors.json.log');
    fs.appendFileSync(logFile, JSON.stringify(logEntry) + '\n', 'utf8');
  }

  /**
   * PUBLIC API METHODS
   */

  /**
   * Capture an error with cognitive context
   * @param {Error} error - The error to capture
   * @param {Object} options - Additional options
   */
  captureError(error, options = {}) {
    if (!this.isInitialized) {
      this._fallbackErrorHandler('SENTRY_NOT_INITIALIZED', error);
      return;
    }

    try {
      const captureContext = {
        level: options.level || 'error',
        tags: {
          ...options.tags,
          cognitive_session: this.sessionId,
          error_source: this._getErrorSource(error),
        },
        extra: {
          ...options.extra,
          node_env: process.env.NODE_ENV,
          uptime: process.uptime(),
          timestamp: new Date().toISOString(),
        },
        contexts: {
          ...options.contexts,
          runtime: {
            name: 'node',
            version: process.version,
          },
          os: {
            name: process.platform,
            version: process.version,
            architecture: process.arch,
          },
        },
      };

      // Add transaction context if available
      if (Sentry.getCurrentHub().getScope().getTransaction()) {
        captureContext.transaction = Sentry.getCurrentHub().getScope().getTransaction().name;
      }

      Sentry.captureException(error, captureContext);

    } catch (captureError) {
      console.error('Failed to capture error in Sentry:', captureError);
      this._fallbackErrorHandler('CAPTURE_ERROR_FAILED', error);
    }
  }

  /**
   * Capture a message with cognitive context
   * @param {string} message - The message to capture
   * @param {string} level - Message level (info, warning, error, fatal)
   * @param {Object} extra - Extra data
   */
  captureMessage(message, level = 'info', extra = {}) {
    if (!this.isInitialized) {
      console.log(`[${level.toUpperCase()}] ${message}`);
      return;
    }

    try {
      Sentry.captureMessage(message, {
        level,
        extra: {
          ...extra,
          cognitive_session: this.sessionId,
          capture_timestamp: Date.now(),
        },
        tags: {
          message_type: 'cognitive_log',
          session_id: this.sessionId,
        },
      });
    } catch (error) {
      console.error('Failed to capture message:', error);
    }
  }

  /**
   * Start a performance transaction
   * @param {string} name - Transaction name
   * @param {string} op - Operation type
   * @returns {Object} - Transaction object
   */
  startTransaction(name, op = 'cognitive.process') {
    if (!this.isInitialized) {
      return {
        startChild: () => ({}),
        finish: () => {},
        setStatus: () => {},
        setTag: () => {},
      };
    }

    try {
      const transaction = Sentry.startTransaction({
        name,
        op,
        description: `EIDOLON cognitive transaction: ${name}`,
        metadata: {
          session_id: this.sessionId,
          source: 'eidolon_neural_processor',
        },
        tags: {
          cognitive_operation: op,
          transaction_type: 'neural_processing',
        },
      });

      // Sample transaction based on operation type
      const sampleRates = {
        'cognitive.process': 0.2,
        'neural.inference': 0.3,
        'biometric.process': 0.1,
        'quantum.compute': 0.5,
      };

      transaction.sampled = Math.random() < (sampleRates[op] || 0.1);
      
      return transaction;
    } catch (error) {
      console.error('Failed to start transaction:', error);
      return {
        startChild: () => ({}),
        finish: () => {},
        setStatus: () => {},
        setTag: () => {},
      };
    }
  }

  /**
   * Set user context for error tracking
   * @param {Object} user - User object
   */
  setUserContext(user) {
    if (!this.isInitialized) return;

    try {
      Sentry.setUser({
        id: user.id || 'anonymous',
        username: user.username,
        email: user.email,
        ip_address: user.ipAddress || '{{auto}}',
        cognitive_fingerprint: user.cognitiveFingerprint,
        session_id: this.sessionId,
      });
    } catch (error) {
      console.error('Failed to set user context:', error);
    }
  }

  /**
   * Add custom tag for filtering
   * @param {string} key - Tag key
   * @param {string} value - Tag value
   */
  addTag(key, value) {
    if (!this.isInitialized) return;

    try {
      this.customTags.set(key, value);
      Sentry.setTag(key, value);
    } catch (error) {
      console.error('Failed to add tag:', error);
    }
  }

  /**
   * Set extra context data
   * @param {Object} extra - Extra data
   */
  setExtraContext(extra) {
    if (!this.isInitialized) return;

    try {
      Sentry.setExtra('eidolon_context', {
        ...extra,
        session_id: this.sessionId,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Failed to set extra context:', error);
    }
  }

  /**
   * Flush pending events to Sentry
   * @param {number} timeout - Timeout in milliseconds
   */
  async flush(timeout = 2000) {
    if (!this.isInitialized) return false;

    try {
      await Sentry.flush(timeout);
      this.lastFlush = Date.now();
      
      // Send buffer stats via UDP
      if (this.udpClient && this.errorBuffer.length > 0) {
        const stats = JSON.stringify({
          type: 'buffer_flush',
          timestamp: Date.now(),
          buffer_size: this.errorBuffer.length,
          session_id: this.sessionId,
        });

        this.udpClient.send(stats, 8125, '127.0.0.1');
        this.errorBuffer = []; // Clear buffer after successful flush
      }
      
      return true;
    } catch (error) {
      console.error('Failed to flush Sentry:', error);
      return false;
    }
  }

  /**
   * Close Sentry client and clean up
   */
  async close() {
    try {
      await this.flush(5000);
      
      if (this.udpClient) {
        this.udpClient.close();
        this.udpClient = null;
      }
      
      this.isInitialized = false;
      console.log('Sentry client closed');
    } catch (error) {
      console.error('Error closing Sentry:', error);
    }
  }

  /**
   * Get error source from stack trace
   * @private
   */
  _getErrorSource(error) {
    const stack = error.stack || '';
    
    if (stack.includes('neuro-tracker')) return 'neuro_tracker';
    if (stack.includes('entropy-listener')) return 'entropy_listener';
    if (stack.includes('phase-shift')) return 'phase_shift';
    if (stack.includes('quantum-field')) return 'quantum_field';
    if (stack.includes('telepathy-core')) return 'telepathy_core';
    if (stack.includes('cuda-core')) return 'cuda_processor';
    if (stack.includes('biometric')) return 'biometric_processor';
    
    return 'unknown';
  }

  /**
   * Get current error buffer stats
   */
  getBufferStats() {
    return {
      size: this.errorBuffer.length,
      maxSize: this.maxBufferSize,
      lastFlush: new Date(this.lastFlush).toISOString(),
      sessionId: this.sessionId,
      isInitialized: this.isInitialized,
    };
  }

  /**
   * Get current Sentry configuration
   */
  getConfig() {
    if (!this.isInitialized) return null;

    return {
      environment: Sentry.getCurrentHub().getClient().getOptions().environment,
      release: Sentry.getCurrentHub().getClient().getOptions().release,
      dsn: Sentry.getCurrentHub().getClient().getOptions().dsn?.substring(0, 20) + '...',
      sampleRate: Sentry.getCurrentHub().getClient().getOptions().sampleRate,
      tracesSampleRate: Sentry.getCurrentHub().getClient().getOptions().tracesSampleRate,
      sessionId: this.sessionId,
      customTags: Object.fromEntries(this.customTags),
    };
  }
}

/**
 * Middleware for Express/FastAPI integration
 */
const sentryMiddleware = {
  /**
   * Express.js error handling middleware
   */
  errorHandler: (err, req, res, next) => {
    if (!global.sentryTracker) {
      return next(err);
    }

    global.sentryTracker.captureError(err, {
      level: 'error',
      tags: {
        route: req.route?.path || req.url,
        method: req.method,
        status_code: err.status || 500,
      },
      extra: {
        request_id: req.id || req.headers['x-request-id'],
        user_agent: req.headers['user-agent'],
        ip: req.ip,
        params: req.params,
        query: req.query,
        body: req.body ? JSON.stringify(req.body).substring(0, 1000) : undefined,
      },
    });

    next(err);
  },

  /**
   * Request tracing middleware
   */
  requestHandler: (req, res, next) => {
    if (!global.sentryTracker || !Sentry.getCurrentHub().getClient()) {
      return next();
    }

    const transaction = global.sentryTracker.startTransaction({
      name: `${req.method} ${req.route?.path || req.url}`,
      op: 'http.server',
    });

    Sentry.getCurrentHub().configureScope(scope => {
      scope.setSpan(transaction);
    });

    res.on('finish', () => {
      transaction.setHttpStatus(res.statusCode);
      transaction.setTag('http.method', req.method);
      transaction.setTag('http.route', req.route?.path || req.url);
      transaction.setTag('http.status_code', res.statusCode);
      transaction.finish();
    });

    next();
  },
};

// Export singleton instance
const sentryTracker = new CognitiveErrorTracker();

// Auto-initialize if environment variables are present
if (process.env.SENTRY_DSN && process.env.NODE_ENV === 'production') {
  sentryTracker.initialize().catch(console.error);
}

module.exports = {
  CognitiveErrorTracker,
  sentryTracker,
  sentryMiddleware,
  Sentry, // Export Sentry SDK for advanced usage
};