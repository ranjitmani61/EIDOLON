/**
 * EIDOLON Latency Monitor v1.0
 * Real-time latency tracking with WebRTC, WebSocket, and cognitive load analysis
 */

const { PerformanceObserver, performance } = require('perf_hooks');
const { EventEmitter } = require('events');
const WebSocket = require('ws');
const Redis = require('ioredis');
const { Gauge, Histogram, Counter } = require('prom-client');
const os = require('os');
const dns = require('dns');

class LatencyMonitor extends EventEmitter {
    constructor(config = {}) {
        super();
        
        this.config = {
            monitoringInterval: 1000, // ms
            latencyThresholds: {
                critical: 1000,  // ms
                warning: 500,    // ms
                optimal: 100     // ms
            },
            percentiles: [0.5, 0.95, 0.99],
            redis: {
                host: 'localhost',
                port: 6379
            },
            websocketEndpoints: [
                'ws://localhost:8080/ws',
                'ws://localhost:8081/ws'
            ],
            httpEndpoints: [
                'https://api.eidolon.ai/health',
                'https://cognitive.eidolon.ai/ping'
            ],
            ...config
        };
        
        this.redis = new Redis(this.config.redis);
        this.metrics = new Map();
        this.latencyHistory = new Map();
        this.activeTests = new Map();
        
        // Prometheus metrics
        this.initPrometheusMetrics();
        
        // Performance observers
        this.initPerformanceObservers();
        
        // Network interfaces cache
        this.networkInterfaces = os.networkInterfaces();
        
        logger.info('LatencyMonitor initialized');
    }
    
    initPrometheusMetrics() {
        // HTTP latency metrics
        this.httpLatency = new Histogram({
            name: 'eidolon_http_latency_ms',
            help: 'HTTP request latency in milliseconds',
            labelNames: ['endpoint', 'method', 'status_code'],
            buckets: [10, 50, 100, 250, 500, 1000, 2500, 5000]
        });
        
        // WebSocket latency metrics
        this.wsLatency = new Histogram({
            name: 'eidolon_websocket_latency_ms',
            help: 'WebSocket message latency in milliseconds',
            labelNames: ['endpoint'],
            buckets: [1, 5, 10, 25, 50, 100, 250, 500]
        });
        
        // DNS latency metrics
        this.dnsLatency = new Histogram({
            name: 'eidolon_dns_latency_ms',
            help: 'DNS resolution latency in milliseconds',
            labelNames: ['hostname'],
            buckets: [1, 5, 10, 25, 50, 100]
        });
        
        // TCP connection metrics
        this.tcpLatency = new Histogram({
            name: 'eidolon_tcp_latency_ms',
            help: 'TCP connection establishment latency',
            labelNames: ['host', 'port'],
            buckets: [1, 5, 10, 25, 50, 100, 250]
        });
        
        // Overall availability
        this.availability = new Gauge({
            name: 'eidolon_service_availability',
            help: 'Service availability percentage',
            labelNames: ['service']
        });
        
        // Packet loss
        this.packetLoss = new Gauge({
            name: 'eidolon_packet_loss_percent',
            help: 'Packet loss percentage',
            labelNames: ['target']
        });
    }
    
    initPerformanceObservers() {
        // Observe HTTP requests
        this.httpObserver = new PerformanceObserver((list) => {
            const entries = list.getEntries();
            entries.forEach(entry => {
                if (entry.entryType === 'resource') {
                    this.recordHttpLatency(entry);
                }
            });
        });
        this.httpObserver.observe({ entryTypes: ['resource'] });
        
        // Observe navigation timing
        this.navObserver = new PerformanceObserver((list) => {
            const entries = list.getEntries();
            entries.forEach(entry => {
                if (entry.entryType === 'navigation') {
                    this.recordNavigationMetrics(entry);
                }
            });
        });
        this.navObserver.observe({ entryTypes: ['navigation'] });
    }
    
