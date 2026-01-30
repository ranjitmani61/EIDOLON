-- EIDOLON Neural Patterns Migration
-- Version: 002
-- Description: Tables for pattern detection, neural processing, and cognitive analytics

-- ===== PATTERN DETECTIONS TABLE =====
CREATE TABLE IF NOT EXISTS pattern_detections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES cognitive_sessions(id) ON DELETE CASCADE,
    pattern_type VARCHAR(50) NOT NULL,
    pattern_data JSONB NOT NULL,
    confidence_score FLOAT NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),
    detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb,
    features JSONB DEFAULT '{}'::jsonb,
    visual_data JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for pattern detections
CREATE INDEX idx_pattern_detections_user_id ON pattern_detections(user_id);
CREATE INDEX idx_pattern_detections_session_id ON pattern_detections(session_id);
CREATE INDEX idx_pattern_detections_type ON pattern_detections(pattern_type);
CREATE INDEX idx_pattern_detections_detected_at ON pattern_detections(detected_at DESC);
CREATE INDEX idx_pattern_detections_confidence ON pattern_detections(confidence_score DESC);
CREATE INDEX idx_pattern_detections_data ON pattern_detections USING gin(pattern_data);

-- Convert to hypertable
SELECT create_hypertable('pattern_detections', 'detected_at', if_not_exists => TRUE);

