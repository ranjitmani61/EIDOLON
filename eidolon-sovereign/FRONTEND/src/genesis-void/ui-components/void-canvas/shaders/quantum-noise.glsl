// QUANTUM NOISE GENERATOR - Eidolon Sovereign Manifestation
// Production-Grade Quantum Field Simulator for Cognitive Interface
// Version: 3.1.4 // Quantum-Entangled Build

precision highp float;
precision highp int;

#define PI 3.141592653589793
#define EULER 2.718281828459045
#define PLANCK 6.62607015e-34

// Quantum State Definitions
struct QuantumState {
    vec4 amplitude;
    float phase;
    float entanglement;
    float coherence;
    vec3 spin;
};

// Neural Biometric Inputs (Live from WebSocket Stream)
uniform float u_time;                    // Milliseconds since session start
uniform float u_neural_activation;       // 0.0-1.0 from EEG/ECG
uniform float u_focus_level;             // 0.0-1.0 pupil dilation/attention
uniform float u_heart_rate_variability;  // Normalized HRV
uniform float u_galvanic_response;       // Skin conductance 0.0-1.0
uniform vec3 u_biometric_vector;         // Combined biometric state
uniform float u_entropy_level;           // System entropy 0.0-1.0
uniform sampler2D u_previous_frame;      // Temporal feedback buffer
uniform sampler2D u_global_data;         // External data streams
uniform vec2 u_resolution;               // Viewport dimensions
uniform vec2 u_mouse_position;           // Normalized cursor ghost
uniform float u_breath_pattern;          // 0.0-1.0 respiration cycle
uniform float u_theta_wave;              // Neural theta frequency 4-8Hz

// Quantum Noise Core Functions
float quantum_hash(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yxz + 19.19);
    return fract((p.x + p.y) * p.z);
}

vec4 quantum_state_entanglement(vec4 a, vec4 b, float t) {
    float phase = mod(t * u_theta_wave * 2.0 * PI, 2.0 * PI);
    vec4 superposition = a * cos(phase) + b * sin(phase);
    float decoherence = 1.0 - u_focus_level * 0.5;
    return mix(superposition, (a + b) * 0.5, decoherence);
}

float quantum_perlin_noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    
    float a = quantum_hash(i + vec3(0,0,0));
    float b = quantum_hash(i + vec3(1,0,0));
    float c = quantum_hash(i + vec3(0,1,0));
    float d = quantum_hash(i + vec3(1,1,0));
    float e = quantum_hash(i + vec3(0,0,1));
    float f_val = quantum_hash(i + vec3(1,0,1));
    float g = quantum_hash(i + vec3(0,1,1));
    float h = quantum_hash(i + vec3(1,1,1));
    
    float x1 = mix(a, b, u.x);
    float x2 = mix(c, d, u.x);
    float y1 = mix(x1, x2, u.y);
    
    float x3 = mix(e, f_val, u.x);
    float x4 = mix(g, h, u.x);
    float y2 = mix(x3, x4, u.y);
    
    return mix(y1, y2, u.z) * 2.0 - 1.0;
}

// Fractal Quantum Brownian Motion with Biometric Modulation
float fqbm(vec3 p, int octaves, float lacunarity, float gain) {
    float amplitude = 1.0;
    float frequency = 1.0;
    float total = 0.0;
    float normalization = 0.0;
    
    for (int i = 0; i < octaves; i++) {
        float noise = quantum_perlin_noise(p * frequency + u_biometric_vector);
        total += amplitude * noise;
        normalization += amplitude;
        amplitude *= gain * (0.8 + u_neural_activation * 0.4);
        frequency *= lacunarity * (1.0 + u_heart_rate_variability * 0.2);
    }
    
    return total / normalization;
}

// Quantum Wave Function Collapse Simulation
float wave_function_collapse(vec3 position, float time) {
    vec3 p = position * 2.0;
    float wave = 0.0;
    
    // Superposition of multiple quantum states
    for (int i = 0; i < 5; i++) {
        float fi = float(i);
        vec3 offset = vec3(fi * 0.317, fi * 0.615, fi * 0.259);
        float frequency = 1.0 + fi * 0.5 + u_theta_wave * 2.0;
        float phase = time * frequency + fi * 1.618;
        
        // Quantum interference pattern
        wave += sin(dot(p, vec3(0.8, 0.6, 0.4)) * frequency + phase) *
                exp(-length(p) * 0.5) *
                (0.7 + 0.3 * sin(time * 0.5 + fi));
    }
    
    // Measurement/collapse based on attention
    float collapse_probability = u_focus_level * 0.8 + 0.2;
    wave = mix(wave, quantum_perlin_noise(p * 4.0), collapse_probability);
    
    return wave * 0.5 + 0.5;
}

