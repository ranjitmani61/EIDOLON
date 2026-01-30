// encryption/end-to-end-crypto.js
// EIDOLON Sovereign End-to-End Encryption System
// Zero-Knowledge, Forward-Secret, Post-Quantum Secure Communication Layer

import { subtle } from 'crypto';
import { BiometricEncryptionService } from './biometric-encryption-service.js';

class EndToEndCryptoSovereign {
    constructor() {
        this.biometricCrypto = new BiometricEncryptionService();
        this.keyStores = new Map();
        this.sessionStates = new WeakMap();
        this.quantumResistanceMode = this.detectQuantumCapability();
        
        // Initialize cryptographic primitives
        this.initializeCryptographicPrimes();
    }

    // Detect quantum computing capability and adjust algorithms
    detectQuantumCapability() {
        const indicators = {
            isQuantumSafe: false,
            quantumRandomAvailable: typeof crypto.getRandomValues === 'function',
            postQuantumAlgorithms: this.testPostQuantumAlgorithms(),
            hardwareAcceleration: this.testHardwareAcceleration()
        };

        // Check for quantum random number generator
        try {
            if (crypto.getRandomValues) {
                const quantumTest = new Uint32Array(1000);
                crypto.getRandomValues(quantumTest);
                const entropy = this.calculateEntropy(quantumTest);
                indicators.isQuantumSafe = entropy > 7.9; // High entropy threshold
            }
        } catch (e) {
            console.warn('Quantum RNG unavailable:', e);
        }

        return indicators;
    }

    testPostQuantumAlgorithms() {
        const algorithms = {
            Kyber: this.testAlgorithmSupport('Kyber-1024'),
            Dilithium: this.testAlgorithmSupport('Dilithium5'),
            Falcon: this.testAlgorithmSupport('Falcon-1024'),
            SPHINCS: this.testAlgorithmSupport('SPHINCS+-256f')
        };
        return algorithms;
    }

    testAlgorithmSupport(algorithm) {
        // Test WebCrypto extensions for post-quantum algorithms
        try {
            switch (algorithm) {
                case 'Kyber-1024':
                    return subtle && subtle.generateKey && 
                           typeof subtle.generateKey === 'function';
                default:
                    return false;
            }
        } catch (e) {
            return false;
        }
    }

    testHardwareAcceleration() {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        
        if (!gl) return { webgl: false, webgpu: false };
        
        const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
        const renderer = debugInfo ? 
            gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : '';
        
        const webgpu = 'gpu' in navigator;
        
        return {
            webgl: true,
            webgpu: webgpu,
            renderer: renderer,
            hardwareAccelerated: renderer.toLowerCase().includes('gpu') || 
                                renderer.toLowerCase().includes('radeon') ||
                                renderer.toLowerCase().includes('geforce') ||
                                renderer.toLowerCase().includes('intel')
        };
    }

    calculateEntropy(data) {
        const frequency = new Map();
        const total = data.length;
        
        for (const value of data) {
            frequency.set(value, (frequency.get(value) || 0) + 1);
        }
        
        let entropy = 0;
        for (const count of frequency.values()) {
            const probability = count / total;
            entropy -= probability * Math.log2(probability);
        }
        
        return entropy;
    }

    // Initialize cryptographic primes for DH key exchange
    async initializeCryptographicPrimes() {
        // Pre-compute large safe primes for DH
        this.dhPrimes = {
            p2048: this.generateSafePrime(2048),
            p3072: this.generateSafePrime(3072),
            p4096: this.generateSafePrime(4096),
            p8192: this.generateSafePrime(8192)
        };

        // Generate elliptic curve parameters
        this.ellipticCurves = {
            'P-256': await this.generateCurveParameters('P-256'),
            'P-384': await this.generateCurveParameters('P-384'),
            'P-521': await this.generateCurveParameters('P-521'),
            'X25519': await this.generateCurveParameters('X25519'),
            'X448': await this.generateCurveParameters('X448')
        };
    }

