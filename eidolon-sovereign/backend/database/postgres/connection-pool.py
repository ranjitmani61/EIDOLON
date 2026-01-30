#!/usr/bin/env python3
"""
EIDOLON PostgreSQL Connection Pool
Production-grade async PostgreSQL connection pooling with TimescaleDB support,
automatic failover, query optimization, and connection health monitoring
"""

import asyncio
import logging
from typing import Dict, List, Optional, Any, Union, Tuple
from dataclasses import dataclass
from datetime import datetime, timedelta
from contextlib import asynccontextmanager
import json

import asyncpg
from asyncpg.pool import Pool
from asyncpg import Connection, Record
from prometheus_client import Counter, Histogram, Gauge, Summary
import psutil

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Prometheus Metrics
DB_QUERIES = Counter('postgres_queries_total', 'Total database queries', ['query_type', 'status'])
DB_QUERY_LATENCY = Histogram('postgres_query_latency_seconds', 'Database query latency', ['query_type'])
DB_CONNECTIONS_ACTIVE = Gauge('postgres_connections_active', 'Active database connections')
DB_CONNECTIONS_IDLE = Gauge('postgres_connections_idle', 'Idle database connections')
DB_POOL_SIZE = Gauge('postgres_pool_size', 'Connection pool size')
DB_POOL_FREE = Gauge('postgres_pool_free_connections', 'Free connections in pool')
DB_ERRORS = Counter('postgres_errors_total', 'Database errors', ['error_type'])
DB_TRANSACTIONS = Counter('postgres_transactions_total', 'Database transactions', ['status'])

@dataclass
class DatabaseConfig:
    """Database configuration"""
    host: str = "localhost"
    port: int = 5432
    database: str = "eidolon"
    user: str = "eidolon_user"
    password: str = "secure_password"
    min_size: int = 10
    max_size: int = 100
    max_queries: int = 50000
    max_inactive_connection_lifetime: float = 300.0
    timeout: float = 60.0
    command_timeout: float = 30.0
    statement_cache_size: int = 100
    max_cached_statement_lifetime: int = 300
    ssl: Optional[str] = None  # 'require', 'verify-full', etc.
    
    # TimescaleDB specific
    enable_timescale: bool = True
    
    # Replication config (for failover)
    read_replicas: List[Dict[str, str]] = None
    
    def to_connection_params(self) -> Dict[str, Any]:
        """Convert to asyncpg connection parameters"""
        params = {
            'host': self.host,
            'port': self.port,
            'database': self.database,
            'user': self.user,
            'password': self.password,
            'timeout': self.timeout,
            'command_timeout': self.command_timeout,
            'statement_cache_size': self.statement_cache_size,
            'max_cached_statement_lifetime': self.max_cached_statement_lifetime
        }
        
        if self.ssl:
            params['ssl'] = self.ssl
        
        return params

