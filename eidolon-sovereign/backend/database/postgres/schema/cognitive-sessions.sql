-- ⚡ BACKEND/database/postgres/schema/cognitive-sessions.sql
-- Drop existing tables if they exist
DROP TABLE IF EXISTS cognitive_sessions CASCADE;
DROP TABLE IF EXISTS user_patterns CASCADE;
DROP TABLE IF EXISTS intent_history CASCADE;
DROP TABLE IF EXISTS biometric_timeseries CASCADE;
DROP TABLE IF EXISTS entropy_patterns CASCADE;
DROP TABLE IF EXISTS neural_signatures CASCADE;

-- Create cognitive_sessions table
CREATE TABLE cognitive_sessions (
    session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_hash VARCHAR(64) NOT NULL, -- Hashed user identifier for privacy
    session_start TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    session_end TIMESTAMP WITH TIME ZONE,
    initial_entropy DECIMAL(4,3) NOT NULL DEFAULT 0.5,
    final_entropy DECIMAL(4,3),
    avg_attention_score DECIMAL(4,3),
    total_interactions INTEGER DEFAULT 0,
    dominant_intent VARCHAR(50),
    anomaly_count INTEGER DEFAULT 0,
    session_summary JSONB,
    
    -- Indexes
    INDEX idx_cognitive_sessions_user_hash (user_hash),
    INDEX idx_cognitive_sessions_session_start (session_start),
    INDEX idx_cognitive_sessions_dominant_intent (dominant_intent),
    
    -- Constraints
    CHECK (initial_entropy >= 0 AND initial_entropy <= 1),
    CHECK (final_entropy IS NULL OR (final_entropy >= 0 AND final_entropy <= 1)),
    CHECK (avg_attention_score IS NULL OR (avg_attention_score >= 0 AND avg_attention_score <= 1))
);

-- Create user_patterns table
CREATE TABLE user_patterns (
    pattern_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_hash VARCHAR(64) NOT NULL,
    pattern_type VARCHAR(50) NOT NULL,
    pattern_data JSONB NOT NULL,
    pattern_signature BYTEA, -- Neural signature of the pattern
    confidence_score DECIMAL(4,3) NOT NULL DEFAULT 0.7,
    first_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    occurrence_count INTEGER DEFAULT 1,
    is_anomalous BOOLEAN DEFAULT FALSE,
    metadata JSONB,
    
    -- Indexes
    INDEX idx_user_patterns_user_hash (user_hash),
    INDEX idx_user_patterns_pattern_type (pattern_type),
    INDEX idx_user_patterns_first_seen (first_seen),
    INDEX idx_user_patterns_is_anomalous (is_anomalous),
    
    -- Constraints
    CHECK (confidence_score >= 0 AND confidence_score <= 1),
    UNIQUE (user_hash, pattern_type, md5(pattern_data::text))
);

-- Create intent_history table
CREATE TABLE intent_history (
    intent_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES cognitive_sessions(session_id) ON DELETE CASCADE,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Intent predictions (probabilities)
    exploration DECIMAL(4,3) NOT NULL DEFAULT 0.0,
    focus DECIMAL(4,3) NOT NULL DEFAULT 0.0,
    curiosity DECIMAL(4,3) NOT NULL DEFAULT 0.0,
    confusion DECIMAL(4,3) NOT NULL DEFAULT 0.0,
    insight DECIMAL(4,3) NOT NULL DEFAULT 0.0,
    fatigue DECIMAL(4,3) NOT NULL DEFAULT 0.0,
    anxiety DECIMAL(4,3) NOT NULL DEFAULT 0.0,
    calm DECIMAL(4,3) NOT NULL DEFAULT 0.0,
    
    -- Additional metrics
    entropy DECIMAL(4,3) NOT NULL DEFAULT 0.5,
    attention_score DECIMAL(4,3) NOT NULL DEFAULT 0.5,
    confidence DECIMAL(4,3) NOT NULL DEFAULT 0.5,
    
    -- Biometric snapshot
    biometric_snapshot JSONB,
    
    -- Response data
    response_type VARCHAR(50),
    response_content JSONB,
    processing_time_ms INTEGER,
    
    -- Indexes
    INDEX idx_intent_history_session_id (session_id),
    INDEX idx_intent_history_timestamp (timestamp),
    INDEX idx_intent_history_entropy (entropy),
    INDEX idx_intent_history_dominant_intent (
        GREATEST(exploration, focus, curiosity, confusion, insight, fatigue, anxiety, calm)
    ),
    
    -- Constraints
    CHECK (entropy >= 0 AND entropy <= 1),
    CHECK (attention_score >= 0 AND attention_score <= 1),
    CHECK (confidence >= 0 AND confidence <= 1),
    CHECK (
        exploration >= 0 AND exploration <= 1 AND
        focus >= 0 AND focus <= 1 AND
        curiosity >= 0 AND curiosity <= 1 AND
        confusion >= 0 AND confusion <= 1 AND
        insight >= 0 AND insight <= 1 AND
        fatigue >= 0 AND fatigue <= 1 AND
        anxiety >= 0 AND anxiety <= 1 AND
        calm >= 0 AND calm <= 1
    ),
    CHECK (GREATEST(exploration, focus, curiosity, confusion, insight, fatigue, anxiety, calm) <= 1.0)
);

