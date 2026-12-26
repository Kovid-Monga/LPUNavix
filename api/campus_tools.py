"""
api/campus_tools.py — Pure Python Campus Tools & 2-Stage Hybrid Search
======================================================================
Single source of truth: js/data.js (via api.data_loader.CampusDataLoader).
Zero regex intent guessing, zero hardcoded coordinates.

Search strategy inside search_campus():
  - Stage A (in-memory, < 1 ms): Exact (UID, notation, block+room, ID, alias, name)
    + Fuzzy / character 3-gram lexical matching. Short-circuits immediately when
    a confident exact match is found (skips Gemini embedding API call!).
  - Stage B (only when needed): 3,072-dim vector search (LRU-cached query embeddings)
    merged with Stage A rankings via Reciprocal Rank Fusion (RRF).
"""

from __future__ import annotations

import logging
import re
from difflib import SequenceMatcher
from typing import Any, Dict, List, Optional, Set, Tuple

from api.data_loader import CampusDataLoader, haversine_distance_m
from api.vector_store import get_campus_vector_store

logger = logging.getLogger("lpunavix.tools")

# Campus GPS boundary constants
CAMPUS_LAT_MIN = 31.2400
CAMPUS_LAT_MAX = 31.2650
CAMPUS_LNG_MIN = 75.6900
CAMPUS_LNG_MAX = 75.7200

OUTSIDE_CAMPUS_NOTICE = (
    "Your current GPS location appears to be outside the LPU campus boundary — "
    "please reach the LPU Main Gate first."
)

# Short campus aliases pointing to canonical IDs (data lookup only, not intent guessing)
ENTITY_ALIASES: Dict[str, str] = {
    "dsr": "division-of-student-relationship",
    "dsw": "division-of-student-relationship",
    "student relationship": "division-of-student-relationship",
    "student welfare": "division-of-student-relationship",
    "tpc": "office-tpc-32",
    "tcp": "office-tpc-32",
    "placement cell": "office-tpc-32",
    "training and placement cell": "office-tpc-32",
    "training & placement cell": "office-tpc-32",
    "central library": "central-library",
    "library": "central-library",
    "unimall": "unimall",
    "uni mall": "unimall",
    "unipolis": "unipolis",
    "uni health center": "uni-health-center",
    "health center": "uni-health-center",
    "health centre": "uni-health-center",
    "hospital": "uni-health-center",
    "clinic": "uni-health-center",
    "msb": "mittal-school-of-business",
    "mittal school of business": "mittal-school-of-business",
    "sports complex": "sports-complex",
    "main gate": "main-gate-students",
}

_STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "were", "in", "on", "at", "to", "for",
    "of", "by", "with", "from", "and", "or", "but", "not", "this", "that", "it",
    "my", "me", "i", "am", "you", "your", "we", "our", "where", "what", "which",
    "who", "how", "can", "could", "should", "would", "please", "tell", "show",
    "find", "get", "go", "going", "want", "need", "see", "map", "near", "nearby",
    "nearest", "closest", "campus", "lpu", "somewhere", "place", "spot", "here",
    "there", "do", "does", "did", "have", "has", "about", "any", "some", "give",
}


def is_user_on_campus(lat: float, lng: float) -> bool:
    """Checks whether the user's GPS fix falls within the LPU campus bounding box."""
    return CAMPUS_LAT_MIN <= lat <= CAMPUS_LAT_MAX and CAMPUS_LNG_MIN <= lng <= CAMPUS_LNG_MAX


def get_coords(record: Optional[Dict[str, Any]]) -> Optional[List[float]]:
    """Single source of truth for reading [lat, lng] from any data.js record."""
    if not record or not isinstance(record, dict):
        return None
    for key in ("coordinates", "centerCoords", "coords"):
        val = record.get(key)
        if isinstance(val, (list, tuple)) and len(val) >= 2:
            try:
                return [float(val[0]), float(val[1])]
            except (TypeError, ValueError):
                continue
    lat = record.get("lat")
    lng = record.get("lng")
    if lat is not None and lng is not None:
        try:
            return [float(lat), float(lng)]
        except (TypeError, ValueError):
            return None
    return None


def _normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s\-]", " ", (text or "").lower())).strip()


def _content_tokens(text: str) -> List[str]:
    return [t for t in re.findall(r"[a-z0-9]+", (text or "").lower()) if len(t) >= 2 and t not in _STOPWORDS]


def _trigram_overlap(a: str, b: str) -> float:
    if len(a) < 3:
        return 1.0 if a in b else 0.0
    grams = [a[i : i + 3] for i in range(len(a) - 2)]
    if not grams:
        return 0.0
    return sum(1 for g in grams if g in b) / len(grams)


def _collection_priority(collection: str) -> int:
    """Prefer concrete mappable entities over aggregate group entries."""
    return {
        "CAMPUS_LOCATIONS": 3,
        "CAMPUS_OFFICES": 3,
        "CAMPUS_PERSONS": 2,
        "CAMPUS_GROUPS": 1,
        "CAMPUS_BLOCK_CONNECTIONS": 0,
    }.get(collection, 1)


def _iter_all_records(dl: CampusDataLoader) -> List[Tuple[str, Dict[str, Any]]]:
    items: List[Tuple[str, Dict[str, Any]]] = []
    for loc in dl.locations:
        items.append(("CAMPUS_LOCATIONS", loc))
    for off in dl.offices:
        items.append(("CAMPUS_OFFICES", off))
    for p in dl.persons:
        items.append(("CAMPUS_PERSONS", p))
    for g in dl.groups:
        items.append(("CAMPUS_GROUPS", g))
    return items


def _format_entity_dict(raw: Dict[str, Any], collection: str = "", dl: Optional[CampusDataLoader] = None) -> Dict[str, Any]:
    """Formats any verified data.js record into a consistent tool/card dictionary."""
    coll = collection or raw.get("source_collection") or ""
    eid = str(raw.get("id") or raw.get("source_id") or "")
    coords = get_coords(raw)

    # Resolve parent block coords if a person/office lacks its own coordinates
    if not coords and dl is not None:
        blk = raw.get("block")
        if blk:
            b_rec = dl.blocks_by_number.get(str(blk)) or dl.blocks_by_id.get(f"block-{blk}")
            coords = get_coords(b_rec)
        if not coords and raw.get("parentBlockIds"):
            for pid in raw["parentBlockIds"]:
                p_rec = dl.locations_by_id.get(str(pid).lower())
                coords = get_coords(p_rec)
                if coords:
                    break

    is_person = bool(coll == "CAMPUS_PERSONS" or raw.get("uid") or raw.get("location_notation"))
    if is_person:
        block = raw.get("block")
        room = raw.get("room")
        cabin = raw.get("cabin") or raw.get("seating")
        dept = raw.get("department") or raw.get("department_or_subject") or raw.get("groupName")
        notation = raw.get("location_notation")
        role = raw.get("role") or raw.get("designation") or "Faculty / Staff"
        loc_parts = []
        if block:
            loc_parts.append(f"Block {block}")
        if room:
            loc_parts.append(f"Room {room}")
        if cabin:
            loc_parts.append(f"Cabin {cabin}")
        loc_str = ", ".join(loc_parts) if loc_parts else (raw.get("floor") or "LPU Campus")
        return {
            "id": eid,
            "name": raw.get("name", ""),
            "collection": coll or "CAMPUS_PERSONS",
            "category": "faculty",
            "type": role,
            "uid": str(raw["uid"]) if raw.get("uid") else None,
            "designation": raw.get("designation"),
            "role": raw.get("role"),
            "department": dept,
            "block": str(block) if block else None,
            "room": str(room) if room else None,
            "cabin": str(cabin) if cabin else None,
            "office": raw.get("office"),
            "code": notation,
            "location": loc_str,
            "hours": raw.get("hours") or "8:00 AM - 5:30 PM",
            "desc": raw.get("desc") or "",
            "coordinates": coords,
        }

    return {
        "id": eid,
        "name": raw.get("name", ""),
        "collection": coll,
        "category": raw.get("category") or "others",
        "type": raw.get("type") or "Campus Facility",
        "location": raw.get("floor") or raw.get("location") or "LPU Campus",
        "hours": raw.get("hours") or "Open on Campus Schedule",
        "facilities": raw.get("facilities") or [],
        "desc": raw.get("desc") or "",
        "coordinates": coords,
    }


