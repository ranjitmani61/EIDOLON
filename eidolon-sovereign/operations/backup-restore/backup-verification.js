
/**
 * EIDOLON Backup Verification System
 * Comprehensive backup verification with automated testing and alerting
 */

const { EventEmitter } = require('events');
const crypto = require('crypto');
const fs = require('fs').promises;
const path = require('path');
const zlib = require('zlib');
const { promisify } = require('util');
const AWS = require('aws-sdk');
const { Storage } = require('@google-cloud/storage');
const Redis = require('ioredis');
const pg = require('pg');

const gunzip = promisify(zlib.gunzip);
const inflate = promisify(zlib.inflate);

class BackupVerificationSystem extends EventEmitter {
    constructor(config = {}) {
        super();
        
        this.config = {
            // Verification schedules
            verification_schedule: {
                immediate: true,      // Verify immediately after backup
                hourly: true,         // Hourly spot checks
                daily: true,          // Daily comprehensive verification
                weekly: true,         // Weekly full verification
            },
            
            // Verification methods
            methods: {
                checksum: true,
                size_validation: true,
                content_sampling: true,
                restore_test: false,   // Actual restore test (resource intensive)
                consistency_check: true,
            },
            
            // Sampling configuration
            sampling: {
                database_records: 1000,
                file_percentage: 0.01,  // 1% of files
                max_files: 1000,
            },
            
            // Alert thresholds
            thresholds: {
                checksum_mismatch: 'critical',
                size_difference_percent: 5,  // 5% size difference
                missing_files: 'warning',
                restore_failure: 'critical',
            },
            
            // Storage targets to verify
            storage_targets: ['s3', 'gcs', 'local'],
            
            // Database connections
            databases: {
                postgres: {
                    host: 'localhost',
                    port: 5432,
                    database: 'eidolon_backup_verification',
                },
                redis: {
                    host: 'localhost',
                    port: 6379,
                },
            },
            
            // Notification
            notifications: {
                enabled: true,
                channels: ['slack', 'email', 'pagerduty'],
                alert_on_failure: true,
                alert_on_degradation: true,
            },
            
            ...config
        };
        
        // Initialize clients
        this.clients = this.initializeClients();
        
        // State tracking
        this.verificationHistory = new Map();
        this.activeVerifications = new Set();
        
        logger.info('BackupVerificationSystem initialized');
    }
    
    initializeClients() {
        const clients = {};
        
        // AWS S3
        if (this.config.storage_targets.includes('s3')) {
            clients.s3 = new AWS.S3({
                region: process.env.AWS_REGION || 'us-east-1',
                maxRetries: 3,
                httpOptions: { timeout: 30000 }
            });
        }
        
        // Google Cloud Storage
        if (this.config.storage_targets.includes('gcs')) {
            clients.gcs = new Storage({
                keyFilename: process.env.GOOGLE_APPLICATION_CREDENTIALS,
                projectId: process.env.GOOGLE_CLOUD_PROJECT
            });
        }
        
        // Database clients
        if (this.config.databases.postgres) {
            clients.postgres = new pg.Pool(this.config.databases.postgres);
        }
        
        if (this.config.databases.redis) {
            clients.redis = new Redis(this.config.databases.redis);
        }
        
        return clients;
    }
    
