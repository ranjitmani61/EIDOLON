// WebGL-Fallback.js - Eidolon Sovereign Manifestation
// Production-Ready WebGL 2.0 Fallback Renderer
// Version: 2.1.5 // Compatibility-Build

import { QuantumStateManager } from '../state-management/quantum-state-manager.js';
import { PerformanceMonitor } from '../utils/performance/memory-manager.js';
import { ShaderCompiler } from './shader-compiler.js';

const FALLBACK_VERSION = 'eidolon-webgl-v2.1.5';

class WebGLFallbackRenderer {
  constructor(config = {}) {
    this.config = {
      canvasId: 'eidolon-void-canvas',
      antialiasing: false,
      alpha: true,
      preserveDrawingBuffer: false,
      stencil: true,
      depth: true,
      maxTextureSize: 4096,
      ...config
    };

    this.state = {
      initialized: false,
      rendering: false,
      frameCount: 0,
      lastFrameTime: 0,
      fps: 0,
      glVersion: 'unknown',
      supportedExtensions: [],
      errors: [],
      performanceLevel: 'medium',
      contextLost: false
    };

    // WebGL context
    this.canvas = null;
    this.gl = null;
    
    // Shader programs
    this.programs = {
      main: null,
      post: null,
      noise: null
    };
    
    // Buffers
    this.buffers = {
      vertex: null,
      index: null,
      uniform: null
    };
    
    // Textures
    this.textures = {
      main: null,
      noise: null,
      environment: null,
      previousFrame: null
    };
    
    // Framebuffers for multi-pass rendering
    this.framebuffers = {
      main: null,
      bloom: null,
      pingpong: []
    };
    
    // Uniform locations cache
    this.uniformLocations = new Map();
    
    // Quantum state
    this.quantumState = new QuantumStateManager();
    this.performanceMonitor = new PerformanceMonitor();
    this.shaderCompiler = new ShaderCompiler();
    
    // Uniform data
    this.uniformData = {
      time: 0,
      deltaTime: 0,
      neuralActivation: 0,
      focusLevel: 0,
      heartRateVariability: 0,
      galvanicResponse: 0,
      entropyLevel: 0,
      biometricVector: [0, 0, 0],
      resolution: [0, 0],
      mousePosition: [0, 0],
      breathPattern: 0.5,
      thetaWave: 5.5,
      quantumFluctuation: 0.1,
      crystallizationRate: 0.5,
      patternComplexity: 1.0,
      refractionIndex: 1.33,
      quantumCoherence: 0.7
    };
    
    // Adaptive quality settings
    this.qualitySettings = {
      textureResolution: 1024,
      samples: 1,
      shaderComplexity: 1.0,
      bloomEnabled: false,
      reflectionsEnabled: false
    };
  }

  async initialize() {
    try {
      console.log(`${FALLBACK_VERSION}: Initializing WebGL fallback renderer...`);
      
      // 1. Canvas setup
      this.canvas = document.getElementById(this.config.canvasId) || 
                    document.createElement('canvas');
      this.canvas.id = this.config.canvasId;
      
      // 2. WebGL context creation with fallbacks
      const contextAttributes = {
        alpha: this.config.alpha,
        depth: this.config.depth,
        stencil: this.config.stencil,
        antialias: this.config.antialiasing,
        preserveDrawingBuffer: this.config.preserveDrawingBuffer,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: true
      };
      
      // Try WebGL 2.0 first
      this.gl = this.canvas.getContext('webgl2', contextAttributes);
      
      if (!this.gl) {
        // Fallback to WebGL 1.0
        this.gl = this.canvas.getContext('webgl', contextAttributes) ||
                  this.canvas.getContext('experimental-webgl', contextAttributes);
        
        if (!this.gl) {
          throw new Error('WebGL not supported');
        }
        
        this.state.glVersion = '1.0';
        console.warn('Falling back to WebGL 1.0 - limited features available');
      } else {
        this.state.glVersion = '2.0';
        console.log('WebGL 2.0 context created');
      }
      
      // 3. Detect extensions and capabilities
      this._detectCapabilities();
      
      // 4. Setup context lost handling
      this._setupContextHandlers();
      
      // 5. Create shaders
      await this._createShaders();
      
      // 6. Create geometry
      this._createGeometry();
      
      // 7. Create textures
      this._createTextures();
      
      // 8. Create framebuffers
      this._createFramebuffers();
      
      // 9. Setup initial GL state
      this._setupGLState();
      
      // 10. Setup resize handler
      this._setupResizeHandler();
      
      this.state.initialized = true;
      console.log(`${FALLBACK_VERSION}: Fallback renderer initialized successfully`);
      
      return true;
      
    } catch (error) {
      console.error(`${FALLBACK_VERSION}: Initialization failed`, error);
      this.state.errors.push({
        type: 'initialization',
        error: error.message,
        timestamp: Date.now(),
        glVersion: this.state.glVersion
      });
      return false;
    }
  }