def _canonical_card_id(eid: str) -> str:
    """Rolls TPC floor sub-records up to the parent TPC office card."""
    low = (eid or "").strip().lower()
    if low.startswith("office-tpc-32-floor"):
        return "office-tpc-32"
    return low


def _matches_category(entity: Dict[str, Any], raw: Dict[str, Any], category: Optional[str]) -> bool:
    if not category:
        return True
    cat = _normalize_text(category)
    if not cat or cat in ("all", "any", "campus"):
        return True

    hay = " ".join(
        str(x)
        for x in [
            entity.get("category", ""),
            entity.get("type", ""),
            entity.get("name", ""),
            raw.get("groupId", ""),
            raw.get("groupName", ""),
            " ".join(str(t) for t in raw.get("tags", []) if isinstance(raw.get("tags"), list)),
            " ".join(str(f) for f in raw.get("facilities", []) if isinstance(raw.get("facilities"), list)),
        ]
    ).lower()

    # Keep food strictly separate from stationery tuck shops
    if any(w in cat for w in ("food", "dining", "cafe", "eat", "canteen", "restaurant", "snack", "beverage")):
        return (
            raw.get("category") == "food"
            or raw.get("type") == "Food Court"
            or raw.get("id") == "unimall"
        ) and raw.get("type") != "Stationery Tuck Shop"

    if any(w in cat for w in ("stationery", "tuck", "print", "xerox", "photocopy", "pen")):
        return raw.get("type") == "Stationery Tuck Shop" or raw.get("id") == "unimall"

    if any(w in cat for w in ("health", "medical", "hospital", "clinic", "doctor", "sick", "medicine")):
        return raw.get("category") == "healthcare" or raw.get("id") == "uni-health-center"

    if any(w in cat for w in ("boy", "bh", "bs")) and any(w in cat for w in ("hostel", "studio", "apartment", "stay")):
        return raw.get("type") in ("Boys Hostel", "Boys Studio", "Boys Apartment")

    if any(w in cat for w in ("girl", "gh", "gs")) and any(w in cat for w in ("hostel", "studio", "stay")):
        return raw.get("type") in ("Girls Hostel", "Girls Studio")

    if any(w in cat for w in ("hostel", "residence", "residential", "stay", "accommodation")):
        return raw.get("category") == "hostels" and entity.get("collection") == "CAMPUS_LOCATIONS"

    if any(w in cat for w in ("auditorium", "audi", "event", "venue")):
        return raw.get("id") in ("sh-baldevraj-mittal-auditorium", "shanti-devi-mittal-auditorium", "unipolis")

    if "gate" in cat or "entry" in cat or "entrance" in cat:
        return "gate" in str(raw.get("id", "")).lower() or "gate" in str(raw.get("name", "")).lower()

    if "atm" in cat or "bank" in cat or "cash" in cat:
        return "atm" in hay or "bank" in hay or "cash" in hay

    if "library" in cat or "study" in cat:
        return raw.get("id") == "central-library" or "library" in hay

    if "park" in cat or "garden" in cat:
        return raw.get("type") == "Park" or "park" in hay

    if "quiet" in cat or "peace" in cat or "calm" in cat or "relax" in cat:
        return raw.get("id") in ("central-library", "baldev-raj-mittal-park") or "quiet" in hay or "peaceful" in hay

    if "parking" in cat:
        return raw.get("category") == "parking" or "parking" in hay

    if "sport" in cat or "gym" in cat or "indoor" in cat:
        return raw.get("category") == "sports" or "sports" in hay

    if "block" in cat:
        return bool(re.match(r"^block[-_]\d+", str(raw.get("id", "")).lower()))

    if "lost" in cat and "found" in cat:
        return "lost and found" in hay

    if "office" in cat or "admin" in cat:
        return entity.get("collection") == "CAMPUS_OFFICES" or raw.get("category") == "offices"

    if "faculty" in cat or "hod" in cat or "person" in cat or "staff" in cat:
        return entity.get("collection") == "CAMPUS_PERSONS"

    return cat in hay


def _raw_record_for_id(eid: str, dl: CampusDataLoader) -> Tuple[Optional[str], Optional[Dict[str, Any]]]:
    target = (eid or "").strip().lower()
    if target in ENTITY_ALIASES:
        target = ENTITY_ALIASES[target]
    for coll, rec in _iter_all_records(dl):
        if str(rec.get("id", "")).lower() == target:
            return coll, rec
    return None, None


def _extract_strict_numbered_target(query: str) -> Optional[Tuple[str, str, str]]:
    """
    Detects standalone numbered campus identifiers such as 'block 10', 'b14', 'bh-4', 'gh 9'.
    Returns (kind, canonical_id, display_label) where kind is 'block' or 'hostel', or None
    for natural/multi-word queries (e.g. 'block 26 tuck shop', 'block 34 room 202').
    """
    q_norm = _normalize_text(query).lower()
    if not q_norm:
        return None
    # Strip harmless surrounding question/navigation filler words so 'where is block 10?' is caught too
    tokens = [
        t for t in q_norm.split()
        if t not in {
            "where", "is", "are", "the", "find", "show", "me", "locate", "on", "map",
            "go", "to", "directions", "direction", "for", "please", "tell", "about",
            "what", "which", "get", "take", "campus", "lpu",
        }
    ]
    core = " ".join(tokens).strip()
    if not core:
        return None

    m_blk = re.match(r"^(?:block|blok|b)[\s\-]*(\d{1,3})$", core, re.I)
    if m_blk:
        num = int(m_blk.group(1))
        return ("block", f"block-{num}", f"Block {num}")

    m_hos = re.match(r"^(bh|gh|bs|gs)[\s\-]*(\d{1,2})$", core, re.I)
    if m_hos:
        prefix = m_hos.group(1).lower()
        num = int(m_hos.group(2))
        return ("hostel", f"{prefix}-{num}", f"{prefix.upper()}-{num}")

    return None