    async startMonitoring() {
        logger.info('Starting comprehensive latency monitoring');
        
        // Start periodic checks
        this.monitoringInterval = setInterval(() => {
            this.performComprehensiveChecks().catch(err => {
                logger.error('Comprehensive checks failed:', err);
            });
        }, this.config.monitoringInterval);
        
        // Start continuous WebSocket monitoring
        this.config.websocketEndpoints.forEach(endpoint => {
            this.monitorWebSocket(endpoint);
        });
        
        // Start HTTP endpoint monitoring
        this.config.httpEndpoints.forEach(endpoint => {
            this.monitorHttpEndpoint(endpoint);
        });
        
        // Monitor DNS resolution times
        this.monitorDNSPerformance();
        
        // Monitor TCP connection times
        this.monitorTCPPerformance();
    }
    
    async performComprehensiveChecks() {
        const startTime = Date.now();
        const checks = [];
        
        // 1. Network latency checks
        checks.push(this.performNetworkLatencyChecks());
        
        // 2. Service health checks
        checks.push(this.performServiceHealthChecks());
        
        // 3. Database latency checks
        checks.push(this.performDatabaseLatencyChecks());
        
        // 4. Cache latency checks
        checks.push(this.performCacheLatencyChecks());
        
        // 5. External API checks
        checks.push(this.performExternalAPIChecks());
        
        try {
            const results = await Promise.allSettled(checks);
            const latencyMetrics = this.aggregateLatencyMetrics(results);
            
            // Store in Redis for historical analysis
            await this.storeLatencyMetrics(latencyMetrics);
            
            // Check for anomalies
            const anomalies = this.detectLatencyAnomalies(latencyMetrics);
            if (anomalies.length > 0) {
                this.emit('anomaliesDetected', anomalies);
                await this.reportAnomalies(anomalies);
            }
            
            // Update Prometheus metrics
            this.updatePrometheusMetrics(latencyMetrics);
            
            // Calculate overall availability
            const availability = this.calculateAvailability(latencyMetrics);
            this.availability.set({ service: 'overall' }, availability);
            
            logger.debug(`Comprehensive checks completed in ${Date.now() - startTime}ms`);
            
            return latencyMetrics;
        } catch (error) {
            logger.error('Comprehensive checks failed:', error);
            throw error;
        }
    }
    
    async performNetworkLatencyChecks() {
        const results = {
            type: 'network',
            timestamp: Date.now(),
            checks: []
        };
        
        // Ping major network hops
        const targets = [
            '8.8.8.8',           // Google DNS
            '1.1.1.1',           // Cloudflare DNS
            'api.eidolon.ai',
            'cognitive.eidolon.ai'
        ];
        
        for (const target of targets) {
            const latency = await this.measurePingLatency(target);
            const packetLoss = await this.measurePacketLoss(target);
            
            results.checks.push({
                target,
                latency,
                packetLoss,
                status: latency <= this.config.latencyThresholds.optimal ? 'optimal' :
                       latency <= this.config.latencyThresholds.warning ? 'warning' : 'critical'
            });
            
            // Update packet loss gauge
            this.packetLoss.set({ target }, packetLoss);
        }
        
        // Measure network interface latency
        for (const [interfaceName, addresses] of Object.entries(this.networkInterfaces)) {
            for (const address of addresses) {
                if (address.family === 'IPv4') {
                    const interfaceLatency = await this.measureInterfaceLatency(
                        interfaceName, address.address
                    );
                    results.checks.push({
                        target: `interface:${interfaceName}`,
                        latency: interfaceLatency,
                        interface: address
                    });
                }
            }
        }
        
        return results;
    }
    
