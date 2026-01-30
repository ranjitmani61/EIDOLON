/**
 * EIDOLON Flow Visualizer
 * Version: 3.4.2
 * 
 * Interactive 3D/2D visualization of user cognitive journeys
 * with real-time streaming and predictive path analysis
 */

const THREE = require('three');
const d3 = require('d3');
const dagre = require('dagre');
const cytoscape = require('cytoscape');
const cola = require('webcola');
const { CanvasRenderer, CanvasSequence } = require('@psychic-api/sequencer');

class FlowVisualizer {
  constructor(config = {}) {
    this.config = {
      // Rendering modes
      mode: '3d', // '3d', '2d', 'vr', 'ar'
      renderer: 'webgl', // 'webgl', 'canvas', 'svg'
      quality: 'high', // 'low', 'medium', 'high', 'ultra'
      
      // Visualization parameters
      nodeTypes: {
        'cognitive_state': { color: '#4285F4', size: 20 },
        'emotional_state': { color: '#EA4335', size: 18 },
        'attention_peak': { color: '#FBBC05', size: 24 },
        'drop_off': { color: '#34A853', size: 16 },
        'engagement': { color: '#8E44AD', size: 22 },
        'confusion': { color: '#E74C3C', size: 19 },
        'insight': { color: '#2ECC71', size: 26 }
      },
      
      // Animation
      animationSpeed: 1.0,
      particleEffects: true,
      realTimeUpdates: true,
      transitionDuration: 1000,
      
      // Interaction
      zoomable: true,
      pannable: true,
      selectable: true,
      draggable: true,
      highlightOnHover: true,
      
      // Performance
      maxNodes: 1000,
      maxEdges: 5000,
      frameRate: 60,
      memoryLimit: 1024 * 1024 * 256, // 256MB
      
      // Layout algorithms
      layout: {
        type: 'force', // 'force', 'hierarchical', 'radial', 'circular', 'cose'
        force: {
          gravity: 0.1,
          charge: -100,
          linkDistance: 100,
          linkStrength: 0.5
        },
        hierarchical: {
          direction: 'LR', // 'TB', 'BT', 'LR', 'RL'
          nodeSpacing: 100,
          levelSpacing: 200
        }
      },
      
      // Streaming
      streamBufferSize: 1000,
      updateInterval: 100,
      realTimeSmoothing: true,
      
      // Export
      exportFormats: ['png', 'svg', 'json', 'csv'],
      snapshotInterval: 30000,
      
      ...config
    };
    
    // State management
    this.state = {
      isInitialized: false,
      isRendering: false,
      isStreaming: false,
      currentJourney: null,
      journeys: new Map(),
      nodes: new Map(),
      edges: new Map(),
      selectedElement: null,
      viewport: {
        zoom: 1,
        center: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0 }
      },
      animation: {
        frameCount: 0,
        lastFrameTime: 0,
        fps: 0
      },
      performance: {
        renderTime: 0,
        memoryUsage: 0,
        nodeCount: 0,
        edgeCount: 0
      }
    };
    
    // Rendering components
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.canvas = null;
    this.context = null;
    
    // Three.js objects
    this.threeObjects = {
      scene: null,
      camera: null,
      renderer: null,
      controls: null
    };
    
    // D3 components
    this.d3Components = {
      svg: null,
      g: null,
      simulation: null
    };
    
    // Cytoscape instance
    this.cy = null;
    
    // Event system
    this.events = new EventEmitter();
    