def _verified_numbered_list(kind: str, dl: CampusDataLoader) -> str:
    """Builds the list of real verified block/hostel labels dynamically from js/data.js."""
    if kind == "block":
        nums = sorted({
            int(m.group(1))
            for loc in dl.locations
            for m in [re.match(r"^block[-_](\d+)(?:[-_]|$)", str(loc.get("id", "")).lower())]
            if m
        })
        return ", ".join(str(n) for n in nums)
    ids = sorted(
        str(loc.get("id", "")).upper()
        for loc in dl.locations
        if re.match(r"^(bh|gh|bs|gs)-\d+$", str(loc.get("id", "")).lower())
    )
    return ", ".join(ids)


def _safe_int(val: Any, default: int, lo: int, hi: int) -> int:
    """Safely converts LLM-supplied tool numeric args without crashing on None/strings/bools."""
    if isinstance(val, bool) or val is None:
        return default
    try:
        parsed = int(val)
    except (TypeError, ValueError):
        return default
    return max(lo, min(parsed, hi))


def _query_matches_candidate_lexically(query: str, ent: Dict[str, Any], dl: CampusDataLoader) -> bool:
    """
    Guards concrete route/endpoint resolution against pure semantic substitutions
    (e.g. 'swimming pool' -> 'Sports Complex' when no pool exists in js/data.js),
    while still allowing genuine typos (e.g. 'unipoliss', 'shnti dvi mitl auditorm').
    """
    q_tokens = [t for t in _content_tokens(query) if len(t) >= 3]
    if not q_tokens:
        return True
    _, rec = _raw_record_for_id(ent.get("id", ""), dl)
    src = rec or ent
    tags = src.get("tags") if isinstance(src.get("tags"), list) else []
    facs = src.get("facilities") if isinstance(src.get("facilities"), list) else []
    text = " ".join(
        str(x)
        for x in [
            src.get("id", ""),
            src.get("name", ""),
            src.get("type", ""),
            src.get("desc", ""),
            " ".join(str(t) for t in tags),
            " ".join(str(f) for f in facs),
        ]
    ).lower()
    words = re.findall(r"[a-z0-9]+", text)
    for tok in q_tokens:
        if any(ch.isdigit() for ch in tok):
            if re.search(rf"(?<![a-z0-9]){re.escape(tok)}(?![a-z0-9])", text):
                return True
        elif tok in text:
            return True
        elif len(tok) >= 4:
            if any(SequenceMatcher(None, tok, w).ratio() >= 0.72 for w in words if abs(len(w) - len(tok)) <= 2):
                return True
    return False


def stage_a_search(
    query: str,
    dl: CampusDataLoader,
    category: Optional[str] = None,
    exclude_ids: Optional[Set[str]] = None,
    top_k: int = 5,
) -> Tuple[List[Tuple[Dict[str, Any], float]], bool]:
    """
    Fast (< 1 ms) in-memory exact + fuzzy/3-gram search over js/data.js.
    Returns ([(formatted_entity, score), ...], has_confident_exact).
    """
    q_raw = (query or "").strip()
    if not q_raw:
        return [], False

    q_norm = _normalize_text(q_raw)
    q_tokens = _content_tokens(q_raw)
    excluded = {str(x).strip().lower() for x in (exclude_ids or set()) if x}

    # Strict exact-only check for standalone numbered blocks/hostels (e.g. 'block 10', 'bh-4')
    # so non-existent IDs NEVER fuzzy-match 'block-1', 'block-29', or 'bh-1'.
    strict_target = _extract_strict_numbered_target(q_raw)
    if strict_target:
        _, canon_id, _ = strict_target
        if canon_id in excluded:
            return [], False
        coll, rec = _raw_record_for_id(canon_id, dl)
        if rec is None:
            return [], False
        ent = _format_entity_dict(rec, coll or "", dl)
        if not _matches_category(ent, rec, category):
            return [], False
        return [(ent, 1.0)], True

    # Pre-check structured identifiers
    uid_m = re.search(r"\b(\d{5})\b", q_raw)
    notation_m = re.search(r"\b(\d{2}-\d{3}[a-zA-Z]?(?:-[cC]\d)?)\b", q_raw)
    block_m = re.search(r"\b(?:block|blok|b)[\s\-]*(\d{1,2})\b", q_raw, re.I)
    room_m = re.search(r"\broom\s*([0-9]{3}[a-zA-Z]?)\b", q_raw, re.I)
    alias_target = ENTITY_ALIASES.get(q_norm)

    scored: List[Tuple[int, float, int, Dict[str, Any]]] = []
    # tuple: (exact_flag, score, collection_priority, entity_dict)

    for coll, rec in _iter_all_records(dl):
        eid = str(rec.get("id", "")).lower()
        name_raw = str(rec.get("name", ""))
        name_norm = _normalize_text(name_raw)
        if eid in excluded or name_norm in excluded:
            continue

        entity = _format_entity_dict(rec, coll, dl)
        if not _matches_category(entity, rec, category):
            continue

        exact_score = 0.0
        is_exact = False

        # 1. Exact ID or alias
        if eid and (q_norm == _normalize_text(eid) or q_raw.lower() == eid):
            exact_score = 1.0
            is_exact = True
        elif alias_target and eid == alias_target:
            exact_score = 1.0
            is_exact = True

        # 2. Exact UID
        if uid_m and rec.get("uid") and str(rec.get("uid")) == uid_m.group(1):
            exact_score = max(exact_score, 1.0)
            is_exact = True

        # 3. Exact cabin notation (e.g. 34-202-C3)
        if notation_m and rec.get("location_notation"):
            if str(rec["location_notation"]).upper() == notation_m.group(1).upper():
                exact_score = max(exact_score, 1.0)
                is_exact = True

        # 4. Exact Block + Room
        if block_m and room_m and coll == "CAMPUS_PERSONS":
            if str(rec.get("block")) == block_m.group(1) and str(rec.get("room", "")).upper() == room_m.group(1).upper():
                exact_score = max(exact_score, 0.98)
                is_exact = True

        # 5. Exact name or pure block number
        if q_norm == name_norm:
            exact_score = max(exact_score, 0.99)
            is_exact = True
        elif (
            block_m
            and not room_m
            and len(q_tokens) <= 2
            and coll == "CAMPUS_LOCATIONS"
            and re.match(rf"^block[-_]{int(block_m.group(1))}(?:[-_]|$)", eid)
        ):
            exact_score = max(exact_score, 0.97)
            is_exact = True
        elif q_raw.isdigit() and coll == "CAMPUS_LOCATIONS" and re.match(rf"^block[-_]{int(q_raw)}(?:[-_]|$)", eid):
            exact_score = max(exact_score, 0.97)
            is_exact = True

        if is_exact:
            scored.append((1, exact_score, _collection_priority(coll), entity))
            continue

        # 6. Fuzzy / lexical / tag match
        tags = rec.get("tags") if isinstance(rec.get("tags"), list) else []
        facs = rec.get("facilities") if isinstance(rec.get("facilities"), list) else []
        searchable = " ".join(
            str(x)
            for x in [
                name_raw,
                rec.get("type", ""),
                rec.get("category", ""),
                rec.get("department_or_subject", ""),
                rec.get("role", ""),
                rec.get("designation", ""),
                rec.get("location_notation", ""),
                rec.get("floor", ""),
                rec.get("desc", ""),
                " ".join(str(t) for t in tags),
                " ".join(str(f) for f in facs),
            ]
        ).lower()
        searchable_words = re.findall(r"[a-z0-9]+", searchable)

        # Phrase containment in name or tags
        score = 0.0
        if len(q_norm) >= 3 and (q_norm in name_norm or any(q_norm == _normalize_text(str(t)) for t in tags)):
            score = 0.88 if q_norm in name_norm else 0.84
        elif name_norm and len(q_norm) >= 4:
            # Whole-name fuzzy typo similarity (e.g. "unimol" vs "unimall")
            name_ratio = SequenceMatcher(None, q_norm, name_norm).ratio()
            if name_ratio >= 0.72:
                score = max(score, name_ratio * 0.95)

        if q_tokens:
            hits = 0.0
            for tok in q_tokens:
                is_num_tok = any(ch.isdigit() for ch in tok)
                matched_tok = (
                    bool(re.search(rf"(?<![a-z0-9]){re.escape(tok)}(?![a-z0-9])", searchable))
                    if is_num_tok
                    else (tok in searchable)
                )
                if matched_tok:
                    # Prefer whole-word hit in name/tags
                    if tok in name_norm.split() or any(tok in str(t).lower().split() for t in tags):
                        hits += 1.0
                    else:
                        hits += 0.75
                elif not is_num_tok and len(tok) >= 4:
                    best_w = max(
                        (SequenceMatcher(None, tok, w).ratio() for w in searchable_words if abs(len(w) - len(tok)) <= 2),
                        default=0.0,
                    )
                    if best_w >= 0.74:
                        hits += 0.82 * best_w
                    elif _trigram_overlap(tok, searchable) >= 0.60:
                        hits += 0.55
            tok_ratio = hits / len(q_tokens)
            if tok_ratio >= 0.45:
                score = max(score, 0.35 + 0.50 * tok_ratio)

        # Slight preference for concrete locations/offices over duplicate group entries
        if score >= 0.48:
            scored.append((0, score, _collection_priority(coll), entity))

    scored.sort(key=lambda x: (x[0], round(x[1], 4), x[2]), reverse=True)

    # Deduplicate by normalized name, keeping highest priority / concrete entity
    deduped: List[Tuple[Dict[str, Any], float]] = []
    seen_names: Set[str] = set()
    seen_ids: Set[str] = set()
    has_confident_exact = False
    for is_exact, score, _, entity in scored:
        eid = entity["id"].lower()
        nkey = _normalize_text(entity["name"])
        if eid in seen_ids or (nkey and nkey in seen_names):
            continue
        seen_ids.add(eid)
        if nkey:
            seen_names.add(nkey)
        deduped.append((entity, round(score, 4)))
        if is_exact == 1 and score >= 0.96:
            has_confident_exact = True
        if len(deduped) >= top_k:
            break

    return deduped, has_confident_exact


