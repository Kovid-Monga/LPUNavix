# LPUNavix Project Memory & State

## Architecture & Technology Stack
- **Backend**: FastAPI (Python 3, Uvicorn) with `StreamingSafeGZipMiddleware` (bypasses GZip buffering on `/api/agent/chat/stream` SSE)
- **Primary Retrieval**: Canonical Campus Property Knowledge Graph (`js/data.js`, 120 normalized records) + Gemini Vector Embeddings (`gemini-embedding-001`, 3,072 dimensions, SHA-256 cached in `data/campus_vectors.npy`)
- **Primary LLM Generation**: `.env`-configured `gemini-3.5-flash-lite` via `google-genai` SDK with fallbacks (`gemini-flash-lite-latest`, `gemini-3.8-flash`), `MODEL_TIMEOUT_SECONDS` per-model timeout, and `_format_grounded_fallback()` offline backup
- **Strict Data Grounding**: All responses strictly grounded in `js/data.js`. Casual, friendly campus-buddy persona with zero hallucinated buildings or raw coordinates (`_clean_coordinates_from_text`).
- **Dynamic Conversational Engine**: Hybrid multi-tier pipeline (`api/agent.py`): Tier-1 deterministic/GPS/entity rules → Tier-2 3,072-dim vector search → Step 13 LLM query-rewrite retry (`rewrite_campus_query`) → Step 14 open chat.
- **Deployment**: Configured for Render (`render.yaml`, `GEMINI_SSL_VERIFY=true` in production).

## Verified Checks (Latest Session)
- `FastAPI TestClient` end-to-end checks passed:
  - Location-aware `"I am lost"` & `"Which is the nearest food court?"` inside campus and outside campus boundary (Main Gate notice + nearest card).
  - `"I am hungry"` / `"mujhe bhuuk lagi hai"` with/without GPS (returns nearest food court or individual food court cards, never generic `"Food Court"` or tuck shops).
  - `"tuck shop in 28"` + `"any other nearby"` / `"koi aur"` (both online and offline `GEMINI_API_KEY=""`).
  - `UniMall` card deduplication (`select_location_cards`) and `Uni Health Center` (`Ground Level, LPU Campus`, no `Block 28 Room 209`).
  - Typo/Hinglish query rewrite (`"black co 26"`, `"unimol kidhar h"`, `"centrl libry"`, `"tuck shp"`).
  - `POST` → `PATCH` → `DELETE /api/admin/blocks` and `/api/agent/chat/stream` non-gzipped SSE output.
- `node --check` passed on `js/assistant.js`, `js/directions.js`, `js/admin_blocks.js`, and `js/ui.js`.

## Key Fixes Applied
1. **Interactive Conversational Engine**:
   - Fixed regex boundary issue that previously prevented chitchat detection.
   - Added contextual handling for hesitation/thinking phrases (`hmm`, `hmmm`, `um`, `well`): dynamically checks `last_entity` from conversation history and invites the user to continue or explore nearby places, eliminating the robotic `"couldn't find matching record related to 'hmm'"`.
   - Handled acknowledgments (`ok`, `cool`, `got it`, `sure`), gratitude (`thanks`, `thank you`), positive feedback (`nice`, `great`), and farewells (`bye`, `see you`).
   - Removed robotic `"Hmm, "` prefix from fallback error messages.
2. **Ollama Complete Removal**:
   - Cleared `OLLAMA_HOST` and `OLLAMA_MODEL` from `.env`.
   - Removed `_warmup_ollama` and background threads from `api/main.py`.
   - Replaced all local Ollama HTTP requests in `api/agent.py` with `api.gemini_client.generate_reply`.
3. **Stopwords & Token Booster Fix (`api/vector_store.py`)**:
   - Expanded `_STOPWORDS` to cover all English pronouns (`you`, `your`, `we`, `they`, etc.), conversational verbs (`how`, `are`, `is`, etc.), and filler words.
   - Guarded subword token boosting so low-similarity queries (< 0.20 cosine) are never boosted to 0.900 confident tier.
   - Eliminated false matches for "how are you" (previously boosted `conn-33-34` to 0.900).
4. **Healthcare & Hospital Intent**:
   - `"not feeling well"`, `"hospital"`, `"clinic"`, `"doctor"`, `"mujhe dawai chahiye"` route to `Uni Health Center` using verified `js/data.js` fields (`Ground Level, LPU Campus` — removed outdated hardcoded `"Block 28 (Room 209)"`).
5. **Food Grounding & Nearest Food Courts**:
   - `concept_food`, `get_multi_entity_candidates`, and Tier-2 `"food-court"` group resolution now dynamically rank the 5 campus food courts (`Central Cafe`, `MB Food Square`, `34 Food Court`, `Food Court Behind Boys Apartment`, `Food Court Behind BH1`) by GPS distance, and never recommend Stationery Tuck Shops for food.
6. **GPS Proximity, Boundary & `"Any Other"` Follow-Ups**:
   - `js/assistant.js` auto-fetches browser GPS; `api/agent.py` checks `is_user_on_campus()` (adding Main Gate notice if outside while still returning nearest card/directions) and handles `"any other"` / `"somewhere else"` / `"koi aur"` follow-ups across food courts, tuck shops, auditoriums, gates, and hostels (prioritizing current message over history).
7. **Streaming, Card Dedup & Typo/Hinglish Resilience**:
   - `StreamingSafeGZipMiddleware` + `18ms` client reveal loop (`js/assistant.js`) provide smooth text-by-text streaming; `select_location_cards()` deduplicates by ID and normalized name (fixing duplicate `UniMall` cards); `resolve_location_token` + `rewrite_campus_query()` + offline Hinglish aliases handle typos and Hinglish online and offline.
8. **Admin Road Closures & Settings UI**:
   - Added `PATCH /api/admin/blocks/{block_id}`, click-to-manage existing closures, auto-landmark naming, expiry badges, and `📍 Locate` in `js/admin_blocks.js`; fixed **Switch Map View** (`UIController.toggleMapView()`), set **Voice Guidance** to `Disabled`, and updated **About** to `LPUNavix` / `Made By: Kovid Monga`.
