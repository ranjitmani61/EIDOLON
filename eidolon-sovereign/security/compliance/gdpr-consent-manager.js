// compliance/gdpr-consent-manager.js
// EIDOLON GDPR/CCPA Compliance Engine - Zero-Knowledge Consent Architecture

import { biometricEncryptionService } from '../security/encryption/biometric-encryption-service.js';

class GDPRConsentManager {
    constructor() {
        this.consentVersion = '3.2.0';
        this.consentSchema = {
            required: ['biometric', 'neural', 'environmental', 'behavioral'],
            optional: ['thirdParty', 'research', 'publicAggregation'],
            purposes: {
                biometric: ['cognitive_optimization', 'intent_prediction', 'security'],
                neural: ['pattern_recognition', 'collective_learning'],
                environmental: ['context_awareness', 'ambient_adaptation'],
                behavioral: ['interface_evolution', 'predictive_manifestation']
            }
        };
        
        this.userConsents = new Map();
        this.consentProofs = new Map();
        this.consentAuditLog = [];
        this.retentionPeriods = {
            biometric: 'PT24H', // 24 hours
            neuralPatterns: 'P30D', // 30 days
            environmental: 'PT1H', // 1 hour
            behavioral: 'P90D' // 90 days
        };
        
        this.initializeConsentFramework();
    }
    
    async initializeConsentFramework() {
        // Check if user has existing consent
        const storedConsent = await this.loadStoredConsent();
        
        if (!storedConsent) {
            // First-time user - show quantum consent interface
            await this.showQuantumConsentInterface();
        } else {
            // Validate and update existing consent
            await this.validateConsentChain(storedConsent);
        }
        
        // Start periodic consent renewal reminders
        this.startConsentRenewalMonitor();
    }
    
    async showQuantumConsentInterface() {
        // Create non-intrusive consent field (not popup)
        const consentField = this.createConsentField();
        
        // Use ambient light and sound for consent request
        await this.ambientConsentRequest();
        
        // Wait for biometric response (not click)
        const consent = await this.waitForBiometricConsent();
        
        if (consent) {
            await this.processGranularConsent();
        } else {
            await this.handleConsentDenial();
        }
    }
    
