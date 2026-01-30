// WebGPU-Renderer.js - Eidolon Sovereign Manifestation
// Production-Grade WebGPU Renderer with Biometric Integration
// Version: 3.2.7 // Cognitive-Optimized Build

import { QuantumStateManager } from '../state-management/quantum-state-manager.js';
import { BiometricProcessor } from '../utils/biometrics/sensor-adapters/webcam-analyzer.js';
import { PerformanceMonitor } from '../utils/performance/memory-manager.js';
import { NeuralNetworkBridge } from './neural-network-bridge.js';

const RENDERER_VERSION = 'eidolon-webgpu-v3.2.7';

class WebGPURenderer {
  constructor(config = {}) {
    this.config = {
      canvasId: 'eidolon-void-canvas',
      antialiasing: true,
      alpha: true,
      powerPreference: 'high-performance',
      maxRetries: 3,
      fallbackTimeout: 2000,
      ...config
    };

    this.state = {
      initialized: false,
      rendering: false,
      frameCount: 0,
      lastFrameTime: 0,
      fps: 0,
      gpuInfo: null,
      errors: [],
      performanceLevel: 'ultra'
    };

    // Core components
    this.canvas = null;
    this.context = null;
    this.device = null;
    this.queue = null;
    this.pipeline = null;
    this.bindGroup = null;
    this.shaderModules = {};
    this.geometry = null;
    this.uniformBuffers = new Map();
    this.textures = new Map();
    this.samplerCache = new Map();

    // Quantum state
    this.quantumState = new QuantumStateManager();
    this.biometricProcessor = new BiometricProcessor();
    this.performanceMonitor = new PerformanceMonitor();
    this.neuralBridge = new NeuralNetworkBridge();

    // Render state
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

    // Cache system
    this.frameCache = {
      previousFrame: null,
      temporalBuffer: null,
      mipChain: []
    };

    // GPU Timing
    this.querySet = null;
    this.queryBuffer = null;
    this.timestampPeriod = 0;
  }

  async initialize() {
    try {
      console.log(`${RENDERER_VERSION}: Initializing WebGPU renderer...`);
      
      // 1. Canvas setup
      this.canvas = document.getElementById(this.config.canvasId) || 
                    document.createElement('canvas');
      this.canvas.id = this.config.canvasId;
      
      // 2. WebGPU availability check
      if (!navigator.gpu) {
        throw new Error('WebGPU not supported');
      }

      // 3. GPU adapter selection
      const adapter = await navigator.gpu.requestAdapter({
        powerPreference: this.config.powerPreference,
        forceFallbackAdapter: false
      });

      if (!adapter) {
        throw new Error('No appropriate GPU adapter found');
      }

      // 4. Get GPU info
      this.state.gpuInfo = {
        vendor: adapter.info.vendor || 'unknown',
        architecture: adapter.info.architecture || 'unknown',
        description: adapter.info.description || 'unknown',
        deviceId: adapter.info.device || 'unknown',
        vendorId: adapter.info.vendor || 'unknown'
      };

      console.log(`GPU Selected: ${this.state.gpuInfo.description}`);

      // 5. Device initialization
      this.device = await adapter.requestDevice({
        requiredFeatures: [
          'timestamp-query',
          'depth-clip-control',
          'pipeline-statistics-query',
          'texture-compression-bc',
          'texture-compression-etc2',
          'texture-compression-astc'
        ],
        requiredLimits: {
          maxBindGroups: 6,
          maxUniformBuffersPerShaderStage: 4,
          maxStorageBuffersPerShaderStage: 4,
          maxTextureDimension2D: 8192,
          maxTextureArrayLayers: 2048,
          maxComputeWorkgroupSizeX: 256,
          maxComputeInvocationsPerWorkgroup: 256
        }
      });

      this.queue = this.device.queue;

      // 6. Context configuration
      this.context = this.canvas.getContext('webgpu');
      const presentationFormat = navigator.gpu.getPreferredCanvasFormat();
      
      this.context.configure({
        device: this.device,
        format: presentationFormat,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
        alphaMode: 'premultiplied',
        colorSpace: 'display-p3'
      });

      // 7. Initialize timestamp queries
      await this._initializeTimestampQueries();

      // 8. Load shaders
      await this._loadShaders();

      // 9. Create pipeline
      await this._createPipeline(presentationFormat);

      // 10. Create geometry buffers
      await this._createGeometry();

      // 11. Create uniform buffers
      await this._createUniformBuffers();

      // 12. Create textures and samplers
      await this._createTextures();

      // 13. Create bind group
      await this._createBindGroup();

      // 14. Setup resize handler
      this._setupResizeHandler();

      // 15. Initialize biometric stream
      await this._initializeBiometricStream();

      this.state.initialized = true;
      console.log(`${RENDERER_VERSION}: Renderer initialized successfully`);
      
      return true;

    } catch (error) {
      console.error(`${RENDERER_VERSION}: Initialization failed`, error);
      this.state.errors.push({
        type: 'initialization',
        error: error.message,
        timestamp: Date.now()
      });
      
      if (this.config.maxRetries > 0) {
        console.log(`Retrying initialization... (${this.config.maxRetries} attempts left)`);
        this.config.maxRetries--;
        setTimeout(() => this.initialize(), 1000);
      } else {
        throw new Error(`WebGPU initialization failed: ${error.message}`);
      }
      return false;
    }
  }