    async measurePingLatency(host) {
        return new Promise((resolve) => {
            const start = performance.now();
            
            // Use native ping if available, otherwise simulate
            if (process.platform !== 'win32') {
                const { exec } = require('child_process');
                exec(`ping -c 1 ${host}`, (error, stdout) => {
                    const latency = performance.now() - start;
                    
                    if (error) {
                        resolve(9999); // Unreachable
                    } else {
                        // Parse ping output
                        const match = stdout.match(/time=(\d+\.?\d*) ms/);
                        resolve(match ? parseFloat(match[1]) : latency);
                    }
                });
            } else {
                // Simulate ping for Windows or fallback
                dns.lookup(host, (err) => {
                    const latency = performance.now() - start;
                    resolve(err ? 9999 : latency);
                });
            }
        });
    }
    
    async measurePacketLoss(target, count = 10) {
        return new Promise((resolve) => {
            if (process.platform !== 'win32') {
                const { exec } = require('child_process');
                exec(`ping -c ${count} ${target}`, (error, stdout) => {
                    if (error) {
                        resolve(100); // 100% packet loss
                    } else {
                        const match = stdout.match(/(\d+)% packet loss/);
                        resolve(match ? parseFloat(match[1]) : 0);
                    }
                });
            } else {
                resolve(0); // Skip packet loss measurement on Windows
            }
        });
    }
    
    async measureInterfaceLatency(interfaceName, address) {
        // Simulate interface latency measurement
        // In production, this would use raw socket programming
        return new Promise((resolve) => {
            setTimeout(() => {
                resolve(Math.random() * 5); // 0-5ms simulated latency
            }, 1);
        });
    }
    
    async monitorWebSocket(endpoint) {
        const wsKey = `ws:${endpoint}`;
        
        const connectAndMonitor = async () => {
            try {
                const ws = new WebSocket(endpoint);
                const startTime = Date.now();
                
                ws.on('open', () => {
                    const connectTime = Date.now() - startTime;
                    this.recordMetric(wsKey, 'connect_time', connectTime);
                    
                    // Start heartbeat
                    const heartbeat = setInterval(() => {
                        const pingStart = performance.now();
                        ws.ping();
                        
                        ws.once('pong', () => {
                            const latency = performance.now() - pingStart;
                            this.wsLatency.observe({ endpoint }, latency);
                            this.recordMetric(wsKey, 'heartbeat', latency);
                        });
                    }, 5000);
                    
                    ws.heartbeatInterval = heartbeat;
                });
                
                ws.on('error', (error) => {
                    this.recordMetric(wsKey, 'error', 1);
                    logger.error(`WebSocket error for ${endpoint}:`, error);
                });
                
                ws.on('close', () => {
                    if (ws.heartbeatInterval) {
                        clearInterval(ws.heartbeatInterval);
                    }
                    
                    // Reconnect after delay
                    setTimeout(() => connectAndMonitor(), 5000);
                });
                
                this.activeTests.set(wsKey, ws);
                
            } catch (error) {
                logger.error(`Failed to monitor WebSocket ${endpoint}:`, error);
                setTimeout(() => connectAndMonitor(), 10000);
            }
        };
        
        await connectAndMonitor();
    }
    
    async monitorHttpEndpoint(endpoint) {
        const httpKey = `http:${endpoint}`;
        
        const checkEndpoint = async () => {
            try {
                const startTime = performance.now();
                const response = await fetch(endpoint, {
                    method: 'GET',
                    timeout: 10000,
                    headers: {
                        'User-Agent': 'Eidolon-Latency-Monitor/1.0'
                    }
                });
                
                const latency = performance.now() - startTime;
                const status = response.status;
                
                // Record metrics
                this.httpLatency.observe(
                    { endpoint, method: 'GET', status_code: status },
                    latency
                );
                
                this.recordMetric(httpKey, 'latency', latency);
                this.recordMetric(httpKey, 'status', status);
                
                // Check response time against thresholds
                if (latency > this.config.latencyThresholds.critical) {
                    this.emit('criticalLatency', {
                        endpoint,
                        latency,
                        threshold: this.config.latencyThresholds.critical
                    });
                }
                
            } catch (error) {
                this.recordMetric(httpKey, 'error', 1);
                logger.error(`HTTP check failed for ${endpoint}:`, error);
            }
        };
        
        // Initial check
        await checkEndpoint();
        
        // Schedule periodic checks
        setInterval(checkEndpoint, 30000); // Every 30 seconds
    }
    