-- Create biometric_timeseries table (for TimescaleDB)
CREATE TABLE biometric_timeseries (
    time TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    session_id UUID NOT NULL,
    user_hash VARCHAR(64) NOT NULL,
    
    -- Biometric readings
    heart_rate DECIMAL(5,2),
    pupil_dilation DECIMAL(3,2),
    blink_rate DECIMAL(5,2),
    breath_pattern DECIMAL(5,2),
    galvanic_response DECIMAL(4,3),
    
    -- EEG frequencies
    eeg_alpha DECIMAL(4,3),
    eeg_beta DECIMAL(4,3),
    eeg_theta DECIMAL(4,3),
    eeg_gamma DECIMAL(4,3),
    
    -- Derived metrics
    attention_score DECIMAL(4,3),
    entropy DECIMAL(4,3),
    cognitive_load DECIMAL(4,3),
    
    -- Metadata
    device_id VARCHAR(100),
    sensor_confidence DECIMAL(4,3) DEFAULT 0.9,
    is_interpolated BOOLEAN DEFAULT FALSE,
    
    -- Indexes
    INDEX idx_biometric_timeseries_session_id (session_id),
    INDEX idx_biometric_timeseries_user_hash (user_hash),
    INDEX idx_biometric_timeseries_time (time),
    
    -- Constraints
    CHECK (heart_rate IS NULL OR (heart_rate >= 40 AND heart_rate <= 200)),
    CHECK (pupil_dilation IS NULL OR (pupil_dilation >= 2.0 AND pupil_dilation <= 8.0)),
    CHECK (attention_score IS NULL OR (attention_score >= 0 AND attention_score <= 1)),
    CHECK (entropy IS NULL OR (entropy >= 0 AND entropy <= 1))
);

-- Create entropy_patterns table
CREATE TABLE entropy_patterns (
    pattern_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pattern_hash VARCHAR(64) NOT NULL UNIQUE,
    pattern_type VARCHAR(50) NOT NULL,
    entropy_sequence DECIMAL(4,3)[] NOT NULL, -- Array of entropy values
    frequency INTEGER DEFAULT 1,
    first_observed TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_observed TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    associated_intents JSONB,
    anomaly_score DECIMAL(4,3) DEFAULT 0.0,
    metadata JSONB,
    
    -- Indexes
    INDEX idx_entropy_patterns_pattern_hash (pattern_hash),
    INDEX idx_entropy_patterns_pattern_type (pattern_type),
    INDEX idx_entropy_patterns_anomaly_score (anomaly_score),
    
    -- Constraints
    CHECK (anomaly_score >= 0 AND anomaly_score <= 1)
);

-- Create neural_signatures table
CREATE TABLE neural_signatures (
    signature_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_hash VARCHAR(64) NOT NULL,
    signature_type VARCHAR(50) NOT NULL,
    signature_vector BYTEA NOT NULL, -- Encrypted neural signature
    signature_hash VARCHAR(64) NOT NULL UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT TRUE,
    confidence DECIMAL(4,3) DEFAULT 0.8,
    metadata JSONB,
    
    -- Indexes
    INDEX idx_neural_signatures_user_hash (user_hash),
    INDEX idx_neural_signatures_signature_hash (signature_hash),
    INDEX idx_neural_signatures_expires_at (expires_at),
    INDEX idx_neural_signatures_is_active (is_active),
    
    -- Constraints
    CHECK (confidence >= 0 AND confidence <= 1)
);