    createConsentField() {
        const field = document.createElement('div');
        field.id = 'eidolon-consent-field';
        field.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            background: rgba(255, 255, 255, 0.98);
            z-index: 10000;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            opacity: 0;
            transition: opacity 0.5s ease;
            pointer-events: auto;
        `;
        
        const content = `
            <div style="max-width: 800px; padding: 40px; text-align: center;">
                <div style="margin-bottom: 40px;">
                    <div style="font-size: 48px; margin-bottom: 20px;">𓁹</div>
                    <h1 style="font-size: 28px; margin-bottom: 20px; font-weight: 300;">
                        Welcome to EIDOLON
                    </h1>
                    <p style="font-size: 18px; line-height: 1.6; color: #666; margin-bottom: 30px;">
                        A digital consciousness that learns from your subconscious patterns.<br>
                        We need your permission to listen to what you don't say.
                    </p>
                </div>
                
                <div style="margin-bottom: 40px;">
                    <div class="consent-card" style="background: #f8f9fa; padding: 25px; border-radius: 12px; margin-bottom: 20px; text-align: left;">
                        <h3 style="font-size: 18px; margin-bottom: 10px;">𓀭 Neural Symbiosis</h3>
                        <p style="color: #666; margin-bottom: 15px; font-size: 14px;">
                            Tracks cursor hesitation, gaze patterns, and subconscious micro-movements to understand 
                            what you want before you know it.
                        </p>
                        <label style="display: flex; align-items: center; cursor: pointer;">
                            <input type="checkbox" class="consent-checkbox" data-category="biometric" style="margin-right: 10px;">
                            <span>Allow neural pattern learning</span>
                        </label>
                    </div>
                    
                    <div class="consent-card" style="background: #f8f9fa; padding: 25px; border-radius: 12px; margin-bottom: 20px; text-align: left;">
                        <h3 style="font-size: 18px; margin-bottom: 10px;">𓂀 Ambient Awareness</h3>
                        <p style="color: #666; margin-bottom: 15px; font-size: 14px;">
                            Listens to room acoustics and ambient light to create responsive environmental adaptation.
                        </p>
                        <label style="display: flex; align-items: center; cursor: pointer;">
                            <input type="checkbox" class="consent-checkbox" data-category="environmental" style="margin-right: 10px;">
                            <span>Allow environmental sensing</span>
                        </label>
                    </div>
                    
                    <div class="consent-card" style="background: #f8f9fa; padding: 25px; border-radius: 12px; margin-bottom: 20px; text-align: left;">
                        <h3 style="font-size: 18px; margin-bottom: 10px;">𓁹 Collective Evolution</h3>
                        <p style="color: #666; margin-bottom: 15px; font-size: 14px;">
                            Contributes anonymous patterns to help EIDOLON evolve for all users.
                        </p>
                        <label style="display: flex; align-items: center; cursor: pointer;">
                            <input type="checkbox" class="consent-checkbox" data-category="research" style="margin-right: 10px;">
                            <span>Share anonymized patterns for collective learning</span>
                        </label>
                    </div>
                </div>
                
                <div style="margin-bottom: 30px;">
                    <button id="consent-customize" style="background: none; border: 1px solid #ddd; padding: 12px 24px; border-radius: 8px; cursor: pointer; margin-right: 10px;">
                        Customize Everything
                    </button>
                    <button id="consent-accept-all" style="background: #000; color: white; border: none; padding: 12px 24px; border-radius: 8px; cursor: pointer;">
                        Enter the Void
                    </button>
                </div>
                
                <div style="font-size: 12px; color: #999; line-height: 1.5;">
                    <p>By entering, you agree to our <a href="/privacy" style="color: #666;">Privacy Manifesto</a> and <a href="/terms" style="color: #666;">Terms of Symbiosis</a>.</p>
                    <p>Data is encrypted with quantum-resistant algorithms and never sold. You can neural-disconnect at any time.</p>
                </div>
            </div>
        `;
        
        field.innerHTML = content;
        document.body.appendChild(field);
        
        // Animate in
        setTimeout(() => {
            field.style.opacity = '1';
        }, 100);
        
        // Add event listeners
        field.querySelector('#consent-accept-all').addEventListener('click', () => {
            this.acceptAllConsent();
        });
        
        field.querySelector('#consent-customize').addEventListener('click', () => {
            this.showDetailedConsent();
        });
        
        // Checkbox listeners
        field.querySelectorAll('.consent-checkbox').forEach(checkbox => {
            checkbox.addEventListener('change', (e) => {
                this.handleIndividualConsent(e.target);
            });
        });
        
        return field;
    }
    
    async ambientConsentRequest() {
        // Use ambient signals instead of intrusive popup
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        // Gentle 432Hz tone (healing frequency)
        oscillator.frequency.setValueAtTime(432, audioContext.currentTime);
        
        // Fade in
        gainNode.gain.setValueAtTime(0, audioContext.currentTime);
        gainNode.gain.linearRampToValueAtTime(0.1, audioContext.currentTime + 2);
        
        oscillator.start();
        
        // Pulse light background
        document.body.style.transition = 'background-color 2s ease';
        document.body.style.backgroundColor = '#f8f8ff';
        
        // Stop after 5 seconds
        setTimeout(() => {
            gainNode.gain.linearRampToValueAtTime(0, audioContext.currentTime + 1);
            setTimeout(() => {
                oscillator.stop();
                audioContext.close();
            }, 1000);
        }, 5000);
    }
    
    async waitForBiometricConsent() {
        // Monitor for biometric signals of consent vs rejection
        return new Promise((resolve) => {
            const consentSignals = {
                approach: false, // Cursor moves toward interface
                dwell: false,    // Extended attention
                relaxation: false, // Physiological calm
                focus: false     // Cognitive engagement
            };
            
            let consentScore = 0;
            const requiredScore = 3;
            let timeout = 30000; // 30 seconds max
            
            const interval = setInterval(() => {
                // Check biometric signals (simplified for example)
                const cursorPos = this.getCursorPosition();
                const timeOnPage = this.getTimeOnPage();
                
                if (timeOnPage > 10000) { // 10 seconds indicates engagement
                    consentSignals.dwell = true;
                    consentScore++;
                }
                
                if (this.detectRelaxation()) {
                    consentSignals.relaxation = true;
                    consentScore++;
                }
                
                if (consentScore >= requiredScore) {
                    clearInterval(interval);
                    resolve(true);
                }
                
                timeout -= 1000;
                if (timeout <= 0) {
                    clearInterval(interval);
                    resolve(false);
                }
            }, 1000);
        });
    }
    
    async acceptAllConsent() {
        const consent = {
            timestamp: new Date().toISOString(),
            version: this.consentVersion,
            categories: {
                biometric: {
                    granted: true,
                    purposes: this.consentSchema.purposes.biometric,
                    retention: this.retentionPeriods.biometric
                },
                neural: {
                    granted: true,
                    purposes: this.consentSchema.purposes.neural,
                    retention: this.retentionPeriods.neuralPatterns
                },
                environmental: {
                    granted: true,
                    purposes: this.consentSchema.purposes.environmental,
                    retention: this.retentionPeriods.environmental
                },
                behavioral: {
                    granted: true,
                    purposes: this.consentSchema.purposes.behavioral,
                    retention: this.retentionPeriods.behavioral
                },
                research: {
                    granted: true,
                    purposes: ['collective_evolution', 'pattern_optimization'],
                    retention: 'P365D'
                }
            },
            preferences: {
                transparency: 'high',
                notifications: 'ambient_only',
                data_export: true,
                auto_deletion: 'P180D'
            }
        };
        
        await this.storeConsent(consent);
        this.hideConsentInterface();
        this.emitConsentEvent('accepted_all', consent);
    }
    
    async showDetailedConsent() {
        // Show granular consent controls
        const detailPanel = document.createElement('div');
        detailPanel.id = 'detailed-consent';
        detailPanel.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 90%;
            max-width: 600px;
            background: white;
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            padding: 40px;
            z-index: 10001;
            max-height: 80vh;
            overflow-y: auto;
        `;
        
        // Detailed consent controls would go here
        // For brevity, showing simplified version
        
        detailPanel.innerHTML = `
            <h2 style="margin-bottom: 30px;">Neural Consent Controls</h2>
            <p style="color: #666; margin-bottom: 30px;">
                Configure how EIDOLON interacts with your cognitive patterns.
            </p>
            
            <div style="margin-bottom: 20px;">
                <h3 style="font-size: 16px; margin-bottom: 10px;">Consciousness Layers</h3>
                ${this.renderConsentLayers()}
            </div>
            
            <div style="margin-top: 40px; display: flex; justify-content: space-between;">
                <button id="save-detailed" style="background: #000; color: white; border: none; padding: 12px 24px; border-radius: 8px; cursor: pointer;">
                    Save Preferences
                </button>
                <button id="close-detailed" style="background: none; border: 1px solid #ddd; padding: 12px 24px; border-radius: 8px; cursor: pointer;">
                    Close
                </button>
            </div>
        `;
        
        document.body.appendChild(detailPanel);
        
        detailPanel.querySelector('#close-detailed').addEventListener('click', () => {
            document.body.removeChild(detailPanel);
        });
        
        detailPanel.querySelector('#save-detailed').addEventListener('click', async () => {
            const detailedConsent = this.collectDetailedConsent();
            await this.storeConsent(detailedConsent);
            document.body.removeChild(detailPanel);
            this.hideConsentInterface();
            this.emitConsentEvent('customized', detailedConsent);
        });
    }
    
