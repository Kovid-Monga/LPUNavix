# LPUNavix — Project Documentation

**Interactive Campus Navigation, Live Shuttle Tracking & AI Campus Assistant**  
**Target Campus:** Lovely Professional University (LPU), Phagwara | **Author:** Kovid Monga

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
| **Backend Server** | Python 3, FastAPI, Uvicorn, Pydantic, `StreamingSafeGZipMiddleware` (SSE-safe GZip) & smart HTTP caching |
| **AI & Search** | Google Gemini API (`gemini-3.5-flash-lite` primary; `gemini-flash-lite-latest` & `gemini-3.8-flash` fallbacks), `gemini-embedding-001` (3,072 dimensions), NumPy |
| **Security & Storage** | PBKDF2 password hashing, HMAC session tokens, IP rate limiting, JSON & audit log files |
| **Hosting & Testing** | Render deployment config (`render.yaml`), Node.js UI tests, Python `pytest` / `unittest` |

### 4. System Architecture & Workflow

```mermaid
flowchart LR
    A["1. Browser / Mobile UI (MapLibre 3D, A* Routing, Chat, Karts, Admin)"] <--> B["2. FastAPI Backend (AI Stream, Kart GPS, Closures, Auth)"]
    B <--> C["3. Data & Gemini AI (js/data.js, GeoJSON, Vector Index, Gemini LLM)"]
```

* **Shared Campus Data:** 120 normalized campus records (blocks, food courts, offices, hostels, faculty, and indoor connections) live in `js/data.js` and sync to GeoJSON maps and the Python backend.
* **Client-Side Routing:** The browser builds a road and footpath network from GeoJSON files and runs A* search on the device, skipping any closed paths.
* **AI Assistant Flow:** Questions stream via SSE (`/api/agent/chat/stream`), pass through Tier-1 deterministic/GPS rules (or Tier-2 3,072-dim vector search + LLM query-rewrite for typos/Hinglish), and reveal smoothly word-by-word with deduplicated interactive map cards.

### 5. Key Modules

| Module | Purpose |
| :--- | :--- |
| **Map & Routing** (`js/map.js`, `js/directions.js`) | Renders 3D satellite/street map, zoom-level clusters, A* walking/kart routes, and up to 3 stops. |
| **UI, Shuttles & Admin** (`js/ui.js`, `js/karts.js`, `js/admin_blocks.js`) | Manages search, location cards, share links, smoothed shuttle markers, settings (`toggleMapView`), and interactive road closure management. |
| **Backend & Security** (`api/main.py`, `api/auth.py`, `api/blocks.py`) | Serves the web app, collects live shuttle GPS data, secures admin login, and persists road closures (`POST`/`PATCH`/`DELETE`). |
| **AI & Search Engine** (`api/agent.py`, `api/data_loader.py`, `api/vector_store.py`, `api/gemini_client.py`) | Runs hybrid RAG (Tier-1 rules + GPS boundary/nearest + Tier-2 vector search + query rewrite), streams Gemini replies with `.env`-driven failover, and provides offline Hinglish/English fallback. |
| **Data & Utility Scripts** (`js/data.js`, `geoJson/`, `scripts/`) | Stores verified campus entries, 6 GIS map layers, and helper scripts for GeoJSON sync, footpath polygons, and admin setup. |

---

<div style="page-break-after: always;"></div>

## Page 2

### 6. Implemented Features (Completed)
* **Interactive 3D Map:** MapLibre GL map with Satellite, Street, and CARTO views, Light/Dark modes, 3D tilt/rotation, compass reset, GPS user tracking, and zoom-based clustering to prevent overlapping labels.
* **Walking & Kart Directions:** Separate A* routing for walking and campus karts with up to 3 stops, animated paths, ETA bar, shareable location links, and browser/mobile back-button support.
* **Live Shuttle Tracking:** Ingests driver GPS updates, smooths out GPS drift, and glides shuttle icons on the map every 3.5 seconds.
* **Admin Road Closures:** Protected admin login to block/update (`PATCH`)/reopen roads or footpaths with expiry timers, auto-landmark naming (*"Footpath near ..."*), `📍 Locate` map focus, click-to-manage existing closures, alert banners, and automatic rerouting.
* **AI Campus Assistant:** Streams friendly, casual replies word-by-word via SSE for blocks, 5 food courts, tuck shops, hostels, HODs, faculty, and indoor corridors—with auto-GPS proximity (`"I am lost"`, `"nearest ..."`), campus-boundary Main Gate alerts, `"any other"` alternative follow-ups, typo/Hinglish query rewriting, and deduplicated map cards.

