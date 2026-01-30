#!/usr/bin/env python3
"""
Production-Ready Retention Policy Enforcer for EIDOLON Cognitive Platform
Automated data lifecycle management with policy-based retention
"""

import asyncio
import json
import logging
import hashlib
import uuid
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any, Union, Set, Tuple
from dataclass import dataclass, asdict, field
from enum import Enum
import threading
import time
import re
import os
import shutil

from croniter import croniter
import schedule
from redis import asyncio as aioredis
import msgpack
from elasticsearch import AsyncElasticsearch
from prometheus_client import Counter, Histogram, Gauge, Summary
import orjson

# Configure structured logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('/var/log/eidolon/retention-enforcer.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# Prometheus metrics
RECORDS_DELETED = Counter('records_deleted_total', 'Total records deleted')
POLICY_CHECKS = Counter('policy_checks_total', 'Total policy compliance checks')
RETENTION_VIOLATIONS = Counter('retention_violations_total', 'Total retention policy violations')
CLEANUP_LATENCY = Histogram('cleanup_latency_seconds', 'Data cleanup latency')
STORAGE_USED = Gauge('storage_used_bytes', 'Total storage used')
RETENTION_COMPLIANCE = Gauge('retention_compliance_percent', 'Retention policy compliance percentage')

# Constants
DEFAULT_RETENTION_DAYS = 30
MAX_RETENTION_DAYS = 365 * 10  # 10 years
MIN_RETENTION_DAYS = 1
CLEANUP_BATCH_SIZE = 1000
MAX_CLEANUP_TIME = 300  # 5 minutes

class RetentionAction(Enum):
    """Retention actions"""
    DELETE = "delete"
    ARCHIVE = "archive"
    ANONYMIZE = "anonymize"
    ENCRYPT = "encrypt"
    MOVE = "move"
    NOTIFY = "notify"

class DataCategory(Enum):
    """Data categories for retention policies"""
    RAW_BIOMETRIC = "raw_biometric"
    PROCESSED_BIOMETRIC = "processed_biometric"
    COGNITIVE_PATTERNS = "cognitive_patterns"
    USER_CONTEXT = "user_context"
    TELEPATHIC_SYNC = "telepathic_sync"
    AUDIT_LOGS = "audit_logs"
    SYSTEM_METRICS = "system_metrics"
    ERROR_LOGS = "error_logs"

class RetentionTrigger(Enum):
    """Retention policy triggers"""
    TIME_BASED = "time_based"
    SIZE_BASED = "size_based"
    EVENT_BASED = "event_based"
    MANUAL = "manual"
    SCHEDULED = "scheduled"

@dataclass
class RetentionPolicy:
    """Retention policy definition"""
    policy_id: str
    name: str
    description: str
    data_categories: List[DataCategory]
    retention_period_days: int
    action: RetentionAction
    trigger: RetentionTrigger
    schedule_cron: Optional[str] = None  # For scheduled triggers
    max_size_gb: Optional[float] = None  # For size-based triggers
    event_condition: Optional[Dict[str, Any]] = None  # For event-based triggers
    exceptions: List[str] = field(default_factory=list)
    enabled: bool = True
    priority: int = 1  # Higher priority overrides lower
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "policy_id": self.policy_id,
            "name": self.name,
            "description": self.description,
            "data_categories": [cat.value for cat in self.data_categories],
            "retention_period_days": self.retention_period_days,
            "action": self.action.value,
            "trigger": self.trigger.value,
            "schedule_cron": self.schedule_cron,
            "max_size_gb": self.max_size_gb,
            "event_condition": self.event_condition,
            "exceptions": self.exceptions,
            "enabled": self.enabled,
            "priority": self.priority,
            "created_at": datetime.utcnow().isoformat()
        }
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> 'RetentionPolicy':
        # Convert string values back to enums
        data_categories = [DataCategory(cat) for cat in data.get("data_categories", [])]
        action = RetentionAction(data.get("action", "delete"))
        trigger = RetentionTrigger(data.get("trigger", "time_based"))
        
        return cls(
            policy_id=data.get("policy_id", str(uuid.uuid4())),
            name=data["name"],
            description=data.get("description", ""),
            data_categories=data_categories,
            retention_period_days=data["retention_period_days"],
            action=action,
            trigger=trigger,
            schedule_cron=data.get("schedule_cron"),
            max_size_gb=data.get("max_size_gb"),
            event_condition=data.get("event_condition"),
            exceptions=data.get("exceptions", []),
            enabled=data.get("enabled", True),
            priority=data.get("priority", 1)
        )
    
    def is_applicable(self, data_category: DataCategory, metadata: Optional[Dict[str, Any]] = None) -> bool:
        """Check if policy applies to data"""
        if not self.enabled:
            return False
        
        if data_category not in self.data_categories:
            return False
        
        # Check exceptions
        if metadata:
            for exception in self.exceptions:
                if self._matches_exception(metadata, exception):
                    return False
        
        return True
    
    def _matches_exception(self, metadata: Dict[str, Any], exception_pattern: str) -> bool:
        """Check if metadata matches exception pattern"""
        # Simple pattern matching (can be extended)
        for key, value in metadata.items():
            if isinstance(value, str) and exception_pattern in value:
                return True
            elif str(value) == exception_pattern:
                return True
        return False