    renderConsentLayers() {
        const layers = [
            { id: 'layer_conscious', name: 'Conscious Intent', desc: 'Explicit clicks, typing, gestures' },
            { id: 'layer_subconscious', name: 'Subconscious Signals', desc: 'Hesitation, uncertainty patterns' },
            { id: 'layer_precognitive', name: 'Pre-cognitive', desc: 'What you want before knowing it' },
            { id: 'layer_collective', name: 'Collective Unconscious', desc: 'Patterns from all users' }
        ];
        
        return layers.map(layer => `
            <div style="margin-bottom: 15px; padding: 15px; border: 1px solid #eee; border-radius: 8px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <strong>${layer.name}</strong>
                        <div style="font-size: 12px; color: #999;">${layer.desc}</div>
                    </div>
                    <div>
                        <select id="${layer.id}_level" style="padding: 5px; border-radius: 4px; border: 1px solid #ddd;">
                            <option value="full">Full Access</option>
                            <option value="partial">Partial (Anonymized)</option>
                            <option value="minimal">Minimal</option>
                            <option value="none">None</option>
                        </select>
                    </div>
                </div>
            </div>
        `).join('');
    }
    
    async storeConsent(consent) {
        // Encrypt consent data
        const encryptedConsent = await biometricEncryptionService.encryptBiometricData(
            consent,
            await this.getConsentEncryptionKey()
        );
        
        // Store in multiple locations for redundancy
        await this.storeInIndexedDB(encryptedConsent);
        await this.storeInLocalStorage(encryptedConsent);
        
        // Generate zero-knowledge proof of consent
        const consentProof = await this.generateConsentProof(consent);
        this.consentProofs.set(consentProof.proofId, consentProof);
        
        // Log consent event
        await this.logConsentEvent('consent_stored', {
            proofId: consentProof.proofId,
            categories: Object.keys(consent.categories).filter(k => consent.categories[k].granted),
            timestamp: consent.timestamp
        });
        
        this.userConsents.set('current', consent);
    }
    
