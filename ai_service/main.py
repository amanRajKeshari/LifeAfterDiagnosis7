import math
import random
import numpy as np
import pandas as pd
from datetime import datetime, timezone, timedelta
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import uvicorn
import warnings

warnings.filterwarnings("ignore")

app = FastAPI(title="BloodBridge AI Matcher")

# --- INITIALIZATION AND TRAINING ---
# We configure the model on boot so it's ready for instant inference.

COMPATIBILITY = {
    "A+":  ["A+", "A-", "O+", "O-"],
    "A-":  ["A-", "O-"],
    "B+":  ["B+", "B-", "O+", "O-"],
    "B-":  ["B-", "O-"],
    "AB+": ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
    "AB-": ["A-", "B-", "AB-", "O-"],
    "O+":  ["O+", "O-"],
    "O-":  ["O-"],
}

BLOOD_GROUPS   = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
DONATION_TYPES = ["Whole Blood", "Platelets", "Plasma", "Red Cells"]

CITIES = {
    "Mumbai":    (19.0760, 72.8777),
    "Delhi":     (28.6139, 77.2090),
    "Bangalore": (12.9716, 77.5946),
    "Chennai":   (13.0827, 80.2707),
    "Kolkata":   (22.5726, 88.3639),
    "Hyderabad": (17.3850, 78.4867),
    "Pune":      (18.5204, 73.8567),
    "Ahmedabad": (23.0225, 72.5714),
    "Ludhiana":  (30.9010, 75.8573),
    "Chandigarh":(30.7333, 76.7794),
}

def haversine(lat1, lng1, lat2, lng2):
    R = 6371
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lng / 2) ** 2
    )
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

def compatibility_score(donor_group, recipient_group):
    if donor_group == recipient_group: return 1.0
    if donor_group in COMPATIBILITY.get(recipient_group, []): return 0.7
    return 0.0

def days_since(date_str):
    if not date_str: return 999
    last = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
    return (datetime.now(timezone.utc) - last).days

def extract_features(donor, request):
    blood = compatibility_score(donor.get("bloodGroup"), request.get("bloodGroup"))
    
    # Try fetching coordinates (handles both mongo formats and simple dicts)
    lat, lng = 0, 0
    if "location" in donor and "coordinates" in donor["location"]:
        lng, lat = donor["location"]["coordinates"]
    elif "lat" in donor and "lng" in donor:
        lat, lng = donor["lat"], donor["lng"]

    distance = haversine(request.get("req_lat", 0), request.get("req_lng", 0), lat, lng)
    distance_score = max(0.0, 1.0 - (distance / 50))
    
    days = days_since(donor.get("lastDonationDate"))
    eligible = min(days / 56, 1.0)
    
    type_match = 1.0 if request.get("donationType") in donor.get("donationTypes", []) else 0.0
    available  = 1.0 if donor.get("isAvailable") else 0.0
    
    total_donations = min(donor.get("totalDonations", 0) / 20, 1.0)
    age_score       = 1.0 if 25 <= donor.get("age", 30) <= 50 else 0.7
    
    return {
        "blood_compat":        blood,
        "distance_score":      distance_score,
        "distance_km":         distance,
        "eligibility":         eligible,
        "type_match":          type_match,
        "availability":        available,
        "total_donations":     total_donations,
        "age_score":           age_score,
        "days_since_donation": min(days, 365) / 365,
    }

WEIGHTS = {
    "blood_compat":   0.35,
    "distance_score": 0.30,
    "eligibility":    0.15,
    "type_match":     0.10,
    "availability":   0.10,
}

def rule_based_score(features):
    return sum(features[k] * v for k, v in WEIGHTS.items() if k in features)

FEATURE_COLS = [
    "blood_compat", "distance_score", "eligibility",
    "type_match", "availability", "total_donations",
    "age_score", "days_since_donation"
]

model = None
scaler = None

# --- FASTAPI ENDPOINTS ---

class MatchRequest(BaseModel):
    request: dict
    donors: List[dict]
    limit: int = 5

@app.on_event("startup")
def startup_event():
    global model, scaler
    print("Initializing AI Matching Engine...")
    
    # Generate Training Dataset matching user's exact specification
    def generate_donor(donor_id):
        city = random.choice(list(CITIES.keys()))
        lat, lng = CITIES[city]
        lat += random.uniform(-0.3, 0.3)
        lng += random.uniform(-0.3, 0.3)
        last_donation = None
        if random.random() > 0.4:
            days_ago = random.randint(1, 180)
            last_donation = (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()
        return {
            "_id": f"donor_{donor_id}",
            "bloodGroup": random.choice(BLOOD_GROUPS),
            "donationTypes": random.sample(DONATION_TYPES, random.randint(1, 3)),
            "lastDonationDate": last_donation,
            "isAvailable": random.random() > 0.25,
            "totalDonations": random.randint(0, 20),
            "age": random.randint(18, 60),
            "lat": lat, "lng": lng, "city": city,
        }

    def generate_req():
        city = random.choice(list(CITIES.keys()))
        lat, lng = CITIES[city]
        return {
            "bloodGroup": random.choice(BLOOD_GROUPS),
            "donationType": random.choice(DONATION_TYPES),
            "req_lat": lat + random.uniform(-0.1, 0.1),
            "req_lng": lng + random.uniform(-0.1, 0.1),
        }

    donors_data = [generate_donor(i) for i in range(500)]
    requests_data = [generate_req() for _ in range(200)]
    
    rows = []
    for req in requests_data:
        for d in donors_data:
            if not d.get("isAvailable"): continue
            feats = extract_features(d, req)
            sc = rule_based_score(feats)
            label = 1 if sc > 0.6 else 0
            rows.append({**feats, "label": label})
            
    df = pd.DataFrame(rows)
    X = df[FEATURE_COLS].values
    y = df["label"].values
    
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    
    model = LogisticRegression(max_iter=1000)
    model.fit(X_train_s, y_train)
    print("✅ Logistic Regression Model Trained and Scaled")


@app.post("/match")
def predict_best_donors(data: MatchRequest):
    candidates = []
    
    for donor in data.donors:
        # Strict fallback skips
        if not donor.get("isAvailable"): continue
        if "location" not in donor or "coordinates" not in donor["location"]: continue
        if len(donor["location"]["coordinates"]) < 2: continue
        
        feats = extract_features(donor, data.request)
        feat_vec = np.array([[feats[f] for f in FEATURE_COLS]])
        
        feat_vec_s = scaler.transform(feat_vec)
        prob = model.predict_proba(feat_vec_s)[0][1]
        
        dist_score = max(0.0, 1.0 - (feats["distance_km"] / 50))
        final_score = (prob * 0.60) + (dist_score * 0.40)
        
        candidates.append({
            "donorId": donor.get("_id"),
            "name": donor.get("name"),
            "email": donor.get("email"),
            "phone": donor.get("phone"),
            "bloodGroup": donor.get("bloodGroup"),
            "distanceKm": round(feats["distance_km"], 1),
            "mlScore": round(prob, 4),
            "mlPercent": round(prob * 100, 1),
            "finalPercent": round(final_score * 100, 1),
            "eligible": feats["eligibility"] >= 1.0,
            "typeMatch": bool(feats["type_match"]),
            "fcmToken": donor.get("fcmToken", None)
        })
        
    # Sort strictly by combining ML logic and proximity ranking
    candidates.sort(key=lambda x: x["finalPercent"], reverse=True)
    return {"matches": candidates[:data.limit]}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