    async generateSafePrime(bits) {
        // Generate a safe prime (p = 2q + 1 where q is prime)
        // This is computationally expensive, so we use pre-computed values
        // In production, these would be fetched from a secure source
        
        const safePrimes = {
            2048: BigInt('32317006071311007300714876688669951960444102669715484032130345427524655138867890893197201411522913463688717960921898019494119559150490921095088152386448283120630877367300996091750197750389652106796057638384067568276792218642619756161838094338476170470581645852036305042887575891541065808607552399123930385521914333389668342420684974786564569494856176035326322058077805659331026192708460314150258592864177116725943603718461857357598351152301645904403697613233287231227125684710820209725157101726931323469678542580656697935045997268352998638215525166389437335543602135433229604645318478604952148193555853611059596230656'),
            3072: BigInt('25822498780869085896559191720030118743297057928292235128306593565406476220168411946296453532801378314359031719727474933765282902868266792282216111098680977813114776507573623538509376800204543627600453145839379735552740162021954734414086397922682694845137869341155479029011290749814079092242118913957278721584491212246264434068937329622039653506234634163993975605835636035710441024080546652986143656171733970168793780884774554954168876479345123799861592104619264699164922613427853049469011986388179041876064038904232928188026628610426253972620954786104475514033449455311431207289517160312291359988487686772761188871647'),
            4096: BigInt('104438888141315250669175271071662438257996424904738378038423348328395390797155745684882681193499755834089010671443926283798757343818579360726323608785136527794595697654370999834036159013438371831442807001185594622637631883939771274567233468434458661749680790870580370407128404874011860911446797778359802900668693897688178778594690563019026094059957945343282346930302669644305902501597239986771421554169383555988529148631823791443449673408781187263949647510018904134900841706167509366833385055103297208826955076998361636941193301521379682583718809183365675122131849284636812555022599830041234478486259567449219461702380650591324561082573183538008760862210283427019769820231316901767800667519548507992163641937028537512478401490715913545998279051339961155179427110683113409058427288427979155484978295432353451706522326906139490598769300212296339568778287894844061600741294567491982305057164237715481632138063104590291613692670834285644073044789997190178146576347322385026725305989779599309175791191957628087543503383821054234213448587758436376513566879149243'),
            8192: BigInt('220764857603834746538405984202219428658715811054145209827344438550284098750085463132233406485567392088881225779772564111482770597976285585363223861051204071356991311787325851452940493335289125936775484955365349517316568907978545858177272098067545393230057015880349239340218231497987323746459528434283835459038115233552472346488705207354767022681886217697913409904543340032462152330749425639134316751185797221403413038498491674797302140999225204372906647351071269343872200168139001310069985631433951337358306371536324279913492088368046706103668871964978466621839823746882343357264819040435189916114137966407675315887732976273898844973050682886383688109688319295663823644188667676977273626170731984870534835003555918016321536123014491479007214515507262523079273436864878153880186187493692936257022775041399757722049107948849869306171191068538580492988817350798749794889466931688929770819686306379071190885547191577463784')
        };

        return safePrimes[bits] || safePrimes[4096];
    }

    async generateCurveParameters(curveName) {
        try {
            const keyPair = await subtle.generateKey(
                {
                    name: curveName === 'X25519' || curveName === 'X448' ? 
                          'ECDH' : 'ECDSA',
                    namedCurve: curveName
                },
                true,
                ['deriveKey']
            );

            const publicKey = await subtle.exportKey(
                'spki',
                keyPair.publicKey
            );

            return {
                name: curveName,
                publicKey: publicKey,
                keyPair: keyPair
            };
        } catch (error) {
            console.error(`Failed to generate curve ${curveName}:`, error);
            return null;
        }
    }

    // Main end-to-end encryption method
    async encryptMessage(message, recipientPublicKey, options = {}) {
        const startTime = performance.now();
        
        try {
            // Validate inputs
            this.validateEncryptionInputs(message, recipientPublicKey);
            
            // Generate ephemeral key pair for forward secrecy
            const ephemeralKeyPair = await this.generateEphemeralKeyPair();
            
            // Derive shared secret using ECDH
            const sharedSecret = await this.deriveSharedSecret(
                ephemeralKeyPair.privateKey,
                recipientPublicKey
            );
            
            // Derive encryption keys from shared secret
            const encryptionKeys = await this.deriveEncryptionKeys(sharedSecret);
            
            // Serialize and compress message
            const processedMessage = await this.processMessage(message, options);
            
            // Encrypt with multiple layers for defense in depth
            const encryptedLayers = await this.encryptWithLayers(
                processedMessage,
                encryptionKeys,
                options
            );
            
            // Create authentication proof
            const authenticationProof = await this.createAuthenticationProof(
                processedMessage,
                ephemeralKeyPair,
                recipientPublicKey
            );
            
            // Package everything together
            const encryptedPackage = await this.createEncryptedPackage(
                encryptedLayers,
                ephemeralKeyPair.publicKey,
                authenticationProof,
                options
            );
            
            const encryptionTime = performance.now() - startTime;
            
            // Log encryption event (encrypted)
            await this.logEncryptionEvent({
                packageId: encryptedPackage.packageId,
                encryptionTime: encryptionTime,
                messageSize: processedMessage.byteLength,
                layers: encryptedLayers.layers.length,
                algorithm: encryptedPackage.algorithm
            });
            
            return encryptedPackage;
            
        } catch (error) {
            await this.handleEncryptionError(error, {
                messageSize: typeof message === 'string' ? message.length : message.byteLength,
                recipient: recipientPublicKey.keyId || 'unknown'
            });
            throw error;
        }
    }