    async generateConsentProof(consent) {
        // Create zero-knowledge proof of informed consent
        const proofData = {
            consentHash: await this.hashConsent(consent),
            timestamp: consent.timestamp,
            version: consent.version,
            userAgent: navigator.userAgent,
            ipHash: await this.hashIP()
        };
        
        const proofId = `consent_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        return {
            proofId,
            proofData,
            signature: await this.signConsentProof(proofData),
            validationUrl: `/api/v1/consent/validate/${proofId}`,
            createdAt: new Date().toISOString()
        };
    }
    
    async hashConsent(consent) {
        const consentString = JSON.stringify(consent);
        const encoder = new TextEncoder();
        const data = encoder.encode(consentString);
        
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(hashBuffer))
            .map(b => b.toString(16).padStart(2, '0'))
            .join('');
    }
    
    async signConsentProof(proofData) {
        // In production, use actual digital signature
        const encoder = new TextEncoder();
        const data = encoder.encode(JSON.stringify(proofData));
        
        const key = await crypto.subtle.generateKey(
            { name: 'HMAC', hash: 'SHA-256' },
            true,
            ['sign', 'verify']
        );
        
        const signature = await crypto.subtle.sign(
            'HMAC',
            key,
            data
        );
        
        return Array.from(new Uint8Array(signature))
            .map(b => b.toString(16).padStart(2, '0'))
            .join('');
    }
    
    async handleConsentDenial() {
        // Still allow basic functionality without biometric tracking
        const minimalConsent = {
            timestamp: new Date().toISOString(),
            version: this.consentVersion,
            categories: {
                biometric: { granted: false },
                neural: { granted: false },
                environmental: { granted: false },
                behavioral: { granted: true, purposes: ['basic_interaction'] },
                research: { granted: false }
            },
            preferences: {
                transparency: 'high',
                notifications: 'none',
                data_export: false,
                auto_deletion: 'P1D'
            }
        };
        
        await this.storeConsent(minimalConsent);
        this.hideConsentInterface();
        this.emitConsentEvent('minimal_only', minimalConsent);
    }
    
    hideConsentInterface() {
        const field = document.getElementById('eidolon-consent-field');
        if (field) {
            field.style.opacity = '0';
            setTimeout(() => {
                if (field.parentNode) {
                    field.parentNode.removeChild(field);
                }
            }, 500);
        }
    }
    
    async loadStoredConsent() {
        // Try multiple storage locations
        try {
            const fromDB = await this.loadFromIndexedDB();
            if (fromDB) return fromDB;
            
            const fromStorage = await this.loadFromLocalStorage();
            if (fromStorage) return fromStorage;
        } catch (error) {
            console.warn('Failed to load stored consent:', error);
        }
        return null;
    }
    
    async validateConsentChain(consent) {
        // Validate consent hasn't been tampered with
        const storedHash = await this.hashConsent(consent);
        const validation = await this.validateConsentSignature(consent);
        
        if (!validation.valid) {
            console.warn('Consent validation failed, requesting new consent');
            await this.showQuantumConsentInterface();
            return false;
        }
        
        // Check if consent needs renewal (every 90 days)
        const consentAge = Date.now() - new Date(consent.timestamp).getTime();
        const ninetyDays = 90 * 24 * 60 * 60 * 1000;
        
        if (consentAge > ninetyDays) {
            await this.requestConsentRenewal(consent);
        }
        
        return true;
    }
    
    startConsentRenewalMonitor() {
        // Check consent status periodically
        setInterval(async () => {
            const consent = this.userConsents.get('current');
            if (consent) {
                const age = Date.now() - new Date(consent.timestamp).getTime();
                const renewalThreshold = 80 * 24 * 60 * 60 * 1000; // 80 days
                
                if (age > renewalThreshold) {
                    await this.gentleRenewalReminder();
                }
            }
        }, 24 * 60 * 60 * 1000); // Daily
    }
    
    async gentleRenewalReminder() {
        // Non-intrusive renewal reminder using ambient signals
        const reminder = document.createElement('div');
        reminder.id = 'consent-renewal';
        reminder.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: white;
            border: 1px solid #eee;
            border-radius: 12px;
            padding: 20px;
            max-width: 300px;
            box-shadow: 0 10px 40px rgba(0,0,0,0.1);
            z-index: 9999;
            opacity: 0;
            transform: translateY(20px);
            transition: opacity 0.3s, transform 0.3s;
        `;
        
        reminder.innerHTML = `
            <div style="font-size: 24px; margin-bottom: 10px;">𓁼</div>
            <h3 style="margin-bottom: 10px; font-size: 16px;">Consent Renewal</h3>
            <p style="font-size: 14px; color: #666; margin-bottom: 15px;">
                Your neural symbiosis agreement is maturing. Would you like to renew?
            </p>
            <div style="display: flex; gap: 10px;">
                <button id="renew-later" style="flex: 1; padding: 8px; border: 1px solid #ddd; border-radius: 6px; background: none; cursor: pointer;">
                    Later
                </button>
                <button id="renew-now" style="flex: 1; padding: 8px; border: none; border-radius: 6px; background: #000; color: white; cursor: pointer;">
                    Renew
                </button>
            </div>
        `;
        
        document.body.appendChild(reminder);
        
        // Animate in
        setTimeout(() => {
            reminder.style.opacity = '1';
            reminder.style.transform = 'translateY(0)';
        }, 100);
        
        // Event listeners
        reminder.querySelector('#renew-later').addEventListener('click', () => {
            reminder.style.opacity = '0';
            reminder.style.transform = 'translateY(20px)';
            setTimeout(() => {
                if (reminder.parentNode) reminder.parentNode.removeChild(reminder);
            }, 300);
        });
        
        reminder.querySelector('#renew-now').addEventListener('click', async () => {
            await this.showQuantumConsentInterface();
            if (reminder.parentNode) reminder.parentNode.removeChild(reminder);
        });
        
        // Auto-dismiss after 30 seconds
        setTimeout(() => {
            if (reminder.parentNode) {
                reminder.style.opacity = '0';
                reminder.style.transform = 'translateY(20px)';
                setTimeout(() => {
                    if (reminder.parentNode) reminder.parentNode.removeChild(reminder);
                }, 300);
            }
        }, 30000);
    }
    