@dataclass
class CleanupResult:
    """Cleanup operation result"""
    operation_id: str
    policy_id: str
    data_category: DataCategory
    action: RetentionAction
    records_processed: int
    records_affected: int
    storage_freed_bytes: int = 0
    errors: List[Dict[str, Any]] = field(default_factory=list)
    start_time: datetime = field(default_factory=datetime.utcnow)
    end_time: Optional[datetime] = None
    metadata: Dict[str, Any] = field(default_factory=dict)
    
    def to_dict(self) -> Dict[str, Any]:
        duration = (self.end_time - self.start_time).total_seconds() if self.end_time else 0
        
        return {
            "operation_id": self.operation_id,
            "policy_id": self.policy_id,
            "data_category": self.data_category.value,
            "action": self.action.value,
            "records_processed": self.records_processed,
            "records_affected": self.records_affected,
            "storage_freed_bytes": self.storage_freed_bytes,
            "storage_freed_gb": self.storage_freed_bytes / (1024 ** 3),
            "error_count": len(self.errors),
            "start_time": self.start_time.isoformat(),
            "end_time": self.end_time.isoformat() if self.end_time else None,
            "duration_seconds": duration,
            "success_rate": (self.records_affected / self.records_processed) if self.records_processed > 0 else 0,
            "metadata": self.metadata
        }

