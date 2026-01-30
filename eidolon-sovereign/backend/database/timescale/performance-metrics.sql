-- Performance Metrics Schema
-- TimescaleDB optimized tables for system performance monitoring

-- ===== API PERFORMANCE METRICS TABLE =====
CREATE TABLE IF NOT EXISTS api_performance_metrics (
    time TIMESTAMPTZ NOT NULL,
    endpoint VARCHAR(255) NOT NULL,
    method VARCHAR(10) NOT NULL,
    status_code SMALLINT NOT NULL,
    response_time_ms FLOAT NOT NULL,
    request_size_bytes INTEGER,
    response_size_bytes INTEGER,
    user_id UUID,
    error_message TEXT,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Convert to hypertable
SELECT create_hypertable('api_performance_metrics', 'time', if_not_exists => TRUE);

-- Indexes
CREATE INDEX idx_api_metrics_endpoint ON api_performance_metrics(endpoint, time DESC);
CREATE INDEX idx_api_metrics_status ON api_performance_metrics(status_code, time DESC);
CREATE INDEX idx_api_metrics_user_id ON api_performance_metrics(user_id, time DESC);

-- ===== GPU PERFORMANCE METRICS TABLE =====
CREATE TABLE IF NOT EXISTS gpu_performance_metrics (
    time TIMESTAMPTZ NOT NULL,
    gpu_id SMALLINT NOT NULL,
    gpu_utilization FLOAT CHECK (gpu_utilization >= 0 AND gpu_utilization <= 100),
    memory_used_mb FLOAT NOT NULL,
    memory_total_mb FLOAT NOT NULL,
    temperature_celsius FLOAT,
    power_usage_watts FLOAT,
    compute_processes INTEGER,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Convert to hypertable
SELECT create_hypertable('gpu_performance_metrics', 'time', if_not_exists => TRUE);

-- Indexes
CREATE INDEX idx_gpu_metrics_gpu_id ON gpu_performance_metrics(gpu_id, time DESC);
CREATE INDEX idx_gpu_metrics_utilization ON gpu_performance_metrics(gpu_utilization DESC);

-- ===== DATABASE PERFORMANCE METRICS TABLE =====
CREATE TABLE IF NOT EXISTS database_performance_metrics (
    time TIMESTAMPTZ NOT NULL,
    database_name VARCHAR(100) NOT NULL,
    active_connections INTEGER NOT NULL,
    idle_connections INTEGER NOT NULL,
    query_count INTEGER NOT NULL,
    avg_query_time_ms FLOAT,
    max_query_time_ms FLOAT,
    cache_hit_ratio FLOAT CHECK (cache_hit_ratio >= 0 AND cache_hit_ratio <= 1),
    deadlock_count INTEGER DEFAULT 0,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Convert to hypertable
SELECT create_hypertable('database_performance_metrics', 'time', if_not_exists => TRUE);

-- Indexes
CREATE INDEX idx_db_metrics_name ON database_performance_metrics(database_name, time DESC);

-- ===== WEBSOCKET PERFORMANCE METRICS TABLE =====
CREATE TABLE IF NOT EXISTS websocket_performance_metrics (
    time TIMESTAMPTZ NOT NULL,
    active_connections INTEGER NOT NULL,
    messages_sent INTEGER NOT NULL,
    messages_received INTEGER NOT NULL,
    avg_latency_ms FLOAT,
    error_count INTEGER DEFAULT 0,
    bandwidth_bytes INTEGER,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Convert to hypertable
SELECT create_hypertable('websocket_performance_metrics', 'time', if_not_exists => TRUE);

-- Indexes
CREATE INDEX idx_ws_metrics_time ON websocket_performance_metrics(time DESC);

-- ===== NEURAL MODEL PERFORMANCE TABLE =====
CREATE TABLE IF NOT EXISTS neural_model_performance (
    time TIMESTAMPTZ NOT NULL,
    model_name VARCHAR(100) NOT NULL,
    inference_count INTEGER NOT NULL,
    avg_inference_time_ms FLOAT NOT NULL,
    min_inference_time_ms FLOAT,
    max_inference_time_ms FLOAT,
    p95_inference_time_ms FLOAT,
    p99_inference_time_ms FLOAT,
    gpu_used BOOLEAN NOT NULL,
    batch_size INTEGER,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Convert to hypertable
SELECT create_hypertable('neural_model_performance', 'time', if_not_exists => TRUE);

-- Indexes
CREATE INDEX idx_model_perf_name ON neural_model_performance(model_name, time DESC);

-- ===== CONTINUOUS AGGREGATES =====

-- 1-minute API metrics
CREATE MATERIALIZED VIEW IF NOT EXISTS api_metrics_1min
WITH (timescaledb.continuous) AS
SELECT 
    time_bucket('1 minute', time) as bucket,
    endpoint,
    method,
    COUNT(*) as request_count,
    COUNT(*) FILTER (WHERE status_code >= 200 AND status_code < 300) as success_count,
    COUNT(*) FILTER (WHERE status_code >= 500) as error_count,
    AVG(response_time_ms)::FLOAT as avg_response_time,
    PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY response_time_ms) as p95_response_time,
    MAX(response_time_ms) as max_response_time
FROM api_performance_metrics
GROUP BY bucket, endpoint, method
WITH NO DATA;

-- 5-minute GPU metrics
CREATE MATERIALIZED VIEW IF NOT EXISTS gpu_metrics_5min
WITH (timescaledb.continuous) AS
SELECT 
    time_bucket('5 minutes', time) as bucket,
    gpu_id,
    AVG(gpu_utilization)::FLOAT as avg_utilization,
    MAX(gpu_utilization) as max_utilization,
    AVG(memory_used_mb)::FLOAT as avg_memory_used,
    MAX(memory_used_mb) as max_memory_used,
    AVG(temperature_celsius)::FLOAT as avg_temperature,
    MAX(temperature_celsius) as max_temperature
FROM gpu_performance_metrics
GROUP BY bucket, gpu_id
WITH NO DATA;

-- 1-hour database metrics
CREATE MATERIALIZED VIEW IF NOT EXISTS database_metrics_1hour
WITH (timescaledb.continuous) AS
SELECT 
    time_bucket('1 hour', time) as bucket,
    database_name,
    AVG(active_connections)::FLOAT as avg_active_connections,
    MAX(active_connections) as max_active_connections,
    SUM(query_count) as total_queries,
    AVG(avg_query_time_ms)::FLOAT as avg_query_time,
    MAX(max_query_time_ms) as max_query_time,
    AVG(cache_hit_ratio)::FLOAT as avg_cache_hit_ratio
FROM database_performance_metrics
GROUP BY bucket, database_name
WITH NO DATA;

-- Add refresh policies
SELECT add_continuous_aggregate_policy('api_metrics_1min',
    start_offset => INTERVAL '1 hour',
    end_offset => INTERVAL '1 minute',
    schedule_interval => INTERVAL '1 minute');

SELECT add_continuous_aggregate_policy('gpu_metrics_5min',
    start_offset => INTERVAL '3 hours',
    end_offset => INTERVAL '5 minutes',
    schedule_interval => INTERVAL '5 minutes');

SELECT add_continuous_aggregate_policy('database_metrics_1hour',
    start_offset => INTERVAL '1 day',
    end_offset => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour');

-- ===== COMPRESSION POLICIES =====
ALTER TABLE api_performance_metrics SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'endpoint',
    timescaledb.compress_orderby = 'time DESC'
);

ALTER TABLE gpu_performance_metrics SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'gpu_id',
    timescaledb.compress_orderby = 'time DESC'
);

SELECT add_compression_policy('api_performance_metrics', INTERVAL '7 days');
SELECT add_compression_policy('gpu_performance_metrics', INTERVAL '7 days');
SELECT add_compression_policy('database_performance_metrics', INTERVAL '7 days');

-- ===== RETENTION POLICIES =====
SELECT add_retention_policy('api_performance_metrics', INTERVAL '90 days');
SELECT add_retention_policy('gpu_performance_metrics', INTERVAL '90 days');
SELECT add_retention_policy('database_performance_metrics', INTERVAL '90 days');
SELECT add_retention_policy('websocket_performance_metrics', INTERVAL '90 days');
SELECT add_retention_policy('neural_model_performance', INTERVAL '180 days');

-- ===== HELPER FUNCTIONS =====

-- Function to get API health status
CREATE OR REPLACE FUNCTION get_api_health_status(
    p_lookback_minutes INTEGER DEFAULT 5
) RETURNS TABLE (
    endpoint VARCHAR(255),
    total_requests INTEGER,
    error_rate FLOAT,
    avg_response_time FLOAT,
    status VARCHAR(20)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        apm.endpoint,
        COUNT(*)::INTEGER as total_requests,
        (COUNT(*) FILTER (WHERE status_code >= 500)::FLOAT / COUNT(*)::FLOAT) as error_rate,
        AVG(response_time_ms)::FLOAT as avg_response_time,
        CASE 
            WHEN COUNT(*) FILTER (WHERE status_code >= 500)::FLOAT / COUNT(*)::FLOAT > 0.1 THEN 'critical'
            WHEN AVG(response_time_ms) > 1000 THEN 'degraded'
            ELSE 'healthy'
        END as status
    FROM api_performance_metrics apm
    WHERE time > NOW() - (p_lookback_minutes || ' minutes')::INTERVAL
    GROUP BY apm.endpoint
    ORDER BY error_rate DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to detect performance anomalies
CREATE OR REPLACE FUNCTION detect_performance_anomalies(
    p_lookback_hours INTEGER DEFAULT 24,
    p_threshold_stddev FLOAT DEFAULT 3.0
) RETURNS TABLE (
    metric_type VARCHAR(50),
    metric_name VARCHAR(255),
    current_value FLOAT,
    baseline_avg FLOAT,
    deviation FLOAT
) AS $$
BEGIN
    RETURN QUERY
    WITH api_stats AS (
        SELECT 
            endpoint,
            AVG(response_time_ms) as avg_time,
            STDDEV(response_time_ms) as stddev_time
        FROM api_performance_metrics
        WHERE time > NOW() - (p_lookback_hours || ' hours')::INTERVAL
        GROUP BY endpoint
    )
    SELECT 
        'api_response_time'::VARCHAR(50),
        apm.endpoint::VARCHAR(255),
        apm.response_time_ms::FLOAT,
        s.avg_time::FLOAT,
        ABS(apm.response_time_ms - s.avg_time) / NULLIF(s.stddev_time, 0)
    FROM api_performance_metrics apm
    JOIN api_stats s ON apm.endpoint = s.endpoint
    WHERE apm.time > NOW() - INTERVAL '5 minutes'
    AND ABS(apm.response_time_ms - s.avg_time) > p_threshold_stddev * s.stddev_time
    LIMIT 50;
END;
$$ LANGUAGE plpgsql;

-- ===== COMMENTS =====
COMMENT ON TABLE api_performance_metrics IS 'API endpoint performance tracking';
COMMENT ON TABLE gpu_performance_metrics IS 'GPU utilization and performance metrics';
COMMENT ON TABLE database_performance_metrics IS 'Database performance and health metrics';
COMMENT ON TABLE websocket_performance_metrics IS 'WebSocket connection and message metrics';
COMMENT ON TABLE neural_model_performance IS 'Neural model inference performance tracking';