-- Create materialized views for analytics
CREATE MATERIALIZED VIEW daily_cognitive_metrics AS
SELECT 
    DATE(session_start) AS date,
    COUNT(DISTINCT session_id) AS session_count,
    COUNT(DISTINCT user_hash) AS unique_users,
    AVG(initial_entropy) AS avg_initial_entropy,
    AVG(final_entropy) AS avg_final_entropy,
    AVG(avg_attention_score) AS avg_attention_score,
    MODE() WITHIN GROUP (ORDER BY dominant_intent) AS most_common_intent,
    SUM(anomaly_count) AS total_anomalies,
    AVG(total_interactions) AS avg_interactions_per_session
FROM cognitive_sessions
WHERE session_start >= NOW() - INTERVAL '30 days'
GROUP BY DATE(session_start)
WITH DATA;

-- Create function to update session end
CREATE OR REPLACE FUNCTION update_session_end()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE cognitive_sessions
    SET session_end = NOW()
    WHERE session_id = NEW.session_id
    AND session_end IS NULL;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for session updates
CREATE TRIGGER intent_history_session_update
AFTER INSERT ON intent_history
FOR EACH ROW
EXECUTE FUNCTION update_session_end();

-- Create function to calculate entropy trend
CREATE OR REPLACE FUNCTION calculate_entropy_trend(
    p_session_id UUID,
    p_window_size INTEGER DEFAULT 10
)
RETURNS TABLE(
    time_window INTEGER,
    avg_entropy DECIMAL(4,3),
    entropy_trend DECIMAL(6,4)
) AS $$
BEGIN
    RETURN QUERY
    WITH windowed_data AS (
        SELECT 
            ROW_NUMBER() OVER (ORDER BY timestamp) AS row_num,
            entropy
        FROM intent_history
        WHERE session_id = p_session_id
        ORDER BY timestamp
    ),
    sliding_windows AS (
        SELECT 
            w1.row_num AS window_start,
            AVG(w2.entropy) AS window_avg,
            REGR_SLOPE(w2.row_num::FLOAT, w2.entropy) OVER (
                ORDER BY w1.row_num
                ROWS BETWEEN CURRENT ROW AND p_window_size FOLLOWING
            ) AS trend
        FROM windowed_data w1
        JOIN windowed_data w2 ON w2.row_num BETWEEN w1.row_num AND w1.row_num + p_window_size - 1
        GROUP BY w1.row_num
        HAVING COUNT(*) = p_window_size
    )
    SELECT 
        window_start,
        window_avg::DECIMAL(4,3),
        COALESCE(trend, 0)::DECIMAL(6,4)
    FROM sliding_windows
    ORDER BY window_start;
END;
$$ LANGUAGE plpgsql;

-- Create indexes for TimescaleDB hypertable
-- Note: Run this after creating the hypertable in TimescaleDB
-- SELECT create_hypertable('biometric_timeseries', 'time');

-- Create composite indexes for common queries
CREATE INDEX idx_intent_history_session_timestamp 
ON intent_history(session_id, timestamp DESC);

CREATE INDEX idx_user_patterns_tracking 
ON user_patterns(user_hash, pattern_type, last_seen DESC);

-- Create function to clean old data (for GDPR compliance)
CREATE OR REPLACE FUNCTION cleanup_old_data(
    p_retention_days INTEGER DEFAULT 90
)
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    -- Delete old sessions and cascade to related data
    WITH deleted_sessions AS (
        DELETE FROM cognitive_sessions
        WHERE session_start < NOW() - (p_retention_days || ' days')::INTERVAL
        RETURNING session_id
    )
    SELECT COUNT(*) INTO deleted_count FROM deleted_sessions;
    
    -- Delete old neural signatures
    DELETE FROM neural_signatures
    WHERE expires_at < NOW();
    
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Create view for real-time monitoring
CREATE VIEW realtime_cognitive_monitor AS
SELECT 
    cs.session_id,
    cs.user_hash,
    cs.session_start,
    cs.dominant_intent,
    cs.avg_attention_score,
    cs.anomaly_count,
    ih.timestamp AS last_interaction,
    ih.entropy AS current_entropy,
    ih.attention_score AS current_attention,
    NOW() - ih.timestamp AS time_since_last_interaction
FROM cognitive_sessions cs
LEFT JOIN LATERAL (
    SELECT * FROM intent_history
    WHERE session_id = cs.session_id
    ORDER BY timestamp DESC
    LIMIT 1
) ih ON true
WHERE cs.session_end IS NULL;