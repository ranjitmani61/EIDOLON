/**
 * EIDOLON Intent Visualizer
 * Version: 3.2.4
 * 
 * Real-time visualization of cognitive intent, focus states,
 * and decision pathways with predictive modeling
 */

import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass';
import { OutlinePass } from 'three/examples/jsm/postprocessing/OutlinePass';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass';
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader';
import { ColorifyShader } from 'three/examples/jsm/shaders/ColorifyShader';
import chroma from 'chroma-js';
import { MarkovChain } from 'markov-js';
import ForceGraph3D from '3d-force-graph';

class IntentVisualizer {
  constructor(config = {}) {
    this.config = {
      // Rendering
      renderer: 'webgl',
      quality: 'high',
      resolution: { width: 1920, height: 1080 },
      
      // Visualization modes
      mode: 'network', // 'network', 'flow', 'particle', 'geometric', 'abstract'
      view: '3d',
      projection: 'perspective',
      
      // Intent states
      intentStates: {
        'exploration': { color: '#FF6B6B', icon: '🔍', weight: 0.3 },
        'focus': { color: '#4ECDC4', icon: '🎯', weight: 0.8 },
        'learning': { color: '#FFE66D', icon: '🧠', weight: 0.6 },
        'creation': { color: '#6B48FF', icon: '✨', weight: 0.7 },
        'analysis': { color: '#FF8E53', icon: '📊', weight: 0.5 },
        'intuition': { color: '#95E1D3', icon: '🔮', weight: 0.4 },
        'recall': { color: '#F38181', icon: '📚', weight: 0.5 },
        'synthesis': { color: '#A8E6CF', icon: '🌀', weight: 0.7 }
      },
      
      // Network visualization
      network: {
        nodes: 50,
        connections: 200,
        layout: 'force', // 'force', 'hierarchical', 'radial', 'circular'
        nodeSize: 15,
        connectionWidth: 2,
        showLabels: true,
        animation: {
          enabled: true,
          speed: 0.5,
          turbulence: 0.3
        }
      },
      
      // Flow visualization
      flow: {
        particles: 1000,
        streamCount: 10,
        velocity: 1.0,
        curl: 0.5,
        showField: true,
        fieldResolution: 20
      },
      
      // Geometric visualization
      geometric: {
        shape: 'icosahedron', // 'icosahedron', 'dodecahedron', 'torus', 'klein'
        complexity: 3,
        wireframe: false,
        morphing: true,
        morphSpeed: 0.01
      },
      
      // Particle visualization
      particles: {
        count: 5000,
        size: 3,
        lifetime: 5,
        emissionRate: 100,
        trails: true,
        trailLength: 20
      },
      
      // Abstract visualization
      abstract: {
        style: 'fluid', // 'fluid', 'crystalline', 'organic', 'fractal'
        resolution: 256,
        animationSpeed: 0.5,
        colorPalette: 'spectral'
      },
      
      // Data
      dataSource: 'cognitive', // 'cognitive', 'biometric', 'hybrid'
      updateRate: 30, // Hz
      historySize: 100,
      predictionHorizon: 5, // steps
      
      // Interaction
      interactive: true,
      selectionEnabled: true,
      highlightPathways: true,
      showPredictions: true,
      
      // Post-processing
      postprocessing: {
        outline: true,
        glow: true,
        depthOfField: false,
        bloom: true
      },
      
      // Performance
      maxFPS: 60,
      adaptiveQuality: true,
      
      ...config
    };
    
    // State
    this.state = {
      initialized: false,
      rendering: false,
      currentIntent: null,
      intentHistory: [],
      intentProbabilities: new Map(),
      transitionMatrix: null,
      focusLevel: 0,
      cognitiveLoad: 0,
      decisionPath: [],
      predictionPath: [],
      selectedNode: null,
      hoveredNode: null,
      performance: {
        fps: 0,
        renderTime: 0,
        memoryUsage: 0
      }
    };
    
    // Three.js
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.composer = null;
    this.controls = null;
    
    // Visualization objects
    this.network = null;
    this.flowField = null;
    this.geometricShape = null;
    this.particleSystem = null;
    this.abstractField = null;
    
    // Models
    this.markovChain = null;
    this.predictiveModel = null;
    
    // UI
    this.gui = null;
    this.infoPanel = null;
    this.canvas = null;
    
    // Event system
    this.events = new EventEmitter();
    
    // Initialize
    this.init();
  }
  
  /**
   * Initialize the visualizer
   */
  async init() {
    console.log('[Eidolon Intent] Initializing Intent Visualizer...');
    
    try {
      // Create canvas
      this.createCanvas();
      
      // Initialize Three.js
      await this.initThreeJS();
      
      // Initialize models
      await this.initModels();
      
      // Create visualization
      await this.createVisualization();
      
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
      
      this.state.initialized = true;
      console.log('[Eidolon Intent] Visualizer initialized successfully');
      this.events.emit('initialized');
      
    } catch (error) {
      console.error('[Eidolon Intent] Initialization failed:', error);
      this.events.emit('error', { type: 'initialization', error: error.message });
      throw error;
    }
  }
  
  /**
   * Create canvas
   */
  createCanvas() {
    const container = document.getElementById(this.config.container) || document.body;
    
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'eidolon-intent-canvas';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.position = 'absolute';
    this.canvas.style.top = '0';
    this.canvas.style.left = '0';
    this.canvas.style.zIndex = '1001';
    
    container.appendChild(this.canvas);
  }
  
  /**
   * Initialize Three.js
   */
  async initThreeJS() {
    console.log('[Eidolon Intent] Initializing Three.js...');
    
    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0a1a);
    
