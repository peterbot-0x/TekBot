from fastapi import FastAPI, HTTPException, Header, Response, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from motor.motor_asyncio import AsyncIOMotorClient
from datetime import datetime, timezone, timedelta
from typing import Optional, List
import os
import uuid
import httpx
import bcrypt
from dotenv import load_dotenv

load_dotenv()

app = FastAPI()

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# MongoDB connection
MONGO_URL = os.getenv("MONGO_URL", "mongodb://localhost:27017")
client = AsyncIOMotorClient(MONGO_URL)
db = client.irrigation_app

# ==================== MODELS ====================

class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    password_hash: Optional[str] = None
    created_at: datetime

class Device(BaseModel):
    device_id: str
    user_id: str
    name: str
    esp32_id: str
    status: str = "offline"  # online/offline
    location: Optional[str] = None
    wifi_ssid: Optional[str] = None
    created_at: datetime
    last_seen: Optional[datetime] = None

class SensorReading(BaseModel):
    reading_id: str
    device_id: str
    temperature: float
    humidity: float
    soil_moisture: Optional[float] = None
    timestamp: datetime

class IrrigationSession(BaseModel):
    session_id: str
    device_id: str
    user_id: str
    status: str  # active/stopped
    start_time: datetime
    end_time: Optional[datetime] = None
    duration_minutes: Optional[int] = None

class Alert(BaseModel):
    alert_id: str
    user_id: str
    device_id: str
    alert_type: str  # temperature/humidity/offline/irrigation
    condition: dict
    enabled: bool = True
    last_triggered: Optional[datetime] = None
    created_at: datetime

class NotificationSettings(BaseModel):
    user_id: Optional[str] = None
    push_enabled: bool = True
    email_enabled: bool = False
    alert_types: List[str] = ["all"]

class NotificationUpdateRequest(BaseModel):
    push_enabled: Optional[bool] = None
    email_enabled: Optional[bool] = None
    alert_types: Optional[List[str]] = None

# Request/Response Models
class RegisterRequest(BaseModel):
    email: str
    password: str
    name: str

class LoginRequest(BaseModel):
    email: str
    password: str

class DeviceCreateRequest(BaseModel):
    name: str
    esp32_id: str
    location: Optional[str] = None
    wifi_ssid: Optional[str] = None

class DeviceUpdateRequest(BaseModel):
    name: Optional[str] = None
    location: Optional[str] = None
    wifi_ssid: Optional[str] = None

class SensorDataRequest(BaseModel):
    temperature: float
    humidity: float
    soil_moisture: Optional[float] = None

class AlertCreateRequest(BaseModel):
    device_id: str
    alert_type: str
    condition: dict

class AlertUpdateRequest(BaseModel):
    condition: Optional[dict] = None
    enabled: Optional[bool] = None

# ==================== AUTH HELPER ====================