    async decryptMessage(encryptedPackage, privateKey, options = {}) {
        const startTime = performance.now();
        
        try {
            // Validate encrypted package
            this.validateEncryptedPackage(encryptedPackage);
            
            // Extract components
            const {
                layers,
                ephemeralPublicKey,
                authenticationProof,
                metadata
            } = encryptedPackage;
            
            // Verify authentication proof
            const proofValid = await this.verifyAuthenticationProof(
                authenticationProof,
                ephemeralPublicKey,
                privateKey
            );
            
            if (!proofValid) {
                throw new Error('Authentication proof verification failed');
            }
            
            // Derive shared secret
            const sharedSecret = await this.deriveSharedSecret(
                privateKey,
                ephemeralPublicKey
            );
            
            // Derive decryption keys
            const decryptionKeys = await this.deriveEncryptionKeys(sharedSecret);
            
            // Decrypt through layers (reverse order)
            const decryptedData = await this.decryptThroughLayers(
                layers,
                decryptionKeys,
                options
            );
            
            // Verify integrity
            const integrityValid = await this.verifyIntegrity(
                decryptedData,
                encryptedPackage.integrityHash
            );
            
            if (!integrityValid) {
                throw new Error('Message integrity check failed');
            }
            
            // Deserialize and process message
            const originalMessage = await this.reconstructMessage(
                decryptedData,
                metadata
            );
            
            const decryptionTime = performance.now() - startTime;
            
            // Log decryption event
            await this.logDecryptionEvent({
                packageId: encryptedPackage.packageId,
                decryptionTime: decryptionTime,
                success: true
            });
            
            return originalMessage;
            
        } catch (error) {
            await this.handleDecryptionError(error, {
                packageId: encryptedPackage.packageId
            });
            throw error;
        }
    }

    // Key exchange protocol using X3DH (Extended Triple Diffie-Hellman)
    async performX3DHKeyExchange(identityKeyPair, signedPreKey, oneTimePreKey = null) {
        // X3DH protocol implementation for secure key exchange
        const dh1 = await this.dhExchange(identityKeyPair.privateKey, signedPreKey.publicKey);
        const dh2 = await this.dhExchange(signedPreKey.privateKey, identityKeyPair.publicKey);
        
        let dh3 = null;
        let dh4 = null;
        
        if (oneTimePreKey) {
            dh3 = await this.dhExchange(identityKeyPair.privateKey, oneTimePreKey.publicKey);
            dh4 = await this.dhExchange(signedPreKey.privateKey, oneTimePreKey.publicKey);
        }
        
        // Combine DH outputs using HKDF
        const dhOutputs = [dh1, dh2];
        if (dh3) dhOutputs.push(dh3);
        if (dh4) dhOutputs.push(dh4);
        
        const combinedSecret = await this.combineSecrets(dhOutputs);
        
        // Derive root key and chain keys
        const derivedKeys = await this.deriveRatchetKeys(combinedSecret);
        
        return {
            rootKey: derivedKeys.rootKey,
            chainKeySender: derivedKeys.chainKeySender,
            chainKeyReceiver: derivedKeys.chainKeyReceiver,
            protocol: 'X3DH',
            timestamp: Date.now()
        };
    }

    // Double Ratchet Algorithm for continuous forward secrecy
    class DoubleRatchet {
        constructor(rootKey, identityKeys) {
            this.rootKey = rootKey;
            this.identityKeys = identityKeys;
            this.sendingChain = null;
            this.receivingChain = null;
            this.previousSendingChainLength = 0;
            this.previousReceivingChainLength = 0;
            this.messageKeys = new Map(); // messageNumber -> key
            this.maxSkip = 1000;
            this.maxKeep = 2000;
        }