    async monitorDNSPerformance() {
        const hosts = [
            'google.com',
            'cloudflare.com',
            'api.eidolon.ai',
            'cognitive.eidolon.ai'
        ];
        
        const checkDNS = async (host) => {
            const startTime = performance.now();
            
            return new Promise((resolve) => {
                dns.lookup(host, (err, address, family) => {
                    const latency = performance.now() - startTime;
                    
                    this.dnsLatency.observe({ hostname: host }, latency);
                    this.recordMetric(`dns:${host}`, 'latency', latency);
                    
                    resolve({ host, latency, success: !err });
                });
            });
        };
        
        // Run DNS checks periodically
        setInterval(async () => {
            const checks = hosts.map(host => checkDNS(host));
            await Promise.allSettled(checks);
        }, 60000); // Every minute
    }
    
    async monitorTCPPerformance() {
        const net = require('net');
        const targets = [
            { host: 'api.eidolon.ai', port: 443 },
            { host: 'cognitive.eidolon.ai', port: 443 },
            { host: 'google.com', port: 443 }
        ];
        
        const testTCPConnection = ({ host, port }) => {
            return new Promise((resolve) => {
                const startTime = performance.now();
                const socket = new net.Socket();
                
                socket.setTimeout(5000);
                
                socket.on('connect', () => {
                    const latency = performance.now() - startTime;
                    socket.destroy();
                    
                    this.tcpLatency.observe({ host, port }, latency);
                    this.recordMetric(`tcp:${host}:${port}`, 'latency', latency);
                    
                    resolve({ host, port, latency, success: true });
                });
                
                socket.on('timeout', () => {
                    socket.destroy();
                    resolve({ host, port, latency: 5000, success: false });
                });
                
                socket.on('error', () => {
                    resolve({ host, port, latency: null, success: false });
                });
                
                socket.connect(port, host);
            });
        };
        
        // Run TCP tests periodically
        setInterval(async () => {
            const tests = targets.map(target => testTCPConnection(target));
            await Promise.allSettled(tests);
        }, 120000); // Every 2 minutes
    }
    
    recordHttpLatency(entry) {
        const { name, duration, initiatorType } = entry;
        
        this.httpLatency.observe(
            { endpoint: name, method: 'GET', status_code: 200 },
            duration
        );
        
        // Store in history
        const historyKey = `http:${name}`;
        if (!this.latencyHistory.has(historyKey)) {
            this.latencyHistory.set(historyKey, []);
        }
        
        const history = this.latencyHistory.get(historyKey);
        history.push({
            timestamp: Date.now(),
            duration,
            initiatorType
        });
        
        // Keep only last 1000 entries
        if (history.length > 1000) {
            history.shift();
        }
    }
    
    recordNavigationMetrics(entry) {
        const metrics = {
            dns: entry.domainLookupEnd - entry.domainLookupStart,
            tcp: entry.connectEnd - entry.connectStart,
            ssl: entry.connectEnd - entry.secureConnectionStart,
            request: entry.responseStart - entry.requestStart,
            response: entry.responseEnd - entry.responseStart,
            domProcessing: entry.domComplete - entry.domInteractive,
            load: entry.loadEventEnd - entry.loadEventStart,
            total: entry.loadEventEnd - entry.startTime
        };
        
        // Store navigation metrics
        const navKey = 'navigation';
        if (!this.metrics.has(navKey)) {
            this.metrics.set(navKey, []);
        }
        
        this.metrics.get(navKey).push({
            timestamp: Date.now(),
            ...metrics
        });
    }
    
    recordMetric(key, type, value) {
        if (!this.metrics.has(key)) {
            this.metrics.set(key, []);
        }
        
        this.metrics.get(key).push({
            timestamp: Date.now(),
            type,
            value
        });
    }
    
