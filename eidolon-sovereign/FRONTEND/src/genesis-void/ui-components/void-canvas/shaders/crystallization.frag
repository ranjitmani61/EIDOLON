// CRYSTALLIZATION FRAGMENT SHADER - Eidolon Sovereign Manifestation
// Real-time Pattern Formation Based on Cognitive State
// Version: 4.2.1 // Entropy-Driven Build

#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;

// Input from Vertex Shader
in vec3 v_world_position;
in vec3 v_normal;
in vec2 v_texcoord;
in vec3 v_color;
in float v_entropy;
in float v_cognitive_load;
in vec3 v_view_direction;
in vec4 v_shadow_coord;

// Quantum System Uniforms
uniform float u_time;
uniform float u_neural_activation;
uniform float u_focus_level;
uniform float u_heart_rate_variability;
uniform float u_galvanic_response;
uniform float u_entropy_level;
uniform vec3 u_biometric_vector;
uniform vec3 u_camera_position;
uniform vec3 u_light_position;
uniform vec3 u_light_color;
uniform float u_crystallization_rate;
uniform float u_pattern_complexity;
uniform float u_refraction_index;
uniform float u_quantum_coherence;

// Textures
uniform sampler2D u_noise_texture;
uniform sampler2D u_gradient_texture;
uniform samplerCube u_environment_map;
uniform sampler2D u_shadow_map;
uniform sampler2D u_previous_frame;
uniform sampler3D u_lut_3d;

// Output
out vec4 frag_color;

// Import Quantum Noise Functions
float quantum_perlin_noise(vec3 p);
float fqbm(vec3 p, int octaves, float lacunarity, float gain);
float entropy_field(vec3 p);
float wave_function_collapse(vec3 position, float time);
vec4 quantum_texture(vec3 position, float time);

// Crystallization Pattern Generation
float voronoi_crystal(vec2 p, float scale, float randomness) {
    vec2 i = floor(p * scale);
    vec2 f = fract(p * scale);
    
    float min_dist = 1.0;
    
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            vec2 neighbor = vec2(float(x), float(y));
            vec2 point = quantum_hash(vec3(i + neighbor, 0.0)).xy;
            point = 0.5 + 0.5 * sin(u_time * 0.1 + 6.2831 * point);
            vec2 diff = neighbor + point * randomness - f;
            float dist = length(diff);
            min_dist = min(min_dist, dist);
        }
    }
    
    return min_dist;
}

// Dendritic Growth Simulation
float dendritic_growth(vec2 uv, float time) {
    float growth = 0.0;
    vec2 seed = uv * u_pattern_complexity;
    
    // Main branches
    for (int i = 0; i < 5; i++) {
        float angle = float(i) * 2.0 * PI / 5.0 + time * 0.05;
        vec2 direction = vec2(cos(angle), sin(angle));
        float branch = 1.0 - smoothstep(0.0, 0.3, abs(dot(normalize(seed), direction) - 0.7));
        growth += branch * (0.7 + 0.3 * sin(time * 0.2 + float(i)));
    }
    
    // Sub-branches (fractal)
    for (int j = 0; j < 3; j++) {
        float scale = pow(2.0, float(j));
        vec2 sub_uv = seed * scale;
        float sub_growth = 0.0;
        
        for (int k = 0; k < 3; k++) {
            float sub_angle = float(k) * 2.0 * PI / 3.0 + time * 0.1;
            vec2 sub_dir = vec2(cos(sub_angle), sin(sub_angle));
            float sub_branch = 1.0 - smoothstep(0.0, 0.2, abs(dot(normalize(sub_uv), sub_dir) - 0.8));
            sub_growth += sub_branch * 0.3;
        }
        
        growth += sub_growth / scale;
    }
    
    return clamp(growth, 0.0, 1.0);
}

// Crystal Lattice Formation
float crystal_lattice(vec3 position, float time) {
    float lattice = 0.0;
    
    // 3D lattice structure
    for (int i = 0; i < 3; i++) {
        for (int j = 0; j < 3; j++) {
            for (int k = 0; k < 3; k++) {
                vec3 cell = vec3(float(i), float(j), float(k)) * 0.5;
                vec3 delta = position - cell;
                float dist = length(delta);
                
                // Crystal potential field
                float potential = 1.0 / (1.0 + dist * 10.0);
                
                // Quantum oscillation
                float oscillation = sin(time * 2.0 + dot(cell, vec3(1,2,3)));
                
                lattice += potential * (0.8 + 0.2 * oscillation);
            }
        }
    }
    
    // Add noise for crystal imperfections
    lattice += quantum_perlin_noise(position * 4.0) * 0.1;
    
    return clamp(lattice, 0.0, 1.0);
}

// Refraction and Internal Reflection
vec3 crystal_refraction(vec3 view_dir, vec3 normal, float ior) {
    float ratio = 1.0 / ior;
    float cos_theta = dot(-view_dir, normal);
    float k = 1.0 - ratio * ratio * (1.0 - cos_theta * cos_theta);
    
    if (k < 0.0) {
        // Total internal reflection
        return reflect(view_dir, normal);
    } else {
        return ratio * view_dir + (ratio * cos_theta - sqrt(k)) * normal;
    }
}