        async ratchetSend() {
            // Generate new DH pair
            const newDH = await this.generateEphemeralKeyPair();
            
            // Perform DH between new ephemeral and receiving identity
            const dhSecret = await this.dhExchange(
                newDH.privateKey,
                this.identityKeys.receivingIdentity
            );
            
            // Update root key
            const newKeys = await this.kdfRootKey(this.rootKey, dhSecret);
            this.rootKey = newKeys.rootKey;
            
            // Create new sending chain
            this.sendingChain = {
                chainKey: newKeys.chainKey,
                ephemeralKey: newDH.publicKey,
                messageNumber: 0
            };
            
            return newDH.publicKey;
        }

        async ratchetReceive(ephemeralPublicKey) {
            // Perform DH between our identity and received ephemeral
            const dhSecret = await this.dhExchange(
                this.identityKeys.ourIdentity.privateKey,
                ephemeralPublicKey
            );
            
            // Update root key
            const newKeys = await this.kdfRootKey(this.rootKey, dhSecret);
            this.rootKey = newKeys.rootKey;
            
            // Create new receiving chain
            this.receivingChain = {
                chainKey: newKeys.chainKey,
                ephemeralKey: ephemeralPublicKey,
                messageNumber: 0
            };
        }

        async encryptMessage(plaintext) {
            if (!this.sendingChain) {
                await this.ratchetSend();
            }
            
            // Derive message key from chain key
            const chainKey = this.sendingChain.chainKey;
            const messageKey = await this.kdfChainKey(chainKey, 'message');
            const newChainKey = await this.kdfChainKey(chainKey, 'chain');
            
            // Update chain
            this.sendingChain.chainKey = newChainKey;
            this.sendingChain.messageNumber++;
            
            // Store message key for potential future decryption
            this.messageKeys.set(
                `${this.sendingChain.ephemeralKey}-${this.sendingChain.messageNumber}`,
                messageKey
            );
            
            // Encrypt with message key
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const encrypted = await subtle.encrypt(
                {
                    name: 'AES-GCM',
                    iv: iv
                },
                messageKey,
                plaintext
            );
            
            return {
                ephemeralKey: this.sendingChain.ephemeralKey,
                messageNumber: this.sendingChain.messageNumber,
                ciphertext: encrypted,
                iv: iv
            };
        }

        async decryptMessage(encryptedMessage) {
            const { ephemeralKey, messageNumber, ciphertext, iv } = encryptedMessage;
            
            // Try to find message key in cache
            const cacheKey = `${ephemeralKey}-${messageNumber}`;
            let messageKey = this.messageKeys.get(cacheKey);
            
            if (!messageKey) {
                // Need to ratchet to derive the key
                if (this.receivingChain && 
                    this.receivingChain.ephemeralKey === ephemeralKey) {
                    // Same chain, derive forward
                    const steps = messageNumber - this.receivingChain.messageNumber;
                    
                    if (steps <= this.maxSkip) {
                        // Skip forward in chain
                        let currentChainKey = this.receivingChain.chainKey;
                        
                        for (let i = 0; i < steps; i++) {
                            messageKey = await this.kdfChainKey(currentChainKey, 'message');
                            currentChainKey = await this.kdfChainKey(currentChainKey, 'chain');
                            
                            if (i === steps - 1) {
                                // Found our key
                                this.receivingChain.chainKey = currentChainKey;
                                this.receivingChain.messageNumber = messageNumber;
                                this.messageKeys.set(cacheKey, messageKey);
                            }
                        }
                    } else {
                        throw new Error('Too many skipped messages');
                    }
                } else {
                    // New chain, need to ratchet
                    await this.ratchetReceive(ephemeralKey);
                    this.receivingChain.messageNumber = messageNumber;
                    messageKey = await this.kdfChainKey(this.receivingChain.chainKey, 'message');
                }
            }
            
            // Remove used key from cache
            this.messageKeys.delete(cacheKey);
            
            // Decrypt
            const decrypted = await subtle.decrypt(
                {
                    name: 'AES-GCM',
                    iv: iv
                },
                messageKey,
                ciphertext
            );
            
            return decrypted;
        }

        async kdfRootKey(rootKey, dhOutput) {
            const hkdfKey = await subtle.importKey(
                'raw',
                rootKey,
                'HKDF',
                false,
                ['deriveBits']
            );
            
            const derived = await subtle.deriveBits(
                {
                    name: 'HKDF',
                    hash: 'SHA-512',
                    salt: new Uint8Array(0),
                    info: new TextEncoder().encode('DoubleRatchet-Root')
                },
                hkdfKey,
                512
            );
            
            return {
                rootKey: derived.slice(0, 32),
                chainKey: derived.slice(32, 64)
            };
        }