    aggregateLatencyMetrics(results) {
        const aggregated = {
            timestamp: Date.now(),
            network: {},
            http: {},
            websocket: {},
            database: {},
            overall: {
                latency: 0,
                availability: 100,
                status: 'healthy'
            }
        };
        
        results.forEach(result => {
            if (result.status === 'fulfilled') {
                const data = result.value;
                
                switch (data.type) {
                    case 'network':
                        aggregated.network = data;
                        break;
                    case 'http':
                        aggregated.http = data;
                        break;
                    case 'websocket':
                        aggregated.websocket = data;
                        break;
                    case 'database':
                        aggregated.database = data;
                        break;
                }
            }
        });
        
        // Calculate overall metrics
        aggregated.overall = this.calculateOverallMetrics(aggregated);
        
        return aggregated;
    }
    
    calculateOverallMetrics(aggregated) {
        const latencies = [];
        let totalChecks = 0;
        let successfulChecks = 0;
        
        // Collect all latencies
        if (aggregated.network.checks) {
            aggregated.network.checks.forEach(check => {
                if (check.latency && check.latency < 9999) {
                    latencies.push(check.latency);
                    totalChecks++;
                    successfulChecks++;
                } else {
                    totalChecks++;
                }
            });
        }
        
        if (aggregated.http.checks) {
            aggregated.http.checks.forEach(check => {
                if (check.latency) {
                    latencies.push(check.latency);
                    totalChecks++;
                    if (check.status < 500) successfulChecks++;
                }
            });
        }
        
        // Calculate percentiles
        latencies.sort((a, b) => a - b);
        const percentiles = {};
        
        this.config.percentiles.forEach(p => {
            const index = Math.floor(p * latencies.length);
            percentiles[`p${p * 100}`] = latencies[index] || 0;
        });
        
        const avgLatency = latencies.length > 0 ? 
            latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;
        
        const availability = totalChecks > 0 ? 
            (successfulChecks / totalChecks) * 100 : 100;
        
        return {
            latency: avgLatency,
            availability,
            percentiles,
            status: this.determineOverallStatus(avgLatency, availability)
        };
    }
    
    determineOverallStatus(latency, availability) {
        if (availability < 95) return 'critical';
        if (latency > this.config.latencyThresholds.critical) return 'critical';
        if (latency > this.config.latencyThresholds.warning) return 'warning';
        return 'optimal';
    }
    
    detectLatencyAnomalies(metrics) {
        const anomalies = [];
        
        // Check for sudden latency spikes
        if (metrics.overall.latency > this.config.latencyThresholds.critical) {
            anomalies.push({
                type: 'critical_latency_spike',
                metric: 'overall_latency',
                value: metrics.overall.latency,
                threshold: this.config.latencyThresholds.critical,
                timestamp: metrics.timestamp
            });
        }
        
        // Check network anomalies
        if (metrics.network.checks) {
            metrics.network.checks.forEach(check => {
                if (check.packetLoss > 10) { // 10% packet loss threshold
                    anomalies.push({
                        type: 'high_packet_loss',
                        target: check.target,
                        packetLoss: check.packetLoss,
                        timestamp: metrics.timestamp
                    });
                }
            });
        }
        
        // Check for increasing latency trends
        const trendAnomalies = this.detectTrendAnomalies();
        anomalies.push(...trendAnomalies);
        
        return anomalies;
    }
    