class RetentionPolicyEnforcer:
    """Production retention policy enforcer with automated cleanup"""
    
    def __init__(
        self,
        es_hosts: List[str] = ["localhost:9200"],
        redis_url: str = "redis://localhost:6379",
        storage_path: str = "/var/lib/eidolon/data",
        default_policies: Optional[List[RetentionPolicy]] = None
    ):
        """Initialize retention enforcer"""
        self.es_hosts = es_hosts
        self.redis_url = redis_url
        self.storage_path = storage_path
        
        # Database connections
        self.es = None
        self.redis = None
        
        # Policy management
        self.policies: Dict[str, RetentionPolicy] = {}
        self.policy_history: List[Dict[str, Any]] = []
        
        # Load default policies
        if default_policies:
            for policy in default_policies:
                self.policies[policy.policy_id] = policy
        else:
            self._load_default_policies()
        
        # State tracking
        self.cleanup_results: List[CleanupResult] = []
        self.last_cleanup_time: Optional[datetime] = None
        self.is_running = False
        self.cleanup_task = None
        
        # Statistics
        self.stats = {
            "total_cleanups": 0,
            "total_records_deleted": 0,
            "total_storage_freed_bytes": 0,
            "policy_violations": 0,
            "avg_cleanup_time": 0.0,
            "last_audit": None
        }
        
        # Thread safety
        self.lock = threading.RLock()
        
        logger.info("RetentionPolicyEnforcer initialized")
    
    async def initialize(self):
        """Initialize connections and start scheduler"""
        try:
            # Initialize Elasticsearch
            self.es = AsyncElasticsearch(
                hosts=self.es_hosts,
                max_retries=3,
                retry_on_timeout=True
            )
            
            # Initialize Redis
            self.redis = aioredis.from_url(
                self.redis_url,
                decode_responses=False,
                max_connections=5
            )
            
            # Test connections
            await self.es.ping()
            await self.redis.ping()
            
            # Load existing policies from Redis
            await self._load_policies_from_storage()
            
            # Start cleanup scheduler
            self.is_running = True
            self.cleanup_task = asyncio.create_task(self._cleanup_scheduler())
            
            # Start periodic audit
            asyncio.create_task(self._periodic_audit())
            
            logger.info("RetentionPolicyEnforcer initialized successfully")
            
        except Exception as e:
            logger.error(f"Failed to initialize RetentionPolicyEnforcer: {e}")
            raise
    
    def _load_default_policies(self):
        """Load default retention policies"""
        default_policies = [
            RetentionPolicy(
                policy_id="default_raw_biometric",
                name="Raw Biometric Data Retention",
                description="Retain raw biometric data for 7 days for debugging, then delete",
                data_categories=[DataCategory.RAW_BIOMETRIC],
                retention_period_days=7,
                action=RetentionAction.DELETE,
                trigger=RetentionTrigger.TIME_BASED
            ),
            RetentionPolicy(
                policy_id="default_processed_biometric",
                name="Processed Biometric Data Retention",
                description="Retain processed biometric data for 30 days for analysis",
                data_categories=[DataCategory.PROCESSED_BIOMETRIC],
                retention_period_days=30,
                action=RetentionAction.ARCHIVE,
                trigger=RetentionTrigger.TIME_BASED
            ),
            RetentionPolicy(
                policy_id="default_cognitive_patterns",
                name="Cognitive Patterns Retention",
                description="Retain cognitive patterns for 90 days for model training",
                data_categories=[DataCategory.COGNITIVE_PATTERNS],
                retention_period_days=90,
                action=RetentionAction.ANONYMIZE,
                trigger=RetentionTrigger.TIME_BASED
            ),
            RetentionPolicy(
                policy_id="default_audit_logs",
                name="Audit Logs Retention",
                description="Retain audit logs for 365 days for compliance",
                data_categories=[DataCategory.AUDIT_LOGS],
                retention_period_days=365,
                action=RetentionAction.ENCRYPT,
                trigger=RetentionTrigger.TIME_BASED
            ),
            RetentionPolicy(
                policy_id="size_based_cleanup",
                name="Storage Size Cleanup",
                description="Cleanup when storage exceeds 100GB",
                data_categories=[
                    DataCategory.RAW_BIOMETRIC,
                    DataCategory.ERROR_LOGS,
                    DataCategory.SYSTEM_METRICS
                ],
                retention_period_days=1,  # Immediate cleanup
                action=RetentionAction.DELETE,
                trigger=RetentionTrigger.SIZE_BASED,
                max_size_gb=100
            )
        ]
        
        for policy in default_policies:
            self.policies[policy.policy_id] = policy
        
        logger.info(f"Loaded {len(default_policies)} default policies")
    
    async def _load_policies_from_storage(self):
        """Load policies from persistent storage"""
        try:
            if self.redis:
                policy_keys = await self.redis.keys("retention_policy:*")
                
                for key in policy_keys:
                    policy_data = await self.redis.get(key)
                    if policy_data:
                        policy_dict = orjson.loads(policy_data)
                        policy = RetentionPolicy.from_dict(policy_dict)
                        self.policies[policy.policy_id] = policy
                
                logger.info(f"Loaded {len(policy_keys)} policies from storage")
                
        except Exception as e:
            logger.warning(f"Failed to load policies from storage: {e}")
    
    async def _save_policies_to_storage(self):
        """Save policies to persistent storage"""
        try:
            if self.redis:
                for policy in self.policies.values():
                    key = f"retention_policy:{policy.policy_id}"
                    policy_data = orjson.dumps(policy.to_dict())
                    await self.redis.setex(key, 86400 * 30, policy_data)  # 30 days TTL
                
                logger.debug(f"Saved {len(self.policies)} policies to storage")
                
        except Exception as e:
            logger.warning(f"Failed to save policies to storage: {e}")
    
    async def add_policy(self, policy: RetentionPolicy) -> bool:
        """Add a new retention policy"""
        try:
            with self.lock:
                self.policies[policy.policy_id] = policy
                
                # Save to storage
                await self._save_policies_to_storage()
                
                # Record in history
                self.policy_history.append({
                    "action": "add",
                    "policy_id": policy.policy_id,
                    "policy_name": policy.name,
                    "timestamp": datetime.utcnow().isoformat(),
                    "user": "system"  # In production, track actual user
                })
                
                logger.info(f"Added retention policy: {policy.name} (ID: {policy.policy_id})")
                return True
                
        except Exception as e:
            logger.error(f"Failed to add policy: {e}")
            return False
    
    async def update_policy(self, policy_id: str, updates: Dict[str, Any]) -> bool:
        """Update existing retention policy"""
        try:
            with self.lock:
                if policy_id not in self.policies:
                    logger.warning(f"Policy not found: {policy_id}")
                    return False
                
                # Get existing policy
                existing = self.policies[policy_id]
                
                # Apply updates
                update_dict = existing.to_dict()
                update_dict.update(updates)
                
                # Create updated policy
                updated = RetentionPolicy.from_dict(update_dict)
                self.policies[policy_id] = updated
                
                # Save to storage
                await self._save_policies_to_storage()
                
                # Record in history
                self.policy_history.append({
                    "action": "update",
                    "policy_id": policy_id,
                    "updates": updates,
                    "timestamp": datetime.utcnow().isoformat(),
                    "user": "system"
                })
                
                logger.info(f"Updated retention policy: {policy_id}")
                return True
                
        except Exception as e:
            logger.error(f"Failed to update policy: {e}")
            return False
    
    async def delete_policy(self, policy_id: str) -> bool:
        """Delete retention policy"""
        try:
            with self.lock:
                if policy_id not in self.policies:
                    logger.warning(f"Policy not found: {policy_id}")
                    return False
                
                # Remove from storage
                if self.redis:
                    await self.redis.delete(f"retention_policy:{policy_id}")
                
                # Remove from memory
                deleted = self.policies.pop(policy_id)
                
                # Record in history
                self.policy_history.append({
                    "action": "delete",
                    "policy_id": policy_id,
                    "policy_name": deleted.name,
                    "timestamp": datetime.utcnow().isoformat(),
                    "user": "system"
                })
                
                logger.info(f"Deleted retention policy: {deleted.name} (ID: {policy_id})")
                return True
                
        except Exception as e:
            logger.error(f"Failed to delete policy: {e}")
            return False
    
    async def get_applicable_policies(
        self,
        data_category: DataCategory,
        metadata: Optional[Dict[str, Any]] = None
    ) -> List[RetentionPolicy]:
        """Get applicable policies for data category"""
        applicable = []
        
        for policy in self.policies.values():
            if policy.is_applicable(data_category, metadata):
                applicable.append(policy)
        
        # Sort by priority (higher priority first)
        applicable.sort(key=lambda p: p.priority, reverse=True)
        
        return applicable
    
    async def check_compliance(
        self,
        data_id: str,
        data_category: DataCategory,
        timestamp: datetime,
        metadata: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Check if data complies with retention policies"""
        try:
            POLICY_CHECKS.inc()
            
            applicable_policies = await self.get_applicable_policies(data_category, metadata)
            
            if not applicable_policies:
                # No policies apply, considered compliant
                return {
                    "data_id": data_id,
                    "compliant": True,
                    "reason": "no_applicable_policies",
                    "policies_checked": 0,
                    "violations": []
                }
            
            violations = []
            age_days = (datetime.utcnow() - timestamp).days
            
            for policy in applicable_policies:
                # Check if data exceeds retention period
                if age_days > policy.retention_period_days:
                    violation = {
                        "policy_id": policy.policy_id,
                        "policy_name": policy.name,
                        "action_required": policy.action.value,
                        "retention_period_days": policy.retention_period_days,
                        "current_age_days": age_days,
                        "excess_days": age_days - policy.retention_period_days,
                        "trigger": policy.trigger.value
                    }
                    violations.append(violation)
                    
                    RETENTION_VIOLATIONS.inc()
            
            compliant = len(violations) == 0
            
            result = {
                "data_id": data_id,
                "data_category": data_category.value,
                "timestamp": timestamp.isoformat(),
                "age_days": age_days,
                "compliant": compliant,
                "policies_checked": len(applicable_policies),
                "violations": violations,
                "metadata": metadata or {}
            }
            
            # Update compliance metric
            if self.stats.get("total_compliance_checks", 0) > 0:
                compliance_rate = (self.stats.get("compliant_checks", 0) / 
                                  self.stats["total_compliance_checks"]) * 100
                RETENTION_COMPLIANCE.set(compliance_rate)
            
            return result
            
        except Exception as e:
            logger.error(f"Compliance check failed for {data_id}: {e}")
            return {
                "data_id": data_id,
                "compliant": False,
                "error": str(e),
                "violations": []
            }
    
    async def enforce_policy(
        self,
        policy: RetentionPolicy,
        data_category: DataCategory,
        dry_run: bool = False,
        batch_size: int = CLEANUP_BATCH_SIZE
    ) -> CleanupResult:
        """Enforce a specific retention policy"""
        operation_id = f"enforce_{policy.policy_id}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}"
        
        result = CleanupResult(
            operation_id=operation_id,
            policy_id=policy.policy_id,
            data_category=data_category,
            action=policy.action,
            records_processed=0,
            records_affected=0,
            metadata={
                "dry_run": dry_run,
                "batch_size": batch_size,
                "trigger": policy.trigger.value
            }
        )
        
        try:
            logger.info(f"Enforcing policy: {policy.name} (Dry run: {dry_run})")
            
            # Calculate cutoff date
            cutoff_date = datetime.utcnow() - timedelta(days=policy.retention_period_days)
            
            # Find records to process based on data category
            records_to_process = await self._find_records_for_policy(
                policy, data_category, cutoff_date, batch_size
            )
            
            result.records_processed = len(records_to_process)
            
            if not records_to_process:
                result.end_time = datetime.utcnow()
                return result
            
            # Apply policy action
            if dry_run:
                # Just count what would be affected
                result.records_affected = len(records_to_process)
                result.metadata["action_taken"] = "simulated"
            else:
                # Actually perform the action
                affected_count, freed_bytes = await self._apply_policy_action(
                    policy, records_to_process, data_category
                )
                
                result.records_affected = affected_count
                result.storage_freed_bytes = freed_bytes
                result.metadata["action_taken"] = policy.action.value
            
            result.end_time = datetime.utcnow()
            
            # Update statistics
            self._update_stats(result)
            
            logger.info(f"Policy enforcement completed: "
                       f"Processed: {result.records_processed}, "
                       f"Affected: {result.records_affected}, "
                       f"Storage freed: {result.storage_freed_bytes / (1024**3):.2f} GB")
            
            return result
            
        except Exception as e:
            logger.error(f"Policy enforcement failed: {e}")
            result.errors.append({
                "error": str(e),
                "timestamp": datetime.utcnow().isoformat()
            })
            result.end_time = datetime.utcnow()
            return result
    
    async def _find_records_for_policy(
        self,
        policy: RetentionPolicy,
        data_category: DataCategory,
        cutoff_date: datetime,
        limit: int
    ) -> List[Dict[str, Any]]:
        """Find records that match policy criteria"""
        records = []
        
        try:
            # Determine search method based on data category
            if data_category in [DataCategory.COGNITIVE_PATTERNS, DataCategory.USER_CONTEXT]:
                # Search in Elasticsearch
                records = await self._search_elasticsearch(
                    data_category, cutoff_date, limit
                )
            
            elif data_category in [DataCategory.RAW_BIOMETRIC, DataCategory.PROCESSED_BIOMETRIC]:
                # Search in file system
                records = await self._search_filesystem(
                    data_category, cutoff_date, limit
                )
            
            elif data_category in [DataCategory.AUDIT_LOGS, DataCategory.ERROR_LOGS]:
                # Search in Redis or file logs
                records = await self._search_logs(
                    data_category, cutoff_date, limit
                )
            
            else:
                # Generic search
                records = await self._search_generic(
                    data_category, cutoff_date, limit
                )
            
            # Apply additional policy filters
            filtered_records = []
            for record in records:
                if self._record_matches_policy(record, policy):
                    filtered_records.append(record)
            
            return filtered_records
            
        except Exception as e:
            logger.error(f"Record search failed: {e}")
            return []
    
    async def _search_elasticsearch(
        self,
        data_category: DataCategory,
        cutoff_date: datetime,
        limit: int
    ) -> List[Dict[str, Any]]:
        """Search records in Elasticsearch"""
        try:
            if not self.es:
                return []
            
            # Determine index name
            index_prefix = "eidolon_patterns"
            index_name = f"{index_prefix}_{data_category.value}"
            
            # Build query
            query = {
                "query": {
                    "range": {
                        "timestamp": {
                            "lt": cutoff_date.isoformat()
                        }
                    }
                },
                "size": limit,
                "_source": ["_id", "timestamp", "data_size", "metadata"],
                "sort": [{"timestamp": {"order": "asc"}}]  # Oldest first
            }
            
            response = await self.es.search(
                index=index_name,
                body=query,
                request_timeout=30
            )
            
            records = []
            for hit in response["hits"]["hits"]:
                record = hit["_source"]
                record["_id"] = hit["_id"]
                record["_index"] = hit["_index"]
                records.append(record)
            
            return records
            
        except Exception as e:
            logger.warning(f"Elasticsearch search failed: {e}")
            return []
    
    async def _search_filesystem(
        self,
        data_category: DataCategory,
        cutoff_date: datetime,
        limit: int
    ) -> List[Dict[str, Any]]:
        """Search files in filesystem"""
        try:
            # Determine directory
            category_dir = os.path.join(self.storage_path, data_category.value)
            
            if not os.path.exists(category_dir):
                return []
            
            records = []
            cutoff_timestamp = cutoff_date.timestamp()
            
            # Walk directory
            for root, dirs, files in os.walk(category_dir):
                for file in files:
                    if len(records) >= limit:
                        break
                    
                    file_path = os.path.join(root, file)
                    
                    try:
                        stat = os.stat(file_path)
                        
                        # Check if file is older than cutoff
                        if stat.st_mtime < cutoff_timestamp:
                            record = {
                                "path": file_path,
                                "size": stat.st_size,
                                "modified": datetime.fromtimestamp(stat.st_mtime).isoformat(),
                                "created": datetime.fromtimestamp(stat.st_ctime).isoformat()
                            }
                            records.append(record)
                    
                    except OSError as e:
                        logger.warning(f"Failed to stat file {file_path}: {e}")
                        continue
            
            return records
            
        except Exception as e:
            logger.warning(f"Filesystem search failed: {e}")
            return []
    
    async def _search_logs(
        self,
        data_category: DataCategory,
        cutoff_date: datetime,
        limit: int
    ) -> List[Dict[str, Any]]:
        """Search log entries"""
        try:
            if not self.redis:
                return []
            
            # Determine Redis key pattern
            key_pattern = f"logs:{data_category.value}:*"
            
            keys = await self.redis.keys(key_pattern)
            if not keys:
                return []
            
            records = []
            cutoff_str = cutoff_date.isoformat()
            
            for key in keys[:limit]:
                try:
                    # Get log entry
                    log_data = await self.redis.get(key)
                    if not log_data:
                        continue
                    
                    log_entry = orjson.loads(log_data)
                    
                    # Check timestamp
                    if "timestamp" in log_entry and log_entry["timestamp"] < cutoff_str:
                        record = {
                            "key": key,
                            "data": log_entry,
                            "size": len(log_data)
                        }
                        records.append(record)
                
                except Exception as e:
                    logger.warning(f"Failed to process log key {key}: {e}")
                    continue
            
            return records
            
        except Exception as e:
            logger.warning(f"Log search failed: {e}")
            return []
    
    async def _search_generic(
        self,
        data_category: DataCategory,
        cutoff_date: datetime,
        limit: int
    ) -> List[Dict[str, Any]]:
        """Generic search method"""
        # Placeholder for custom search implementations
        return []
    
    def _record_matches_policy(self, record: Dict[str, Any], policy: RetentionPolicy) -> bool:
        """Check if record matches policy criteria"""
        try:
            # Check event conditions if specified
            if policy.event_condition:
                return self._matches_event_condition(record, policy.event_condition)
            
            # Default: all records match
            return True
            
        except Exception as e:
            logger.warning(f"Policy matching failed: {e}")
            return False
    
    def _matches_event_condition(
        self,
        record: Dict[str, Any],
        condition: Dict[str, Any]
    ) -> bool:
        """Check if record matches event condition"""
        # Simple condition matching
        # In production, this could use a rule engine
        
        for key, expected in condition.items():
            if key not in record:
                return False
            
            record_value = record[key]
            
            if isinstance(expected, dict):
                # Complex condition (e.g., range, pattern)
                if "min" in expected and record_value < expected["min"]:
                    return False
                if "max" in expected and record_value > expected["max"]:
                    return False
                if "pattern" in expected and not re.match(expected["pattern"], str(record_value)):
                    return False
            elif record_value != expected:
                return False
        
        return True
    
    async def _apply_policy_action(
        self,
        policy: RetentionPolicy,
        records: List[Dict[str, Any]],
        data_category: DataCategory
    ) -> Tuple[int, int]:
        """Apply policy action to records"""
        affected_count = 0
        freed_bytes = 0
        
        try:
            if policy.action == RetentionAction.DELETE:
                affected_count, freed_bytes = await self._delete_records(records, data_category)
            
            elif policy.action == RetentionAction.ARCHIVE:
                affected_count, freed_bytes = await self._archive_records(records, data_category)
            
            elif policy.action == RetentionAction.ANONYMIZE:
                affected_count = await self._anonymize_records(records, data_category)
            
            elif policy.action == RetentionAction.ENCRYPT:
                affected_count = await self._encrypt_records(records, data_category)
            
            elif policy.action == RetentionAction.MOVE:
                affected_count, freed_bytes = await self._move_records(records, data_category)
            
            elif policy.action == RetentionAction.NOTIFY:
                affected_count = await self._notify_about_records(records, data_category)
            
            RECORDS_DELETED.inc(affected_count)
            
            return affected_count, freed_bytes
            
        except Exception as e:
            logger.error(f"Policy action failed: {e}")
            return affected_count, freed_bytes
    
    async def _delete_records(
        self,
        records: List[Dict[str, Any]],
        data_category: DataCategory
    ) -> Tuple[int, int]:
        """Delete records"""
        deleted_count = 0
        freed_bytes = 0
        
        for record in records:
            try:
                if "_index" in record and "_id" in record:
                    # Elasticsearch record
                    await self.es.delete(
                        index=record["_index"],
                        id=record["_id"],
                        refresh=True
                    )
                    deleted_count += 1
                    freed_bytes += record.get("data_size", 0)
                
                elif "path" in record:
                    # File system record
                    file_size = record.get("size", 0)
                    os.remove(record["path"])
                    deleted_count += 1
                    freed_bytes += file_size
                
                elif "key" in record and self.redis:
                    # Redis record
                    key_size = await self.redis.memory_usage(record["key"])
                    await self.redis.delete(record["key"])
                    deleted_count += 1
                    freed_bytes += key_size or 0
            
            except Exception as e:
                logger.warning(f"Failed to delete record: {e}")
                continue
        
        return deleted_count, freed_bytes
    
    async def _archive_records(
        self,
        records: List[Dict[str, Any]],
        data_category: DataCategory
    ) -> Tuple[int, int]:
        """Archive records to cold storage"""
        archived_count = 0
        freed_bytes = 0
        
        archive_dir = os.path.join(self.storage_path, "archive", data_category.value)
        os.makedirs(archive_dir, exist_ok=True)
        
        for record in records:
            try:
                if "path" in record:
                    # Move file to archive
                    file_name = os.path.basename(record["path"])
                    archive_path = os.path.join(archive_dir, file_name)
                    
                    shutil.move(record["path"], archive_path)
                    archived_count += 1
                    freed_bytes += record.get("size", 0)
            
            except Exception as e:
                logger.warning(f"Failed to archive record: {e}")
                continue
        
        return archived_count, freed_bytes
    
    async def _anonymize_records(
        self,
        records: List[Dict[str, Any]],
        data_category: DataCategory
    ) -> int:
        """Anonymize records (placeholder)"""
        # In production, integrate with data-scrubber.py
        anonymized_count = 0
        
        for record in records:
            try:
                # Placeholder: mark as anonymized
                if "_index" in record and "_id" in record:
                    await self.es.update(
                        index=record["_index"],
                        id=record["_id"],
                        body={"doc": {"anonymized": True, "anonymized_at": datetime.utcnow().isoformat()}},
                        refresh=True
                    )
                    anonymized_count += 1
            
            except Exception as e:
                logger.warning(f"Failed to anonymize record: {e}")
                continue
        
        return anonymized_count
    
    async def _encrypt_records(
        self,
        records: List[Dict[str, Any]],
        data_category: DataCategory
    ) -> int:
        """Encrypt records (placeholder)"""
        encrypted_count = 0
        
        for record in records:
            try:
                # Placeholder: mark as encrypted
                if "_index" in record and "_id" in record:
                    await self.es.update(
                        index=record["_index"],
                        id=record["_id"],
                        body={"doc": {"encrypted": True, "encrypted_at": datetime.utcnow().isoformat()}},
                        refresh=True
                    )
                    encrypted_count += 1
            
            except Exception as e:
                logger.warning(f"Failed to encrypt record: {e}")
                continue
        
        return encrypted_count
    
    async def _move_records(
        self,
        records: List[Dict[str, Any]],
        data_category: DataCategory
    ) -> Tuple[int, int]:
        """Move records to different location"""
        moved_count = 0
        freed_bytes = 0
        
        # Similar to archive but with different destination
        return moved_count, freed_bytes
    
    async def _notify_about_records(
        self,
        records: List[Dict[str, Any]],
        data_category: DataCategory
    ) -> int:
        """Notify about records requiring attention"""
        # In production, send notifications via email, Slack, etc.
        notification_count = len(records)
        
        if notification_count > 0:
            logger.info(f"Notification required for {notification_count} records "
                       f"in category {data_category.value}")
        
        return notification_count
    
    async def _cleanup_scheduler(self):
        """Background scheduler for automated cleanup"""
        logger.info("Starting cleanup scheduler")
        
        while self.is_running:
            try:
                # Check for scheduled policies
                for policy in self.policies.values():
                    if policy.trigger == RetentionTrigger.SCHEDULED and policy.schedule_cron:
                        # Check if it's time to run based on cron schedule
                        if self._should_run_schedule(policy):
                            await self.enforce_policy(policy, policy.data_categories[0])
                
                # Check for size-based triggers
                await self._check_size_based_triggers()
                
                # Sleep for a minute before checking again
                await asyncio.sleep(60)
                
            except asyncio.CancelledError:
                logger.info("Cleanup scheduler cancelled")
                break
            except Exception as e:
                logger.error(f"Error in cleanup scheduler: {e}")
                await asyncio.sleep(60)
    
    def _should_run_schedule(self, policy: RetentionPolicy) -> bool:
        """Check if scheduled policy should run now"""
        if not policy.schedule_cron:
            return False
        
        try:
            # Check if current time matches cron schedule
            cron = croniter(policy.schedule_cron, datetime.utcnow())
            next_run = cron.get_next(datetime)
            last_run = cron.get_prev(datetime)
            
            # Run if we're within 1 minute of scheduled time
            time_since_last = (datetime.utcnow() - last_run).total_seconds()
            return time_since_last < 60
        
        except Exception as e:
            logger.warning(f"Failed to check schedule for policy {policy.policy_id}: {e}")
            return False
    
    async def _check_size_based_triggers(self):
        """Check and trigger size-based cleanup"""
        try:
            for policy in self.policies.values():
                if policy.trigger == RetentionTrigger.SIZE_BASED and policy.max_size_gb:
                    current_size = await self._get_storage_usage()
                    current_size_gb = current_size / (1024 ** 3)
                    
                    if current_size_gb > policy.max_size_gb:
                        logger.info(f"Storage threshold exceeded: {current_size_gb:.2f} GB > "
                                   f"{policy.max_size_gb} GB. Triggering cleanup.")
                        
                        await self.enforce_policy(policy, policy.data_categories[0])
        
        except Exception as e:
            logger.error(f"Size-based trigger check failed: {e}")
    
    async def _get_storage_usage(self) -> int:
        """Get total storage usage in bytes"""
        total_size = 0
        
        try:
            # Calculate size of storage directory
            for dirpath, dirnames, filenames in os.walk(self.storage_path):
                for filename in filenames:
                    filepath = os.path.join(dirpath, filename)
                    try:
                        total_size += os.path.getsize(filepath)
                    except OSError:
                        continue
            
            STORAGE_USED.set(total_size)
            
            return total_size
            
        except Exception as e:
            logger.warning(f"Failed to calculate storage usage: {e}")
            return 0
    
    async def _periodic_audit(self):
        """Periodic audit of retention compliance"""
        while self.is_running:
            try:
                await self.run_comprehensive_audit()
                
                # Sleep for 24 hours
                await asyncio.sleep(24 * 60 * 60)
                
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Periodic audit failed: {e}")
                await asyncio.sleep(3600)  # Retry in 1 hour
    
    async def run_comprehensive_audit(self) -> Dict[str, Any]:
        """Run comprehensive retention audit"""
        try:
            start_time = datetime.utcnow()
            
            audit_result = {
                "audit_id": f"audit_{start_time.strftime('%Y%m%d_%H%M%S')}",
                "start_time": start_time.isoformat(),
                "policies_checked": len(self.policies),
                "data_categories": {},
                "violations": [],
                "recommendations": []
            }
            
            # Check each data category
            for category in DataCategory:
                category_result = await self._audit_data_category(category)
                audit_result["data_categories"][category.value] = category_result
                
                # Collect violations
                if category_result["violations"]:
                    audit_result["violations"].extend(category_result["violations"])
            
            # Generate recommendations
            audit_result["recommendations"] = self._generate_audit_recommendations(audit_result)
            
            audit_result["end_time"] = datetime.utcnow().isoformat()
            audit_result["duration_seconds"] = (datetime.utcnow() - start_time).total_seconds()
            
            # Save audit result
            await self._save_audit_result(audit_result)
            
            self.stats["last_audit"] = start_time.isoformat()
            
            logger.info(f"Comprehensive audit completed: {len(audit_result['violations'])} violations found")
            
            return audit_result
            
        except Exception as e:
            logger.error(f"Comprehensive audit failed: {e}")
            return {"error": str(e)}
    
    async def _audit_data_category(self, category: DataCategory) -> Dict[str, Any]:
        """Audit specific data category"""
        try:
            # Sample recent records for audit
            sample_records = await self._get_sample_records(category, sample_size=100)
            
            violations = []
            compliant_count = 0
            
            for record in sample_records:
                compliance = await self.check_compliance(
                    data_id=record.get("_id") or record.get("path") or "unknown",
                    data_category=category,
                    timestamp=datetime.fromisoformat(record.get("timestamp", datetime.utcnow().isoformat())),
                    metadata=record.get("metadata", {})
                )
                
                if compliance["compliant"]:
                    compliant_count += 1
                else:
                    violations.extend(compliance["violations"])
            
            total_checked = len(sample_records)
            compliance_rate = (compliant_count / total_checked * 100) if total_checked > 0 else 100
            
            return {
                "records_sampled": total_checked,
                "compliant": compliant_count,
                "violations": violations,
                "compliance_rate": compliance_rate,
                "sample_size": 100
            }
            
        except Exception as e:
            logger.error(f"Category audit failed for {category.value}: {e}")
            return {"error": str(e)}
    
    async def _get_sample_records(
        self,
        category: DataCategory,
        sample_size: int = 100
    ) -> List[Dict[str, Any]]:
        """Get sample records for audit"""
        # Implementation depends on data storage
        # For now, return empty list
        return []
    
    def _generate_audit_recommendations(self, audit_result: Dict[str, Any]) -> List[str]:
        """Generate recommendations from audit results"""
        recommendations = []
        
        # Check overall compliance
        total_violations = len(audit_result["violations"])
        if total_violations > 100:
            recommendations.append(
                f"High number of retention violations ({total_violations}). "
                "Consider reviewing and updating retention policies."
            )
        
        # Check per-category compliance
        for category, result in audit_result["data_categories"].items():
            if "compliance_rate" in result and result["compliance_rate"] < 80:
                recommendations.append(
                    f"Low compliance rate ({result['compliance_rate']:.1f}%) for "
                    f"{category}. Review data handling practices."
                )
        
        # Check policy coverage
        if len(self.policies) < 5:
            recommendations.append(
                f"Limited policy coverage ({len(self.policies)} policies). "
                "Consider adding policies for all data categories."
            )
        
        return recommendations
    
    async def _save_audit_result(self, audit_result: Dict[str, Any]):
        """Save audit result to storage"""
        try:
            if self.redis:
                key = f"audit:{audit_result['audit_id']}"
                await self.redis.setex(key, 86400 * 30, orjson.dumps(audit_result))
            
            # Also keep in memory for recent access
            self.cleanup_results.append(CleanupResult(
                operation_id=audit_result["audit_id"],
                policy_id="audit",
                data_category=DataCategory.AUDIT_LOGS,
                action=RetentionAction.NOTIFY,
                records_processed=0,
                records_affected=len(audit_result.get("violations", [])),
                metadata={"type": "comprehensive_audit"}
            ))
            
        except Exception as e:
            logger.warning(f"Failed to save audit result: {e}")
    
    def _update_stats(self, result: CleanupResult):
        """Update enforcer statistics"""
        with self.lock:
            self.stats["total_cleanups"] += 1
            self.stats["total_records_deleted"] += result.records_affected
            self.stats["total_storage_freed_bytes"] += result.storage_freed_bytes
            
            # Update average cleanup time
            duration = (result.end_time - result.start_time).total_seconds()
            n = self.stats["total_cleanups"]
            current_avg = self.stats["avg_cleanup_time"]
            self.stats["avg_cleanup_time"] = (
                current_avg * (n - 1) + duration
            ) / n
            
            CLEANUP_LATENCY.observe(duration)
    
    async def get_policy_report(self) -> Dict[str, Any]:
        """Get comprehensive policy report"""
        report = {
            "summary": {
                "total_policies": len(self.policies),
                "enabled_policies": sum(1 for p in self.policies.values() if p.enabled),
                "data_categories_covered": len(set(
                    cat for p in self.policies.values() 
                    for cat in p.data_categories
                )),
                "last_cleanup": self.last_cleanup_time.isoformat() if self.last_cleanup_time else None,
                "total_cleanups": self.stats["total_cleanups"]
            },
            "policies": [p.to_dict() for p in self.policies.values()],
            "statistics": self.stats,
            "recent_cleanups": [
                r.to_dict() for r in self.cleanup_results[-10:]  # Last 10 cleanups
            ],
            "storage_usage": {
                "total_bytes": await self._get_storage_usage(),
                "total_gb": await self._get_storage_usage() / (1024 ** 3)
            },
            "timestamp": datetime.utcnow().isoformat()
        }
        
        return report
    
    async def manual_cleanup(
        self,
        data_category: DataCategory,
        cutoff_days: int,
        action: RetentionAction = RetentionAction.DELETE,
        dry_run: bool = False
    ) -> CleanupResult:
        """Manual cleanup operation"""
        # Create temporary policy for manual cleanup
        temp_policy = RetentionPolicy(
            policy_id=f"manual_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}",
            name="Manual Cleanup",
            description=f"Manual cleanup for {data_category.value} older than {cutoff_days} days",
            data_categories=[data_category],
            retention_period_days=cutoff_days,
            action=action,
            trigger=RetentionTrigger.MANUAL
        )
        
        result = await self.enforce_policy(temp_policy, data_category, dry_run)
        
        self.last_cleanup_time = datetime.utcnow()
        
        return result
    
    async def close(self):
        """Clean shutdown"""
        logger.info("Shutting down RetentionPolicyEnforcer...")
        
        self.is_running = False
        
        # Cancel background tasks
        if self.cleanup_task:
            self.cleanup_task.cancel()
            try:
                await self.cleanup_task
            except asyncio.CancelledError:
                pass
        
        # Save policies
        await self._save_policies_to_storage()
        
        # Close connections
        if self.es:
            await self.es.close()
        
        if self.redis:
            await self.redis.close()
        
        # Save statistics
        self._save_stats()
        
        logger.info("RetentionPolicyEnforcer shutdown complete")
    
    def _save_stats(self):
        """Save statistics to disk"""
        try:
            stats_file = "/var/lib/eidolon/retention_stats.json"
            with open(stats_file, "w") as f:
                json.dump(self.stats, f, indent=2)
            
            logger.info(f"Statistics saved: {stats_file}")
            
        except Exception as e:
            logger.warning(f"Failed to save statistics: {e}")

# Factory function
async def create_retention_enforcer(
    es_hosts: List[str] = ["localhost:9200"],
    redis_url: str = "redis://localhost:6379",
    storage_path: str = "/var/lib/eidolon/data"
) -> RetentionPolicyEnforcer:
    """Factory function to create retention enforcer"""
    enforcer = RetentionPolicyEnforcer(
        es_hosts=es_hosts,
        redis_url=redis_url,
        storage_path=storage_path
    )
    
    await enforcer.initialize()
    
    logger.info("RetentionPolicyEnforcer created and ready")
    return enforcer

# Usage example
async def main():
    """Example usage of RetentionPolicyEnforcer"""
    # Create enforcer
    enforcer = await create_retention_enforcer()
    
    try:
        # Get initial report
        report = await enforcer.get_policy_report()
        print(f"Initial report: {json.dumps(report['summary'], indent=2)}")
        
        # Add a custom policy
        custom_policy = RetentionPolicy(
            policy_id