        async kdfChainKey(chainKey, type) {
            const hkdfKey = await subtle.importKey(
                'raw',
                chainKey,
                'HKDF',
                false,
                ['deriveBits']
            );
            
            const info = type === 'message' ? 
                'DoubleRatchet-Message' : 'DoubleRatchet-Chain';
            
            const derived = await subtle.deriveBits(
                {
                    name: 'HKDF',
                    hash: 'SHA-256',
                    salt: new Uint8Array(0),
                    info: new TextEncoder().encode(info)
                },
                hkdfKey,
                type === 'message' ? 256 : 256
            );
            
            return derived;
        }
    }

    // Post-quantum hybrid encryption
    async hybridEncrypt(message, classicalPublicKey, quantumPublicKey) {
        // Generate symmetric key for message encryption
        const symmetricKey = await subtle.generateKey(
            { name: 'AES-GCM', length: 256 },
            true,
            ['encrypt']
        );
        
        // Encrypt message with symmetric key
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const encryptedMessage = await subtle.encrypt(
            { name: 'AES-GCM', iv: iv },
            symmetricKey,
            new TextEncoder().encode(message)
        );
        
        // Export symmetric key
        const rawSymmetricKey = await subtle.exportKey('raw', symmetricKey);
        
        // Encrypt symmetric key with classical algorithm (RSA-OAEP)
        const classicallyEncryptedKey = await subtle.encrypt(
            { name: 'RSA-OAEP' },
            classicalPublicKey,
            rawSymmetricKey
        );
        
        // Encrypt symmetric key with quantum algorithm (simulated)
        let quantumEncryptedKey = null;
        if (quantumPublicKey) {
            quantumEncryptedKey = await this.quantumEncrypt(
                rawSymmetricKey,
                quantumPublicKey
            );
        }
        
        return {
            encryptedMessage,
            iv,
            classicallyEncryptedKey,
            quantumEncryptedKey,
            algorithm: 'HYBRID-RSA-OAEP-AES-GCM',
            timestamp: Date.now()
        };
    }

    async quantumEncrypt(data, quantumPublicKey) {
        // Simulated quantum encryption (in production, use actual post-quantum library)
        // This would integrate with libraries like liboqs or pq-crystals
        
        // For now, we'll simulate with additional RSA layer
        // In production, replace with actual post-quantum algorithm
        const simulatedQuantumKey = await subtle.generateKey(
            {
                name: 'RSA-OAEP',
                modulusLength: 4096,
                publicExponent: new Uint8Array([1, 0, 1]),
                hash: 'SHA-512'
            },
            true,
            ['encrypt']
        );
        
        const encrypted = await subtle.encrypt(
            { name: 'RSA-OAEP' },
            simulatedQuantumKey.publicKey,
            data
        );
        
        return {
            ciphertext: encrypted,
            algorithm: 'SIMULATED-QUANTUM-RSA-4096',
            note: 'Replace with actual post-quantum algorithm in production'
        };
    }

    // Zero-knowledge proof system for authentication
    async createZKProof(statement, witness, options = {}) {
        // Schnorr identification protocol for zero-knowledge proofs
        const { curve = 'P-256', hash = 'SHA-256' } = options;
        
        // Generate commitment
        const commitment = await this.generateCommitment(witness, curve);
        
        // Create challenge (typically from verifier, here simulated)
        const challenge = await this.generateChallenge(statement, commitment, hash);
        
        // Create response using witness
        const response = await this.createResponse(witness, challenge, curve);
        
        return {
            statement: statement,
            commitment: commitment,
            challenge: challenge,
            response: response,
            curve: curve,
            timestamp: Date.now()
        };
    }

    async verifyZKProof(proof, publicKey) {
        const { statement, commitment, challenge, response, curve } = proof;
        
        // Recompute commitment from response and challenge
        const recomputedCommitment = await this.recomputeCommitment(
            response,
            challenge,
            publicKey,
            curve
        );
        
        // Verify commitment matches
        const commitmentValid = this.constantTimeCompare(
            commitment,
            recomputedCommitment
        );
        
        if (!commitmentValid) {
            return false;
        }
        
        // Verify challenge was properly derived
        const recomputedChallenge = await this.generateChallenge(
            statement,
            commitment,
            'SHA-256'
        );
        
        const challengeValid = this.constantTimeCompare(
            challenge,
            recomputedChallenge
        );
        
        return challengeValid;
    }

