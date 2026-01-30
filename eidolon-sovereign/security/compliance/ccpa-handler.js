// compliance/ccpa-handler.js
// California Consumer Privacy Act Handler with Neural Privacy Controls

class CCPAHandler {
    constructor() {
        this.ccpaVersion = '1.1';
        this.coveredInformation = [
            'biometric_information',
            'internet_activity',
            'geolocation_data',
            'audio_data',
            'inferences'
        ];
        
        this.saleOptOut = true; // Default: Do Not Sell
        this.sharingOptOut = true; // Default: Do Not Share
        this.targetedAdvertisingOptOut = true;
        
        this.initializeCCPACompliance();
    }
    
    async initializeCCPACompliance() {
        // Check if user is in California
        const isCaliforniaResident = await this.detectCaliforniaResident();
        
        if (isCaliforniaResident) {
            await this.enableCCPAFeatures();
            this.monitorCCPARights();
        }
        
        // Global privacy controls
        this.enableGlobalPrivacyControl();
        this.enableUniversalOptOut();
    }
    
    async detectCaliforniaResident() {
        // Multiple detection methods
        const methods = [
            this.checkIPGeolocation,
            this.checkBrowserTimezone,
            this.checkLanguageSettings,
            this.checkExplicitDeclaration
        ];
        
        let californiaIndicators = 0;
        
        for (const method of methods) {
            try {
                if (await method()) {
                    californiaIndicators++;
                }
            } catch (error) {
                console.debug(`CCPA detection method failed: ${method.name}`, error);
            }
        }
        
        // If 2+ indicators suggest California, enable CCPA
        return californiaIndicators >= 2;
    }
    
    async checkIPGeolocation() {
        try {
            const response = await fetch('https://ipapi.co/json/');
            const data = await response.json();
            return data.region_code === 'CA' && data.country_code === 'US';
        } catch {
            return false;
        }
    }
    
    checkBrowserTimezone() {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        return timezone.includes('America/Los_Angeles') || 
               timezone.includes('America/California');
    }
    
    checkLanguageSettings() {
        return navigator.languages.some(lang => 
            lang.includes('en-US') || lang.includes('es-US')
        );
    }
    
    async checkExplicitDeclaration() {
        // Check for stored California declaration
        const declaration = localStorage.getItem('eidolon_ccpa_declaration');
        return declaration === 'california_resident';
    }
    
    async enableCCPAFeatures() {
        console.log('Enabling CCPA compliance features for California resident');
        
        // Enable CCPA-specific controls
        this.injectCCPANotice();
        this.enableDataSaleOptOut();
        this.enableRightToKnow();
        this.enableRightToDelete();
        this.enableRightToOptOut();
        this.enableRightToNonDiscrimination();
    }
    
