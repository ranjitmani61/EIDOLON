-- Biometric Timeseries Schema
-- TimescaleDB optimized tables for biometric data storage

-- ===== BIOMETRIC SAMPLES TABLE =====
CREATE TABLE IF NOT EXISTS biometric_samples (
    time TIMESTAMPTZ NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES cognitive_sessions(id) ON DELETE CASCADE,
    heart_rate SMALLINT CHECK (heart_rate >= 30 AND heart_rate <= 250),
    hrv SMALLINT CHECK (hrv >= 0 AND hrv <= 1000),
    skin_conductance FLOAT CHECK (skin_conductance >= 0),
    pupil_diameter FLOAT CHECK (pupil_diameter >= 0),
    blink_rate SMALLINT CHECK (blink_rate >= 0),
    breathing_rate SMALLINT CHECK (breathing_rate >= 0 AND breathing_rate <= 60),
    sample_quality FLOAT CHECK (sample_quality >= 0 AND sample_quality <= 1),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Convert to hypertable
SELECT create_hypertable('biometric_samples', 'time', if_not_exists => TRUE);

-- Indexes
CREATE INDEX idx_biometric_samples_user_id ON biometric_samples(user_id, time DESC);
CREATE INDEX idx_biometric_samples_session_id ON biometric_samples(session_id, time DESC);
CREATE INDEX idx_biometric_samples_quality ON biometric_samples(sample_quality) WHERE sample_quality > 0.7;

-- ===== BIOMETRIC AGGREGATES TABLE =====
CREATE TABLE IF NOT EXISTS biometric_aggregates (
    time TIMESTAMPTZ NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    avg_heart_rate FLOAT,
    min_heart_rate SMALLINT,
    max_heart_rate SMALLINT,
    avg_hrv FLOAT,
    avg_skin_conductance FLOAT,
    avg_pupil_diameter FLOAT,
    avg_blink_rate FLOAT,
    avg_breathing_rate FLOAT,
    sample_count INTEGER,
    quality_score FLOAT
);

-- Convert to hypertable
SELECT create_hypertable('biometric_aggregates', 'time', if_not_exists => TRUE);

-- Indexes
CREATE INDEX idx_biometric_aggregates_user_id ON biometric_aggregates(user_id, time DESC);

-- ===== CONTINUOUS AGGREGATES =====

-- 1-minute aggregates
CREATE MATERIALIZED VIEW IF NOT EXISTS biometric_samples_1min
WITH (timescaledb.continuous) AS
SELECT 
    time_bucket('1 minute', time) as bucket,
    user_id,
    session_id,
    AVG(heart_rate)::FLOAT as avg_heart_rate,
    MIN(heart_rate) as min_heart_rate,
    MAX(heart_rate) as max_heart_rate,
    AVG(hrv)::FLOAT as avg_hrv,
    AVG(skin_conductance)::FLOAT as avg_skin_conductance,
    AVG(pupil_diameter)::FLOAT as avg_pupil_diameter,
    AVG(blink_rate)::FLOAT as avg_blink_rate,
    AVG(breathing_rate)::FLOAT as avg_breathing_rate,
    COUNT(*) as sample_count,
    AVG(sample_quality)::FLOAT as avg_quality
FROM biometric_samples
GROUP BY bucket, user_id, session_id
WITH NO DATA;

-- 5-minute aggregates
CREATE MATERIALIZED VIEW IF NOT EXISTS biometric_samples_5min
WITH (timescaledb.continuous) AS
SELECT 
    time_bucket('5 minutes', time) as bucket,
    user_id,
    AVG(heart_rate)::FLOAT as avg_heart_rate,
    STDDEV(heart_rate)::FLOAT as stddev_heart_rate,
    AVG(hrv)::FLOAT as avg_hrv,
    AVG(skin_conductance)::FLOAT as avg_skin_conductance,
    AVG(pupil_diameter)::FLOAT as avg_pupil_diameter,
    AVG(blink_rate)::FLOAT as avg_blink_rate,
    AVG(breathing_rate)::FLOAT as avg_breathing_rate,
    COUNT(*) as sample_count
FROM biometric_samples
GROUP BY bucket, user_id
WITH NO DATA;

-- 1-hour aggregates
CREATE MATERIALIZED VIEW IF NOT EXISTS biometric_samples_1hour
WITH (timescaledb.continuous) AS
SELECT 
    time_bucket('1 hour', time) as bucket,
    user_id,
    AVG(heart_rate)::FLOAT as avg_heart_rate,
    MIN(heart_rate) as min_heart_rate,
    MAX(heart_rate) as max_heart_rate,
    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY heart_rate) as median_heart_rate,
    AVG(hrv)::FLOAT as avg_hrv,
    AVG(skin_conductance)::FLOAT as avg_skin_conductance,
    COUNT(*) as sample_count