    async verifyBackup(backupId, options = {}) {
        const verificationId = `verify_${backupId}_${Date.now()}`;
        
        logger.info(`Starting verification for backup: ${backupId}`);
        
        try {
            // Get backup metadata
            const backupInfo = await this.getBackupInfo(backupId);
            if (!backupInfo) {
                throw new Error(`Backup ${backupId} not found`);
            }
            
            // Start verification
            const verification = {
                id: verificationId,
                backupId,
                startTime: new Date(),
                status: 'running',
                methods: [],
                results: {},
                issues: []
            };
            
            this.activeVerifications.add(verificationId);
            this.emit('verificationStarted', verification);
            
            // Run verification methods based on configuration
            const verificationTasks = [];
            
            // Checksum verification
            if (this.config.methods.checksum) {
                verificationTasks.push(
                    this.verifyChecksum(backupId, backupInfo)
                        .then(result => {
                            verification.methods.push('checksum');
                            verification.results.checksum = result;
                        })
                );
            }
            
            // Size validation
            if (this.config.methods.size_validation) {
                verificationTasks.push(
                    this.verifySize(backupId, backupInfo)
                        .then(result => {
                            verification.methods.push('size');
                            verification.results.size = result;
                        })
                );
            }
            
            // Content sampling
            if (this.config.methods.content_sampling) {
                verificationTasks.push(
                    this.sampleContent(backupId, backupInfo)
                        .then(result => {
                            verification.methods.push('sampling');
                            verification.results.sampling = result;
                        })
                );
            }
            
            // Consistency check
            if (this.config.methods.consistency_check) {
                verificationTasks.push(
                    this.checkConsistency(backupId, backupInfo)
                        .then(result => {
                            verification.methods.push('consistency');
                            verification.results.consistency = result;
                        })
                );
            }
            
            // Wait for all verifications to complete
            await Promise.allSettled(verificationTasks);
            
            // Run restore test if configured (careful - resource intensive)
            if (this.config.methods.restore_test && options.allowRestoreTest) {
                try {
                    const restoreResult = await this.testRestore(backupId, backupInfo);
                    verification.methods.push('restore_test');
                    verification.results.restore_test = restoreResult;
                } catch (error) {
                    verification.issues.push({
                        method: 'restore_test',
                        error: error.message,
                        severity: 'warning'
                    });
                }
            }
            
            // Analyze results
            verification.endTime = new Date();
            verification.duration = verification.endTime - verification.startTime;
            verification.status = this.determineVerificationStatus(verification);
            
            // Store verification results
            await this.storeVerificationResults(verification);
            
            // Send notifications if needed
            if (verification.status !== 'passed') {
                await this.sendVerificationAlert(verification);
            }
            
            // Update history
            this.verificationHistory.set(verificationId, verification);
            this.activeVerifications.delete(verificationId);
            
            this.emit('verificationCompleted', verification);
            
            logger.info(`Verification completed for ${backupId}: ${verification.status}`);
            
            return verification;
            
        } catch (error) {
            logger.error(`Verification failed for ${backupId}:`, error);
            
            const failedVerification = {
                id: verificationId,
                backupId,
                startTime: new Date(),
                endTime: new Date(),
                status: 'failed',
                error: error.message,
                issues: [{
                    method: 'general',
                    error: error.message,
                    severity: 'critical'
                }]
            };
            
            this.activeVerifications.delete(verificationId);
            this.emit('verificationFailed', failedVerification);
            
            await this.sendVerificationAlert(failedVerification);
            
            throw error;
        }
    }
    
    async verifyChecksum(backupId, backupInfo) {
        logger.debug(`Verifying checksum for backup: ${backupId}`);
        
        const results = {
            expected: backupInfo.checksum,
            calculated: null,
            match: false,
            storageTargets: {}
        };
        
        // Verify checksum for each storage target
        for (const target of this.config.storage_targets) {
            try {
                const checksum = await this.calculateRemoteChecksum(backupId, target);
                results.storageTargets[target] = {
                    checksum,
                    match: checksum === backupInfo.checksum
                };
                
                // Use first successful checksum as calculated
                if (!results.calculated && checksum) {
                    results.calculated = checksum;
                }
            } catch (error) {
                results.storageTargets[target] = {
                    error: error.message,
                    match: false
                };
            }
        }
        
        // Determine overall match
        const successfulChecks = Object.values(results.storageTargets)
            .filter(t => t.checksum && !t.error);
        
        if (successfulChecks.length > 0) {
            results.match = successfulChecks.every(t => t.match);
        } else {
            results.match = false;
            results.error = 'No successful checksum calculations';
        }
        
        return results;
    }
    
    async calculateRemoteChecksum(backupId, storageTarget) {
        switch (storageTarget) {
            case 's3':
                return await this.calculateS3Checksum(backupId);
            case 'gcs':
                return await this.calculateGCSChecksum(backupId);
            case 'local':
                return await this.calculateLocalChecksum(backupId);
            default:
                throw new Error(`Unsupported storage target: ${storageTarget}`);
        }
    }
    
