# LPUNavix — Project Documentation

**Interactive Campus Navigation, Live Shuttle Tracking & AI Campus Assistant**  
**Target Campus:** Lovely Professional University (LPU), Phagwara | **Codebase:** `main` (commit `535807d`)

---

## Page 1

### 1. Project Overview
**LPUNavix** is a web-based campus navigation platform for Lovely Professional University (LPU). It brings together an interactive 3D campus map, walking and shuttle route finding, live campus shuttle ("kart") tracking, an admin road-closure tool, and an AI Campus Assistant powered by Google Gemini.

### 2. Problem Statement & Objectives
**Problem:** Large university campuses have many numbered blocks, indoor building connections (such as the Central Library sharing floors 0–5 below Block 37), hostels, and pedestrian-only paths that standard map apps do not show accurately. Students and visitors also struggle to find faculty cabins, live campus shuttles, and temporary road closures.

**Objectives:**
* **Accurate Campus Map:** Display campus buildings, roads, walkways, and zoom-based clusters cleanly.
* **Mode-Specific Directions:** Separate shortest-path routing for walking and campus shuttles with multi-stop support.
* **Live Tracking & Closures:** Show real-time shuttle locations and let admins block closed paths with automatic rerouting.
* **Reliable AI Guide:** Answer campus questions strictly from verified campus records without inventing places.

### 3. Technology Stack

| Area | Technologies Used |
| :--- | :--- |
| **Frontend & Map** | HTML5, CSS3, Vanilla JavaScript, MapLibre GL JS (v5.6.2), GeoJSON, Martinez Polygon Clipping |
| **Backend Server** | Python 3.13, FastAPI, Uvicorn, Pydantic, GZip compression & smart HTTP caching |
| **AI & Search** | Google Gemini API (`gemini-3.6-flash` with fallback), `gemini-embedding-001` (3,072 dimensions), NumPy |
| **Security & Storage** | PBKDF2 password hashing, HMAC session tokens, IP rate limiting, JSON & audit log files |
| **Hosting & Testing** | Render deployment config (`render.yaml`), Node.js UI tests, Python `pytest` / `unittest` |

### 4. System Architecture & Workflow

```mermaid
flowchart LR
    A["1. Browser / Mobile UI (MapLibre 3D, A* Routing, Chat, Karts, Admin)"] <--> B["2. FastAPI Backend (AI Stream, Kart GPS, Closures, Auth)"]
    B <--> C["3. Data & Gemini AI (js/data.js, GeoJSON, Vector Index, Gemini LLM)"]
```

* **Shared Campus Data:** All 114 campus records (blocks, offices, hostels, faculty, and indoor connections) live in `js/data.js` and sync to GeoJSON maps and the Python backend.
* **Client-Side Routing:** The browser builds a road and footpath network from GeoJSON files and runs A* search on the device, skipping any closed paths.
* **AI Assistant Flow:** Questions stream to FastAPI, match exact records (or 3,072-dim vector search), and stream grounded Gemini replies with interactive map cards.

### 5. Key Modules

| Module | Purpose |
| :--- | :--- |
| **Map & Routing** (`js/map.js`, `js/directions.js`) | Renders 3D satellite/street map, zoom-level clusters, A* walking/kart routes, and up to 3 stops. |
| **UI, Shuttles & Admin** (`js/ui.js`, `js/karts.js`, `js/admin_blocks.js`) | Manages search, location cards, share links, smoothed shuttle markers, and road closure plotting. |
| **Backend & Security** (`api/main.py`, `api/auth.py`, `api/blocks.py`) | Serves the web app, collects live shuttle GPS data, secures admin login, and stores road closures. |
| **AI & Search Engine** (`api/agent.py`, `api/data_loader.py`, `api/vector_store.py`, `api/gemini_client.py`) | Loads campus records safely, runs exact and vector search, streams Gemini answers with model failover, and provides offline fallback. |
| **Data & Utility Scripts** (`js/data.js`, `geoJson/`, `scripts/`) | Stores 114 verified campus entries, 6 GIS map layers, and helper scripts for GeoJSON sync, footpath polygons, and admin setup. |

---

<div style="page-break-after: always;"></div>

## Page 2

