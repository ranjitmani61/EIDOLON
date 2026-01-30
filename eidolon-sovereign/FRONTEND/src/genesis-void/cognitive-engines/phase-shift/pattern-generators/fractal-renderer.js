// fractal-renderer.js
// Adaptive fractal pattern generator with infinite detail and self-similarity

class FractalRenderer {
    constructor(config = {}) {
        this.config = {
            maxIterations: 100,
            escapeRadius: 4.0,
            colorDepth: 256,
            zoomDepth: 10,
            detailThreshold: 0.01,
            mutationRate: 0.05,
            ...config
        };
        
        this.state = {
            baseFractal: null,
            activeLayers: [],
            detailQueue: [],
            zoomStack: [],
            transformHistory: [],
            colorSchemes: new Map(),
            patternCache: new Map(),
            iterationCount: 0
        };
        
        this.fractalTypes = this.initializeFractalTypes();
        this.colorGenerators = this.initializeColorGenerators();
        this.detailEnhancers = this.initializeDetailEnhancers();
        
        this.initializeBaseFractal();
    }

    initializeFractalTypes() {
        return {
            MANDELBROT: {
                name: 'mandelbrot',
                formula: this.mandelbrotFormula,
                parameters: {
                    power: 2,
                    bailout: 4,
                    smooth: true
                },
                complexity: 0.8,
                stability: 0.9
            },
            JULIA: {
                name: 'julia',
                formula: this.juliaFormula,
                parameters: {
                    c: { re: -0.7, im: 0.27015 },
                    power: 2,
                    bailout: 4
                },
                complexity: 0.7,
                stability: 0.8
            },
            BURNING_SHIP: {
                name: 'burning_ship',
                formula: this.burningShipFormula,
                parameters: {
                    power: 2,
                    bailout: 4,
                    fold: true
                },
                complexity: 0.9,
                stability: 0.7
            },
            PHOENIX: {
                name: 'phoenix',
                formula: this.phoenixFormula,
                parameters: {
                    power: 2,
                    bailout: 4,
                    recursive: true
                },
                complexity: 1.0,
                stability: 0.6
            },
            NOVA: {
                name: 'nova',
                formula: this.novaFormula,
                parameters: {
                    r: 1.0,
                    bailout: 4,
                    newton: true
                },
                complexity: 0.9,
                stability: 0.75
            }
        };
    }

    initializeColorGenerators() {
        return {
            PSYCHEDELIC: {
                name: 'psychedelic',
                generator: this.generatePsychedelicColors,
                parameters: {
                    frequency: 0.3,
                    phaseShift: 0,
                    intensity: 1.0
                }
            },
            THERMAL: {
                name: 'thermal',
                generator: this.generateThermalColors,
                parameters: {
                    gradient: 'hot',
                    contrast: 1.2,
                    brightness: 1.0
                }
            },
            OCEANIC: {
                name: 'oceanic',
                generator: this.generateOceanicColors,
                parameters: {
                    depth: 0.7,
                    turbidity: 0.3,
                    foam: 0.1
                }
            },
            COSMIC: {
                name: 'cosmic',
                generator: this.generateCosmicColors,
                parameters: {
                    nebula: 0.5,
                    stars: 0.2,
                    dust: 0.3
                }
            },
            BIOLUMINESCENT: {
                name: 'bioluminescent',
                generator: this.generateBioluminescentColors,
                parameters: {
                    glow: 0.8,
                    pulse: 0.3,
                    diffusion: 0.4
                }
            }
        };
    }

    initializeDetailEnhancers() {
        return {
            SUBDIVISION: {
                name: 'subdivision',
                enhance: this.enhanceBySubdivision,
                parameters: {
                    levels: 3,
                    threshold: 0.01
                }
            },
            SUPERSAMPLING: {
                name: 'supersampling',
                enhance: this.enhanceBySupersampling,
                parameters: {
                    samples: 4,
                    jitter: 0.5
                }
            },
            EDGE_DETECTION: {
                name: 'edge_detection',
                enhance: this.enhanceByEdgeDetection,
                parameters: {
                    sensitivity: 0.1,
                    width: 1
                }
            },
            TEXTURE_SYNTHESIS: {
                name: 'texture_synthesis',
                enhance: this.enhanceByTextureSynthesis,
                parameters: {
                    scale: 0.5,
                    detail: 0.7
                }
            },
            DEPTH_OF_FIELD: {
                name: 'depth_of_field',
                enhance: this.enhanceByDepthOfField,
                parameters: {
                    focus: 0.5,
                    aperture: 0.3
                }
            }
        };
    }

    initializeBaseFractal() {
        const defaultType = this.fractalTypes.MANDELBROT;
        this.state.baseFractal = {
            type: defaultType.name,
            parameters: { ...defaultType.parameters },
            viewport: {
                center: { re: -0.5, im: 0 },
                width: 3.0,
                height: 3.0,
                rotation: 0
            },
            iterations: this.config.maxIterations,
            colorScheme: 'PSYCHEDELIC',
            detail: 1.0,
            layerId: 'base_layer'
        };
        
        // Initialize with some layers
        this.addLayer(this.state.baseFractal);
    }

