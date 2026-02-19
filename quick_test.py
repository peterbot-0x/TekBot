#!/usr/bin/env python3
"""
Quick test for the notification settings issue
"""

import asyncio
import httpx
import json

BACKEND_URL = "https://mobile-iot-dashboard.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"

async def test_notification_settings():
    async with httpx.AsyncClient() as client:
        # First register a user to get a token
        user_data = {
            "email": "quicktest@example.com", 
            "password": "SecurePass123!",
            "name": "Quick Test"
        }
        
        response = await client.post(f"{API_BASE}/auth/register", json=user_data)
        if response.status_code != 200:
            print(f"Registration failed: {response.status_code} - {response.text}")
            return
            
        token = response.json()["session_token"]
        headers = {"Authorization": f"Bearer {token}"}
        
        # Test the notification settings update
        update_data = {
            "push_enabled": True,
            "email_enabled": True,
            "alert_types": ["temperature", "humidity"]
        }
        
        response = await client.put(f"{API_BASE}/settings/notifications", json=update_data, headers=headers)
        print(f"Update response: {response.status_code}")
        print(f"Response body: {response.text}")

if __name__ == "__main__":
    asyncio.run(test_notification_settings())