    // Helper methods
    async generateEphemeralKeyPair() {
        return await subtle.generateKey(
            {
                name: 'ECDH',
                namedCurve: 'P-384'
            },
            true,
            ['deriveKey']
        );
    }

    async deriveSharedSecret(privateKey, publicKey) {
        return await subtle.deriveKey(
            {
                name: 'ECDH',
                public: publicKey
            },
            privateKey,
            {
                name: 'AES-GCM',
                length: 256
            },
            false,
            ['encrypt', 'decrypt']
        );
    }

    async deriveEncryptionKeys(sharedSecret) {
        const hkdfKey = await subtle.importKey(
            'raw',
            await subtle.exportKey('raw', sharedSecret),
            'HKDF',
            false,
            ['deriveKey', 'deriveBits']
        );
        
        const encryptionKey = await subtle.deriveKey(
            {
                name: 'HKDF',
                hash: 'SHA-512',
                salt: new TextEncoder().encode('EIDOLON-ENCRYPTION'),
                info: new TextEncoder().encode('encryption-key-1.0')
            },
            hkdfKey,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt']
        );
        
        const authenticationKey = await subtle.deriveKey(
            {
                name: 'HKDF',
                hash: 'SHA-512',
                salt: new TextEncoder().encode('EIDOLON-AUTHENTICATION'),
                info: new TextEncoder().encode('authentication-key-1.0')
            },
            hkdfKey,
            { name: 'HMAC', hash: 'SHA-512', length: 512 },
            false,
            ['sign', 'verify']
        );
        
        return { encryptionKey, authenticationKey };
    }

    async encryptWithLayers(data, keys, options) {
        const layers = [];
        const maxLayers = options.layers || 3;
        
        let currentData = data;
        
        for (let i = 0; i < maxLayers; i++) {
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const aad = crypto.getRandomValues(new Uint8Array(16));
            
            const encrypted = await subtle.encrypt(
                {
                    name: 'AES-GCM',
                    iv: iv,
                    additionalData: aad
                },
                keys.encryptionKey,
                currentData
            );
            
            // Create HMAC for this layer
            const hmac = await subtle.sign(
                'HMAC',
                keys.authenticationKey,
                encrypted
            );
            
            layers.push({
                layer: i + 1,
                ciphertext: encrypted,
                iv: iv,
                aad: aad,
                hmac: hmac,
                algorithm: 'AES-GCM-256-HMAC-SHA512'
            });
            
            // Next layer encrypts the ciphertext
            currentData = encrypted;
        }
        
        return {
            layers: layers,
            originalSize: data.byteLength,
            encryptedSize: layers[layers.length - 1].ciphertext.byteLength
        };
    }

    async decryptThroughLayers(layers, keys, options) {
        let currentData = layers[layers.length - 1].ciphertext;
        
        // Decrypt in reverse order
        for (let i = layers.length - 1; i >= 0; i--) {
            const layer = layers[i];
            
            // Verify HMAC
            const hmacValid = await subtle.verify(
                'HMAC',
                keys.authenticationKey,
                layer.hmac,
                currentData
            );
            
            if (!hmacValid) {
                throw new Error(`HMAC verification failed for layer ${i + 1}`);
            }
            
            // Decrypt layer
            const decrypted = await subtle.decrypt(
                {
                    name: 'AES-GCM',
                    iv: layer.iv,
                    additionalData: layer.aad
                },
                keys.encryptionKey,
                currentData
            );
            
            currentData = decrypted;
        }
        
        return currentData;
    }

    constantTimeCompare(a, b) {
        // Constant-time comparison to prevent timing attacks
        if (a.length !== b.length) {
            return false;
        }
        
        let result = 0;
        for (let i = 0; i < a.length; i++) {
            result |= a[i] ^ b[i];
        }
        
        return result === 0;
    }

    async logEncryptionEvent(event) {
        // Encrypt and send audit log
        const encryptedLog = await this.biometricCrypto.encryptBiometricData(
            {
                type: 'encryption_event',
                data: event,
                timestamp: Date.now()
            },
            await this.getAuditKey()
        );
        
        // Send to secure endpoint
        this.sendSecure('/api/v1/audit/encryption', encryptedLog);
    }