    // Initialize
    this.init();
  }
  
  /**
   * Initialize the visualizer
   */
  async init() {
    console.log('[Eidolon Flow] Initializing Flow Visualizer...');
    
    try {
      // Create canvas
      this.createCanvas();
      
      // Initialize renderer based on mode
      await this.initRenderer();
      
      // Setup event listeners
      this.setupEventListeners();
      
      // Initialize layout engine
      this.initLayoutEngine();
      
      // Start render loop
      this.startRenderLoop();
      
      this.state.isInitialized = true;
      console.log('[Eidolon Flow] Visualizer initialized');
      this.events.emit('initialized');
      
    } catch (error) {
      console.error('[Eidolon Flow] Initialization failed:', error);
      this.events.emit('error', { type: 'initialization', error: error.message });
    }
  }
  
  /**
   * Create canvas element
   */
  createCanvas() {
    const container = document.getElementById(this.config.container) || document.body;
    
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'eidolon-flow-canvas';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.position = 'absolute';
    this.canvas.style.top = '0';
    this.canvas.style.left = '0';
    
    // Set dimensions
    this.updateCanvasSize();
    
    container.appendChild(this.canvas);
    this.context = this.canvas.getContext('2d' || 'webgl' || 'webgl2');
  }
  
  /**
   * Update canvas size
   */
  updateCanvasSize() {
    const container = this.canvas.parentElement;
    const width = container.clientWidth;
    const height = container.clientHeight;
    
    // Set canvas dimensions
    this.canvas.width = width * window.devicePixelRatio;
    this.canvas.height = height * window.devicePixelRatio;
    
    // Apply CSS dimensions
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    
    // Update camera if exists
    if (this.camera) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
    
    this.events.emit('resize', { width, height });
  }
  
  /**
   * Initialize renderer based on mode
   */
  async initRenderer() {
    switch (this.config.mode) {
      case '3d':
        await this.initThreeJS();
        break;
      case '2d':
        await this.initD3();
        break;
      case 'vr':
        await this.initWebVR();
        break;
      case 'ar':
        await this.initWebAR();
        break;
      default:
        await this.initD3();
    }
  }
  
  /**
   * Initialize Three.js for 3D visualization
   */
  async initThreeJS() {
    console.log('[Eidolon Flow] Initializing Three.js renderer');
    
    // Create scene
    this.threeObjects.scene = new THREE.Scene();
    this.threeObjects.scene.background = new THREE.Color(0x0a0a0a);
    
    // Create camera
    const width = this.canvas.width / window.devicePixelRatio;
    const height = this.canvas.height / window.devicePixelRatio;
    
    this.threeObjects.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 10000);
    this.threeObjects.camera.position.set(0, 0, 1000);
    
    // Create renderer
    this.threeObjects.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: this.config.quality !== 'low',
      alpha: true,
      powerPreference: 'high-performance'
    });
    
    this.threeObjects.renderer.setPixelRatio(window.devicePixelRatio);
    this.threeObjects.renderer.setSize(width, height);
    
    // Add controls
    this.initThreeJSControls();
    
    // Add lighting
    this.initThreeJSLighting();
    
    // Add grid helper
    const gridHelper = new THREE.GridHelper(1000, 100);
    gridHelper.material.opacity = 0.1;
    gridHelper.material.transparent = true;
    this.threeObjects.scene.add(gridHelper);
    
    // Add axes helper
    const axesHelper = new THREE.AxesHelper(500);
    this.threeObjects.scene.add(axesHelper);
    
    console.log('[Eidolon Flow] Three.js initialized');
  }
  
  /**
   * Initialize Three.js controls
   */
  initThreeJSControls() {
    if (typeof THREE.OrbitControls !== 'undefined') {
      this.threeObjects.controls = new THREE.OrbitControls(
        this.threeObjects.camera,
        this.threeObjects.renderer.domElement
      );
      
      this.threeObjects.controls.enableDamping = true;
      this.threeObjects.controls.dampingFactor = 0.05;
      this.threeObjects.controls.screenSpacePanning = false;
      this.threeObjects.controls.minDistance = 100;
      this.threeObjects.controls.maxDistance = 5000;
    }
  }
  
  /**
   * Initialize Three.js lighting
   */
  initThreeJSLighting() {
    // Ambient light
    const ambientLight = new THREE.AmbientLight(0x404040, 0.5);
    this.threeObjects.scene.add(ambientLight);
    
    // Directional light
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(1, 1, 1);
    this.threeObjects.scene.add(directionalLight);
    
    // Hemisphere light
    const hemisphereLight = new THREE.HemisphereLight(0xffffbb, 0x080820, 0.3);
    this.threeObjects.scene.add(hemisphereLight);
  }
  
  /**
   * Initialize D3 for 2D visualization
   */
  async initD3() {
    console.log('[Eidolon Flow] Initializing D3 renderer');
    
    const container = this.canvas.parentElement;
    
    // Create SVG
    this.d3Components.svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('class', 'eidolon-flow-svg');
    
    // Create main group
    this.d3Components.g = this.d3Components.svg.append('g');
    
    // Add zoom behavior
    if (this.config.zoomable) {
      const zoom = d3.zoom()
        .scaleExtent([0.1, 10])
        .on('zoom', (event) => {
          this.d3Components.g.attr('transform', event.transform);
        });
      
      this.d3Components.svg.call(zoom);
    }
    
    // Create force simulation
    this.initD3ForceSimulation();
    
    console.log('[Eidolon Flow] D3 initialized');
  }
  
  /**
   * Initialize D3 force simulation
   */
  initD3ForceSimulation() {
    this.d3Components.simulation = d3.forceSimulation()
      .force('link', d3.forceLink()
        .id(d => d.id)
        .distance(this.config.layout.force.linkDistance)
        .strength(this.config.layout.force.linkStrength)
      )
      .force('charge', d3.forceManyBody()
        .strength(this.config.layout.force.charge)
      )
      .force('center', d3.forceCenter(
        this.canvas.width / 2,
        this.canvas.height / 2
      ))
      .force('collision', d3.forceCollide()
        .radius(d => d.radius + 10)
      )
      .alphaDecay(0.05)
      .velocityDecay(0.4);
  }
  
  /**
   * Initialize WebVR
   */
  async initWebVR() {
    console.log('[Eidolon Flow] Initializing WebVR');
    
    // Check for WebVR support
    if (!navigator.getVRDisplays) {
      console.warn('[Eidolon Flow] WebVR not supported, falling back to 3D');
      return this.initThreeJS();
    }
    
    // Initialize Three.js with VR support
    await this.initThreeJS();
    
    // Enable VR
    this.threeObjects.renderer.vr.enabled = true;
    
    // Add VR button
    document.body.appendChild(THREE.VREffect.createButton(this.threeObjects.renderer));
    
    console.log('[Eidolon Flow] WebVR initialized');
  }
  
  /**
   * Initialize WebAR
   */
  async initWebAR() {
    console.log('[Eidolon Flow] Initializing WebAR');
    
    // Check for AR support
    if (!navigator.xr) {
      console.warn('[Eidolon Flow] WebXR not supported, falling back to 3D');
      return this.initThreeJS();
    }
    
    // Initialize Three.js with AR support
    await this.initThreeJS();
    
    // Enable AR
    this.threeObjects.renderer.xr.enabled = true;
    this.threeObjects.renderer.xr.setReferenceSpaceType('local');
    
    console.log('[Eidolon Flow] WebAR initialized');
  }
  
  /**
   * Initialize layout engine
   */
  initLayoutEngine() {
    // Initialize Cytoscape for complex layouts
    this.cy = cytoscape({
      container: this.canvas,
      style: [
        {
          selector: 'node',
          style: {
            'background-color': '#4285F4',
            'label': 'data(label)',
            'width': 'data(size)',
            'height': 'data(size)'
          }
        },
        {
          selector: 'edge',
          style: {
            'width': 2,
            'line-color': '#666',
            'target-arrow-color': '#666',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier'
          }
        }
      ],
      layout: {
        name: this.config.layout.type,
        ...this.config.layout[this.config.layout.type]
      }
    });
  }
  
  /**
   * Setup event listeners
   */
  setupEventListeners() {
    // Window resize
    window.addEventListener('resize', () => {
      this.updateCanvasSize();
    });
    
    // Canvas events
    this.canvas.addEventListener('click', (event) => {
      this.handleCanvasClick(event);
    });
    
    this.canvas.addEventListener('mousemove', (event) => {
      this.handleMouseMove(event);
    });
    
    this.canvas.addEventListener('wheel', (event) => {
      this.handleMouseWheel(event);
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
    const render = () => {
      if (!this.state.isRendering) return;
      
      const startTime = performance.now();
      
      // Update animation
      this.updateAnimation(startTime);
      
      // Render based on mode
      switch (this.config.mode) {
        case '3d':
        case 'vr':
        case 'ar':
          this.renderThreeJS();
          break;
        case '2d':
          this.renderD3();
          break;
      }
      
      // Calculate performance metrics
      const endTime = performance.now();
      this.state.performance.renderTime = endTime - startTime;
      this.state.animation.fps = 1000 / (endTime - this.state.animation.lastFrameTime);
      this.state.animation.lastFrameTime = endTime;
      this.state.animation.frameCount++;
      
      // Schedule next frame
      requestAnimationFrame(render);
    };
    
    this.state.isRendering = true;
    requestAnimationFrame(render);
  }
  
  /**
   * Update animation
   */
  updateAnimation(currentTime) {
    // Update nodes and edges
    if (this.state.isStreaming && this.config.realTimeUpdates) {
      this.updateRealTimeData();
    }
    
    // Update layout simulation
    if (this.d3Components.simulation) {
      this.d3Components.simulation.tick();
    }
    
    // Update particle effects
    if (this.config.particleEffects) {
      this.updateParticleEffects();
    }
  }
  
  /**
   * Render Three.js scene
   */
  renderThreeJS() {
    if (!this.threeObjects.renderer) return;
    
    // Update controls
    if (this.threeObjects.controls) {
      this.threeObjects.controls.update();
    }
    
    // Render scene
    this.threeObjects.renderer.render(
      this.threeObjects.scene,
      this.threeObjects.camera
    );
  }
  
  /**
   * Render D3 scene
   */
  renderD3() {
    if (!this.d3Components.svg) return;
    
    // Update nodes
    const nodes = this.d3Components.g.selectAll('.node')
      .data(Array.from(this.state.nodes.values()));
    
    // Enter new nodes
    const nodeEnter = nodes.enter()
      .append('g')
      .attr('class', 'node')
      .attr('transform', d => `translate(${d.x}, ${d.y})`)
      .call(d3.drag()
        .on('start', this.dragStarted.bind(this))
        .on('drag', this.dragged.bind(this))
        .on('end', this.dragEnded.bind(this))
      );
    
    // Add circle
    nodeEnter.append('circle')
      .attr('r', d => d.radius || 10)
      .attr('fill', d => d.color || '#4285F4')
      .attr('stroke', '#fff')
      .attr('stroke-width', 2);
    
    // Add label
    nodeEnter.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '.35em')
      .text(d => d.label)
      .style('fill', '#fff')
      .style('font-size', '12px')
      .style('pointer-events', 'none');
    
    // Update existing nodes
    nodes.attr('transform', d => `translate(${d.x}, ${d.y})`);
    
    // Remove old nodes
    nodes.exit().remove();
    
    // Update edges
    const edges = this.d3Components.g.selectAll('.edge')
      .data(Array.from(this.state.edges.values()));
    
    // Enter new edges
    const edgeEnter = edges.enter()
      .append('line')
      .attr('class', 'edge')
      .attr('stroke', '#666')
      .attr('stroke-width', 2)
      .attr('marker-end', 'url(#arrow)');
    
    // Update existing edges
    edges.attr('x1', d => d.source.x)
      .attr('y1', d => d.source.y)
      .attr('x2', d => d.target.x)
      .attr('y2', d => d.target.y);
    
    // Remove old edges
    edges.exit().remove();
  }
  
  /**
   * Load journey data
   */
  async loadJourney(journeyData) {
    console.log('[Eidolon Flow] Loading journey data');
    
    try {
      // Parse journey data
      const journey = this.parseJourneyData(journeyData);
      
      // Store journey
      this.state.currentJourney = journey;
      this.state.journeys.set(journey.id, journey);
      
      // Clear existing visualization
      this.clearVisualization();
      
      // Create nodes and edges
      await this.createJourneyVisualization(journey);
      
      // Apply layout
      await this.applyLayout();
      
      // Start streaming if real-time
      if (journey.realTime) {
        this.startStreaming(journey);
      }
      
      this.events.emit('journey_loaded', { journeyId: journey.id });
      
      return journey;
      
    } catch (error) {
      console.error('[Eidolon Flow] Failed to load journey:', error);
      this.events.emit('error', { type: 'journey_loading', error: error.message });
      throw error;
    }
  }
  
  /**
   * Parse journey data
   */
  parseJourneyData(data) {
    // Validate data structure
    if (!data.id || !data.nodes || !Array.isArray(data.nodes)) {
      throw new Error('Invalid journey data structure');
    }
    
    const journey = {
      id: data.id,
      nodes: data.nodes,
      edges: data.edges || [],
      metadata: data.metadata || {},
      metrics: data.metrics || {},
      realTime: data.realTime || false,
      streamingSource: data.streamingSource,
      createdAt: data.createdAt || new Date(),
      updatedAt: new Date()
    };
    
    // Validate and enrich nodes
    journey.nodes = journey.nodes.map((node, index) => ({
      id: node.id || `node_${index}`,
      label: node.label || `State ${index}`,
      type: node.type || 'cognitive_state',
      metrics: node.metrics || {},
      metadata: node.metadata || {},
      position: node.position || { x: 0, y: 0, z: 0 },
      radius: node.radius || this.config.nodeTypes[node.type]?.size || 10,
      color: node.color || this.config.nodeTypes[node.type]?.color || '#4285F4',
      ...node
    }));
    
    // Validate and enrich edges
    journey.edges = journey.edges.map((edge, index) => ({
      id: edge.id || `edge_${index}`,
      source: edge.source,
      target: edge.target,
      metrics: edge.metrics || {},
      metadata: edge.metadata || {},
      type: edge.type || 'transition',
      weight: edge.weight || 1,
      ...edge
    }));
    
    return journey;
  }
  
  /**
   * Create journey visualization
   */
  async createJourneyVisualization(journey) {
    // Create nodes
    for (const nodeData of journey.nodes) {
      await this.createNode(nodeData);
    }
    
    // Create edges
    for (const edgeData of journey.edges) {
      await this.createEdge(edgeData);
    }
    
    // Update performance metrics
    this.state.performance.nodeCount = this.state.nodes.size;
    this.state.performance.edgeCount = this.state.edges.size;
  }
  
  /**
   * Create a visual node
   */
  async createNode(nodeData) {
    const node = {
      ...nodeData,
      x: nodeData.position.x,
      y: nodeData.position.y,
      z: nodeData.position.z,
      vx: 0,
      vy: 0,
      vz: 0,
      fx: null,
      fy: null,
      fz: null
    };
    
    // Store node
    this.state.nodes.set(node.id, node);
    
    // Create visual representation based on mode
    switch (this.config.mode) {
      case '3d':
      case 'vr':
      case 'ar':
        await this.createThreeJSNode(node);
        break;
      case '2d':
        await this.createD3Node(node);
        break;
    }
    
    // Add to layout engine
    if (this.cy) {
      this.cy.add({
        group: 'nodes',
        data: {
          id: node.id,
          label: node.label,
          size: node.radius * 2,
          ...node
        },
        position: { x: node.x, y: node.y }
      });
    }
    
    this.events.emit('node_created', { node });
    
    return node;
  }
  
  /**
   * Create Three.js node
   */
  async createThreeJSNode(node) {
    if (!this.threeObjects.scene) return;
    
    // Create geometry based on node type
    let geometry;
    let material;
    
    switch (node.type) {
      case 'attention_peak':
        geometry = new THREE.SphereGeometry(node.radius, 32, 32);
        material = new THREE.MeshPhongMaterial({
          color: new THREE.Color(node.color),
          emissive: new THREE.Color(node.color).multiplyScalar(0.2),
          shininess: 100
        });
        break;
      case 'drop_off':
        geometry = new THREE.TetrahedronGeometry(node.radius);
        material = new THREE.MeshLambertMaterial({
          color: new THREE.Color(node.color),
          transparent: true,
          opacity: 0.8
        });
        break;
      default:
        geometry = new THREE.SphereGeometry(node.radius, 16, 16);
        material = new THREE.MeshLambertMaterial({
          color: new THREE.Color(node.color)
        });
    }
    
    // Create mesh
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(node.x, node.y, node.z);
    mesh.userData = { nodeId: node.id, type: 'node' };
    
    // Add glow effect for important nodes
    if (node.metrics.importance > 0.7) {
      const glowGeometry = new THREE.SphereGeometry(node.radius * 1.2, 16, 16);
      const glowMaterial = new THREE.MeshBasicMaterial({
        color: new THREE.Color(node.color),
        transparent: true,
        opacity: 0.3
      });
      
      const glow = new THREE.Mesh(glowGeometry, glowMaterial);
      mesh.add(glow);
    }
    
    // Add label
    if (node.label) {
      this.createThreeJSLabel(node, mesh);
    }
    
    // Add to scene
    this.threeObjects.scene.add(mesh);
    
    // Store reference
    node.threeObject = mesh;
  }
  
  /**
   * Create Three.js label
   */
  createThreeJSLabel(node, parentMesh) {
    // Create canvas for text
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    
    // Set canvas size
    canvas.width = 256;
    canvas.height = 128;
    
    // Draw text
    context.fillStyle = '#ffffff';
    context.font = '24px Arial';
    context.textAlign = 'center';
    context.fillText(node.label, 128, 64);
    
    // Create texture
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture });
    const sprite = new THREE.Sprite(material);
    
    // Position above node
    sprite.position.set(0, node.radius + 20, 0);
    sprite.scale.set(100, 50, 1);
    
    // Add to parent mesh
    parentMesh.add(sprite);
    
    // Store reference
    node.labelSprite = sprite;
  }
  
  /**
   * Create D3 node
   */
  async createD3Node(node) {
    // D3 nodes are created in render loop
    // This method just prepares the data
    return node;
  }
  
  /**
   * Create a visual edge
   */
  async createEdge(edgeData) {
    const sourceNode = this.state.nodes.get(edgeData.source);
    const targetNode = this.state.nodes.get(edgeData.target);
    
    if (!sourceNode || !targetNode) {
      console.warn(`[Eidolon Flow] Edge references missing nodes: ${edgeData.source} -> ${edgeData.target}`);
      return null;
    }
    
    const edge = {
      ...edgeData,
      source: sourceNode,
      target: targetNode,
      width: edgeData.width || Math.max(1, edgeData.weight * 3)
    };
    
    // Store edge
    this.state.edges.set(edge.id, edge);
    
    // Create visual representation based on mode
    switch (this.config.mode) {
      case '3d':
      case 'vr':
      case 'ar':
        await this.createThreeJSEdge(edge);
        break;
      case '2d':
        await this.createD3Edge(edge);
        break;
    }
    
    // Add to layout engine
    if (this.cy) {
      this.cy.add({
        group: 'edges',
        data: {
          id: edge.id,
          source: edge.source.id,
          target: edge.target.id,
          weight: edge.weight,
          ...edge
        }
      });
    }
    
    // Add to force simulation if using D3
    if (this.d3Components.simulation) {
      this.d3Components.simulation.force('link').links(Array.from(this.state.edges.values()));
    }
    
    this.events.emit('edge_created', { edge });
    
    return edge;
  }
  
  /**
   * Create Three.js edge
   */
  async createThreeJSEdge(edge) {
    if (!this.threeObjects.scene) return;
    
    const source = edge.source;
    const target = edge.target;
    
    // Calculate direction vector
    const direction = new THREE.Vector3()
      .subVectors(
        new THREE.Vector3(target.x, target.y, target.z),
        new THREE.Vector3(source.x, source.y, source.z)
      );
    
    const length = direction.length();
    direction.normalize();
    
    // Create cylinder for edge
    const geometry = new THREE.CylinderGeometry(
      edge.width / 2,
      edge.width / 2,
      length,
      8
    );
    
    // Rotate cylinder to point from source to target
    geometry.rotateZ(Math.PI / 2);
    
    const material = new THREE.MeshLambertMaterial({
      color: new THREE.Color(edge.color || '#666666'),
      transparent: edge.type === 'tentative',
      opacity: edge.type === 'tentative' ? 0.5 : 1.0
    });
    
    const mesh = new THREE.Mesh(geometry, material);
    
    // Position at midpoint
    mesh.position.set(
      (source.x + target.x) / 2,
      (source.y + target.y) / 2,
      (source.z + target.z) / 2
    );
    
    // Rotate to align with direction
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(1, 0, 0),
      direction
    );
    
    mesh.userData = { edgeId: edge.id, type: 'edge' };
    
    // Add to scene
    this.threeObjects.scene.add(mesh);
    
    // Store reference
    edge.threeObject = mesh;
    
    // Add arrow head for directed edges
    if (edge.directed) {
      this.createThreeJSArrowHead(edge, direction, length);
    }
  }
  
  /**
   * Create Three.js arrow head
   */
  createThreeJSArrowHead(edge, direction, length) {
    const arrowHeadGeometry = new THREE.ConeGeometry(edge.width * 2, 15, 8);
    const arrowHeadMaterial = new THREE.MeshLambertMaterial({
      color: new THREE.Color(edge.color || '#666666')
    });
    
    const arrowHead = new THREE.Mesh(arrowHeadGeometry, arrowHeadMaterial);
    
    // Position at target end
    const offset = direction.clone().multiplyScalar(length / 2 - 7.5);
    arrowHead.position.set(
      edge.target.x - offset.x,
      edge.target.y - offset.y,
      edge.target.z - offset.z
    );
    
    // Rotate to align with direction
    arrowHead.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction
    );
    
    arrowHead.userData = { edgeId: edge.id, type: 'arrow' };
    
    this.threeObjects.scene.add(arrowHead);
    edge.arrowHead = arrowHead;
  }
  
  /**
   * Create D3 edge
   */
  async createD3Edge(edge) {
    // D3 edges are created in render loop
    // This method just prepares the data
    return edge;
  }
  
  /**
   * Apply layout algorithm
   */
  async applyLayout() {
    console.log(`[Eidolon Flow] Applying ${this.config.layout.type} layout`);
    
    switch (this.config.layout.type) {
      case 'force':
        await this.applyForceLayout();
        break;
      case 'hierarchical':
        await this.applyHierarchicalLayout();
        break;
      case 'radial':
        await this.applyRadialLayout();
        break;
      case 'circular':
        await this.applyCircularLayout();
        break;
      case 'cose':
        await this.applyCoSELayout();
        break;
    }
    
    this.events.emit('layout_applied', { layout: this.config.layout.type });
  }
  
  /**
   * Apply force-directed layout
   */
  async applyForceLayout() {
    if (this.d3Components.simulation) {
      // Restart simulation with current nodes and edges
      this.d3Components.simulation
        .nodes(Array.from(this.state.nodes.values()))
        .force('link').links(Array.from(this.state.edges.values()));
      
      this.d3Components.simulation.alpha(1).restart();
    }
    
    if (this.cy) {
      this.cy.layout({
        name: 'cose',
        animate: true,
        animationDuration: 1000,
        ...this.config.layout.force
      }).run();
    }
  }
  
  /**
   * Apply hierarchical layout
   */
  async applyHierarchicalLayout() {
    // Use dagre for hierarchical layout
    const g = new dagre.graphlib.Graph();
    g.setGraph({});
    g.setDefaultEdgeLabel(() => ({}));
    
    // Add nodes
    for (const node of this.state.nodes.values()) {
      g.setNode(node.id, {
        width: node.radius * 2,
        height: node.radius * 2,
        label: node.label
      });
    }
    
    // Add edges
    for (const edge of this.state.edges.values()) {
      g.setEdge(edge.source.id, edge.target.id);
    }
    
    // Compute layout
    dagre.layout(g);
    
    // Update node positions
    g.nodes().forEach(nodeId => {
      const node = g.node(nodeId);
      const visualNode = this.state.nodes.get(nodeId);
      
      if (visualNode) {
        visualNode.x = node.x;
        visualNode.y = node.y;
        visualNode.fx = node.x;
        visualNode.fy = node.y;
        
        // Update Three.js object if exists
        if (visualNode.threeObject) {
          visualNode.threeObject.position.set(node.x, node.y, 0);
        }
      }
    });
  }
  
  /**
   * Apply radial layout
   */
  async applyRadialLayout() {
    const nodes = Array.from(this.state.nodes.values());
    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;
    const radius = Math.min(centerX, centerY) * 0.8;
    
    nodes.forEach((node, index) => {
      const angle = (index / nodes.length) * Math.PI * 2;
      node.x = centerX + Math.cos(angle) * radius;
      node.y = centerY + Math.sin(angle) * radius;
      node.fx = node.x;
      node.fy = node.y;
      
      // Update Three.js object if exists
      if (node.threeObject) {
        node.threeObject.position.set(node.x, node.y, 0);
      }
    });
  }
  
  /**
   * Apply circular layout
   */
  async applyCircularLayout() {
    if (this.cy) {
      this.cy.layout({
        name: 'circle',
        animate: true,
        animationDuration: 1000
      }).run();
    }
  }
  
  /**
   * Apply CoSE layout
   */
  async applyCoSELayout() {
    if (this.cy) {
      this.cy.layout({
        name: 'cose',
        animate: true,
        animationDuration: 1000,
        nodeOverlap: 20,
        refresh: 20,
        fit: true,
        padding: 30,
        randomize: false,
        componentSpacing: 100,
        nodeRepulsion: 400000,
        edgeElasticity: 100,
        nestingFactor: 5,
        gravity: 80,
        numIter: 1000,
        initialTemp: 200,
        coolingFactor: 0.95,
        minTemp: 1.0
      }).run();
    }
  }
  
  /**
   * Start streaming real-time data
   */
  startStreaming(journey) {
    if (!journey.streamingSource) {
      console.warn('[Eidolon Flow] No streaming source specified');
      return;
    }
    
    console.log('[Eidolon Flow] Starting real-time streaming');
    
    this.state.isStreaming = true;
    
    // Connect to streaming source
    this.connectToStream(journey.streamingSource);
    
    // Start update interval
    this.streamingInterval = setInterval(() => {
      this.processStreamBuffer();
    }, this.config.updateInterval);
  }
  
  /**
   * Connect to streaming source
   */
  connectToStream(source) {
    // This would connect to WebSocket, SSE, or other streaming protocol
    console.log(`[Eidolon Flow] Connecting to streaming source: ${source}`);
    
    // Mock implementation - in production, this would be actual streaming
    this.mockStreaming();
  }
  
  /**
   * Mock streaming for demonstration
   */
  mockStreaming() {
    this.mockStreamInterval = setInterval(() => {
      // Generate random updates
      if (Math.random() > 0.7) {
        this.addRandomNode();
      }
      
      if (Math.random() > 0.5) {
        this.updateRandomNode();
      }
      
      if (Math.random() > 0.8) {
        this.addRandomEdge();
      }
    }, 2000);
  }
  
  /**
   * Add random node
   */
  addRandomNode() {
    const nodeTypes = Object.keys(this.config.nodeTypes);
    const randomType = nodeTypes[Math.floor(Math.random() * nodeTypes.length)];
    
    const newNode = {
      id: `stream_node_${Date.now()}`,
      label: `Stream ${randomType.replace('_', ' ')}`,
      type: randomType,
      metrics: {
        confidence: Math.random(),
        importance: Math.random()
      },
      position: {
        x: (Math.random() - 0.5) * 500,
        y: (Math.random() - 0.5) * 500,
        z: (Math.random() - 0.5) * 500
      }
    };
    
    this.createNode(newNode);
  }
  
  /**
   * Update random node
   */
  updateRandomNode() {
    const nodes = Array.from(this.state.nodes.values());
    if (nodes.length === 0) return;
    
    const randomNode = nodes[Math.floor(Math.random() * nodes.length)];
    
    // Update metrics
    randomNode.metrics.confidence = Math.random();
    randomNode.metrics.importance = Math.random();
    
    // Update visual properties
    randomNode.radius = 10 + randomNode.metrics.importance * 20;
    randomNode.color = this.config.nodeTypes[randomNode.type]?.color || '#4285F4';
    
    // Update Three.js object
    if (randomNode.threeObject) {
      randomNode.threeObject.scale.setScalar(randomNode.radius / 10);
      randomNode.threeObject.material.color.set(randomNode.color);
    }
    
    this.events.emit('node_updated', { node: randomNode });
  }
  
  /**
   * Add random edge
   */
  addRandomEdge() {
    const nodes = Array.from(this.state.nodes.values());
    if (nodes.length < 2) return;
    
    // Pick two random nodes
    const sourceIndex = Math.floor(Math.random() * nodes.length);
    let targetIndex = Math.floor(Math.random() * nodes.length);
    
    while (targetIndex === sourceIndex) {
      targetIndex = Math.floor(Math.random() * nodes.length);
    }
    
    const source = nodes[sourceIndex];
    const target = nodes[targetIndex];
    
    const newEdge = {
      id: `stream_edge_${Date.now()}`,
      source: source.id,
      target: target.id,
      type: 'transition',
      weight: Math.random(),
      metrics: {
        strength: Math.random(),
        frequency: Math.random()
      }
    };
    
    this.createEdge(newEdge);
  }
  
  /**
   * Process stream buffer
   */
  processStreamBuffer() {
    // Process buffered streaming data
    // This would handle actual streaming data in production
  }
  
  /**
   * Update real-time data
   */
  updateRealTimeData() {
    // Update visual elements based on real-time data
    for (const node of this.state.nodes.values()) {
      if (node.metrics && this.config.realTimeSmoothing) {
        // Smooth position updates
        node.x += (node.targetX - node.x) * 0.1;
        node.y += (node.targetY - node.y) * 0.1;
        node.z += (node.targetZ - node.z) * 0.1;
        
        // Update Three.js object
        if (node.threeObject) {
          node.threeObject.position.set(node.x, node.y, node.z);
        }
      }
    }
  }
  
  /**
   * Update particle effects
   */
  updateParticleEffects() {
    // Update particle systems for visual effects
    // This would be implemented with Three.js particle systems
  }
  
  /**
   * Handle canvas click
   */
  handleCanvasClick(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    
    // Convert to normalized device coordinates
    const mouse = new THREE.Vector2();
    mouse.x = (x / this.canvas.width) * 2 - 1;
    mouse.y = -(y / this.canvas.height) * 2 + 1;
    
    // Raycast for 3D mode
    if (this.config.mode === '3d' && this.threeObjects.camera) {
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(mouse, this.threeObjects.camera);
      
      // Get intersected objects
      const intersects = raycaster.intersectObjects(
        this.threeObjects.scene.children,
        true
      );
      
      if (intersects.length > 0) {
        const object = intersects[0].object;
        const userData = object.userData;
        
        if (userData.nodeId) {
          this.selectNode(userData.nodeId);
        } else if (userData.edgeId) {
          this.selectEdge(userData.edgeId);
        }
      } else {
        this.clearSelection();
      }
    }
    
    // Handle 2D mode
    if (this.config.mode === '2d') {
      // Find clicked node in D3
      const clickedNode = Array.from(this.state.nodes.values()).find(node => {
        const distance = Math.sqrt(
          Math.pow(node.x - x, 2) + Math.pow(node.y - y, 2)
        );
        return distance <= (node.radius || 10);
      });
      
      if (clickedNode) {
        this.selectNode(clickedNode.id);
      } else {
        this.clearSelection();
      }
    }
  }
  
  /**
   * Handle mouse move
   */
  handleMouseMove(event) {
    if (!this.config.highlightOnHover) return;
    
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    
    // Highlight nodes on hover
    for (const node of this.state.nodes.values()) {
      const distance = Math.sqrt(
        Math.pow(node.x - x, 2) + Math.pow(node.y - y, 2)
      );
      
      const isHovered = distance <= (node.radius || 10);
      
      // Update visual state
      if (node.threeObject) {
        if (isHovered) {
          node.threeObject.material.emissive.setHex(0x444444);
          node.threeObject.scale.setScalar(1.1);
        } else {
          node.threeObject.material.emissive.setHex(0x000000);
          node.threeObject.scale.setScalar(1.0);
        }
      }
    }
  }
  
  /**
   * Handle mouse wheel
   */
  handleMouseWheel(event) {
    if (!this.config.zoomable) return;
    
    event.preventDefault();
    
    const delta = event.deltaY > 0 ? 0.9 : 1.1;
    
    // Update zoom
    this.state.viewport.zoom *= delta;
    this.state.viewport.zoom = Math.max(0.1, Math.min(10, this.state.viewport.zoom));
    
    // Apply zoom
    if (this.config.mode === '2d' && this.d3Components.g) {
      this.d3Components.g.attr('transform', `scale(${this.state.viewport.zoom})`);
    }
    
    if (this.config.mode === '3d' && this.threeObjects.camera) {
      this.threeObjects.camera.zoom = this.state.viewport.zoom;
      this.threeObjects.camera.updateProjectionMatrix();
    }
  }
  
  /**
   * Handle key down
   */
  handleKeyDown(event) {
    // Handle keyboard shortcuts
    
    switch (event.key) {
      case ' ':
        // Space: pause/resume animation
        this.state.isRendering = !this.state.isRendering;
        break;
      case 'r':
        // R: reset view
        this.resetView();
        break;
      case 'c':
        // C: center view
        this.centerView();
        break;
      case 's':
        // S: save screenshot
        this.saveScreenshot();
        break;
      case 'e':
        // E: export data
        this.exportData();
        break;
    }
  }
  
  /**
   * Drag started (D3)
   */
  dragStarted(event, d) {
    if (!event.active) this.d3Components.simulation.alphaTarget(0.3).restart();
    d.fx = d.x;
    d.fy = d.y;
  }
  
  /**
   * Dragged (D3)
   */
  dragged(event, d) {
    d.fx = event.x;
    d.fy = event.y;
  }
  
  /**
   * Drag ended (D3)
   */
  dragEnded(event, d) {
    if (!event.active) this.d3Components.simulation.alphaTarget(0);
    d.fx = null;
    d.fy = null;
  }
  
  /**
   * Select node
   */
  selectNode(nodeId) {
    const node = this.state.nodes.get(nodeId);
    if (!node) return;
    
    // Clear previous selection
    this.clearSelection();
    
    // Set as selected
    this.state.selectedElement = { type: 'node', id: nodeId };
    
    // Highlight node
    if (node.threeObject) {
      node.threeObject.material.emissive.setHex(0x888888);
      node.threeObject.scale.setScalar(1.2);
    }
    
    // Emit event
    this.events.emit('node_selected', { node });
    
    // Show details panel
    this.showNodeDetails(node);
  }
  
  /**
   * Select edge
   */
  selectEdge(edgeId) {
    const edge = this.state.edges.get(edgeId);
    if (!edge) return;
    
    // Clear previous selection
    this.clearSelection();
    
    // Set as selected
    this.state.selectedElement = { type: 'edge', id: edgeId };
    
    // Highlight edge
    if (edge.threeObject) {
      edge.threeObject.material.emissive.setHex(0x888888);
      edge.threeObject.scale.setScalar(1.2, 1.2, 1.2);
    }
    
    // Emit event
    this.events.emit('edge_selected', { edge });
    
    // Show details panel
    this.showEdgeDetails(edge);
  }
  
  /**
   * Clear selection
   */
  clearSelection() {
    if (!this.state.selectedElement) return;
    
    const { type, id } = this.state.selectedElement;
    
    if (type === 'node') {
      const node = this.state.nodes.get(id);
      if (node && node.threeObject) {
        node.threeObject.material.emissive.setHex(0x000000);
        node.threeObject.scale.setScalar(1.0);
      }
    } else if (type === 'edge') {
      const edge = this.state.edges.get(id);
      if (edge && edge.threeObject) {
        edge.threeObject.material.emissive.setHex(0x000000);
        edge.threeObject.scale.setScalar(1.0, 1.0, 1.0);
      }
    }
    
    this.state.selectedElement = null;
    this.events.emit('selection_cleared');
  }
  
  /**
   * Show node details
   */
  showNodeDetails(node) {
    // Create or update details panel
    const panel = document.getElementById('eidolon-node-details') || 
                  this.createDetailsPanel('node');
    
    // Populate with node data
    panel.innerHTML = `
      <h3>${node.label}</h3>
      <p><strong>Type:</strong> ${node.type}</p>
      <p><strong>ID:</strong> ${node.id}</p>
      <p><strong>Position:</strong> (${node.x.toFixed(1)}, ${node.y.toFixed(1)}, ${node.z.toFixed(1)})</p>
      <h4>Metrics:</h4>
      <pre>${JSON.stringify(node.metrics, null, 2)}</pre>
      <h4>Metadata:</h4>
      <pre>${JSON.stringify(node.metadata, null, 2)}</pre>
    `;
    
    panel.style.display = 'block';
  }
  
  /**
   * Show edge details
   */
  showEdgeDetails(edge) {
    // Create or update details panel
    const panel = document.getElementById('eidolon-edge-details') || 
                  this.createDetailsPanel('edge');
    
    // Populate with edge data
    panel.innerHTML = `
      <h3>Edge: ${edge.source.label} → ${edge.target.label}</h3>
      <p><strong>Type:</strong> ${edge.type}</p>
      <p><strong>ID:</strong> ${edge.id}</p>
      <p><strong>Weight:</strong> ${edge.weight}</p>
      <h4>Metrics:</h4>
      <pre>${JSON.stringify(edge.metrics, null, 2)}</pre>
      <h4>Metadata:</h4>
      <pre>${JSON.stringify(edge.metadata, null, 2)}</pre>
    `;
    
    panel.style.display = 'block';
  }
  
  /**
   * Create details panel
   */
  createDetailsPanel(type) {
    const panel = document.createElement('div');
    panel.id = `eidolon-${type}-details`;
    panel.style.cssText = `
      position: absolute;
      top: 20px;
      right: 20px;
      width: 300px;
      max-height: 400px;
      background: rgba(0, 0, 0, 0.8);
      color: white;
      padding: 20px;
      border-radius: 10px;
      overflow-y: auto;
      display: none;
      z-index: 1000;
    `;
    
    document.body.appendChild(panel);
    return panel;
  }
  
  /**
   * Reset view
   */
  resetView() {
    this.state.viewport = {
      zoom: 1,
      center: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 }
    };
    
    if (this.threeObjects.camera) {
      this.threeObjects.camera.position.set(0, 0, 1000);
      this.threeObjects.camera.rotation.set(0, 0, 0);
      this.threeObjects.camera.zoom = 1;
      this.threeObjects.camera.updateProjectionMatrix();
    }
    
    if (this.threeObjects.controls) {
      this.threeObjects.controls.reset();
    }
    
    if (this.d3Components.svg) {
      this.d3Components.svg.transition()
        .duration(750)
        .call(this.d3Components.svg.__zoom.transform, d3.zoomIdentity);
    }
  }
  
  /**
   * Center view
   */
  centerView() {
    if (!this.state.currentJourney) return;
    
    // Calculate center of nodes
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    
    for (const node of this.state.nodes.values()) {
      minX = Math.min(minX, node.x);
      maxX = Math.max(maxX, node.x);
      minY = Math.min(minY, node.y);
      maxY = Math.max(maxY, node.y);
      minZ = Math.min(minZ, node.z);
      maxZ = Math.max(maxZ, node.z);
    }
    
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const centerZ = (minZ + maxZ) / 2;
    
    // Update viewport center
    this.state.viewport.center = { x: centerX, y: centerY, z: centerZ };
    
    // Update camera position
    if (this.threeObjects.camera) {
      this.threeObjects.camera.position.set(centerX, centerY, centerZ + 1000);
    }
    
    // Update D3 view
    if (this.d3Components.svg) {
      this.d3Components.svg.transition()
        .duration(750)
        .call(
          this.d3Components.svg.__zoom.transform,
          d3.zoomIdentity.translate(
            this.canvas.width / 2 - centerX,
            this.canvas.height / 2 - centerY
          )
        );
    }
  }
  
  /**
   * Save screenshot
   */
  saveScreenshot() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `eidolon-flow-${timestamp}.png`;
    
    if (this.config.mode === '3d' && this.threeObjects.renderer) {
      // Three.js screenshot
      this.threeObjects.renderer.domElement.toBlob((blob) => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
      });
    } else if (this.config.mode === '2d' && this.d3Components.svg) {
      // SVG screenshot
      const svgData = new XMLSerializer().serializeToString(this.d3Components.svg.node());
      const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(svgBlob);
      link.download = filename.replace('.png', '.svg');
      link.click();
    }
    
    console.log(`[Eidolon Flow] Screenshot saved: ${filename}`);
  }
  
  /**
   * Export data
   */
  exportData(format = 'json') {
    const exportData = {
      journey: this.state.currentJourney,
      nodes: Array.from(this.state.nodes.values()),
      edges: Array.from(this.state.edges.values()),
      viewport: this.state.viewport,
      timestamp: new Date().toISOString(),
      version: '3.4.2'
    };
    
    let dataStr, filename;
    
    switch (format) {
      case 'json':
        dataStr = JSON.stringify(exportData, null, 2);
        filename = `eidolon-flow-${Date.now()}.json`;
        break;
      case 'csv':
        dataStr = this.convertToCSV(exportData);
        filename = `eidolon-flow-${Date.now()}.csv`;
        break;
      default:
        console.warn(`[Eidolon Flow] Unsupported export format: ${format}`);
        return;
    }
    
    const blob = new Blob([dataStr], { type: 'text/plain' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    
    console.log(`[Eidolon Flow] Data exported: ${filename}`);
  }
  
  /**
   * Convert to CSV
   */
  convertToCSV(data) {
    // Convert nodes to CSV
    let csv = 'NodeID,Label,Type,X,Y,Z,Confidence,Importance\n';
    
    data.nodes.forEach(node => {
      csv += `${node.id},${node.label},${node.type},${node.x},${node.y},${node.z},${node.metrics.confidence || 0},${node.metrics.importance || 0}\n`;
    });
    
    csv += '\nEdgeID,Source,Target,Type,Weight\n';
    
    data.edges.forEach(edge => {
      csv += `${edge.id},${edge.source.id},${edge.target.id},${edge.type},${edge.weight}\n`;
    });
    
    return csv;
  }
  
  /**
   * Clear visualization
   */
  clearVisualization() {
    // Clear Three.js scene
    if (this.threeObjects.scene) {
      while (this.threeObjects.scene.children.length > 0) {
        this.threeObjects.scene.remove(this.threeObjects.scene.children[0]);
      }
    }
    
    // Clear D3 visualization
    if (this.d3Components.g) {
      this.d3Components.g.selectAll('*').remove();
    }
    
    // Clear Cytoscape
    if (this.cy) {
      this.cy.elements().remove();
    }
    
    // Clear state
    this.state.nodes.clear();
    this.state.edges.clear();
    this.state.selectedElement = null;
    
    // Update performance metrics
    this.state.performance.nodeCount = 0;
    this.state.performance.edgeCount = 0;
  }
  
  /**
   * Get performance metrics
   */
  getPerformanceMetrics() {
    return {
      ...this.state.performance,
      fps: this.state.animation.fps,
      memoryUsage: performance.memory ? performance.memory.usedJSHeapSize : 0,
      renderMode: this.config.mode,
      quality: this.config.quality
    };
  }
  
  /**
   * Set rendering mode
   */
  setMode(mode) {
    if (this.config.mode === mode) return;
    
    console.log(`[Eidolon Flow] Changing mode from ${this.config.mode} to ${mode}`);
    
    // Stop current rendering
    this.state.isRendering = false;
    
    // Clear current visualization
    this.clearVisualization();
    
    // Update config
    this.config.mode = mode;
    
    // Reinitialize renderer
    this.initRenderer().then(() => {
      // Restart rendering
      this.state.isRendering = true;
      this.startRenderLoop();
      
      // Reload current journey
      if (this.state.currentJourney) {
        this.createJourneyVisualization(this.state.currentJourney);
      }
    });
  }
  
  /**
   * Set quality level
   */
  setQuality(quality) {
    this.config.quality = quality;
    
    // Update Three.js renderer settings
    if (this.threeObjects.renderer) {
      this.threeObjects.renderer.setPixelRatio(
        quality === 'ultra' ? 2 : window.devicePixelRatio
      );
      this.threeObjects.renderer.setAntialias(quality !== 'low');
    }
  }
  
  /**
   * Destroy visualizer
   */
  destroy() {
    console.log('[Eidolon Flow] Destroying visualizer');
    
    // Stop rendering
    this.state.isRendering = false;
    this.state.isStreaming = false;
    
    // Clear intervals
    if (this.streamingInterval) {
      clearInterval(this.streamingInterval);
    }
    
    if (this.mockStreamInterval) {
      clearInterval(this.mockStreamInterval);
    }
    
    // Remove canvas
    if (this.canvas && this.canvas.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas);
    }
    
    // Dispose Three.js resources
    if (this.threeObjects.renderer) {
      this.threeObjects.renderer.dispose();
    }
    
    // Clear state
    this.state.nodes.clear();
    this.state.edges.clear();
    this.state.journeys.clear();
    
    console.log('[Eidolon Flow] Visualizer destroyed');
  }
}

// Export factory function
function createFlowVisualizer(config = {}) {
  return new FlowVisualizer(config);
}

// Export classes
module.exports = {
  FlowVisualizer,
  createFlowVisualizer
};