// Chromatic Dispersion
vec3 chromatic_dispersion(vec3 view_dir, vec3 normal, float ior_base, float dispersion_strength) {
    vec3 refracted_r = crystal_refraction(view_dir, normal, ior_base);
    vec3 refracted_g = crystal_refraction(view_dir, normal, ior_base * (1.0 + dispersion_strength * 0.01));
    vec3 refracted_b = crystal_refraction(view_dir, normal, ior_base * (1.0 + dispersion_strength * 0.02));
    
    // Sample environment map for each color channel
    vec3 env_r = texture(u_environment_map, refracted_r).rgb;
    vec3 env_g = texture(u_environment_map, refracted_g).rgb;
    vec3 env_b = texture(u_environment_map, refracted_b).rgb;
    
    return vec3(env_r.r, env_g.g, env_b.b);
}

// Main Crystallization Function
vec4 crystallize(vec3 position, vec3 normal, vec3 view_dir, float time) {
    // Base pattern generation
    float voronoi = voronoi_crystal(position.xy, 3.0 + u_pattern_complexity * 2.0, 0.8);
    float dendritic = dendritic_growth(position.xy, time);
    float lattice = crystal_lattice(position, time);
    
    // Cognitive state influences pattern blend
    float neural_blend = u_neural_activation;
    float focus_blend = u_focus_level;
    float entropy_blend = v_entropy;
    
    // Pattern combination with biometric weighting
    float pattern1 = mix(voronoi, dendritic, neural_blend);
    float pattern2 = mix(pattern1, lattice, focus_blend);
    float final_pattern = mix(pattern2, 1.0 - pattern2, entropy_blend * 0.3);
    
    // Crystal growth animation
    float growth = sin(time * u_crystallization_rate * 2.0 + dot(position, vec3(1,2,3)));
    final_pattern *= 0.8 + 0.2 * growth;
    
    // Quantum coherence effect
    final_pattern += (u_quantum_coherence - 0.5) * 0.2 * sin(time * 5.0);
    
    // Generate crystal colors
    vec3 base_color = vec3(0.1, 0.3, 0.8); // Blue crystal base
    vec3 accent_color = vec3(0.8, 0.9, 1.0); // Icy highlights
    
    // Color variation based on pattern
    vec3 crystal_color = mix(base_color, accent_color, final_pattern);
    
    // Add iridescence
    float iridescence = sin(dot(normal, vec3(1,1,1)) * 10.0 + time * 2.0) * 0.5 + 0.5;
    crystal_color += vec3(iridescence * 0.2, iridescence * 0.1, 0.0);
    
    // Transparency based on focus
    float alpha = 0.3 + u_focus_level * 0.5;
    alpha *= 0.8 + 0.2 * final_pattern;
    
    return vec4(crystal_color, alpha);
}

// Lighting Calculation
vec3 calculate_lighting(vec3 position, vec3 normal, vec3 albedo) {
    vec3 light_dir = normalize(u_light_position - position);
    vec3 view_dir = normalize(u_camera_position - position);
    vec3 half_dir = normalize(light_dir + view_dir);
    
    // Diffuse lighting
    float diff = max(dot(normal, light_dir), 0.0);
    vec3 diffuse = diff * u_light_color * albedo;
    
    // Specular lighting (crystal-like)
    float spec = pow(max(dot(normal, half_dir), 0.0), 64.0);
    vec3 specular = spec * u_light_color * 0.5;
    
    // Fresnel effect
    float fresnel = pow(1.0 - max(dot(view_dir, normal), 0.0), 3.0);
    vec3 fresnel_color = mix(albedo, vec3(1.0), fresnel * 0.3);
    
    // Shadow calculation
    float shadow = 1.0;
    if (texture(u_shadow_map, v_shadow_coord.xy).r < v_shadow_coord.z - 0.005) {
        shadow = 0.5;
    }
    
    return (diffuse + specular) * shadow * fresnel_color;
}

void main() {
    // Normalize inputs
    vec3 world_pos = v_world_position;
    vec3 normal = normalize(v_normal);
    vec3 view_dir = normalize(v_view_direction);
    float time = u_time * 0.001;
    
    // Generate crystallization
    vec4 crystal = crystallize(world_pos, normal, view_dir, time);
    
    // Apply refraction if transparent enough
    if (crystal.a < 0.9) {
        // Chromatic dispersion
        vec3 refracted_color = chromatic_dispersion(
            view_dir,
            normal,
            u_refraction_index,
            u_galvanic_response * 2.0
        );
        
        // Blend with crystal color
        crystal.rgb = mix(crystal.rgb, refracted_color, 0.3);
    }
    
    // Calculate lighting
    vec3 lit_color = calculate_lighting(world_pos, normal, crystal.rgb);
    
    // Add self-illumination based on neural activation
    float glow = u_neural_activation * 0.3;
    lit_color += crystal.rgb * glow;
    
    // Entropy-driven edge glow
    float edge = 1.0 - abs(dot(normal, view_dir));
    edge = pow(edge, 3.0) * v_entropy * 0.5;
    lit_color += vec3(0.5, 0.7, 1.0) * edge;
    
    // Temporal feedback (memory effect)
    vec4 previous = texture(u_previous_frame, v_texcoord);
    lit_color = mix(lit_color, previous.rgb, 0.1 * (1.0 - u_focus_level));
    
    // Final color with gamma correction
    lit_color = pow(lit_color, vec3(1.0/2.2));
    
    // Output final color
    frag_color = vec4(lit_color, crystal.a);
    
    // Cognitive state visualization overlay (debug mode)
    #ifdef DEBUG_COGNITIVE
    if (u_neural_activation > 0.8) {
        frag_color.rgb += vec3(0.1, 0, 0);
    }
    if (u_focus_level > 0.8) {
        frag_color.rgb += vec3(0, 0.1, 0);
    }
    #endif
}