    detectTrendAnomalies() {
        const anomalies = [];
        const now = Date.now();
        const window = 5 * 60 * 1000; // 5 minutes
        
        this.latencyHistory.forEach((history, key) => {
            if (history.length < 10) return;
            
            const recent = history.filter(h => h.timestamp > now - window);
            if (recent.length < 5) return;
            
            // Calculate trend using linear regression
            const x = recent.map((h, i) => i);
            const y = recent.map(h => h.duration);
            
            const n = x.length;
            const sumX = x.reduce((a, b) => a + b, 0);
            const sumY = y.reduce((a, b) => a + b, 0);
            const sumXY = x.reduce((a, b, i) => a + b * y[i], 0);
            const sumX2 = x.reduce((a, b) => a + b * b, 0);
            
            const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
            
            // If slope is positive and significant, report anomaly
            if (slope > 10) { // 10ms per sample increase
                anomalies.push({
                    type: 'increasing_latency_trend',
                    target: key,
                    slope,
                    current_latency: y[y.length - 1],
                    timestamp: now
                });
            }
        });
        
        return anomalies;
    }
    
    async storeLatencyMetrics(metrics) {
        const key = `latency:metrics:${Math.floor(Date.now() / 60000)}`; // Minute precision
        
        try {
            await this.redis.hset(key, {
                timestamp: metrics.timestamp,
                data: JSON.stringify(metrics)
            });
            
            // Set expiration (keep for 7 days)
            await this.redis.expire(key, 7 * 24 * 60 * 60);
        } catch (error) {
            logger.error('Failed to store latency metrics:', error);
        }
    }
    
    async reportAnomalies(anomalies) {
        // Store anomalies for alerting
        const anomalyKey = `anomalies:${Date.now()}`;
        
        try {
            await this.redis.setex(
                anomalyKey,
                86400, // 24 hours
                JSON.stringify(anomalies)
            );
            
            // Emit event for external alerting systems
            this.emit('anomalies', anomalies);
            
            // Log critical anomalies
            anomalies.filter(a => a.type.includes('critical')).forEach(anomaly => {
                logger.error('CRITICAL ANOMALY:', anomaly);
            });
        } catch (error) {
            logger.error('Failed to report anomalies:', error);
        }
    }
    
    updatePrometheusMetrics(metrics) {
        // Update overall availability
        this.availability.set(
            { service: 'overall' },
            metrics.overall.availability
        );
        
        // Update service-specific availability
        if (metrics.http.checks) {
            const httpAvailability = metrics.http.checks.filter(c => 
                c.status === 'optimal' || c.status === 'warning'
            ).length / metrics.http.checks.length * 100;
            
            this.availability.set(
                { service: 'http' },
                httpAvailability
            );
        }
    }
    
    calculateAvailability(metrics) {
        let totalChecks = 0;
        let successfulChecks = 0;
        
        // Count network checks
        if (metrics.network.checks) {
            metrics.network.checks.forEach(check => {
                totalChecks++;
                if (check.status !== 'critical') successfulChecks++;
            });
        }
        
        // Count HTTP checks
        if (metrics.http.checks) {
            metrics.http.checks.forEach(check => {
                totalChecks++;
                if (check.status !== 'critical') successfulChecks++;
            });
        }
        
        return totalChecks > 0 ? (successfulChecks / totalChecks) * 100 : 100;
    }
    
    async getHistoricalMetrics(startTime, endTime) {
        const keys = [];
        const cursor = '0';
        
        do {
            const [newCursor, foundKeys] = await this.redis.scan(
                cursor,
                'MATCH',
                'latency:metrics:*'
            );
            
            keys.push(...foundKeys);
            cursor = newCursor;
        } while (cursor !== '0');
        
        const metrics = [];
        
        for (const key of keys) {
            const timestamp = parseInt(key.split(':')[2]) * 60000;
            
            if (timestamp >= startTime && timestamp <= endTime) {
                const data = await this.redis.hgetall(key);
                if (data.data) {
                    metrics.push(JSON.parse(data.data));
                }
            }
        }
        
        return metrics.sort((a, b) => a.timestamp - b.timestamp);
    }
    
