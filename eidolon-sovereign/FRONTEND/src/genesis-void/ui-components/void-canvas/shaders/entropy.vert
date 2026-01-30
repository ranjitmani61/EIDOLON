// ENTROPY VERTEX SHADER - Eidolon Sovereign Manifestation
// Real-time Vertex Deformation Based on Cognitive Entropy
// Version: 2.0.8 // Neural-Integrated Build

#version 300 es
precision highp float;
precision highp int;

in vec3 a_position;
in vec3 a_normal;
in vec2 a_texcoord;
in vec3 a_color;
in float a_entropy_weight;

// Quantum System Uniforms
uniform float u_time;
uniform float u_entropy_level;
uniform float u_neural_activation;
uniform float u_focus_level;
uniform float u_heart_rate_variability;
uniform vec3 u_biometric_vector;
uniform mat4 u_model_matrix;
uniform mat4 u_view_matrix;
uniform mat4 u_projection_matrix;
uniform mat4 u_normal_matrix;
uniform vec3 u_camera_position;
uniform float u_quantum_fluctuation;

// Entropy Deformation Parameters
uniform float u_entropy_amplitude;
uniform float u_entropy_frequency;
uniform float u_entropy_speed;
uniform float u_deformation_strength;

// Output to Fragment Shader
out vec3 v_world_position;
out vec3 v_normal;
out vec2 v_texcoord;
out vec3 v_color;
out float v_entropy;
out float v_cognitive_load;
out vec3 v_view_direction;
out vec4 v_shadow_coord;

// Import Quantum Noise Functions
float quantum_perlin_noise(vec3 p);
float fqbm(vec3 p, int octaves, float lacunarity, float gain);
float entropy_field(vec3 p);

// Cognitive Entropy Deformation Function
vec3 apply_entropy_deformation(vec3 position, vec3 normal, float time) {
    vec3 deformed = position;
    
    // Base entropy noise
    float entropy_noise = entropy_field(position * u_entropy_frequency + time * u_entropy_speed);
    
    // Neural activation modulates deformation
    float neural_factor = u_neural_activation * 2.0 - 1.0;
    
    // Multi-layer deformation
    for (int i = 0; i < 3; i++) {
        float layer = float(i) * 0.5;
        vec3 sample_pos = position * (1.0 + layer) + normal * layer;
        
        float noise1 = fqbm(sample_pos * 2.0 + time * 0.1, 3, 2.0, 0.5);
        float noise2 = fqbm(sample_pos * 1.618 - time * 0.07, 3, 1.8, 0.6);
        
        // Interference pattern
        float interference = sin(noise1 * 4.0 * PI + noise2 * 2.0 * PI) * 0.5 + 0.5;
        
        // Apply with biometric weighting
        float weight = a_entropy_weight * (0.5 + 0.5 * interference);
        deformed += normal * noise1 * weight * u_deformation_strength * u_entropy_amplitude;
        
        // Tangential deformation
        vec3 tangent = normalize(cross(normal, vec3(0, 1, 0)));
        if (length(tangent) < 0.01) {
            tangent = normalize(cross(normal, vec3(1, 0, 0)));
        }
        vec3 bitangent = cross(normal, tangent);
        
        deformed += tangent * noise1 * weight * u_deformation_strength * 0.3;
        deformed += bitangent * noise2 * weight * u_deformation_strength * 0.3;
    }
    
    // Pulse with heart rate variability
    float pulse = sin(time * 2.0 * PI * (0.5 + u_heart_rate_variability));
    deformed += normal * pulse * 0.02 * u_deformation_strength;
    
    // Quantum fluctuation effect
    deformed += normal * u_quantum_fluctuation * sin(time * 5.0 + dot(position, vec3(1,2,3)));
    
    return deformed;
}

// Normal deformation calculation
vec3 calculate_deformed_normal(vec3 position, vec3 original_normal) {
    // Finite difference normal calculation for deformed surface
    float epsilon = 0.001;
    
    vec3 dx1 = apply_entropy_deformation(position + vec3(epsilon, 0, 0), original_normal, u_time);
    vec3 dx2 = apply_entropy_deformation(position - vec3(epsilon, 0, 0), original_normal, u_time);
    vec3 dy1 = apply_entropy_deformation(position + vec3(0, epsilon, 0), original_normal, u_time);
    vec3 dy2 = apply_entropy_deformation(position - vec3(0, epsilon, 0), original_normal, u_time);
    vec3 dz1 = apply_entropy_deformation(position + vec3(0, 0, epsilon), original_normal, u_time);
    vec3 dz2 = apply_entropy_deformation(position - vec3(0, 0, epsilon), original_normal, u_time);
    
    vec3 tangent_x = (dx1 - dx2) / (2.0 * epsilon);
    vec3 tangent_y = (dy1 - dy2) / (2.0 * epsilon);
    vec3 tangent_z = (dz1 - dz2) / (2.0 * epsilon);
    
    return normalize(cross(tangent_y, tangent_x));
}

void main() {
    // Calculate cognitive load metric
    v_cognitive_load = u_neural_activation * 0.7 + u_focus_level * 0.3;
    
    // Apply entropy deformation
    vec3 world_pos = (u_model_matrix * vec4(a_position, 1.0)).xyz;
    vec3 world_normal = normalize((u_normal_matrix * vec4(a_normal, 0.0)).xyz);
    
    vec3 deformed_pos = apply_entropy_deformation(world_pos, world_normal, u_time * 0.001);
    vec3 deformed_normal = calculate_deformed_normal(world_pos, world_normal);
    
    // Calculate entropy at vertex
    v_entropy = entropy_field(deformed_pos * 0.5);
    
    // Pass data to fragment shader
    v_world_position = deformed_pos;
    v_normal = deformed_normal;
    v_texcoord = a_texcoord;
    v_color = a_color * (0.8 + 0.2 * v_entropy);
    v_view_direction = normalize(u_camera_position - deformed_pos);
    
    // Shadow calculation
    v_shadow_coord = u_projection_matrix * u_view_matrix * vec4(deformed_pos, 1.0);
    
    // Final position with cognitive modulation
    float focus_modulation = 1.0 + (u_focus_level - 0.5) * 0.1;
    vec4 final_position = u_projection_matrix * u_view_matrix * vec4(deformed_pos * focus_modulation, 1.0);
    
    // Subtle neural tremor
    float neural_tremor = sin(u_time * 0.003 + dot(deformed_pos, vec3(1,2,3))) * 0.0001 * u_neural_activation;
    final_position.xy += vec2(neural_tremor, neural_tremor * 0.7);
    
    gl_Position = final_position;
    
    // Point size for particle systems (if used)
    gl_PointSize = 2.0 + v_entropy * 3.0 + u_neural_activation * 2.0;
}