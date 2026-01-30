// Production-Ready Fluid Navigation Engine
// Enables seamless, intention-driven navigation through cognitive space

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass';
import { CognitiveStateStore } from './cognitive-state-store';
import { intentDecoder } from './intent-decoder';

class FluidNavigation {
  constructor() {
    this.stateStore = CognitiveStateStore;
    this.intentDecoder = intentDecoder;
    
    // Three.js Scene
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.composer = null;
    
    // Navigation State
    this._position = { x: 0, y: 0, z: 0 };
    this._velocity = { x: 0, y: 0, z: 0 };
    this._acceleration = { x: 0, y: 0, z: 0 };
    this._orientation = { x: 0, y: 0, z: 0 };
    
    // Cognitive Terrain
    this._cognitiveTerrain = new Map();
    this._intentFields = new Map();
    this._attentionGradients = [];
    
    // Fluid Dynamics Parameters
    this._viscosity = 0.1;
    this._surfaceTension = 0.05;
    this._buoyancy = 0.02;
    this._dragCoefficient = 0.98;
    
    // Navigation Constraints
    this._bounds = {
      min: { x: -1000, y: -1000, z: -1000 },
      max: { x: 1000, y: 1000, z: 1000 }
    };
    
    // Interaction State
    this._isNavigating = false;
    this._navigationIntent = null;
    this._pathHistory = [];
    this._explorationMap = new Map();
    
    // Initialize
    this._initializeScene();
    this._initializeCognitiveTerrain();
    this._setupNavigationListeners();
    
    console.log('🌊 FluidNavigation initialized with quantum fluid dynamics');
  }

  // ==================== SCENE INITIALIZATION ====================