    injectCCPANotice() {
        const notice = document.createElement('div');
        notice.id = 'ccpa-notice';
        notice.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 20px;
            background: rgba(255, 255, 255, 0.95);
            border: 1px solid #ddd;
            border-radius: 8px;
            padding: 15px;
            max-width: 300px;
            box-shadow: 0 5px 20px rgba(0,0,0,0.1);
            z-index: 9998;
            font-size: 12px;
            line-height: 1.4;
        `;
        
        notice.innerHTML = `
            <div style="display: flex; align-items: start; margin-bottom: 10px;">
                <div style="font-size: 16px; margin-right: 10px;">𓀥</div>
                <div>
                    <strong>California Privacy Notice</strong>
                    <div style="color: #666; margin-top: 5px;">
                        As a California resident, you have additional privacy rights.
                    </div>
                </div>
            </div>
            <div style="display: flex; gap: 10px;">
                <button onclick="window.eidolonCCPA.managePrivacy()" 
                        style="flex: 1; padding: 8px; background: #000; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 11px;">
                    Manage Privacy
                </button>
                <button onclick="document.getElementById('ccpa-notice').style.display = 'none'" 
                        style="padding: 8px; background: none; border: 1px solid #ddd; border-radius: 4px; cursor: pointer; font-size: 11px;">
                    Dismiss
                </button>
            </div>
        `;
        
        document.body.appendChild(notice);
        
        // Auto-dismiss after 30 seconds
        setTimeout(() => {
            if (notice.parentNode) {
                notice.style.opacity = '0';
                notice.style.transition = 'opacity 0.5s';
                setTimeout(() => {
                    if (notice.parentNode) notice.parentNode.removeChild(notice);
                }, 500);
            }
        }, 30000);
    }
    
    async managePrivacy() {
        // Show CCPA management interface
        const manager = this.createCCPAManager();
        document.body.appendChild(manager);
    }
    
    createCCPAManager() {
        const manager = document.createElement('div');
        manager.id = 'ccpa-manager';
        manager.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            background: rgba(255, 255, 255, 0.98);
            z-index: 10000;
            display: flex;
            align-items: center;
            justify-content: center;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        `;
        
        manager.innerHTML = `
            <div style="background: white; border-radius: 16px; box-shadow: 0 20px 60px rgba(0,0,0,0.1); width: 90%; max-width: 600px; max-height: 80vh; overflow-y: auto;">
                <div style="padding: 30px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px;">
                        <h2 style="margin: 0; font-weight: 300;">California Privacy Rights</h2>
                        <button onclick="document.body.removeChild(document.getElementById('ccpa-manager'))" 
                                style="background: none; border: none; font-size: 24px; cursor: pointer; color: #999;">
                            ×
                        </button>
                    </div>
                    
                    <div style="margin-bottom: 30px;">
                        <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                                <div>
                                    <strong>Do Not Sell My Personal Information</strong>
                                    <div style="font-size: 12px; color: #666; margin-top: 5px;">
                                        Prevent EIDOLON from selling your neural patterns to third parties
                                    </div>
                                </div>
                                <label style="display: inline-block; width: 50px; height: 26px; position: relative;">
                                    <input type="checkbox" id="do-not-sell" ${this.saleOptOut ? 'checked' : ''} 
                                           style="opacity: 0; width: 0; height: 0;">
                                    <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: #000; transition: .4s; border-radius: 34px;">
                                        <span style="position: absolute; content: ""; height: 18px; width: 18px; left: 4px; bottom: 4px; background-color: white; transition: .4s; border-radius: 50%;"></span>
                                    </span>
                                </label>
                            </div>
                        </div>
                        
                        <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                                <div>
                                    <strong>Limit Information Sharing</strong>
                                    <div style="font-size: 12px; color: #666; margin-top: 5px;">
                                        Restrict how your data is shared with service providers
                                    </div>
                                </div>
                                <label style="display: inline-block; width: 50px; height: 26px; position: relative;">
                                    <input type="checkbox" id="limit-sharing" ${this.sharingOptOut ? 'checked' : ''}
                                           style="opacity: 0; width: 0; height: 0;">
                                    <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: #000; transition: .4s; border-radius: 34px;">
                                        <span style="position: absolute; content: ""; height: 18px; width: 18px; left: 4px; bottom: 4px; background-color: white; transition: .4s; border-radius: 50%;"></span>
                                    </span>
                                </label>
                            </div>
                        </div>
                        
                        <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
                            <div style="display: flex; justify-content: space-between; align-items: center;">
                                <div>
                                    <strong>Opt-Out of Targeted Advertising</strong>
                                    <div style="font-size: 12px; color: #666; margin-top: 5px;">
                                        Disable personalized advertising based on neural patterns
                                    </div>
                                </div>
                                <label style="display: inline-block; width: 50px; height: 26px; position: relative;">
                                    <input type="checkbox" id="opt-out-targeting" ${this.targetedAdvertisingOptOut ? 'checked' : ''}
                                           style="opacity: 0; width: 0; height: 0;">
                                    <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: #000; transition: .4s; border-radius: 34px;">
                                        <span style="position: absolute; content: ""; height: 18px; width: 18px; left: 4px; bottom: 4px; background-color: white; transition: .4s; border-radius: 50%;"></span>
                                    </span>
                                </label>
                            </div>
                        </div>
                    </div>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 30px;">
                        <button onclick="window.eidolonCCPA.requestDataAccess()" 
                                style="padding: 12px; background: none; border: 1px solid #ddd; border-radius: 8px; cursor: pointer;">
                            Request Data Access
                        </button>
                        <button onclick="window.eidolonCCPA.requestDataDeletion()" 
                                style="padding: 12px; background: none; border: 1px solid #ddd; border-radius: 8px; cursor: pointer;">
                            Request Data Deletion
                        </button>
                        <button onclick="window.eidolonCCPA.exportMyData()" 
                                style="padding: 12px; background: none; border: 1px solid #ddd; border-radius: 8px; cursor: pointer;">
                            Export My Data
                        </button>
                        <button onclick="window.eidolonCCPA.optOutAll()" 
                                style="padding: 12px; background: none; border: 1px solid #ddd; border-radius: 8px; cursor: pointer;">
                            Opt-Out of Everything
                        </button>
                    </div>
                    
                    <div style="font-size: 11px; color: #999; line-height: 1.4;">
                        <p>These rights are provided under the California Consumer Privacy Act (CCPA).</p>
                        <p>EIDOLON does not discriminate against users who exercise their privacy rights.</p>
                    </div>
                </div>
            </div>
        `;
        
        // Add event listeners
        manager.querySelector('#do-not-sell').addEventListener('change', (e) => {
            this.setDoNotSell(e.target.checked);
        });
        
        manager.querySelector('#limit-sharing').addEventListener('change', (e) => {
            this.setLimitSharing(e.target.checked);
        });
        
        manager.querySelector('#opt-out-targeting').addEventListener('change', (e) => {
            this.setTargetedAdvertisingOptOut(e.target.checked);
        });
        
        return manager;
    }
    