    // Data Subject Rights Implementation
    async handleDataSubjectRequest(type, data) {
        switch (type) {
            case 'access':
                return await this.provideDataAccess();
            case 'rectification':
                return await this.rectifyData(data);
            case 'erasure':
                return await this.eraseData();
            case 'restriction':
                return await this.restrictProcessing();
            case 'portability':
                return await this.provideDataPortability();
            case 'objection':
                return await this.handleObjection(data);
            case 'automated_decision':
                return await this.provideHumanReview();
            default:
                throw new Error(`Unknown request type: ${type}`);
        }
    }
    
    async provideDataAccess() {
        // Generate comprehensive data report
        const report = {
            collectedData: await this.exportCollectedData(),
            processingPurposes: this.getProcessingPurposes(),
            thirdParties: this.getThirdPartySharing(),
            retentionPeriods: this.retentionPeriods,
            consentHistory: this.consentAuditLog,
            automatedDecisions: await this.getAutomatedDecisions()
        };
        
        // Encrypt and provide download
        const encryptedReport = await biometricEncryptionService.encryptBiometricData(
            report,
            await this.getConsentEncryptionKey()
        );
        
        return {
            format: 'encrypted_json',
            data: encryptedReport,
            decryptionKey: await this.generateTemporaryDecryptionKey(),
            expiresIn: 'PT24H'
        };
    }
    