async def get_current_user(request: Request) -> str:
    """Extract user_id from session token (cookie or header)"""
    # REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    session_token = request.cookies.get("session_token")
    
    if not session_token:
        auth_header = request.headers.get("authorization")
        if auth_header and auth_header.startswith("Bearer "):
            session_token = auth_header.replace("Bearer ", "")
    
    if not session_token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    session_doc = await db.user_sessions.find_one(
        {"session_token": session_token},
        {"_id": 0}
    )
    
    if not session_doc:
        raise HTTPException(status_code=401, detail="Invalid session")
    
    # Check expiry
    expires_at = session_doc["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        await db.user_sessions.delete_one({"session_token": session_token})
        raise HTTPException(status_code=401, detail="Session expired")
    
    return session_doc["user_id"]

# ==================== AUTH ENDPOINTS ====================

@app.post("/api/auth/register")
async def register(req: RegisterRequest):
    """Register new user with email/password (JWT)"""
    existing = await db.users.find_one({"email": req.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Hash password
    password_hash = bcrypt.hashpw(req.password.encode(), bcrypt.gensalt()).decode()
    
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user_doc = {
        "user_id": user_id,
        "email": req.email,
        "name": req.name,
        "password_hash": password_hash,
        "picture": None,
        "created_at": datetime.now(timezone.utc)
    }
    await db.users.insert_one(user_doc)
    
    # Create session
    session_token = f"session_{uuid.uuid4().hex}"
    session_doc = {
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc)
    }
    await db.user_sessions.insert_one(session_doc)
    
    # Return user without password_hash
    user_doc.pop("password_hash")
    user_doc.pop("_id", None)
    
    return {"user": user_doc, "session_token": session_token}

@app.post("/api/auth/login")
async def login(req: LoginRequest):
    """Login with email/password (JWT)"""
    user_doc = await db.users.find_one({"email": req.email}, {"_id": 0})
    if not user_doc or not user_doc.get("password_hash"):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Verify password
    if not bcrypt.checkpw(req.password.encode(), user_doc["password_hash"].encode()):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Create session
    session_token = f"session_{uuid.uuid4().hex}"
    session_doc = {
        "user_id": user_doc["user_id"],
        "session_token": session_token,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc)
    }
    await db.user_sessions.insert_one(session_doc)
    
    # Return user without password_hash
    user_doc.pop("password_hash")
    
    return {"user": user_doc, "session_token": session_token}

@app.post("/api/auth/google-session")
async def google_session(x_session_id: str = Header(...)):
    """Exchange session_id from Google OAuth for session_token"""
    # REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    async with httpx.AsyncClient() as client:
        try:
            response = await client.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": x_session_id}
            )
            if response.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid session_id")
            
            data = response.json()
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to fetch session data: {str(e)}")
    
    # Check if user exists
    user_doc = await db.users.find_one({"email": data["email"]}, {"_id": 0})
    
    if user_doc:
        # Update existing user
        await db.users.update_one(
            {"user_id": user_doc["user_id"]},
            {"$set": {
                "name": data.get("name", user_doc["name"]),
                "picture": data.get("picture", user_doc.get("picture"))
            }}
        )
        user_id = user_doc["user_id"]
    else:
        # Create new user
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user_doc = {
            "user_id": user_id,
            "email": data["email"],
            "name": data.get("name", "User"),
            "picture": data.get("picture"),
            "password_hash": None,
            "created_at": datetime.now(timezone.utc)
        }
        await db.users.insert_one(user_doc)
        user_doc.pop("_id", None)
    
    # Create session
    session_token = data.get("session_token", f"session_{uuid.uuid4().hex}")
    session_doc = {
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc)
    }
    await db.user_sessions.insert_one(session_doc)
    
    # Get fresh user data
    user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
    
    return {"user": user_doc, "session_token": session_token}

@app.get("/api/auth/me")
async def get_me(request: Request):
    """Get current user from session"""
    user_id = await get_current_user(request)
    user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
    if not user_doc:
        raise HTTPException(status_code=404, detail="User not found")
    return user_doc

@app.post("/api/auth/logout")
async def logout(request: Request, response: Response):
    """Logout user"""
    session_token = request.cookies.get("session_token")
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    response.delete_cookie("session_token")
    return {"message": "Logged out"}

# ==================== DEVICE ENDPOINTS ====================

@app.get("/api/devices")
async def get_devices(request: Request):
    """Get all devices for current user"""
    user_id = await get_current_user(request)
    devices = await db.devices.find({"user_id": user_id}, {"_id": 0}).to_list(100)
    return devices

@app.post("/api/devices")
async def create_device(req: DeviceCreateRequest, request: Request):
    """Create new device"""
    user_id = await get_current_user(request)
    
    device_id = f"device_{uuid.uuid4().hex[:12]}"
    device_doc = {
        "device_id": device_id,
        "user_id": user_id,
        "name": req.name,
        "esp32_id": req.esp32_id,
        "status": "offline",
        "location": req.location,
        "wifi_ssid": req.wifi_ssid,
        "created_at": datetime.now(timezone.utc),
        "last_seen": None
    }
    await db.devices.insert_one(device_doc)
    device_doc.pop("_id")
    return device_doc