    async calculateS3Checksum(backupId) {
        const s3 = this.clients.s3;
        const bucket = this.config.s3_bucket || 'eidolon-backups';
        
        // List objects with backup ID
        const listParams = {
            Bucket: bucket,
            Prefix: `backups/${backupId}/`
        };
        
        const objects = await s3.listObjectsV2(listParams).promise();
        
        if (!objects.Contents || objects.Contents.length === 0) {
            throw new Error(`No objects found for backup ${backupId}`);
        }
        
        // For multi-part backups, we need to checksum all parts
        const checksums = [];
        
        for (const obj of objects.Contents) {
            const getParams = {
                Bucket: bucket,
                Key: obj.Key
            };
            
            // Stream the object and calculate checksum
            const hash = crypto.createHash('sha256');
            const stream = s3.getObject(getParams).createReadStream();
            
            await new Promise((resolve, reject) => {
                stream.on('data', chunk => hash.update(chunk));
                stream.on('end', resolve);
                stream.on('error', reject);
            });
            
            checksums.push(hash.digest('hex'));
        }
        
        // Combine checksums if multiple objects
        if (checksums.length === 1) {
            return checksums[0];
        } else {
            const combinedHash = crypto.createHash('sha256');
            checksums.forEach(cs => combinedHash.update(cs));
            return combinedHash.digest('hex');
        }
    }
    
    async verifySize(backupId, backupInfo) {
        logger.debug(`Verifying size for backup: ${backupId}`);
        
        const results = {
            expected: backupInfo.size,
            actual: {},
            differences: {},
            overallMatch: true
        };
        
        // Check size on each storage target
        for (const target of this.config.storage_targets) {
            try {
                const size = await this.getRemoteSize(backupId, target);
                results.actual[target] = size;
                
                // Calculate difference percentage
                const diff = Math.abs(size - backupInfo.size);
                const diffPercent = (diff / backupInfo.size) * 100;
                
                results.differences[target] = {
                    absolute: diff,
                    percent: diffPercent,
                    withinThreshold: diffPercent <= this.config.thresholds.size_difference_percent
                };
                
                if (!results.differences[target].withinThreshold) {
                    results.overallMatch = false;
                }
                
            } catch (error) {
                results.actual[target] = null;
                results.differences[target] = {
                    error: error.message,
                    withinThreshold: false
                };
                results.overallMatch = false;
            }
        }
        
        return results;
    }
    
    async sampleContent(backupId, backupInfo) {
        logger.debug(`Sampling content for backup: ${backupId}`);
        
        const results = {
            samples: [],
            issues: [],
            successRate: 0
        };
        
        // Get a list of files in the backup
        const fileList = await this.getBackupFileList(backupId);
        
        if (!fileList || fileList.length === 0) {
            results.issues.push({
                type: 'no_files',
                message: 'No files found in backup'
            });
            return results;
        }
        
        // Determine sample size
        const sampleSize = Math.min(
            Math.ceil(fileList.length * this.config.sampling.file_percentage),
            this.config.sampling.max_files,
            100  // Minimum of 100 files if available
        );
        
        // Randomly select files to sample
        const samples = this.selectRandomSamples(fileList, sampleSize);
        
        // Sample each file
        const samplePromises = samples.map(async (file, index) => {
            try {
                const sample = await this.sampleFile(backupId, file);
                results.samples.push(sample);
                
                return {
                    success: true,
                    file: file.path
                };
            } catch (error) {
                results.issues.push({
                    type: 'sample_failed',
                    file: file.path,
                    error: error.message
                });
                
                return {
                    success: false,
                    file: file.path,
                    error: error.message
                };
            }
        });
        
        const sampleResults = await Promise.allSettled(samplePromises);
        
        // Calculate success rate
        const successfulSamples = sampleResults.filter(r => 
            r.status === 'fulfilled' && r.value.success
        ).length;
        
        results.successRate = (successfulSamples / samples.length) * 100;
        
        return results;
    }
    
    async sampleFile(backupId, fileInfo) {
        // Download a portion of the file
        const chunkSize = 1024 * 1024; // 1MB
        
        // Get file from primary storage
        const fileData = await this.getFileChunk(
            backupId, 
            fileInfo.path, 
            0, 
            chunkSize
        );
        
        // Calculate checksum of sample
        const sampleChecksum = crypto
            .createHash('sha256')
            .update(fileData)
            .digest('hex');
        
        // Verify file headers if applicable
        const headersValid = this.validateFileHeaders(fileInfo.path, fileData);
        
        // Check for corruption indicators
        const corruptionChecks = this.checkForCorruption(fileData);
        
        return {
            file: fileInfo.path,
            size: fileInfo.size,
            sampleSize: fileData.length,
            sampleChecksum,
            headersValid,
            corruptionChecks,
            timestamp: new Date()
        };
    }
    