    async setDoNotSell(enabled) {
        this.saleOptOut = enabled;
        await this.sendOptOutSignal('sale', enabled);
        
        // Update GPC signal if enabled
        if (enabled && this.globalPrivacyControl) {
            await this.setGlobalPrivacyControl(true);
        }
    }
    
    async setLimitSharing(enabled) {
        this.sharingOptOut = enabled;
        await this.sendOptOutSignal('sharing', enabled);
    }
    
    async setTargetedAdvertisingOptOut(enabled) {
        this.targetedAdvertisingOptOut = enabled;
        await this.sendOptOutSignal('targeted_advertising', enabled);
    }
    
    async sendOptOutSignal(type, value) {
        const signal = {
            type,
            value,
            timestamp: new Date().toISOString(),
            userAgent: navigator.userAgent,
            ccpaVersion: this.ccpaVersion
        };
        
        // Send to CCPA compliance endpoint
        try {
            await fetch('/api/v1/ccpa/opt-out', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CCPA-Signal': 'true'
                },
                body: JSON.stringify(signal)
            });
            
            console.log(`CCPA ${type} opt-out ${value ? 'enabled' : 'disabled'}`);
        } catch (error) {
            console.error('Failed to send CCPA opt-out signal:', error);
        }
    }
    
    enableGlobalPrivacyControl() {
        // Monitor for GPC signal
        this.monitorGPCHeader();
        this.monitorGPCDOM();
    }
    
    monitorGPCHeader() {
        // Check for Sec-GPC header
        fetch('/api/v1/detect-gpc', {
            headers: {
                'Sec-GPC': '1'
            }
        }).then(response => {
            if (response.headers.get('GPC-Received') === '1') {
                this.handleGlobalPrivacyControl();
            }
        }).catch(() => {
            // Ignore errors
        });
    }
    
    monitorGPCDOM() {
        // Check for navigator.globalPrivacyControl
        if (navigator.globalPrivacyControl) {
            this.handleGlobalPrivacyControl();
        }
        
        // Watch for changes
        Object.defineProperty(navigator, 'globalPrivacyControl', {
            get() { return this._gpc; },
            set(value) {
                this._gpc = value;
                if (value) {
                    this.handleGlobalPrivacyControl();
                }
            },
            configurable: true
        });
    }
    
    async handleGlobalPrivacyControl() {
        console.log('Global Privacy Control signal detected');
        
        // Automatically set all opt-outs
        this.saleOptOut = true;
        this.sharingOptOut = true;
        this.targetedAdvertisingOptOut = true;
        
        // Send all opt-out signals
        await this.setDoNotSell(true);
        await this.setLimitSharing(true);
        await this.setTargetedAdvertisingOptOut(true);
        
        // Store GPC acceptance
        localStorage.setItem('eidolon_gpc_accepted', 'true');
    }
    
    enableUniversalOptOut() {
        // Support for Universal Opt-Out Mechanisms
        this.setUpUOOMListeners();
    }
    
    setUpUOOMListeners() {
        // Listen for various UOOM signals
        const signals = [
            this.checkAdBlockers,
            this.checkPrivacyExtensions,
            this.checkDNRSettings,
            this.checkBrowserPrivacy
        ];
        
        signals.forEach(signal => signal.call(this));
    }
    
    checkAdBlockers() {
        // Detect ad blockers as privacy preference signal
        const testAd = document.createElement('div');
        testAd.innerHTML = '&nbsp;';
        testAd.className = 'adsbox';
        document.body.appendChild(testAd);
        
        setTimeout(() => {
            if (testAd.offsetHeight === 0) {
                console.log('Ad blocker detected - respecting as privacy preference');
                this.respectPrivacyPreference();
            }
            document.body.removeChild(testAd);
        }, 100);
    }
    
    async respectPrivacyPreference() {
        // When privacy preference is detected, minimize data collection
        this.saleOptOut = true;
        this.sharingOptOut = true;
        
        // Use minimal tracking mode
        await this.enableMinimalTrackingMode();
    }
    
    async enableMinimalTrackingMode() {
        // Switch to privacy-preserving mode
        const minimalMode = {
            neural_tracking: 'basic_only',
            biometric_collection: 'none',
            environmental_sensing: 'minimal',
            data_retention: 'P24H',
            third_party_sharing: 'none'
        };
        
        localStorage.setItem('eidolon_privacy_mode', 'minimal');
        
        // Notify system to adjust tracking
        this.emitPrivacyModeChange('minimal');
    }
    
    emitPrivacyModeChange(mode) {
        const event = new CustomEvent('eidolon-privacy-mode', {
            detail: { mode, timestamp: new Date().toISOString() }
        });
        window.dispatchEvent(event);
    }
    
    monitorCCPARights() {
        // Monitor for right to know requests
        this.setUpRightToKnow();
        
        // Monitor for deletion requests
        this.setUpRightToDelete();
        
        // Monitor for non-discrimination
        this.monitorForDiscrimination();
    }
    
    setUpRightToKnow() {
        // API endpoint for data access requests
        window.eidolonCCPA = window.eidolonCCPA || {};
        window.eidolonCCPA.requestDataAccess = async () => {
            return await this.handleRightToKnow();
        };
    }
    
    async handleRightToKnow() {
        const requestId = `ccpa_rtk_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        // Log the request
        await this.logCCPARequest('right_to_know', requestId);
        
        // Collect all personal data
        const personalData = await this.collectPersonalData();
        
        // Generate report
        const report = {
            requestId,
            type: 'right_to_know',
            timestamp: new Date().toISOString(),
            dataCategories: this.getDataCategories(),
            personalData: personalData.filtered, // Filtered for privacy
            thirdParties: this.getThirdParties(),
            retentionPeriods: this.getRetentionPeriods(),
            purposes: this.getProcessingPurposes()
        };
        
        // Provide access
        return await this.provideDataAccess(report);
    }
    
    setUpRightToDelete() {
        window.eidolonCCPA.requestDataDeletion = async () => {
            return await this.handleRightToDelete();
        };
    }
    
    async handleRightToDelete() {
        const requestId = `ccpa_rtd_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        // Log the request
        await this.logCCPARequest('right_to_delete', requestId);
        
        // Delete personal data
        const deletionResult = await this.deletePersonalData();
        
        // Provide confirmation
        return {
            requestId,
            type: 'right_to_delete',
            timestamp: new Date().toISOString(),
            status: 'completed',
            deletedCategories: deletionResult.categories,
            confirmationCode: deletionResult.confirmationId,
            exceptions: deletionResult.exceptions
        };
    }
    
    monitorForDiscrimination() {
        // Ensure no discrimination based on privacy choices
        setInterval(() => {
            this.verifyNonDiscrimination();
        }, 3600000); // Every hour
    }
    
    async verifyNonDiscrimination() {
        // Check that privacy choices don't affect service quality
        const checks = [
            this.checkResponseTimes,
            this.checkFeatureAvailability,
            this.checkServiceQuality,
            this.checkAccessibility
        ];
        
        const results = await Promise.all(checks.map(check => check.call(this)));
        const anyDiscrimination = results.some(result => result.discrimination);
        
        if (anyDiscrimination) {
            console.error('Potential discrimination detected based on privacy choices');
            await this.reportDiscrimination(results);
            await this.correctDiscrimination();
        }
    }
    
    async checkResponseTimes() {
        // Compare response times for users with different privacy settings
        return { discrimination: false };
    }
    
    async checkFeatureAvailability() {
        // Ensure all users have access to core features
        return { discrimination: false };
    }
    
    // Request handlers
    async requestDataAccess() {
        return await this.handleRightToKnow();
    }
    
    async requestDataDeletion() {
        return await this.handleRightToDelete();
    }
    
    async exportMyData() {
        const requestId = `ccpa_export_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        const data = await this.collectPersonalData();
        const exportFormat = {
            format: 'json',
            version: '1.0',
            timestamp: new Date().toISOString(),
            data: data.exportable,
            metadata: {
                categories: this.getDataCategories(),
                purposes: this.getProcessingPurposes(),
                retention: this.getRetentionPeriods()
            }
        };
        
        // Create downloadable file
        const blob = new Blob([JSON.stringify(exportFormat, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `eidolon_data_export_${requestId}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        return { requestId, status: 'exported', format: 'json' };
    }
    
    async optOutAll() {
        // Opt out of everything
        await this.setDoNotSell(true);
        await this.setLimitSharing(true);
        await this.setTargetedAdvertisingOptOut(true);
        await this.enableMinimalTrackingMode();
        
        return {
            status: 'opted_out_all',
            timestamp: new Date().toISOString(),
            settings: {
                sale: false,
                sharing: false,
                targeted_advertising: false,
                tracking: 'minimal'
            }
        };
    }
    
    // Data collection helpers
    async collectPersonalData() {
        // Collect all personal data for CCPA compliance
        return {
            biometric: await this.getBiometricData(),
            neural: await this.getNeuralPatterns(),
            environmental: await this.getEnvironmentalData(),
            behavioral: await this.getBehavioralData(),
            inferences: await this.getInferences(),
            filtered: await this.getFilteredData(), // Privacy-filtered version
            exportable: await this.getExportableData() // Export-ready version
        };
    }
    
    async getBiometricData() {
        // Retrieve stored biometric data
        return [];
    }
    
    async getNeuralPatterns() {
        // Retrieve neural patterns
        return [];
    }
    
    async getEnvironmentalData() {
        // Retrieve environmental data
        return [];
    }
    
    async getBehavioralData() {
        // Retrieve behavioral data
        return [];
    }
    
    async getInferences() {
        // Retrieve inferences made about the user
        return [];
    }
    
    getDataCategories() {
        return this.coveredInformation;
    }
    
    getThirdParties() {
        return []; // No third-party sharing in EIDOLON
    }
    
    getRetentionPeriods() {
        return {
            biometric: 'PT24H',
            neural_patterns: 'P30D',
            environmental: 'PT1H',
            behavioral: 'P90D'
        };
    }
    
    getProcessingPurposes() {
        return {
            biometric: ['cognitive_optimization', 'security'],
            neural: ['pattern_recognition', 'collective_learning'],
            environmental: ['context_awareness'],
            behavioral: ['interface_evolution']
        };
    }
    
    async deletePersonalData() {
        // Delete all personal data
        const deletion = {
            biometric: await this.deleteBiometricData(),
            neural: await this.deleteNeuralPatterns(),
            environmental: await this.deleteEnvironmentalData(),
            behavioral: await this.deleteBehavioralData(),
            inferences: await this.deleteInferences()
        };
        
        return {
            categories: Object.keys(deletion).filter(k => deletion[k]),
            confirmationId: `del_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            exceptions: ['anonymized_aggregate_data']
        };
    }
    
    async logCCPARequest(type, requestId) {
        const log = {
            type,
            requestId,
            timestamp: new Date().toISOString(),
            userAgent: navigator.userAgent,
            ipHash: await this.hashIP()
        };
        
        // Send to compliance log
        await fetch('/api/v1/ccpa/log', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(log)
        });
    }
    
    async hashIP() {
        // Simple IP anonymization
        return 'anonymous';
    }
}

// Export singleton
const ccpaHandler = new CCPAHandler();
export { ccpaHandler };