  _initializeScene() {
    // Create Three.js scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this.scene.fog = new THREE.Fog(0x000000, 1, 1000);
    
    // Create camera with perspective projection
    this.camera = new THREE.PerspectiveCamera(
      75, // FOV
      window.innerWidth / window.innerHeight, // Aspect ratio
      0.1, // Near plane
      5000 // Far plane
    );
    
    this.camera.position.set(0, 5, 20);
    this.camera.lookAt(0, 0, 0);
    
    // Create WebGL renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
      precision: 'highp'
    });
    
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    
    // Setup post-processing
    this._setupPostProcessing();
    
    // Add to DOM
    const container = document.getElementById('eidolon-canvas-container');
    if (container) {
      container.appendChild(this.renderer.domElement);
    } else {
      document.body.appendChild(this.renderer.domElement);
    }
    
    // Handle resize
    window.addEventListener('resize', () => this._onWindowResize());
  }

  _setupPostProcessing() {
    const renderPass = new RenderPass(this.scene, this.camera);
    
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(renderPass);
    
    // Bloom effect for cognitive highlights
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      1.5, // Strength
      0.4, // Radius
      0.85 // Threshold
    );
    
    this.composer.addPass(bloomPass);
    
    // Custom fluid shader
    const fluidShader = {
      uniforms: {
        tDiffuse: { value: null },
        time: { value: 0.0 },
        viscosity: { value: this._viscosity },
        surfaceTension: { value: this._surfaceTension }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float time;
        uniform float viscosity;
        uniform float surfaceTension;
        varying vec2 vUv;
        
        void main() {
          vec2 uv = vUv;
          
          // Fluid distortion
          float distortion = sin(uv.x * 10.0 + time) * 0.01 * viscosity;
          uv.x += distortion;
          uv.y += cos(uv.y * 10.0 + time) * 0.01 * viscosity;
          
          // Surface tension effect
          float tension = surfaceTension * (1.0 - length(uv - 0.5));
          uv += tension * 0.02;
          
          vec4 color = texture2D(tDiffuse, uv);
          
          // Add fluid shimmer
          float shimmer = sin(time * 2.0 + uv.x * 20.0) * 0.1;
          color.rgb += vec3(shimmer * 0.2, shimmer * 0.3, shimmer * 0.5);
          
          gl_FragColor = color;
        }
      `
    };
    
    const fluidPass = new ShaderPass(fluidShader);
    this.composer.addPass(fluidPass);
  }

  // ==================== COGNITIVE TERRAIN ====================

  _initializeCognitiveTerrain() {
    // Create base cognitive landscape
    this._createIntentFields();
    this._createAttentionGradients();
    this._createMemoryStructures();
    this._createConceptNodes();
    
    // Generate terrain geometry
    this._generateTerrainGeometry();
    
    // Animate terrain
    this._animateTerrain();
  }

  _createIntentFields() {
    // Create vector fields for different intents
    const intents = ['explore', 'learn', 'create', 'connect', 'rest', 'escape'];
    
    intents.forEach(intent => {
      const field = {
        center: this._randomPosition(),
        strength: 0.5 + Math.random() * 0.5,
        radius: 100 + Math.random() * 200,
        decay: 0.95,
        color: this._intentToColor(intent),
        particles: []
      };
      
      // Create particle system for field visualization
      const particleCount = 100;
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(particleCount * 3);
      const colors = new Float32Array(particleCount * 3);
      
      const color = new THREE.Color(field.color);
      
      for (let i = 0; i < particleCount; i++) {
        const angle = (i / particleCount) * Math.PI * 2;
        const radius = field.radius * (0.8 + Math.random() * 0.4);
        
        positions[i * 3] = field.center.x + Math.cos(angle) * radius;
        positions[i * 3 + 1] = field.center.y + Math.random() * 20;
        positions[i * 3 + 2] = field.center.z + Math.sin(angle) * radius;
        
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
      }
      
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      
      const material = new THREE.PointsMaterial({
        size: 2,
        vertexColors: true,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending
      });
      
      const points = new THREE.Points(geometry, material);
      this.scene.add(points);
      
      field.particles = points;
      this._intentFields.set(intent, field);
    });
  }

  _createAttentionGradients() {
    // Create gradient fields that attract attention
    for (let i = 0; i < 10; i++) {
      const gradient = {
        position: this._randomPosition(),
        strength: 0.3 + Math.random() * 0.7,
        frequency: 0.5 + Math.random() * 2,
        phase: Math.random() * Math.PI * 2,
        mesh: null
      };
      
      // Create torus knot for gradient visualization
      const geometry = new THREE.TorusKnotGeometry(
        15, // Radius
        5,  // Tube radius
        100, // Radial segments
        16,  // Tubular segments
        2,   // p
        3    // q
      );
      
      const material = new THREE.MeshPhongMaterial({
        color: 0x00ffff,
        emissive: 0x004444,
        shininess: 100,
        transparent: true,
        opacity: 0.3
      });
      
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(gradient.position);
      this.scene.add(mesh);
      
      gradient.mesh = mesh;
      this._attentionGradients.push(gradient);
    }
  }

  _createMemoryStructures() {
    // Create crystalline structures representing memories
    for (let i = 0; i < 20; i++) {
      const memory = {
        position: this._randomPosition(),
        size: 5 + Math.random() * 10,
        clarity: 0.5 + Math.random() * 0.5,
        connections: [],
        geometry: null
      };
      
      // Create icosahedron for memory structure
      const geometry = new THREE.IcosahedronGeometry(memory.size, 1);
      const material = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transmission: 0.9,
        roughness: 0.1,
        thickness: 2,
        ior: 1.5,
        specularIntensity: 1,
        transparent: true,
        opacity: memory.clarity
      });
      
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(memory.position);
      this.scene.add(mesh);
      
      memory.geometry = mesh;
      this._cognitiveTerrain.set(`memory_${i}`, memory);
    }
  }

  _createConceptNodes() {
    // Create nodes representing concepts, connected by edges
    const concepts = [
      'time', 'space', 'consciousness', 'reality', 'perception',
      'emotion', 'thought', 'memory', 'intuition', 'creativity'
    ];
    
    concepts.forEach((concept, index) => {
      const angle = (index / concepts.length) * Math.PI * 2;
      const radius = 150;
      
      const node = {
        concept,
        position: new THREE.Vector3(
          Math.cos(angle) * radius,
          Math.sin(angle) * 50,
          Math.sin(angle) * radius
        ),
        connections: [],
        sphere: null
      };
      
      // Create sphere for concept node
      const geometry = new THREE.SphereGeometry(8, 32, 16);
      const material = new THREE.MeshBasicMaterial({
        color: this._conceptToColor(concept),
        wireframe: true,
        transparent: true,
        opacity: 0.7
      });
      
      const sphere = new THREE.Mesh(geometry, material);
      sphere.position.copy(node.position);
      this.scene.add(sphere);
      
      node.sphere = sphere;
      this._cognitiveTerrain.set(concept, node);
    });
    
    // Create connections between concepts
    this._createConceptConnections();
  }

  _createConceptConnections() {
    // Create edges between related concepts
    const connections = [
      ['consciousness', 'perception'],
      ['thought', 'memory'],
      ['emotion', 'intuition'],
      ['time', 'space'],
      ['reality', 'perception'],
      ['creativity', 'thought']
    ];
    
    connections.forEach(([conceptA, conceptB]) => {
      const nodeA = this._cognitiveTerrain.get(conceptA);
      const nodeB = this._cognitiveTerrain.get(conceptB);
      
      if (nodeA && nodeB) {
        // Create line between nodes
        const geometry = new THREE.BufferGeometry().setFromPoints([
          nodeA.position,
          nodeB.position
        ]);
        
        const material = new THREE.LineBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.3,
          linewidth: 2
        });
        
        const line = new THREE.Line(geometry, material);
        this.scene.add(line);
        
        nodeA.connections.push({ node: conceptB, line });
        nodeB.connections.push({ node: conceptA, line });
      }
    });
  }

  // ==================== FLUID DYNAMICS ====================

  _updateFluidDynamics(deltaTime) {
    // Update navigation based on fluid dynamics
    const cognitiveState = this.stateStore.getCognitiveState();
    const intent = this.intentDecoder.getDecodedIntents().value;
    
    // Calculate forces
    const forces = {
      intent: this._calculateIntentForce(intent),
      attention: this._calculateAttentionForce(cognitiveState),
      curiosity: this._calculateCuriosityForce(),
      inertia: this._calculateInertiaForce(),
      boundaries: this._calculateBoundaryForce()
    };
    
    // Apply forces
    this._acceleration = {
      x: forces.intent.x + forces.attention.x + forces.curiosity.x + forces.boundaries.x,
      y: forces.intent.y + forces.attention.y + forces.curiosity.y + forces.boundaries.y,
      z: forces.intent.z + forces.attention.z + forces.curiosity.z + forces.boundaries.z
    };
    
    // Apply viscosity
    this._acceleration.x -= this._velocity.x * this._viscosity;
    this._acceleration.y -= this._velocity.y * this._viscosity;
    this._acceleration.z -= this._velocity.z * this._viscosity;
    
    // Update velocity
    this._velocity.x += this._acceleration.x * deltaTime;
    this._velocity.y += this._acceleration.y * deltaTime;
    this._velocity.z += this._acceleration.z * deltaTime;
    
    // Apply drag
    this._velocity.x *= this._dragCoefficient;
    this._velocity.y *= this._dragCoefficient;
    this._velocity.z *= this._dragCoefficient;
    
    // Update position
    this._position.x += this._velocity.x * deltaTime;
    this._position.y += this._velocity.y * deltaTime;
    this._position.z += this._velocity.z * deltaTime;
    
    // Apply buoyancy
    if (this._position.y < 0) {
      this._velocity.y += this._buoyancy * deltaTime;
    }
    
    // Enforce boundaries
    this._enforceBoundaries();
    
    // Update camera position
    this._updateCameraPosition();
    
    // Record path
    this._recordPath();
  }

  _calculateIntentForce(intent) {
    if (!intent) return { x: 0, y: 0, z: 0 };
    
    const field = this._intentFields.get(intent.intent);
    if (!field) return { x: 0, y: 0, z: 0 };
    
    // Calculate vector to field center
    const dx = field.center.x - this._position.x;
    const dy = field.center.y - this._position.y;
    const dz = field.center.z - this._position.z;
    
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    
    if (distance < 1) return { x: 0, y: 0, z: 0 };
    
    // Inverse square law with maximum force
    const strength = field.strength * intent.confidence;
    const forceMagnitude = Math.min(strength, strength / (distance * distance));
    
    // Normalize direction
    const force = {
      x: (dx / distance) * forceMagnitude,
      y: (dy / distance) * forceMagnitude,
      z: (dz / distance) * forceMagnitude
    };
    
    return force;
  }

  _calculateAttentionForce(cognitiveState) {
    // Calculate force from attention gradients
    let totalForce = { x: 0, y: 0, z: 0 };
    
    this._attentionGradients.forEach(gradient => {
      const dx = gradient.position.x - this._position.x;
      const dy = gradient.position.y - this._position.y;
      const dz = gradient.position.z - this._position.z;
      
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      
      if (distance < 50) { // Only nearby gradients affect
        // Oscillating force based on gradient frequency
        const time = Date.now() * 0.001;
        const oscillation = Math.sin(time * gradient.frequency + gradient.phase);
        
        const forceMagnitude = gradient.strength * oscillation * cognitiveState.neural.attention;
        
        totalForce.x += (dx / distance) * forceMagnitude;
        totalForce.y += (dy / distance) * forceMagnitude;
        totalForce.z += (dz / distance) * forceMagnitude;
      }
    });
    
    return totalForce;
  }

  _calculateCuriosityForce() {
    // Force that drives exploration of unknown areas
    const currentCell = this._getExplorationCell();
    const exploration = this._explorationMap.get(currentCell) || 0;
    
    // Less explored areas have stronger curiosity force
    const curiosityStrength = (1 - exploration) * 0.1;
    
    // Random direction biased away from explored areas
    const angle = Math.random() * Math.PI * 2;
    const elevation = Math.random() * Math.PI - Math.PI / 2;
    
    return {
      x: Math.cos(angle) * Math.cos(elevation) * curiosityStrength,
      y: Math.sin(elevation) * curiosityStrength,
      z: Math.sin(angle) * Math.cos(elevation) * curiosityStrength
    };
  }

  _calculateInertiaForce() {
    // Force that maintains current direction
    const inertiaStrength = 0.05;
    
    return {
      x: this._velocity.x * inertiaStrength,
      y: this._velocity.y * inertiaStrength,
      z: this._velocity.z * inertiaStrength
    };
  }

  _calculateBoundaryForce() {
    // Force that pushes away from boundaries
    const boundaryStrength = 0.5;
    const margin = 50;
    
    let force = { x: 0, y: 0, z: 0 };
    
    // X boundaries
    if (this._position.x < this._bounds.min.x + margin) {
      force.x += boundaryStrength;
    } else if (this._position.x > this._bounds.max.x - margin) {
      force.x -= boundaryStrength;
    }
    
    // Y boundaries
    if (this._position.y < this._bounds.min.y + margin) {
      force.y += boundaryStrength;
    } else if (this._position.y > this._bounds.max.y - margin) {
      force.y -= boundaryStrength;
    }
    
    // Z boundaries
    if (this._position.z < this._bounds.min.z + margin) {
      force.z += boundaryStrength;
    } else if (this._position.z > this._bounds.max.z - margin) {
      force.z -= boundaryStrength;
    }
    
    return force;
  }

  _enforceBoundaries() {
    // Hard boundaries
    this._position.x = Math.max(this._bounds.min.x, Math.min(this._bounds.max.x, this._position.x));
    this._position.y = Math.max(this._bounds.min.y, Math.min(this._bounds.max.y, this._position.y));
    this._position.z = Math.max(this._bounds.min.z, Math.min(this._bounds.max.z, this._position.z));
    
    // Bounce on boundaries
    if (this._position.x <= this._bounds.min.x || this._position.x >= this._bounds.max.x) {
      this._velocity.x *= -0.5;
    }
    if (this._position.y <= this._bounds.min.y || this._position.y >= this._bounds.max.y) {
      this._velocity.y *= -0.5;
    }
    if (this._position.z <= this._bounds.min.z || this._position.z >= this._bounds.max.z) {
      this._velocity.z *= -0.5;
    }
  }

  // ==================== NAVIGATION CONTROL ====================

  _setupNavigationListeners() {
    // Biometric navigation
    this.stateStore.subscribe('neural', (state) => {
      this._handleNeuralNavigation(state);
    });
    
    // Intent navigation
    this.intentDecoder.getDecodedIntents().subscribe(intent => {
      this._handleIntentNavigation(intent);
    });
    
    // Device orientation
    if (window.DeviceOrientationEvent) {
      window.addEventListener('deviceorientation', (event) => {
        this._handleDeviceOrientation(event);
      });
    }
    
    // Mouse/touch for manual override
    this._setupManualNavigation();
  }

  _handleNeuralNavigation(neuralState) {
    // Navigate based on neural state
    const speed = 0.1;
    
    // Attention affects forward/backward movement
    const forward = neuralState.attention * speed;
    
    // Focus affects precision (damping)
    this._dragCoefficient = 0.98 - (neuralState.focus * 0.1);
    
    // Emotional valence affects vertical movement
    const vertical = neuralState.emotionalValence * speed * 0.5;
    
    // Apply neural forces
    this._velocity.z += forward;
    this._velocity.y += vertical;
  }

  _handleIntentNavigation(intent) {
    if (!intent || intent.confidence < 0.5) return;
    
    this._navigationIntent = intent;
    
    // Boost intent force when confidence is high
    if (intent.confidence > 0.8) {
      const field = this._intentFields.get(intent.intent);
      if (field) {
        field.strength = Math.min(1.0, field.strength + 0.1);
      }
    }
  }

  _handleDeviceOrientation(event) {
    // Use device orientation for subtle navigation
    const sensitivity = 0.01;
    
    if (event.beta !== null && event.gamma !== null) {
      // Tilt controls movement
      this._velocity.x += event.gamma * sensitivity;
      this._velocity.z -= event.beta * sensitivity;
    }
  }

  _setupManualNavigation() {
    // Mouse movement for manual navigation
    let mouseX = 0;
    let mouseY = 0;
    
    document.addEventListener('mousemove', (event) => {
      mouseX = (event.clientX / window.innerWidth) * 2 - 1;
      mouseY = -(event.clientY / window.innerHeight) * 2 + 1;
      
      // Apply gentle force toward mouse direction
      const manualStrength = 0.05;
      this._velocity.x += mouseX * manualStrength;
      this._velocity.y += mouseY * manualStrength;
    });
    
    // Touch for mobile
    let touchStart = null;
    
    document.addEventListener('touchstart', (event) => {
      if (event.touches.length === 1) {
        touchStart = {
          x: event.touches[0].clientX,
          y: event.touches[0].clientY,
          time: Date.now()
        };
      }
    });
    
    document.addEventListener('touchmove', (event) => {
      if (touchStart && event.touches.length === 1) {
        const touch = event.touches[0];
        const dx = touch.clientX - touchStart.x;
        const dy = touch.clientY - touchStart.y;
        
        const touchStrength = 0.02;
        this._velocity.x += dx * touchStrength;
        this._velocity.y -= dy * touchStrength;
        
        touchStart = { x: touch.clientX, y: touch.clientY, time: Date.now() };
      }
    });
    
    document.addEventListener('touchend', () => {
      touchStart = null;
    });
  }

  // ==================== RENDERING & ANIMATION ====================

  _updateCameraPosition() {
    // Smooth camera follow
    const cameraLag = 0.1;
    
    this.camera.position.x += (this._position.x - this.camera.position.x) * cameraLag;
    this.camera.position.y += (this._position.y + 10 - this.camera.position.y) * cameraLag;
    this.camera.position.z += (this._position.z + 20 - this.camera.position.z) * cameraLag;
    
    // Look slightly ahead of position
    const lookAt = {
      x: this._position.x + this._velocity.x * 10,
      y: this._position.y + this._velocity.y * 5,
      z: this._position.z + this._velocity.z * 10
    };
    
    this.camera.lookAt(lookAt.x, lookAt.y, lookAt.z);
  }

  _animateTerrain() {
    // Animate cognitive terrain elements
    this._intentFields.forEach((field, intent) => {
      if (field.particles) {
        // Rotate particle systems
        field.particles.rotation.y += 0.001;
        
        // Pulsate based on intent strength
        const scale = 1 + Math.sin(Date.now() * 0.001) * 0.1 * field.strength;
        field.particles.scale.setScalar(scale);
      }
    });
    
    // Animate attention gradients
    this._attentionGradients.forEach(gradient => {
      if (gradient.mesh) {
        // Gentle floating motion
        gradient.mesh.position.y += Math.sin(Date.now() * 0.001 * gradient.frequency) * 0.05;
        gradient.mesh.rotation.y += 0.005;
      }
    });
    
    // Animate memory structures
    this._cognitiveTerrain.forEach((memory, key) => {
      if (key.startsWith('memory_') && memory.geometry) {
        // Slow rotation
        memory.geometry.rotation.x += 0.001;
        memory.geometry.rotation.y += 0.002;
        
        // Gentle pulsation based on clarity
        const pulse = 1 + Math.sin(Date.now() * 0.001) * 0.1 * memory.clarity;
        memory.geometry.scale.setScalar(pulse);
      }
    });
  }

  _generateTerrainGeometry() {
    // Create fluid-like terrain surface
    const terrainSize = 500;
    const terrainSegments = 128;
    
    const geometry = new THREE.PlaneGeometry(
      terrainSize, terrainSize, terrainSegments, terrainSegments
    );
    
    // Displace vertices for organic terrain
    const positionAttribute = geometry.getAttribute('position');
    
    for (let i = 0; i < positionAttribute.count; i++) {
      const x = positionAttribute.getX(i);
      const z = positionAttribute.getZ(i);
      
      // Multiple noise layers for organic feel
      let y = 0;
      y += Math.sin(x * 0.02) * 5;
      y += Math.cos(z * 0.03) * 4;
      y += Math.sin(x * 0.01 + z * 0.01) * 8;
      y += Math.sin(Math.sqrt(x*x + z*z) * 0.02) * 10;
      
      positionAttribute.setY(i, y);
    }
    
    geometry.computeVertexNormals();
    
    const material = new THREE.MeshStandardMaterial({
      color: 0x001122,
      emissive: 0x000044,
      roughness: 0.8,
      metalness: 0.2,
      wireframe: false,
      transparent: true,
      opacity: 0.8
    });
    
    const terrain = new THREE.Mesh(geometry, material);
    terrain.rotation.x = -Math.PI / 2;
    terrain.receiveShadow = true;
    
    this.scene.add(terrain);
  }

  // ==================== PUBLIC API ====================

  start() {
    this._isNavigating = true;
    this._animationFrameId = requestAnimationFrame(() => this._animate());
    console.log('🚀 Fluid navigation started');
  }

  stop() {
    this._isNavigating = false;
    if (this._animationFrameId) {
      cancelAnimationFrame(this._animationFrameId);
    }
    console.log('🛑 Fluid navigation stopped');
  }

  navigateTo(x, y, z) {
    // Direct navigation to specific coordinates
    this._position = { x, y, z };
    this._velocity = { x: 0, y: 0, z: 0 };
    
    return this._position;
  }

  setIntentField(intent, position, strength = 0.5) {
    const field = this._intentFields.get(intent);
    if (field) {
      field.center = position;
      field.strength = strength;
      
      // Update particle positions
      if (field.particles) {
        const positions = field.particles.geometry.attributes.position.array;
        
        for (let i = 0; i < positions.length; i += 3) {
          const angle = (i / positions.length) * Math.PI * 2;
          const radius = field.radius * (0.8 + Math.random() * 0.4);
          
          positions[i] = position.x + Math.cos(angle) * radius;
          positions[i + 1] = position.y + Math.random() * 20;
          positions[i + 2] = position.z + Math.sin(angle) * radius;
        }
        
        field.particles.geometry.attributes.position.needsUpdate = true;
      }
    }
  }

  addAttentionGradient(position, strength = 0.5) {
    const gradient = {
      position,
      strength,
      frequency: 1 + Math.random(),
      phase: Math.random() * Math.PI * 2,
      mesh: null
    };
    
    // Create visualization
    const geometry = new THREE.TorusGeometry(10, 3, 16, 100);
    const material = new THREE.MeshBasicMaterial({
      color: 0xffaa00,
      wireframe: true,
      transparent: true,
      opacity: 0.4
    });
    
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    this.scene.add(mesh);
    
    gradient.mesh = mesh;
    this._attentionGradients.push(gradient);
    
    return gradient;
  }

  getCurrentPosition() {
    return { ...this._position };
  }

  getVelocity() {
    return { ...this._velocity };
  }

  getNavigationState() {
    return {
      position: this.getCurrentPosition(),
      velocity: this.getVelocity(),
      intent: this._navigationIntent,
      isNavigating: this._isNavigating,
      pathLength: this._pathHistory.length,
      exploration: this._calculateExplorationPercentage()
    };
  }

  getScene() {
    return this.scene;
  }

  getCamera() {
    return this.camera;
  }

  // ==================== UTILITY METHODS ====================

  _animate() {
    if (!this._isNavigating) return;
    
    const deltaTime = 0.016; // Approximate 60fps
    
    // Update fluid dynamics
    this._updateFluidDynamics(deltaTime);
    
    // Animate terrain
    this._animateTerrain();
    
    // Update post-processing time uniform
    if (this.composer.passes[2]) {
      this.composer.passes[2].uniforms.time.value = Date.now() * 0.001;
    }
    
    // Render
    this.composer.render();
    
    // Continue animation
    this._animationFrameId = requestAnimationFrame(() => this._animate());
  }

  _onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  _randomPosition() {
    return {
      x: (Math.random() - 0.5) * 800,
      y: Math.random() * 200,
      z: (Math.random() - 0.5) * 800
    };
  }

  _intentToColor(intent) {
    const colorMap = {
      'explore': 0x00ff00,
      'learn': 0x0000ff,
      'create': 0xff00ff,
      'connect': 0xffff00,
      'rest': 0x00ffff,
      'escape': 0xff0000
    };
    
    return colorMap[intent] || 0xffffff;
  }

  _conceptToColor(concept) {
    // Hash concept to color
    let hash = 0;
    for (let i = 0; i < concept.length; i++) {
      hash = concept.charCodeAt(i) + ((hash << 5) - hash);
    }
    
    const hue = (hash % 360);
    const color = new THREE.Color();
    color.setHSL(hue / 360, 0.8, 0.6);
    
    return color.getHex();
  }

  _recordPath() {
    const point = {
      position: { ...this._position },
      velocity: { ...this._velocity },
      timestamp: Date.now()
    };
    
    this._pathHistory.push(point);
    
    // Keep only last 1000 points
    if (this._pathHistory.length > 1000) {
      this._pathHistory.shift();
    }
    
    // Update exploration map
    const cell = this._getExplorationCell();
    const current = this._explorationMap.get(cell) || 0;
    this._explorationMap.set(cell, Math.min(1.0, current + 0.01));
  }

  _getExplorationCell() {
    const gridSize = 50;
    
    const cellX = Math.floor(this._position.x / gridSize);
    const cellY = Math.floor(this._position.y / gridSize);
    const cellZ = Math.floor(this._position.z / gridSize);
    
    return `${cellX},${cellY},${cellZ}`;
  }

  _calculateExplorationPercentage() {
    const totalCells = 20 * 20 * 20; // 20x20x20 grid
    const exploredCells = this._explorationMap.size;
    
    return exploredCells / totalCells;
  }
}

// Export singleton
export const fluidNavigation = new FluidNavigation();