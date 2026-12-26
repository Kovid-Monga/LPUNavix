"""
api/agent.py — Parallel Native Tool-Calling Campus Agent (LPUNavix)
===================================================================
Replaces the legacy 14-step regex waterfall (preserved separately in
api/legacy/legacy_agent.py behind ENABLE_LEGACY_AGENT=true).

Flow:
  1. Build proper alternating multi-turn Gemini Contents + compact session state
     (gps_available, on_campus when consented, last_shown_entities).
  2. Native parallel tool-calling loop (max_rounds=5, budget=10s, smart per-call
     call_cache so partial overlap (a, b) -> (a, c) reuses 'a' and executes 'c').
  3. If Gemini picks 0 tools (greetings, moods like "i am feeling sleepy", off-topic),
     streams reply directly in 1 LLM call with 0 cards.
  4. If Gemini emits tool calls after brief pre-tool text, emits SSE "reset_text"
     and friendly "status" events while executing uncached tools in parallel.
  5. Strict backend card validation: allows ONLY IDs returned by tools in this turn
     or present in last_shown_entities, deduplicates by ID/name, enforces 1..3 cap
     (0 if > 3), and keeps all map actions auto_execute=False (buttons only).
  6. Option 2 offline fallback via gemini_client.format_offline_fallback() if Gemini
     is unavailable or errors before emitting output.
"""

from __future__ import annotations

import concurrent.futures
import json
import logging
import math
import re
import time
from typing import Any, Dict, Generator, List, Literal, Optional, Set, Tuple

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator

import api.gemini_client as gemini_client
from api.campus_tools import (
    _canonical_card_id,
    _main_gate_record,
    _normalize_text,
    execute_tool,
    get_coords,
    is_user_on_campus,
    OUTSIDE_CAMPUS_NOTICE,
    tool_status_label,
)
from api.data_loader import get_campus_data_loader

try:
    from google.genai import types
except ImportError:
    types = getattr(gemini_client, "types", None)

logger = logging.getLogger("lpunavix.agent")
logger.setLevel(logging.INFO)

router = APIRouter(tags=["Autonomous Campus Assistant (Tool-Calling Gemini)"])

MAX_TOOL_ROUNDS = 5
TOTAL_BUDGET_SECONDS = 14.0
MIN_ROUND_REMAINING_SECONDS = 1.8
MAX_HISTORY_TURNS = 12
MAX_TURN_CHARS = 1200


