#!/usr/bin/env python3
"""
Comprehensive Backend API Testing for Irrigation IoT System
Tests all endpoints systematically following authentication flow
"""

import asyncio
import httpx
import json
import os
import sys
from datetime import datetime, timezone
from typing import Dict, Any, Optional

# Get backend URL from environment
BACKEND_URL = os.getenv('EXPO_PUBLIC_BACKEND_URL', 'https://mobile-iot-dashboard.preview.emergentagent.com')
API_BASE = f"{BACKEND_URL}/api"

class APITester:
    def __init__(self):
        self.session_token: Optional[str] = None
        self.user_data: Optional[Dict] = None
        self.device_id: Optional[str] = None
        self.alert_id: Optional[str] = None
        self.client = httpx.AsyncClient(timeout=30.0)
        self.results = {
            "passed": 0,
            "failed": 0,
            "details": []
        }

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        await self.client.aclose()

    def log_result(self, test_name: str, passed: bool, details: str = ""):
        status = "PASS" if passed else "FAIL"
        print(f"[{status}] {test_name}")
        if details:
            print(f"    {details}")
        
        self.results["details"].append({
            "test": test_name,
            "passed": passed,
            "details": details
        })
        
        if passed:
            self.results["passed"] += 1
        else:
            self.results["failed"] += 1

    async def make_request(self, method: str, endpoint: str, data: Dict = None, 
                          headers: Dict = None, expect_status: int = 200) -> Dict:
        """Make HTTP request with proper error handling"""
        url = f"{API_BASE}{endpoint}"
        req_headers = {}
        
        if self.session_token and not headers:
            req_headers["Authorization"] = f"Bearer {self.session_token}"
        
        if headers:
            req_headers.update(headers)
        
        try:
            if method.upper() == "GET":
                response = await self.client.get(url, headers=req_headers)
            elif method.upper() == "POST":
                response = await self.client.post(url, json=data, headers=req_headers)
            elif method.upper() == "PUT":
                response = await self.client.put(url, json=data, headers=req_headers)
            elif method.upper() == "DELETE":
                response = await self.client.delete(url, headers=req_headers)
            else:
                raise ValueError(f"Unsupported method: {method}")
            
            result = {
                "status_code": response.status_code,
                "data": None,
                "error": None
            }
            
            try:
                result["data"] = response.json()
            except:
                result["data"] = response.text
            
            if response.status_code != expect_status:
                result["error"] = f"Expected status {expect_status}, got {response.status_code}"
            
            return result
            
        except Exception as e:
            return {
                "status_code": 0,
                "data": None,
                "error": str(e)
            }

    async def test_health_check(self):
        """Test basic health check endpoint"""
        result = await self.make_request("GET", "/health")
        
        if result["error"]:
            self.log_result("Health Check", False, result["error"])
            return False
        
        if result["data"] and result["data"].get("status") == "ok":
            self.log_result("Health Check", True, "API is healthy")
            return True
        else:
            self.log_result("Health Check", False, "Invalid health response")
            return False

    async def test_user_registration(self):
        """Test user registration"""
        test_user = {
            "email": f"testuser_{datetime.now().strftime('%Y%m%d_%H%M%S')}@example.com",
            "password": "SecurePass123!",
            "name": "Test Irrigateur"
        }
        
        result = await self.make_request("POST", "/auth/register", test_user)
        
        if result["error"]:
            self.log_result("User Registration", False, result["error"])
            return False
        
        data = result["data"]
        if data and "session_token" in data and "user" in data:
            self.session_token = data["session_token"]
            self.user_data = data["user"]
            self.log_result("User Registration", True, f"User created: {data['user']['email']}")
            return True
        else:
            self.log_result("User Registration", False, "Invalid registration response")
            return False

    async def test_user_login(self):
        """Test user login with existing credentials"""
        if not self.user_data:
            self.log_result("User Login", False, "No user data available for login test")
            return False
        
        login_data = {
            "email": self.user_data["email"],
            "password": "SecurePass123!"
        }
        
        result = await self.make_request("POST", "/auth/login", login_data)
        
        if result["error"]:
            self.log_result("User Login", False, result["error"])
            return False
        
        data = result["data"]
        if data and "session_token" in data:
            self.log_result("User Login", True, "Login successful")
            return True
        else:
            self.log_result("User Login", False, "Invalid login response")
            return False

    async def test_get_current_user(self):
        """Test getting current user info"""
        result = await self.make_request("GET", "/auth/me")
        
        if result["error"]:
            self.log_result("Get Current User", False, result["error"])
            return False
        
        data = result["data"]
        if data and "user_id" in data:
            self.log_result("Get Current User", True, f"User retrieved: {data.get('email')}")
            return True
        else:
            self.log_result("Get Current User", False, "Invalid user data response")
            return False

    async def test_create_device(self):
        """Test creating a new irrigation device"""
        device_data = {
            "name": "Système Irrigation Jardin",
            "esp32_id": "ESP32_GARDEN_001",
            "location": "Jardin Principal",
            "wifi_ssid": "IoT_Network"
        }
        
        result = await self.make_request("POST", "/devices", device_data)
        
        if result["error"]:
            self.log_result("Create Device", False, result["error"])
            return False
        
        data = result["data"]
        if data and "device_id" in data:
            self.device_id = data["device_id"]
            self.log_result("Create Device", True, f"Device created: {data['name']} ({data['device_id']})")
            return True
        else:
            self.log_result("Create Device", False, "Invalid device creation response")
            return False

    async def test_get_devices(self):
        """Test retrieving all devices"""
        result = await self.make_request("GET", "/devices")
        
        if result["error"]:
            self.log_result("Get Devices", False, result["error"])
            return False
        
        data = result["data"]
        if isinstance(data, list):
            device_count = len(data)
            self.log_result("Get Devices", True, f"Retrieved {device_count} devices")
            return True
        else:
            self.log_result("Get Devices", False, "Invalid devices list response")
            return False

    async def test_get_single_device(self):
        """Test retrieving a single device"""
        if not self.device_id:
            self.log_result("Get Single Device", False, "No device ID available")
            return False
        
        result = await self.make_request("GET", f"/devices/{self.device_id}")
        
        if result["error"]:
            self.log_result("Get Single Device", False, result["error"])
            return False
        
        data = result["data"]
        if data and "device_id" in data:
            self.log_result("Get Single Device", True, f"Device retrieved: {data['name']}")
            return True
        else:
            self.log_result("Get Single Device", False, "Invalid single device response")
            return False

    async def test_update_device(self):
        """Test updating device information"""
        if not self.device_id:
            self.log_result("Update Device", False, "No device ID available")
            return False
        
        update_data = {
            "name": "Système Irrigation Jardin (Mis à jour)",
            "location": "Jardin Principal - Zone A"
        }
        
        result = await self.make_request("PUT", f"/devices/{self.device_id}", update_data)
        
        if result["error"]:
            self.log_result("Update Device", False, result["error"])
            return False
        
        data = result["data"]
        if data and data.get("name") == update_data["name"]:
            self.log_result("Update Device", True, "Device updated successfully")
            return True
        else:
            self.log_result("Update Device", False, "Device update failed")
            return False

    async def test_add_sensor_reading(self):
        """Test adding sensor reading to device"""
        if not self.device_id:
            self.log_result("Add Sensor Reading", False, "No device ID available")
            return False
        
        sensor_data = {
            "temperature": 24.5,
            "humidity": 67.2,
            "soil_moisture": 45.8
        }
        
        result = await self.make_request("POST", f"/devices/{self.device_id}/sensors", sensor_data)
        
        if result["error"]:
            self.log_result("Add Sensor Reading", False, result["error"])
            return False
        
        data = result["data"]
        if data and "reading_id" in data:
            self.log_result("Add Sensor Reading", True, f"Sensor reading added: {data['reading_id']}")
            return True
        else:
            self.log_result("Add Sensor Reading", False, "Invalid sensor reading response")
            return False

    async def test_get_current_sensor_reading(self):
        """Test getting current sensor reading"""
        if not self.device_id:
            self.log_result("Get Current Sensor Reading", False, "No device ID available")
            return False
        
        result = await self.make_request("GET", f"/devices/{self.device_id}/sensors/current")
        
        if result["error"]:
            self.log_result("Get Current Sensor Reading", False, result["error"])
            return False
        
        data = result["data"]
        if data and ("temperature" in data or "message" in data):
            if "temperature" in data:
                self.log_result("Get Current Sensor Reading", True, f"Current reading: {data['temperature']}°C, {data['humidity']}%")
            else:
                self.log_result("Get Current Sensor Reading", True, "No readings yet (expected)")
            return True
        else:
            self.log_result("Get Current Sensor Reading", False, "Invalid current sensor response")
            return False

    async def test_get_sensor_history(self):
        """Test getting sensor history"""
        if not self.device_id:
            self.log_result("Get Sensor History", False, "No device ID available")
            return False
        
        result = await self.make_request("GET", f"/devices/{self.device_id}/sensors/history?hours=24")
        
        if result["error"]:
            self.log_result("Get Sensor History", False, result["error"])
            return False
        
        data = result["data"]
        if isinstance(data, list):
            self.log_result("Get Sensor History", True, f"Retrieved {len(data)} historical readings")
            return True
        else:
            self.log_result("Get Sensor History", False, "Invalid sensor history response")
            return False

    async def test_start_irrigation(self):
        """Test starting irrigation"""
        if not self.device_id:
            self.log_result("Start Irrigation", False, "No device ID available")
            return False
        
        result = await self.make_request("POST", f"/devices/{self.device_id}/start-irrigation")
        
        if result["error"]:
            self.log_result("Start Irrigation", False, result["error"])
            return False
        
        data = result["data"]
        if data and "session" in data:
            session = data["session"]
            if session.get("status") == "active":
                self.log_result("Start Irrigation", True, f"Irrigation started: {session['session_id']}")
                return True
        
        self.log_result("Start Irrigation", False, "Failed to start irrigation session")
        return False

    async def test_irrigation_status(self):
        """Test checking irrigation status"""
        if not self.device_id:
            self.log_result("Irrigation Status", False, "No device ID available")
            return False
        
        result = await self.make_request("GET", f"/devices/{self.device_id}/irrigation-status")
        
        if result["error"]:
            self.log_result("Irrigation Status", False, result["error"])
            return False
        
        data = result["data"]
        if data and "is_active" in data:
            self.log_result("Irrigation Status", True, f"Irrigation active: {data['is_active']}")
            return True
        else:
            self.log_result("Irrigation Status", False, "Invalid irrigation status response")
            return False

    async def test_stop_irrigation(self):
        """Test stopping irrigation"""
        if not self.device_id:
            self.log_result("Stop Irrigation", False, "No device ID available")
            return False
        
        result = await self.make_request("POST", f"/devices/{self.device_id}/stop-irrigation")
        
        if result["error"]:
            self.log_result("Stop Irrigation", False, result["error"])
            return False
        
        data = result["data"]
        if data and "session" in data:
            session = data["session"]
            if session.get("status") == "stopped":
                self.log_result("Stop Irrigation", True, f"Irrigation stopped: {session.get('duration_minutes', 0)} minutes")
                return True
        
        self.log_result("Stop Irrigation", False, "Failed to stop irrigation")
        return False

    async def test_create_alert(self):
        """Test creating temperature alert"""
        if not self.device_id:
            self.log_result("Create Alert", False, "No device ID available")
            return False
        
        alert_data = {
            "device_id": self.device_id,
            "alert_type": "temperature",
            "condition": {
                "min": 15.0,
                "max": 35.0
            }
        }
        
        result = await self.make_request("POST", "/alerts", alert_data)
        
        if result["error"]:
            self.log_result("Create Alert", False, result["error"])
            return False
        
        data = result["data"]
        if data and "alert_id" in data:
            self.alert_id = data["alert_id"]
            self.log_result("Create Alert", True, f"Alert created: {data['alert_type']} ({data['alert_id']})")
            return True
        else:
            self.log_result("Create Alert", False, "Invalid alert creation response")
            return False

    async def test_get_alerts(self):
        """Test retrieving all alerts"""
        result = await self.make_request("GET", "/alerts")
        
        if result["error"]:
            self.log_result("Get Alerts", False, result["error"])
            return False
        
        data = result["data"]
        if isinstance(data, list):
            self.log_result("Get Alerts", True, f"Retrieved {len(data)} alerts")
            return True
        else:
            self.log_result("Get Alerts", False, "Invalid alerts list response")
            return False

    async def test_update_alert(self):
        """Test updating alert"""
        if not self.alert_id:
            self.log_result("Update Alert", False, "No alert ID available")
            return False
        
        update_data = {
            "condition": {
                "min": 10.0,
                "max": 40.0
            },
            "enabled": True
        }
        
        result = await self.make_request("PUT", f"/alerts/{self.alert_id}", update_data)
        
        if result["error"]:
            self.log_result("Update Alert", False, result["error"])
            return False
        
        data = result["data"]
        if data and data.get("condition", {}).get("min") == 10.0:
            self.log_result("Update Alert", True, "Alert updated successfully")
            return True
        else:
            self.log_result("Update Alert", False, "Alert update failed")
            return False

    async def test_irrigation_history(self):
        """Test getting irrigation history"""
        if not self.device_id:
            self.log_result("Irrigation History", False, "No device ID available")
            return False
        
        result = await self.make_request("GET", f"/devices/{self.device_id}/irrigation-history")
        
        if result["error"]:
            self.log_result("Irrigation History", False, result["error"])
            return False
        
        data = result["data"]
        if isinstance(data, list):
            self.log_result("Irrigation History", True, f"Retrieved {len(data)} irrigation sessions")
            return True
        else:
            self.log_result("Irrigation History", False, "Invalid irrigation history response")
            return False

    async def test_notification_settings(self):
        """Test getting and updating notification settings"""
        # Test GET
        result = await self.make_request("GET", "/settings/notifications")
        
        if result["error"]:
            self.log_result("Get Notification Settings", False, result["error"])
            return False
        
        data = result["data"]
        if data and "push_enabled" in data:
            self.log_result("Get Notification Settings", True, f"Push: {data['push_enabled']}, Email: {data['email_enabled']}")
        else:
            self.log_result("Get Notification Settings", False, "Invalid notification settings response")
            return False
        
        # Test UPDATE
        update_settings = {
            "push_enabled": True,
            "email_enabled": True,
            "alert_types": ["temperature", "humidity"]
        }
        
        result = await self.make_request("PUT", "/settings/notifications", update_settings)
        
        if result["error"]:
            self.log_result("Update Notification Settings", False, result["error"])
            return False
        
        data = result["data"]
        if data and data.get("email_enabled") == True:
            self.log_result("Update Notification Settings", True, "Notification settings updated")
            return True
        else:
            self.log_result("Update Notification Settings", False, "Failed to update notification settings")
            return False

    async def test_authentication_required(self):
        """Test that protected endpoints require authentication"""
        # Save current token
        saved_token = self.session_token
        self.session_token = None
        
        result = await self.make_request("GET", "/devices", expect_status=401)
        
        # Restore token
        self.session_token = saved_token
        
        if result["status_code"] == 401:
            self.log_result("Authentication Required", True, "Protected endpoint correctly requires auth")
            return True
        else:
            self.log_result("Authentication Required", False, f"Expected 401, got {result['status_code']}")
            return False

    async def test_invalid_device_access(self):
        """Test accessing non-existent device"""
        fake_device_id = "device_nonexistent123"
        result = await self.make_request("GET", f"/devices/{fake_device_id}", expect_status=404)
        
        if result["status_code"] == 404:
            self.log_result("Invalid Device Access", True, "Non-existent device correctly returns 404")
            return True
        else:
            self.log_result("Invalid Device Access", False, f"Expected 404, got {result['status_code']}")
            return False

    async def cleanup_test_data(self):
        """Clean up test data"""
        try:
            # Delete alert
            if self.alert_id:
                await self.make_request("DELETE", f"/alerts/{self.alert_id}")
            
            # Delete device (this will cascade delete related data)
            if self.device_id:
                await self.make_request("DELETE", f"/devices/{self.device_id}")
            
            self.log_result("Cleanup", True, "Test data cleaned up")
        except Exception as e:
            self.log_result("Cleanup", False, f"Cleanup failed: {str(e)}")

    async def run_all_tests(self):
        """Run all tests in sequence"""
        print("=" * 60)
        print("IRRIGATION IOT BACKEND API TESTING")
        print(f"Backend URL: {BACKEND_URL}")
        print("=" * 60)
        
        # Health check first
        if not await self.test_health_check():
            print("CRITICAL: Health check failed. Stopping tests.")
            return self.results
        
        # Authentication tests
        await self.test_user_registration()
        await self.test_user_login()
        await self.test_get_current_user()
        await self.test_authentication_required()
        
        # Device management tests
        await self.test_create_device()
        await self.test_get_devices()
        await self.test_get_single_device()
        await self.test_update_device()
        await self.test_invalid_device_access()
        
        # Sensor data tests
        await self.test_add_sensor_reading()
        await self.test_get_current_sensor_reading()
        await self.test_get_sensor_history()
        
        # Irrigation control tests
        await self.test_start_irrigation()
        await self.test_irrigation_status()
        await self.test_stop_irrigation()
        await self.test_irrigation_history()
        
        # Alerts tests
        await self.test_create_alert()
        await self.test_get_alerts()
        await self.test_update_alert()
        
        # Settings tests
        await self.test_notification_settings()
        
        # Cleanup
        await self.cleanup_test_data()
        
        return self.results

    def print_summary(self):
        """Print test summary"""
        print("\n" + "=" * 60)
        print("TEST SUMMARY")
        print("=" * 60)
        print(f"Total Tests: {self.results['passed'] + self.results['failed']}")
        print(f"Passed: {self.results['passed']}")
        print(f"Failed: {self.results['failed']}")
        
        if self.results['failed'] > 0:
            print("\nFAILED TESTS:")
            for test in self.results['details']:
                if not test['passed']:
                    print(f"  ❌ {test['test']}: {test['details']}")
        
        print(f"\nSuccess Rate: {(self.results['passed'] / (self.results['passed'] + self.results['failed']) * 100):.1f}%")

async def main():
    """Main test execution"""
    try:
        async with APITester() as tester:
            results = await tester.run_all_tests()
            tester.print_summary()
            
            # Exit with appropriate code
            if results['failed'] > 0:
                sys.exit(1)
            else:
                print("\n🎉 All tests passed!")
                sys.exit(0)
                
    except Exception as e:
        print(f"❌ Test execution failed: {str(e)}")
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())