  _detectCapabilities() {
    const gl = this.gl;
    const capabilities = {
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      maxRenderbufferSize: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
      maxViewportDims: gl.getParameter(gl.MAX_VIEWPORT_DIMS),
      maxVertexTextures: gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS),
      maxTextures: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),
      maxDrawBuffers: gl.getParameter(gl.MAX_DRAW_BUFFERS) || 1
    };
    
    this.state.capabilities = capabilities;
    
    // Check for important extensions
    const requiredExtensions = [
      'EXT_color_buffer_float',
      'OES_texture_float',
      'OES_texture_float_linear',
      'EXT_float_blend',
      'OES_standard_derivatives',
      'EXT_shader_texture_lod',
      'WEBGL_depth_texture'
    ];
    
    this.state.supportedExtensions = [];
    for (const extName of requiredExtensions) {
      const ext = gl.getExtension(extName);
      if (ext) {
        this.state.supportedExtensions.push(extName);
        console.log(`Extension available: ${extName}`);
      }
    }
    
    // Apply max texture size limit
    this.config.maxTextureSize = Math.min(
      this.config.maxTextureSize,
      capabilities.maxTextureSize
    );
    
    console.log('WebGL Capabilities:', capabilities);
  }

  _setupContextHandlers() {
    const gl = this.gl;
    const canvas = this.canvas;
    
    // Context lost handling
    canvas.addEventListener('webglcontextlost', (event) => {
      console.error('WebGL context lost');
      event.preventDefault();
      this.state.contextLost = true;
      this.state.rendering = false;
    }, false);
    
    // Context restored handling
    canvas.addEventListener('webglcontextrestored', async () => {
      console.log('WebGL context restored, reinitializing...');
      this.state.contextLost = false;
      await this.initialize();
      if (this.state.initialized) {
        this.startRendering();
      }
    }, false);
    
    // Context creation error
    canvas.addEventListener('webglcontextcreationerror', (event) => {
      console.error('WebGL context creation error:', event.statusMessage);
      this.state.errors.push({
        type: 'context-creation',
        error: event.statusMessage,
        timestamp: Date.now()
      });
    }, false);
  }

  async _createShaders() {
    const gl = this.gl;
    
    // Load and compile shaders based on WebGL version
    const shaderSources = await this._loadShaderFiles();
    
    // Create main rendering program
    this.programs.main = this._createProgram(
      shaderSources.vertex,
      shaderSources.fragment
    );
    
    // Create post-processing program (if supported)
    if (this.state.glVersion === '2.0') {
      const postVert = `
        #version 300 es
        in vec2 aPosition;
        out vec2 vTexCoord;
        void main() {
          vTexCoord = aPosition * 0.5 + 0.5;
          gl_Position = vec4(aPosition, 0.0, 1.0);
        }
      `;
      
      const postFrag = `
        #version 300 es
        precision highp float;
        in vec2 vTexCoord;
        uniform sampler2D uMainTexture;
        out vec4 fragColor;
        
        void main() {
          vec4 color = texture(uMainTexture, vTexCoord);
          // Simple tonemapping
          color.rgb = color.rgb / (color.rgb + vec3(1.0));
          // Gamma correction
          color.rgb = pow(color.rgb, vec3(1.0/2.2));
          fragColor = color;
        }
      `;
      
      this.programs.post = this._createProgram(postVert, postFrag);
    }
    
    // Store uniform locations
    this._cacheUniformLocations();
  }

  async _loadShaderFiles() {
    const basePath = '/shaders/';
    const files = {
      vertex: 'entropy.vert',
      fragment: 'crystallization.frag',
      quantum: 'quantum-noise.glsl'
    };
    
    const loaded = {};
    
    for (const [type, filename] of Object.entries(files)) {
      try {
        const response = await fetch(basePath + filename);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        loaded[type] = await response.text();
      } catch (error) {
        console.warn(`Failed to load ${filename}:`, error);
        // Provide fallback shader code
        loaded[type] = this._getFallbackShader(type);
      }
    }
    
    // Process shaders for WebGL version compatibility
    return this._processShadersForWebGL(loaded);
  }

  _getFallbackShader(type) {
    if (type === 'vertex') {
      return `
        attribute vec3 aPosition;
        attribute vec3 aNormal;
        attribute vec2 aTexCoord;
        attribute vec3 aColor;
        attribute float aEntropyWeight;
        
        uniform float uTime;
        uniform float uEntropyLevel;
        uniform vec2 uResolution;
        
        varying vec3 vColor;
        varying vec2 vTexCoord;
        varying float vEntropy;
        
        void main() {
          // Simple vertex transformation
          vec3 pos = aPosition;
          
          // Basic entropy deformation
          float wave = sin(uTime + pos.x * 3.0) * 0.1 * uEntropyLevel;
          pos.y += wave;
          
          gl_Position = vec4(pos, 1.0);
          vColor = aColor;
          vTexCoord = aTexCoord;
          vEntropy = aEntropyWeight * uEntropyLevel;
        }
      `;
    } else {
      return `
        precision highp float;
        
        varying vec3 vColor;
        varying vec2 vTexCoord;
        varying float vEntropy;
        
        uniform float uTime;
        uniform float uNeuralActivation;
        uniform float uFocusLevel;
        uniform sampler2D uNoiseTexture;
        
        void main() {
          // Basic crystallization effect
          vec2 uv = vTexCoord;
          float t = uTime * 0.001;
          
          // Simple pattern
          float pattern = sin(uv.x * 20.0 + t) * cos(uv.y * 15.0 + t) * 0.5 + 0.5;
          
          // Neural activation affects brightness
          pattern *= 0.5 + uNeuralActivation * 0.5;
          
          // Entropy affects complexity
          pattern += sin(pattern * 10.0 + t) * vEntropy * 0.2;
          
          // Basic color
          vec3 color = mix(
            vec3(0.1, 0.3, 0.8),
            vec3(0.8, 0.9, 1.0),
            pattern
          );
          
          // Focus level affects transparency
          float alpha = 0.3 + uFocusLevel * 0.5;
          
          gl_FragColor = vec4(color, alpha);
        }
      `;
    }
  }

  _processShadersForWebGL(shaders) {
    const { vertex, fragment, quantum } = shaders;
    let processedVertex = vertex;
    let processedFragment = fragment;
    
    // WebGL 1.0 compatibility
    if (this.state.glVersion === '1.0') {
      // Replace version directives
      processedVertex = processedVertex.replace(/^#version 300 es\s*/gm, '');
      processedFragment = processedFragment.replace(/^#version 300 es\s*/gm, '');
      
      // Replace 'in' with 'attribute' and 'varying'
      processedVertex = processedVertex.replace(/\b(in|out)\b/g, (match) => {
        return match === 'in' ? 'attribute' : 'varying';
      });
      
      processedFragment = processedFragment.replace(/\b(in)\b/g, 'varying');
      processedFragment = processedFragment.replace(/\b(out)\b/g, '');
      
      // Replace texture functions
      processedFragment = processedFragment.replace(
        /texture\((\w+),\s*([^)]+)\)/g,
        'texture2D($1, $2)'
      );
      
      // Remove layout qualifiers
      processedVertex = processedVertex.replace(/layout\([^)]+\)\s*\w+\s*\w+;/g, '');
      processedFragment = processedFragment.replace(/layout\([^)]+\)\s*\w+\s*\w+;/g, '');
    }
    
    // Inject quantum noise functions if needed
    if (processedFragment.includes('#import quantum-noise.glsl')) {
      processedFragment = processedFragment.replace(
        '#import quantum-noise.glsl',
        quantum || ''
      );
    }
    
    return {
      vertex: processedVertex,
      fragment: processedFragment
    };
  }

  _createProgram(vertexSource, fragmentSource) {
    const gl = this.gl;
    
    // Create and compile vertex shader
    const vertexShader = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vertexShader, vertexSource);
    gl.compileShader(vertexShader);
    
    if (!gl.getShaderParameter(vertexShader, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(vertexShader);
      console.error('Vertex shader compilation failed:', error);
      throw new Error(`Vertex shader: ${error}`);
    }
    
    // Create and compile fragment shader
    const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fragmentShader, fragmentSource);
    gl.compileShader(fragmentShader);
    
    if (!gl.getShaderParameter(fragmentShader, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(fragmentShader);
      console.error('Fragment shader compilation failed:', error);
      throw new Error(`Fragment shader: ${error}`);
    }
    
    // Create and link program
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(program);
      console.error('Program linking failed:', error);
      throw new Error(`Program link: ${error}`);
    }
    
    // Clean up shaders
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    
    return program;
  }

  _cacheUniformLocations() {
    const gl = this.gl;
    const program = this.programs.main;
    
    gl.useProgram(program);
    
    const uniforms = [
      'uTime',
      'uNeuralActivation',
      'uFocusLevel',
      'uHeartRateVariability',
      'uGalvanicResponse',
      'uEntropyLevel',
      'uBiometricVector',
      'uResolution',
      'uMousePosition',
      'uBreathPattern',
      'uThetaWave',
      'uQuantumFluctuation',
      'uCrystallizationRate',
      'uPatternComplexity',
      'uRefractionIndex',
      'uQuantumCoherence',
      'uModelMatrix',
      'uViewMatrix',
      'uProjectionMatrix',
      'uNormalMatrix',
      'uCameraPosition',
      'uLightPosition',
      'uLightColor',
      'uNoiseTexture',
      'uMainTexture',
      'uEnvironmentTexture',
      'uPreviousFrame'
    ];
    
    for (const uniformName of uniforms) {
      const location = gl.getUniformLocation(program, uniformName);
      if (location !== null) {
        this.uniformLocations.set(uniformName, location);
      }
    }
  }

  _createGeometry() {
    const gl = this.gl;
    
    // Full-screen quad vertices (positions, normals, uvs, colors, entropy weights)
    const vertices = new Float32Array([
      // Positions (x, y, z), Normals, UVs, Colors (r, g, b), Entropy Weight
      -1, -1, 0,  0, 0, 1,  0, 0,  1, 1, 1,  0.5,
       1, -1, 0,  0, 0, 1,  1, 0,  1, 1, 1,  0.5,
       1,  1, 0,  0, 0, 1,  1, 1,  1, 1, 1,  0.5,
      -1,  1, 0,  0, 0, 1,  0, 1,  1, 1, 1,  0.5
    ]);
    
    // Indices for two triangles
    const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
    
    // Create vertex buffer
    this.buffers.vertex = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.vertex);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    
    // Create index buffer
    this.buffers.index = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    
    // Set up vertex attribute pointers
    gl.useProgram(this.programs.main);
    
    const stride = 12 * 4; // 12 floats * 4 bytes each
    
    // Position attribute
    const posLoc = gl.getAttribLocation(this.programs.main, 'aPosition');
    if (posLoc !== -1) {
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, stride, 0);
    }
    
    // Normal attribute
    const normLoc = gl.getAttribLocation(this.programs.main, 'aNormal');
    if (normLoc !== -1) {
      gl.enableVertexAttribArray(normLoc);
      gl.vertexAttribPointer(normLoc, 3, gl.FLOAT, false, stride, 12);
    }
    
    // UV attribute
    const uvLoc = gl.getAttribLocation(this.programs.main, 'aTexCoord');
    if (uvLoc !== -1) {
      gl.enableVertexAttribArray(uvLoc);
      gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, stride, 24);
    }
    
    // Color attribute
    const colLoc = gl.getAttribLocation(this.programs.main, 'aColor');
    if (colLoc !== -1) {
      gl.enableVertexAttribArray(colLoc);
      gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, stride, 32);
    }
    
    // Entropy weight attribute
    const weightLoc = gl.getAttribLocation(this.programs.main, 'aEntropyWeight');
    if (weightLoc !== -1) {
      gl.enableVertexAttribArray(weightLoc);
      gl.vertexAttribPointer(weightLoc, 1, gl.FLOAT, false, stride, 44);
    }
  }

  _createTextures() {
    const gl = this.gl;
    
    // Create noise texture
    this.textures.noise = this._createNoiseTexture(256, 256);
    
    // Create main render texture
    const width = Math.min(this.canvas.width, this.config.maxTextureSize);
    const height = Math.min(this.canvas.height, this.config.maxTextureSize);
    
    this.textures.main = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.textures.main);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    
    // Create previous frame texture for temporal effects
    this.textures.previousFrame = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.textures.previousFrame);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  _createNoiseTexture(width, height) {
    const gl = this.gl;
    const texture = gl.createTexture();
    
    // Generate quantum noise data
    const data = new Uint8Array(width * height * 4);
    for (let i = 0; i < data.length; i += 4) {
      // Simple Perlin-like noise
      const value = Math.random() * 255;
      data[i] = value;     // R
      data[i + 1] = value; // G
      data[i + 2] = value; // B
      data[i + 3] = 255;   // A
    }
    
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      data
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    
    return texture;
  }

  _createFramebuffers() {
    const gl = this.gl;
    
    // Only create framebuffers if we have WebGL 2.0 or the extension
    if (this.state.glVersion !== '2.0' && 
        !this.state.supportedExtensions.includes('WEBGL_draw_buffers')) {
      return;
    }
    
    // Main framebuffer
    this.framebuffers.main = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers.main);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.textures.main,
      0
    );
    
    // Create renderbuffer for depth/stencil
    const depthRenderbuffer = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRenderbuffer);
    gl.renderbufferStorage(
      gl.RENDERBUFFER,
      gl.DEPTH24_STENCIL8,
      this.canvas.width,
      this.canvas.height
    );
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_STENCIL_ATTACHMENT,
      gl.RENDERBUFFER,
      depthRenderbuffer
    );
    
    // Check framebuffer status
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      console.warn(`Framebuffer incomplete: ${status}`);
      this.framebuffers.main = null;
    }
    
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  _setupGLState() {
    const gl = this.gl;
    
    // Enable depth testing
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    
    // Enable blending
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(
      gl.SRC_ALPHA,
      gl.ONE_MINUS_SRC_ALPHA,
      gl.ONE,
      gl.ONE_MINUS_SRC_ALPHA
    );
    
    // Enable backface culling
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CCW);
    
    // Clear color
    gl.clearColor(0, 0, 0, 1);
    
    // Viewport
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  _setupResizeHandler() {
    let resizeTimeout;
    
    const handleResize = () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        const width = this.canvas.clientWidth * window.devicePixelRatio;
        const height = this.canvas.clientHeight * window.devicePixelRatio;
        
        if (width > 0 && height > 0) {
          this.canvas.width = width;
          this.canvas.height = height;
          
          this.uniformData.resolution = [width, height];
          
          // Update viewport
          this.gl.viewport(0, 0, width, height);
          
          // Resize textures if needed
          this._resizeTextures(width, height);
          
          console.log(`Canvas resized to ${width}x${height}`);
        }
      }, 100);
    };
    
    window.addEventListener('resize', handleResize);
    handleResize(); // Initial call
  }

  _resizeTextures(width, height) {
    const gl = this.gl;
    
    // Resize main texture
    if (this.textures.main) {
      gl.bindTexture(gl.TEXTURE_2D, this.textures.main);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        width,
        height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null
      );
    }
    
    // Resize previous frame texture
    if (this.textures.previousFrame) {
      gl.bindTexture(gl.TEXTURE_2D, this.textures.previousFrame);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        width,
        height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null
      );
    }
  }

  _updateUniformData(currentTime) {
    this.uniformData.time = currentTime;
    this.uniformData.deltaTime = currentTime - this.state.lastFrameTime;
    this.state.lastFrameTime = currentTime;
    
    // Update time-based parameters
    this.uniformData.entropyLevel = this.quantumState.getEntropy();
    this.uniformData.quantumFluctuation = 0.1 + 0.05 * Math.sin(currentTime * 0.001);
    
    // Update quantum state
    this.quantumState.update(this.uniformData);
    
    // Simulate biometric data if not provided
    if (this.uniformData.neuralActivation === 0) {
      this.uniformData.neuralActivation = 0.5 + 0.3 * Math.sin(currentTime * 0.5);
      this.uniformData.focusLevel = 0.6 + 0.2 * Math.cos(currentTime * 0.7);
      this.uniformData.heartRateVariability = 0.5 + 0.2 * Math.sin(currentTime * 0.3);
    }
    
    // Update mouse position
    if (window.mousePosition) {
      this.uniformData.mousePosition = [
        window.mousePosition.x / this.canvas.width,
        window.mousePosition.y / this.canvas.height
      ];
    }
  }

  _setUniforms() {
    const gl = this.gl;
    const program = this.programs.main;
    
    gl.useProgram(program);
    
    // Set scalar uniforms
    const scalarUniforms = {
      uTime: this.uniformData.time,
      uNeuralActivation: this.uniformData.neuralActivation,
      uFocusLevel: this.uniformData.focusLevel,
      uHeartRateVariability: this.uniformData.heartRateVariability,
      uGalvanicResponse: this.uniformData.galvanicResponse,
      uEntropyLevel: this.uniformData.entropyLevel,
      uBreathPattern: this.uniformData.breathPattern,
      uThetaWave: this.uniformData.thetaWave,
      uQuantumFluctuation: this.uniformData.quantumFluctuation,
      uCrystallizationRate: this.uniformData.crystallizationRate,
      uPatternComplexity: this.uniformData.patternComplexity,
      uRefractionIndex: this.uniformData.refractionIndex,
      uQuantumCoherence: this.uniformData.quantumCoherence
    };
    
    for (const [name, value] of Object.entries(scalarUniforms)) {
      const location = this.uniformLocations.get(name);
      if (location !== undefined) {
        gl.uniform1f(location, value);
      }
    }
    
    // Set vector uniforms
    const vec2Uniforms = {
      uResolution: this.uniformData.resolution,
      uMousePosition: this.uniformData.mousePosition
    };
    
    for (const [name, value] of Object.entries(vec2Uniforms)) {
      const location = this.uniformLocations.get(name);
      if (location !== undefined && value && value.length >= 2) {
        gl.uniform2f(location, value[0], value[1]);
      }
    }
    
    // Set vec3 uniforms
    const vec3Uniforms = {
      uBiometricVector: this.uniformData.biometricVector,
      uCameraPosition: this.uniformData.cameraPosition || [0, 0, 5],
      uLightPosition: this.uniformData.lightPosition || [2, 5, 3],
      uLightColor: this.uniformData.lightColor || [1, 1, 1]
    };
    
    for (const [name, value] of Object.entries(vec3Uniforms)) {
      const location = this.uniformLocations.get(name);
      if (location !== undefined && value && value.length >= 3) {
        gl.uniform3f(location, value[0], value[1], value[2]);
      }
    }
    
    // Set matrix uniforms (identity matrices for now)
    const identityMatrix = [
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1
    ];
    
    const matrixUniforms = {
      uModelMatrix: identityMatrix,
      uViewMatrix: identityMatrix,
      uProjectionMatrix: identityMatrix,
      uNormalMatrix: identityMatrix
    };
    
    for (const [name, value] of Object.entries(matrixUniforms)) {
      const location = this.uniformLocations.get(name);
      if (location !== undefined) {
        gl.uniformMatrix4fv(location, false, value);
      }
    }
    
    // Set texture uniforms
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.noise);
    const noiseLoc = this.uniformLocations.get('uNoiseTexture');
    if (noiseLoc !== undefined) {
      gl.uniform1i(noiseLoc, 0);
    }
    
    if (this.textures.previousFrame) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.previousFrame);
      const prevLoc = this.uniformLocations.get('uPreviousFrame');
      if (prevLoc !== undefined) {
        gl.uniform1i(prevLoc, 1);
      }
    }
  }

  _renderToFramebuffer() {
    const gl = this.gl;
    
    if (!this.framebuffers.main) {
      return false;
    }
    
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers.main);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    
    // Draw scene
    this._drawScene();
    
    // Copy to previous frame texture for temporal effects
    gl.bindTexture(gl.TEXTURE_2D, this.textures.previousFrame);
    gl.copyTexImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      0,
      0,
      this.canvas.width,
      this.canvas.height,
      0
    );
    
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    
    return true;
  }

  _drawScene() {
    const gl = this.gl;
    
    // Set uniforms
    this._setUniforms();
    
    // Bind vertex and index buffers
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.vertex);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.index);
    
    // Draw elements
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  _applyPostProcessing() {
    if (!this.programs.post) {
      return;
    }
    
    const gl = this.gl;
    
    // Bind post-processing program
    gl.useProgram(this.programs.post);
    
    // Set texture uniform
    const texLoc = gl.getUniformLocation(this.programs.post, 'uMainTexture');
    if (texLoc) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.main);
      gl.uniform1i(texLoc, 0);
    }
    
    // Draw full-screen quad
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  _updateFPS(currentTime) {
    this.state.frameCount++;
    
    if (currentTime - this.state.lastFrameTime > 1) {
      this.state.fps = this.state.frameCount;
      this.state.frameCount = 0;
      this.state.lastFrameTime = currentTime;
      
      // Adaptive quality adjustment
      this._adjustQualityLevel();
    }
  }

  _adjustQualityLevel() {
    const targetFPS = 30; // Lower target for fallback
    const currentFPS = this.state.fps;
    
    if (currentFPS < targetFPS * 0.7) {
      this.state.performanceLevel = 'low';
      this.qualitySettings.shaderComplexity = 0.5;
      this.qualitySettings.bloomEnabled = false;
    } else if (currentFPS > targetFPS * 1.3) {
      this.state.performanceLevel = 'high';
      this.qualitySettings.shaderComplexity = 1.0;
      this.qualitySettings.bloomEnabled = true;
    }
  }

  startRendering() {
    if (!this.state.initialized) {
      throw new Error('Renderer not initialized');
    }

    if (this.state.rendering || this.state.contextLost) {
      return;
    }

    this.state.rendering = true;
    console.log('Starting WebGL render loop...');

    const renderLoop = (timestamp) => {
      if (!this.state.rendering || this.state.contextLost) {
        return;
      }

      try {
        const currentTime = timestamp / 1000;
        
        // Update uniform data
        this._updateUniformData(currentTime);
        
        // Render to framebuffer if available
        const useFramebuffer = this._renderToFramebuffer();
        
        if (!useFramebuffer) {
          // Direct rendering to screen
          this.gl.clear(this.gl.COLOR_BUFFER_BIT | this.gl.DEPTH_BUFFER_BIT);
          this._drawScene();
        } else {
          // Apply post-processing
          this._applyPostProcessing();
        }
        
        // Update FPS counter
        this._updateFPS(currentTime);
        
        // Schedule next frame
        requestAnimationFrame(renderLoop);
        
      } catch (error) {
        console.error('WebGL render error:', error);
        this.state.errors.push({
          type: 'render',
          error: error.message,
          timestamp: Date.now(),
          frame: this.state.frameCount
        });
        
        // Continue rendering if not too many errors
        if (this.state.errors.length < 20) {
          requestAnimationFrame(renderLoop);
        } else {
          console.error('Too many render errors, stopping');
          this.stopRendering();
        }
      }
    };

    requestAnimationFrame(renderLoop);
  }

  stopRendering() {
    this.state.rendering = false;
    console.log('WebGL rendering stopped');
  }

  setBiometricData(data) {
    Object.assign(this.uniformData, data);
  }

  setQuantumParameters(params) {
    Object.assign(this.uniformData, params);
  }

  getPerformanceMetrics() {
    return {
      fps: this.state.fps,
      frameCount: this.state.frameCount,
      errors: this.state.errors.length,
      performanceLevel: this.state.performanceLevel,
      glVersion: this.state.glVersion,
      capabilities: this.state.capabilities,
      uniformData: this.uniformData
    };
  }

  cleanup() {
    this.stopRendering();
    
    const gl = this.gl;
    if (!gl) return;
    
    // Clean up programs
    for (const program of Object.values(this.programs)) {
      if (program) {
        gl.deleteProgram(program);
      }
    }
    
    // Clean up buffers
    for (const buffer of Object.values(this.buffers)) {
      if (buffer) {
        gl.deleteBuffer(buffer);
      }
    }
    
    // Clean up textures
    for (const texture of Object.values(this.textures)) {
      if (texture) {
        gl.deleteTexture(texture);
      }
    }
    
    // Clean up framebuffers
    for (const fb of Object.values(this.framebuffers)) {
      if (Array.isArray(fb)) {
        fb.forEach(f => f && gl.deleteFramebuffer(f));
      } else if (fb) {
        gl.deleteFramebuffer(fb);
      }
    }
    
    // Lose context
    const loseContext = gl.getExtension('WEBGL_lose_context');
    if (loseContext) {
      loseContext.loseContext();
    }
    
    console.log('WebGL renderer cleaned up');
  }

  // Utility methods
  takeScreenshot() {
    const canvas = this.canvas;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `eidolon-fallback-${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
  }

  exportState() {
    return {
      config: this.config,
      state: {
        ...this.state,
        errors: [], // Don't export errors
        contextLost: false
      },
      uniformData: this.uniformData,
      capabilities: this.state.capabilities
    };
  }
}

// Export as ES module
export { WebGLFallbackRenderer, FALLBACK_VERSION };