class UserLocation(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    accuracy_m: Optional[float] = Field(default=None, ge=0.0)
    consented: bool = True

    @field_validator("lat", "lng")
    @classmethod
    def _validate_finite_coord(cls, v: float) -> float:
        if not math.isfinite(v):
            raise ValueError("Coordinate must be a finite number.")
        return v

    @field_validator("accuracy_m")
    @classmethod
    def _validate_finite_accuracy(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and not math.isfinite(v):
            raise ValueError("Accuracy must be a finite number.")
        return v


class MapAction(BaseModel):
    action_type: Literal["SET_DIRECTIONS", "FLY_TO_LOCATION", "SET_MAP_VIEW", "HIGHLIGHT_KART"]
    coordinates: Optional[List[float]] = None
    label: Optional[str] = None
    start: Optional[Dict[str, Any]] = None
    end: Optional[Dict[str, Any]] = None
    stops: Optional[List[str]] = None
    auto_execute: bool = False


class AgentChatRequest(BaseModel):
    message: str
    history: Optional[List[Dict[str, Any]]] = None
    last_entity: Optional[Dict[str, Any]] = None
    last_shown_entities: Optional[List[Dict[str, Any]]] = None
    user_location: Optional[UserLocation] = None


class LocationCard(BaseModel):
    id: Optional[str] = None
    title: str
    subtitle: Optional[str] = None
    location: Optional[str] = None
    code: Optional[str] = None
    hours: Optional[str] = None
    category: Optional[str] = None
    coordinates: Optional[List[float]] = None
    actions: Optional[List[MapAction]] = None


class AgentChatResponse(BaseModel):
    reply: str
    location_card: Optional[LocationCard] = None
    location_cards: Optional[List[LocationCard]] = None
    actions: List[MapAction] = []
    suggestions: List[str] = []
    last_entity: Optional[Dict[str, Any]] = None
    last_shown_entities: Optional[List[Dict[str, Any]]] = None


def _user_loc_dict(user_location: Optional[UserLocation]) -> Optional[Dict[str, Any]]:
    if not user_location or not user_location.consented:
        return None
    if user_location.lat is None or user_location.lng is None:
        return None
    return {
        "lat": float(user_location.lat),
        "lng": float(user_location.lng),
        "accuracy_m": user_location.accuracy_m,
        "consented": True,
    }


def _make_call_key(name: str, args: Dict[str, Any]) -> str:
    canonical = json.dumps(args or {}, sort_keys=True, ensure_ascii=False)
    return f"{name}:{canonical}"


def _build_session_state_note(
    user_loc: Optional[Dict[str, Any]],
    last_shown_entities: List[Dict[str, Any]],
) -> str:
    if user_loc:
        on_campus = is_user_on_campus(user_loc["lat"], user_loc["lng"])
        gps_info: Dict[str, Any] = {
            "gps_available": True,
            "on_campus": on_campus,
        }
        if not on_campus:
            gps_info["outside_campus_notice"] = OUTSIDE_CAMPUS_NOTICE
    else:
        gps_info = {"gps_available": False}

    shown_compact = [
        {
            k: e[k]
            for k in ("id", "name", "category", "type", "location", "hours", "code")
            if e.get(k)
        }
        for e in (last_shown_entities or [])[:6]
        if e.get("id") or e.get("name")
    ]
    state = {
        **gps_info,
        "last_shown_entities": shown_compact,
    }
    return f"[Session State — do not repeat raw JSON to user]\n{json.dumps(state, ensure_ascii=False)}"


def _build_contents(
    message: str,
    history: Optional[List[Dict[str, Any]]],
    user_loc: Optional[Dict[str, Any]],
    last_shown_entities: List[Dict[str, Any]],
) -> List[Any]:
    """Builds proper alternating user/model Content objects without 160-char truncation."""
    contents: List[Any] = []
    turns = list(history or [])[-MAX_HISTORY_TURNS:]

    # Avoid duplicating the current user message if frontend already pushed it onto history
    if turns:
        last_role = str(turns[-1].get("role", "")).lower()
        last_text = str(turns[-1].get("content", "")).strip()
        if last_role == "user" and last_text == message.strip():
            turns = turns[:-1]

    def _make_content(role: str, text: str) -> Any:
        if types is not None and hasattr(types, "Content") and hasattr(types, "Part"):
            return types.Content(role=role, parts=[types.Part.from_text(text=text)])
        return {"role": role, "parts": [{"text": text}]}

    for t in turns:
        role_raw = str(t.get("role", "user")).lower()
        role = "model" if role_raw in ("assistant", "bot", "model") else "user"
        text = str(t.get("content", "")).strip()
        if not text:
            continue
        if len(text) > MAX_TURN_CHARS:
            text = text[: MAX_TURN_CHARS - 3] + "..."
        contents.append(_make_content(role, text))

    state_note = _build_session_state_note(user_loc, last_shown_entities)
    user_prompt = f"{state_note}\n\nUser message: {message.strip()}"
    contents.append(_make_content("user", user_prompt))
    return contents


def _parse_model_output(
    raw_reply: str,
    default_questions: Optional[List[str]] = None,
) -> Tuple[str, List[str], List[str]]:
    """
    Extracts (clean_reply, suggestions[:2], selected_card_ids) from model output.
    Strips CARDS:, Q1:/Q2:, and raw lat/lng coordinates.
    """
    selected_card_ids: List[str] = []
    text = (raw_reply or "").replace("\r\n", "\n").strip()

    # 1. Extract CARDS: directive anywhere on its own line
    m_cards = re.search(r"(?im)(?:^|\n)\s*CARDS?\s*:\s*(\[[^\]]*\]|[^\r\n]+)", text)
    if m_cards:
        card_content = m_cards.group(1).strip()
        text = re.sub(r"(?im)(?:^|\n)\s*CARDS?\s*:[^\r\n]*", "", text).strip()
        if card_content.lower() not in ("none", "no", "null", "[]", "n/a", "no_card", "false"):
            raw_tokens = re.findall(r"[\w\-]+", card_content)
            selected_card_ids = [
                t for t in raw_tokens if t.lower() not in ("cards", "card", "none", "null", "and")
            ]

    # 2. Extract Q1 / Q2
    m_q1 = re.search(r"(?im)(?:^|\n)\s*(?:Q1|Question\s*1)\s*[:\-]\s*(.+?)(?=\n|$)", text)
    m_q2 = re.search(r"(?im)(?:^|\n)\s*(?:Q2|Question\s*2)\s*[:\-]\s*(.+?)(?=\n|$)", text)
    q1 = m_q1.group(1).strip() if m_q1 else None
    q2 = m_q2.group(1).strip() if m_q2 else None

    # Strip headers / Q lines
    text = re.sub(r"^(?:reply|assistant|response|answer)\b[:\s\-]*", "", text, flags=re.I).strip()
    text = re.sub(r"(?im)(?:\n\s*)(?:suggested\s+|follow[\-\s]?up\s+)+questions?[\s:]*$", "", text).strip()
    text = re.sub(r"(?is)(?:\n\s*)(?:q1|q2|question\s*1|question\s*2)\s*[:\-].*$", "", text).strip()
    text = gemini_client._clean_coordinates_from_text(text)

    def _clean_chip(q_str: Optional[str]) -> Optional[str]:
        if not q_str:
            return None
        q = q_str.strip().split("\n")[0].strip().strip('"\'`')
        words = q.split()
        if len(words) < 2 or len(words) > 12:
            return None
        return q

    suggestions: List[str] = []
    for raw_q in (q1, q2):
        cq = _clean_chip(raw_q)
        if cq and cq not in suggestions:
            suggestions.append(cq)
    if len(suggestions) < 2 and default_questions:
        for dq in default_questions:
            if len(suggestions) >= 2:
                break
            if dq not in suggestions:
                suggestions.append(dq)

    return text, suggestions[:2], selected_card_ids


def _build_card_from_entity(
    ent: Dict[str, Any],
    user_loc: Optional[Dict[str, Any]],
) -> LocationCard:
    name = ent.get("name") or "Campus Location"
    coords = get_coords(ent)
    actions: List[MapAction] = []
    if coords:
        actions.append(
            MapAction(
                action_type="FLY_TO_LOCATION",
                coordinates=coords,
                label=name,
                auto_execute=False,
            )
        )
        start_ep: Optional[Dict[str, Any]] = None
        if user_loc:
            if is_user_on_campus(user_loc["lat"], user_loc["lng"]) or str(ent.get("id") or "").lower() == "main-gate-students":
                start_ep = {"lat": user_loc["lat"], "lng": user_loc["lng"], "label": "Your Location"}
            else:
                mg_coords, mg_label = _main_gate_record(get_campus_data_loader())
                if mg_coords:
                    start_ep = {"lat": mg_coords[0], "lng": mg_coords[1], "label": mg_label}
        actions.append(
            MapAction(
                action_type="SET_DIRECTIONS",
                start=start_ep,
                end={"lat": coords[0], "lng": coords[1], "label": name},
                label=name,
                auto_execute=False,
            )
        )

    subtitle = ent.get("type") or ent.get("category") or "Campus Facility"
    dist_m = ent.get("distance_m")
    if dist_m is not None:
        subtitle = f"{subtitle} (~{round(float(dist_m))}m away)"

    return LocationCard(
        id=ent.get("id"),
        title=name,
        subtitle=subtitle,
        location=ent.get("location") or "LPU Campus",
        code=ent.get("code"),
        hours=ent.get("hours") or "Open on Campus Schedule",
        category=ent.get("category") or "others",
        coordinates=coords,
        actions=actions,
    )


def _build_route_card(
    route_meta: Dict[str, Any],
    route_action: MapAction,
) -> LocationCard:
    """Builds a dedicated route card (title: 'Origin → Stop → Destination') carrying exact start/stops/end."""
    title = str(route_meta.get("title") or route_action.label or "Campus Route")
    total_m = route_meta.get("total_distance_m")
    walk_min = route_meta.get("est_walk_min")
    legs = route_meta.get("legs") or []

    subtitle_parts: List[str] = []
    if route_meta.get("origin_required"):
        subtitle = "Pick your starting point on map"
    else:
        if total_m:
            subtitle_parts.append(f"~{round(float(total_m))}m straight-line")
        if walk_min:
            subtitle_parts.append(f"~{int(walk_min)} min walk")
        subtitle = " · ".join(subtitle_parts) if subtitle_parts else "Campus Route"

    if len(legs) > 1:
        leg_strs = [f"{leg['from']} → {leg['to']} (~{leg['distance_m']}m)" for leg in legs if leg.get("from") and leg.get("to")]
        loc_text = " · ".join(leg_strs)
    elif len(legs) == 1:
        leg = legs[0]
        loc_text = f"From {leg['from']} to {leg['to']}"
    else:
        loc_text = title

    if route_meta.get("redirected_to_main_gate"):
        loc_text = f"Starts at Main Gate (GPS outside campus) · {loc_text}"

    end_coords = None
    if isinstance(route_action.end, dict) and route_action.end.get("lat") is not None and route_action.end.get("lng") is not None:
        end_coords = [float(route_action.end["lat"]), float(route_action.end["lng"])]

    dest_id = str(route_meta.get("destination_id") or "dest")
    return LocationCard(
        id=f"route-{dest_id}",
        title=title,
        subtitle=subtitle,
        location=loc_text,
        code=None,
        hours=None,
        category="route",
        coordinates=end_coords,
        actions=[route_action],
    )


def _synthesize_online_reply(
    msg: str,
    call_cache: Dict[str, Dict[str, Any]],
    user_loc: Optional[Dict[str, Any]],
    prior_shown: List[Dict[str, Any]],
    timeout_sec: float,
) -> Generator[str, None, None]:
    """
    Clean Gemini synthesis call WITH NO tools/tool_config when online Gemini
    emitted empty text in calling_mode='NONE' or hit round limits.
    Never drops into offline fallback just because a record was missing!
    """
    compact_findings = list(call_cache.values())[:8]
    state_note = _build_session_state_note(user_loc, prior_shown)
    synthesis_prompt = (
        f"{state_note}\n\n"
        f"User message: {msg}\n\n"
        f"Verified tool findings collected this turn:\n"
        f"{json.dumps(compact_findings, ensure_ascii=False)[:6000]}\n\n"
        "Write a helpful, warm, conversational reply grounded strictly in the findings above. "
        "Cover every part that HAS verified results, and honestly tell the user if any requested "
        "item/service is not listed in official LPU campus records (never invent missing places). "
        "Finish with a single `CARDS: [id1, id2]` (or `CARDS: none`) line and `Q1:` / `Q2:` chips."
    )
    contents = [{
        "role": "user",
        "parts": [{"text": synthesis_prompt}],
    }]
    if types is not None and hasattr(types, "Content") and hasattr(types, "Part"):
        contents = [types.Content(role="user", parts=[types.Part.from_text(text=synthesis_prompt)])]

    for tag, val in gemini_client.generate_turn_stream(
        contents=contents,
        system_instruction=gemini_client.TOOL_SYSTEM_INSTRUCTION,
        tools=None,
        calling_mode="AUTO",
        timeout_sec=max(4.0, timeout_sec),
    ):
        if tag == "text":
            yield val


def validate_and_build_cards(
    selected_ids: List[str],
    allowed_entities: List[Dict[str, Any]],
    user_loc: Optional[Dict[str, Any]],
    force_if_empty_route_dest: Optional[Dict[str, Any]] = None,
    route_cards_info: Optional[List[Tuple[Dict[str, Any], MapAction]]] = None,
) -> List[LocationCard]:
    """
    Strict backend card validator (no reply-text alias scanner!):
      - Only accepts IDs present in allowed_entities (this turn's tool outputs + last_shown_entities).
      - When create_route() produced verified route(s), builds dedicated Route Cards
        (title: 'Origin → Stop → Destination') carrying exact start/stops/end actions
        instead of overwriting them with a bare 'Your Location -> dest' entity card.
      - Rolls TPC floor sub-records up to office-tpc-32.
      - Deduplicates by ID and normalized name.
      - Enforces UI cap: 1..3 individual cards; 0 if > 3 or 0.
      - All map actions strictly auto_execute=False.
    """
    built_route_cards: List[LocationCard] = []
    route_dest_ids: Set[str] = set()
    route_dest_names: Set[str] = set()
    seen_route_titles: Set[str] = set()

    for r_meta, r_act in (route_cards_info or []):
        r_title_key = _normalize_text(str(r_meta.get("title") or ""))
        if r_title_key and r_title_key in seen_route_titles:
            continue
        if r_title_key:
            seen_route_titles.add(r_title_key)
        built_route_cards.append(_build_route_card(r_meta, r_act))
        did = str(r_meta.get("destination_id") or "").strip().lower()
        if did:
            route_dest_ids.add(_canonical_card_id(did))
        dlabel = _normalize_text(str(r_meta.get("destination_label") or ""))
        if dlabel:
            route_dest_names.add(dlabel)
        # Also suppress bare duplicate cards for the route's own origin & intermediate stops
        olabel = _normalize_text(str(r_meta.get("origin_label") or ""))
        if olabel and olabel != "your location":
            route_dest_names.add(olabel)
        for st_lbl in (r_meta.get("stops") or []):
            st_norm = _normalize_text(str(st_lbl))
            if st_norm:
                route_dest_names.add(st_norm)

    allow_map: Dict[str, Dict[str, Any]] = {}
    for ent in allowed_entities:
        eid = str(ent.get("id") or "").strip().lower()
        if eid:
            canon = _canonical_card_id(eid)
            # Prefer concrete location/office entries over duplicate group entries
            if canon not in allow_map or ent.get("collection") in ("CAMPUS_LOCATIONS", "CAMPUS_OFFICES"):
                allow_map[canon] = ent
                allow_map[eid] = ent

    ids_to_use = list(selected_ids or [])
    if not ids_to_use and not built_route_cards and force_if_empty_route_dest and force_if_empty_route_dest.get("id"):
        ids_to_use = [str(force_if_empty_route_dest["id"])]

    chosen: List[Dict[str, Any]] = []
    chosen_idx_by_name: Dict[str, int] = {}
    seen_ids: Set[str] = set()

    def _prio(ent: Dict[str, Any]) -> int:
        return {
            "CAMPUS_LOCATIONS": 3,
            "CAMPUS_OFFICES": 3,
            "CAMPUS_PERSONS": 2,
            "CAMPUS_GROUPS": 1,
        }.get(ent.get("collection", ""), 1)

    for raw_id in ids_to_use:
        cid = _canonical_card_id(raw_id)
        if not cid or cid in ("none", "no", "null", "false", "n/a"):
            continue
        ent = allow_map.get(cid)
        if not ent:
            # Reject hallucinated / unretrieved entity IDs!
            continue
        canon_ent_id = _canonical_card_id(str(ent.get("id") or cid))
        nkey = _normalize_text(ent.get("name", ""))
        # Avoid duplicating a bare entity card whose exact destination already has a full Route Card
        if canon_ent_id in route_dest_ids or (nkey and nkey in route_dest_names):
            continue
        if canon_ent_id in seen_ids:
            continue
        if nkey and nkey in chosen_idx_by_name:
            prev_idx = chosen_idx_by_name[nkey]
            if _prio(ent) > _prio(chosen[prev_idx]):
                chosen[prev_idx] = ent
                seen_ids.add(canon_ent_id)
            continue
        seen_ids.add(canon_ent_id)
        if nkey:
            chosen_idx_by_name[nkey] = len(chosen)
        chosen.append(ent)

    all_cards: List[LocationCard] = list(built_route_cards) + [
        _build_card_from_entity(ent, user_loc) for ent in chosen
    ]
    if len(all_cards) == 0 or len(all_cards) > 3:
        return []
    return all_cards


def _serialize_model_parts(raw_parts: List[Any]) -> Any:
    if types is not None and hasattr(types, "Content"):
        return types.Content(role="model", parts=raw_parts)
    return {"role": "model", "parts": raw_parts}


def _serialize_function_responses(responses: List[Tuple[str, Dict[str, Any]]]) -> Any:
    if types is not None and hasattr(types, "Content") and hasattr(types, "Part") and hasattr(types.Part, "from_function_response"):
        parts = [types.Part.from_function_response(name=name, response=resp) for name, resp in responses]
        return types.Content(role="user", parts=parts)
    return {
        "role": "user",
        "parts": [{"function_response": {"name": name, "response": resp}} for name, resp in responses],
    }


def _run_tool_loop_events(
    message: str,
    user_location: Optional[UserLocation] = None,
    last_entity: Optional[Dict[str, Any]] = None,
    last_shown_entities: Optional[List[Dict[str, Any]]] = None,
    history: Optional[List[Dict[str, Any]]] = None,
) -> Generator[Dict[str, Any], None, None]:
    """
    Core streaming generator yielding SSE event dicts:
      - {"type": "init", ...}
      - {"type": "status", "text": "..."}
      - {"type": "reset_text"}
      - {"type": "chunk", "text": "..."}
      - {"type": "done", ...}
    """
    dl = get_campus_data_loader()
    msg = (message or "").strip()
    user_loc = _user_loc_dict(user_location)

    # Seed prior entities so follow-ups ("the second one", "its hours", "take me there") resolve cleanly
    prior_shown: List[Dict[str, Any]] = list(last_shown_entities or [])
    if not prior_shown and last_entity:
        prior_shown = [last_entity]

    if not msg:
        welcome = "Hey there! 😊 I'm your LPUNavix Campus Buddy. Ask me about blocks, food courts, hostels, faculty cabins, indoor corridors, or directions! 🗺️✨"
        sugs = ["Find the nearest food court", "Show quiet spots on campus"]
        yield {"type": "init", "location_card": None, "location_cards": [], "actions": [], "last_entity": last_entity, "last_shown_entities": prior_shown}
        yield {"type": "chunk", "text": welcome}
        yield {"type": "done", "reply": welcome, "suggestions": sugs, "location_card": None, "location_cards": [], "actions": [], "last_entity": last_entity, "last_shown_entities": prior_shown}
        return

    yield {
        "type": "init",
        "location_card": None,
        "location_cards": [],
        "actions": [],
        "last_entity": last_entity,
        "last_shown_entities": prior_shown,
    }

    tools = gemini_client.build_tool_declarations()
    contents = _build_contents(msg, history, user_loc, prior_shown)

    call_cache: Dict[str, Dict[str, Any]] = {}
    turn_entities: List[Dict[str, Any]] = []
    turn_actions: List[MapAction] = []
    turn_route_cards: List[Tuple[Dict[str, Any], MapAction]] = []
    last_route_dest_entity: Optional[Dict[str, Any]] = None
    final_text_buffer: List[str] = []
    deadline = time.monotonic() + TOTAL_BUDGET_SECONDS
    used_offline_fallback = False
    api_failed = False
    offline_cards_entities: List[Dict[str, Any]] = []

    try:
        needs_forced_final = False

        for round_idx in range(MAX_TOOL_ROUNDS):
            remaining = deadline - time.monotonic()
            if round_idx > 0 and remaining <= MIN_ROUND_REMAINING_SECONDS:
                needs_forced_final = True
                break

            round_timeout = max(2.5, min(gemini_client.MODEL_TIMEOUT_SECONDS, remaining))
            round_text: List[str] = []
            round_calls: List[Dict[str, Any]] = []
            raw_model_parts: List[Any] = []

            for tag, val in gemini_client.generate_turn_stream(
                contents=contents,
                system_instruction=gemini_client.TOOL_SYSTEM_INSTRUCTION,
                tools=tools,
                calling_mode="AUTO",
                timeout_sec=round_timeout,
            ):
                if tag == "text":
                    round_text.append(val)
                    yield {"type": "chunk", "text": val}
                elif tag == "model_parts":
                    raw_model_parts = val
                elif tag == "function_calls":
                    round_calls = val

            # Case A: Gemini picked 0 tools -> done immediately! (1 LLM call for greetings/mood/off-topic!)
            if not round_calls:
                final_text_buffer = round_text
                needs_forced_final = False
                break

            # Case B: Gemini emitted brief pre-tool filler text before calling tools -> clear it cleanly (A3)!
            if round_text:
                yield {"type": "reset_text"}

            # Smart per-call duplicate tool-call guard (partial overlap (a,b)->(a,c) reuses 'a' and runs 'c')
            uncached_calls: List[Dict[str, Any]] = []
            call_keys: List[str] = []
            for call in round_calls:
                key = _make_call_key(call["name"], call.get("args") or {})
                call_keys.append(key)
                if key not in call_cache:
                    uncached_calls.append(call)

            if not uncached_calls:
                # 100% of requested calls were already fetched -> stop looping and force final answer
                needs_forced_final = True
                break

            # Execute ONLY uncached calls in parallel & stream specific task-level SSE status steps
            fresh_results: Dict[str, Tuple[Dict[str, Any], List[Dict[str, Any]], List[Dict[str, Any]]]] = {}
            unique_uncached: List[Tuple[str, Dict[str, Any]]] = []
            seen_uk: Set[str] = set()
            for c in uncached_calls:
                ck = _make_call_key(c["name"], c.get("args") or {})
                if ck not in seen_uk:
                    seen_uk.add(ck)
                    unique_uncached.append((ck, c))

            step_items = [
                {"key": ck, "label": tool_status_label(c["name"], c.get("args")), "done": False}
                for ck, c in unique_uncached
            ]
            yield {
                "type": "status",
                "text": step_items[0]["label"],
                "steps": [dict(s) for s in step_items],
            }

            if len(unique_uncached) == 1:
                ck, c = unique_uncached[0]
                fresh_results[ck] = execute_tool(c["name"], c.get("args") or {}, dl, user_loc)
                step_items[0]["done"] = True
                yield {
                    "type": "status",
                    "text": step_items[0]["label"],
                    "steps": [dict(s) for s in step_items],
                }
            else:
                step_idx_by_key = {s["key"]: i for i, s in enumerate(step_items)}
                with concurrent.futures.ThreadPoolExecutor(max_workers=min(6, len(unique_uncached))) as pool:
                    fut_map = {
                        pool.submit(execute_tool, c["name"], c.get("args") or {}, dl, user_loc): ck
                        for ck, c in unique_uncached
                    }
                    for fut in concurrent.futures.as_completed(fut_map):
                        ck = fut_map[fut]
                        fresh_results[ck] = fut.result()
                        if ck in step_idx_by_key:
                            step_items[step_idx_by_key[ck]]["done"] = True
                        next_pending = next((s["label"] for s in step_items if not s["done"]), None)
                        yield {
                            "type": "status",
                            "text": next_pending or "Putting everything together…",
                            "steps": [dict(s) for s in step_items],
                        }

            # Store fresh results + build ordered function response parts
            fn_responses: List[Tuple[str, Dict[str, Any]]] = []
            for call, key in zip(round_calls, call_keys):
                if key in call_cache:
                    # Reused instantly without re-running!
                    cached_payload = {"cached": True, "note": "Already fetched earlier; use this result.", **call_cache[key]}
                    fn_responses.append((call["name"], cached_payload))
                else:
                    res_dict, found_ents, found_acts = fresh_results[key]
                    call_cache[key] = res_dict
                    turn_entities.extend(found_ents)
                    for raw_act in found_acts:
                        act_copy = dict(raw_act)
                        route_meta = act_copy.pop("_route_card_meta", None)
                        ma = MapAction(**act_copy)
                        turn_actions.append(ma)
                        if ma.action_type == "SET_DIRECTIONS":
                            if route_meta:
                                turn_route_cards.append((route_meta, ma))
                            if found_ents:
                                last_route_dest_entity = found_ents[0]
                    fn_responses.append((call["name"], res_dict))

            # Preserve exact raw model parts (incl. thought_signature if present)
            if raw_model_parts:
                contents.append(_serialize_model_parts(raw_model_parts))
            contents.append(_serialize_function_responses(fn_responses))
            needs_forced_final = True

        # Forced final answer when loop hit max_rounds, budget, or 100%-duplicate break
        if needs_forced_final:
            yield {"type": "status", "text": "Writing answer…"}
            final_timeout = max(3.5, min(gemini_client.MODEL_TIMEOUT_SECONDS, max(3.5, deadline - time.monotonic())))
            forced_text: List[str] = []
            for tag, val in gemini_client.generate_turn_stream(
                contents=contents,
                system_instruction=gemini_client.TOOL_SYSTEM_INSTRUCTION,
                tools=tools,
                calling_mode="NONE",
                timeout_sec=final_timeout,
            ):
                if tag == "text":
                    forced_text.append(val)
                    yield {"type": "chunk", "text": val}
            final_text_buffer = forced_text

        # Online empty-response guard: if Gemini responded online with empty text (common quirk
        # in calling_mode='NONE' on -lite models), synthesize cleanly with tools=None instead
        # of falling into the offline fallback template!
        if not "".join(final_text_buffer).strip():
            logger.info("[Agent] Online turn returned empty text; retrying clean synthesis with tools=None.")
            yield {"type": "status", "text": "Finalizing response…"}
            synth_text: List[str] = []
            for chunk in _synthesize_online_reply(
                msg=msg,
                call_cache=call_cache,
                user_loc=user_loc,
                prior_shown=prior_shown,
                timeout_sec=max(4.5, gemini_client.MODEL_TIMEOUT_SECONDS),
            ):
                synth_text.append(chunk)
                yield {"type": "chunk", "text": chunk}
            final_text_buffer = synth_text

    except Exception as exc:
        logger.warning("[Agent] Online tool-calling failed, using Option 2 offline fallback: %s", gemini_client._summarize_error(exc))
        api_failed = True
        used_offline_fallback = True
        fb_reply, offline_cards_entities = gemini_client.format_offline_fallback(msg, dl, user_loc)
        yield {"type": "reset_text"}
        yield {"type": "chunk", "text": fb_reply}
        final_text_buffer = [fb_reply]

    raw_full = "".join(final_text_buffer).strip()
    if not raw_full:
        # Even the clean online synthesis produced nothing — last-resort offline fallback
        if not api_failed:
            logger.warning("[Agent] Clean online synthesis also returned empty text; falling back.")
        used_offline_fallback = True
        fb_reply, offline_cards_entities = gemini_client.format_offline_fallback(msg, dl, user_loc)
        raw_full = fb_reply
        yield {"type": "chunk", "text": fb_reply}

    clean_reply, suggestions, selected_card_ids = _parse_model_output(
        raw_full,
        default_questions=None,
    )

    # Strict backend validation & card building (NO reply-text alias scan!)
    if used_offline_fallback:
        cards = validate_and_build_cards(
            [e["id"] for e in offline_cards_entities if e.get("id")],
            offline_cards_entities,
            user_loc,
        )
        all_allowed = offline_cards_entities
    else:
        all_allowed = turn_entities + prior_shown
        cards = validate_and_build_cards(
            selected_card_ids,
            all_allowed,
            user_loc,
            force_if_empty_route_dest=last_route_dest_entity,
            route_cards_info=turn_route_cards,
        )

    # Build updated session entity tracking (store real campus entity IDs, not synthetic 'route-*' card IDs)
    next_shown: List[Dict[str, Any]] = []
    seen_next: Set[str] = set()
    for c in cards:
        if c.id and not c.id.startswith("route-") and c.id.lower() not in seen_next:
            seen_next.add(c.id.lower())
            next_shown.append({
                "id": c.id,
                "name": c.title,
                "category": c.category,
                "location": c.location,
                "hours": c.hours,
                "code": c.code,
                "coordinates": c.coordinates,
            })
    if not next_shown or turn_route_cards:
        for e in turn_entities[:6]:
            eid = str(e.get("id") or "").lower()
            if eid and eid not in seen_next:
                seen_next.add(eid)
                next_shown.append({
                    k: e[k]
                    for k in ("id", "name", "category", "type", "location", "hours", "code", "coordinates")
                    if e.get(k) is not None
                })
    if not next_shown:
        next_shown = prior_shown[:6]

    next_last_entity = next_shown[0] if next_shown else last_entity
    primary_card = cards[0] if len(cards) == 1 else None

    yield {
        "type": "done",
        "reply": clean_reply,
        "suggestions": suggestions,
        "location_card": primary_card.model_dump() if primary_card else None,
        "location_cards": [c.model_dump() for c in cards],
        "actions": [a.model_dump() for a in turn_actions],
        "last_entity": next_last_entity,
        "last_shown_entities": next_shown[:6],
    }


def run_campus_agent(
    message: str,
    user_location: Optional[UserLocation] = None,
    last_entity: Optional[Dict[str, Any]] = None,
    last_shown_entities: Optional[List[Dict[str, Any]]] = None,
    history: Optional[List[Dict[str, Any]]] = None,
    stream: bool = False,
) -> Any:
    """Entry point for both streaming SSE and non-streaming JSON chat endpoints."""
    events = _run_tool_loop_events(
        message=message,
        user_location=user_location,
        last_entity=last_entity,
        last_shown_entities=last_shown_entities,
        history=history,
    )
    if stream:
        def _sse():
            for evt in events:
                yield f"data: {json.dumps(evt, ensure_ascii=False)}\n\n"
        return _sse()

    final_evt: Dict[str, Any] = {}
    for evt in events:
        if evt.get("type") == "done":
            final_evt = evt

    raw_cards = final_evt.get("location_cards") or []
    cards = [LocationCard(**c) for c in raw_cards] if raw_cards else None
    primary = LocationCard(**final_evt["location_card"]) if final_evt.get("location_card") else None
    actions = [MapAction(**a) for a in (final_evt.get("actions") or [])]

    return AgentChatResponse(
        reply=final_evt.get("reply", ""),
        location_card=primary,
        location_cards=cards,
        actions=actions,
        suggestions=final_evt.get("suggestions") or [],
        last_entity=final_evt.get("last_entity"),
        last_shown_entities=final_evt.get("last_shown_entities"),
    )


@router.post("/api/agent/chat", response_model=AgentChatResponse)
def chat_endpoint(req: AgentChatRequest):
    """Primary non-streaming endpoint for the LPUNavix Tool-Calling Campus Agent."""
    if not req.message or not req.message.strip():
        raise HTTPException(status_code=400, detail="Query message cannot be empty.")
    try:
        return run_campus_agent(
            message=req.message,
            user_location=req.user_location,
            last_entity=req.last_entity,
            last_shown_entities=req.last_shown_entities,
            history=req.history,
            stream=False,
        )
    except Exception as e:
        logger.error("[chat_endpoint] Unhandled error: %s", e, exc_info=True)
        dl = get_campus_data_loader()
        fb_reply, fb_ents = gemini_client.format_offline_fallback(req.message, dl, _user_loc_dict(req.user_location))
        cards = validate_and_build_cards([e["id"] for e in fb_ents if e.get("id")], fb_ents, _user_loc_dict(req.user_location))
        return AgentChatResponse(
            reply=fb_reply,
            location_card=(cards[0] if len(cards) == 1 else None),
            location_cards=(cards or None),
            actions=[],
            suggestions=[],
            last_entity=req.last_entity,
            last_shown_entities=req.last_shown_entities,
        )


@router.post("/api/agent/chat/stream")
def chat_stream_endpoint(req: AgentChatRequest):
    """Primary SSE streaming endpoint for the LPUNavix Tool-Calling Campus Agent."""
    if not req.message or not req.message.strip():
        raise HTTPException(status_code=400, detail="Query message cannot be empty.")
    try:
        event_gen = run_campus_agent(
            message=req.message,
            user_location=req.user_location,
            last_entity=req.last_entity,
            last_shown_entities=req.last_shown_entities,
            history=req.history,
            stream=True,
        )
        return StreamingResponse(
            event_gen,
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )
    except Exception as e:
        logger.error("[chat_stream_endpoint] Unhandled error: %s", e, exc_info=True)
        dl = get_campus_data_loader()
        fb_reply, fb_ents = gemini_client.format_offline_fallback(req.message, dl, _user_loc_dict(req.user_location))
        cards = validate_and_build_cards([e["id"] for e in fb_ents if e.get("id")], fb_ents, _user_loc_dict(req.user_location))

        def _err_stream():
            yield f"data: {json.dumps({'type': 'init', 'location_card': None, 'location_cards': [], 'actions': [], 'last_entity': req.last_entity})}\n\n"
            yield f"data: {json.dumps({'type': 'chunk', 'text': fb_reply})}\n\n"
            yield f"data: {json.dumps({'type': 'done', 'reply': fb_reply, 'suggestions': [], 'location_card': (cards[0].model_dump() if len(cards) == 1 else None), 'location_cards': [c.model_dump() for c in cards], 'actions': []})}\n\n"

        return StreamingResponse(_err_stream(), media_type="text/event-stream")