    // Camera
    const aspect = this.canvas.clientWidth / this.canvas.clientHeight;
    this.camera = new THREE.PerspectiveCamera(75, aspect, 0.1, 10000);
    this.camera.position.set(0, 0, 500);
    
    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    
    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    
    // Lighting
    this.setupLighting();
    
    console.log('[Eidolon Intent] Three.js initialized');
  }
  
  /**
   * Setup lighting
   */
  setupLighting() {
    // Ambient
    const ambient = new THREE.AmbientLight(0xffffff, 0.3);
    this.scene.add(ambient);
    
    // Directional
    const directional = new THREE.DirectionalLight(0xffffff, 0.8);
    directional.position.set(1, 1, 1);
    this.scene.add(directional);
    
    // Hemisphere
    const hemisphere = new THREE.HemisphereLight(0x4488ff, 0xaa44ff, 0.4);
    this.scene.add(hemisphere);
    
    // Point lights
    const pointLight1 = new THREE.PointLight(0xff4466, 0.5, 300);
    pointLight1.position.set(100, 100, 100);
    this.scene.add(pointLight1);
    
    const pointLight2 = new THREE.PointLight(0x4466ff, 0.5, 300);
    pointLight2.position.set(-100, -100, 100);
    this.scene.add(pointLight2);
  }
  
  /**
   * Initialize models
   */
  async initModels() {
    console.log('[Eidolon Intent] Initializing models...');
    
    // Markov chain for intent transitions
    this.markovChain = new MarkovChain({
      states: Object.keys(this.config.intentStates),
      transitionMatrix: this.createInitialTransitionMatrix()
    });
    
    // Predictive model (simplified)
    this.predictiveModel = {
      predict: (currentIntent, history) => {
        const predictions = [];
        const states = Object.keys(this.config.intentStates);
        
        states.forEach(state => {
          if (state !== currentIntent) {
            const probability = this.markovChain.getTransitionProbability(currentIntent, state);
            predictions.push({
              state,
              probability,
              confidence: probability * 0.8 + Math.random() * 0.2
            });
          }
        });
        
        return predictions.sort((a, b) => b.probability - a.probability);
      },
      
      update: (fromState, toState) => {
        // Update transition probabilities
        this.markovChain.updateTransition(fromState, toState);
      }
    };
    
    console.log('[Eidolon Intent] Models initialized');
  }
  
  /**
   * Create initial transition matrix
   */
  createInitialTransitionMatrix() {
    const states = Object.keys(this.config.intentStates);
    const matrix = {};
    
    states.forEach(fromState => {
      matrix[fromState] = {};
      states.forEach(toState => {
        if (fromState === toState) {
          matrix[fromState][toState] = 0.3; // Self-transition
        } else {
          matrix[fromState][toState] = (1 - 0.3) / (states.length - 1);
        }
      });
    });
    
    return matrix;
  }
  
  /**
   * Create visualization based on mode
   */
  async createVisualization() {
    console.log(`[Eidolon Intent] Creating ${this.config.mode} visualization...`);
    
    switch (this.config.mode) {
      case 'network':
        await this.createNetworkVisualization();
        break;
      case 'flow':
        await this.createFlowVisualization();
        break;
      case 'geometric':
        await this.createGeometricVisualization();
        break;
      case 'particle':
        await this.createParticleVisualization();
        break;
      case 'abstract':
        await this.createAbstractVisualization();
        break;
    }
    
    // Add info HUD
    this.createInfoHUD();
  }
  
  /**
   * Create network visualization
   */
  async createNetworkVisualization() {
    console.log('[Eidolon Intent] Creating network visualization...');
    
    this.network = new THREE.Group();
    
    // Create nodes
    const nodes = [];
    const states = Object.keys(this.config.intentStates);
    
    for (let i = 0; i < this.config.network.nodes; i++) {
      const state = states[i % states.length];
      const node = this.createNetworkNode(i, state);
      nodes.push(node);
      this.network.add(node);
    }
    
    // Create connections
    for (let i = 0; i < this.config.network.connections; i++) {
      const sourceIdx = Math.floor(Math.random() * nodes.length);
      const targetIdx = Math.floor(Math.random() * nodes.length);
      
      if (sourceIdx !== targetIdx) {
        const connection = this.createNetworkConnection(
          nodes[sourceIdx],
          nodes[targetIdx]
        );
        this.network.add(connection);
      }
    }
    
    this.scene.add(this.network);
  }
  
  /**
   * Create network node
   */
  createNetworkNode(id, state) {
    const stateConfig = this.config.intentStates[state];
    const geometry = new THREE.IcosahedronGeometry(this.config.network.nodeSize, 1);
    
    const material = new THREE.MeshPhongMaterial({
      color: new THREE.Color(stateConfig.color),
      emissive: new THREE.Color(stateConfig.color).multiplyScalar(0.3),
      shininess: 100,
      transparent: true,
      opacity: 0.8
    });
    
    const node = new THREE.Mesh(geometry, material);
    
    // Position in sphere
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const radius = 150 + Math.random() * 100;
    
    node.position.set(
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.sin(phi) * Math.sin(theta),
      radius * Math.cos(phi)
    );
    
    // Store metadata
    node.userData = {
      id,
      state,
      activation: 0,
      connections: [],
      label: state.charAt(0).toUpperCase() + state.slice(1)
    };
    
    // Add label
    if (this.config.network.showLabels) {
      this.addNodeLabel(node);
    }
    
    return node;
  }
  
  /**
   * Add label to node
   */
  addNodeLabel(node) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    
    canvas.width = 256;
    canvas.height = 128;
    
    // Draw text
    context.fillStyle = '#ffffff';
    context.font = 'bold 24px Arial';
    context.textAlign = 'center';
    context.fillText(node.userData.label, 128, 64);
    
    // Create texture
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture });
    const sprite = new THREE.Sprite(material);
    
    // Position above node
    sprite.position.set(0, this.config.network.nodeSize + 10, 0);
    sprite.scale.set(50, 25, 1);
    
    node.add(sprite);
    node.userData.labelSprite = sprite;
  }
  
  /**
   * Create network connection
   */
  createNetworkConnection(source, target) {
    const material = new THREE.LineBasicMaterial({
      color: 0x888888,
      transparent: true,
      opacity: 0.3,
      linewidth: this.config.network.connectionWidth
    });
    
    const geometry = new THREE.BufferGeometry().setFromPoints([
      source.position,
      target.position
    ]);
    
    const line = new THREE.Line(geometry, material);
    
    // Store connection data
    line.userData = {
      source: source.userData.id,
      target: target.userData.id,
      strength: 0.5
    };
    
    // Add to node connections
    source.userData.connections.push(line);
    target.userData.connections.push(line);
    
    return line;
  }
  
  /**
   * Create flow visualization
   */
  async createFlowVisualization() {
    console.log('[Eidolon Intent] Creating flow visualization...');
    
    this.flowField = new THREE.Group();
    
    // Create flow field
    if (this.config.flow.showField) {
      await this.createFlowField();
    }
    
    // Create stream lines
    await this.createStreamLines();
    
    this.scene.add(this.flowField);
  }
  
  /**
   * Create flow field
   */
  async createFlowField() {
    const resolution = this.config.flow.fieldResolution;
    const size = 300;
    const segmentSize = size / resolution;
    
    const geometry = new THREE.BufferGeometry();
    const positions = [];
    const colors = [];
    
    // Create grid of arrows
    for (let x = -size/2; x <= size/2; x += segmentSize) {
      for (let y = -size/2; y <= size/2; y += segmentSize) {
        for (let z = -size/2; z <= size/2; z += segmentSize) {
          positions.push(x, y, z);
          
          // Color based on position
          const color = new THREE.Color();
          color.setHSL(
            (x + size) / (size * 2),
            0.8,
            0.5
          );
          
          colors.push(color.r, color.g, color.b);
        }
      }
    }
    
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    
    const material = new THREE.PointsMaterial({
      size: 2,
      vertexColors: true,
      transparent: true,
      opacity: 0.5
    });
    
    const field = new THREE.Points(geometry, material);
    this.flowField.add(field);
  }
  
  /**
   * Create stream lines
   */
  async createStreamLines() {
    const streamCount = this.config.flow.streamCount;
    
    for (let i = 0; i < streamCount; i++) {
      const streamLine = this.createStreamLine(i);
      this.flowField.add(streamLine);
    }
  }
  
  /**
   * Create single stream line
   */
  createStreamLine(id) {
    const points = [];
    const length = 20;
    
    // Start at random position
    const start = new THREE.Vector3(
      (Math.random() - 0.5) * 200,
      (Math.random() - 0.5) * 200,
      (Math.random() - 0.5) * 200
    );
    
    points.push(start);
    
    // Generate flow path
    for (let i = 1; i < length; i++) {
      const lastPoint = points[i - 1];
      const nextPoint = lastPoint.clone();
      
      // Perlin-like flow (simplified)
      const noise = new THREE.Vector3(
        Math.sin(lastPoint.x * 0.1 + id) * this.config.flow.curl,
        Math.cos(lastPoint.y * 0.1 + id) * this.config.flow.curl,
        Math.sin(lastPoint.z * 0.1 + id) * this.config.flow.curl
      );
      
      nextPoint.add(noise);
      nextPoint.normalize().multiplyScalar(this.config.flow.velocity * 10);
      nextPoint.add(lastPoint);
      
      points.push(nextPoint);
    }
    
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: new THREE.Color().setHSL(id / this.config.flow.streamCount, 0.8, 0.6),
      linewidth: 2,
      transparent: true,
      opacity: 0.7
    });
    
    const line = new THREE.Line(geometry, material);
    line.userData = { id, points, velocity: this.config.flow.velocity };
    
    return line;
  }
  
  /**
   * Create geometric visualization
   */
  async createGeometricVisualization() {
    console.log('[Eidolon Intent] Creating geometric visualization...');
    
    this.geometricShape = await this.createGeometricShape();
    this.scene.add(this.geometricShape);
  }
  
  /**
   * Create geometric shape
   */
  async createGeometricShape() {
    let geometry;
    
    switch (this.config.geometric.shape) {
      case 'icosahedron':
        geometry = new THREE.IcosahedronGeometry(100, this.config.geometric.complexity);
        break;
      case 'dodecahedron':
        geometry = new THREE.DodecahedronGeometry(100, this.config.geometric.complexity);
        break;
      case 'torus':
        geometry = new THREE.TorusGeometry(100, 40, 16, 100);
        break;
      case 'klein':
        geometry = this.createKleinBottleGeometry();
        break;
      default:
        geometry = new THREE.IcosahedronGeometry(100, 2);
    }
    
    const material = new THREE.MeshPhongMaterial({
      color: 0x4488ff,
      wireframe: this.config.geometric.wireframe,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide
    });
    
    const shape = new THREE.Mesh(geometry, material);
    shape.userData = {
      morphing: this.config.geometric.morphing,
      morphSpeed: this.config.geometric.morphSpeed,
      originalVertices: geometry.attributes.position.array.slice()
    };
    
    return shape;
  }
  
  /**
   * Create Klein bottle geometry (simplified)
   */
  createKleinBottleGeometry() {
    const geometry = new THREE.ParametricGeometry((u, v, target) => {
      u *= Math.PI;
      v *= 2 * Math.PI;
      
      const r = 4 * (1 - Math.cos(u) / 2);
      
      if (u < Math.PI) {
        target.x = 6 * Math.cos(u) * (1 + Math.sin(u)) + r * Math.cos(v) * Math.cos(u);
        target.y = 16 * Math.sin(u);
        target.z = r * Math.sin(v);
      } else {
        target.x = 6 * Math.cos(u) * (1 + Math.sin(u)) + r * Math.cos(v + Math.PI);
        target.y = 16 * Math.sin(u);
        target.z = r * Math.sin(v);
      }
    }, 50, 50);
    
    return geometry;
  }
  
  /**
   * Create particle visualization
   */
  async createParticleVisualization() {
    console.log('[Eidolon Intent] Creating particle visualization...');
    
    this.particleSystem = await this.createParticleSystem();
    this.scene.add(this.particleSystem);
  }
  
  /**
   * Create particle system
   */
  async createParticleSystem() {
    const count = this.config.particles.count;
    const geometry = new THREE.BufferGeometry();
    
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const lifetimes = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      
      // Random positions in sphere
      positions[i3] = (Math.random() - 0.5) * 300;
      positions[i3 + 1] = (Math.random() - 0.5) * 300;
      positions[i3 + 2] = (Math.random() - 0.5) * 300;
      
      // Random velocities
      velocities[i3] = (Math.random() - 0.5) * 2;
      velocities[i3 + 1] = (Math.random() - 0.5) * 2;
      velocities[i3 + 2] = (Math.random() - 0.5) * 2;
      
      // Random lifetimes
      lifetimes[i] = Math.random() * this.config.particles.lifetime;
      
      // Random colors
      const hue = Math.random();
      const color = new THREE.Color().setHSL(hue, 0.8, 0.6);
      colors[i3] = color.r;
      colors[i3 + 1] = color.g;
      colors[i3 + 2] = color.b;
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('velocity', new THREE.BufferAttribute(velocities, 3));
    geometry.setAttribute('lifetime', new THREE.BufferAttribute(lifetimes, 1));
    
    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        size: { value: this.config.particles.size },
        lifetime: { value: this.config.particles.lifetime }
      },
      vertexShader: `
        uniform float time;
        uniform float size;
        uniform float lifetime;
        attribute vec3 velocity;
        attribute float lifetime;
        varying float vLifetime;
        
        void main() {
          vLifetime = lifetime - mod(time, lifetime);
          float lifeFactor = vLifetime / lifetime;
          
          // Update position based on velocity and time
          vec3 newPosition = position + velocity * time;
          
          // Reset particle if lifetime expired
          if (vLifetime <= 0.0) {
            newPosition = vec3(
              (fract(sin(dot(position.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 300.0,
              (fract(sin(dot(position.yz, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 300.0,
              (fract(sin(dot(position.zx, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 300.0
            );
          }
          
          gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
          gl_PointSize = size * lifeFactor;
        }
      `,
      fragmentShader: `
        varying float vLifetime;
        varying vec3 vColor;
        
        void main() {
          float lifeFactor = vLifetime / ${this.config.particles.lifetime.toFixed(1)};
          
          // Discard if particle is dead
          if (lifeFactor <= 0.0) discard;
          
          // Circular point
          vec2 coord = gl_PointCoord - vec2(0.5);
          if (length(coord) > 0.5) discard;
          
          // Fade out
          float alpha = lifeFactor * 0.8;
          
          gl_FragColor = vec4(1.0, 1.0, 1.0, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    
    const particles = new THREE.Points(geometry, material);
    particles.userData = {
      count,
      emissionRate: this.config.particles.emissionRate,
      trails: this.config.particles.trails,
      trailLength: this.config.particles.trailLength
    };
    
    return particles;
  }
  
  /**
   * Create abstract visualization
   */
  async createAbstractVisualization() {
    console.log('[Eidolon Intent] Creating abstract visualization...');
    
    this.abstractField = await this.createAbstractField();
    this.scene.add(this.abstractField);
  }
  
  /**
   * Create abstract field
   */
  async createAbstractField() {
    const resolution = this.config.abstract.resolution;
    const geometry = new THREE.PlaneGeometry(400, 400, resolution, resolution);
    
    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        resolution: { value: new THREE.Vector2(resolution, resolution) },
        style: { value: this.config.abstract.style === 'fluid' ? 0 : 1 }
      },
      vertexShader: `
        uniform float time;
        uniform vec2 resolution;
        uniform float style;
        
        varying vec2 vUv;
        varying vec3 vPosition;
        
        void main() {
          vUv = uv;
          vPosition = position;
          
          // Fluid displacement
          if (style < 0.5) {
            float displacement = sin(position.x * 0.1 + time) * 
                                sin(position.y * 0.1 + time) * 10.0;
            vec3 newPosition = position;
            newPosition.z += displacement;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
          } else {
            // Crystalline displacement
            float displacement = fract(sin(dot(position.xy, vec2(12.9898, 78.233))) * 
                                      43758.5453 + time) * 5.0;
            vec3 newPosition = position;
            newPosition.z += displacement;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
          }
        }
      `,
      fragmentShader: `
        uniform float time;
        uniform vec2 resolution;
        uniform float style;
        
        varying vec2 vUv;
        varying vec3 vPosition;
        
        void main() {
          vec2 uv = vUv;
          
          if (style < 0.5) {
            // Fluid colors
            float r = sin(uv.x * 10.0 + time) * 0.5 + 0.5;
            float g = sin(uv.y * 10.0 + time * 1.1) * 0.5 + 0.5;
            float b = sin((uv.x + uv.y) * 5.0 + time * 1.2) * 0.5 + 0.5;
            
            gl_FragColor = vec4(r, g, b, 0.8);
          } else {
            // Crystalline colors
            float pattern = sin(uv.x * 20.0 + time) * 
                           sin(uv.y * 20.0 + time) * 0.5 + 0.5;
            
            vec3 color = vec3(
              pattern,
              pattern * 0.8,
              pattern * 0.6
            );
            
            gl_FragColor = vec4(color, 0.9);
          }
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      wireframe: false
    });
    
    const field = new THREE.Mesh(geometry, material);
    field.rotation.x = Math.PI / 2;
    field.position.y = -100;
    
    return field;
  }
  
  /**
   * Create info HUD
   */
  createInfoHUD() {
    const hud = document.createElement('div');
    hud.id = 'eidolon-intent-hud';
    hud.style.cssText = `
      position: absolute;
      top: 10px;
      right: 10px;
      background: rgba(0, 0, 20, 0.8);
      color: white;
      padding: 15px;
      border-radius: 10px;
      font-family: 'Segoe UI', Arial, sans-serif;
      max-width: 300px;
      z-index: 1002;
      backdrop-filter: blur(10px);
      border: 1px solid rgba(255, 255, 255, 0.1);
    `;
    
    hud.innerHTML = `
      <div style="margin-bottom: 10px; font-size: 16px; font-weight: bold; color: #4ECDC4;">
        🧠 EIDOLON Intent State
      </div>
      <div id="intent-current" style="margin-bottom: 5px;">
        <strong>Current:</strong> <span id="current-intent">None</span>
      </div>
      <div id="intent-focus" style="margin-bottom: 5px;">
        <strong>Focus:</strong> <span id="focus-level">0.00</span>
      </div>
      <div id="intent-load" style="margin-bottom: 5px;">
        <strong>Cognitive Load:</strong> <span id="cognitive-load">0.00</span>
      </div>
      <div id="intent-predictions" style="margin-top: 10px;">
        <strong>Next likely:</strong>
        <div id="prediction-list"></div>
      </div>
    `;
    
    document.body.appendChild(hud);
    this.infoHUD = hud;
  }
  
  /**
   * Setup post-processing
   */
  setupPostProcessing() {
    if (!this.config.postprocessing) return;
    
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    
    // Outline pass for selected items
    if (this.config.postprocessing.outline) {
      const outlinePass = new OutlinePass(
        new THREE.Vector2(this.canvas.width, this.canvas.height),
        this.scene,
        this.camera
      );
      
      outlinePass.edgeStrength = 3;
      outlinePass.edgeGlow = 0.5;
      outlinePass.edgeThickness = 1;
      outlinePass.pulsePeriod = 2;
      outlinePass.visibleEdgeColor.set(0x00ffff);
      outlinePass.hiddenEdgeColor.set(0x0000ff);
      
      this.composer.addPass(outlinePass);
      this.outlinePass = outlinePass;
    }
    
    // Bloom pass
    if (this.config.postprocessing.bloom && typeof UnrealBloomPass !== 'undefined') {
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(this.canvas.width, this.canvas.height),
        1.5, 0.4, 0.85
      );
      this.composer.addPass(bloomPass);
    }
    
    // Copy pass (required as last pass)
    const copyPass = new ShaderPass(CopyShader);
    this.composer.addPass(copyPass);
  }
  
  /**
   * Setup UI
   */
  setupUI() {
    // Add control panel
    this.createControlPanel();
    
    // Add keyboard shortcuts help
    this.createKeyboardHelp();
  }
  
  /**
   * Create control panel
   */
  createControlPanel() {
    const panel = document.createElement('div');
    panel.id = 'eidolon-intent-controls';
    panel.style.cssText = `
      position: absolute;
      bottom: 10px;
      left: 10px;
      background: rgba(0, 0, 20, 0.8);
      color: white;
      padding: 10px;
      border-radius: 10px;
      font-family: monospace;
      font-size: 12px;
      z-index: 1002;
      backdrop-filter: blur(10px);
    `;
    
    panel.innerHTML = `
      <div style="margin-bottom: 5px;"><strong>Controls</strong></div>
      <div>Click: Select intent</div>
      <div>Drag: Rotate view</div>
      <div>Scroll: Zoom</div>
      <div>Space: Reset view</div>
      <div>V: Toggle visualization</div>
      <div>C: Capture screenshot</div>
    `;
    
    document.body.appendChild(panel);
  }
  
  /**
   * Create keyboard help
   */
  createKeyboardHelp() {
    // Already included in control panel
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
  }
  
  /**
   * Start render loop
   */
  startRenderLoop() {
    console.log('[Eidolon Intent] Starting render loop...');
    
    const animate = () => {
      if (!this.state.rendering) return;
      
      const startTime = performance.now();
      
      // Update animations
      this.updateAnimations(startTime * 0.001);
      
      // Update visualization based on intent state
      this.updateVisualization();
      
      // Update info HUD
      this.updateInfoHUD();
      
      // Render
      if (this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      
      // Update controls
      if (this.controls) {
        this.controls.update();
      }
      
      // Calculate FPS
      const endTime = performance.now();
      this.state.performance.renderTime = endTime - startTime;
      this.state.performance.fps = 1000 / (endTime - startTime);
      
      // Schedule next frame
      const targetFrameTime = 1000 / this.config.maxFPS;
      const delay = Math.max(0, targetFrameTime - (endTime - startTime));
      
      setTimeout(() => requestAnimationFrame(animate), delay);
    };
    
    this.state.rendering = true;
    requestAnimationFrame(animate);
  }
  
  /**
   * Update animations
   */
  updateAnimations(time) {
    // Update network animation
    if (this.network && this.config.network.animation.enabled) {
      this.updateNetworkAnimation(time);
    }
    
    // Update flow visualization
    if (this.flowField) {
      this.updateFlowAnimation(time);
    }
    
    // Update geometric shape
    if (this.geometricShape && this.config.geometric.morphing) {
      this.updateGeometricMorphing(time);
    }
    
    // Update particle system
    if (this.particleSystem) {
      this.updateParticleSystem(time);
    }
    
    // Update abstract field
    if (this.abstractField) {
      this.updateAbstractField(time);
    }
  }
  
  /**
   * Update network animation
   */
  updateNetworkAnimation(time) {
    this.network.children.forEach((child, index) => {
      if (child instanceof THREE.Mesh && child.userData) {
        // Pulsate based on activation
        const pulse = Math.sin(time * 2 + index * 0.1) * 0.1;
        child.scale.setScalar(1 + pulse);
        
        // Rotate slowly
        child.rotation.x += 0.001;
        child.rotation.y += 0.001;
        
        // Update connection strengths
        child.userData.connections.forEach(connection => {
          if (connection.material) {
            const strength = 0.3 + Math.sin(time + index) * 0.2;
            connection.material.opacity = strength;
            connection.material.linewidth = this.config.network.connectionWidth * (0.5 + strength);
          }
        });
      }
    });
  }
  
  /**
   * Update flow animation
   */
  updateFlowAnimation(time) {
    this.flowField.children.forEach(child => {
      if (child instanceof THREE.Line && child.userData) {
        // Animate stream lines
        const geometry = child.geometry;
        const positions = geometry.attributes.position.array;
        
        // Shift positions for flow effect
        for (let i = 0; i < positions.length - 3; i += 3) {
          positions[i] = positions[i + 3];
          positions[i + 1] = positions[i + 4];
          positions[i + 2] = positions[i + 5];
        }
        
        // Add new point at end
        const lastIndex = positions.length - 3;
        const lastPoint = new THREE.Vector3(
          positions[lastIndex],
          positions[lastIndex + 1],
          positions[lastIndex + 2]
        );
        
        // Add flow direction with noise
        const noise = new THREE.Vector3(
          Math.sin(lastPoint.x * 0.1 + time) * this.config.flow.curl,
          Math.cos(lastPoint.y * 0.1 + time) * this.config.flow.curl,
          Math.sin(lastPoint.z * 0.1 + time) * this.config.flow.curl
        );
        
        const newPoint = lastPoint.clone()
          .add(noise)
          .normalize()
          .multiplyScalar(this.config.flow.velocity * 10)
          .add(lastPoint);
        
        positions[lastIndex] = newPoint.x;
        positions[lastIndex + 1] = newPoint.y;
        positions[lastIndex + 2] = newPoint.z;
        
        geometry.attributes.position.needsUpdate = true;
      }
    });
  }
  
  /**
   * Update geometric morphing
   */
  updateGeometricMorphing(time) {
    if (!this.geometricShape || !this.geometricShape.userData.originalVertices) return;
    
    const geometry = this.geometricShape.geometry;
    const positions = geometry.attributes.position.array;
    const original = this.geometricShape.userData.originalVertices;
    
    for (let i = 0; i < positions.length; i += 3) {
      // Add sinusoidal displacement
      const displacement = Math.sin(time * 2 + i * 0.01) * 
                          this.config.geometric.morphSpeed * 10;
      
      positions[i] = original[i] + displacement;
      positions[i + 1] = original[i + 1] + displacement * 0.8;
      positions[i + 2] = original[i + 2] + displacement * 0.6;
    }
    
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  
  /**
   * Update particle system
   */
  updateParticleSystem(time) {
    if (!this.particleSystem || !this.particleSystem.material) return;
    
    // Update shader uniform
    this.particleSystem.material.uniforms.time.value = time;
    
    // Emit new particles
    if (this.particleSystem.userData.trails) {
      this.updateParticleTrails(time);
    }
  }
  
  /**
   * Update particle trails
   */
  updateParticleTrails(time) {
    // This would create trailing effects for particles
    // Simplified implementation
  }
  
  /**
   * Update abstract field
   */
  updateAbstractField(time) {
    if (!this.abstractField || !this.abstractField.material) return;
    
    this.abstractField.material.uniforms.time.value = time * 
      this.config.abstract.animationSpeed;
  }
  
  /**
   * Update visualization based on intent state
   */
  updateVisualization() {
    if (!this.state.currentIntent) return;
    
    // Highlight current intent in network
    if (this.network) {
      this.highlightCurrentIntent();
    }
    
    // Update flow based on cognitive load
    if (this.flowField) {
      this.updateFlowBasedOnLoad();
    }
    
    // Update geometric shape based on focus
    if (this.geometricShape) {
      this.updateShapeBasedOnFocus();
    }
    
    // Update predictions visualization
    if (this.config.showPredictions) {
      this.showPredictions();
    }
  }
  
  /**
   * Highlight current intent in network
   */
  highlightCurrentIntent() {
    this.network.children.forEach(child => {
      if (child instanceof THREE.Mesh && child.userData) {
        const isCurrent = child.userData.state === this.state.currentIntent;
        
        if (isCurrent) {
          // Highlight current intent
          child.material.emissiveIntensity = 0.5 + this.state.focusLevel * 0.5;
          child.scale.setScalar(1.2);
          
          // Pulse effect
          const pulse = Math.sin(performance.now() * 0.005) * 0.1 + 1;
          child.scale.multiplyScalar(pulse);
          
          // Update outline pass selection
          if (this.outlinePass) {
            this.outlinePass.selectedObjects = [child];
          }
        } else {
          // Dim other intents
          child.material.emissiveIntensity = 0.1;
          child.scale.setScalar(1.0);
        }
      }
    });
  }
  
  /**
   * Update flow based on cognitive load
   */
  updateFlowBasedOnLoad() {
    if (!this.flowField || !this.config.flow) return;
    
    // Adjust flow velocity based on cognitive load
    this.config.flow.velocity = 0.5 + this.state.cognitiveLoad;
    this.config.flow.curl = 0.3 + this.state.cognitiveLoad * 0.4;
  }
  
  /**
   * Update shape based on focus
   */
  updateShapeBasedOnFocus() {
    if (!this.geometricShape) return;
    
    // Change shape complexity based on focus
    this.config.geometric.morphSpeed = 0.01 + this.state.focusLevel * 0.02;
    
    // Change color based on intent
    if (this.geometricShape.material) {
      const intentColor = this.config.intentStates[this.state.currentIntent]?.color || '#4488ff';
      this.geometricShape.material.color.set(intentColor);
    }
  }
  
  /**
   * Show predictions
   */
  showPredictions() {
    if (!this.state.intentProbabilities.size) return;
    
    // Update network nodes with prediction probabilities
    if (this.network) {
      this.network.children.forEach(child => {
        if (child instanceof THREE.Mesh && child.userData) {
          const probability = this.state.intentProbabilities.get(child.userData.state) || 0;
          child.userData.activation = probability;
          
          // Scale based on probability
          const baseScale = child.userData.state === this.state.currentIntent ? 1.2 : 1.0;
          child.scale.setScalar(baseScale * (1 + probability * 0.3));
          
          // Color based on probability
          if (probability > 0.3) {
            const colorScale = chroma.scale(['#444444', '#ff4444']);
            const color = colorScale(probability).hex();
            child.material.emissive.set(color);
          }
        }
      });
    }
  }
  
  /**
   * Update info HUD
   */
  updateInfoHUD() {
    if (!this.infoHUD) return;
    
    // Update current intent
    const currentIntentEl = document.getElementById('current-intent');
    if (currentIntentEl && this.state.currentIntent) {
      const intentConfig = this.config.intentStates[this.state.currentIntent];
      currentIntentEl.innerHTML = `
        <span style="color: ${intentConfig.color}">
          ${intentConfig.icon} ${this.state.currentIntent.charAt(0).toUpperCase() + this.state.currentIntent.slice(1)}
        </span>
      `;
    }
    
    // Update focus level
    const focusLevelEl = document.getElementById('focus-level');
    if (focusLevelEl) {
      focusLevelEl.textContent = this.state.focusLevel.toFixed(2);
      focusLevelEl.style.color = this.getColorForValue(this.state.focusLevel);
    }
    
    // Update cognitive load
    const cognitiveLoadEl = document.getElementById('cognitive-load');
    if (cognitiveLoadEl) {
      cognitiveLoadEl.textContent = this.state.cognitiveLoad.toFixed(2);
      cognitiveLoadEl.style.color = this.getColorForValue(this.state.cognitiveLoad);
    }
    
    // Update predictions
    const predictionListEl = document.getElementById('prediction-list');
    if (predictionListEl && this.state.intentProbabilities.size > 0) {
      let html = '';
      
      Array.from(this.state.intentProbabilities.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .forEach(([intent, probability]) => {
          const intentConfig = this.config.intentStates[intent];
          const percentage = (probability * 100).toFixed(0);
          
          html += `
            <div style="margin-top: 3px; font-size: 12px;">
              <span style="color: ${intentConfig.color}">${intentConfig.icon}</span>
              ${intent}: <span style="color: #4ECDC4">${percentage}%</span>
            </div>
          `;
        });
      
      predictionListEl.innerHTML = html;
    }
  }
  
  /**
   * Get color for value (0-1)
   */
  getColorForValue(value) {
    const scale = chroma.scale(['#ff4444', '#ffff44', '#44ff44']);
    return scale(value).hex();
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
  }
  
  handleMouseMove(event) {
    if (!this.config.interactive) return;
    
    // Raycast for hover effects
    const mouse = new THREE.Vector2();
    const rect = this.canvas.getBoundingClientRect();
    
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, this.camera);
    
    // Check for intersections
    if (this.network) {
      const intersects = raycaster.intersectObjects(this.network.children, true);
      
      if (intersects.length > 0) {
        const intersect = intersects[0];
        const node = intersect.object;
        
        if (node.userData && node.userData.state) {
          this.state.hoveredNode = node;
          this.events.emit('nodeHover', {
            state: node.userData.state,
            position: intersect.point
          });
          
          // Visual feedback
          node.material.emissiveIntensity = 0.8;
        }
      } else {
        // Reset hover effects
        if (this.state.hoveredNode) {
          this.state.hoveredNode.material.emissiveIntensity = 0.1;
          this.state.hoveredNode = null;
        }
      }
    }
  }
  
  handleClick(event) {
    if (!this.config.interactive || !this.config.selectionEnabled) return;
    
    const mouse = new THREE.Vector2();
    const rect = this.canvas.getBoundingClientRect();
    
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, this.camera);
    
    if (this.network) {
      const intersects = raycaster.intersectObjects(this.network.children, true);
      
      if (intersects.length > 0) {
        const intersect = intersects[0];
        const node = intersect.object;
        
        if (node.userData && node.userData.state) {
          this.state.selectedNode = node;
          const selectedState = node.userData.state;
          
          // Update current intent
          this.updateIntent(selectedState);
          
          this.events.emit('nodeSelected', {
            state: selectedState,
            position: intersect.point
          });
        }
      }
    }
  }
  
  handleWheel(event) {
    if (!this.config.interactive) return;
    
    event.preventDefault();
    
    // Zoom with mouse wheel
    const delta = event.deltaY > 0 ? 0.9 : 1.1;
    this.camera.zoom *= delta;
    this.camera.zoom = Math.max(0.1, Math.min(10, this.camera.zoom));
    this.camera.updateProjectionMatrix();
  }
  
  handleKeyDown(event) {
    switch (event.key) {
      case ' ':
        // Reset view
        this.resetView();
        break;
      case 'v':
        // Toggle visualization mode
        this.toggleVisualizationMode();
        break;
      case 'c':
        // Capture screenshot
        this.captureScreenshot();
        break;
      case 'p':
        // Toggle predictions
        this.config.showPredictions = !this.config.showPredictions;
        break;
    }
  }
  
  /**
   * Reset view
   */
  resetView() {
    this.camera.position.set(0, 0, 500);
    this.camera.rotation.set(0, 0, 0);
    this.controls.reset();
  }
  
  /**
   * Toggle visualization mode
   */
  toggleVisualizationMode() {
    const modes = ['network', 'flow', 'geometric', 'particle', 'abstract'];
    const currentIndex = modes.indexOf(this.config.mode);
    const nextIndex = (currentIndex + 1) % modes.length;
    
    this.config.mode = modes[nextIndex];
    this.switchVisualizationMode(this.config.mode);
  }
  
  /**
   * Switch visualization mode
   */
  switchVisualizationMode(mode) {
    // Remove current visualization
    if (this.network) {
      this.scene.remove(this.network);
      this.network = null;
    }
    
    if (this.flowField) {
      this.scene.remove(this.flowField);
      this.flowField = null;
    }
    
    if (this.geometricShape) {
      this.scene.remove(this.geometricShape);
      this.geometricShape = null;
    }
    
    if (this.particleSystem) {
      this.scene.remove(this.particleSystem);
      this.particleSystem = null;
    }
    
    if (this.abstractField) {
      this.scene.remove(this.abstractField);
      this.abstractField = null;
    }
    
    // Create new visualization
    this.createVisualization();
  }
  
  /**
   * Capture screenshot
   */
  captureScreenshot() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `eidolon-intent-${timestamp}.png`;
    
    this.renderer.domElement.toBlob((blob) => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      link.click();
    });
  }
  
  /**
   * Update intent state
   */
  updateIntent(newIntent, data = {}) {
    const previousIntent = this.state.currentIntent;
    this.state.currentIntent = newIntent;
    
    // Add to history
    this.state.intentHistory.push({
      intent: newIntent,
      timestamp: Date.now(),
      data
    });
    
    // Keep history size limited
    if (this.state.intentHistory.length > this.config.historySize) {
      this.state.intentHistory.shift();
    }
    
    // Update transition matrix
    if (previousIntent) {
      this.predictiveModel.update(previousIntent, newIntent);
    }
    
    // Calculate new predictions
    this.calculatePredictions();
    
    // Update decision path
    this.state.decisionPath.push({
      from: previousIntent,
      to: newIntent,
      timestamp: Date.now()
    });
    
    // Emit event
    this.events.emit('intentChanged', {
      previous: previousIntent,
      current: newIntent,
      data
    });
    
    console.log(`[Eidolon Intent] Intent changed: ${previousIntent || 'None'} -> ${newIntent}`);
  }
  
  /**
   * Calculate predictions
   */
  calculatePredictions() {
    if (!this.state.currentIntent || !this.predictiveModel) return;
    
    const predictions = this.predictiveModel.predict(
      this.state.currentIntent,
      this.state.intentHistory
    );
    
    // Update probabilities
    this.state.intentProbabilities.clear();
    predictions.forEach(pred => {
      this.state.intentProbabilities.set(pred.state, pred.probability);
    });
    
    // Update prediction path
    this.state.predictionPath = predictions
      .slice(0, this.config.predictionHorizon)
      .map(p => p.state);
  }
  
  /**
   * Update cognitive metrics
   */
  updateMetrics(metrics) {
    if (metrics.focusLevel !== undefined) {
      this.state.focusLevel = metrics.focusLevel;
    }
    
    if (metrics.cognitiveLoad !== undefined) {
      this.state.cognitiveLoad = metrics.cognitiveLoad;
    }
    
    if (metrics.attentionScore !== undefined) {
      // Map attention to focus level
      this.state.focusLevel = metrics.attentionScore * 0.8 + this.state.focusLevel * 0.2;
    }
    
    this.events.emit('metricsUpdated', { metrics });
  }
  
  /**
   * Get current state
   */
  getState() {
    return {
      currentIntent: this.state.currentIntent,
      intentHistory: [...this.state.intentHistory],
      intentProbabilities: Array.from(this.state.intentProbabilities.entries()),
      focusLevel: this.state.focusLevel,
      cognitiveLoad: this.state.cognitiveLoad,
      decisionPath: [...this.state.decisionPath],
      predictionPath: [...this.state.predictionPath]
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
      intentHistorySize: this.state.intentHistory.length
    };
  }
  
  /**
   * Export visualization data
   */
  exportData() {
    const data = {
      config: this.config,
      state: this.getState(),
      performance: this.getPerformanceMetrics(),
      timestamp: Date.now()
    };
    
    return JSON.stringify(data, null, 2);
  }
  
  /**
   * Destroy visualizer
   */
  destroy() {
    console.log('[Eidolon Intent] Destroying visualizer...');
    
    // Stop rendering
    this.state.rendering = false;
    
    // Dispose Three.js resources
    if (this.renderer) {
      this.renderer.dispose();
    }
    
    // Remove UI elements
    if (this.infoHUD) {
      document.body.removeChild(this.infoHUD);
    }
    
    const controls = document.getElementById('eidolon-intent-controls');
    if (controls) {
      document.body.removeChild(controls);
    }
    
    // Remove canvas
    if (this.canvas && this.canvas.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas);
    }
    
    console.log('[Eidolon Intent] Visualizer destroyed');
  }
}

// Export factory function
function createIntentVisualizer(config = {}) {
  return new IntentVisualizer(config);
}

// Export class
export { IntentVisualizer, createIntentVisualizer };