FROM biometric_samples
GROUP BY bucket, user_id
WITH NO DATA;

-- Add refresh policies
SELECT add_continuous_aggregate_policy('biometric_samples_1min',
    start_offset => INTERVAL '1 hour',
    end_offset => INTERVAL '1 minute',
    schedule_interval => INTERVAL '1 minute');

SELECT add_continuous_aggregate_policy('biometric_samples_5min',
    start_offset => INTERVAL '3 hours',
    end_offset => INTERVAL '5 minutes',
    schedule_interval => INTERVAL '5 minutes');

SELECT add_continuous_aggregate_policy('biometric_samples_1hour',
    start_offset => INTERVAL '1 day',
    end_offset => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour');

-- ===== COMPRESSION POLICY =====
ALTER TABLE biometric_samples SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'user_id',
    timescaledb.compress_orderby = 'time DESC'
);

SELECT add_compression_policy('biometric_samples', INTERVAL '7 days');

-- ===== RETENTION POLICY =====
SELECT add_retention_policy('biometric_samples', INTERVAL '90 days');

-- ===== HELPER FUNCTIONS =====

-- Function to get biometric baseline
CREATE OR REPLACE FUNCTION get_user_biometric_baseline(
    p_user_id UUID,
    p_lookback_days INTEGER DEFAULT 30
) RETURNS TABLE (
    baseline_heart_rate FLOAT,
    baseline_hrv FLOAT,
    baseline_skin_conductance FLOAT,
    baseline_breathing_rate FLOAT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        AVG(heart_rate)::FLOAT,
        AVG(hrv)::FLOAT,
        AVG(skin_conductance)::FLOAT,
        AVG(breathing_rate)::FLOAT
    FROM biometric_samples
    WHERE user_id = p_user_id
    AND time > NOW() - (p_lookback_days || ' days')::INTERVAL
    AND sample_quality > 0.7;
END;
$$ LANGUAGE plpgsql;

-- Function to detect anomalies
CREATE OR REPLACE FUNCTION detect_biometric_anomalies(
    p_user_id UUID,
    p_threshold_stddev FLOAT DEFAULT 3.0
) RETURNS TABLE (
    time TIMESTAMPTZ,
    metric VARCHAR(50),
    value FLOAT,
    deviation FLOAT
) AS $$
BEGIN
    RETURN QUERY
    WITH stats AS (
        SELECT 
            AVG(heart_rate) as avg_hr,
            STDDEV(heart_rate) as stddev_hr,
            AVG(hrv) as avg_hrv,
            STDDEV(hrv) as stddev_hrv
        FROM biometric_samples
        WHERE user_id = p_user_id
        AND time > NOW() - INTERVAL '24 hours'
    )
    SELECT 
        bs.time,
        'heart_rate'::VARCHAR(50),
        bs.heart_rate::FLOAT,
        ABS(bs.heart_rate - s.avg_hr) / NULLIF(s.stddev_hr, 0)
    FROM biometric_samples bs, stats s
    WHERE bs.user_id = p_user_id
    AND ABS(bs.heart_rate - s.avg_hr) > p_threshold_stddev * s.stddev_hr
    ORDER BY bs.time DESC
    LIMIT 100;
END;
$$ LANGUAGE plpgsql;

-- ===== COMMENTS =====
COMMENT ON TABLE biometric_samples IS 'Raw biometric sensor data optimized for time-series';
COMMENT ON TABLE biometric_aggregates IS 'Pre-aggregated biometric statistics';