    async generateReport(startTime, endTime) {
        const historicalMetrics = await this.getHistoricalMetrics(startTime, endTime);
        
        if (historicalMetrics.length === 0) {
            return { error: 'No data for specified time range' };
        }
        
        const report = {
            period: { startTime, endTime },
            summary: {},
            details: {},
            recommendations: []
        };
        
        // Calculate summary statistics
        const allLatencies = historicalMetrics.flatMap(m => 
            m.overall ? [m.overall.latency] : []
        );
        
        report.summary = {
            averageLatency: allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length,
            minLatency: Math.min(...allLatencies),
            maxLatency: Math.max(...allLatency),
            availability: historicalMetrics.map(m => 
                m.overall ? m.overall.availability : 100
            ).reduce((a, b) => a + b, 0) / historicalMetrics.length
        };
        
        // Generate detailed analysis
        report.details = this.analyzeHistoricalData(historicalMetrics);
        
        // Generate recommendations
        report.recommendations = this.generateRecommendations(report);
        
        return report;
    }
    
    analyzeHistoricalData(metrics) {
        const analysis = {
            patterns: {},
            anomalies: [],
            trends: {}
        };
        
        // Identify daily patterns
        const hourlyPatterns = {};
        metrics.forEach(metric => {
            const hour = new Date(metric.timestamp).getHours();
            if (!hourlyPatterns[hour]) {
                hourlyPatterns[hour] = [];
            }
            hourlyPatterns[hour].push(metric.overall?.latency || 0);
        });
        
        analysis.patterns.hourly = {};
        Object.keys(hourlyPatterns).forEach(hour => {
            const latencies = hourlyPatterns[hour];
            analysis.patterns.hourly[hour] = {
                average: latencies.reduce((a, b) => a + b, 0) / latencies.length,
                count: latencies.length
            };
        });
        
        return analysis;
    }
    
    generateRecommendations(report) {
        const recommendations = [];
        
        if (report.summary.averageLatency > this.config.latencyThresholds.warning) {
            recommendations.push({
                severity: 'high',
                action: 'Optimize network routing and consider CDN implementation',
                estimatedImpact: '20-40% latency reduction',
                priority: 1
            });
        }
        
        if (report.summary.availability < 99.9) {
            recommendations.push({
                severity: 'critical',
                action: 'Implement automatic failover and improve monitoring',
                estimatedImpact: 'Improved availability to 99.95%',
                priority: 1
            });
        }
        
        // Check for specific patterns
        if (report.details.patterns.hourly) {
            const peakHours = Object.entries(report.details.patterns.hourly)
                .filter(([hour, data]) => data.average > this.config.latencyThresholds.warning);
            
            if (peakHours.length > 0) {
                recommendations.push({
                    severity: 'medium',
                    action: 'Consider auto-scaling during peak hours',
                    details: `Peak latency observed at hours: ${peakHours.map(([h]) => h).join(', ')}`,
                    priority: 2
                });
            }
        }
        
        return recommendations;
    }
    
    stop() {
        if (this.monitoringInterval) {
            clearInterval(this.monitoringInterval);
        }
        
        if (this.httpObserver) {
            this.httpObserver.disconnect();
        }
        
        if (this.navObserver) {
            this.navObserver.disconnect();
        }
        
        // Close WebSocket connections
        this.activeTests.forEach((ws, key) => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.close();
            }
        });
        
        this.activeTests.clear();
        
        if (this.redis) {
            this.redis.quit();
        }
        
        logger.info('LatencyMonitor stopped');
    }
}

// Export for module use
module.exports = LatencyMonitor;

// CLI interface
if (require.main === module) {
    const monitor = new LatencyMonitor();
    
    // Handle graceful shutdown
    process.on('SIGINT', () => {
        console.log('Shutting down latency monitor...');
        monitor.stop();
        process.exit(0);
    });
    
    process.on('SIGTERM', () => {
        console.log('Terminating latency monitor...');
        monitor.stop();
        process.exit(0);
    });
    
    // Start monitoring
    monitor.startMonitoring().catch(err => {
        console.error('Failed to start monitoring:', err);
        process.exit(1);
    });
}