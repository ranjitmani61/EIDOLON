/**
 * EIDOLON Neural Activation Display
 * Version: 3.5.1
 * 
 * Real-time visualization of neural activation patterns, cognitive load,
 * and biometric states with WebGL/WebGPU acceleration and EEG integration
 */

import * as THREE from 'three';
import { GPUComputationRenderer } from 'three/examples/jsm/misc/GPUComputationRenderer';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass';
import { FilmPass } from 'three/examples/jsm/postprocessing/FilmPass';
import { GlitchPass } from 'three/examples/jsm/postprocessing/GlitchPass';
import { WaterPass } from 'three/examples/jsm/postprocessing/WaterPass';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader';
import { GUI } from 'dat.gui';
import Stats from 'stats.js';

class NeuralActivationDisplay {
  constructor(config = {}) {
    this.config = {
      // Rendering
      renderer: 'webgl', // 'webgl', 'webgpu', 'canvas'
      quality: 'high', // 'low', 'medium', 'high', 'ultra'
      resolution: { width: 1920, height: 1080 },
      antialias: true,
      pixelRatio: window.devicePixelRatio,
      
      // Visualization modes
      mode: 'brain', // 'brain', 'network', 'particle', 'topographic', 'abstract'
      view: '3d', // '3d', '2d', 'vr', 'ar'
      projection: 'perspective', // 'perspective', 'orthographic'
      
      // Neural data
      dataSource: 'simulated', // 'simulated', 'eeg', 'biometric', 'hybrid'
      sampleRate: 256, // Hz
      channelCount: 64,
      frequencyBands: ['delta', 'theta', 'alpha', 'beta', 'gamma'],
      
      // Brain visualization
      brain: {
        show: true,
        transparency: 0.3,
        wireframe: false,
        regions: {
          prefrontal: { color: '#FF6B6B', intensity: 0 },
          motor: { color: '#4ECDC4', intensity: 0 },
          sensory: { color: '#FFE66D', intensity: 0 },
          occipital: { color: '#6B48FF', intensity: 0 },
          temporal: { color: '#FF8E53', intensity: 0 }
        },
        activityMapping: 'power', // 'power', 'coherence', 'connectivity'
        threshold: 0.1
      },
      
      // Network visualization
      network: {
        show: false,
        nodes: 100,
        connections: 500,
        layout: 'force', // 'force', 'circular', 'grid', 'random'
        nodeSize: 10,
        connectionWidth: 2,
        animated: true
      },
      
      // Particle system
      particles: {
        show: true,
        count: 10000,
        size: 2,
        speed: 1.0,
        turbulence: 0.5,
        colorGradient: [
          '#000000', // Low activation
          '#0011FF', // Delta
          '#00CCFF', // Theta
          '#00FF88', // Alpha
          '#FFFF00', // Beta
          '#FF0000'  // Gamma
        ]
      },
      
      // Topographic mapping
      topographic: {
        show: false,
        resolution: 256,
        interpolation: 'cubic',
        contourLines: true,
        heatmap: true,
        electrodePositions: '10-20' // '10-20', '10-10', '10-5'
      },
      
      // Post-processing
      postprocessing: {
        bloom: true,
        bloomStrength: 0.5,
        bloomRadius: 0.5,
        bloomThreshold: 0.5,
        film: false,
        glitch: false,
        water: false,
        fxaa: true
      },
      
      // Interaction
      interactive: true,
      autoRotate: true,
      rotationSpeed: 0.2,
      zoom: true,
      pan: true,
      
      // Performance
      maxFPS: 60,
      adaptiveQuality: true,
      memoryLimit: 1024 * 1024 * 512, // 512MB
      
      // Data streaming
      streaming: true,
      bufferSize: 1000,
      updateRate: 30, // Hz
      smoothing: 0.3,
      
      ...config
    };
    
    // State
    this.state = {
      initialized: false,
      rendering: false,
      streaming: false,
      currentData: null,
      previousData: null,
      dataBuffer: [],
      activationLevels: new Map(),
      frequencyPower: new Map(),
      connectivityMatrix: null,
      focusRegion: null,
      cognitiveLoad: 0,
      attentionScore: 0,
      emotionalArousal: 0,
      lastUpdate: 0,
      frameCount: 0,
      performance: {
        fps: 0,
        renderTime: 0,
        memoryUsage: 0,
        drawCalls: 0
      }
    };
    
    // Three.js objects
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.composer = null;
    this.controls = null;
    
    // Visualization objects
    this.brainMesh = null;
    this.network = null;
    this.particleSystem = null;
    this.topographicMap = null;
    this.electrodes = [];
    
    // GPU computation
    this.gpuCompute = null;
    this.variableTexture = null;
    this.particlePositionVariable = null;
    this.particleVelocityVariable = null;
    
    // Data processing
    this.dataProcessor = null;
    this.eegDecoder = null;
    
    // UI
    this.gui = null;
    this.stats = null;
    this.canvas = null;
    
    // Event system
    this.events = new EventEmitter();
    
    // Initialize
    this.init();
  }
  
  /**
   * Initialize the display
   */
  async init() {
    console.log('[Eidolon Neural] Initializing Neural Activation Display...');
    
    try {
      // Create canvas
      this.createCanvas();
      
      // Initialize Three.js
      await this.initThreeJS();
      
      // Initialize GPU computation
      await this.initGPUComputation();
      
      // Create visualization objects
      await this.createVisualizations();
      
      // Initialize data processor
      await this.initDataProcessor();
      
      // Setup post-processing
      this.setupPostProcessing();
      
      // Setup UI
      if (this.config.interactive) {
        this.setupUI();
      }
      
      // Setup event listeners
      this.setupEventListeners();
      
      // Start render loop
      this.startRenderLoop();
      
      // Start data streaming
      if (this.config.streaming) {
        this.startStreaming();
      }
      
      this.state.initialized = true;
      console.log('[Eidolon Neural] Display initialized successfully');
      this.events.emit('initialized');
      
    } catch (error) {
      console.error('[Eidolon Neural] Initialization failed:', error);
      this.events.emit('error', { type: 'initialization', error: error.message });
      throw error;
    }
  }
  
  /**
   * Create canvas element
   */
  createCanvas() {
    const container = document.getElementById(this.config.container) || document.body;
    
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'eidolon-neural-canvas';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.position = 'absolute';
    this.canvas.style.top = '0';
    this.canvas.style.left = '0';
    this.canvas.style.zIndex = '1000';
    this.canvas.style.pointerEvents = 'auto';
    
    container.appendChild(this.canvas);
  }
  