@app.get("/api/devices/{device_id}")
async def get_device(device_id: str, request: Request):
    """Get device details"""
    user_id = await get_current_user(request)
    device = await db.devices.find_one(
        {"device_id": device_id, "user_id": user_id},
        {"_id": 0}
    )
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    return device

@app.put("/api/devices/{device_id}")
async def update_device(device_id: str, req: DeviceUpdateRequest, request: Request):
    """Update device"""
    user_id = await get_current_user(request)
    
    update_data = {k: v for k, v in req.model_dump().items() if v is not None}
    if not update_data:
        raise HTTPException(status_code=400, detail="No data to update")
    
    result = await db.devices.update_one(
        {"device_id": device_id, "user_id": user_id},
        {"$set": update_data}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Device not found")
    
    device = await db.devices.find_one({"device_id": device_id}, {"_id": 0})
    return device

@app.delete("/api/devices/{device_id}")
async def delete_device(device_id: str, request: Request):
    """Delete device"""
    user_id = await get_current_user(request)
    result = await db.devices.delete_one({"device_id": device_id, "user_id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Device not found")
    
    # Also delete related data
    await db.sensor_readings.delete_many({"device_id": device_id})
    await db.irrigation_sessions.delete_many({"device_id": device_id})
    await db.alerts.delete_many({"device_id": device_id})
    
    return {"message": "Device deleted"}

# ==================== IRRIGATION CONTROL ====================

@app.post("/api/devices/{device_id}/start-irrigation")
async def start_irrigation(device_id: str, request: Request):
    """Start irrigation"""
    user_id = await get_current_user(request)
    
    device = await db.devices.find_one({"device_id": device_id, "user_id": user_id}, {"_id": 0})
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    
    # Check if already active
    active_session = await db.irrigation_sessions.find_one(
        {"device_id": device_id, "status": "active"},
        {"_id": 0}
    )
    if active_session:
        return {"message": "Irrigation already active", "session": active_session}
    
    # Create new session
    session_id = f"session_{uuid.uuid4().hex[:12]}"
    session_doc = {
        "session_id": session_id,
        "device_id": device_id,
        "user_id": user_id,
        "status": "active",
        "start_time": datetime.now(timezone.utc),
        "end_time": None,
        "duration_minutes": None
    }
    await db.irrigation_sessions.insert_one(session_doc)
    session_doc.pop("_id")
    
    # Update device status
    await db.devices.update_one(
        {"device_id": device_id},
        {"$set": {"last_seen": datetime.now(timezone.utc)}}
    )
    
    return {"message": "Irrigation started", "session": session_doc}

@app.post("/api/devices/{device_id}/stop-irrigation")
async def stop_irrigation(device_id: str, request: Request):
    """Stop irrigation"""
    user_id = await get_current_user(request)
    
    device = await db.devices.find_one({"device_id": device_id, "user_id": user_id}, {"_id": 0})
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    
    # Find active session
    active_session = await db.irrigation_sessions.find_one(
        {"device_id": device_id, "status": "active"},
        {"_id": 0}
    )
    if not active_session:
        return {"message": "No active irrigation session"}
    
    # Update session
    end_time = datetime.now(timezone.utc)
    
    # Handle timezone awareness for start_time
    start_time = active_session["start_time"]
    if isinstance(start_time, str):
        start_time = datetime.fromisoformat(start_time)
    if start_time.tzinfo is None:
        start_time = start_time.replace(tzinfo=timezone.utc)
    
    duration = int((end_time - start_time).total_seconds() / 60)
    
    await db.irrigation_sessions.update_one(
        {"session_id": active_session["session_id"]},
        {"$set": {
            "status": "stopped",
            "end_time": end_time,
            "duration_minutes": duration
        }}
    )
    
    active_session["status"] = "stopped"
    active_session["end_time"] = end_time
    active_session["duration_minutes"] = duration
    
    return {"message": "Irrigation stopped", "session": active_session}

@app.get("/api/devices/{device_id}/irrigation-status")
async def get_irrigation_status(device_id: str, request: Request):
    """Get current irrigation status"""
    user_id = await get_current_user(request)
    
    device = await db.devices.find_one({"device_id": device_id, "user_id": user_id}, {"_id": 0})
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    
    active_session = await db.irrigation_sessions.find_one(
        {"device_id": device_id, "status": "active"},
        {"_id": 0}
    )
    
    return {
        "is_active": active_session is not None,
        "session": active_session
    }

# ==================== SENSOR ENDPOINTS ====================

@app.post("/api/devices/{device_id}/sensors")
async def add_sensor_reading(device_id: str, req: SensorDataRequest, request: Request):
    """Add sensor reading (called by ESP32 or for testing)"""
    user_id = await get_current_user(request)
    
    device = await db.devices.find_one({"device_id": device_id, "user_id": user_id}, {"_id": 0})
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    
    reading_id = f"reading_{uuid.uuid4().hex[:12]}"
    reading_doc = {
        "reading_id": reading_id,
        "device_id": device_id,
        "temperature": req.temperature,
        "humidity": req.humidity,
        "soil_moisture": req.soil_moisture,
        "timestamp": datetime.now(timezone.utc)
    }
    await db.sensor_readings.insert_one(reading_doc)
    reading_doc.pop("_id")
    
    # Update device last_seen and status
    await db.devices.update_one(
        {"device_id": device_id},
        {"$set": {
            "status": "online",
            "last_seen": datetime.now(timezone.utc)
        }}
    )
    
    # Check alerts
    await check_alerts(device_id, req.temperature, req.humidity)
    
    return reading_doc

@app.get("/api/devices/{device_id}/sensors/current")
async def get_current_sensors(device_id: str, request: Request):
    """Get latest sensor reading"""
    user_id = await get_current_user(request)
    
    device = await db.devices.find_one({"device_id": device_id, "user_id": user_id}, {"_id": 0})
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    
    reading = await db.sensor_readings.find_one(
        {"device_id": device_id},
        {"_id": 0},
        sort=[("timestamp", -1)]
    )
    
    return reading or {"message": "No readings yet"}

@app.get("/api/devices/{device_id}/sensors/history")
async def get_sensor_history(device_id: str, hours: int = 24, request: Request = None):
    """Get sensor history"""
    user_id = await get_current_user(request)
    
    device = await db.devices.find_one({"device_id": device_id, "user_id": user_id}, {"_id": 0})
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    
    since = datetime.now(timezone.utc) - timedelta(hours=hours)
    readings = await db.sensor_readings.find(
        {"device_id": device_id, "timestamp": {"$gte": since}},
        {"_id": 0},
        sort=[("timestamp", 1)]
    ).to_list(1000)
    
    return readings

# ==================== IRRIGATION HISTORY ====================

@app.get("/api/devices/{device_id}/irrigation-history")
async def get_irrigation_history(device_id: str, limit: int = 50, request: Request = None):
    """Get irrigation history"""
    user_id = await get_current_user(request)
    
    device = await db.devices.find_one({"device_id": device_id, "user_id": user_id}, {"_id": 0})
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    
    sessions = await db.irrigation_sessions.find(
        {"device_id": device_id},
        {"_id": 0},
        sort=[("start_time", -1)]
    ).limit(limit).to_list(limit)
    
    return sessions

# ==================== ALERTS ENDPOINTS ====================

@app.get("/api/alerts")
async def get_alerts(request: Request):
    """Get all alerts for current user"""
    user_id = await get_current_user(request)
    alerts = await db.alerts.find({"user_id": user_id}, {"_id": 0}).to_list(100)
    return alerts

@app.post("/api/alerts")
async def create_alert(req: AlertCreateRequest, request: Request):
    """Create new alert"""
    user_id = await get_current_user(request)
    
    # Verify device belongs to user
    device = await db.devices.find_one({"device_id": req.device_id, "user_id": user_id}, {"_id": 0})
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    
    alert_id = f"alert_{uuid.uuid4().hex[:12]}"
    alert_doc = {
        "alert_id": alert_id,
        "user_id": user_id,
        "device_id": req.device_id,
        "alert_type": req.alert_type,
        "condition": req.condition,
        "enabled": True,
        "last_triggered": None,
        "created_at": datetime.now(timezone.utc)
    }
    await db.alerts.insert_one(alert_doc)
    alert_doc.pop("_id")
    return alert_doc

@app.put("/api/alerts/{alert_id}")
async def update_alert(alert_id: str, req: AlertUpdateRequest, request: Request):
    """Update alert"""
    user_id = await get_current_user(request)
    
    update_data = {k: v for k, v in req.model_dump().items() if v is not None}
    if not update_data:
        raise HTTPException(status_code=400, detail="No data to update")
    
    result = await db.alerts.update_one(
        {"alert_id": alert_id, "user_id": user_id},
        {"$set": update_data}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Alert not found")
    
    alert = await db.alerts.find_one({"alert_id": alert_id}, {"_id": 0})
    return alert

@app.delete("/api/alerts/{alert_id}")
async def delete_alert(alert_id: str, request: Request):
    """Delete alert"""
    user_id = await get_current_user(request)
    result = await db.alerts.delete_one({"alert_id": alert_id, "user_id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"message": "Alert deleted"}

# ==================== NOTIFICATION SETTINGS ====================

@app.get("/api/settings/notifications")
async def get_notification_settings(request: Request):
    """Get notification settings"""
    user_id = await get_current_user(request)
    settings = await db.notification_settings.find_one({"user_id": user_id}, {"_id": 0})
    
    if not settings:
        # Create default settings
        settings = {
            "user_id": user_id,
            "push_enabled": True,
            "email_enabled": False,
            "alert_types": ["all"]
        }
        await db.notification_settings.insert_one(settings)
        settings.pop("_id", None)
    
    return settings

@app.put("/api/settings/notifications")
async def update_notification_settings(req: NotificationUpdateRequest, request: Request):
    """Update notification settings"""
    user_id = await get_current_user(request)
    
    # Get current settings or create default
    current_settings = await db.notification_settings.find_one({"user_id": user_id}, {"_id": 0})
    if not current_settings:
        current_settings = {
            "user_id": user_id,
            "push_enabled": True,
            "email_enabled": False,
            "alert_types": ["all"]
        }
    
    # Update with new values
    update_data = {}
    if req.push_enabled is not None:
        update_data["push_enabled"] = req.push_enabled
    if req.email_enabled is not None:
        update_data["email_enabled"] = req.email_enabled
    if req.alert_types is not None:
        update_data["alert_types"] = req.alert_types
    
    if update_data:
        await db.notification_settings.update_one(
            {"user_id": user_id},
            {"$set": update_data},
            upsert=True
        )
        current_settings.update(update_data)
    
    return current_settings

# ==================== HELPER FUNCTIONS ====================

async def check_alerts(device_id: str, temperature: float, humidity: float):
    """Check if any alerts should be triggered"""
    alerts = await db.alerts.find(
        {"device_id": device_id, "enabled": True},
        {"_id": 0}
    ).to_list(100)
    
    for alert in alerts:
        triggered = False
        
        if alert["alert_type"] == "temperature":
            condition = alert["condition"]
            if "min" in condition and temperature < condition["min"]:
                triggered = True
            if "max" in condition and temperature > condition["max"]:
                triggered = True
        
        elif alert["alert_type"] == "humidity":
            condition = alert["condition"]
            if "min" in condition and humidity < condition["min"]:
                triggered = True
            if "max" in condition and humidity > condition["max"]:
                triggered = True
        
        if triggered:
            await db.alerts.update_one(
                {"alert_id": alert["alert_id"]},
                {"$set": {"last_triggered": datetime.now(timezone.utc)}}
            )
            # In production, send push notification here

# ==================== HEALTH CHECK ====================

@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "irrigation-api"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