// Entropy Field Generator
float entropy_field(vec3 p) {
    float entropy = 0.0;
    float scale = 1.0;
    
    // Multi-scale entropy simulation
    for (int i = 0; i < 6; i++) {
        float fi = float(i);
        float noise1 = quantum_perlin_noise(p * scale);
        float noise2 = quantum_perlin_noise(p * scale * 1.618 + vec3(12.34, 56.78, 91.01));
        
        // Entropic interference
        entropy += abs(noise1 - noise2) / scale;
        scale *= 1.8 + u_entropy_level * 0.5;
    }
    
    // Modulate with biometric state
    entropy *= 0.5 + u_galvanic_response * 0.5;
    entropy = pow(entropy, 1.0 - u_neural_activation * 0.3);
    
    return clamp(entropy, 0.0, 1.0);
}

// Quantum Tunneling Effect
float quantum_tunnel(vec3 p, float time) {
    vec3 tunnel_p = p * 2.0;
    float tunnel = 0.0;
    
    // Create tunnel-like structure
    float radial = length(tunnel_p.xy);
    float angular = atan(tunnel_p.y, tunnel_p.x);
    
    // Spiral quantum field
    for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float spiral = sin(radial * 8.0 - angular * 3.0 + time * (1.0 + fi * 0.5));
        tunnel += spiral * exp(-radial * 2.0) * (0.3 + 0.7 * quantum_hash(vec3(fi)));
    }
    
    // Add quantum noise details
    tunnel += quantum_perlin_noise(tunnel_p * 4.0) * 0.2;
    
    return tunnel * 0.5 + 0.5;
}

// Biometric-Responsive Quantum Texture
vec4 quantum_texture(vec3 position, float time) {
    // Base quantum field
    float q1 = fqbm(position, 6, 2.0, 0.5);
    float q2 = fqbm(position * 1.618 + vec3(100), 4, 1.8, 0.6);
    
    // Entropy layer
    float entropy = entropy_field(position + vec3(time * 0.1));
    
    // Wave function
    float wave = wave_function_collapse(position, time * 0.5);
    
    // Tunnel effect (activated during high focus)
    float tunnel = quantum_tunnel(position, time);
    
    // Blend based on biometric state
    float neural_blend = u_neural_activation;
    float focus_blend = u_focus_level;
    
    // Primary field (neural influenced)
    float primary = mix(q1, wave, neural_blend);
    
    // Secondary field (focus influenced)
    float secondary = mix(q2, tunnel, focus_blend * 0.7);
    
    // Entropy interference
    float combined = primary * (1.0 - entropy * 0.3) + secondary * entropy * 0.3;
    
    // Breath rhythm modulation
    combined *= 0.8 + 0.2 * sin(time * u_breath_pattern * 2.0 * PI);
    
    // Generate color from quantum state
    vec3 color = vec3(
        combined,
        combined * 0.8 + entropy * 0.2,
        combined * 0.6 + wave * 0.4
    );
    
    // Gamma correction with biometric awareness
    color = pow(color, vec3(1.0 / (2.0 - u_focus_level * 0.5)));
    
    return vec4(color, 1.0);
}

// Real-time Quantum State Transition
QuantumState evolve_quantum_state(QuantumState current, float dt) {
    QuantumState next;
    
    // Schrödinger-like evolution
    float phase_velocity = 1.0 + u_neural_activation * 2.0;
    next.phase = mod(current.phase + dt * phase_velocity * 2.0 * PI, 2.0 * PI);
    
    // Amplitude evolution with decoherence
    float decoherence_rate = 0.1 * (1.0 - u_focus_level);
    next.amplitude = mix(
        current.amplitude * vec4(
            cos(next.phase),
            sin(next.phase),
            cos(next.phase * 0.5),
            sin(next.phase * 0.5)
        ),
        current.amplitude,
        decoherence_rate
    );
    
    // Entanglement based on HRV
    next.entanglement = clamp(
        current.entanglement + (u_heart_rate_variability - 0.5) * dt * 0.1,
        0.0, 1.0
    );
    
    // Coherence decay and revival
    next.coherence = current.coherence * 0.95 + u_focus_level * 0.05;
    
    // Spin precession
    next.spin = current.spin + vec3(
        sin(u_time * 0.001),
        cos(u_time * 0.0013),
        sin(u_time * 0.0007)
    ) * dt;
    
    return next;
}

// Export quantum noise value for external use
float get_quantum_noise(vec3 position) {
    return fqbm(position, 5, 2.0, 0.5);
}