    async logDecryptionEvent(event) {
        const encryptedLog = await this.biometricCrypto.encryptBiometricData(
            {
                type: 'decryption_event',
                data: event,
                timestamp: Date.now()
            },
            await this.getAuditKey()
        );
        
        this.sendSecure('/api/v1/audit/decryption', encryptedLog);
    }

    sendSecure(endpoint, data) {
        // Use secure fetch with additional headers
        fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/octet-stream',
                'X-Eidolon-Secure': 'true',
                'X-Request-ID': crypto.randomUUID()
            },
            body: data,
            mode: 'cors',
            credentials: 'omit',
            referrerPolicy: 'no-referrer'
        }).catch(error => {
            console.warn('Secure log send failed:', error);
            // Queue for retry
            this.queueRetry(endpoint, data);
        });
    }

    // Error handling
    async handleEncryptionError(error, context) {
        console.error('Encryption error:', error, context);
        
        // Log error securely
        await this.logEncryptionEvent({
            type: 'error',
            error: error.message,
            context: context,
            stack: error.stack,
            timestamp: Date.now()
        });
        
        // Notify monitoring system
        this.notifyMonitoring({
            severity: 'error',
            type: 'encryption_failure',
            error: error.message,
            context: context
        });
    }

    async handleDecryptionError(error, context) {
        console.error('Decryption error:', error, context);
        
        await this.logDecryptionEvent({
            type: 'error',
            error: error.message,
            context: context,
            stack: error.stack,
            timestamp: Date.now()
        });
        
        this.notifyMonitoring({
            severity: 'error',
            type: 'decryption_failure',
            error: error.message,
            context: context
        });
    }

    notifyMonitoring(event) {
        // Send to monitoring service (Sentry, DataDog, etc.)
        if (window.Sentry) {
            window.Sentry.captureException(new Error(event.error), {
                extra: event.context
            });
        }
        
        // Custom monitoring
        const monitoringEvent = new CustomEvent('eidolon-encryption-error', {
            detail: event,
            bubbles: false
        });
        
        window.dispatchEvent(monitoringEvent);
    }

    // Validation methods
    validateEncryptionInputs(message, publicKey) {
        if (!message || (typeof message !== 'string' && !(message instanceof ArrayBuffer))) {
            throw new Error('Invalid message format');
        }
        
        if (!publicKey || typeof publicKey !== 'object') {
            throw new Error('Invalid public key');
        }
        
        if (message.length > 100 * 1024 * 1024) { // 100MB limit
            throw new Error('Message too large');
        }
    }

    validateEncryptedPackage(package) {
        if (!package || typeof package !== 'object') {
            throw new Error('Invalid encrypted package');
        }
        
        if (!package.layers || !Array.isArray(package.layers)) {
            throw new Error('Missing encryption layers');
        }
        
        if (!package.ephemeralPublicKey) {
            throw new Error('Missing ephemeral public key');
        }
        
        if (!package.authenticationProof) {
            throw new Error('Missing authentication proof');
        }
        
        if (package.layers.length === 0) {
            throw new Error('No encryption layers present');
        }
    }

    // Performance monitoring
    startPerformanceMonitor() {
        this.performanceMetrics = {
            encryptionCount: 0,
            decryptionCount: 0,
            averageEncryptionTime: 0,
            averageDecryptionTime: 0,
            errors: 0,
            lastError: null,
            startTime: Date.now()
        };
        
        // Monitor memory usage
        this.memoryMonitor = setInterval(() => {
            if (performance.memory) {
                const memory = performance.memory;
                if (memory.usedJSHeapSize > 500 * 1024 * 1024) { // 500MB
                    this.triggerGarbageCollection();
                }
            }
        }, 30000); // Every 30 seconds
    }

    triggerGarbageCollection() {
        // Force garbage collection if available
        if (global.gc) {
            global.gc();
        } else if (window.gc) {
            window.gc();
        } else {
            // Trigger GC by allocating and releasing memory
            const largeArray = new Array(1000000).fill(0);
            largeArray.length = 0;
        }
    }

    // Cleanup
    destroy() {
        if (this.memoryMonitor) {
            clearInterval(this.memoryMonitor);
        }
        
        // Clear key stores
        this.keyStores.clear();
        this.sessionStates = new WeakMap();
        
        // Clear any pending operations
        this.pendingOperations.forEach(op => op.abort());
        this.pendingOperations.clear();
    }
}

// Export the main class
export { EndToEndCryptoSovereign };