  /**
   * Initialize Three.js
   */
  async initThreeJS() {
    console.log('[Eidolon Neural] Initializing Three.js...');
    
    // Create scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000011);
    
    // Create camera
    const aspect = this.canvas.clientWidth / this.canvas.clientHeight;
    
    if (this.config.projection === 'orthographic') {
      const frustumSize = 1000;
      this.camera = new THREE.OrthographicCamera(
        frustumSize * aspect / -2,
        frustumSize * aspect / 2,
        frustumSize / 2,
        frustumSize / -2,
        1,
        10000
      );
    } else {
      this.camera = new THREE.PerspectiveCamera(75, aspect, 0.1, 10000);
    }
    
    this.camera.position.set(0, 0, 500);
    
    // Create renderer
    const rendererConfig = {
      canvas: this.canvas,
      antialias: this.config.antialias,
      alpha: true,
      powerPreference: 'high-performance'
    };
    
    if (this.config.renderer === 'webgpu' && navigator.gpu) {
      // WebGPU renderer (experimental)
      this.renderer = new THREE.WebGPURenderer(rendererConfig);
    } else {
      // WebGL renderer
      this.renderer = new THREE.WebGLRenderer(rendererConfig);
    }
    
    this.renderer.setPixelRatio(this.config.pixelRatio);
    this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    
    // Add lighting
    this.setupLighting();
    
    // Add grid helper
    const gridHelper = new THREE.GridHelper(1000, 100, 0x444444, 0x222222);
    gridHelper.position.y = -200;
    this.scene.add(gridHelper);
    
    // Add axes helper
    const axesHelper = new THREE.AxesHelper(300);
    this.scene.add(axesHelper);
    
    console.log('[Eidolon Neural] Three.js initialized');
  }
  
  /**
   * Setup lighting
   */
  setupLighting() {
    // Ambient light
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.2);
    this.scene.add(ambientLight);
    
    // Directional light
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(1, 1, 1);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    this.scene.add(directionalLight);
    
    // Hemisphere light
    const hemisphereLight = new THREE.HemisphereLight(0x4488ff, 0x002244, 0.3);
    this.scene.add(hemisphereLight);
    
    // Point lights for brain illumination
    const brainLight1 = new THREE.PointLight(0xff4466, 0.5, 500);
    brainLight1.position.set(200, 100, 200);
    this.scene.add(brainLight1);
    