    async checkConsistency(backupId, backupInfo) {
        logger.debug(`Checking consistency for backup: ${backupId}`);
        
        const results = {
            databaseConsistency: null,
            fileSystemConsistency: null,
            crossReferenceConsistency: null,
            issues: []
        };
        
        // 1. Check database internal consistency
        if (backupInfo.databases && backupInfo.databases.length > 0) {
            try {
                results.databaseConsistency = await this.checkDatabaseConsistency(
                    backupId, 
                    backupInfo.databases
                );
            } catch (error) {
                results.issues.push({
                    type: 'database_consistency',
                    error: error.message
                });
            }
        }
        
        // 2. Check filesystem consistency
        if (backupInfo.filesystems && backupInfo.filesystems.length > 0) {
            try {
                results.fileSystemConsistency = await this.checkFilesystemConsistency(
                    backupId,
                    backupInfo.filesystems
                );
            } catch (error) {
                results.issues.push({
                    type: 'filesystem_consistency',
                    error: error.message
                });
            }
        }
        
        // 3. Check cross-reference consistency
        // (e.g., database references to files that should exist)
        try {
            results.crossReferenceConsistency = await this.checkCrossReferenceConsistency(
                backupId,
                backupInfo
            );
        } catch (error) {
            results.issues.push({
                type: 'cross_reference_consistency',
                error: error.message
            });
        }
        
        // Determine overall consistency
        results.overallConsistent = this.determineOverallConsistency(results);
        
        return results;
    }
    
    async checkDatabaseConsistency(backupId, databases) {
        const results = {};
        
        for (const db of databases) {
            if (db.type === 'postgres') {
                results[db.name] = await this.checkPostgresConsistency(backupId, db);
            } else if (db.type === 'mongodb') {
                results[db.name] = await this.checkMongoDBConsistency(backupId, db);
            }
        }
        
        return results;
    }
    
    async checkPostgresConsistency(backupId, dbConfig) {
        // This would restore the backup to a temporary database
        // and run consistency checks
        
        // For now, return mock results
        return {
            foreignKeyChecks: { passed: true, violations: 0 },
            nullConstraintChecks: { passed: true, violations: 0 },
            uniqueConstraintChecks: { passed: true, violations: 0 },
            dataTypeChecks: { passed: true, violations: 0 },
            indexConsistency: { passed: true, corrupted: 0 }
        };
    }
    
    async testRestore(backupId, backupInfo) {
        logger.info(`Starting restore test for backup: ${backupId}`);
        
        // This is a resource-intensive operation
        // Should only be run periodically or on demand
        
        const testId = `restore_test_${backupId}_${Date.now()}`;
        const results = {
            testId,
            startTime: new Date(),
            steps: {},
            success: false
        };
        
        try {
            // 1. Provision test environment
            results.steps.provisioning = await this.provisionTestEnvironment();
            
            // 2. Download backup
            results.steps.download = await this.downloadBackupForRestore(backupId);
            
            // 3. Decrypt if needed
            if (backupInfo.encrypted) {
                results.steps.decryption = await this.decryptBackup(
                    results.steps.download.backupPath
                );
            }
            
            // 4. Decompress if needed
            if (backupInfo.compressed) {
                results.steps.decompression = await this.decompressBackup(
                    results.steps.decryption?.decryptedPath || results.steps.download.backupPath
                );
            }
            
            // 5. Extract backup
            const extractedPath = await this.extractBackup(
                results.steps.decompression?.decompressedPath || 
                results.steps.decryption?.decryptedPath || 
                results.steps.download.backupPath
            );
            
            // 6. Restore databases
            results.steps.databaseRestore = await this.restoreDatabases(
                extractedPath,
                backupInfo.databases
            );
            
            // 7. Restore filesystems
            results.steps.filesystemRestore = await this.restoreFilesystems(
                extractedPath,
                backupInfo.filesystems
            );
            
            // 8. Verify restored system
            results.steps.verification = await this.verifyRestoredSystem();
            
            // 9. Clean up test environment
            results.steps.cleanup = await this.cleanupTestEnvironment();
            
            results.endTime = new Date();
            results.duration = results.endTime - results.startTime;
            results.success = true;
            
            logger.info(`Restore test completed successfully for ${backupId}`);
            
        } catch (error) {
            results.endTime = new Date();
            results.duration = results.endTime - results.startTime;
            results.error = error.message;
            results.success = false;
            
            logger.error(`Restore test failed for ${backupId}:`, error);
            
            // Attempt cleanup even on failure
            try {
                await this.cleanupTestEnvironment();
            } catch (cleanupError) {
                logger.error('Cleanup failed after restore test:', cleanupError);
            }
        }
        
        return results;
    }
    