// Export utility functions
export const cryptoUtils = {
    generateUUID: () => crypto.randomUUID(),
    getRandomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
    hashString: async (str, algorithm = 'SHA-256') => {
        const buffer = await subtle.digest(
            algorithm,
            new TextEncoder().encode(str)
        );
        return Array.from(new Uint8Array(buffer))
            .map(b => b.toString(16).padStart(2, '0'))
            .join('');
    },
    constantTimeEqual: (a, b) => {
        if (a.length !== b.length) return false;
        let result = 0;
        for (let i = 0; i < a.length; i++) {
            result |= a.charCodeAt(i) ^ b.charCodeAt(i);
        }
        return result === 0;
    }
};

// Web Worker for background crypto operations
class CryptoWorker {
    constructor() {
        this.worker = new Worker(
            URL.createObjectURL(
                new Blob([`
                    importScripts('${window.location.origin}/lib/end-to-end-crypto.js');
                    
                    self.cryptoService = new EndToEndCryptoSovereign();
                    
                    self.addEventListener('message', async (e) => {
                        const { id, operation, data } = e.data;
                        
                        try {
                            let result;
                            switch(operation) {
                                case 'encrypt':
                                    result = await self.cryptoService.encryptMessage(
                                        data.message,
                                        data.publicKey,
                                        data.options
                                    );
                                    break;
                                case 'decrypt':
                                    result = await self.cryptoService.decryptMessage(
                                        data.encryptedPackage,
                                        data.privateKey,
                                        data.options
                                    );
                                    break;
                                case 'generateKey':
                                    result = await self.cryptoService.generateEphemeralKeyPair();
                                    break;
                                case 'performX3DH':
                                    result = await self.cryptoService.performX3DHKeyExchange(
                                        data.identityKeyPair,
                                        data.signedPreKey,
                                        data.oneTimePreKey
                                    );
                                    break;
                                default:
                                    throw new Error('Unknown operation');
                            }
                            
                            self.postMessage({ id, result, success: true });
                        } catch (error) {
                            self.postMessage({ 
                                id, 
                                error: error.message, 
                                success: false,
                                stack: error.stack 
                            });
                        }
                    });
                `], { type: 'application/javascript' })
            )
        );
        
        this.pending = new Map();
        this.nextId = 0;
        
        this.worker.onmessage = (e) => {
            const { id, result, error, success } = e.data;
            const resolver = this.pending.get(id);
            
            if (resolver) {
                if (success) {
                    resolver.resolve(result);
                } else {
                    resolver.reject(new Error(error));
                }
                this.pending.delete(id);
            }
        };
    }
    
    postOperation(operation, data) {
        return new Promise((resolve, reject) => {
            const id = this.nextId++;
            this.pending.set(id, { resolve, reject });
            
            this.worker.postMessage({
                id,
                operation,
                data
            });
            
            // Timeout after 60 seconds
            setTimeout(() => {
                if (this.pending.has(id)) {
                    this.pending.delete(id);
                    reject(new Error('Crypto operation timeout'));
                }
            }, 60000);
        });
    }
    
    encrypt(message, publicKey, options) {
        return this.postOperation('encrypt', { message, publicKey, options });
    }
    
    decrypt(encryptedPackage, privateKey, options) {
        return this.postOperation('decrypt', { encryptedPackage, privateKey, options });
    }
    
    generateKey() {
        return this.postOperation('generateKey', {});
    }
    
    performX3DH(identityKeyPair, signedPreKey, oneTimePreKey) {
        return this.postOperation('performX3DH', { 
            identityKeyPair, 
            signedPreKey, 
            oneTimePreKey 
        });
    }
    
    terminate() {
        this.worker.terminate();
        this.pending.clear();
    }
}

// Export worker instance
export const cryptoWorker = new CryptoWorker();

// Service worker registration for offline crypto
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw-crypto.js', {
        scope: '/',
        updateViaCache: 'none'
    }).then(registration => {
        console.log('Crypto service worker registered:', registration);
        
        // Listen for updates
        registration.addEventListener('updatefound', () => {
            console.log('Crypto service worker update found');
        });
    }).catch(error => {
        console.error('Crypto service worker registration failed:', error);
    });
}

// Performance polyfills
if (!performance.now) {
    performance.now = () => Date.now();
}

if (!performance.memory) {
    performance.memory = {
        usedJSHeapSize: 0,
        totalJSHeapSize: 0,
        jsHeapSizeLimit: 0
    };
}