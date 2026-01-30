# ⚡ BACKEND/tests/load/locust-load-test.py
from locust import HttpUser, TaskSet, task, between, events
from locust.runners import MasterRunner, WorkerRunner
import json
import random
import time
import uuid
import logging
import gevent
from datetime import datetime

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Global test data
TEST_USERS = [f"locust_user_{i}" for i in range(10000)]
TEST_TOKEN = "locust-test-token"

class BiometricDataGenerator:
    @staticmethod
    def generate(user_id: str) -> dict:
        return {
            "user_id": user_id,
            "timestamp": datetime.utcnow().isoformat(),
            "heart_rate": random.uniform(60, 120),
            "pupil_dilation": random.uniform(2.5, 5.5),
            "blink_rate": random.uniform(10, 30),
            "breath_pattern": random.uniform(8, 20),
            "galvanic_response": random.random(),
            "eeg_alpha": random.random() * 0.5,
            "eeg_beta": random.random() * 0.3,
            "eeg_theta": random.random() * 0.2,
            "eeg_gamma": random.random() * 0.1,
            "attention_score": random.uniform(0.3, 0.9),
            "entropy": random.random(),
            "device_info": {
                "browser": "locust",
                "os": "load-test",
                "screen_resolution": "1920x1080"
            }
        }

class CognitiveTasks(TaskSet):
    def on_start(self):
        """Initialize user session"""
        self.user_id = random.choice(TEST_USERS)
        self.session_id = None
        self.headers = {
            "Authorization": f"Bearer {TEST_TOKEN}",
            "User-Agent": "locust-load-test",
            "Content-Type": "application/json"
        }
        
    @task(3)
    def test_health_check(self):
        """Test health endpoint"""
        with self.client.get("/health", 
                           headers={"User-Agent": "locust-load-test"},
                           catch_response=True) as response:
            if response.status_code == 200:
                data = response.json()
                if data.get("status") == "healthy":
                    response.success()
                else:
                    response.failure(f"Health check failed: {data}")
            else:
                response.failure(f"Status {response.status_code}")
    
    @task(5)
    def test_cognitive_processing(self):
        """Test cognitive processing endpoint"""
        biometric_data = BiometricDataGenerator.generate(self.user_id)
        
        with self.client.post("/api/cognitive/process",
                            json=biometric_data,
                            headers=self.headers,
                            catch_response=True) as response:
            
            if response.status_code == 200:
                data = response.json()
                
                # Validate response structure
                required_fields = ["session_id", "intent_prediction", "recommended_content"]
                if all(field in data for field in required_fields):
                    self.session_id = data["session_id"]
                    response.success()
                else:
                    response.failure(f"Missing required fields: {data.keys()}")
            else:
                response.failure(f"Status {response.status_code}: {response.text}")
    
    @task(2)
    def test_session_status(self):
        """Test session status endpoint"""
        if not self.session_id:
            return
            
        with self.client.get(f"/cognitive/sessions/{self.session_id}/status",
                           headers=self.headers,
                           catch_response=True) as response:
            
            if response.status_code == 200:
                data = response.json()
                if data.get("session_id") == self.session_id:
                    response.success()
                else:
                    response.failure(f"Session ID mismatch: {data}")
            elif response.status_code == 404:
                response.success()  # Session expired, not a failure
            else:
                response.failure(f"Status {response.status_code}")
    
    @task(10)
    def test_biometric_stream(self):
        """Test biometric streaming (simulated)"""
        biometric_data = BiometricDataGenerator.generate(self.user_id)
        
        with self.client.post("/api/biometric/stream",
                            json=biometric_data,
                            headers={**self.headers, "X-WebSocket-Simulated": "true"},
                            catch_response=True) as response:
            
            if response.status_code == 200:
                data = response.json()
                if data.get("status") == "received":
                    response.success()
                else:
                    response.failure(f"Unexpected response: {data}")
            else:
                response.failure(f"Status {response.status_code}")
    
    @task(1)
    def test_system_metrics(self):
        """Test system metrics endpoint"""
        with self.client.get("/health/metrics",
                           headers=self.headers,
                           catch_response=True) as response:
            
            if response.status_code == 200:
                data = response.json()
                if "system" in data and "components" in data:
                    response.success()
                else:
                    response.failure(f"Invalid metrics format: {data}")
            else:
                response.failure(f"Status {response.status_code}")
    
    @task(1)
    def test_rate_limiting(self):
        """Test rate limiting by making rapid requests"""
        rapid_requests = 10
        rate_limited = False
        
        for i in range(rapid_requests):
            with self.client.get("/health/liveness",
                               headers={"User-Agent": "locust-rate-test"},
                               catch_response=True) as response:
                
                if response.status_code == 429:
                    rate_limited = True
                    response.success()  # Expected behavior
                    break
                
                # Small delay between requests
                gevent.sleep(0.05)
        
        if not rate_limited:
            self.environment.events.request.fire(
                request_type="GET",
                name="/health/liveness (rate test)",
                response_time=0,
                response_length=0,
                exception=None,
                context={}
            )