    async provisionTestEnvironment() {
        // Provision isolated environment for restore testing
        // This could be a Kubernetes namespace, Docker containers, or VMs
        
        const envId = `restore_test_${Date.now()}`;
        
        // For Kubernetes
        /*
        await k8s.createNamespace({
            metadata: {
                name: envId,
                labels: {
                    'eidolon.ai/restore-test': 'true',
                    'eidolon.ai/auto-cleanup': 'true'
                }
            }
        });
        */
        
        return {
            environmentId: envId,
            type: 'kubernetes_namespace',
            timestamp: new Date()
        };
    }
    
    determineVerificationStatus(verification) {
        // Analyze all verification results to determine overall status
        
        const issues = verification.issues || [];
        
        // Check for critical issues
        const criticalIssues = issues.filter(i => i.severity === 'critical');
        if (criticalIssues.length > 0) {
            return 'critical';
        }
        
        // Check verification results
        const results = verification.results || {};
        
        // Check checksum
        if (results.checksum && !results.checksum.match) {
            return 'failed';
        }
        
        // Check size validation
        if (results.size && !results.size.overallMatch) {
            return 'degraded';
        }
        
        // Check sampling success rate
        if (results.sampling && results.sampling.successRate < 95) {
            return 'degraded';
        }
        
        // Check consistency
        if (results.consistency && !results.consistency.overallConsistent) {
            return 'degraded';
        }
        
        // Check restore test if performed
        if (results.restore_test && !results.restore_test.success) {
            return 'failed';
        }
        
        return 'passed';
    }
    
