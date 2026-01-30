-- Intent History Schema
-- Stores user intent predictions and their evolution over time

-- ===== INTENT PREDICTIONS TABLE =====
CREATE TABLE IF NOT EXISTS intent_predictions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES cognitive_sessions(id) ON DELETE CASCADE,
    predicted_intent VARCHAR(100) NOT NULL,
    intent_category VARCHAR(50) NOT NULL,
    confidence_score FLOAT NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),
    context_data JSONB NOT NULL,
    behavioral_signals JSONB,
    predicted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    validated BOOLEAN,
    actual_intent VARCHAR(100),
    validation_time_ms INTEGER,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes
CREATE INDEX idx_intent_predictions_user_id ON intent_predictions(user_id);
CREATE INDEX idx_intent_predictions_session_id ON intent_predictions(session_id);
CREATE INDEX idx_intent_predictions_predicted_at ON intent_predictions(predicted_at DESC);
CREATE INDEX idx_intent_predictions_intent ON intent_predictions(predicted_intent);
CREATE INDEX idx_intent_predictions_category ON intent_predictions(intent_category);
CREATE INDEX idx_intent_predictions_confidence ON intent_predictions(confidence_score DESC);
CREATE INDEX idx_intent_predictions_context ON intent_predictions USING gin(context_data);

-- Convert to hypertable
SELECT create_hypertable('intent_predictions', 'predicted_at', if_not_exists => TRUE);

-- ===== INTENT SEQUENCES TABLE =====
CREATE TABLE IF NOT EXISTS intent_sequences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sequence_data JSONB NOT NULL,
    sequence_length INTEGER NOT NULL,
    transition_probabilities JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_intent_sequences_user_id ON intent_sequences(user_id);
CREATE INDEX idx_intent_sequences_created_at ON intent_sequences(created_at DESC);

-- ===== INTENT ACCURACY TABLE =====
CREATE TABLE IF NOT EXISTS intent_accuracy_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_version VARCHAR(50) NOT NULL,
    time_period TSTZRANGE NOT NULL,
    total_predictions INTEGER NOT NULL,
    correct_predictions INTEGER NOT NULL,
    accuracy FLOAT NOT NULL CHECK (accuracy >= 0 AND accuracy <= 1),
    precision_score FLOAT CHECK (precision_score >= 0 AND precision_score <= 1),
    recall_score FLOAT CHECK (recall_score >= 0 AND recall_score <= 1),
    f1_score FLOAT CHECK (f1_score >= 0 AND f1_score <= 1),
    confusion_matrix JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_intent_accuracy_period ON intent_accuracy_metrics USING gist(time_period);
CREATE INDEX idx_intent_accuracy_model ON intent_accuracy_metrics(model_version);

-- ===== CONTINUOUS AGGREGATES =====

-- Hourly intent aggregates
CREATE MATERIALIZED VIEW IF NOT EXISTS intent_predictions_hourly
WITH (timescaledb.continuous) AS
SELECT 
    time_bucket('1 hour', predicted_at) as bucket,
    user_id,
    intent_category,
    COUNT(*) as prediction_count,
    AVG(confidence_score) as avg_confidence,
    COUNT(*) FILTER (WHERE validated = TRUE AND predicted_intent = actual_intent) as correct_count,
    COUNT(*) FILTER (WHERE validated = TRUE) as validated_count
FROM intent_predictions
GROUP BY bucket, user_id, intent_category
WITH NO DATA;

-- Add refresh policy
SELECT add_continuous_aggregate_policy('intent_predictions_hourly',
    start_offset => INTERVAL '3 hours',
    end_offset => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour');

-- ===== RETENTION POLICY =====
SELECT add_retention_policy('intent_predictions', INTERVAL '120 days');

-- ===== COMMENTS =====
COMMENT ON TABLE intent_predictions IS 'User intent predictions with confidence scores';
COMMENT ON TABLE intent_sequences IS 'Sequential patterns of user intents';
COMMENT ON TABLE intent_accuracy_metrics IS 'Model accuracy metrics over time';