### 6. Implemented Features (Completed)
* **Interactive 3D Map:** MapLibre GL map with Satellite, Street, and CARTO views, Light/Dark modes, 3D tilt/rotation, compass reset, GPS user tracking, and zoom-based clustering to prevent overlapping labels.
* **Walking & Kart Directions:** Separate A* routing for walking and campus karts with up to 3 stops, animated paths, ETA bar, shareable location links, and browser/mobile back-button support.
* **Live Shuttle Tracking:** Ingests driver GPS updates, smooths out GPS drift, and glides shuttle icons on the map every 3.5 seconds.
* **Admin Road Closures:** Protected admin login to block/unblock roads or footpaths with expiry timers, alert banners, and automatic route recalculation.
* **AI Campus Assistant:** Streams grounded answers for 13 blocks, 16 hostels/studios, 13 HODs, 44 staff/faculty, and 11 indoor corridors with clickable map cards and follow-up suggestions.

### 7. Development Progress

| Feature Area | Status | Current State |
| :--- | :--- | :--- |
| Interactive Map & Clustering | **Completed** | MapLibre GL map, 6 GeoJSON layers, collision solver, and themes live. |
| Walking & Kart A* Routing | **Completed** | Mode-aware routing, 3 intermediate stops, animated path, and ETA bar live. |
| Live Kart GPS Tracking | **Completed** | GPS API ingestion and smoothed live map markers operational. |
| Admin Portal & Closures | **Completed** | Admin login, closure plotting, audit logs, and smart rerouting live. |
| AI Assistant & Vector RAG | **Completed** | Streaming Gemini agent, 3,072-dim search, card tool, and offline fallback live. |
| Saved Places, Filters & Widgets | **Ongoing** | Buttons and panels exist in HTML; JS filtering/persistence logic incomplete. |
| AI Cleanup & Test Mocks | **Ongoing** | Fixing minor fallback text, merging legacy chat route, and mocking API tests. |
| DB, WebSockets & Expansion | **Future** | Planned move beyond JSON/in-memory stores, polling, and 13-block scope. |

### 8. Currently Ongoing Features (Observed in Codebase)
* **Saved Places:** Sidebar has a "Saved" button (`index.html`), while the Saved Places drawer and bookmark logic in `js/ui.js` are not built yet.
* **Advanced Filters:** Filter panel collects Category, Type, Distance, and Open Now, but `applySearchFilters()` currently applies only Category.
* **Static Placeholders:** Weather widget ("28°C"), "View All Stops" button, route tuning button, and "Voice Guidance" label await live APIs and speech output.
* **AI Cleanup & Tests:** `api/agent.py` has an outdated "Block 28 (Room 209)" health-card fallback (vs. `js/data.js`); legacy `/api/chat` remains alongside `/api/agent/chat`; some Python tests still call live Gemini APIs.

### 9. Challenges & Solutions

| Challenge | Solution Implemented |
| :--- | :--- |
| Slow mobile map & large JS files | Switched to WebGL MapLibre GL, GeoJSON layers, GZip compression, and ETag caching. |
| Routing shortcuts & path gaps | Connected only road endpoints (<=8.5 m) to preserve curves and bridged small gaps (<50 m). |
| Cluttered labels in dense zones | Added 3-level zoom clustering and automatic collision detection to hide overlapping text. |
| AI hallucinations, timeouts & SSL | Locked replies to `js/data.js`, added model fallbacks, fast timeouts, SSL retry, and offline replies. |
| Parked shuttle GPS jitter | Applied EMA smoothing, a ~3 m deadband filter, and smooth animated transitions. |

### 10. Future Scope & Verification
* **Complete Ongoing UI:** Finish Saved Places, full multi-filter search, shuttle stop timetables, live weather, and voice navigation; fix the health-card fallback in `api/agent.py` and retire legacy `/api/chat`.
* **Production Upgrade:** Move shuttle/session state and JSON files to PostgreSQL/PostGIS and Redis, switch polling to WebSockets, and enforce HTTPS secure cookies.
* **Campus Expansion & CI:** Map all remaining LPU blocks beyond the current 13 blocks, add floor-level indoor routing, and mock Gemini in all tests for offline CI/CD.

> **Verification Status:** All 4 Node.js tests (`test_marker_clustering.js`, `test_navigation_flow.js`, `test_restyle_directions.js`, `test_stop_routing_flow.js`) and `python tests/verify_all.py` passed on this codebase. Live-API `pytest` suites require Gemini network access.