    const brainLight2 = new THREE.PointLight(0x4466ff, 0.5, 500);
    brainLight2.position.set(-200, 100, -200);
    this.scene.add(brainLight2);
  }
  
  /**
   * Initialize GPU computation for particle system
   */
  async initGPUComputation() {
    if (!this.config.particles.show || !GPUComputationRenderer) {
      return;
    }
    
    console.log('[Eidolon Neural] Initializing GPU computation...');
    
    const size = Math.ceil(Math.sqrt(this.config.particles.count));
    this.gpuCompute = new GPUComputationRenderer(size, size, this.renderer);
    
    // Create position texture
    const positionTexture = this.gpuCompute.createTexture();
    this.fillPositionTexture(positionTexture);
    
    // Create velocity texture
    const velocityTexture = this.gpuCompute.createTexture();
    this.fillVelocityTexture(velocityTexture);
    
    // Create variables
    this.particlePositionVariable = this.gpuCompute.addVariable(
      'texturePosition',
      this.getPositionShader(),
      positionTexture
    );
    
    this.particleVelocityVariable = this.gpuCompute.addVariable(
      'textureVelocity',
      this.getVelocityShader(),
      velocityTexture
    );
    
    this.gpuCompute.setVariableDependencies(this.particlePositionVariable, [
      this.particlePositionVariable,
      this.particleVelocityVariable
    ]);
    
    this.gpuCompute.setVariableDependencies(this.particleVelocityVariable, [
      this.particlePositionVariable,
      this.particleVelocityVariable
    ]);
    
    // Initialize computation
    const error = this.gpuCompute.init();
    if (error !== null) {
      console.error('[Eidolon Neural] GPU computation error:', error);
    }
  }
  
  /**
   * Fill position texture with initial particle positions
   */
  fillPositionTexture(texture) {
    const size = texture.image.width;
    const data = texture.image.data;
    
    for (let i = 0; i < data.length; i += 4) {
      // Random positions within a sphere
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const radius = Math.random() * 200;
      
      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.sin(phi) * Math.sin(theta);
      const z = radius * Math.cos(phi);
      
      // Store position in texture (RGBA)
      data[i] = x;     // R
      data[i + 1] = y; // G
      data[i + 2] = z; // B
      data[i + 3] = 1; // A
    }
  }
  
  /**
   * Fill velocity texture with initial particle velocities
   */
  fillVelocityTexture(texture) {
    const data = texture.image.data;
    
    for (let i = 0; i < data.length; i += 4) {
      // Random velocities
      data[i] = (Math.random() - 0.5) * 0.1;     // Vx
      data[i + 1] = (Math.random() - 0.5) * 0.1; // Vy
      data[i + 2] = (Math.random() - 0.5) * 0.1; // Vz
      data[i + 3] = 1;                           // Activation
    }
  }
  
  /**
   * Get position shader for GPU computation
   */
  getPositionShader() {
    return `
      uniform float time;
      uniform sampler2D texturePosition;
      uniform sampler2D textureVelocity;
      
      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        
        vec4 position = texture2D(texturePosition, uv);
        vec4 velocity = texture2D(textureVelocity, uv);
        
        // Update position based on velocity
        position.xyz += velocity.xyz;
        
        // Boundary conditions (sphere)
        float radius = length(position.xyz);
        if (radius > 200.0) {
          position.xyz = normalize(position.xyz) * 200.0;
          velocity.xyz = -velocity.xyz * 0.5;
        }
        
        gl_FragColor = position;
      }
    `;
  }
  
  /**
   * Get velocity shader for GPU computation
   */
  getVelocityShader() {
    return `
      uniform float time;
      uniform sampler2D texturePosition;
      uniform sampler2D textureVelocity;
      uniform vec3 attractorPosition;
      uniform float attractorStrength;
      uniform float turbulence;
      
      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        
        vec4 position = texture2D(texturePosition, uv);
        vec4 velocity = texture2D(textureVelocity, uv);
        
        // Attractor force
        vec3 toAttractor = attractorPosition - position.xyz;
        float distance = length(toAttractor);
        vec3 attractorForce = normalize(toAttractor) * attractorStrength / (distance * distance + 1.0);
        
        // Turbulence
        vec3 turb = vec3(
          sin(time + position.y * 0.01) * turbulence,
          cos(time + position.z * 0.01) * turbulence,
          sin(time + position.x * 0.01) * turbulence
        );
        
        // Damping
        velocity.xyz *= 0.99;
        
        // Update velocity
        velocity.xyz += attractorForce + turb;
        
        gl_FragColor = velocity;
      }
    `;
  }
  
  /**
   * Create visualization objects
   */
  async createVisualizations() {
    console.log('[Eidolon Neural] Creating visualizations...');
    
    // Create brain mesh
    if (this.config.brain.show) {
      await this.createBrainMesh();
    }
    
    // Create network visualization
    if (this.config.network.show) {
      await this.createNetworkVisualization();
    }
    
    // Create particle system
    if (this.config.particles.show) {
      await this.createParticleSystem();
    }
    
    // Create topographic map
    if (this.config.topographic.show) {
      await this.createTopographicMap();
    }
    
    // Create EEG electrodes
    if (this.config.dataSource === 'eeg' || this.config.dataSource === 'hybrid') {
      await this.createElectrodes();
    }
  }
  
  /**
   * Create 3D brain mesh
   */
  async createBrainMesh() {
    console.log('[Eidolon Neural] Creating brain mesh...');
    
    try {
      // Load brain model (in production, this would be a proper 3D model)
      // For now, create a simplified brain from spheres
      this.createSimplifiedBrain();
      
      // Alternative: Load STL or GLTF brain model
      // await this.loadBrainModel();
      
    } catch (error) {
      console.warn('[Eidolon Neural] Could not create brain mesh, using fallback:', error);
      this.createSimplifiedBrain();
    }
  }
  
  /**
   * Create simplified brain from spheres
   */
  createSimplifiedBrain() {
    // Create brain hemispheres
    const brainGroup = new THREE.Group();
    
    // Left hemisphere
    const leftHemisphere = this.createBrainHemisphere(-80, 0x4466ff);
    brainGroup.add(leftHemisphere);
    
    // Right hemisphere
    const rightHemisphere = this.createBrainHemisphere(80, 0xff6644);
    brainGroup.add(rightHemisphere);
    
    // Cerebellum
    const cerebellumGeometry = new THREE.SphereGeometry(40, 32, 16);
    const cerebellumMaterial = new THREE.MeshPhongMaterial({
      color: 0x44ff66,
      transparent: true,
      opacity: this.config.brain.transparency,
      wireframe: this.config.brain.wireframe
    });
    
    const cerebellum = new THREE.Mesh(cerebellumGeometry, cerebellumMaterial);
    cerebellum.position.set(0, -80, -50);
    brainGroup.add(cerebellum);
    
    // Brain stem
    const brainStemGeometry = new THREE.CylinderGeometry(10, 5, 60, 16);
    const brainStemMaterial = new THREE.MeshPhongMaterial({
      color: 0x8844ff,
      transparent: true,
      opacity: this.config.brain.transparency
    });
    
    const brainStem = new THREE.Mesh(brainStemGeometry, brainStemMaterial);
    brainStem.position.set(0, -140, 0);
    brainGroup.rotation.x = Math.PI / 6;
    brainGroup.add(brainStem);
    
    this.brainMesh = brainGroup;
    this.scene.add(this.brainMesh);
    
    // Store region references
    this.brainRegions = {
      left: leftHemisphere,
      right: rightHemisphere,
      cerebellum: cerebellum,
      brainStem: brainStem
    };
  }
  
  /**
   * Create brain hemisphere
   */
  createBrainHemisphere(xOffset, color) {
    const geometry = new THREE.SphereGeometry(100, 64, 32, 0, Math.PI * 2, 0, Math.PI);
    
    // Create custom material for neural activity visualization
    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        activation: { value: 0 },
        baseColor: { value: new THREE.Color(color) },
        glowColor: { value: new THREE.Color(0xffffff) },
        glowIntensity: { value: 0 }
      },
      vertexShader: `
        uniform float time;
        uniform float activation;
        varying vec3 vNormal;
        varying vec3 vPosition;
        
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPosition = position;
          
          // Pulsing effect based on activation
          float pulse = sin(time * 2.0 + position.x * 0.1) * 0.05 * activation;
          vec3 displaced = position + normal * pulse;
          
          gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 baseColor;
        uniform vec3 glowColor;
        uniform float glowIntensity;
        uniform float activation;
        varying vec3 vNormal;
        varying vec3 vPosition;
        
        void main() {
          // Base color with gradient
          vec3 color = baseColor;
          
          // Add glow based on activation
          vec3 glow = glowColor * glowIntensity * activation;
          
          // Rim lighting
          float rim = 1.0 - abs(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0)));
          rim = smoothstep(0.3, 1.0, rim);
          
          // Final color
          vec3 finalColor = mix(color, glow + color, rim * activation);
          
          gl_FragColor = vec4(finalColor, 0.3 + activation * 0.2);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      wireframe: this.config.brain.wireframe
    });
    
    const hemisphere = new THREE.Mesh(geometry, material);
    hemisphere.position.set(xOffset, 0, 0);
    
    return hemisphere;
  }
  
  /**
   * Create network visualization
   */
  async createNetworkVisualization() {
    console.log('[Eidolon Neural] Creating network visualization...');
    
    this.network = new THREE.Group();
    
    // Create nodes
    const nodes = [];
    for (let i = 0; i < this.config.network.nodes; i++) {
      const node = this.createNetworkNode(i);
      nodes.push(node);
      this.network.add(node);
    }
    
    // Create connections
    for (let i = 0; i < this.config.network.connections; i++) {
      const source = Math.floor(Math.random() * nodes.length);
      let target = Math.floor(Math.random() * nodes.length);
      
      while (target === source) {
        target = Math.floor(Math.random() * nodes.length);
      }
      
      const connection = this.createNetworkConnection(nodes[source], nodes[target]);
      this.network.add(connection);
    }
    
    this.scene.add(this.network);
  }
  
  /**
   * Create network node
   */
  createNetworkNode(id) {
    const geometry = new THREE.SphereGeometry(this.config.network.nodeSize, 16, 16);
    const material = new THREE.MeshPhongMaterial({
      color: new THREE.Color().setHSL(id / this.config.network.nodes, 0.8, 0.5),
      emissive: new THREE.Color().setHSL(id / this.config.network.nodes, 0.8, 0.2),
      transparent: true,
      opacity: 0.8
    });
    
    const node = new THREE.Mesh(geometry, material);
    
    // Random position in sphere
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const radius = 150 + Math.random() * 100;
    
    node.position.set(
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.sin(phi) * Math.sin(theta),
      radius * Math.cos(phi)
    );
    
    node.userData = { id, activation: 0 };
    
    return node;
  }
  
  /**
   * Create network connection
   */
  createNetworkConnection(source, target) {
    const material = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.2,
      linewidth: this.config.network.connectionWidth
    });
    
    const geometry = new THREE.BufferGeometry().setFromPoints([
      source.position,
      target.position
    ]);
    
    return new THREE.Line(geometry, material);
  }
  
  /**
   * Create particle system
   */
  async createParticleSystem() {
    console.log('[Eidolon Neural] Creating particle system...');
    
    if (this.gpuCompute) {
      // GPU-based particle system
      await this.createGPUParticleSystem();
    } else {
      // CPU-based particle system (fallback)
      this.createCPUParticleSystem();
    }
  }
  
  /**
   * Create GPU-based particle system
   */
  async createGPUParticleSystem() {
    const size = Math.ceil(Math.sqrt(this.config.particles.count));
    
    // Create geometry
    const geometry = new THREE.BufferGeometry();
    
    const positions = new Float32Array(size * size * 3);
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = (Math.random() - 0.5) * 400;
      positions[i + 1] = (Math.random() - 0.5) * 400;
      positions[i + 2] = (Math.random() - 0.5) * 400;
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    
    // Create material
    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        texturePosition: { value: null },
        pointSize: { value: this.config.particles.size },
        colorGradient: { value: this.createColorGradientTexture() }
      },
      vertexShader: `
        uniform float time;
        uniform float pointSize;
        uniform sampler2D texturePosition;
        attribute float activation;
        varying float vActivation;
        
        void main() {
          vec2 uv = vec2(
            float(gl_VertexID % ${size}u) / float(${size}),
            float(gl_VertexID / ${size}u) / float(${size})
          );
          
          vec4 positionInfo = texture2D(texturePosition, uv);
          vec3 pos = positionInfo.xyz;
          
          vActivation = activation;
          
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = pointSize * (1.0 + activation * 2.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D colorGradient;
        varying float vActivation;
        
        void main() {
          vec4 color = texture2D(colorGradient, vec2(vActivation, 0.5));
          gl_FragColor = color;
          
          // Circular points
          vec2 coord = gl_PointCoord - vec2(0.5);
          if (length(coord) > 0.5) {
            discard;
          }
        }
      `,
      transparent: true,
      depthWrite: false
    });
    
    this.particleSystem = new THREE.Points(geometry, material);
    this.scene.add(this.particleSystem);
  }
  
  /**
   * Create color gradient texture
   */
  createColorGradientTexture() {
    const colors = this.config.particles.colorGradient;
    const size = 256;
    
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = 1;
    
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, size, 0);
    
    colors.forEach((color, index) => {
      gradient.addColorStop(index / (colors.length - 1), color);
    });
    
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, 1);
    
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    
    return texture;
  }
  
  /**
   * Create CPU-based particle system (fallback)
   */
  createCPUParticleSystem() {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(this.config.particles.count * 3);
    const colors = new Float32Array(this.config.particles.count * 3);
    
    for (let i = 0; i < this.config.particles.count; i++) {
      const i3 = i * 3;
      
      // Random position in sphere
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const radius = Math.random() * 200;
      
      positions[i3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i3 + 2] = radius * Math.cos(phi);
      
      // Random color
      const hue = Math.random();
      const color = new THREE.Color().setHSL(hue, 0.8, 0.5);
      
      colors[i3] = color.r;
      colors[i3 + 1] = color.g;
      colors[i3 + 2] = color.b;
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    
    const material = new THREE.PointsMaterial({
      size: this.config.particles.size,
      vertexColors: true,
      transparent: true,
      opacity: 0.6
    });
    
    this.particleSystem = new THREE.Points(geometry, material);
    this.scene.add(this.particleSystem);
  }
  
  /**
   * Create topographic map
   */
  async createTopographicMap() {
    console.log('[Eidolon Neural] Creating topographic map...');
    
    // Create plane with displacement
    const geometry = new THREE.PlaneGeometry(400, 400, 
      this.config.topographic.resolution, 
      this.config.topographic.resolution
    );
    
    const material = new THREE.MeshPhongMaterial({
      color: 0x2244aa,
      wireframe: this.config.topographic.contourLines,
      transparent: true,
      opacity: 0.7
    });
    
    this.topographicMap = new THREE.Mesh(geometry, material);
    this.topographicMap.rotation.x = -Math.PI / 2;
    this.topographicMap.position.y = -250;
    
    this.scene.add(this.topographicMap);
  }
  
  /**
   * Create EEG electrodes
   */
  async createElectrodes() {
    console.log('[Eidolon Neural] Creating EEG electrodes...');
    
    const positions = this.getElectrodePositions(this.config.topographic.electrodePositions);
    
    positions.forEach((pos, index) => {
      const electrode = this.createElectrode(pos, index);
      this.electrodes.push(electrode);
      this.scene.add(electrode);
    });
  }
  
  /**
   * Get standard electrode positions
   */
  getElectrodePositions(system) {
    const positions = [];
    
    switch (system) {
      case '10-20':
        // 21 electrodes in 10-20 system
        positions.push({ x: 0, y: 100, z: 0, name: 'Cz' });
        positions.push({ x: 0, y: 70, z: 70, name: 'Fz' });
        positions.push({ x: 0, y: 70, z: -70, name: 'Pz' });
        positions.push({ x: -70, y: 70, z: 0, name: 'C3' });
        positions.push({ x: 70, y: 70, z: 0, name: 'C4' });
        positions.push({ x: -100, y: 50, z: 50, name: 'F3' });
        positions.push({ x: 100, y: 50, z: 50, name: 'F4' });
        positions.push({ x: -100, y: 50, z: -50, name: 'P3' });
        positions.push({ x: 100, y: 50, z: -50, name: 'P4' });
        positions.push({ x: -120, y: 30, z: 80, name: 'F7' });
        positions.push({ x: 120, y: 30, z: 80, name: 'F8' });
        positions.push({ x: -120, y: 30, z: -80, name: 'P7' });
        positions.push({ x: 120, y: 30, z: -80, name: 'P8' });
        positions.push({ x: -80, y: 0, z: 120, name: 'Fp1' });
        positions.push({ x: 80, y: 0, z: 120, name: 'Fp2' });
        positions.push({ x: -80, y: 0, z: -120, name: 'O1' });
        positions.push({ x: 80, y: 0, z: -120, name: 'O2' });
        positions.push({ x: -150, y: -20, z: 30, name: 'T3' });
        positions.push({ x: 150, y: -20, z: 30, name: 'T4' });
        positions.push({ x: -150, y: -20, z: -30, name: 'T5' });
        positions.push({ x: 150, y: -20, z: -30, name: 'T6' });
        break;
        
      default:
        // Default to simple sphere distribution
        for (let i = 0; i < this.config.channelCount; i++) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const radius = 120;
          
          positions.push({
            x: radius * Math.sin(phi) * Math.cos(theta),
            y: radius * Math.sin(phi) * Math.sin(theta),
            z: radius * Math.cos(phi),
            name: `E${i}`
          });
        }
    }
    
    return positions;
  }
  
  /**
   * Create single electrode
   */
  createElectrode(position, id) {
    const geometry = new THREE.SphereGeometry(3, 16, 16);
    const material = new THREE.MeshPhongMaterial({
      color: 0xffffff,
      emissive: 0x444444,
      transparent: true,
      opacity: 0.8
    });
    
    const electrode = new THREE.Mesh(geometry, material);
    electrode.position.set(position.x, position.y, position.z);
    
    electrode.userData = {
      id,
      name: position.name || `E${id}`,
      activation: 0,
      frequencyPower: new Map()
    };
    
    return electrode;
  }
  
  /**
   * Initialize data processor
   */
  async initDataProcessor() {
    console.log('[Eidolon Neural] Initializing data processor...');
    
    // Create data processor based on source
    switch (this.config.dataSource) {
      case 'eeg':
        this.dataProcessor = new EEGProcessor(this.config);
        break;
      case 'biometric':
        this.dataProcessor = new BiometricProcessor(this.config);
        break;
      case 'hybrid':
        this.dataProcessor = new HybridProcessor(this.config);
        break;
      default:
        this.dataProcessor = new SimulatedProcessor(this.config);
    }
    
    await this.dataProcessor.initialize();
    
    // Set up data handlers
    this.dataProcessor.on('data', (data) => {
      this.handleNewData(data);
    });
    
    this.dataProcessor.on('frequency', (frequencyData) => {
      this.updateFrequencyData(frequencyData);
    });
    
    this.dataProcessor.on('connectivity', (connectivityData) => {
      this.updateConnectivityData(connectivityData);
    });
    
    console.log('[Eidolon Neural] Data processor initialized');
  }
  
  /**
   * Setup post-processing effects
   */
  setupPostProcessing() {
    if (!this.config.postprocessing || !EffectComposer) {
      return;
    }
    
    console.log('[Eidolon Neural] Setting up post-processing...');
    
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    
    // Add post-processing passes
    if (this.config.postprocessing.bloom) {
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(this.canvas.width, this.canvas.height),
        this.config.postprocessing.bloomStrength,
        this.config.postprocessing.bloomRadius,
        this.config.postprocessing.bloomThreshold
      );
      this.composer.addPass(bloomPass);
    }
    
    if (this.config.postprocessing.film) {
      const filmPass = new FilmPass(0.35, 0.025, 648, false);
      this.composer.addPass(filmPass);
    }
    
    if (this.config.postprocessing.glitch) {
      const glitchPass = new GlitchPass();
      this.composer.addPass(glitchPass);
    }
    
    if (this.config.postprocessing.water) {
      const waterPass = new WaterPass();
      this.composer.addPass(waterPass);
    }
    
    if (this.config.postprocessing.fxaa) {
      const fxaaPass = new ShaderPass(FXAAShader);
      const pixelRatio = this.renderer.getPixelRatio();
      fxaaPass.material.uniforms['resolution'].value.x = 1 / (this.canvas.width * pixelRatio);
      fxaaPass.material.uniforms['resolution'].value.y = 1 / (this.canvas.height * pixelRatio);
      this.composer.addPass(fxaaPass);
    }
    
    console.log('[Eidolon Neural] Post-processing setup complete');
  }
  
  /**
   * Setup UI controls
   */
  setupUI() {
    console.log('[Eidolon Neural] Setting up UI...');
    
    // Create stats panel
    this.stats = new Stats();
    this.stats.showPanel(0); // 0: fps, 1: ms, 2: mb
    document.body.appendChild(this.stats.dom);
    
    // Create GUI
    this.gui = new GUI({ autoPlace: false });
    const guiContainer = document.createElement('div');
    guiContainer.id = 'eidolon-neural-gui';
    guiContainer.style.position = 'absolute';
    guiContainer.style.top = '10px';
    guiContainer.style.right = '10px';
    document.body.appendChild(guiContainer);
    this.gui.domElement.style.position = 'relative';
    guiContainer.appendChild(this.gui.domElement);
    
    // Add controls
    this.addGUIControls();
    
    // Add info panel
    this.createInfoPanel();
  }
  
  /**
   * Add GUI controls
   */
  addGUIControls() {
    // Visualization mode
    const modeFolder = this.gui.addFolder('Visualization Mode');
    modeFolder.add(this.config, 'mode', ['brain', 'network', 'particle', 'topographic', 'abstract']);
    modeFolder.add(this.config, 'view', ['3d', '2d', 'vr']);
    modeFolder.open();
    
    // Brain settings
    const brainFolder = this.gui.addFolder('Brain Visualization');
    brainFolder.add(this.config.brain, 'show');
    brainFolder.add(this.config.brain, 'transparency', 0, 1);
    brainFolder.add(this.config.brain, 'wireframe');
    brainFolder.add(this.config.brain, 'threshold', 0, 1);
    
    // Particle settings
    const particleFolder = this.gui.addFolder('Particle System');
    particleFolder.add(this.config.particles, 'show');
    particleFolder.add(this.config.particles, 'count', 100, 100000).step(100);
    particleFolder.add(this.config.particles, 'size', 0.1, 10);
    particleFolder.add(this.config.particles, 'speed', 0, 5);
    particleFolder.add(this.config.particles, 'turbulence', 0, 2);
    
    // Post-processing
    const postFolder = this.gui.addFolder('Post-processing');
    postFolder.add(this.config.postprocessing, 'bloom');
    postFolder.add(this.config.postprocessing, 'bloomStrength', 0, 2);
    postFolder.add(this.config.postprocessing, 'bloomRadius', 0, 1);
    postFolder.add(this.config.postprocessing, 'bloomThreshold', 0, 1);
    postFolder.add(this.config.postprocessing, 'fxaa');
    
    // Interaction
    const interactionFolder = this.gui.addFolder('Interaction');
    interactionFolder.add(this.config, 'autoRotate');
    interactionFolder.add(this.config, 'rotationSpeed', 0, 2);
    
    // Performance
    const perfFolder = this.gui.addFolder('Performance');
    perfFolder.add(this.config, 'quality', ['low', 'medium', 'high', 'ultra']);
    perfFolder.add(this.config, 'maxFPS', 30, 120).step(1);
    perfFolder.add(this.config, 'adaptiveQuality');
    
    // Add event listeners for GUI changes
    this.gui.onChange((event) => {
      this.handleGUICChange(event);
    });
  }
  
  /**
   * Create info panel
   */
  createInfoPanel() {
    const infoPanel = document.createElement('div');
    infoPanel.id = 'eidolon-neural-info';
    infoPanel.style.cssText = `
      position: absolute;
      bottom: 10px;
      left: 10px;
      background: rgba(0, 0, 0, 0.7);
      color: white;
      padding: 10px;
      border-radius: 5px;
      font-family: monospace;
      font-size: 12px;
      max-width: 300px;
      z-index: 1001;
    `;
    
    infoPanel.innerHTML = `
      <div><strong>EIDOLON Neural Activation</strong></div>
      <div id="neural-fps">FPS: 0</div>
      <div id="neural-load">Cognitive Load: 0.00</div>
      <div id="neural-attention">Attention: 0.00</div>
      <div id="neural-focus">Focus Region: None</div>
      <div id="neural-memory">Memory: 0 MB</div>
    `;
    
    document.body.appendChild(infoPanel);
    this.infoPanel = infoPanel;
  }
  
  /**
   * Setup event listeners
   */
  setupEventListeners() {
    // Window resize
    window.addEventListener('resize', () => {
      this.handleResize();
    });
    
    // Mouse events
    this.canvas.addEventListener('mousemove', (event) => {
      this.handleMouseMove(event);
    });
    
    this.canvas.addEventListener('click', (event) => {
      this.handleClick(event);
    });
    
    this.canvas.addEventListener('wheel', (event) => {
      this.handleWheel(event);
    });
    
    // Keyboard events
    window.addEventListener('keydown', (event) => {
      this.handleKeyDown(event);
    });
    
    // VR/AR events
    if (this.config.view === 'vr' || this.config.view === 'ar') {
      this.setupVREvents();
    }
  }
  
  /**
   * Handle GUI change
   */
  handleGUICChange(event) {
    // Update visualization based on GUI changes
    switch (event.property) {
      case 'mode':
        this.switchMode(this.config.mode);
        break;
      case 'quality':
        this.updateQuality(this.config.quality);
        break;
      case 'show':
        this.toggleVisualization(event.object, event.value);
        break;
    }
    
    this.events.emit('configChanged', { config: this.config });
  }
  
  /**
   * Switch visualization mode
   */
  switchMode(mode) {
    // Hide all visualizations
    if (this.brainMesh) this.brainMesh.visible = (mode === 'brain');
    if (this.network) this.network.visible = (mode === 'network');
    if (this.particleSystem) this.particleSystem.visible = (mode === 'particle');
    if (this.topographicMap) this.topographicMap.visible = (mode === 'topographic');
    
    // Update camera for different modes
    switch (mode) {
      case 'brain':
        this.camera.position.set(0, 0, 500);
        break;
      case 'network':
        this.camera.position.set(0, 300, 500);
        break;
      case 'particle':
        this.camera.position.set(0, 0, 300);
        break;
      case 'topographic':
        this.camera.position.set(0, 500, 0);
        this.camera.lookAt(0, 0, 0);
        break;
    }
  }
  
  /**
   * Update quality settings
   */
  updateQuality(quality) {
    switch (quality) {
      case 'low':
        this.renderer.setPixelRatio(1);
        if (this.particleSystem) {
          this.particleSystem.material.uniforms.pointSize.value = 1;
        }
        break;
      case 'medium':
        this.renderer.setPixelRatio(1.5);
        if (this.particleSystem) {
          this.particleSystem.material.uniforms.pointSize.value = 1.5;
        }
        break;
      case 'high':
        this.renderer.setPixelRatio(2);
        if (this.particleSystem) {
          this.particleSystem.material.uniforms.pointSize.value = 2;
        }
        break;
      case 'ultra':
        this.renderer.setPixelRatio(3);
        if (this.particleSystem) {
          this.particleSystem.material.uniforms.pointSize.value = 3;
        }
        break;
    }
  }
  
  /**
   * Toggle visualization
   */
  toggleVisualization(object, value) {
    if (object === this.config.brain) {
      if (this.brainMesh) this.brainMesh.visible = value;
    } else if (object === this.config.particles) {
      if (this.particleSystem) this.particleSystem.visible = value;
    } else if (object === this.config.network) {
      if (this.network) this.network.visible = value;
    } else if (object === this.config.topographic) {
      if (this.topographicMap) this.topographicMap.visible = value;
    }
  }
  
  /**
   * Start render loop
   */
  startRenderLoop() {
    console.log('[Eidolon Neural] Starting render loop...');
    
    const animate = () => {
      if (!this.state.rendering) return;
      
      if (this.stats) this.stats.begin();
      
      const startTime = performance.now();
      
      // Update time
      const time = performance.now() * 0.001;
      
      // Update animations
      this.updateAnimations(time);
      
      // Update data visualization
      this.updateDataVisualization();
      
      // Update post-processing
      this.updatePostProcessing(time);
      
      // Render scene
      if (this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      
      // Update info panel
      this.updateInfoPanel(time);
      
      // Calculate performance
      const endTime = performance.now();
      this.state.performance.renderTime = endTime - startTime;
      this.state.frameCount++;
      
      if (this.stats) this.stats.end();
      
      // Schedule next frame with FPS limit
      const targetFrameTime = 1000 / this.config.maxFPS;
      const actualFrameTime = endTime - startTime;
      const delay = Math.max(0, targetFrameTime - actualFrameTime);
      
      setTimeout(() => requestAnimationFrame(animate), delay);
    };
    
    this.state.rendering = true;
    requestAnimationFrame(animate);
  }
  
  /**
   * Update animations
   */
  updateAnimations(time) {
    // Auto-rotate if enabled
    if (this.config.autoRotate) {
      this.scene.rotation.y += 0.001 * this.config.rotationSpeed;
    }
    
    // Update brain pulsation
    if (this.brainMesh && this.brainMesh.material && this.brainMesh.material.uniforms) {
      this.brainMesh.material.uniforms.time.value = time;
    }
    
    // Update particle system
    if (this.particleSystem) {
      if (this.gpuCompute) {
        // GPU-based particles
        this.updateGPUParticles(time);
      } else {
        // CPU-based particles
        this.updateCPUParticles(time);
      }
    }
    
    // Update network visualization
    if (this.network && this.config.network.animated) {
      this.updateNetworkAnimation(time);
    }
    
    // Update electrode activity
    if (this.electrodes.length > 0) {
      this.updateElectrodeActivity(time);
    }
  }
  
  /**
   * Update GPU particles
   */
  updateGPUParticles(time) {
    if (!this.gpuCompute || !this.particleSystem) return;
    
    // Update GPU computation
    this.gpuCompute.compute();
    
    // Update particle system texture
    const positionVariable = this.gpuCompute.getCurrentRenderTarget(this.particlePositionVariable);
    this.particleSystem.material.uniforms.texturePosition.value = positionVariable.texture;
    this.particleSystem.material.uniforms.time.value = time;
    
    // Update uniforms
    const velocityVariable = this.gpuCompute.getCurrentRenderTarget(this.particleVelocityVariable);
    velocityVariable.material.uniforms.time.value = time;
    velocityVariable.material.uniforms.turbulence.value = this.config.particles.turbulence;
    
    // Set attractor position based on focus region
    if (this.state.focusRegion) {
      velocityVariable.material.uniforms.attractorPosition.value = 
        this.getRegionPosition(this.state.focusRegion);
      velocityVariable.material.uniforms.attractorStrength.value = 
        0.1 + this.state.cognitiveLoad * 0.5;
    }
  }
  
  /**
   * Get position of brain region
   */
  getRegionPosition(region) {
    const positions = {
      prefrontal: new THREE.Vector3(0, 50, 150),
      motor: new THREE.Vector3(-80, 0, 0),
      sensory: new THREE.Vector3(80, 0, 0),
      occipital: new THREE.Vector3(0, 0, -120),
      temporal: new THREE.Vector3(-120, -50, 0)
    };
    
    return positions[region] || new THREE.Vector3(0, 0, 0);
  }
  
  /**
   * Update CPU particles
   */
  updateCPUParticles(time) {
    if (!this.particleSystem || !this.particleSystem.geometry) return;
    
    const positions = this.particleSystem.geometry.attributes.position.array;
    
    for (let i = 0; i < positions.length; i += 3) {
      // Simple animation
      positions[i] += (Math.random() - 0.5) * 0.1 * this.config.particles.speed;
      positions[i + 1] += (Math.random() - 0.5) * 0.1 * this.config.particles.speed;
      positions[i + 2] += (Math.random() - 0.5) * 0.1 * this.config.particles.speed;
      
      // Keep particles in bounds
      const radius = Math.sqrt(
        positions[i] * positions[i] +
        positions[i + 1] * positions[i + 1] +
        positions[i + 2] * positions[i + 2]
      );
      
      if (radius > 200) {
        positions[i] *= 0.99;
        positions[i + 1] *= 0.99;
        positions[i + 2] *= 0.99;
      }
    }
    
    this.particleSystem.geometry.attributes.position.needsUpdate = true;
  }
  
  /**
   * Update network animation
   */
  updateNetworkAnimation(time) {
    if (!this.network) return;
    
    this.network.children.forEach((child, index) => {
      if (child instanceof THREE.Mesh && child.geometry instanceof THREE.SphereGeometry) {
        // Pulsate nodes
        const scale = 1 + Math.sin(time * 2 + index * 0.1) * 0.1;
        child.scale.setScalar(scale);
        
        // Change color based on activation
        if (child.userData.activation > 0) {
          const intensity = child.userData.activation;
          child.material.emissiveIntensity = intensity;
          child.material.opacity = 0.5 + intensity * 0.5;
        }
      }
    });
  }
  
  /**
   * Update electrode activity
   */
  updateElectrodeActivity(time) {
    this.electrodes.forEach((electrode, index) => {
      if (electrode.userData.activation > 0) {
        // Pulsate based on activation
        const scale = 1 + Math.sin(time * 5 + index) * 0.2 * electrode.userData.activation;
        electrode.scale.setScalar(scale);
        
        // Change color based on frequency
        if (electrode.userData.frequencyPower) {
          const gamma = electrode.userData.frequencyPower.get('gamma') || 0;
          const beta = electrode.userData.frequencyPower.get('beta') || 0;
          
          const color = new THREE.Color();
          color.setRGB(gamma, beta, 1 - gamma);
          
          electrode.material.color = color;
          electrode.material.emissive = color.clone().multiplyScalar(0.5);
        }
      }
    });
  }
  
  /**
   * Update data visualization
   */
  updateDataVisualization() {
    if (!this.state.currentData) return;
    
    // Update brain regions
    if (this.brainMesh) {
      this.updateBrainActivation();
    }
    
    // Update cognitive metrics display
    this.updateCognitiveMetrics();
  }
  
  /**
   * Update brain activation visualization
   */
  updateBrainActivation() {
    if (!this.brainMesh || !this.state.activationLevels) return;
    
    // Update each brain region
    for (const [region, activation] of this.state.activationLevels) {
      const brainRegion = this.brainRegions?.[region];
      if (brainRegion && brainRegion.material && brainRegion.material.uniforms) {
        brainRegion.material.uniforms.activation.value = activation;
        brainRegion.material.uniforms.glowIntensity.value = activation;
      }
    }
    
    // Update overall brain activity
    if (this.brainMesh.children[0] && this.brainMesh.children[0].material.uniforms) {
      const avgActivation = Array.from(this.state.activationLevels.values())
        .reduce((a, b) => a + b, 0) / Math.max(1, this.state.activationLevels.size);
      
      this.brainMesh.children[0].material.uniforms.activation.value = avgActivation;
    }
  }
  
  /**
   * Update cognitive metrics
   */
  updateCognitiveMetrics() {
    // Update focus region highlight
    if (this.state.focusRegion && this.brainRegions) {
      const focusRegion = this.brainRegions[this.state.focusRegion];
      if (focusRegion && focusRegion.material) {
        focusRegion.material.emissiveIntensity = 0.5 + this.state.attentionScore * 0.5;
      }
    }
  }
  
  /**
   * Update post-processing
   */
  updatePostProcessing(time) {
    if (!this.composer) return;
    
    // Update post-processing passes
    this.composer.passes.forEach((pass) => {
      if (pass.uniforms && pass.uniforms.time) {
        pass.uniforms.time.value = time;
      }
      
      // Adjust bloom based on cognitive load
      if (pass instanceof UnrealBloomPass) {
        pass.strength = this.config.postprocessing.bloomStrength * 
                       (0.5 + this.state.cognitiveLoad * 0.5);
      }
    });
  }
  
  /**
   * Update info panel
   */
  updateInfoPanel(time) {
    if (!this.infoPanel) return;
    
    // Update FPS
    if (time % 1 < 0.1) { // Update every second
      const fps = Math.round(1000 / this.state.performance.renderTime);
      this.state.performance.fps = fps;
      
      document.getElementById('neural-fps').textContent = `FPS: ${fps}`;
      document.getElementById('neural-load').textContent = 
        `Cognitive Load: ${this.state.cognitiveLoad.toFixed(2)}`;
      document.getElementById('neural-attention').textContent = 
        `Attention: ${this.state.attentionScore.toFixed(2)}`;
      document.getElementById('neural-focus').textContent = 
        `Focus Region: ${this.state.focusRegion || 'None'}`;
      document.getElementById('neural-memory').textContent = 
        `Memory: ${(performance.memory?.usedJSHeapSize / 1024 / 1024).toFixed(1) || '0'} MB`;
    }
  }
  
  /**
   * Start data streaming
   */
  startStreaming() {
    console.log('[Eidolon Neural] Starting data streaming...');
    
    if (this.dataProcessor) {
      this.dataProcessor.start();
      this.state.streaming = true;
    }
  }
  
  /**
   * Handle new data
   */
  handleNewData(data) {
    this.state.previousData = this.state.currentData;
    this.state.currentData = data;
    
    // Add to buffer
    this.state.dataBuffer.push(data);
    if (this.state.dataBuffer.length > this.config.bufferSize) {
      this.state.dataBuffer.shift();
    }
    
    // Extract metrics
    this.extractMetrics(data);
    
    // Update visualization
    this.updateFromData(data);
    
    // Emit event
    this.events.emit('dataReceived', { data, timestamp: Date.now() });
  }
  
  /**
   * Extract metrics from data
   */
  extractMetrics(data) {
    // Cognitive load
    if (data.cognitiveLoad !== undefined) {
      this.state.cognitiveLoad = this.smoothValue(
        this.state.cognitiveLoad,
        data.cognitiveLoad,
        this.config.smoothing
      );
    }
    
    // Attention score
    if (data.attentionScore !== undefined) {
      this.state.attentionScore = this.smoothValue(
        this.state.attentionScore,
        data.attentionScore,
        this.config.smoothing
      );
    }
    
    // Emotional arousal
    if (data.emotionalArousal !== undefined) {
      this.state.emotionalArousal = this.smoothValue(
        this.state.emotionalArousal,
        data.emotionalArousal,
        this.config.smoothing
      );
    }
    
    // Activation levels per region
    if (data.activationLevels) {
      for (const [region, value] of Object.entries(data.activationLevels)) {
        const current = this.state.activationLevels.get(region) || 0;
        this.state.activationLevels.set(
          region,
          this.smoothValue(current, value, this.config.smoothing)
        );
      }
    }
    
    // Focus region
    if (data.focusRegion) {
      this.state.focusRegion = data.focusRegion;
    }
    
    this.state.lastUpdate = Date.now();
  }
  
  /**
   * Smooth value transition
   */
  smoothValue(current, target, alpha) {
    return current * (1 - alpha) + target * alpha;
  }
  
  /**
   * Update from data
   */
  updateFromData(data) {
    // Update brain mesh if available
    if (this.brainMesh && data.brainActivity) {
      this.updateBrainFromData(data.brainActivity);
    }
    
    // Update particle system
    if (this.particleSystem && data.neuralPatterns) {
      this.updateParticlesFromData(data.neuralPatterns);
    }
    
    // Update network
    if (this.network && data.connectivity) {
      this.updateNetworkFromData(data.connectivity);
    }
  }
  
  /**
   * Update brain from data
   */
  updateBrainFromData(brainActivity) {
    // This would map brain activity data to the 3D brain model
    // For now, we'll update the activation levels
    if (brainActivity.regions) {
      Object.entries(brainActivity.regions).forEach(([region, activity]) => {
        this.state.activationLevels.set(region, activity);
      });
    }
  }
  
  /**
   * Update particles from data
   */
  updateParticlesFromData(neuralPatterns) {
    // Update particle behavior based on neural patterns
    if (neuralPatterns.entropy !== undefined) {
      this.config.particles.turbulence = neuralPatterns.entropy;
    }
    
    if (neuralPatterns.coherence !== undefined) {
      this.config.particles.speed = 0.5 + neuralPatterns.coherence;
    }
  }
  
  /**
   * Update network from data
   */
  updateNetworkFromData(connectivity) {
    // Update network connections based on connectivity matrix
    if (connectivity.matrix && this.network) {
      this.state.connectivityMatrix = connectivity.matrix;
      
      // Update node activations
      this.network.children.forEach((child, index) => {
        if (child instanceof THREE.Mesh && child.userData) {
          const activation = connectivity.matrix[index]?.[index] || 0;
          child.userData.activation = activation;
        }
      });
    }
  }
  
  /**
   * Update frequency data
   */
  updateFrequencyData(frequencyData) {
    if (!frequencyData || !this.electrodes.length) return;
    
    // Update electrode frequency power
    frequencyData.forEach((channelData, index) => {
      if (index < this.electrodes.length) {
        const electrode = this.electrodes[index];
        electrode.userData.frequencyPower = new Map(
          Object.entries(channelData)
        );
        
        // Calculate overall activation
        const totalPower = Object.values(channelData).reduce((a, b) => a + b, 0);
        electrode.userData.activation = Math.min(1, totalPower / 5);
      }
    });
    
    // Update brain region activations based on frequency bands
    if (frequencyData.length > 0) {
      const avgGamma = frequencyData.reduce((sum, channel) => 
        sum + (channel.gamma || 0), 0) / frequencyData.length;
      
      const avgBeta = frequencyData.reduce((sum, channel) => 
        sum + (channel.beta || 0), 0) / frequencyData.length;
      
      // Map to brain regions
      this.state.activationLevels.set('prefrontal', avgGamma * 0.8 + avgBeta * 0.2);
      this.state.activationLevels.set('motor', avgBeta * 0.6 + avgGamma * 0.4);
      this.state.activationLevels.set('sensory', avgBeta * 0.7);
      this.state.activationLevels.set('occipital', avgGamma * 0.5);
      this.state.activationLevels.set('temporal', avgBeta * 0.4 + avgGamma * 0.3);
    }
  }
  
  /**
   * Update connectivity data
   */
  updateConnectivityData(connectivityData) {
    this.state.connectivityMatrix = connectivityData.matrix;
    
    // Update network visualization if available
    if (this.network && connectivityData.matrix) {
      this.updateNetworkConnectivity(connectivityData.matrix);
    }
  }
  
  /**
   * Update network connectivity
   */
  updateNetworkConnectivity(matrix) {
    // This would update the network visualization based on connectivity matrix
    // For now, we'll just store the matrix
    this.state.connectivityMatrix = matrix;
  }
  
  /**
   * Event handlers
   */
  handleResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    
    this.renderer.setSize(width, height);
    
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    
    this.events.emit('resize', { width, height });
  }
  
  handleMouseMove(event) {
    if (!this.config.interactive) return;
    
    // Raycast for interaction
    const mouse = new THREE.Vector2();
    const rect = this.canvas.getBoundingClientRect();
    
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, this.camera);
    
    // Check for intersections with brain regions
    if (this.brainMesh) {
      const intersects = raycaster.intersectObject(this.brainMesh, true);
      
      if (intersects.length > 0) {
        const intersect = intersects[0];
        const region = this.getRegionFromIntersection(intersect);
        
        if (region) {
          this.state.hoveredRegion = region;
          this.events.emit('regionHover', { region, position: intersect.point });
        }
      }
    }
  }
  
  getRegionFromIntersection(intersect) {
    // Determine which brain region was intersected
    // This would need proper mapping in production
    const position = intersect.point;
    
    if (position.z > 100) return 'prefrontal';
    if (position.x < -50) return 'motor';
    if (position.x > 50) return 'sensory';
    if (position.z < -80) return 'occipital';
    if (position.x < -100 && position.y < -20) return 'temporal';
    
    return null;
  }
  
  handleClick(event) {
    if (!this.config.interactive) return;
    
    const mouse = new THREE.Vector2();
    const rect = this.canvas.getBoundingClientRect();
    
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, this.camera);
    
    if (this.brainMesh) {
      const intersects = raycaster.intersectObject(this.brainMesh, true);
      
      if (intersects.length > 0) {
        const intersect = intersects[0];
        const region = this.getRegionFromIntersection(intersect);
        
        if (region) {
          this.state.focusRegion = region;
          this.events.emit('regionSelected', { region, position: intersect.point });
        }
      }
    }
  }
  
  handleWheel(event) {
    if (!this.config.zoom) return;
    
    event.preventDefault();
    
    const delta = event.deltaY > 0 ? 0.9 : 1.1;
    
    if (this.camera instanceof THREE.PerspectiveCamera) {
      this.camera.zoom *= delta;
      this.camera.zoom = Math.max(0.1, Math.min(10, this.camera.zoom));
      this.camera.updateProjectionMatrix();
    }
  }
  
  handleKeyDown(event) {
    switch (event.key) {
      case ' ':
        // Toggle auto-rotate
        this.config.autoRotate = !this.config.autoRotate;
        break;
      case 'r':
        // Reset view
        this.resetView();
        break;
      case 'c':
        // Capture screenshot
        this.captureScreenshot();
        break;
      case 'v':
        // Toggle visualization mode
        this.toggleVisualizationMode();
        break;
    }
  }
  
  setupVREvents() {
    // Setup VR/AR event handlers
    // This would be implemented with WebXR
  }
  
  /**
   * Reset view
   */
  resetView() {
    this.camera.position.set(0, 0, 500);
    this.camera.rotation.set(0, 0, 0);
    this.scene.rotation.set(0, 0, 0);
    
    if (this.camera instanceof THREE.PerspectiveCamera) {
      this.camera.zoom = 1;
      this.camera.updateProjectionMatrix();
    }
  }
  
  /**
   * Capture screenshot
   */
  captureScreenshot() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `eidolon-neural-${timestamp}.png`;
    
    this.renderer.domElement.toBlob((blob) => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      link.click();
    });
    
    console.log(`[Eidolon Neural] Screenshot saved: ${filename}`);
  }
  
  /**
   * Toggle visualization mode
   */
  toggleVisualizationMode() {
    const modes = ['brain', 'network', 'particle', 'topographic', 'abstract'];
    const currentIndex = modes.indexOf(this.config.mode);
    const nextIndex = (currentIndex + 1) % modes.length;
    
    this.config.mode = modes[nextIndex];
    this.switchMode(this.config.mode);
  }
  
  /**
   * Update with external data
   */
  updateData(data) {
    this.handleNewData(data);
  }
  
  /**
   * Set focus region
   */
  setFocusRegion(region) {
    this.state.focusRegion = region;
    this.events.emit('focusRegionChanged', { region });
  }
  
  /**
   * Get current state
   */
  getState() {
    return {
      config: { ...this.config },
      state: { ...this.state },
      performance: { ...this.state.performance }
    };
  }
  
  /**
   * Get performance metrics
   */
  getPerformanceMetrics() {
    return {
      fps: this.state.performance.fps,
      renderTime: this.state.performance.renderTime,
      memoryUsage: performance.memory?.usedJSHeapSize || 0,
      frameCount: this.state.frameCount,
      dataBufferSize: this.state.dataBuffer.length
    };
  }
  
  /**
   * Export visualization data
   */
  exportData() {
    const data = {
      config: this.config,
      state: {
        activationLevels: Array.from(this.state.activationLevels.entries()),
        cognitiveLoad: this.state.cognitiveLoad,
        attentionScore: this.state.attentionScore,
        focusRegion: this.state.focusRegion,
        lastData: this.state.currentData,
        timestamp: Date.now()
      },
      performance: this.getPerformanceMetrics()
    };
    
    return JSON.stringify(data, null, 2);
  }
  
  /**
   * Destroy display
   */
  destroy() {
    console.log('[Eidolon Neural] Destroying display...');
    
    // Stop rendering
    this.state.rendering = false;
    this.state.streaming = false;
    
    // Stop data processor
    if (this.dataProcessor) {
      this.dataProcessor.stop();
    }
    
    // Dispose Three.js resources
    if (this.renderer) {
      this.renderer.dispose();
    }
    
    // Remove GUI
    if (this.gui) {
      this.gui.destroy();
    }
    
    // Remove stats
    if (this.stats) {
      document.body.removeChild(this.stats.dom);
    }
    
    // Remove info panel
    if (this.infoPanel) {
      document.body.removeChild(this.infoPanel);
    }
    
    // Remove canvas
    if (this.canvas && this.canvas.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas);
    }
    
    console.log('[Eidolon Neural] Display destroyed');
  }
}

// Export factory function
function createNeuralActivationDisplay(config = {}) {
  return new NeuralActivationDisplay(config);
}

// Export class
export { NeuralActivationDisplay, createNeuralActivationDisplay };