def search_campus(
    query: str,
    dl: CampusDataLoader,
    category: Optional[str] = None,
    exclude_ids: Optional[List[str]] = None,
    top_k: int = 5,
    allow_vector: bool = True,
) -> Dict[str, Any]:
    """
    2-stage hybrid search (Stage A exact+fuzzy < 1 ms -> Stage B vector + RRF if needed).
    """
    q_clean = (query or "").strip()
    if not q_clean:
        return {
            "query": "",
            "mode": "empty",
            "count": 0,
            "results": [],
            "note": "Empty search query; provide a place name, keyword, UID, or category.",
        }

    excluded = {str(x).strip().lower() for x in (exclude_ids or []) if x}
    top_k = _safe_int(top_k, default=5, lo=1, hi=10)

    stage_a, has_exact = stage_a_search(q_clean, dl, category=category, exclude_ids=excluded, top_k=max(top_k, 8))

    # Strict numbered target miss (e.g. 'block 10', 'bh-4'): skip Stage B embeddings completely
    # so non-existent blocks/hostels never pull a nearby block/hostel via semantic similarity.
    strict_target = _extract_strict_numbered_target(q_clean)
    if strict_target and not stage_a:
        kind, _, label = strict_target
        verified = _verified_numbered_list(kind, dl)
        noun = "block" if kind == "block" else "hostel/studio"
        return {
            "query": q_clean,
            "mode": "strict_miss",
            "count": 0,
            "results": [],
            "note": (
                f"{label} does not exist in official LPU campus records "
                f"(verified {noun} records: {verified}). "
                "Tell the user clearly that this location was not found; do not substitute a different block or hostel."
            ),
        }

    # Short-circuit: confident exact hit skips Gemini embedding call completely!
    if has_exact or not allow_vector:
        results = [e for e, _ in stage_a[:top_k]]
        out: Dict[str, Any] = {
            "query": q_clean,
            "mode": "exact_local" if has_exact else "fuzzy_local",
            "count": len(results),
            "results": results,
        }
        if not results:
            out["note"] = (
                f"No verified campus record found for '{q_clean}' in js/data.js. "
                "Tell the user honestly that official campus records do not list this instead of retrying synonyms."
            )
        return out

    # Stage B: semantic vector search (gracefully skipped if offline / unavailable)
    # Threshold 0.58 rejects unrelated noise (e.g. 'Bank'/'atm cash' ~0.51-0.55) while keeping typos/features (>=0.61).
    stage_b: List[Tuple[Dict[str, Any], float]] = []
    try:
        vs = get_campus_vector_store()
        hits = vs.search(q_clean, top_k=max(top_k * 2, 8), threshold=0.58)
        for doc, score in hits:
            coll = doc.get("source_collection", "")
            if coll == "CAMPUS_BLOCK_CONNECTIONS":
                continue
            raw = doc.get("data") or {}
            eid = str(doc.get("id") or doc.get("source_id") or raw.get("id") or "")
            if not eid or eid.lower() in excluded:
                continue
            entity = _format_entity_dict(raw, coll, dl)
            if not _matches_category(entity, raw, category):
                continue
            stage_b.append((entity, float(score)))
    except Exception as exc:
        logger.warning("[CampusTools] Vector search unavailable, using Stage-A local results: %s", exc)

    if not stage_b:
        results = [e for e, _ in stage_a[:top_k]]
        out = {
            "query": q_clean,
            "mode": "fuzzy_local",
            "count": len(results),
            "results": results,
        }
        if not results:
            out["note"] = (
                f"No verified campus record found for '{q_clean}' in js/data.js. "
                "Do not retry with synonyms unless checking a genuinely different service; "
                "tell the user honestly that official campus records do not list this."
            )
        return out

    # Reciprocal Rank Fusion (RRF)
    rrf_scores: Dict[str, float] = {}
    entity_map: Dict[str, Dict[str, Any]] = {}
    k_rrf = 60.0

    for rank, (ent, _) in enumerate(stage_a):
        eid = ent["id"].lower()
        rrf_scores[eid] = rrf_scores.get(eid, 0.0) + 1.2 / (k_rrf + rank + 1)
        entity_map[eid] = ent

    for rank, (ent, _) in enumerate(stage_b):
        eid = ent["id"].lower()
        rrf_scores[eid] = rrf_scores.get(eid, 0.0) + 1.0 / (k_rrf + rank + 1)
        if eid not in entity_map:
            entity_map[eid] = ent

    ordered_ids = sorted(
        rrf_scores.keys(),
        key=lambda eid: (rrf_scores[eid], _collection_priority(entity_map[eid].get("collection", ""))),
        reverse=True,
    )

    results: List[Dict[str, Any]] = []
    seen_names: Set[str] = set()
    for eid in ordered_ids:
        ent = entity_map[eid]
        nkey = _normalize_text(ent["name"])
        if nkey and nkey in seen_names:
            continue
        if nkey:
            seen_names.add(nkey)
        results.append(ent)
        if len(results) >= top_k:
            break

    return {
        "query": q_clean,
        "mode": "hybrid_rrf",
        "count": len(results),
        "results": results,
    }