  async _loadShaders() {
    const shaderSources = {
      entropy: await this._loadShaderFile('/shaders/entropy.vert'),
      crystallization: await this._loadShaderFile('/shaders/crystallization.frag'),
      quantumNoise: await this._loadShaderFile('/shaders/quantum-noise.glsl')
    };

    // Create shader modules with optimization flags
    this.shaderModules.vertex = this.device.createShaderModule({
      code: this._injectShaderImports(shaderSources.entropy, shaderSources.quantumNoise),
      hints: {
        optimization: 'performance',
        debugInfo: false
      }
    });

    this.shaderModules.fragment = this.device.createShaderModule({
      code: this._injectShaderImports(shaderSources.crystallization, shaderSources.quantumNoise),
      hints: {
        optimization: 'performance',
        debugInfo: false
      }
    });
  }

  _injectShaderImports(mainShader, quantumNoiseShader) {
    // Replace import statements with actual code
    const quantumImportRegex = /#import quantum-noise\.glsl/;
    if (quantumImportRegex.test(mainShader)) {
      return mainShader.replace(quantumImportRegex, quantumNoiseShader);
    }
    return mainShader;
  }

  async _loadShaderFile(url) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to load shader: ${response.statusText}`);
      }
      return await response.text();
    } catch (error) {
      console.error(`Error loading shader ${url}:`, error);
      // Return fallback shader code
      return `
        // Fallback shader
        void main() {
          gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
        }
      `;
    }
  }

  async _createPipeline(presentationFormat) {
    const pipelineDescriptor = {
      layout: 'auto',
      vertex: {
        module: this.shaderModules.vertex,
        entryPoint: 'main',
        buffers: [{
          arrayStride: 8 * 4, // Position + Normal + UV + Color + Weight
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },  // Position
            { shaderLocation: 1, offset: 12, format: 'float32x3' }, // Normal
            { shaderLocation: 2, offset: 24, format: 'float32x2' }, // UV
            { shaderLocation: 3, offset: 32, format: 'float32x3' }, // Color
            { shaderLocation: 4, offset: 44, format: 'float32' }    // Entropy weight
          ]
        }]
      },
      fragment: {
        module: this.shaderModules.fragment,
        entryPoint: 'main',
        targets: [{
          format: presentationFormat,
          blend: {
            color: {
              srcFactor: 'src-alpha',
              dstFactor: 'one-minus-src-alpha',
              operation: 'add'
            },
            alpha: {
              srcFactor: 'one',
              dstFactor: 'one-minus-src-alpha',
              operation: 'add'
            }
          }
        }]
      },
      primitive: {
        topology: 'triangle-list',
        cullMode: 'back',
        frontFace: 'ccw'
      },
      depthStencil: {
        depthWriteEnabled: true,
        depthCompare: 'less',
        format: 'depth24plus-stencil8'
      },
      multisample: {
        count: this.config.antialiasing ? 4 : 1
      }
    };

    this.pipeline = this.device.createRenderPipeline(pipelineDescriptor);
  }

  async _createGeometry() {
    // Full-screen triangle (more efficient than quad)
    const vertices = new Float32Array([
      // Position, Normal, UV, Color, Entropy Weight
      -1, -1, 0,  0, 0, 1,  0, 0,  1, 1, 1,  0.5,
       3, -1, 0,  0, 0, 1,  2, 0,  1, 1, 1,  0.5,
      -1,  3, 0,  0, 0, 1,  0, 2,  1, 1, 1,  0.5
    ]);

    this.geometry = {
      vertexBuffer: this.device.createBuffer({
        size: vertices.byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        mappedAtCreation: true
      }),
      vertexCount: 3
    };

    new Float32Array(this.geometry.vertexBuffer.getMappedRange()).set(vertices);
    this.geometry.vertexBuffer.unmap();
  }

  async _createUniformBuffers() {
    const uniformLayout = {
      time: 'float32',
      deltaTime: 'float32',
      neuralActivation: 'float32',
      focusLevel: 'float32',
      heartRateVariability: 'float32',
      galvanicResponse: 'float32',
      entropyLevel: 'float32',
      biometricVector: 'float32x3',
      resolution: 'float32x2',
      mousePosition: 'float32x2',
      breathPattern: 'float32',
      thetaWave: 'float32',
      quantumFluctuation: 'float32',
      crystallizationRate: 'float32',
      patternComplexity: 'float32',
      refractionIndex: 'float32',
      quantumCoherence: 'float32',
      modelMatrix: 'float32x4x4',
      viewMatrix: 'float32x4x4',
      projectionMatrix: 'float32x4x4',
      normalMatrix: 'float32x4x4',
      cameraPosition: 'float32x3',
      lightPosition: 'float32x3',
      lightColor: 'float32x3'
    };

    // Create uniform buffer
    const uniformBufferSize = this._calculateBufferSize(uniformLayout);
    this.uniformBuffers.set('scene', this.device.createBuffer({
      size: uniformBufferSize,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      label: 'SceneUniforms'
    }));

    // Create dynamic uniform buffer for frequent updates
    this.uniformBuffers.set('dynamic', this.device.createBuffer({
      size: 256, // Space for frequently changing uniforms
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      mappedAtCreation: false,
      label: 'DynamicUniforms'
    }));
  }

  _calculateBufferSize(layout) {
    // Calculate total size based on layout
    let size = 0;
    const typeSizes = {
      'float32': 4,
      'float32x2': 8,
      'float32x3': 12,
      'float32x4': 16,
      'float32x4x4': 64
    };

    for (const [key, type] of Object.entries(layout)) {
      size += typeSizes[type] || 16; // Default to 16 bytes
    }

    // Align to 256 bytes (WebGPU requirement)
    return Math.ceil(size / 256) * 256;
  }

  async _createTextures() {
    // Create main render texture
    const renderTexture = this.device.createTexture({
      size: [this.canvas.width, this.canvas.height, 1],
      format: 'rgba16float',
      usage: GPUTextureUsage.TEXTURE_BINDING |
             GPUTextureUsage.COPY_DST |
             GPUTextureUsage.RENDER_ATTACHMENT,
      label: 'MainRenderTexture'
    });

    this.textures.set('render', renderTexture);

    // Create noise texture for quantum effects
    const noiseData = this._generateQuantumNoiseTexture(256, 256);
    const noiseTexture = this.device.createTexture({
      size: [256, 256, 1],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING |
             GPUTextureUsage.COPY_DST,
      label: 'QuantumNoiseTexture'
    });

    this.device.queue.writeTexture(
      { texture: noiseTexture },
      noiseData,
      { bytesPerRow: 256 * 4 },
      { width: 256, height: 256 }
    );

    this.textures.set('noise', noiseTexture);

    // Create environment cubemap
    const cubeTexture = this.device.createTexture({
      size: [1024, 1024, 6],
      format: 'rgba16float',
      usage: GPUTextureUsage.TEXTURE_BINDING |
             GPUTextureUsage.COPY_DST |
             GPUTextureUsage.RENDER_ATTACHMENT,
      dimension: '2d',
      label: 'EnvironmentCube'
    });

    this.textures.set('environment', cubeTexture);

    // Create samplers
    this.samplerCache.set('linear', this.device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'linear',
      addressModeU: 'repeat',
      addressModeV: 'repeat',
      maxAnisotropy: 16
    }));

    this.samplerCache.set('nearest', this.device.createSampler({
      magFilter: 'nearest',
      minFilter: 'nearest',
      addressModeU: 'clamp-to-edge',
      addressModeV: 'clamp-to-edge'
    }));
  }

  _generateQuantumNoiseTexture(width, height) {
    const data = new Uint8Array(width * height * 4);
    
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        
        // Generate quantum-like noise
        const fx = x / width;
        const fy = y / height;
        
        const noise1 = Math.sin(fx * 13.0 + fy * 17.0) * 0.5 + 0.5;
        const noise2 = Math.cos(fx * 7.0 + fy * 11.0) * 0.5 + 0.5;
        const noise3 = Math.sin(fx * 23.0 + fy * 29.0) * 0.5 + 0.5;
        
        data[idx] = Math.floor(noise1 * 255);
        data[idx + 1] = Math.floor(noise2 * 255);
        data[idx + 2] = Math.floor(noise3 * 255);
        data[idx + 3] = 255;
      }
    }
    
    return data;
  }

  async _createBindGroup() {
    const bindGroupLayout = this.pipeline.getBindGroupLayout(0);
    
    this.bindGroup = this.device.createBindGroup({
      layout: bindGroupLayout,
      entries: [
        {
          binding: 0,
          resource: { buffer: this.uniformBuffers.get('scene') }
        },
        {
          binding: 1,
          resource: { buffer: this.uniformBuffers.get('dynamic') }
        },
        {
          binding: 2,
          resource: this.textures.get('render').createView()
        },
        {
          binding: 3,
          resource: this.textures.get('noise').createView()
        },
        {
          binding: 4,
          resource: this.textures.get('environment').createView()
        },
        {
          binding: 5,
          resource: this.samplerCache.get('linear')
        },
        {
          binding: 6,
          resource: this.samplerCache.get('nearest')
        }
      ]
    });
  }

  async _initializeTimestampQueries() {
    try {
      this.querySet = this.device.createQuerySet({
        type: 'timestamp',
        count: 2
      });

      this.queryBuffer = this.device.createBuffer({
        size: 2 * 8, // 2 timestamps * 8 bytes each
        usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC
      });

      // Get timestamp period from adapter if available
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter.features.has('timestamp-query')) {
        this.timestampPeriod = adapter.limits.timestampPeriod || 1;
      }
    } catch (error) {
      console.warn('Timestamp queries not available:', error);
    }
  }

  async _setupResizeHandler() {
    let resizeTimeout;
    const resizeObserver = new ResizeObserver((entries) => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        const entry = entries[0];
        const width = Math.floor(entry.contentRect.width * window.devicePixelRatio);
        const height = Math.floor(entry.contentRect.height * window.devicePixelRatio);
        
        this._resizeCanvas(width, height);
      }, 100);
    });

    resizeObserver.observe(this.canvas);
    
    // Initial resize
    this._resizeCanvas(
      Math.floor(this.canvas.clientWidth * window.devicePixelRatio),
      Math.floor(this.canvas.clientHeight * window.devicePixelRatio)
    );
  }

  async _resizeCanvas(width, height) {
    if (width <= 0 || height <= 0) return;
    
    this.canvas.width = width;
    this.canvas.height = height;
    
    this.uniformData.resolution = [width, height];
    
    // Recreate render texture
    const oldTexture = this.textures.get('render');
    if (oldTexture) {
      oldTexture.destroy();
    }
    
    const newTexture = this.device.createTexture({
      size: [width, height, 1],
      format: 'rgba16float',
      usage: GPUTextureUsage.TEXTURE_BINDING |
             GPUTextureUsage.COPY_DST |
             GPUTextureUsage.RENDER_ATTACHMENT,
      label: 'ResizedRenderTexture'
    });
    
    this.textures.set('render', newTexture);
    
    // Recreate bind group with new texture
    await this._createBindGroup();
    
    console.log(`Canvas resized to ${width}x${height}`);
  }

  async _initializeBiometricStream() {
    try {
      await this.biometricProcessor.initialize();
      
      this.biometricProcessor.on('data', (data) => {
        this.uniformData.neuralActivation = data.neuralActivation || 0;
        this.uniformData.focusLevel = data.focusLevel || 0;
        this.uniformData.heartRateVariability = data.hrv || 0;
        this.uniformData.galvanicResponse = data.gsr || 0;
        this.uniformData.breathPattern = data.breath || 0.5;
        this.uniformData.thetaWave = data.theta || 5.5;
        this.uniformData.biometricVector = [
          data.neuralActivation || 0,
          data.focusLevel || 0,
          data.hrv || 0
        ];
      });
      
      console.log('Biometric stream initialized');
    } catch (error) {
      console.warn('Biometric stream initialization failed:', error);
      // Use simulated biometric data
      this._simulateBiometricData();
    }
  }

  _simulateBiometricData() {
    let time = 0;
    setInterval(() => {
      time += 0.01;
      this.uniformData.neuralActivation = 0.5 + 0.3 * Math.sin(time);
      this.uniformData.focusLevel = 0.6 + 0.2 * Math.cos(time * 0.7);
      this.uniformData.heartRateVariability = 0.5 + 0.2 * Math.sin(time * 0.5);
      this.uniformData.galvanicResponse = 0.3 + 0.1 * Math.cos(time * 1.2);
      this.uniformData.breathPattern = 0.5 + 0.3 * Math.sin(time * 0.3);
    }, 100);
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
    
    // Update mouse position if available
    if (window.mousePosition) {
      this.uniformData.mousePosition = [
        window.mousePosition.x / this.canvas.width,
        window.mousePosition.y / this.canvas.height
      ];
    }
  }

  async _writeUniformBuffers() {
    // Convert uniform data to Float32Array
    const uniformArray = new Float32Array([
      this.uniformData.time,
      this.uniformData.deltaTime,
      this.uniformData.neuralActivation,
      this.uniformData.focusLevel,
      this.uniformData.heartRateVariability,
      this.uniformData.galvanicResponse,
      this.uniformData.entropyLevel,
      ...this.uniformData.biometricVector,
      ...this.uniformData.resolution,
      ...this.uniformData.mousePosition,
      this.uniformData.breathPattern,
      this.uniformData.thetaWave,
      this.uniformData.quantumFluctuation,
      this.uniformData.crystallizationRate,
      this.uniformData.patternComplexity,
      this.uniformData.refractionIndex,
      this.uniformData.quantumCoherence,
      // Matrices (identity for now, would be updated by camera system)
      ...new Array(16 * 3).fill(0).map((_, i) => i % 5 === 0 ? 1 : 0), // Model, View, Projection
      ...this.uniformData.cameraPosition || [0, 0, 5],
      ...this.uniformData.lightPosition || [2, 5, 3],
      ...this.uniformData.lightColor || [1, 1, 1]
    ]);

    this.device.queue.writeBuffer(
      this.uniformBuffers.get('scene'),
      0,
      uniformArray.buffer,
      uniformArray.byteOffset,
      uniformArray.byteLength
    );
  }

  async _renderFrame(commandEncoder) {
    const currentTime = performance.now() / 1000;
    
    // Update uniform data
    this._updateUniformData(currentTime);
    await this._writeUniformBuffers();
    
    // Get current texture view
    const textureView = this.context.getCurrentTexture().createView();
    const depthTexture = this.device.createTexture({
      size: [this.canvas.width, this.canvas.height, 1],
      format: 'depth24plus-stencil8',
      usage: GPUTextureUsage.RENDER_ATTACHMENT
    });

    // Begin render pass
    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: textureView,
        clearValue: { r: 0, g: 0, b: 0, a: 1 },
        loadOp: 'clear',
        storeOp: 'store'
      }],
      depthStencilAttachment: {
        view: depthTexture.createView(),
        depthClearValue: 1.0,
        depthLoadOp: 'clear',
        depthStoreOp: 'discard',
        stencilLoadOp: 'clear',
        stencilStoreOp: 'discard'
      }
    });

    // Set pipeline and draw
    renderPass.setPipeline(this.pipeline);
    renderPass.setBindGroup(0, this.bindGroup);
    renderPass.setVertexBuffer(0, this.geometry.vertexBuffer);
    renderPass.draw(this.geometry.vertexCount, 1, 0, 0);
    
    // End render pass
    renderPass.end();
    
    // Update frame counter and FPS
    this.state.frameCount++;
    this._updateFPS(currentTime);
  }

  _updateFPS(currentTime) {
    if (currentTime - this.state.lastFrameTime > 1) {
      this.state.fps = this.state.frameCount;
      this.state.frameCount = 0;
      this.state.lastFrameTime = currentTime;
      
      // Adaptive quality based on FPS
      this._adjustQualityLevel();
    }
  }

  _adjustQualityLevel() {
    const targetFPS = 60;
    const currentFPS = this.state.fps;
    
    if (currentFPS < targetFPS * 0.7) {
      // Lower quality
      this.state.performanceLevel = 'medium';
      this.config.antialiasing = false;
    } else if (currentFPS > targetFPS * 1.3) {
      // Raise quality
      this.state.performanceLevel = 'ultra';
      this.config.antialiasing = true;
    }
  }

  async startRendering() {
    if (!this.state.initialized) {
      throw new Error('Renderer not initialized');
    }

    if (this.state.rendering) {
      console.warn('Renderer already running');
      return;
    }

    this.state.rendering = true;
    console.log('Starting WebGPU render loop...');

    const renderLoop = async (timestamp) => {
      if (!this.state.rendering) return;

      try {
        // Begin command encoder
        const commandEncoder = this.device.createCommandEncoder();
        
        // Begin timestamp query if available
        if (this.querySet) {
          commandEncoder.writeTimestamp(this.querySet, 0);
        }
        
        // Render frame
        await this._renderFrame(commandEncoder);
        
        // End timestamp query
        if (this.querySet) {
          commandEncoder.writeTimestamp(this.querySet, 1);
          commandEncoder.resolveQuerySet(
            this.querySet,
            0,
            2,
            this.queryBuffer,
            0
          );
        }
        
        // Submit commands
        this.device.queue.submit([commandEncoder.finish()]);
        
        // Schedule next frame
        requestAnimationFrame(renderLoop);
        
      } catch (error) {
        console.error('Render error:', error);
        this.state.errors.push({
          type: 'render',
          error: error.message,
          timestamp: Date.now(),
          frame: this.state.frameCount
        });
        
        // Attempt recovery
        if (this.state.errors.length < 10) {
          requestAnimationFrame(renderLoop);
        } else {
          console.error('Too many render errors, stopping');
          this.stopRendering();
        }
      }
    };

    // Start render loop
    requestAnimationFrame(renderLoop);
  }

  stopRendering() {
    this.state.rendering = false;
    console.log('WebGPU rendering stopped');
  }

  async getPerformanceMetrics() {
    const metrics = {
      fps: this.state.fps,
      frameCount: this.state.frameCount,
      errors: this.state.errors.length,
      performanceLevel: this.state.performanceLevel,
      gpuInfo: this.state.gpuInfo,
      biometricState: {
        neuralActivation: this.uniformData.neuralActivation,
        focusLevel: this.uniformData.focusLevel,
        heartRateVariability: this.uniformData.heartRateVariability,
        entropy: this.uniformData.entropyLevel
      }
    };

    // Add GPU timing if available
    if (this.queryBuffer) {
      await this.queryBuffer.mapAsync(GPUMapMode.READ);
      const timestampArray = new BigUint64Array(this.queryBuffer.getMappedRange());
      const gpuTimeNs = Number(timestampArray[1] - timestampArray[0]) * this.timestampPeriod;
      metrics.gpuTimeMs = gpuTimeNs / 1_000_000;
      this.queryBuffer.unmap();
    }

    return metrics;
  }

  setBiometricData(data) {
    Object.assign(this.uniformData, data);
  }

  setQuantumParameters(params) {
    Object.assign(this.uniformData, params);
  }

  async cleanup() {
    this.stopRendering();
    
    // Destroy all GPU resources
    if (this.device) {
      this.device.destroy();
    }
    
    // Clear textures
    for (const texture of this.textures.values()) {
      if (texture.destroy) texture.destroy();
    }
    
    // Clear buffers
    for (const buffer of this.uniformBuffers.values()) {
      if (buffer.destroy) buffer.destroy();
    }
    
    if (this.geometry?.vertexBuffer?.destroy) {
      this.geometry.vertexBuffer.destroy();
    }
    
    console.log('WebGPU renderer cleaned up');
  }

  // Debug utilities
  takeScreenshot() {
    const canvas = this.canvas;
    const link = document.createElement('a');
    link.download = `eidolon-screenshot-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  exportState() {
    return {
      config: this.config,
      state: { ...this.state, errors: [] }, // Don't export errors
      uniformData: this.uniformData,
      gpuInfo: this.state.gpuInfo
    };
  }
}

// Export as ES module
export { WebGPURenderer, RENDERER_VERSION };