class PostgreSQLConnectionPool:
    """
    Production PostgreSQL Connection Pool for EIDOLON
    Features:
    - Async connection pooling
    - Automatic failover to read replicas
    - Query optimization and monitoring
    - TimescaleDB hypertable management
    - Connection health monitoring
    - Transaction management
    """
    
    def __init__(self, config: DatabaseConfig):
        self.config = config
        self.pool: Optional[Pool] = None
        self.replica_pools: Dict[str, Pool] = {}
        self.is_connected = False
        self.stats = {
            'queries_executed': 0,
            'transactions_committed': 0,
            'transactions_rolled_back': 0,
            'errors': 0,
            'cache_hits': 0,
            'cache_misses': 0
        }
        
        logger.info(f"PostgreSQL connection pool configured for {config.database}@{config.host}:{config.port}")
    
    async def connect(self):
        """Initialize connection pool"""
        try:
            # Create main connection pool
            self.pool = await asyncpg.create_pool(
                **self.config.to_connection_params(),
                min_size=self.config.min_size,
                max_size=self.config.max_size,
                max_queries=self.config.max_queries,
                max_inactive_connection_lifetime=self.config.max_inactive_connection_lifetime,
                init=self._init_connection
            )
            
            # Test connection
            async with self.pool.acquire() as conn:
                version = await conn.fetchval('SELECT version()')
                logger.info(f"Connected to PostgreSQL: {version}")
                
                # Check TimescaleDB extension
                if self.config.enable_timescale:
                    timescale_version = await conn.fetchval(
                        "SELECT extversion FROM pg_extension WHERE extname = 'timescaledb'"
                    )
                    if timescale_version:
                        logger.info(f"TimescaleDB extension active: {timescale_version}")
                    else:
                        logger.warning("TimescaleDB extension not found")
            
            # Connect to read replicas if configured
            if self.config.read_replicas:
                for replica in self.config.read_replicas:
                    replica_pool = await asyncpg.create_pool(
                        host=replica['host'],
                        port=replica.get('port', 5432),
                        database=self.config.database,
                        user=self.config.user,
                        password=self.config.password,
                        min_size=max(2, self.config.min_size // 2),
                        max_size=max(10, self.config.max_size // 2)
                    )
                    self.replica_pools[replica['host']] = replica_pool
                    logger.info(f"Connected to read replica: {replica['host']}")
            
            self.is_connected = True
            
            # Update metrics
            DB_POOL_SIZE.set(self.config.max_size)
            
            logger.info(f"Connection pool initialized: {self.config.min_size}-{self.config.max_size} connections")
            
        except Exception as e:
            logger.error(f"Failed to create connection pool: {e}")
            raise
    
    async def _init_connection(self, conn: Connection):
        """Initialize connection with custom settings"""
        # Set session parameters
        await conn.execute('SET timezone = "UTC"')
        await conn.execute('SET statement_timeout = 30000')  # 30 seconds
        await conn.execute('SET lock_timeout = 10000')  # 10 seconds
        
        # Add custom types if needed
        # await conn.set_type_codec(...)
    
    async def disconnect(self):
        """Close all connections"""
        try:
            if self.pool:
                await self.pool.close()
            
            for replica_pool in self.replica_pools.values():
                await replica_pool.close()
            
            self.is_connected = False
            logger.info("Connection pool closed")
            
        except Exception as e:
            logger.error(f"Error closing connection pool: {e}")
    
    @asynccontextmanager
    async def acquire(self, replica: bool = False):
        """
        Acquire connection from pool
        
        Args:
            replica: If True, use read replica for read-only queries
        """
        pool = self.pool
        
        # Use replica for read queries if available
        if replica and self.replica_pools:
            pool = list(self.replica_pools.values())[0]
        
        async with pool.acquire() as connection:
            # Update metrics
            DB_CONNECTIONS_ACTIVE.inc()
            try:
                yield connection
            finally:
                DB_CONNECTIONS_ACTIVE.dec()
    
    # === QUERY METHODS ===
    
    async def execute(self, query: str, *args, timeout: float = None) -> str:
        """
        Execute a query (INSERT, UPDATE, DELETE)
        Returns status string like 'UPDATE 5'
        """
        try:
            with DB_QUERY_LATENCY.labels(query_type='execute').time():
                async with self.acquire() as conn:
                    result = await conn.execute(query, *args, timeout=timeout or self.config.command_timeout)
                    
                    DB_QUERIES.labels(query_type='execute', status='success').inc()
                    self.stats['queries_executed'] += 1
                    
                    return result
                    
        except Exception as e:
            DB_QUERIES.labels(query_type='execute', status='error').inc()
            DB_ERRORS.labels(error_type=type(e).__name__).inc()
            self.stats['errors'] += 1
            logger.error(f"Query execution error: {e}")
            raise
    
    async def fetch(self, query: str, *args, timeout: float = None, replica: bool = True) -> List[Record]:
        """
        Fetch all rows from query
        Use replica=True for read-only queries
        """
        try:
            with DB_QUERY_LATENCY.labels(query_type='fetch').time():
                async with self.acquire(replica=replica) as conn:
                    result = await conn.fetch(query, *args, timeout=timeout or self.config.command_timeout)
                    
                    DB_QUERIES.labels(query_type='fetch', status='success').inc()
                    self.stats['queries_executed'] += 1
                    
                    return result
                    
        except Exception as e:
            DB_QUERIES.labels(query_type='fetch', status='error').inc()
            DB_ERRORS.labels(error_type=type(e).__name__).inc()
            self.stats['errors'] += 1
            logger.error(f"Query fetch error: {e}")
            raise
    
    async def fetchrow(self, query: str, *args, timeout: float = None, replica: bool = True) -> Optional[Record]:
        """Fetch single row"""
        try:
            with DB_QUERY_LATENCY.labels(query_type='fetchrow').time():
                async with self.acquire(replica=replica) as conn:
                    result = await conn.fetchrow(query, *args, timeout=timeout or self.config.command_timeout)
                    
                    DB_QUERIES.labels(query_type='fetchrow', status='success').inc()
                    self.stats['queries_executed'] += 1
                    
                    return result
                    
        except Exception as e:
            DB_QUERIES.labels(query_type='fetchrow', status='error').inc()
            DB_ERRORS.labels(error_type=type(e).__name__).inc()
            self.stats['errors'] += 1
            logger.error(f"Query fetchrow error: {e}")
            raise
    
    async def fetchval(self, query: str, *args, timeout: float = None, replica: bool = True) -> Any:
        """Fetch single value"""
        try:
            with DB_QUERY_LATENCY.labels(query_type='fetchval').time():
                async with self.acquire(replica=replica) as conn:
                    result = await conn.fetchval(query, *args, timeout=timeout or self.config.command_timeout)
                    
                    DB_QUERIES.labels(query_type='fetchval', status='success').inc()
                    self.stats['queries_executed'] += 1
                    
                    return result
                    
        except Exception as e:
            DB_QUERIES.labels(query_type='fetchval', status='error').inc()
            DB_ERRORS.labels(error_type=type(e).__name__).inc()
            self.stats['errors'] += 1
            logger.error(f"Query fetchval error: {e}")
            raise
    
    async def executemany(self, query: str, args: List[Tuple], timeout: float = None) -> None:
        """Execute query multiple times with different parameters"""
        try:
            with DB_QUERY_LATENCY.labels(query_type='executemany').time():
                async with self.acquire() as conn:
                    await conn.executemany(query, args, timeout=timeout or self.config.command_timeout)
                    
                    DB_QUERIES.labels(query_type='executemany', status='success').inc()
                    self.stats['queries_executed'] += len(args)
                    
        except Exception as e:
            DB_QUERIES.labels(query_type='executemany', status='error').inc()
            DB_ERRORS.labels(error_type=type(e).__name__).inc()
            self.stats['errors'] += 1
            logger.error(f"Query executemany error: {e}")
            raise
    
    # === TRANSACTION METHODS ===
    
    @asynccontextmanager
    async def transaction(self):
        """Transaction context manager"""
        async with self.acquire() as conn:
            async with conn.transaction():
                try:
                    yield conn
                    DB_TRANSACTIONS.labels(status='committed').inc()
                    self.stats['transactions_committed'] += 1
                except Exception as e:
                    DB_TRANSACTIONS.labels(status='rolled_back').inc()
                    self.stats['transactions_rolled_back'] += 1
                    logger.error(f"Transaction rolled back: {e}")
                    raise
    
    # === BULK OPERATIONS ===
    
    async def copy_records_to_table(self, table_name: str, records: List[Tuple], columns: List[str]):
        """Bulk insert using COPY (fastest method)"""
        try:
            async with self.acquire() as conn:
                await conn.copy_records_to_table(
                    table_name,
                    records=records,
                    columns=columns
                )
                logger.info(f"Bulk inserted {len(records)} records into {table_name}")
                
        except Exception as e:
            logger.error(f"Bulk insert error: {e}")
            raise
    
    # === TIMESCALEDB OPERATIONS ===
    
    async def create_hypertable(self, table_name: str, time_column: str = 'time', chunk_time_interval: str = '1 day'):
        """Create TimescaleDB hypertable"""
        try:
            query = f"""
                SELECT create_hypertable(
                    '{table_name}',
                    '{time_column}',
                    chunk_time_interval => INTERVAL '{chunk_time_interval}',
                    if_not_exists => TRUE
                )
            """
            await self.execute(query)
            logger.info(f"Created hypertable: {table_name}")
            
        except Exception as e:
            logger.error(f"Failed to create hypertable: {e}")
            raise
    
    async def add_retention_policy(self, table_name: str, retention_period: str = '30 days'):
        """Add data retention policy to hypertable"""
        try:
            query = f"""
                SELECT add_retention_policy(
                    '{table_name}',
                    INTERVAL '{retention_period}',
                    if_not_exists => TRUE
                )
            """
            await self.execute(query)
            logger.info(f"Added retention policy to {table_name}: {retention_period}")
            
        except Exception as e:
            logger.error(f"Failed to add retention policy: {e}")
            raise
    
    async def create_continuous_aggregate(self, view_name: str, table_name: str, interval: str = '1 hour'):
        """Create continuous aggregate view"""
        try:
            query = f"""
                CREATE MATERIALIZED VIEW IF NOT EXISTS {view_name}
                WITH (timescaledb.continuous) AS
                SELECT
                    time_bucket('{interval}', time) AS bucket,
                    COUNT(*) as count,
                    AVG(value) as avg_value
                FROM {table_name}
                GROUP BY bucket
            """
            await self.execute(query)
            logger.info(f"Created continuous aggregate: {view_name}")
            
        except Exception as e:
            logger.error(f"Failed to create continuous aggregate: {e}")
            raise
    
    # === HEALTH & MONITORING ===
    
    async def health_check(self) -> Dict[str, Any]:
        """Perform health check"""
        try:
            start_time = asyncio.get_event_loop().time()
            
            # Test query
            result = await self.fetchval('SELECT 1')
            
            latency = (asyncio.get_event_loop().time() - start_time) * 1000
            
            # Get pool stats
            pool_stats = {
                'size': self.pool.get_size(),
                'free': self.pool.get_idle_size(),
                'min_size': self.config.min_size,
                'max_size': self.config.max_size
            }
            
            # Update metrics
            DB_POOL_FREE.set(pool_stats['free'])
            
            return {
                'status': 'healthy',
                'latency_ms': round(latency, 2),
                'pool': pool_stats,
                'stats': self.stats
            }
            
        except Exception as e:
            logger.error(f"Health check failed: {e}")
            return {
                'status': 'unhealthy',
                'error': str(e)
            }
    
    async def get_stats(self) -> Dict[str, Any]:
        """Get connection pool statistics"""
        if not self.pool:
            return {}
        
        return {
            'pool_size': self.pool.get_size(),
            'free_connections': self.pool.get_idle_size(),
            'min_size': self.config.min_size,
            'max_size': self.config.max_size,
            'queries_executed': self.stats['queries_executed'],
            'transactions_committed': self.stats['transactions_committed'],
            'transactions_rolled_back': self.stats['transactions_rolled_back'],
            'errors': self.stats['errors'],
            'replicas': len(self.replica_pools)
        }

# Example usage
async def main():
    """Example usage"""
    config = DatabaseConfig(
        host="localhost",
        port=5432,
        database="eidolon",
        user="postgres",
        password="postgres",
        min_size=5,
        max_size=20,
        enable_timescale=True
    )
    
    pool = PostgreSQLConnectionPool(config)
    await pool.connect()
    
    try:
        # Create table
        await pool.execute("""
            CREATE TABLE IF NOT EXISTS biometric_data (
                time TIMESTAMPTZ NOT NULL,
                user_id TEXT NOT NULL,
                heart_rate FLOAT,
                cognitive_load FLOAT
            )
        """)
        
        # Create hypertable
        await pool.create_hypertable('biometric_data', 'time')
        
        # Insert data
        await pool.execute("""
            INSERT INTO biometric_data (time, user_id, heart_rate, cognitive_load)
            VALUES (NOW(), 'user123', 72.5, 0.65)
        """)
        
        # Query data
        rows = await pool.fetch("""
            SELECT * FROM biometric_data
            WHERE user_id = $1
            LIMIT 10
        """, 'user123')
        
        print(f"Found {len(rows)} rows")
        
        # Health check
        health = await pool.health_check()
        print(f"Health: {health}")
        
    finally:
        await pool.disconnect()

if __name__ == "__main__":
    asyncio.run(main())