### 7. Development Progress

| Feature Area | Status | Current State |
| :--- | :--- | :--- |
| Interactive Map & Clustering | **Completed** | MapLibre GL map, 6 GeoJSON layers, collision solver, Switch Map View, and themes live. |
| Walking & Kart A* Routing | **Completed** | Mode-aware routing, 3 intermediate stops, animated path, and ETA bar live. |
| Live Kart GPS Tracking | **Completed** | GPS API ingestion and smoothed live map markers operational. |
| Admin Portal & Closures | **Completed** | Admin login, closure plotting, `PATCH` update/reopen, `📍 Locate`, audit logs, and rerouting live. |
| AI Assistant & Hybrid RAG | **Completed** | Smooth SSE streaming, GPS boundary/nearest, `"any other"` follow-ups, typo/Hinglish rewrite, 3,072-dim search, and offline fallback live. |
| Saved Places, Filters & Widgets | **Ongoing** | Buttons and panels exist in HTML; JS filtering/persistence logic incomplete. |
| Legacy Chat & Test Mocks | **Ongoing** | Merging legacy `/api/chat` route and mocking live-API `pytest` suites. |
| DB, WebSockets & Expansion | **Future** | Planned move to Redis/PostgreSQL, WebSockets, and full-campus block expansion. |

### 8. Currently Ongoing Features (Observed in Codebase)
* **Saved Places:** Sidebar has a "Saved" button (`index.html`), while the Saved Places drawer and bookmark logic in `js/ui.js` are not built yet.
* **Advanced Filters:** Filter panel collects Category, Type, Distance, and Open Now, but `applySearchFilters()` currently applies only Category.
* **Static Placeholders:** Weather widget ("28°C"), "View All Stops" button, and route tuning button await live APIs (Voice Guidance is set to Disabled in Settings).
* **Legacy Route & Test Mocks:** Legacy `/api/chat` remains alongside `/api/agent/chat`; some `pytest` suites still require live Gemini API access.

### 9. Challenges & Solutions

| Challenge | Solution Implemented |
| :--- | :--- |
| Slow mobile map & SSE buffering | Switched to WebGL MapLibre GL, GeoJSON layers, `StreamingSafeGZipMiddleware` (no SSE buffering), and smooth client-side text reveal. |
| Routing shortcuts & path gaps | Connected only road endpoints (<=8.5 m) to preserve curves and bridged small gaps (<50 m). |
| Cluttered labels & duplicate cards | Added 3-level zoom clustering, collision detection, and entity/name deduplication in `select_location_cards()`. |
| AI `503` spikes, timeouts, typos & SSL | Switched primary model to `gemini-3.5-flash-lite` (`.env`-driven fallbacks), sanitized HTML/proxy error logs, added LLM query-rewrite + offline Hinglish/typo fallbacks, and grounded all health/food cards to `js/data.js`. |
| Parked shuttle GPS jitter | Applied EMA smoothing, a ~3 m deadband filter, and smooth animated transitions. |

### 10. Future Scope & Verification
* **Complete Ongoing UI:** Finish Saved Places, full multi-filter search, shuttle stop timetables, and live weather; retire legacy `/api/chat`.
* **Production Upgrade:** Move shuttle/session state and `road_blocks.json` to Redis and PostgreSQL/PostGIS for multi-worker scaling, switch polling to WebSockets, and enforce HTTPS secure cookies.
* **Campus Expansion & CI:** Map all remaining LPU blocks beyond the current 13 blocks, add floor-level indoor routing, and mock Gemini in all tests for offline CI/CD.

> **Verification Status:** Verified end-to-end via `FastAPI TestClient` (location-aware `"I am lost"` & `"nearest food court"` inside/outside campus boundary, `"any other"` follow-ups, `UniMall` card deduplication, offline Hinglish & typo handling, SSE streaming headers, and `POST`/`PATCH`/`DELETE` `/api/admin/blocks`) and `node --check` on updated frontend JS files (`assistant.js`, `directions.js`, `admin_blocks.js`, `ui.js`). Live-API `pytest` suites require Gemini network access.