    addLayer(fractalConfig) {
        const layer = {
            ...fractalConfig,
            id: `fractal_layer_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            renderData: null,
            metadata: {
                created: Date.now(),
                lastRendered: 0,
                renderCount: 0,
                quality: 1.0
            }
        };
        
        this.state.activeLayers.push(layer);
        return layer.id;
    }

    generate(seedData) {
        const timestamp = Date.now();
        this.state.iterationCount++;
        
        // Analyze seed data to determine fractal parameters
        const parameters = this.analyzeSeedData(seedData);
        
        // Select and configure fractal type
        const fractalType = this.selectFractalType(parameters);
        
        // Select color scheme
        const colorScheme = this.selectColorScheme(parameters);
        
        // Generate viewport based on parameters
        const viewport = this.generateViewport(parameters);
        
        // Render fractal
        const renderResult = this.renderFractal(fractalType, viewport, colorScheme, parameters);
        
        // Apply detail enhancements
        const enhanced = this.enhanceDetail(renderResult, parameters);
        
        // Generate pattern structure
        const pattern = this.createPattern(enhanced, fractalType, parameters, timestamp);
        
        // Update layer system
        this.updateLayers(pattern, timestamp);
        
        // Cache pattern if significant
        if (pattern.complexity > 0.7) {
            this.cachePattern(pattern);
        }
        
        return pattern;
    }

    analyzeSeedData(seedData) {
        const { chaos = 0.5, coherence = 0.5, patterns = [], frequencies = {} } = seedData;
        
        return {
            chaos,
            coherence,
            detailLevel: chaos * 0.8 + coherence * 0.2,
            symmetry: 1 - Math.abs(chaos - 0.5) * 2,
            complexity: chaos * 0.6 + coherence * 0.4,
            turbulence: this.calculateTurbulence(frequencies),
            harmonicity: this.calculateHarmonicity(frequencies),
            stability: coherence,
            patternCount: patterns.length,
            dominantFrequency: frequencies.dominant?.value || 0.5
        };
    }

    calculateTurbulence(frequencies) {
        if (!frequencies.bandwidth) return 0.5;
        return Math.min(1, frequencies.bandwidth * 2);
    }

    calculateHarmonicity(frequencies) {
        if (!frequencies.harmonicity) return 0.5;
        return frequencies.harmonicity;
    }

    selectFractalType(parameters) {
        const { chaos, coherence, symmetry, turbulence } = parameters;
        
        // Weighted selection based on parameters
        const candidates = Object.values(this.fractalTypes);
        const weights = candidates.map(type => {
            let weight = 0;
            
            // Chaos favors complex fractals
            if (chaos > 0.7) {
                weight += type.complexity * 0.4;
            }
            
            // Coherence favors stable fractals
            if (coherence > 0.6) {
                weight += type.stability * 0.3;
            }
            
            // Symmetry favors symmetric fractals
            if (symmetry > 0.7) {
                weight += (type.name === 'mandelbrot' || type.name === 'julia') ? 0.2 : 0;
            }
            
            // Turbulence favors folding fractals
            if (turbulence > 0.6) {
                weight += (type.name === 'burning_ship') ? 0.3 : 0;
            }
            
            return weight;
        });
        
        // Select weighted random
        const totalWeight = weights.reduce((a, b) => a + b, 0);
        let random = Math.random() * totalWeight;
        
        for (let i = 0; i < candidates.length; i++) {
            if (random < weights[i]) {
                return candidates[i];
            }
            random -= weights[i];
        }
        
        return candidates[0];
    }

    selectColorScheme(parameters) {
        const { chaos, coherence, harmonicity } = parameters;
        
        const schemes = Object.values(this.colorGenerators);
        const weights = schemes.map(scheme => {
            let weight = 0;
            
            // Psychedelic for high chaos
            if (chaos > 0.7 && scheme.name === 'PSYCHEDELIC') {
                weight += 0.4;
            }
            
            // Thermal for high coherence
            if (coherence > 0.7 && scheme.name === 'THERMAL') {
                weight += 0.3;
            }
            
            // Oceanic for moderate chaos and coherence
            if (chaos > 0.4 && chaos < 0.7 && coherence > 0.5 && scheme.name === 'OCEANIC') {
                weight += 0.3;
            }
            
            // Cosmic for high harmonicity
            if (harmonicity > 0.7 && scheme.name === 'COSMIC') {
                weight += 0.4;
            }
            
            // Bioluminescent for balanced states
            if (Math.abs(chaos - 0.5) < 0.2 && Math.abs(coherence - 0.5) < 0.2) {
                weight += 0.3;
            }
            
            return weight + 0.1; // Small base weight
        });
        
        const totalWeight = weights.reduce((a, b) => a + b);
        let random = Math.random() * totalWeight;
        
        for (let i = 0; i < schemes.length; i++) {
            if (random < weights[i]) {
                return schemes[i];
            }
            random -= weights[i];
        }
        
        return schemes[0];
    }

    generateViewport(parameters) {
        const { chaos, coherence, symmetry, dominantFrequency } = parameters;
        
        // Base viewport
        const viewport = {
            center: {
                re: (Math.random() - 0.5) * 2,
                im: (Math.random() - 0.5) * 2
            },
            width: 3.0,
            height: 3.0,
            rotation: Math.random() * Math.PI * 2
        };
        
        // Adjust based on parameters
        if (chaos > 0.7) {
            // Chaotic: random zoom and rotation
            viewport.center.re += (Math.random() - 0.5) * chaos;
            viewport.center.im += (Math.random() - 0.5) * chaos;
            viewport.width *= (0.5 + Math.random() * chaos);
            viewport.height = viewport.width;
            viewport.rotation += (Math.random() - 0.5) * Math.PI;
        }
        
        if (coherence > 0.6) {
            // Coherent: focus on interesting areas
            const mandelbrotPoints = [
                { re: -0.5, im: 0 },          // Main cardioid
                { re: -0.7436439, im: 0.1318259 }, // Seahorse valley
                { re: -1.25066, im: 0.02012 },     // Elephant valley
                { re: -0.15652, im: 1.03225 },     // Satellite component
                { re: 0.3, im: 0.6 }               // Random interesting
            ];
            
            const point = mandelbrotPoints[Math.floor(Math.random() * mandelbrotPoints.length)];
            viewport.center.re = point.re + (Math.random() - 0.5) * 0.1;
            viewport.center.im = point.im + (Math.random() - 0.5) * 0.1;
            viewport.width = 0.1 + coherence * 0.2;
            viewport.height = viewport.width;
        }
        
        // Adjust width based on frequency
        if (dominantFrequency > 0) {
            viewport.width *= (0.5 + dominantFrequency);
            viewport.height = viewport.width;
        }
        
        return viewport;
    }

    renderFractal(fractalType, viewport, colorScheme, parameters) {
        const startTime = Date.now();
        const { detailLevel, complexity } = parameters;
        
        // Determine resolution based on detail level
        const resolution = Math.floor(256 + detailLevel * 256);
        const iterations = Math.floor(this.config.maxIterations * (0.5 + complexity * 0.5));
        
        // Generate fractal data
        const fractalData = this.generateFractalData(fractalType, viewport, resolution, iterations);
        
        // Apply coloring
        const coloredData = colorScheme.generator(fractalData, colorScheme.parameters);
        
        // Calculate rendering metrics
        const renderTime = Date.now() - startTime;
        
        return {
            data: coloredData,
            metadata: {
                fractalType: fractalType.name,
                viewport,
                resolution,
                iterations,
                renderTime,
                colorScheme: colorScheme.name,
                parameters
            },
            rawData: fractalData
        };
    }

    generateFractalData(fractalType, viewport, resolution, iterations) {
        const data = {
            pixels: new Array(resolution * resolution),
            iterations: new Array(resolution * resolution),
            distances: new Array(resolution * resolution),
            derivatives: new Array(resolution * resolution)
        };
        
        const { center, width, height, rotation } = viewport;
        const cosRot = Math.cos(rotation);
        const sinRot = Math.sin(rotation);
        
        for (let y = 0; y < resolution; y++) {
            for (let x = 0; x < resolution; x++) {
                // Map pixel to complex plane with rotation
                const nx = (x / resolution - 0.5) * width;
                const ny = (y / resolution - 0.5) * height;
                
                // Apply rotation
                const re = center.re + nx * cosRot - ny * sinRot;
                const im = center.im + nx * sinRot + ny * cosRot;
                
                // Calculate fractal value
                const result = fractalType.formula(re, im, iterations, fractalType.parameters);
                
                const index = y * resolution + x;
                data.pixels[index] = result.value;
                data.iterations[index] = result.iterations;
                data.distances[index] = result.distance;
                data.derivatives[index] = result.derivative;
            }
        }
        
        return data;
    }

    mandelbrotFormula(c_re, c_im, maxIter, params) {
        let z_re = 0;
        let z_im = 0;
        let z_re2 = 0;
        let z_im2 = 0;
        let iteration = 0;
        
        const power = params.power || 2;
        const bailout = params.bailout || 4;
        
        while (z_re2 + z_im2 <= bailout && iteration < maxIter) {
            // Calculate z^power + c
            let new_re, new_im;
            
            if (power === 2) {
                // z^2 + c
                new_re = z_re2 - z_im2 + c_re;
                new_im = 2 * z_re * z_im + c_im;
            } else {
                // General power (approximation)
                const r = Math.sqrt(z_re2 + z_im2);
                const theta = Math.atan2(z_im, z_re);
                const r_pow = Math.pow(r, power);
                
                new_re = r_pow * Math.cos(theta * power) + c_re;
                new_im = r_pow * Math.sin(theta * power) + c_im;
            }
            
            z_re = new_re;
            z_im = new_im;
            z_re2 = z_re * z_re;
            z_im2 = z_im * z_im;
            
            iteration++;
        }
        
        let distance = 0;
        let derivative = 0;
        
        if (params.smooth && iteration < maxIter) {
            // Smooth coloring
            const log_zn = Math.log(z_re2 + z_im2) / 2;
            const nu = Math.log(log_zn / Math.log(2)) / Math.log(2);
            iteration = iteration + 1 - nu;
            distance = Math.sqrt(z_re2 + z_im2);
            derivative = iteration / maxIter;
        }
        
        return {
            value: iteration / maxIter,
            iterations: iteration,
            distance: distance,
            derivative: derivative,
            escaped: iteration < maxIter
        };
    }

    juliaFormula(z_re, z_im, maxIter, params) {
        const c = params.c || { re: -0.7, im: 0.27015 };
        let iteration = 0;
        
        const bailout = params.bailout || 4;
        let z_re2 = z_re * z_re;
        let z_im2 = z_im * z_im;
        
        while (z_re2 + z_im2 <= bailout && iteration < maxIter) {
            const new_re = z_re2 - z_im2 + c.re;
            const new_im = 2 * z_re * z_im + c.im;
            
            z_re = new_re;
            z_im = new_im;
            z_re2 = z_re * z_re;
            z_im2 = z_im * z_im;
            
            iteration++;
        }
        
        return {
            value: iteration / maxIter,
            iterations: iteration,
            distance: Math.sqrt(z_re2 + z_im2),
            derivative: 0,
            escaped: iteration < maxIter
        };
    }

    burningShipFormula(c_re, c_im, maxIter, params) {
        let z_re = 0;
        let z_im = 0;
        let iteration = 0;
        
        const bailout = params.bailout || 4;
        let z_re2 = 0;
        let z_im2 = 0;
        
        while (z_re2 + z_im2 <= bailout && iteration < maxIter) {
            // Burning ship: fold before squaring
            if (params.fold) {
                z_re = Math.abs(z_re);
                z_im = Math.abs(z_im);
            }
            
            const new_re = z_re2 - z_im2 + c_re;
            const new_im = 2 * z_re * z_im + c_im;
            
            z_re = new_re;
            z_im = new_im;
            z_re2 = z_re * z_re;
            z_im2 = z_im * z_im;
            
            iteration++;
        }
        
        return {
            value: iteration / maxIter,
            iterations: iteration,
            distance: Math.sqrt(z_re2 + z_im2),
            derivative: 0,
            escaped: iteration < maxIter
        };
    }

    phoenixFormula(c_re, c_im, maxIter, params) {
        let z_re = 0;
        let z_im = 0;
        let p_re = 0.5; // Previous value
        let p_im = 0;
        let iteration = 0;
        
        const bailout = params.bailout || 4;
        
        while (z_re * z_re + z_im * z_im <= bailout && iteration < maxIter) {
            const z_re2 = z_re * z_re;
            const z_im2 = z_im * z_im;
            
            // Phoenix formula: z_{n+1} = z_n^2 + c + p * z_{n-1}
            const new_re = z_re2 - z_im2 + c_re + 0.5 * p_re;
            const new_im = 2 * z_re * z_im + c_im + 0.5 * p_im;
            
            // Update previous values
            p_re = z_re;
            p_im = z_im;
            
            z_re = new_re;
            z_im = new_im;
            
            iteration++;
        }
        
        return {
            value: iteration / maxIter,
            iterations: iteration,
            distance: Math.sqrt(z_re * z_re + z_im * z_im),
            derivative: 0,
            escaped: iteration < maxIter
        };
    }

    novaFormula(z_re, z_im, maxIter, params) {
        // Nova fractal: Newton's method variant
        const r = params.r || 1.0;
        let iteration = 0;
        
        while (iteration < maxIter) {
            // f(z) = z^3 - 1
            const z2 = z_re * z_re + z_im * z_im;
            if (z2 === 0) break;
            
            const f_re = z_re * z_re * z_re - 3 * z_re * z_im * z_im - 1;
            const f_im = 3 * z_re * z_re * z_im - z_im * z_im * z_im;
            
            // f'(z) = 3z^2
            const fp_re = 3 * (z_re * z_re - z_im * z_im);
            const fp_im = 6 * z_re * z_im;
            
            const denom = fp_re * fp_re + fp_im * fp_im;
            if (denom === 0) break;
            
            // Newton step: z - r * f(z)/f'(z)
            const step_re = (f_re * fp_re + f_im * fp_im) / denom;
            const step_im = (f_im * fp_re - f_re * fp_im) / denom;
            
            const new_re = z_re - r * step_re;
            const new_im = z_im - r * step_im;
            
            // Check convergence
            const diff_re = new_re - z_re;
            const diff_im = new_im - z_im;
            if (diff_re * diff_re + diff_im * diff_im < 1e-6) {
                break;
            }
            
            z_re = new_re;
            z_im = new_im;
            iteration++;
        }
        
        return {
            value: iteration / maxIter,
            iterations: iteration,
            distance: Math.sqrt(z_re * z_re + z_im * z_im),
            derivative: 0,
            escaped: iteration < maxIter
        };
    }

    generatePsychedelicColors(fractalData, params) {
        const { frequency = 0.3, phaseShift = 0, intensity = 1.0 } = params;
        const pixels = fractalData.pixels;
        const colored = new Array(pixels.length);
        
        for (let i = 0; i < pixels.length; i++) {
            const value = pixels[i];
            const iterations = fractalData.iterations[i];
            
            // Create psychedelic color patterns
            const time = Date.now() / 1000;
            const r = (Math.sin(value * frequency * 2 * Math.PI + phaseShift + time) * 0.5 + 0.5) * intensity;
            const g = (Math.sin(value * frequency * 3 * Math.PI + phaseShift * 1.3 + time * 1.1) * 0.5 + 0.5) * intensity;
            const b = (Math.sin(value * frequency * 5 * Math.PI + phaseShift * 1.7 + time * 0.9) * 0.5 + 0.5) * intensity;
            
            // Add iteration-based modulation
            const iterMod = iterations / 100;
            colored[i] = {
                r: Math.min(1, r * (0.8 + iterMod * 0.2)),
                g: Math.min(1, g * (0.8 + iterMod * 0.2)),
                b: Math.min(1, b * (0.8 + iterMod * 0.2)),
                a: 1.0
            };
        }
        
        return colored;
    }

    generateThermalColors(fractalData, params) {
        const { gradient = 'hot', contrast = 1.2, brightness = 1.0 } = params;
        const pixels = fractalData.pixels;
        const colored = new Array(pixels.length);
        
        const gradients = {
            hot: (value) => {
                const r = Math.min(1, value * 3);
                const g = Math.min(1, Math.max(0, value * 3 - 1));
                const b = Math.max(0, Math.min(1, value * 3 - 2));
                return { r, g, b };
            },
            cool: (value) => {
                const r = Math.max(0, Math.min(1, value * 3 - 2));
                const g = Math.min(1, Math.max(0, value * 3 - 1));
                const b = Math.min(1, value * 3);
                return { r, g, b };
            },
            plasma: (value) => {
                const r = Math.sin(value * Math.PI * 2) * 0.5 + 0.5;
                const g = Math.sin(value * Math.PI * 2 + Math.PI * 2/3) * 0.5 + 0.5;
                const b = Math.sin(value * Math.PI * 2 + Math.PI * 4/3) * 0.5 + 0.5;
                return { r, g, b };
            }
        };
        
        const gradientFn = gradients[gradient] || gradients.hot;
        
        for (let i = 0; i < pixels.length; i++) {
            const value = pixels[i];
            const color = gradientFn(value);
            
            // Apply contrast and brightness
            colored[i] = {
                r: Math.min(1, Math.max(0, (color.r - 0.5) * contrast + 0.5) * brightness),
                g: Math.min(1, Math.max(0, (color.g - 0.5) * contrast + 0.5) * brightness),
                b: Math.min(1, Math.max(0, (color.b - 0.5) * contrast + 0.5) * brightness),
                a: 1.0
            };
        }
        
        return colored;
    }

    generateOceanicColors(fractalData, params) {
        const { depth = 0.7, turbidity = 0.3, foam = 0.1 } = params;
        const pixels = fractalData.pixels;
        const distances = fractalData.distances;
        const colored = new Array(pixels.length);
        
        for (let i = 0; i < pixels.length; i++) {
            const value = pixels[i];
            const distance = distances[i] || 0;
            
            // Ocean color based on depth
            const depthFactor = 1 - value * depth;
            const turbidityFactor = turbidity * (1 - Math.abs(value - 0.5) * 2);
            
            // Base ocean colors
            const shallowR = 0.1;
            const shallowG = 0.5;
            const shallowB = 0.8;
            
            const deepR = 0.0;
            const deepG = 0.2;
            const deepB = 0.4;
            
            // Interpolate based on value
            const r = shallowR * depthFactor + deepR * (1 - depthFactor);
            const g = shallowG * depthFactor + deepG * (1 - depthFactor);
            const b = shallowB * depthFactor + deepB * (1 - depthFactor);
            
            // Add turbidity (sediment)
            const sediment = Math.sin(value * 10) * 0.1 + 0.1;
            const turbR = r + sediment * turbidityFactor;
            const turbG = g + sediment * turbidityFactor * 0.8;
            const turbB = b + sediment * turbidityFactor * 0.6;
            
            // Add foam on edges
            const edge = Math.abs(distance - 0.5) < 0.1 ? foam : 0;
            const foamR = turbR + edge;
            const foamG = turbG + edge;
            const foamB = turbB + edge;
            
            colored[i] = {
                r: Math.min(1, Math.max(0, foamR)),
                g: Math.min(1, Math.max(0, foamG)),
                b: Math.min(1, Math.max(0, foamB)),
                a: 1.0
            };
        }
        
        return colored;
    }

    generateCosmicColors(fractalData, params) {
        const { nebula = 0.5, stars = 0.2, dust = 0.3 } = params;
        const pixels = fractalData.pixels;
        const distances = fractalData.distances;
        const colored = new Array(pixels.length);
        
        for (let i = 0; i < pixels.length; i++) {
            const value = pixels[i];
            const distance = distances[i] || 0;
            
            // Nebula colors
            const nebulaR = 0.3 + Math.sin(value * Math.PI * 2) * 0.2 * nebula;
            const nebulaG = 0.1 + Math.cos(value * Math.PI * 2) * 0.3 * nebula;
            const nebulaB = 0.5 + Math.sin(value * Math.PI * 2 + Math.PI/3) * 0.2 * nebula;
            
            // Star field
            const starValue = (Math.sin(value * 100) + 1) * 0.5;
            const starIntensity = starValue > 0.95 ? stars * 2 : 0;
            
            // Cosmic dust
            const dustPattern = Math.sin(value * 50) * Math.cos(value * 30);
            const dustIntensity = (dustPattern > 0.8 ? dust : 0) * (1 - value);
            
            // Combine
            colored[i] = {
                r: Math.min(1, Math.max(0, nebulaR + starIntensity + dustIntensity * 0.5)),
                g: Math.min(1, Math.max(0, nebulaG + starIntensity + dustIntensity * 0.3)),
                b: Math.min(1, Math.max(0, nebulaB + starIntensity + dustIntensity * 0.7)),
                a: 1.0 - distance * 0.3 // Distance-based transparency
            };
        }
        
        return colored;
    }

    generateBioluminescentColors(fractalData, params) {
        const { glow = 0.8, pulse = 0.3, diffusion = 0.4 } = params;
        const pixels = fractalData.pixels;
        const derivatives = fractalData.derivatives;
        const colored = new Array(pixels.length);
        
        const time = Date.now() / 1000;
        
        for (let i = 0; i < pixels.length; i++) {
            const value = pixels[i];
            const derivative = derivatives[i] || 0;
            
            // Bioluminescent base colors
            const baseR = 0.1;
            const baseG = 0.8;
            const baseB = 0.2;
            
            // Glow intensity
            const glowIntensity = value * glow;
            
            // Pulsing effect
            const pulseFactor = Math.sin(time * 2 + value * Math.PI * 2) * 0.5 + 0.5;
            const pulseIntensity = pulse * pulseFactor;
            
            // Diffusion (edge glow)
            const diffusionIntensity = derivative * diffusion;
            
            // Combined color
            const intensity = glowIntensity + pulseIntensity + diffusionIntensity;
            
            colored[i] = {
                r: Math.min(1, baseR * intensity),
                g: Math.min(1, baseG * intensity),
                b: Math.min(1, baseB * intensity),
                a: 0.5 + intensity * 0.5 // More transparent for low intensity
            };
        }
        
        return colored;
    }

    enhanceDetail(renderResult, parameters) {
        const { detailLevel, complexity } = parameters;
        
        // Select enhancement method based on detail level
        let enhanced = { ...renderResult };
        
        if (detailLevel > 0.7) {
            // High detail: use supersampling
            const enhancer = this.detailEnhancers.SUPERSAMPLING;
            enhanced = {
                ...enhanced,
                data: enhancer.enhance(renderResult.data, renderResult.metadata.resolution, enhancer.parameters)
            };
        } else if (detailLevel > 0.4) {
            // Medium detail: use edge detection
            const enhancer = this.detailEnhancers.EDGE_DETECTION;
            enhanced = {
                ...enhanced,
                data: this.addEdgeEnhancement(renderResult.data, enhancer.parameters)
            };
        }
        
        // Always add some texture synthesis for complexity
        if (complexity > 0.6) {
            const enhancer = this.detailEnhancers.TEXTURE_SYNTHESIS;
            enhanced.data = this.addTexture(enhanced.data, renderResult.rawData, enhancer.parameters);
        }
        
        return enhanced;
    }

    enhanceBySupersampling(data, resolution, params) {
        const { samples = 4, jitter = 0.5 } = params;
        const supersampled = new Array(data.length);
        
        // Simple supersampling (in practice would require re-rendering)
        for (let i = 0; i < data.length; i++) {
            const baseColor = data[i];
            
            // Jitter the color slightly
            const jitterR = (Math.random() - 0.5) * jitter * 0.1;
            const jitterG = (Math.random() - 0.5) * jitter * 0.1;
            const jitterB = (Math.random() - 0.5) * jitter * 0.1;
            
            supersampled[i] = {
                r: Math.min(1, Math.max(0, baseColor.r + jitterR)),
                g: Math.min(1, Math.max(0, baseColor.g + jitterG)),
                b: Math.min(1, Math.max(0, baseColor.b + jitterB)),
                a: baseColor.a
            };
        }
        
        return supersampled;
    }

    addEdgeEnhancement(data, params) {
        const { sensitivity = 0.1, width = 1 } = params;
        const enhanced = [...data];
        const resolution = Math.sqrt(data.length);
        
        // Simple edge detection (Sobel-like)
        for (let y = 1; y < resolution - 1; y++) {
            for (let x = 1; x < resolution - 1; x++) {
                const idx = y * resolution + x;
                
                // Get surrounding pixels
                const top = data[(y - 1) * resolution + x];
                const bottom = data[(y + 1) * resolution + x];
                const left = data[y * resolution + (x - 1)];
                const right = data[y * resolution + (x + 1)];
                
                // Calculate gradient
                const gradR = Math.abs(top.r - bottom.r) + Math.abs(left.r - right.r);
                const gradG = Math.abs(top.g - bottom.g) + Math.abs(left.g - right.g);
                const gradB = Math.abs(top.b - bottom.b) + Math.abs(left.b - right.b);
                
                const gradient = (gradR + gradG + gradB) / 3;
                
                if (gradient > sensitivity) {
                    // Enhance edges
                    const boost = gradient * width;
                    enhanced[idx] = {
                        r: Math.min(1, data[idx].r + boost),
                        g: Math.min(1, data[idx].g + boost),
                        b: Math.min(1, data[idx].b + boost),
                        a: data[idx].a
                    };
                }
            }
        }
        
        return enhanced;
    }

    addTexture(data, rawData, params) {
        const { scale = 0.5, detail = 0.7 } = params;
        const textured = [...data];
        
        for (let i = 0; i < data.length; i++) {
            const value = rawData.pixels[i];
            const iterations = rawData.iterations[i];
            
            // Create procedural texture based on fractal data
            const texture = Math.sin(value * 20) * Math.cos(iterations * 0.1) * detail;
            const textureAmount = texture * scale;
            
            textured[i] = {
                r: Math.min(1, Math.max(0, data[i].r + textureAmount)),
                g: Math.min(1, Math.max(0, data[i].g + textureAmount * 0.8)),
                b: Math.min(1, Math.max(0, data[i].b + textureAmount * 0.6)),
                a: data[i].a
            };
        }
        
        return textured;
    }

    createPattern(renderResult, fractalType, parameters, timestamp) {
        const { data, metadata } = renderResult;
        
        // Calculate pattern properties
        const properties = this.calculatePatternProperties(data, metadata);
        
        // Generate pattern structure
        const pattern = {
            id: `fractal_pattern_${timestamp}_${Math.random().toString(36).substr(2, 9)}`,
            type: 'fractal',
            subtype: fractalType.name,
            data: {
                pixels: this.compressPixelData(data),
                metadata
            },
            properties: {
                complexity: properties.complexity,
                symmetry: properties.symmetry,
                detail: properties.detail,
                harmony: properties.harmony,
                stability: properties.stability,
                energy: parameters.chaos,
                coherence: parameters.coherence
            },
            structure: {
                selfSimilarity: this.calculateSelfSimilarity(data),
                recursionDepth: this.calculateRecursionDepth(metadata.viewport),
                dimension: this.calculateFractalDimension(data),
                lacunarity: this.calculateLacunarity(data)
            },
            timestamp,
            version: 1,
            layerReferences: this.state.activeLayers.map(l => l.id)
        };
        
        return pattern;
    }

    calculatePatternProperties(pixelData, metadata) {
        // Analyze pixel data to determine pattern properties
        let complexity = 0;
        let symmetry = 0;
        let detail = 0;
        let harmony = 0;
        
        const resolution = metadata.resolution;
        const halfRes = Math.floor(resolution / 2);
        
        // Calculate symmetry (horizontal and vertical)
        let horizontalSymmetry = 0;
        let verticalSymmetry = 0;
        
        for (let y = 0; y < halfRes; y++) {
            for (let x = 0; x < resolution; x++) {
                const topIdx = y * resolution + x;
                const bottomIdx = (resolution - 1 - y) * resolution + x;
                
                const topPixel = pixelData[topIdx];
                const bottomPixel = pixelData[bottomIdx];
                
                const diff = Math.abs(topPixel.r - bottomPixel.r) + 
                           Math.abs(topPixel.g - bottomPixel.g) + 
                           Math.abs(topPixel.b - bottomPixel.b);
                verticalSymmetry += 1 - (diff / 3);
            }
        }
        
        for (let y = 0; y < resolution; y++) {
            for (let x = 0; x < halfRes; x++) {
                const leftIdx = y * resolution + x;
                const rightIdx = y * resolution + (resolution - 1 - x);
                
                const leftPixel = pixelData[leftIdx];
                const rightPixel = pixelData[rightIdx];
                
                const diff = Math.abs(leftPixel.r - rightPixel.r) + 
                           Math.abs(leftPixel.g - rightPixel.g) + 
                           Math.abs(leftPixel.b - rightPixel.b);
                horizontalSymmetry += 1 - (diff / 3);
            }
        }
        
        symmetry = (horizontalSymmetry + verticalSymmetry) / (resolution * resolution);
        
        // Calculate complexity (entropy of colors)
        const colorHistogram = new Map();
        for (const pixel of pixelData) {
            const key = `${Math.round(pixel.r * 10)}_${Math.round(pixel.g * 10)}_${Math.round(pixel.b * 10)}`;
            colorHistogram.set(key, (colorHistogram.get(key) || 0) + 1);
        }
        
        const totalPixels = pixelData.length;
        let entropy = 0;
        for (const count of colorHistogram.values()) {
            const probability = count / totalPixels;
            entropy -= probability * Math.log2(probability);
        }
        
        complexity = Math.min(1, entropy / 8); // Normalize
        
        // Calculate detail (edge density)
        let edgeCount = 0;
        for (let i = 1; i < pixelData.length - 1; i++) {
            const diff = Math.abs(pixelData[i].r - pixelData[i-1].r) +
                        Math.abs(pixelData[i].g - pixelData[i-1].g) +
                        Math.abs(pixelData[i].b - pixelData[i-1].b);
            if (diff > 0.1) edgeCount++;
        }
        
        detail = Math.min(1, edgeCount / pixelData.length * 10);
        
        // Calculate harmony (color relationship harmony)
        const colorStats = this.calculateColorStats(pixelData);
        harmony = colorStats.harmony;
        
        return {
            complexity,
            symmetry,
            detail,
            harmony,
            stability: metadata.parameters.stability || 0.5
        };
    }

    calculateColorStats(pixelData) {
        let totalR = 0, totalG = 0, totalB = 0;
        let minR = 1, minG = 1, minB = 1;
        let maxR = 0, maxG = 0, maxB = 0;
        
        for (const pixel of pixelData) {
            totalR += pixel.r;
            totalG += pixel.g;
            totalB += pixel.b;
            
            minR = Math.min(minR, pixel.r);
            minG = Math.min(minG, pixel.g);
            minB = Math.min(minB, pixel.b);
            
            maxR = Math.max(maxR, pixel.r);
            maxG = Math.max(maxG, pixel.g);
            maxB = Math.max(maxB, pixel.b);
        }
        
        const count = pixelData.length;
        const meanR = totalR / count;
        const meanG = totalG / count;
        const meanB = totalB / count;
        
        // Calculate color harmony (based on color wheel relationships)
        const hueMean = Math.atan2(meanG - 0.5, meanR - 0.5);
        const saturationMean = Math.sqrt(Math.pow(meanR - 0.5, 2) + Math.pow(meanG - 0.5, 2));
        
        // Simple harmony measure (closeness to pleasing color combinations)
        const harmony = 1 - Math.abs(saturationMean - 0.3) * 2; // Prefer moderate saturation
        
        return {
            mean: { r: meanR, g: meanG, b: meanB },
            range: { r: maxR - minR, g: maxG - minG, b: maxB - minB },
            harmony
        };
    }

    calculateSelfSimilarity(pixelData) {
        // Measure self-similarity at different scales
        const scales = [2, 4, 8];
        let totalSimilarity = 0;
        
        for (const scale of scales) {
            const similarity = this.compareScales(pixelData, scale);
            totalSimilarity += similarity;
        }
        
        return totalSimilarity / scales.length;
    }

    compareScales(pixelData, scale) {
        // Compare the image at different scales
        const resolution = Math.sqrt(pixelData.length);
        const blockSize = Math.floor(resolution / scale);
        
        if (blockSize < 2) return 0;
        
        // Create downscaled version
        const downscaled = [];
        for (let by = 0; by < scale; by++) {
            for (let bx = 0; bx < scale; bx++) {
                let r = 0, g = 0, b = 0;
                
                for (let y = 0; y < blockSize; y++) {
                    for (let x = 0; x < blockSize; x++) {
                        const px = bx * blockSize + x;
                        const py = by * blockSize + y;
                        const idx = py * resolution + px;
                        
                        if (idx < pixelData.length) {
                            r += pixelData[idx].r;
                            g += pixelData[idx].g;
                            b += pixelData[idx].b;
                        }
                    }
                }
                
                const count = blockSize * blockSize;
                downscaled.push({
                    r: r / count,
                    g: g / count,
                    b: b / count
                });
            }
        }
        
        // Compare with original at same positions
        let similarity = 0;
        for (let i = 0; i < downscaled.length; i++) {
            const ds = downscaled[i];
            
            // Compare with corresponding blocks in original
            const bx = i % scale;
            const by = Math.floor(i / scale);
            
            // Sample some points in the corresponding block
            let blockSimilarity = 0;
            const samples = Math.min(4, blockSize * blockSize);
            
            for (let s = 0; s < samples; s++) {
                const sx = Math.floor(Math.random() * blockSize);
                const sy = Math.floor(Math.random() * blockSize);
                const px = bx * blockSize + sx;
                const py = by * blockSize + sy;
                const idx = py * resolution + px;
                
                if (idx < pixelData.length) {
                    const diff = Math.abs(ds.r - pixelData[idx].r) +
                               Math.abs(ds.g - pixelData[idx].g) +
                               Math.abs(ds.b - pixelData[idx].b);
                    blockSimilarity += 1 - (diff / 3);
                }
            }
            
            similarity += blockSimilarity / samples;
        }
        
        return similarity / downscaled.length;
    }

    calculateRecursionDepth(viewport) {
        // Estimate recursion depth based on viewport size
        const baseArea = 3.0 * 3.0; // Initial viewport area
        const currentArea = viewport.width * viewport.height;
        
        return Math.log2(baseArea / currentArea);
    }

    calculateFractalDimension(pixelData) {
        // Approximate fractal dimension using box-counting
        const resolutions = [64, 32, 16, 8];
        const counts = [];
        
        for (const res of resolutions) {
            const count = this.boxCount(pixelData, res);
            counts.push(count);
        }
        
        // Linear regression on log-log plot
        const logs = counts.map((c, i) => ({
            x: Math.log(1 / resolutions[i]),
            y: Math.log(c)
        }));
        
        let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
        for (const log of logs) {
            sumX += log.x;
            sumY += log.y;
            sumXY += log.x * log.y;
            sumX2 += log.x * log.x;
        }
        
        const n = logs.length;
        const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
        
        return Math.min(2, Math.max(1, slope));
    }

    boxCount(pixelData, gridSize) {
        const resolution = Math.sqrt(pixelData.length);
        const cellSize = Math.floor(resolution / gridSize);
        
        let occupiedBoxes = 0;
        
        for (let gy = 0; gy < gridSize; gy++) {
            for (let gx = 0; gx < gridSize; gx++) {
                let occupied = false;
                
                // Check if any pixel in this grid cell is non-black
                for (let y = 0; y < cellSize && !occupied; y++) {
                    for (let x = 0; x < cellSize && !occupied; x++) {
                        const px = gx * cellSize + x;
                        const py = gy * cellSize + y;
                        const idx = py * resolution + px;
                        
                        if (idx < pixelData.length) {
                            const pixel = pixelData[idx];
                            if (pixel.r > 0.1 || pixel.g > 0.1 || pixel.b > 0.1) {
                                occupied = true;
                            }
                        }
                    }
                }
                
                if (occupied) occupiedBoxes++;
            }
        }
        
        return occupiedBoxes;
    }

    calculateLacunarity(pixelData) {
        // Lacunarity measures texture heterogeneity
        const gridSizes = [32, 16, 8];
        const massMoments = [];
        
        for (const gridSize of gridSizes) {
            const masses = this.calculateMasses(pixelData, gridSize);
            const moment = this.calculateMassMoment(masses);
            massMoments.push(moment);
        }
        
        // Calculate lacunarity from moments
        if (massMoments.length < 2) return 0.5;
        
        const lacunarity = massMoments.reduce((sum, moment, i) => {
            return sum + (moment / massMoments[0]) * (i + 1);
        }, 0) / massMoments.length;
        
        return Math.min(1, lacunarity);
    }

    calculateMasses(pixelData, gridSize) {
        const resolution = Math.sqrt(pixelData.length);
        const cellSize = Math.floor(resolution / gridSize);
        const masses = [];
        
        for (let gy = 0; gy < gridSize; gy++) {
            for (let gx = 0; gx < gridSize; gx++) {
                let mass = 0;
                
                for (let y = 0; y < cellSize; y++) {
                    for (let x = 0; x < cellSize; x++) {
                        const px = gx * cellSize + x;
                        const py = gy * cellSize + y;
                        const idx = py * resolution + px;
                        
                        if (idx < pixelData.length) {
                            const pixel = pixelData[idx];
                            mass += (pixel.r + pixel.g + pixel.b) / 3;
                        }
                    }
                }
                
                masses.push(mass);
            }
        }
        
        return masses;
    }

    calculateMassMoment(masses) {
        const n = masses.length;
        const mean = masses.reduce((a, b) => a + b, 0) / n;
        const variance = masses.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
        
        return variance / (mean * mean);
    }

    compressPixelData(pixelData) {
        // Simple compression by reducing precision and removing alpha
        const compressed = [];
        
        for (const pixel of pixelData) {
            compressed.push(
                Math.round(pixel.r * 255),
                Math.round(pixel.g * 255),
                Math.round(pixel.b * 255)
            );
        }
        
        return compressed;
    }

    updateLayers(pattern, timestamp) {
        // Update or create layers based on pattern
        const existingLayer = this.state.activeLayers.find(l => 
            l.metadata.lastRendered > timestamp - 1000
        );
        
        if (!existingLayer) {
            // Create new layer
            const newLayer = {
                id: `layer_${timestamp}`,
                patternId: pattern.id,
                opacity: 1.0,
                blendMode: 'normal',
                transform: {
                    translate: { x: 0, y: 0 },
                    scale: 1.0,
                    rotate: 0
                },
                metadata: {
                    created: timestamp,
                    lastUpdated: timestamp,
                    renderCount: 1
                }
            };
            
            this.state.activeLayers.push(newLayer);
            
            // Limit number of layers
            if (this.state.activeLayers.length > 10) {
                this.state.activeLayers.shift();
            }
        } else {
            // Update existing layer
            existingLayer.patternId = pattern.id;
            existingLayer.metadata.lastUpdated = timestamp;
            existingLayer.metadata.renderCount++;
        }
    }

    cachePattern(pattern) {
        const key = `pattern_${pattern.properties.complexity.toFixed(2)}_${pattern.properties.harmony.toFixed(2)}`;
        this.state.patternCache.set(key, {
            pattern,
            cachedAt: Date.now(),
            accessCount: 0
        });
        
        // Limit cache size
        if (this.state.patternCache.size > 50) {
            const oldestKey = Array.from(this.state.patternCache.entries())
                .sort((a, b) => a[1].cachedAt - b[1].cachedAt)[0][0];
            this.state.patternCache.delete(oldestKey);
        }
    }

    getDiagnostics() {
        return {
            state: {
                activeLayers: this.state.activeLayers.length,
                patternCacheSize: this.state.patternCache.size,
                iterationCount: this.state.iterationCount,
                baseFractal: this.state.baseFractal.type
            },
            performance: {
                averageRenderTime: this.calculateAverageRenderTime(),
                cacheHitRate: this.calculateCacheHitRate(),
                layerEfficiency: this.calculateLayerEfficiency()
            },
            capabilities: {
                fractalTypes: Object.keys(this.fractalTypes),
                colorSchemes: Object.keys(this.colorGenerators),
                detailEnhancers: Object.keys(this.detailEnhancers)
            }
        };
    }

    calculateAverageRenderTime() {
        if (this.state.iterationCount === 0) return 0;
        
        // This would track actual render times in production
        return 100; // Estimated ms
    }

    calculateCacheHitRate() {
        if (this.state.patternCache.size === 0) return 0;
        
        const totalAccesses = Array.from(this.state.patternCache.values())
            .reduce((sum, item) => sum + item.accessCount, 0);
        
        return totalAccesses / (this.state.patternCache.size * 10); // Normalized
    }

    calculateLayerEfficiency() {
        if (this.state.activeLayers.length === 0) return 1;
        
        const activeCount = this.state.activeLayers.filter(l => 
            l.metadata.lastUpdated > Date.now() - 5000
        ).length;
        
        return activeCount / this.state.activeLayers.length;
    }

    reset() {
        this.state = {
            baseFractal: null,
            activeLayers: [],
            detailQueue: [],
            zoomStack: [],
            transformHistory: [],
            colorSchemes: new Map(),
            patternCache: new Map(),
            iterationCount: 0
        };
        
        this.initializeBaseFractal();
    }
}

export default FractalRenderer;