def _main_gate_record(dl: CampusDataLoader) -> Tuple[Optional[List[float]], str]:
    """Resolves the canonical LPU Main Gate (Students) coordinates from js/data.js."""
    _, mg = _raw_record_for_id("main-gate-students", dl)
    coords = get_coords(mg) if mg else None
    label = str(mg.get("name") or "Main Gate (Students)") if mg else "Main Gate (Students)"
    return coords, label


def _resolve_reference_point(
    reference_place: Optional[str],
    dl: CampusDataLoader,
    user_location: Optional[Dict[str, Any]],
    redirect_outside_to_gate: bool = True,
) -> Tuple[Optional[List[float]], str, bool, str]:
    """
    Returns (coords, label, on_campus, outside_campus_notice).
    Only uses user_location when consented is not False.
    When user GPS is outside campus and redirect_outside_to_gate is True,
    shifts the reference coordinate to Main Gate (Students) so 'nearest X'
    reflects the first place the user will enter after reaching campus.
    """
    ref = (reference_place or "").strip()
    if ref and not re.search(r"^(?:my|current|your|user)(?:\s+location)?$|^here$", ref.lower()):
        stage_a_hits, has_exact = stage_a_search(ref, dl, top_k=1)
        if stage_a_hits:
            ent, score = stage_a_hits[0]
            if (has_exact or score >= 0.70) and ent.get("coordinates"):
                return ent["coordinates"], ent["name"], True, ""
        return None, ref, True, ""

    if user_location and user_location.get("consented", True):
        lat = user_location.get("lat")
        lng = user_location.get("lng")
        if lat is not None and lng is not None:
            on_c = is_user_on_campus(float(lat), float(lng))
            if on_c:
                return [float(lat), float(lng)], "Your Location", True, ""
            if redirect_outside_to_gate:
                mg_coords, mg_label = _main_gate_record(dl)
                if mg_coords:
                    notice = (
                        f"{OUTSIDE_CAMPUS_NOTICE} "
                        f"Distances below are measured from {mg_label}."
                    )
                    return mg_coords, mg_label, False, notice
            return [float(lat), float(lng)], "Your Location", False, OUTSIDE_CAMPUS_NOTICE

    return None, "", True, ""


def find_nearest(
    dl: CampusDataLoader,
    user_location: Optional[Dict[str, Any]] = None,
    category: Optional[str] = None,
    reference_place: Optional[str] = None,
    exclude_ids: Optional[List[str]] = None,
    limit: int = 3,
) -> Dict[str, Any]:
    """Finds closest campus locations by Haversine distance from user GPS (or Main Gate when off-campus) or another campus place."""
    limit = _safe_int(limit, default=3, lo=1, hi=5)
    excluded = {str(x).strip().lower() for x in (exclude_ids or []) if x}
    ref_coords, ref_label, on_campus, notice = _resolve_reference_point(
        reference_place, dl, user_location, redirect_outside_to_gate=True
    )

    if not ref_coords:
        return {
            "gps_available": False,
            "error": (
                f"Could not find coordinates for '{reference_place}'."
                if reference_place
                else "User GPS location is unavailable or not consented. Ask which landmark they see or suggest tapping the GPS button."
            ),
            "results": [],
        }

    # Exclude the reference place itself when measuring from a named place or redirected Main Gate
    is_gate_redirect = (not on_campus and ref_label != "Your Location")
    if reference_place and ref_label:
        excluded.add(_normalize_text(ref_label))
        _, raw_ref = _raw_record_for_id(reference_place, dl)
        if raw_ref and raw_ref.get("id"):
            excluded.add(str(raw_ref["id"]).lower())
    elif is_gate_redirect:
        excluded.add("main-gate-students")
        excluded.add(_normalize_text(ref_label))

    candidates: List[Tuple[float, Dict[str, Any]]] = []
    seen_names: Set[str] = set()
    # Search locations + offices (skip abstract groups to prevent duplicate/generic zone distances)
    pool = [("CAMPUS_LOCATIONS", r) for r in dl.locations] + [("CAMPUS_OFFICES", r) for r in dl.offices]
    for coll, rec in pool:
        eid = str(rec.get("id", "")).lower()
        name_norm = _normalize_text(rec.get("name", ""))
        if eid in excluded or name_norm in excluded or name_norm in seen_names:
            continue
        ent = _format_entity_dict(rec, coll, dl)
        if not _matches_category(ent, rec, category):
            continue
        coords = ent.get("coordinates")
        if not coords:
            continue
        # Don't return the exact reference entity at 0m
        if (reference_place or is_gate_redirect) and name_norm == _normalize_text(ref_label):
            continue
        seen_names.add(name_norm)
        dist = round(haversine_distance_m(ref_coords[0], ref_coords[1], coords[0], coords[1]))
        item = dict(ent)
        item["distance_m"] = dist
        candidates.append((dist, item))

    candidates.sort(key=lambda x: x[0])
    results = [item for _, item in candidates[:limit]]

    return {
        "gps_available": ref_label == "Your Location" or is_gate_redirect,
        "measured_from": ref_label,
        "reference_place": ref_label,
        "on_campus": on_campus,
        "redirected_to_main_gate": is_gate_redirect,
        "outside_campus_notice": notice,
        "count": len(results),
        "results": results,
    }


