-- User Patterns Schema
-- Stores learned behavioral patterns and preferences

-- ===== USER BEHAVIORAL PATTERNS TABLE =====
CREATE TABLE IF NOT EXISTS user_behavioral_patterns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pattern_name VARCHAR(100) NOT NULL,
    pattern_type VARCHAR(50) NOT NULL,
    frequency VARCHAR(20) NOT NULL,
    occurrence_count INTEGER NOT NULL DEFAULT 1,
    confidence FLOAT NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
    pattern_features JSONB NOT NULL,
    temporal_data JSONB,
    first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes
CREATE INDEX idx_user_patterns_user_id ON user_behavioral_patterns(user_id);
CREATE INDEX idx_user_patterns_type ON user_behavioral_patterns(pattern_type);
CREATE INDEX idx_user_patterns_active ON user_behavioral_patterns(is_active) WHERE is_active = TRUE;
CREATE INDEX idx_user_patterns_confidence ON user_behavioral_patterns(confidence DESC);
CREATE INDEX idx_user_patterns_features ON user_behavioral_patterns USING gin(pattern_features);

-- ===== USER PREFERENCES TABLE =====
CREATE TABLE IF NOT EXISTS user_learned_preferences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    preference_category VARCHAR(50) NOT NULL,
    preference_key VARCHAR(100) NOT NULL,
    preference_value JSONB NOT NULL,
    confidence FLOAT NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
    evidence_count INTEGER NOT NULL DEFAULT 1,
    learned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_confirmed TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, preference_category, preference_key)
);

-- Indexes
CREATE INDEX idx_user_preferences_user_id ON user_learned_preferences(user_id);
CREATE INDEX idx_user_preferences_category ON user_learned_preferences(preference_category);
CREATE INDEX idx_user_preferences_confidence ON user_learned_preferences(confidence DESC);

-- ===== USER INTERACTION PATTERNS TABLE =====
CREATE TABLE IF NOT EXISTS user_interaction_patterns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    interaction_type VARCHAR(50) NOT NULL,
    context JSONB NOT NULL,
    timing_data JSONB,
    success_rate FLOAT CHECK (success_rate >= 0 AND success_rate <= 1),
    avg_duration_ms INTEGER,
    occurrence_count INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_interaction_patterns_user_id ON user_interaction_patterns(user_id);
CREATE INDEX idx_interaction_patterns_type ON user_interaction_patterns(interaction_type);
CREATE INDEX idx_interaction_patterns_success ON user_interaction_patterns(success_rate DESC);

-- ===== USER ADAPTATION HISTORY TABLE =====
CREATE TABLE IF NOT EXISTS user_adaptation_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    adaptation_type VARCHAR(50) NOT NULL,
    previous_state JSONB,
    new_state JSONB NOT NULL,
    reason TEXT,
    confidence FLOAT CHECK (confidence >= 0 AND confidence <= 1),
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    validated BOOLEAN,
    validation_result JSONB
);

-- Indexes
CREATE INDEX idx_adaptation_history_user_id ON user_adaptation_history(user_id);
CREATE INDEX idx_adaptation_history_type ON user_adaptation_history(adaptation_type);
CREATE INDEX idx_adaptation_history_applied_at ON user_adaptation_history(applied_at DESC);

-- Convert to hypertable
SELECT create_hypertable('user_adaptation_history', 'applied_at', if_not_exists => TRUE);

-- ===== FUNCTIONS =====

-- Function to update pattern occurrence
CREATE OR REPLACE FUNCTION increment_pattern_occurrence(
    p_user_id UUID,
    p_pattern_name VARCHAR(100)
) RETURNS VOID AS $$
BEGIN
    UPDATE user_behavioral_patterns
    SET 
        occurrence_count = occurrence_count + 1,
        last_seen = NOW(),
        confidence = LEAST(confidence + 0.05, 1.0)
    WHERE user_id = p_user_id
    AND pattern_name = p_pattern_name;
END;
$$ LANGUAGE plpgsql;

-- Function to get user pattern summary
CREATE OR REPLACE FUNCTION get_user_pattern_summary(p_user_id UUID)
RETURNS TABLE (
    total_patterns INTEGER,
    active_patterns INTEGER,
    avg_confidence FLOAT,
    most_common_type VARCHAR(50)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(*)::INTEGER as total_patterns,
        COUNT(*) FILTER (WHERE is_active = TRUE)::INTEGER as active_patterns,
        AVG(confidence)::FLOAT as avg_confidence,
        MODE() WITHIN GROUP (ORDER BY pattern_type) as most_common_type
    FROM user_behavioral_patterns
    WHERE user_id = p_user_id;
END;
$$ LANGUAGE plpgsql;

-- ===== VIEWS =====

-- Active user patterns view
CREATE OR REPLACE VIEW active_user_patterns AS
SELECT 
    user_id,
    pattern_type,
    COUNT(*) as pattern_count,
    AVG(confidence) as avg_confidence,
    MAX(last_seen) as most_recent
FROM user_behavioral_patterns
WHERE is_active = TRUE
GROUP BY user_id, pattern_type;

-- ===== RETENTION POLICY =====
SELECT add_retention_policy('user_adaptation_history', INTERVAL '365 days');

-- ===== COMMENTS =====
COMMENT ON TABLE user_behavioral_patterns IS 'Learned behavioral patterns per user';
COMMENT ON TABLE user_learned_preferences IS 'User preferences learned from behavior';
COMMENT ON TABLE user_interaction_patterns IS 'Interaction patterns and success rates';
COMMENT ON TABLE user_adaptation_history IS 'History of system adaptations to user behavior';
