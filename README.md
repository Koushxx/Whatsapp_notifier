# 🚗 Auto WhatsApp Arrival Notifier

> A mobile-friendly web app that **automatically sends a WhatsApp message** to your friend when you come within a configurable radius of their home — powered by GPS, Google Maps, and Twilio.

---

## Table of Contents

1. [System Architecture](#1-system-architecture)
2. [API Setup Instructions](#2-api-setup-instructions)
3. [Folder Structure](#3-folder-structure)
4. [Backend Code Explained](#4-backend-code-explained)
5. [Frontend Code Explained](#5-frontend-code-explained)
6. [Local Development](#6-local-development)
7. [Deployment Guide](#7-deployment-guide)
8. [Testing Guide](#8-testing-guide)
9. [Future Improvements](#9-future-improvements)

---

## 1. System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      USER'S PHONE BROWSER                   │
│                                                             │
│  ┌─────────────┐   ┌─────────────┐   ┌──────────────────┐  │
│  │ index.html  │   │  style.css  │   │     app.js       │  │
│  │  (UI shell) │   │ (mobile UI) │   │ • watchPosition  │  │
│  └─────────────┘   └─────────────┘   │ • Google Maps    │  │
│                                      │ • fetch → API    │  │
│                                      └────────┬─────────┘  │
│                                               │ POST /api/  │
│                                               │ location/   │
│                                               │ update      │
└───────────────────────────────────────────────┼─────────────┘
                                                │  HTTPS
                                                ▼
┌─────────────────────────────────────────────────────────────┐
│                     BACKEND  (Node / Express)               │
│                     Hosted on Render / Railway              │
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐ │
│  │  server.js   │  │ tripManager  │  │  geofence.js      │ │
│  │  (Express    │  │ (trip state  │  │  (Haversine       │ │
│  │   + routes)  │──│  + MongoDB)  │──│   distance calc)  │ │
│  └──────────────┘  └──────────────┘  └───────────────────┘ │
│         │                                     │             │
│         │           distance < radius?        │             │
│         │                YES ──────────►      │             │
│         ▼                                     ▼             │
│  ┌────────────────────────────────────────────────────────┐ │
│  │              messageService.js                         │ │
│  │              Twilio SDK → WhatsApp API                 │ │
│  └───────────────────────┬────────────────────────────────┘ │
└──────────────────────────┼──────────────────────────────────┘
                           │
                           ▼
                ┌─────────────────────┐
                │   TWILIO CLOUD      │
                │   WhatsApp Message  │──────►  📱 Friend's Phone
                └─────────────────────┘

       ┌─────────────────────┐
       │   MongoDB Atlas     │  ← Stores trips, settings, history
       │   (optional)        │
       └─────────────────────┘
```

### Data Flow (step by step)

| Step | Action |
|------|--------|
| 1 | User opens app on phone browser, presses **Start Trip** |
| 2 | Browser calls `navigator.geolocation.watchPosition()` for live GPS |
| 3 | Every **10 seconds**, frontend POSTs `{ lat, lng }` to backend |
| 4 | Backend runs **Haversine formula** to compute distance to friend's home |
| 5 | If distance ≤ radius AND message not yet sent → **Twilio WhatsApp API** fires |
| 6 | Friend receives: *"Hey, I'm near your home. Please be ready. 🚗"* |
| 7 | Trip is marked `messageSent = true` to prevent duplicates |
| 8 | User presses **Stop Trip** when done |

---

## 2. API Setup Instructions

### 2.1 Google Maps API Key

1. Go to [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project (or select an existing one).
3. Navigate to **APIs & Services → Library**.
4. Enable **Maps JavaScript API**.
5. Go to **APIs & Services → Credentials**.
6. Click **Create Credentials → API Key**.
7. Copy the key — this is your `GOOGLE_MAPS_API_KEY`.
8. **(Recommended)** Restrict the key:
   - **Application restrictions** → HTTP referrers → add your Vercel domain.
   - **API restrictions** → Restrict to "Maps JavaScript API".

### 2.2 Twilio WhatsApp Sandbox

1. Sign up at [twilio.com](https://www.twilio.com/try-twilio).
2. Go to **Console → Messaging → Try it Out → Send a WhatsApp message**.
3. Follow instructions to join the sandbox:
   - Send a specific code (e.g. `join <word>-<word>`) from your friend's phone to the Twilio sandbox number.
4. Note down:
   | Variable | Where to find it |
   |----------|-----------------|
   | `TWILIO_ACCOUNT_SID` | Console Dashboard → Account SID |
   | `TWILIO_AUTH_TOKEN` | Console Dashboard → Auth Token (click to reveal) |
   | `TWILIO_WHATSAPP_NUMBER` | Sandbox Settings → e.g. `whatsapp:+14155238886` |
5. For **production**, apply for a Twilio WhatsApp Business Profile and get a dedicated number.

### 2.3 MongoDB Atlas (optional but recommended)

1. Go to [mongodb.com/atlas](https://www.mongodb.com/atlas).
2. Create a free M0 cluster.
3. Create a database user with password.
4. Whitelist `0.0.0.0/0` for access from Render.
5. Click **Connect → Connect your application** → copy the connection string.
6. Replace `<password>` and set `MONGODB_URI` in your `.env`.

---

## 3. Folder Structure

```
auto-whatsapp-arrival-notifier/
│
├── .gitignore
├── render.yaml              # Render deployment blueprint
├── vercel.json              # Vercel static frontend config
├── README.md
│
├── backend/
│   ├── .env.example         # Template for environment variables
│   ├── package.json
│   ├── src/
│   │   ├── server.js        # Express entry point
│   │   ├── models/
│   │   │   ├── Trip.js      # Mongoose schema for trips
│   │   │   └── Settings.js  # Mongoose schema for user settings
│   │   ├── routes/
│   │   │   ├── tripRoutes.js      # /api/trip/*
│   │   │   ├── locationRoutes.js  # /api/location/update
│   │   │   └── settingsRoutes.js  # /api/settings
│   │   └── services/
│   │       ├── geofence.js        # Haversine + geofence logic
│   │       ├── messageService.js  # Twilio WhatsApp wrapper
│   │       └── tripManager.js     # Trip state (MongoDB + memory)
│   └── tests/
│       └── geofence.test.js       # Jest unit tests
│
└── frontend/
    ├── index.html           # App shell
    ├── style.css            # Mobile-first styles
    ├── config.js            # API keys & settings
    └── app.js               # Main client-side logic
```

---

## 4. Backend Code Explained

### `server.js`
The Express application entry-point. Loads environment variables, connects to MongoDB (or runs without it), mounts security middleware (Helmet, CORS, rate-limiting, Morgan logger), and registers three route groups: trips, location updates, and settings.

### `services/geofence.js`
A **pure utility module** with zero side-effects:
- `haversineDistance(lat1, lng1, lat2, lng2)` — returns great-circle distance in km.
- `checkGeofence(current, target, radiusKm)` — returns `{ inside: boolean, distanceKm: number }`.

### `services/messageService.js`
Thin wrapper around the Twilio SDK:
- Lazy-initialises the Twilio client (won't crash at boot if keys are missing).
- `sendWhatsAppMessage(to, body)` — sends any message.
- `sendArrivalNotification(recipient, customMsg?)` — convenience function with the default arrival text.

### `services/tripManager.js`
Manages trip lifecycle with a **dual backend**: MongoDB when available, in-memory object when not. Functions: `startTrip`, `getActiveTrip`, `updateLocation`, `markMessageSent`, `endTrip`, `getTripHistory`.

### `routes/locationRoutes.js`
The heart of the system — receives `{ lat, lng }` from the frontend, runs the geofence check, and triggers the WhatsApp message if conditions are met. Returns distance and message status to the frontend.

### `routes/tripRoutes.js`
CRUD endpoints for trips: start, end, status, history.

### `routes/settingsRoutes.js`
GET/PUT for user settings (friend's location, radius, phone number, custom message). Falls back to environment variable defaults.

### `models/Trip.js` & `models/Settings.js`
Mongoose schemas that define the MongoDB document structure.

---

## 5. Frontend Code Explained

### `index.html`
Semantic HTML5 shell with:
- A sticky header with settings gear icon
- A status bar with animated indicator dot
- A full-width Google Maps container
- An info panel (distance, radius, message status)
- Start / Stop trip buttons
- A bottom-sheet settings modal
- A toast notification element

### `style.css`
Mobile-first responsive design using CSS custom properties. WhatsApp-inspired green colour palette. Includes animations for the pulsing status dot and slide-up modal.

### `config.js`
Single source of truth for frontend configuration: backend URL, Google Maps API key, update interval, default zoom.

### `app.js`
~300 lines of vanilla JavaScript handling:
1. **Google Maps loading** — dynamically injects the Maps script tag.
2. **Map initialisation** — markers (blue dot for you, red pin for friend), geofence circle, polyline trail.
3. **Geolocation** — `watchPosition` with high accuracy for continuous GPS.
4. **Backend communication** — `fetch`-based API client sending location every 10 seconds.
5. **Trip lifecycle** — start/stop state management, UI toggling.
6. **Settings modal** — reads/writes settings to the backend.
7. **Toast notifications** — non-blocking feedback messages.

---

## 6. Local Development

### Prerequisites
- Node.js ≥ 18
- A modern browser (Chrome/Edge recommended for GPS simulation)
- (Optional) MongoDB running locally or Atlas connection string

### Steps

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/auto-whatsapp-arrival-notifier.git
cd auto-whatsapp-arrival-notifier

# 2. Set up the backend
cd backend
cp .env.example .env
# Edit .env with your real Twilio keys, MongoDB URI, coordinates
npm install
npm run dev          # starts with nodemon on port 3000

# 3. Serve the frontend
cd ../frontend
# Option A: VS Code Live Server extension (right-click index.html → Open with Live Server)
# Option B: npx serve .
# Option C: python -m http.server 5500
```

> **Important:** Update `CONFIG.API_BASE` in `frontend/config.js` to match your backend URL (default `http://localhost:3000`).

---

## 7. Deployment Guide

### 7.1 Create a GitHub Repository

```bash
cd auto-whatsapp-arrival-notifier
git init
git add .
git commit -m "Initial commit: Auto WhatsApp Arrival Notifier"
git branch -M main
git remote add origin https://github.com/<your-username>/auto-whatsapp-arrival-notifier.git
git push -u origin main
```

### 7.2 Deploy Backend to Render

1. Go to [render.com](https://render.com) → **New → Web Service**.
2. Connect your GitHub repo.
3. Set:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
4. Add **Environment Variables** in the Render dashboard:

   | Key | Value |
   |-----|-------|
   | `NODE_ENV` | `production` |
   | `MONGODB_URI` | your Atlas connection string |
   | `TWILIO_ACCOUNT_SID` | `ACXXX...` |
   | `TWILIO_AUTH_TOKEN` | your token |
   | `TWILIO_WHATSAPP_NUMBER` | `whatsapp:+14155238886` |
   | `FRIEND_WHATSAPP_NUMBER` | `whatsapp:+91...` |
   | `FRIEND_HOME_LAT` | e.g. `28.6139` |
   | `FRIEND_HOME_LNG` | e.g. `77.2090` |
   | `DEFAULT_RADIUS_KM` | `1` |
   | `FRONTEND_URL` | your Vercel URL |

5. Deploy. Note the Render URL (e.g. `https://arrival-notifier-api.onrender.com`).

### 7.3 Deploy Frontend to Vercel

1. Go to [vercel.com](https://vercel.com) → **New Project**.
2. Import the same GitHub repo.
3. Set **Root Directory** to `.` (the `vercel.json` handles routing).
4. **Before deploying**, update `frontend/config.js`:
   ```js
   API_BASE: "https://arrival-notifier-api.onrender.com"
   ```
5. Also update `GOOGLE_MAPS_API_KEY` with your real key.
6. Deploy. Vercel will give you a URL like `https://arrival-notifier.vercel.app`.
7. Go back to Render and update `FRONTEND_URL` to this Vercel URL.

### 7.4 Set Environment Variables Summary

| Where | Variable | Purpose |
|-------|----------|---------|
| Render | `TWILIO_ACCOUNT_SID` | Twilio authentication |
| Render | `TWILIO_AUTH_TOKEN` | Twilio authentication |
| Render | `TWILIO_WHATSAPP_NUMBER` | Sender number |
| Render | `FRIEND_WHATSAPP_NUMBER` | Recipient number |
| Render | `MONGODB_URI` | Database connection |
| Render | `FRONTEND_URL` | CORS whitelist |
| Frontend | `GOOGLE_MAPS_API_KEY` | Maps display |
| Frontend | `API_BASE` | Backend URL |

---

## 8. Testing Guide

### 8.1 Unit Tests (Geofence Logic)

```bash
cd backend
npm test
```

This runs Jest tests that verify the Haversine formula and geofence boundary logic.

### 8.2 Test with Real Phone GPS

1. Open the Vercel URL on your phone.
2. Allow location permissions.
3. Press **Start Trip**.
4. Drive towards the configured friend's location.
5. Watch the distance count down in real-time.
6. When you enter the radius, the WhatsApp message fires.

### 8.3 Test with Simulated GPS (Chrome DevTools)

1. Open `chrome://inspect` or press `F12`.
2. Go to **Sensors** tab (triple-dot menu → More tools → Sensors).
3. Under **Location**, choose a preset or enter custom coordinates.
4. Gradually change lat/lng to simulate movement towards the friend's home.
5. The app will treat these as real GPS readings.

### 8.4 Test the Twilio Sandbox

```bash
# Quick test from terminal:
curl -X POST "https://api.twilio.com/2010-04-01/Accounts/YOUR_SID/Messages.json" \
  -u "YOUR_SID:YOUR_AUTH_TOKEN" \
  -d "From=whatsapp:+14155238886" \
  -d "To=whatsapp:+91XXXXXXXXXX" \
  -d "Body=Test message from Arrival Notifier"
```

### 8.5 Test the Backend Manually

```bash
# Start a trip
curl -X POST http://localhost:3000/api/trip/start \
  -H "Content-Type: application/json" \
  -d '{"radiusKm":1, "friendLat":28.6139, "friendLng":77.209, "friendNumber":"whatsapp:+919876543210"}'

# Send a location update (far away)
curl -X POST http://localhost:3000/api/location/update \
  -H "Content-Type: application/json" \
  -d '{"lat":28.7041, "lng":77.1025}'

# Send a location update (inside radius — triggers message!)
curl -X POST http://localhost:3000/api/location/update \
  -H "Content-Type: application/json" \
  -d '{"lat":28.6140, "lng":77.2091}'

# Check trip status
curl http://localhost:3000/api/trip/status

# End the trip
curl -X POST http://localhost:3000/api/trip/end
```

---

## 9. Future Improvements

| Feature | Description |
|---------|-------------|
| **ETA Prediction** | Integrate Google Distance Matrix API to show "arriving in X minutes" |
| **Leave-Home Notification** | Detect when you leave your home geofence and send "I've left, be ready in ~N minutes" |
| **Adjustable Radius** | Already supported via the Settings modal — could add a map-drawn circle |
| **Multiple Contacts** | Support an array of friends with different destinations |
| **Auto Trip Start** | Use the Geolocation API to detect when you leave your home without pressing Start |
| **Trip History Dashboard** | A `/history` page showing past trips on a calendar |
| **Push Notifications** | Use the Web Push API so your friend gets a browser notification even without WhatsApp |
| **Offline Support** | Service Worker for offline caching — queue messages until connectivity returns |
| **Battery Optimisation** | Reduce GPS poll frequency when far from destination, increase when close |
| **Authentication** | Add login so only you can control the app (OAuth / magic link) |

---

## License

MIT — use it, modify it, share it.