def get_entity_details(entity_id_or_name: str, dl: CampusDataLoader) -> Dict[str, Any]:
    """Returns full verified details for a specific entity, block, office, or person."""
    raw_query = (entity_id_or_name or "").strip()
    if not raw_query:
        return {"found": False, "error": "Empty entity identifier."}

    coll, rec = _raw_record_for_id(raw_query, dl)
    if rec is None:
        strict_target = _extract_strict_numbered_target(raw_query)
        if strict_target:
            kind, canon_id, label = strict_target
            coll, rec = _raw_record_for_id(canon_id, dl)
            if rec is None:
                verified = _verified_numbered_list(kind, dl)
                noun = "block" if kind == "block" else "hostel/studio"
                return {
                    "found": False,
                    "query": raw_query,
                    "error": f"The location you provided could not be found in campus records: {label}.",
                    "note": f"Verified {noun} records: {verified}.",
                }
        else:
            m_blk = re.match(r"^(\d{1,3})$", raw_query.lower())
            if m_blk:
                rec = dl.blocks_by_number.get(m_blk.group(1)) or dl.blocks_by_id.get(f"block-{m_blk.group(1)}")
                coll = "CAMPUS_LOCATIONS" if rec else None
                if rec is None:
                    verified = _verified_numbered_list("block", dl)
                    return {
                        "found": False,
                        "query": raw_query,
                        "error": f"The location you provided could not be found in campus records: Block {int(m_blk.group(1))}.",
                        "note": f"Verified block records: {verified}.",
                    }
    if rec is None:
        stage_a_hits, has_exact = stage_a_search(raw_query, dl, top_k=1)
        if stage_a_hits:
            ent, score = stage_a_hits[0]
            if has_exact or score >= 0.70:
                coll, rec = _raw_record_for_id(ent["id"], dl)
    if rec is None:
        return {
            "found": False,
            "query": raw_query,
            "error": f"The location you provided could not be found in campus records: {raw_query}.",
        }

    entity = _format_entity_dict(rec, coll or "", dl)
    payload: Dict[str, Any] = {"found": True, "entity": entity}

    # If this is a numbered block, enrich with real offices (incl. tuck shops), staff, and corridors
    eid = entity["id"].lower()
    m_b = re.match(r"^block[-_](\d{1,2})(?:[-_]|$)", eid)
    if m_b and coll == "CAMPUS_LOCATIONS":
        b_num = m_b.group(1)
        blk_data = dl.get_block(b_num) or {}
        related_offices = [
            _format_entity_dict(o, "CAMPUS_OFFICES", dl)
            for o in blk_data.get("related_offices", [])
        ]
        related_staff = [
            {
                "id": p.get("id"),
                "name": p.get("name"),
                "role": p.get("role") or p.get("designation"),
                "department": p.get("department_or_subject"),
                "room": p.get("room"),
                "cabin": p.get("seating"),
                "office": p.get("office"),
                "code": p.get("location_notation"),
            }
            for p in blk_data.get("related_records", {}).get("persons", [])
        ]
        payload["related_offices"] = related_offices
        payload["residing_staff"] = related_staff
        payload["connected_walkways"] = blk_data.get("connected_walkways", [])
        payload["entities_for_cards"] = [entity] + related_offices
    else:
        # Attach verified nearby landmarks so Gemini describes where places actually are
        # instead of repeating vague labels like "Auditorium Complex" or "Ground Level".
        if entity.get("coordinates"):
            near = find_nearest(
                dl=dl,
                reference_place=entity["id"],
                exclude_ids=[entity["id"]],
                limit=4,
            )
            nearby_compact = [
                {
                    "id": n["id"],
                    "name": n["name"],
                    "type": n.get("type"),
                    "distance_m": n.get("distance_m"),
                }
                for n in near.get("results", [])
                if n.get("distance_m") is not None and n["distance_m"] > 0
            ][:4]
            if nearby_compact:
                payload["nearby_landmarks"] = nearby_compact
                loc_str = str(entity.get("location") or "").strip().lower()
                if loc_str in ("", "lpu campus", "ground level", "auditorium complex", "campus") or "complex" in loc_str:
                    payload["location_note"] = (
                        "Describe this place's location using nearby_landmarks and their approximate distances "
                        "instead of relying only on a vague label."
                    )
        payload["entities_for_cards"] = [entity]

    return payload


def get_block_connections(dl: CampusDataLoader, block: Optional[str] = None) -> Dict[str, Any]:
    """Returns verified indoor corridor/pathway connections from CAMPUS_BLOCK_CONNECTIONS."""
    if not block or not str(block).strip():
        return {"count": len(dl.connections), "connections": dl.connections}

    q = str(block).strip().lower()
    m_num = re.search(r"(\d{1,2})", q)
    needle = f"block {m_num.group(1)}" if m_num else q
    matched = [
        conn
        for conn in dl.connections
        if any(needle in str(b).lower() or (m_num and str(b).lower().endswith(f" {m_num.group(1)}")) for b in conn.get("blocks", []))
        or needle in str(conn.get("how", "")).lower()
    ]
    return {"block": block, "count": len(matched), "connections": matched}


def count_entities(dl: CampusDataLoader, entity_type: str, filter_value: Optional[str] = None) -> Dict[str, Any]:
    """Computes exact verified counts directly from js/data.js."""
    clean = (entity_type or "").strip().lower()

    # Distinguish pure Stationery Tuck Shops (4 in CAMPUS_OFFICES) vs UniMall
    if re.search(r"\b(tuck\s*shops?|stationer(?:y|ies)|stationery\s*shops?)\b", clean):
        shops = [
            _format_entity_dict(o, "CAMPUS_OFFICES", dl)
            for o in dl.offices
            if o.get("type") == "Stationery Tuck Shop"
        ]
        return {
            "entity": "stationery tuck shops",
            "count": len(shops),
            "items": [s["name"] for s in shops],
            "note": "UniMall also has stationery & books, in addition to these 4 basement tuck shops.",
            "entities": shops,
        }

    if re.search(r"\b(food\s*courts?|food\s*spots?|cafes?|dining|canteens?)\b", clean):
        foods = [
            _format_entity_dict(l, "CAMPUS_LOCATIONS", dl)
            for l in dl.locations
            if l.get("category") == "food" or l.get("type") == "Food Court"
        ]
        return {
            "entity": "food courts",
            "count": len(foods),
            "items": [f["name"] for f in foods],
            "entities": foods,
        }

    res = dl.count_campus_entities(entity_type, filter_key=("category" if filter_value else None), filter_val=filter_value)
    entities = [_format_entity_dict(e, e.get("source_collection", ""), dl) for e in res.get("entities", []) if isinstance(e, dict)]
    return {
        "entity": res.get("entity", entity_type),
        "count": res.get("count", 0),
        "items": res.get("items", []),
        "summary": res.get("summary", "").strip(),
        "entities": entities,
    }


def _short_place_label(name: str) -> str:
    """Shortens trailing campus tags like ' (CSE)' for compact route card titles."""
    clean = re.sub(r"\s*\((?:CSE|Admission Block|CSE - TPC / Placement Cell)\)\s*$", "", (name or "").strip(), flags=re.I)
    return clean.strip() or (name or "").strip()