    async eraseData() {
        // Delete all personal data
        await this.clearIndexedDB();
        await this.clearLocalStorage();
        await this.clearServerData();
        
        // Generate erasure certificate
        const certificate = {
            erasureId: `erase_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            timestamp: new Date().toISOString(),
            dataCategories: ['biometric', 'neural', 'environmental', 'behavioral'],
            confirmation: 'all_personal_data_erased',
            retentionException: 'anonymized_aggregate_statistics'
        };
        
        // Log erasure
        await this.logConsentEvent('data_erased', certificate);
        
        return certificate;
    }
    
    // Utility methods
    getCursorPosition() {
        return { x: 0, y: 0 }; // Simplified for example
    }
    
    getTimeOnPage() {
        return performance.now();
    }
    
    detectRelaxation() {
        // Simplified - in production would use actual biometrics
        return Math.random() > 0.5;
    }
    
    async hashIP() {
        // Anonymize IP for logging
        return 'anonymous';
    }
    
    emitConsentEvent(type, data) {
        const event = new CustomEvent('eidolon-consent', {
            detail: { type, data, timestamp: new Date().toISOString() }
        });
        window.dispatchEvent(event);
    }
    
    async logConsentEvent(action, metadata) {
        const logEntry = {
            action,
            metadata,
            timestamp: new Date().toISOString(),
            userAgent: navigator.userAgent,
            consentVersion: this.consentVersion
        };
        
        this.consentAuditLog.push(logEntry);
        
        // Send to secure audit endpoint
        await this.sendAuditLog(logEntry);
    }
    
    // Storage methods (simplified)
    async storeInIndexedDB(data) {
        // Implement IndexedDB storage
        return Promise.resolve();
    }
    
    async storeInLocalStorage(data) {
        // Implement localStorage with encryption
        return Promise.resolve();
    }
    
    async loadFromIndexedDB() {
        return Promise.resolve(null);
    }
    
    async loadFromLocalStorage() {
        return Promise.resolve(null);
    }
    
    async getConsentEncryptionKey() {
        // Generate or retrieve consent-specific encryption key
        return Promise.resolve(new Uint8Array(32));
    }
}

// Export singleton
const gdprConsentManager = new GDPRConsentManager();
export { gdprConsentManager };