class WebSocketUser(HttpUser):
    tasks = [CognitiveTasks]
    wait_time = between(1, 3)  # Wait 1-3 seconds between tasks
    host = "http://localhost:8000"

# Custom event handlers
@events.init.add_listener
def on_locust_init(environment, **kwargs):
    """Initialize test data"""
    if not isinstance(environment.runner, WorkerRunner):
        logger.info("Initializing load test...")
        
        # Register custom metrics
        environment.stats.custom_metrics = {
            "cognitive_latency": [],
            "biometric_latency": [],
            "error_rate": 0,
            "total_requests": 0
        }

@events.request.add_listener
def on_request(request_type, name, response_time, response_length, exception, context, **kwargs):
    """Track request metrics"""
    environment = kwargs.get('environment')
    if environment and hasattr(environment, 'stats'):
        environment.stats.custom_metrics["total_requests"] += 1
        
        if exception:
            environment.stats.custom_metrics["error_rate"] += 1
        
        if "cognitive" in name:
            environment.stats.custom_metrics["cognitive_latency"].append(response_time)
        elif "biometric" in name:
            environment.stats.custom_metrics["biometric_latency"].append(response_time)

@events.test_stop.add_listener
def on_test_stop(environment, **kwargs):
    """Print test summary"""
    if not isinstance(environment.runner, WorkerRunner):
        metrics = environment.stats.custom_metrics
        
        print("\n" + "="*50)
        print("LOAD TEST SUMMARY")
        print("="*50)
        
        total_requests = metrics["total_requests"]
        error_rate = metrics["error_rate"] / total_requests if total_requests > 0 else 0
        
        print(f"Total Requests: {total_requests:,}")
        print(f"Error Rate: {error_rate:.2%}")
        
        if metrics["cognitive_latency"]:
            avg_cognitive = sum(metrics["cognitive_latency"]) / len(metrics["cognitive_latency"])
            print(f"Avg Cognitive Latency: {avg_cognitive:.2f} ms")
        
        if metrics["biometric_latency"]:
            avg_biometric = sum(metrics["biometric_latency"]) / len(metrics["biometric_latency"])
            print(f"Avg Biometric Latency: {avg_biometric:.2f} ms")
        
        print("="*50)

# Custom web interface for monitoring
from locust import web

@web.app.route("/custom-stats")
def custom_stats():
    """Custom stats page"""
    import json
    from flask import Response
    
    if hasattr(web.app.environment, 'stats'):
        metrics = web.app.environment.stats.custom_metrics
        
        stats_data = {
            "total_requests": metrics.get("total_requests", 0),
            "error_rate": metrics.get("error_rate", 0),
            "cognitive_latency_avg": (
                sum(metrics.get("cognitive_latency", [])) / 
                len(metrics.get("cognitive_latency", [1])) if metrics.get("cognitive_latency") else 0
            ),
            "biometric_latency_avg": (
                sum(metrics.get("biometric_latency", [])) / 
                len(metrics.get("biometric_latency", [1])) if metrics.get("biometric_latency") else 0
            )
        }
        
        return Response(json.dumps(stats_data, indent=2), mimetype="application/json")
    
    return Response(json.dumps({"error": "No stats available"}), status=404)

if __name__ == "__main__":
    import sys
    import os
    
    # This allows running the file directly for testing
    os.system(f"locust -f {__file__} --host=http://localhost:8000")