-- ===== PATTERN CLUSTERS TABLE =====
CREATE TABLE IF NOT EXISTS pattern_clusters (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cluster_id INTEGER NOT NULL,
    pattern_type VARCHAR(50) NOT NULL,
    centroid JSONB NOT NULL,
    pattern_ids UUID[] NOT NULL,
    cluster_size INTEGER NOT NULL,
    cohesion_score FLOAT CHECK (cohesion_score >= 0 AND cohesion_score <= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for pattern clusters
CREATE INDEX idx_pattern_clusters_user_id ON pattern_clusters(user_id);
CREATE INDEX idx_pattern_clusters_type ON pattern_clusters(pattern_type);
CREATE INDEX idx_pattern_clusters_created_at ON pattern_clusters(created_at DESC);

-- ===== HESITATION EVENTS TABLE =====
CREATE TABLE IF NOT EXISTS hesitation_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES cognitive_sessions(id) ON DELETE CASCADE,
    hesitation_score FLOAT NOT NULL CHECK (hesitation_score >= 0 AND hesitation_score <= 1),
    uncertainty_level FLOAT NOT NULL CHECK (uncertainty_level >= 0 AND uncertainty_level <= 1),
    cursor_position JSONB NOT NULL,
    hesitation_points JSONB NOT NULL,
    detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    duration_ms INTEGER,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for hesitation events
CREATE INDEX idx_hesitation_events_user_id ON hesitation_events(user_id);
CREATE INDEX idx_hesitation_events_session_id ON hesitation_events(session_id);
CREATE INDEX idx_hesitation_events_detected_at ON hesitation_events(detected_at DESC);
CREATE INDEX idx_hesitation_events_score ON hesitation_events(hesitation_score DESC);

-- Convert to hypertable
SELECT create_hypertable('hesitation_events', 'detected_at', if_not_exists => TRUE);

-- ===== COGNITIVE STATES TABLE =====
CREATE TABLE IF NOT EXISTS cognitive_states (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES cognitive_sessions(id) ON DELETE CASCADE,
    state_type VARCHAR(50) NOT NULL,
    cognitive_load FLOAT NOT NULL CHECK (cognitive_load >= 0 AND cognitive_load <= 1),
    focus_score FLOAT NOT NULL CHECK (focus_score >= 0 AND focus_score <= 1),
    stress_level FLOAT NOT NULL CHECK (stress_level >= 0 AND stress_level <= 1),
    engagement_level FLOAT NOT NULL CHECK (engagement_level >= 0 AND engagement_level <= 1),
    measured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    recommendations TEXT[],
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for cognitive states
CREATE INDEX idx_cognitive_states_user_id ON cognitive_states(user_id);
CREATE INDEX idx_cognitive_states_session_id ON cognitive_states(session_id);
CREATE INDEX idx_cognitive_states_measured_at ON cognitive_states(measured_at DESC);
CREATE INDEX idx_cognitive_states_type ON cognitive_states(state_type);

-- Convert to hypertable
SELECT create_hypertable('cognitive_states', 'measured_at', if_not_exists => TRUE);

-- ===== NEURAL MODELS TABLE =====
CREATE TABLE IF NOT EXISTS neural_models (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_name VARCHAR(100) UNIQUE NOT NULL,
    model_type VARCHAR(50) NOT NULL,
    version VARCHAR(20) NOT NULL,
    architecture JSONB NOT NULL,
    parameters JSONB NOT NULL,
    performance_metrics JSONB,
    file_path TEXT,
    file_size_bytes BIGINT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for neural models
CREATE INDEX idx_neural_models_name ON neural_models(model_name);
CREATE INDEX idx_neural_models_type ON neural_models(model_type);
CREATE INDEX idx_neural_models_active ON neural_models(is_active) WHERE is_active = TRUE;

-- ===== MODEL INFERENCES TABLE =====
CREATE TABLE IF NOT EXISTS model_inferences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_id UUID NOT NULL REFERENCES neural_models(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    input_data JSONB NOT NULL,
    output_data JSONB NOT NULL,
    confidence_scores JSONB,
    inference_time_ms FLOAT NOT NULL,
    gpu_used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for model inferences
CREATE INDEX idx_model_inferences_model_id ON model_inferences(model_id);
CREATE INDEX idx_model_inferences_user_id ON model_inferences(user_id);
CREATE INDEX idx_model_inferences_created_at ON model_inferences(created_at DESC);
CREATE INDEX idx_model_inferences_inference_time ON model_inferences(inference_time_ms);

-- Convert to hypertable
SELECT create_hypertable('model_inferences', 'created_at', if_not_exists => TRUE);

-- ===== PATTERN ANALYTICS TABLE =====
CREATE TABLE IF NOT EXISTS pattern_analytics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    time_period TSTZRANGE NOT NULL,
    pattern_type VARCHAR(50) NOT NULL,
    total_patterns INTEGER NOT NULL,
    unique_patterns INTEGER NOT NULL,
    avg_confidence FLOAT,
    top_patterns JSONB,
    trends JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for pattern analytics
CREATE INDEX idx_pattern_analytics_user_id ON pattern_analytics(user_id);
CREATE INDEX idx_pattern_analytics_period ON pattern_analytics USING gist(time_period);
CREATE INDEX idx_pattern_analytics_type ON pattern_analytics(pattern_type);

-- ===== FUNCTIONS =====

-- Function to calculate pattern confidence
CREATE OR REPLACE FUNCTION calculate_pattern_confidence(
    pattern_data JSONB,
    historical_patterns JSONB[]
) RETURNS FLOAT AS $$
DECLARE
    base_confidence FLOAT := 0.5;
    similarity_bonus FLOAT := 0.0;
BEGIN
    -- Simple confidence calculation
    -- In production, this would use more sophisticated algorithms
    IF jsonb_array_length(pattern_data->'features') > 0 THEN
        base_confidence := base_confidence + 0.2;
    END IF;
    
    RETURN LEAST(base_confidence + similarity_bonus, 1.0);
END;
$$ LANGUAGE plpgsql;

-- Function to aggregate cognitive state
CREATE OR REPLACE FUNCTION aggregate_cognitive_state(
    p_user_id UUID,
    p_time_range TSTZRANGE
) RETURNS TABLE (
    avg_cognitive_load FLOAT,
    avg_focus FLOAT,
    avg_stress FLOAT,
    avg_engagement FLOAT,
    dominant_state VARCHAR(50)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        AVG(cognitive_load)::FLOAT,
        AVG(focus_score)::FLOAT,
        AVG(stress_level)::FLOAT,
        AVG(engagement_level)::FLOAT,
        MODE() WITHIN GROUP (ORDER BY state_type)
    FROM cognitive_states
    WHERE user_id = p_user_id
    AND measured_at <@ p_time_range;
END;
$$ LANGUAGE plpgsql;

-- Function to detect pattern anomalies
CREATE OR REPLACE FUNCTION detect_pattern_anomalies(
    p_user_id UUID,
    p_lookback_hours INTEGER DEFAULT 24
) RETURNS TABLE (
    pattern_id UUID,
    anomaly_score FLOAT,
    reason TEXT
) AS $$
BEGIN
    RETURN QUERY
    WITH pattern_stats AS (
        SELECT 
            pattern_type,
            AVG(confidence_score) as avg_confidence,
            STDDEV(confidence_score) as stddev_confidence
        FROM pattern_detections
        WHERE user_id = p_user_id
        AND detected_at > NOW() - (p_lookback_hours || ' hours')::INTERVAL
        GROUP BY pattern_type
    )
    SELECT 
        pd.id,
        ABS(pd.confidence_score - ps.avg_confidence) / NULLIF(ps.stddev_confidence, 0) as anomaly_score,
        'Confidence deviation from mean' as reason
    FROM pattern_detections pd
    JOIN pattern_stats ps ON pd.pattern_type = ps.pattern_type
    WHERE pd.user_id = p_user_id
    AND ABS(pd.confidence_score - ps.avg_confidence) > 2 * ps.stddev_confidence
    ORDER BY anomaly_score DESC;
END;
$$ LANGUAGE plpgsql;

-- ===== VIEWS =====

-- Pattern summary view
CREATE OR REPLACE VIEW pattern_summary AS
SELECT 
    user_id,
    pattern_type,
    COUNT(*) as total_detections,
    AVG(confidence_score) as avg_confidence,
    MAX(detected_at) as last_detected,
    COUNT(DISTINCT DATE_TRUNC('day', detected_at)) as days_active
FROM pattern_detections
GROUP BY user_id, pattern_type;

-- User cognitive profile view
CREATE OR REPLACE VIEW user_cognitive_profiles AS
SELECT 
    cs.user_id,
    AVG(cs.cognitive_load) as avg_cognitive_load,
    AVG(cs.focus_score) as avg_focus,
    AVG(cs.stress_level) as avg_stress,
    AVG(cs.engagement_level) as avg_engagement,
    COUNT(DISTINCT pd.pattern_type) as unique_patterns,
    COUNT(he.id) as hesitation_events
FROM cognitive_states cs
LEFT JOIN pattern_detections pd ON cs.user_id = pd.user_id
LEFT JOIN hesitation_events he ON cs.user_id = he.user_id
WHERE cs.measured_at > NOW() - INTERVAL '30 days'
GROUP BY cs.user_id;

-- ===== CONTINUOUS AGGREGATES =====

-- Hourly pattern aggregates
CREATE MATERIALIZED VIEW IF NOT EXISTS pattern_detections_hourly
WITH (timescaledb.continuous) AS
SELECT 
    time_bucket('1 hour', detected_at) as bucket,
    user_id,
    pattern_type,
    COUNT(*) as detection_count,
    AVG(confidence_score) as avg_confidence,
    MAX(confidence_score) as max_confidence
FROM pattern_detections
GROUP BY bucket, user_id, pattern_type
WITH NO DATA;

-- Add refresh policy
SELECT add_continuous_aggregate_policy('pattern_detections_hourly',
    start_offset => INTERVAL '3 hours',
    end_offset => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour');

-- ===== RETENTION POLICIES =====

-- Keep raw pattern detections for 90 days
SELECT add_retention_policy('pattern_detections', INTERVAL '90 days');

-- Keep hesitation events for 60 days
SELECT add_retention_policy('hesitation_events', INTERVAL '60 days');

-- Keep cognitive states for 180 days
SELECT add_retention_policy('cognitive_states', INTERVAL '180 days');

-- ===== COMMENTS =====

COMMENT ON TABLE pattern_detections IS 'Detected cognitive and behavioral patterns';
COMMENT ON TABLE pattern_clusters IS 'Clustered patterns for analysis';
COMMENT ON TABLE hesitation_events IS 'User hesitation and uncertainty events';
COMMENT ON TABLE cognitive_states IS 'Cognitive state measurements';
COMMENT ON TABLE neural_models IS 'Neural network model registry';
COMMENT ON TABLE model_inferences IS 'Model inference logs';
COMMENT ON TABLE pattern_analytics IS 'Aggregated pattern analytics';

-- Migration complete
SELECT 'Migration 002 completed successfully' as status;