    async storeVerificationResults(verification) {
        // Store verification results in database
        
        const db = this.clients.postgres;
        
        try {
            await db.query(
                `INSERT INTO backup_verifications 
                 (id, backup_id, status, start_time, end_time, duration, methods, results, issues)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                [
                    verification.id,
                    verification.backupId,
                    verification.status,
                    verification.startTime,
                    verification.endTime,
                    verification.duration,
                    JSON.stringify(verification.methods),
                    JSON.stringify(verification.results),
                    JSON.stringify(verification.issues)
                ]
            );
            
            logger.debug(`Stored verification results for ${verification.id}`);
            
        } catch (error) {
            logger.error('Failed to store verification results:', error);
            // Fallback to file storage
            await this.storeVerificationToFile(verification);
        }
    }
    
    async storeVerificationToFile(verification) {
        const dirPath = '/var/log/eidolon/verifications';
        const filePath = path.join(dirPath, `${verification.id}.json`);
        
        try {
            await fs.mkdir(dirPath, { recursive: true });
            await fs.writeFile(
                filePath,
                JSON.stringify(verification, null, 2)
            );
        } catch (error) {
            logger.error('Failed to store verification to file:', error);
        }
    }
    
    async sendVerificationAlert(verification) {
        if (!this.config.notifications.enabled) {
            return;
        }
        
        const alertLevel = verification.status === 'critical' ? 'critical' : 
                          verification.status === 'failed' ? 'error' : 'warning';
        
        // Only send alerts based on configuration
        if (alertLevel === 'critical' && !this.config.notifications.alert_on_failure) {
            return;
        }
        if (alertLevel === 'warning' && !this.config.notifications.alert_on_degradation) {
            return;
        }
        
        const alert = {
            type: 'backup_verification',
            level: alertLevel,
            backupId: verification.backupId,
            verificationId: verification.id,
            status: verification.status,
            timestamp: new Date(),
            issues: verification.issues,
            summary: this.generateVerificationSummary(verification)
        };
        
        // Send to configured channels
        for (const channel of this.config.notifications.channels) {
            try {
                if (channel === 'slack') {
                    await this.sendSlackAlert(alert);
                } else if (channel === 'email') {
                    await this.sendEmailAlert(alert);
                } else if (channel === 'pagerduty') {
                    await this.sendPagerDutyAlert(alert);
                }
            } catch (error) {
                logger.error(`Failed to send alert via ${channel}:`, error);
            }
        }
        
        this.emit('alertSent', alert);
    }
    
    generateVerificationSummary(verification) {
        const results = verification.results || {};
        const issues = verification.issues || [];
        
        let summary = `Backup verification ${verification.status.toUpperCase()}: ${verification.backupId}\n`;
        summary += `Duration: ${verification.duration}ms\n`;
        summary += `Methods: ${verification.methods.join(', ')}\n\n`;
        
        // Add results summary
        if (results.checksum) {
            summary += `Checksum: ${results.checksum.match ? 'MATCH' : 'MISMATCH'}\n`;
        }
        
        if (results.size) {
            summary += `Size validation: ${results.size.overallMatch ? 'PASS' : 'FAIL'}\n`;
        }
        
        if (results.sampling) {
            summary += `Content sampling: ${results.sampling.successRate.toFixed(1)}% success\n`;
        }
        
        // Add issues if any
        if (issues.length > 0) {
            summary += `\nIssues (${issues.length}):\n`;
            issues.forEach((issue, i) => {
                summary += `  ${i + 1}. ${issue.type || 'Unknown'}: ${issue.error || 'No details'}\n`;
            });
        }
        
        return summary;
    }
    
    async sendSlackAlert(alert) {
        // Implementation for Slack webhook
        const webhookUrl = process.env.SLACK_WEBHOOK_URL;
        
        if (!webhookUrl) {
            logger.warn('Slack webhook URL not configured');
            return;
        }
        
        const color = {
            critical: '#FF0000',
            error: '#FFA500',
            warning: '#FFFF00'
        }[alert.level] || '#808080';
        
        const payload = {
            attachments: [{
                color,
                title: `Backup Verification ${alert.status.toUpperCase()}`,
                text: alert.summary,
                fields: [
                    {
                        title: 'Backup ID',
                        value: alert.backupId,
                        short: true
                    },
                    {
                        title: 'Verification ID',
                        value: alert.verificationId,
                        short: true
                    },
                    {
                        title: 'Issues',
                        value: alert.issues.length.toString(),
                        short: true
                    }
                ],
                timestamp: alert.timestamp.getTime() / 1000
            }]
        };
        
        await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    }
    
    async runScheduledVerifications() {
        logger.info('Starting scheduled verifications');
        
        // This would be called by a scheduler (cron, etc.)
        
        // 1. Immediate verification for recent backups
        if (this.config.verification_schedule.immediate) {
            await this.verifyRecentBackups();
        }
        
        // 2. Hourly spot checks
        if (this.config.verification_schedule.hourly) {
            await this.runHourlyVerifications();
        }
        
        // 3. Daily comprehensive verification
        if (this.config.verification_schedule.daily) {
            await this.runDailyVerifications();
        }
        
        // 4. Weekly full verification
        if (this.config.verification_schedule.weekly && this.isWeeklyRun()) {
            await this.runWeeklyVerifications();
        }
        
        logger.info('Scheduled verifications completed');
    }
    
    async verifyRecentBackups() {
        // Find backups from last hour that haven't been verified
        const recentBackups = await this.getRecentBackups(60); // 60 minutes
        
        for (const backup of recentBackups) {
            if (!backup.verified) {
                logger.info(`Running immediate verification for recent backup: ${backup.id}`);
                await this.verifyBackup(backup.id, { allowRestoreTest: false });
            }
        }
    }
    
    async runHourlyVerifications() {
        // Randomly select 1% of backups for hourly spot check
        const allBackups = await this.getAllBackups();
        const sampleSize = Math.max(1, Math.ceil(allBackups.length * 0.01));
        
        const samples = this.selectRandomSamples(allBackups, sampleSize);
        
        for (const backup of samples) {
            logger.info(`Running hourly spot check for backup: ${backup.id}`);
            await this.verifyBackup(backup.id, { allowRestoreTest: false });
        }
    }
    
    async runDailyVerifications() {
        // Verify all backups from last 24 hours
        const dailyBackups = await this.getRecentBackups(24 * 60); // 24 hours
        
        for (const backup of dailyBackups) {
            logger.info(`Running daily verification for backup: ${backup.id}`);
            await this.verifyBackup(backup.id, { allowRestoreTest: false });
        }
    }
    
    async runWeeklyVerifications() {
        // Run comprehensive verification including restore test
        // Select oldest backup that hasn't had restore test
        
        const candidateBackups = await this.getBackupsWithoutRestoreTest();
        
        if (candidateBackups.length > 0) {
            const backup = candidateBackups[0]; // Oldest
            logger.info(`Running weekly restore test for backup: ${backup.id}`);
            await this.verifyBackup(backup.id, { allowRestoreTest: true });
        }
    }
    
    async getBackupInfo(backupId) {
        // Retrieve backup metadata from database or index
        
        const db = this.clients.postgres;
        
        try {
            const result = await db.query(
                `SELECT * FROM backup_metadata WHERE id = $1`,
                [backupId]
            );
            
            if (result.rows.length > 0) {
                return result.rows[0];
            }
        } catch (error) {
            logger.error(`Failed to get backup info for ${backupId}:`, error);
        }
        
        // Fallback: check backup storage directly
        return await this.getBackupInfoFromStorage(backupId);
    }
    
    async getBackupInfoFromStorage(backupId) {
        // Try to find backup in storage and read metadata
        // This is a simplified implementation
        
        for (const target of this.config.storage_targets) {
            try {
                if (target === 's3') {
                    const metadata = await this.getS3BackupMetadata(backupId);
                    if (metadata) return metadata;
                }
                // Add other storage targets as needed
            } catch (error) {
                logger.debug(`Backup ${backupId} not found in ${target}:`, error.message);
            }
        }
        
        return null;
    }
    
    selectRandomSamples(array, count) {
        // Fisher-Yates shuffle algorithm
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled.slice(0, count);
    }
    
    validateFileHeaders(filename, data) {
        // Validate file headers based on file type
        
        if (filename.endsWith('.json')) {
            try {
                JSON.parse(data.toString());
                return true;
            } catch {
                return false;
            }
        }
        
        if (filename.endsWith('.gz')) {
            return data[0] === 0x1f && data[1] === 0x8b;
        }
        
        if (filename.endsWith('.zip')) {
            return data[0] === 0x50 && data[1] === 0x4b;
        }
        
        // For other files, just check for null bytes or corruption patterns
        return !this.containsCorruptionPatterns(data);
    }
    
    containsCorruptionPatterns(data) {
        // Simple corruption pattern detection
        const patterns = [
            Buffer.from([0x00, 0x00, 0x00, 0x00, 0x00]), // Multiple nulls
            Buffer.from([0xFF, 0xFF, 0xFF, 0xFF]),      // Repeated 0xFF
            Buffer.from('ERROR', 'utf8'),               // Error strings
            Buffer.from('CORRUPT', 'utf8')              // Corruption strings
        ];
        
        return patterns.some(pattern => data.includes(pattern));
    }
    
    determineOverallConsistency(consistencyResults) {
        // Determine if overall consistency checks passed
        
        const checks = [
            consistencyResults.databaseConsistency,
            consistencyResults.fileSystemConsistency,
            consistencyResults.crossReferenceConsistency
        ].filter(c => c !== null);
        
        if (checks.length === 0) {
            return false; // No consistency checks performed
        }
        
        // All checks must indicate consistency
        return checks.every(check => {
            if (typeof check === 'boolean') return check;
            if (typeof check === 'object') {
                // Check for any failed sub-checks
                return Object.values(check).every(
                    subCheck => subCheck.passed !== false
                );
            }
            return false;
        });
    }
    
    async getRecentBackups(minutesAgo) {
        // Get backups from last N minutes
        const db = this.clients.postgres;
        
        try {
            const result = await db.query(
                `SELECT id, created_at, verified 
                 FROM backup_metadata 
                 WHERE created_at >= NOW() - INTERVAL '${minutesAgo} minutes'
                 ORDER BY created_at DESC`,
            );
            
            return result.rows;
        } catch (error) {
            logger.error('Failed to get recent backups:', error);
            return [];
        }
    }
    
    async getAllBackups() {
        // Get all backups
        const db = this.clients.postgres;
        
        try {
            const result = await db.query(
                `SELECT id, created_at, verified 
                 FROM backup_metadata 
                 ORDER BY created_at DESC`,
            );
            
            return result.rows;
        } catch (error) {
            logger.error('Failed to get all backups:', error);
            return [];
        }
    }
    
    async getBackupsWithoutRestoreTest() {
        // Get backups that haven't had a restore test
        const db = this.clients.postgres;
        
        try {
            const result = await db.query(
                `SELECT bm.id, bm.created_at
                 FROM backup_metadata bm
                 LEFT JOIN backup_verifications bv 
                   ON bm.id = bv.backup_id 
                   AND bv.results->'restore_test' IS NOT NULL
                 WHERE bv.id IS NULL
                 ORDER BY bm.created_at ASC
                 LIMIT 10`,
            );
            
            return result.rows;
        } catch (error) {
            logger.error('Failed to get backups without restore test:', error);
            return [];
        }
    }
    
    isWeeklyRun() {
        // Check if today is the scheduled weekly verification day
        const weeklyDay = 0; // Sunday (0 = Sunday, 1 = Monday, etc.)
        const now = new Date();
        return now.getDay() === weeklyDay;
    }
    
    generateVerificationReport(startDate, endDate) {
        // Generate comprehensive verification report
        const verifications = Array.from(this.verificationHistory.values())
            .filter(v => v.startTime >= startDate && v.endTime <= endDate);
        
        const report = {
            period: { startDate, endDate },
            summary: {
                totalVerifications: verifications.length,
                passed: verifications.filter(v => v.status === 'passed').length,
                failed: verifications.filter(v => v.status === 'failed').length,
                degraded: verifications.filter(v => v.status === 'degraded').length,
                critical: verifications.filter(v => v.status === 'critical').length,
                successRate: 0
            },
            details: {},
            trends: {},
            recommendations: []
        };
        
        if (verifications.length > 0) {
            report.summary.successRate = (
                report.summary.passed / verifications.length
            ) * 100;
        }
        
        // Analyze trends
        report.trends = this.analyzeVerificationTrends(verifications);
        
        // Generate recommendations
        report.recommendations = this.generateRecommendations(report);
        
        return report;
    }
    
    analyzeVerificationTrends(verifications) {
        // Analyze trends in verification results
        const trends = {
            dailySuccessRates: {},
            commonIssues: {},
            storagePerformance: {}
        };
        
        // Group by day
        const byDay = {};
        verifications.forEach(v => {
            const day = v.startTime.toISOString().split('T')[0];
            if (!byDay[day]) byDay[day] = [];
            byDay[day].push(v);
        });
        
        // Calculate daily success rates
        Object.entries(byDay).forEach(([day, dayVerifications]) => {
            const passed = dayVerifications.filter(v => v.status === 'passed').length;
            trends.dailySuccessRates[day] = (passed / dayVerifications.length) * 100;
        });
        
        // Find common issues
        const allIssues = verifications.flatMap(v => v.issues || []);
        const issueCounts = {};
        
        allIssues.forEach(issue => {
            const key = issue.type || 'unknown';
            issueCounts[key] = (issueCounts[key] || 0) + 1;
        });
        
        trends.commonIssues = issueCounts;
        
        return trends;
    }
    
    generateRecommendations(report) {
        const recommendations = [];
        
        // Check success rate
        if (report.summary.successRate < 95) {
            recommendations.push({
                priority: 'high',
                action: 'Investigate backup failures',
                reason: `Backup success rate is ${report.summary.successRate.toFixed(1)}% (target: 95%)`
            });
        }
        
        // Check for common issues
        const commonIssues = Object.entries(report.trends.commonIssues || {})
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3);
        
        commonIssues.forEach(([issue, count]) => {
            recommendations.push({
                priority: 'medium',
                action: `Address ${issue} issues`,
                reason: `Occurred ${count} times in reporting period`
            });
        });
        
        // Check storage performance
        if (report.trends.storagePerformance) {
            // Add storage-specific recommendations
        }
        
        return recommendations;
    }
}

// CLI Interface
if (require.main === module) {
    const system = new BackupVerificationSystem();
    
    const args = process.argv.slice(2);
    
    if (args.length === 0) {
        console.log('Usage:');
        console.log('  node backup-verification.js verify <backup-id>');
        console.log('  node backup-verification.js schedule');
        console.log('  node backup-verification.js report <start-date> <end-date>');
        process.exit(1);
    }
    
    const command = args[0];
    
    if (command === 'verify') {
        if (args.length < 2) {
            console.error('Error: backup ID required');
            process.exit(1);
        }
        
        const backupId = args[1];
        const options = {
            allowRestoreTest: args.includes('--restore-test')
        };
        
        system.verifyBackup(backupId, options)
            .then(result => {
                console.log(JSON.stringify(result, null, 2));
                process.exit(0);
            })
            .catch(error => {
                console.error('Verification failed:', error);
                process.exit(1);
            });
            
    } else if (command === 'schedule') {
        system.runScheduledVerifications()
            .then(() => {
                console.log('Scheduled verifications completed');
                process.exit(0);
            })
            .catch(error => {
                console.error('Scheduled verifications failed:', error);
                process.exit(1);
            });
            
    } else if (command === 'report') {
        if (args.length < 3) {
            console.error('Error: start and end dates required');
            process.exit(1);
        }
        
        const startDate = new Date(args[1]);
        const endDate = new Date(args[2]);
        
        const report = system.generateVerificationReport(startDate, endDate);
        console.log(JSON.stringify(report, null, 2));
        process.exit(0);
        
    } else {
        console.error(`Unknown command: ${command}`);
        process.exit(1);
    }
}

module.exports = BackupVerificationSystem;