def create_route(
    origin: str,
    destination: str,
    dl: CampusDataLoader,
    user_location: Optional[Dict[str, Any]] = None,
    stops: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Resolves origin, destination, and optional stops to verified campus coordinates, computes leg distances, and builds a SET_DIRECTIONS action."""
    def _resolve_endpoint(label: str) -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]], bool]:
        """Returns (endpoint_dict, entity_dict, is_gps_keyword)."""
        clean = (label or "").strip()
        if not clean or re.search(r"\b(?:my|current|your)\s+location\b|^here$|^me$", clean.lower()):
            if user_location and user_location.get("consented", True):
                lat, lng = user_location.get("lat"), user_location.get("lng")
                if lat is not None and lng is not None:
                    return {"lat": float(lat), "lng": float(lng), "label": "Your Location"}, None, True
            return None, None, True

        # Check Stage A first with strict/confidence guard (keeps typos like 'unimol' working!)
        strict_target = _extract_strict_numbered_target(clean)
        stage_a_hits, has_exact = stage_a_search(clean, dl, top_k=1)
        if strict_target:
            if stage_a_hits and has_exact and stage_a_hits[0][0].get("coordinates"):
                ent = stage_a_hits[0][0]
                return {"lat": ent["coordinates"][0], "lng": ent["coordinates"][1], "label": ent["name"]}, ent, False
            return None, None, False
        if stage_a_hits and (has_exact or stage_a_hits[0][1] >= 0.70) and stage_a_hits[0][0].get("coordinates"):
            ent = stage_a_hits[0][0]
            return {"lat": ent["coordinates"][0], "lng": ent["coordinates"][1], "label": ent["name"]}, ent, False

        # Fall back to hybrid vector search only when lexically plausible (blocks 'swimming pool' -> 'Sports Complex')
        hits = search_campus(clean, dl, top_k=1, allow_vector=True)["results"]
        if hits and hits[0].get("coordinates") and _query_matches_candidate_lexically(clean, hits[0], dl):
            ent = hits[0]
            return {"lat": ent["coordinates"][0], "lng": ent["coordinates"][1], "label": ent["name"]}, ent, False
        return None, None, False

    orig_ep, orig_ent, orig_is_gps = _resolve_endpoint(origin)
    dest_ep, dest_ent, dest_is_gps = _resolve_endpoint(destination)

    if not orig_is_gps and not orig_ep:
        return {
            "ok": False,
            "error": f"The location you provided could not be found in campus records: {origin}.",
        }

    if dest_is_gps or not dest_ep:
        return {
            "ok": False,
            "error": f"The location you provided could not be found in campus records: {destination}.",
        }

    safe_stops: List[str] = []
    if isinstance(stops, list):
        safe_stops = [str(s).strip() for s in stops if isinstance(s, (str, int, float)) and str(s).strip()][:3]

    resolved_stop_eps: List[Dict[str, Any]] = []
    resolved_stops: List[str] = []
    stop_entities: List[Dict[str, Any]] = []
    unresolved_stops: List[str] = []
    for s in safe_stops:
        s_ep, s_ent, s_is_gps = _resolve_endpoint(s)
        if not s_is_gps and s_ep:
            resolved_stop_eps.append(s_ep)
            resolved_stops.append(s_ep["label"])
            if s_ent:
                stop_entities.append(s_ent)
        else:
            unresolved_stops.append(s)

    # Option A (strict): reject route if any requested stop does not exist in js/data.js
    if unresolved_stops:
        missing_txt = ", ".join(unresolved_stops)
        return {
            "ok": False,
            "unresolved_stops": unresolved_stops,
            "error": f"The location you provided could not be found in campus records: {missing_txt}.",
        }

    on_campus = True
    notice = ""
    redirected_to_gate = False
    origin_required = orig_ep is None
    if orig_ep and orig_ep["label"] == "Your Location":
        on_campus = is_user_on_campus(orig_ep["lat"], orig_ep["lng"])
        if not on_campus:
            notice = OUTSIDE_CAMPUS_NOTICE
            # Redirect off-campus starting point to Main Gate (Students) unless destination itself is Main Gate
            dest_id = str((dest_ent or {}).get("id") or "").lower()
            if dest_id != "main-gate-students":
                mg_coords, mg_label = _main_gate_record(dl)
                if mg_coords:
                    orig_ep = {"lat": mg_coords[0], "lng": mg_coords[1], "label": mg_label}
                    redirected_to_gate = True
                    notice = f"{OUTSIDE_CAMPUS_NOTICE} Route below starts from {mg_label}."

    # Guard against meaningless A -> A self-routes when there are no stops
    if orig_ep and not resolved_stop_eps:
        same_id = bool(orig_ent and dest_ent and str(orig_ent.get("id", "")).lower() == str(dest_ent.get("id", "")).lower())
        same_coords = haversine_distance_m(orig_ep["lat"], orig_ep["lng"], dest_ep["lat"], dest_ep["lng"]) < 5.0
        if same_id or same_coords:
            return {
                "ok": True,
                "same_location": True,
                "origin": orig_ep["label"],
                "destination": dest_ep["label"],
                "note": "Origin and destination are the same place, so no route is needed.",
            }

    # Compute Haversine straight-line leg distances + rough campus walk estimate
    waypoints: List[Dict[str, Any]] = []
    if orig_ep:
        waypoints.append(orig_ep)
    waypoints.extend(resolved_stop_eps)
    waypoints.append(dest_ep)

    legs: List[Dict[str, Any]] = []
    total_distance_m = 0
    for i in range(len(waypoints) - 1):
        a_wp, b_wp = waypoints[i], waypoints[i + 1]
        leg_m = round(haversine_distance_m(a_wp["lat"], a_wp["lng"], b_wp["lat"], b_wp["lng"]))
        total_distance_m += leg_m
        legs.append({
            "from": a_wp["label"],
            "to": b_wp["label"],
            "distance_m": leg_m,
        })

    # ~1.25 walkway detour factor at ~75 m/min brisk campus walk (~1.0 m/s effective)
    est_walk_min = max(1, round((total_distance_m * 1.25) / 75)) if (not origin_required and total_distance_m > 0) else 0

    route_parts = [_short_place_label(orig_ep["label"])] if orig_ep else []
    route_parts.extend(_short_place_label(s) for s in resolved_stops)
    route_parts.append(_short_place_label(dest_ep["label"]))
    route_title = " → ".join(route_parts)

    route_card_meta = {
        "title": route_title,
        "origin_label": orig_ep["label"] if orig_ep else None,
        "origin_required": origin_required,
        "destination_label": dest_ep["label"],
        "destination_id": (dest_ent or {}).get("id"),
        "stops": resolved_stops,
        "legs": legs,
        "total_distance_m": None if origin_required else total_distance_m,
        "est_walk_min": None if origin_required else est_walk_min,
        "redirected_to_main_gate": redirected_to_gate,
    }

    action = {
        "action_type": "SET_DIRECTIONS",
        "start": orig_ep,
        "end": dest_ep,
        "stops": resolved_stops,
        "label": dest_ep["label"],
        "auto_execute": False,
    }
    return {
        "ok": True,
        "route_title": route_title,
        "origin": orig_ep["label"] if orig_ep else "User to select starting point on map",
        "origin_required": origin_required,
        "destination": dest_ep["label"],
        "stops": resolved_stops,
        "legs": legs,
        "total_distance_m": None if origin_required else total_distance_m,
        "est_walk_min": None if origin_required else est_walk_min,
        "distance_note": (
            "Starting point is missing; ask user to pick their starting point on the map or enable GPS."
            if origin_required
            else "Distances are straight-line estimates; actual walking path on map may be slightly longer."
        ),
        "on_campus": on_campus,
        "redirected_to_main_gate": redirected_to_gate,
        "outside_campus_notice": notice,
        "action": action,
        "route_card_meta": route_card_meta,
        "destination_entity": dest_ent,
        "origin_entity": orig_ent,
        "stop_entities": stop_entities,
    }


def _short_label(val: str, max_len: int = 34) -> str:
    s = re.sub(r"\s+", " ", str(val or "")).strip()
    if len(s) <= max_len:
        return s
    return s[: max_len - 1].rstrip() + "…"


def _friendly_category_phrase(cat: Optional[str], query: Optional[str] = None) -> Optional[str]:
    text = f"{cat or ''} {query or ''}".strip().lower()
    if not text:
        return None
    if any(w in text for w in ("health", "medical", "hospital", "clinic", "doctor", "sick", "fever", "hurt", "injur", "first aid")):
        return "medical service"
    if any(w in text for w in ("food", "dining", "cafe", "eat", "canteen", "snack", "meal", "hungry", "beverage")):
        return "food options"
    if any(w in text for w in ("stationery", "tuck", "print", "xerox", "photocopy", "notebook", "pen", "assignment")):
        return "printing & stationery shops"
    if any(w in text for w in ("atm", "bank", "cash", "withdraw")):
        return "ATM & banking records"
    if any(w in text for w in ("hostel", "apartment", "studio", "bh", "gh", "bs", "gs", "stay")):
        return "hostels"
    if any(w in text for w in ("auditorium", "audi", "unipolis", "event")):
        return "auditoriums"
    if any(w in text for w in ("lost", "found")):
        return "lost & found office"
    if any(w in text for w in ("quiet", "peace", "calm", "relax", "park")):
        return "quiet spots"
    if any(w in text for w in ("library", "study")):
        return "library details"
    if any(w in text for w in ("placement", "tpc", "career", "interview", "grievance", "dsr", "dsw")):
        return "student services & offices"
    if any(w in text for w in ("gate", "entry", "entrance")):
        return "campus gates"
    return None


def tool_status_label(name: str, args: Optional[Dict[str, Any]] = None) -> str:
    """Task-specific, user-friendly status label emitted over SSE while each tool executes."""
    a = args or {}
    if name == "search_campus":
        q = str(a.get("query") or "").strip()
        cat = str(a.get("category") or "").strip()
        phrase = _friendly_category_phrase(cat, q)
        if phrase:
            return f"Fetching location for {phrase}…"
        if q:
            return f"Searching campus records for “{_short_label(q, 28)}”…"
        return "Searching campus records…"

    if name == "find_nearest":
        cat = str(a.get("category") or "").strip()
        ref = str(a.get("reference_place") or "").strip()
        phrase = _friendly_category_phrase(cat)
        cat_txt = phrase or (cat if cat else "nearby landmark")
        if ref and not re.search(r"^(?:my|current|your|user)(?:\s+location)?$|^here$", ref.lower()):
            if phrase or cat:
                return f"Finding nearest {cat_txt} to {_short_label(ref, 22)}…"
            return f"Checking landmarks near {_short_label(ref, 24)}…"
        if phrase or cat:
            return f"Finding nearest {cat_txt}…"
        return "Checking your nearest campus landmark…"

    if name == "get_entity_details":
        target = _short_label(str(a.get("entity_id_or_name") or ""), 26).rstrip("…")
        return f"Checking details for {target}…" if target else "Checking location details…"

    if name == "get_block_connections":
        blk = str(a.get("block") or "").strip()
        return f"Checking indoor walkways for {_short_label(blk, 18).rstrip('…')}…" if blk else "Checking indoor corridors…"

    if name == "count_entities":
        etype = _short_label(str(a.get("entity_type") or "campus items"), 24).rstrip("…")
        return f"Counting campus {etype}…"

    if name == "create_route":
        orig = _short_place_label(str(a.get("origin") or "").strip())
        dest = _short_place_label(str(a.get("destination") or "").strip())
        stops = [_short_place_label(str(s)) for s in (a.get("stops") or [])[:3] if str(s).strip()]
        if dest:
            parts = ([orig] if orig and orig.lower() not in ("my location", "current location", "here") else []) + stops + [dest]
            route_preview = " → ".join(parts)
            return f"Preparing route: {_short_label(route_preview, 44).rstrip('…')}…"
        return "Preparing route…"

    return "Checking campus records…"


def execute_tool(
    name: str,
    args: Dict[str, Any],
    dl: CampusDataLoader,
    user_location: Optional[Dict[str, Any]] = None,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Executes one named campus tool.
    Returns (tool_response_dict, entities_discovered, map_actions_discovered).
    """
    a = args or {}
    entities: List[Dict[str, Any]] = []
    actions: List[Dict[str, Any]] = []

    try:
        if name == "search_campus":
            raw_excl = a.get("exclude_ids")
            excl = [str(x) for x in raw_excl if isinstance(x, (str, int, float))] if isinstance(raw_excl, list) else None
            res = search_campus(
                query=str(a.get("query") or ""),
                dl=dl,
                category=a.get("category"),
                exclude_ids=excl,
                top_k=_safe_int(a.get("top_k", 5), default=5, lo=1, hi=10),
            )
            entities.extend(res.get("results", []))
            return res, entities, actions

        if name == "find_nearest":
            raw_excl = a.get("exclude_ids")
            excl = [str(x) for x in raw_excl if isinstance(x, (str, int, float))] if isinstance(raw_excl, list) else None
            res = find_nearest(
                dl=dl,
                user_location=user_location,
                category=a.get("category"),
                reference_place=a.get("reference_place"),
                exclude_ids=excl,
                limit=_safe_int(a.get("limit", 3), default=3, lo=1, hi=5),
            )
            entities.extend(res.get("results", []))
            return res, entities, actions

        if name == "get_entity_details":
            res = get_entity_details(str(a.get("entity_id_or_name", "")), dl)
            entities.extend(res.get("entities_for_cards", []))
            return res, entities, actions

        if name == "get_block_connections":
            res = get_block_connections(dl, block=a.get("block"))
            return res, entities, actions

        if name == "count_entities":
            res = count_entities(dl, str(a.get("entity_type", "")), filter_value=a.get("filter_value"))
            # Make entities available in turn_entities (cards still gated by Gemini CARDS: & <= 3 rule)
            entities.extend(res.get("entities", []))
            compact = {k: v for k, v in res.items() if k != "entities"}
            if res.get("count", 0) <= 5:
                compact["entity_ids"] = [e["id"] for e in res.get("entities", []) if e.get("id")]
            return compact, entities, actions

        if name == "create_route":
            res = create_route(
                origin=str(a.get("origin", "my location")),
                destination=str(a.get("destination", "")),
                dl=dl,
                user_location=user_location,
                stops=a.get("stops"),
            )
            if res.get("ok"):
                action_payload = dict(res["action"])
                if res.get("route_card_meta"):
                    action_payload["_route_card_meta"] = res["route_card_meta"]
                actions.append(action_payload)
                if res.get("destination_entity"):
                    entities.append(res["destination_entity"])
                if res.get("origin_entity"):
                    entities.append(res["origin_entity"])
                entities.extend(res.get("stop_entities") or [])
            compact = {
                k: v
                for k, v in res.items()
                if k not in ("action", "route_card_meta", "destination_entity", "origin_entity", "stop_entities")
            }
            return compact, entities, actions

        return {"error": f"Unknown tool '{name}'."}, [], []
    except Exception as exc:
        logger.warning("[CampusTools] Tool '%s' failed: %s", name, exc)
        return {"error": f"Tool '{name}' encountered an internal error."}, [], []
