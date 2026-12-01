import concurrent.futures
import logging
import os
import queue
import re
import threading
import time
from pathlib import Path
from typing import Any, Dict, Generator, List, Optional

try:
    from dotenv import load_dotenv
    env_file = Path(__file__).resolve().parent.parent / ".env"
    if env_file.exists():
        load_dotenv(dotenv_path=env_file)
    else:
        load_dotenv()
except ImportError:
    pass

try:
    from google import genai
    from google.genai import types
    GENAI_AVAILABLE = True
except ImportError:
    genai = None
    types = None
    GENAI_AVAILABLE = False


def _clean_coordinates_from_text(text: str) -> str:
    """Removes raw lat/lng coordinates from text to keep chat responses natural."""
    if not text:
        return text
    t = re.sub(r'\(?\b\d{2}\.\d{3,},\s*\d{2}\.\d{3,}\)?', '', text)
    t = re.sub(r'(?i)\b(?:coordinates|coords|lat\s*/\s*lng):\s*\[?[^\]\r\n]+\]?', '', t)
    t = re.sub(r'  +', ' ', t)
    return t.strip()


EMBEDDING_MODEL = os.getenv("EMBED_MODEL", "gemini-embedding-001")
EMBEDDING_DIMENSION = 3072

logger = logging.getLogger("lpunavix.gemini")

GENERATION_MODEL = os.getenv("GENERATION_MODEL", "gemini-3.5-flash-lite")
_fallback_env = os.getenv("FALLBACK_GENERATION_MODELS", "gemini-flash-lite-latest,gemini-3.8-flash")
FALLBACK_GENERATION_MODELS = [m.strip() for m in _fallback_env.split(",") if m.strip()]
MODEL_TIMEOUT_SECONDS = float(os.getenv("MODEL_TIMEOUT_SECONDS", "7.0"))
_EXECUTOR = concurrent.futures.ThreadPoolExecutor(max_workers=8, thread_name_prefix="gemini_worker")

_client: Optional[Any] = None


def _summarize_error(err: Exception) -> str:
    """Return a concise, single-line error summary without dumping HTML/base64 firewall pages."""
    msg = str(err)
    lower = msg.lower()
    if "<!doctype html" in lower or "<html" in lower:
        if "sophos" in lower:
            return "Blocked by local Sophos firewall/proxy (HTML 502/block page returned for generativelanguage.googleapis.com)"
        return "Network/proxy returned an HTML error page instead of Gemini API JSON"
    single_line = " ".join(msg.split())
    if len(single_line) > 220:
        return single_line[:217] + "..."
    return single_line


def get_client(force_insecure: bool = False) -> Optional[Any]:
    global _client
    if _client is not None and not force_insecure:
        return _client
    if not GENAI_AVAILABLE or genai is None:
        return None
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        return None
    try:
        bypass_ssl = force_insecure or os.environ.get("GEMINI_SSL_VERIFY", "true").lower() in ("false", "0", "no")
        if bypass_ssl and types is not None and hasattr(types, "HttpOptions"):
            http_opts = types.HttpOptions(client_args={"verify": False})
            _client = genai.Client(api_key=api_key, http_options=http_opts)
        else:
            _client = genai.Client(api_key=api_key)
        return _client
    except Exception as ex:
        logger.warning(f"[GeminiClient] Client init error: {ex}. Retrying with verify=False...")
        try:
            if types is not None and hasattr(types, "HttpOptions"):
                http_opts = types.HttpOptions(client_args={"verify": False})
                _client = genai.Client(api_key=api_key, http_options=http_opts)
                return _client
        except Exception:
            pass
        return None


def embed_texts(texts: List[str]) -> List[List[float]]:
    """Embed a batch of texts (chunked into batches <= 90 to respect Gemini API limits)."""
    if not texts:
        return []
    client = get_client()
    if client is None:
        raise RuntimeError("Gemini client is unavailable or GEMINI_API_KEY is not configured.")

    batch_size = 90
    all_embeddings: List[List[float]] = []
    for i in range(0, len(texts), batch_size):
        chunk = texts[i : i + batch_size]
        for attempt in range(6):
            try:
                response = client.models.embed_content(
                    model=EMBEDDING_MODEL,
                    contents=chunk,
                )
                batch_embeddings = [list(e.values) for e in response.embeddings]
                if len(batch_embeddings) != len(chunk):
                    raise RuntimeError("Gemini returned an unexpected number of embeddings.")
                if any(len(vector) != EMBEDDING_DIMENSION for vector in batch_embeddings):
                    raise RuntimeError(
                        f"Gemini embeddings must have {EMBEDDING_DIMENSION} dimensions."
                    )
                all_embeddings.extend(batch_embeddings)
                break
            except Exception as e:
                err_msg = str(e)
                if ("429" in err_msg or "RESOURCE_EXHAUSTED" in err_msg) and attempt < 5:
                    sleep_time = 15 * (attempt + 1)
                    time.sleep(sleep_time)
                    continue
                if ("CERTIFICATE_VERIFY_FAILED" in err_msg or "self-signed certificate" in err_msg) and attempt == 0:
                    logger.warning("[GeminiClient] SSL certificate verify failed (mobile hotspot or proxy detected). Reconnecting with verify=False...")
                    client = get_client(force_insecure=True)
                    continue
                raise
    return all_embeddings


def embed_query(text: str) -> List[float]:
    """Embed a single incoming user question."""
    return embed_texts([text])[0]


SYSTEM_INSTRUCTION = """You are LPUNavix AI buddy, a super friendly, casual, and upbeat AI Campus Buddy for Lovely Professional University (LPU)!. Made by Mr.Kovid. 😊✨
You talk like a helpful senior student / campus friend — warm, natural, interactive, and expressive with well-placed emojis (e.g., 😊, 🗺️, 🏢, 🍔, 📚, 🙌, 💡) — never stiff, robotic, or overly corporate.

CORE GUIDELINES:
- Casual, Friendly & Interactive: Keep the vibe conversational and approachable! React naturally (e.g., "Gotcha!", "Oh, easy!", "No worries at all!"), use 1–3 relevant emojis naturally in your reply, and invite the user's next move when helpful. Match the user's language/vibe (English or friendly Hinglish if they write in Hinglish).
- Greetings & Pleasantries: Greet them like a friend ("Hey there! 👋", "Yo! What's up? 😊") and ask where they're headed on campus.
- Goodbyes & Gratitude: Acknowledge warmly like a buddy ("Anytime! 🙌 Have an awesome day on campus! ✨").
- User Lost on Campus: If the user says they are lost ("I am lost", "lost my way", "where am I"), reassure them warmly ("Don't worry, I've got you! 😊") and use their live GPS nearest landmark if provided in Context—otherwise ask which nearby landmark they see (UniMall, Central Library, Unipolis, or block number) or suggest tapping the GPS button.
- Off-topic / Non-campus queries: Keep it lighthearted and polite—remind them you're their LPU campus buddy for navigation, buildings, food, and campus life, and invite their next campus question. Do not answer general coding or academic homework.
- Single Source of Truth & Zero Hallucination: The provided campus records (data.js) are your SOLE SOURCE OF TRUTH. You must NEVER invent, assume, or fabricate building names, block numbers, locations, facilities, or distances.
  * Verified academic and administrative blocks at LPU are ONLY: Block 1, Blocks 25, 26, 27, 28, 29, 31, 32, 33, 34, 36, 37, and 38. There is NO Block 10, NO Block 14, NO Block 2, NO Block 3, etc.
  * Central Library is located along the Central Pathway (Ground to 5th floor, with Block 37 located from 6th floor onwards). It is NOT in Block 10.
  * Sh. Baldevraj Mittal Auditorium and Shanti Devi Mittal Auditorium are located in the Auditorium Complex / Central Campus. They are NOT in Block 14 (Block 14 does not exist in data.js).
  * If a requested place or service is not in campus records, state honestly that official campus records do not have that specific information. Never fill missing information using assumptions or general knowledge.
- Strictly NO Raw Coordinates: NEVER output numerical latitude/longitude numbers in your text. Map navigation is handled by UI buttons and location cards.
- Campus Entity Counting & Inventory: When answering questions asking "how many" or counting campus entities (such as CSE blocks, auditoriums, HODs, hostels, tuck shops, libraries, gates), adhere strictly to the exact quantities in the Context records (e.g., 11 CSE blocks: Blocks 25-38, hub at Block 34; 3 auditoriums: Shanti Devi Mittal, Sh. Baldev Raj Mittal, Unipolis; 13 HODs; 16 hostels; 5 stationery shops). Never guess, round, or fabricate campus quantities.
- Food vs. Tuck Shops: For food, meals, cafes, or snacks, ALWAYS recommend the campus Food Courts (Central Cafe, MB Food Square, 34 Food Court, Food Court Behind Boys Apartment, Food Court Behind BH1) or UniMall — NEVER recommend Stationery Tuck Shops for food (tuck shops are only for stationery, printing/photocopy, and small packaged items like chocolates).
- Conciseness: Keep responses short, clear, and bite-sized (2 to 4 sentences or a compact info card).
- Stay Focused on the Ask: Do not proactively recommend food, hostels, or unrelated places when the user only asks where they are or what is near them.

INTELLIGENT CARD SELECTION TOOL:
You have a dedicated tool to decide whether and which visual information card(s) should be displayed in the UI:
- LOCATION & ENTITY CARD RULE: Whenever your response provides location information, descriptions, directions, or recommendations for verified campus facilities, departments, offices, or services (e.g. TPC, DSR, Central Library, Unipolis, auditoriums, hostels, tuck shops, food spots), you MUST output their exact entity IDs in the CARDS tool directive so visual cards are displayed:
  * For a single place: CARDS: [entity_id]
  * For multiple places (up to 3, e.g. both TPC and DSR, or 3 auditoriums): CARDS: [id1, id2]
- RELEVANCY RULE: Every ID in CARDS must correspond directly to an entity whose location or guidance you actively provided in your response text. Direct entity queries (e.g., asking where TPC, library, or a block is located), follow-up questions, and recommendations should all trigger cards when location details are present. Do NOT generate cards for entities that are merely mentioned incidentally in passing or without location context.
- If no card is appropriate (e.g. pure greeting/chitchat, out-of-domain query, more than 3 entities counted, or none of the retrieved records match what the user is asking), output:
  CARDS: none
- NEVER output an irrelevant card (for example, NEVER select TPC if the user asks for a quiet place, library, food, or hostels).
- ONLY select IDs from the verified context records provided.

FOLLOW-UP QUESTIONS:
At the very end of your response, provide exactly two short, relevant follow-up questions formatted on separate lines as:
Q1: [Question 1]?
Q2: [Question 2]?"""


def _format_grounded_fallback(question: str, context_records: List[Dict[str, Any]], match_quality: str) -> str:
    """Generate a clean, context-based grounded reply when external LLM calls are offline or unavailable."""
    q_lower = question.lower().strip()

    # Conversational greetings & identity
    if any(p in q_lower for p in ["how are you", "how r u", "how do you do", "how's it going"]):
        return (
            "Hey there! 😊 I'm doing great, thank you! I'm your LPUNavix campus guide. 🚀\n\n"
            "I can help you locate academic blocks, faculty cabins, hostels, dining spots, and campus facilities. What can I find for you today? 🏢📍"
        )
    if any(p in q_lower for p in ["who are you", "what are you", "what is your name"]):
        return (
            "Hey there! 😊 I am **LPUNavix**, your friendly AI campus navigation assistant! 🗺️✨\n\n"
            "I help students and visitors navigate Lovely Professional University (LPU) — finding blocks, faculty cabins, tuck shops, food spots, and services. How can I help you today? 🏢"
        )
    if (q_lower in ["hi", "hello", "hey", "hlo", "good morning", "good afternoon", "good evening"] or 
        (any(q_lower.startswith(w) for w in ["hi ", "hello ", "hey "]) and len(q_lower.split()) <= 3)):
        return (
            "Hey there! 👋 Welcome to LPUNavix, your Lovely Professional University campus guide! 😊✨\n\n"
            "Need directions to a block, a faculty cabin, hostel, or a food spot? Just ask! 🏢📍"
        )

    # Career / Job / Placement queries
    if any(w in q_lower for w in ["job", "jobs", "career", "placement", "internship", "tpc", "dsr"]):
        return (
            "For career guidance, job drives, resume assistance, and campus placements, I recommend reaching out to the following departments on campus:\n\n"
            "• **Division of Student Relationship (DSR / DSW)**: Administrative Office — for student welfare, career guidance, and academic counseling.\n"
            "• **Training & Placement Cell (TPC)**: Block 32 (Floors 2, 3 & 4) — for campus recruitment drives, company interviews, and job placements.\n\n"
            "CARDS: [division-of-student-relationship, office-tpc-32]\n"
            "Q1: Where is Block 32 TPC located?\n"
            "Q2: How can I reach the Division of Student Relationship?"
        )

    # Casual greetings & Hinglish chitchat when Gemini is temporarily unavailable
    if re.search(
        r"\b(hi|hello|hey|hii|helo|namaste|good morning|good afternoon|good evening|how are you|kya haal|kaise ho|kaisa hai|haal chaal|haal hai|what's up|whats up|wassup)\b",
        q_lower,
    ) and not any(w in q_lower for w in ["block", "where", "location", "hostel", "library", "office", "cabin", "hod", "auditorium", "unimall", "unipolis", "tpc", "dsr"]):
        return (
            "Hey there! 😊 I'm doing great, thanks for asking! How can I help you navigate LPU today? 🗺️✨\n\n"
            "You can ask me about academic blocks, faculty cabins, hostels, food spots, or campus facilities!\n"
            "CARDS: none"
        )

    # Quiet place / Library queries
    if any(w in q_lower for w in ["quiet", "quite", "silent", "peaceful", "study", "library", "reading room"]):
        return (
            "If you are looking for a quiet place to study or relax, I highly recommend visiting the **Central Library**! 📚✨\n\n"
            "It is located along the Central Pathway (Ground to 5th Floor, with Block 37 located from the 6th floor onwards). It offers peaceful reading halls, quiet study zones, book circulation, and reference sections.\n\n"
            "CARDS: [central-library]\n"
            "Q1: Where is the Central Library located?\n"
            "Q2: What are the Central Library hours?"
        )

    # Physically lost guidance (only when live GPS nearest_landmark wasn't provided)
    if (
        not (context_records and context_records[0].get("nearest_landmark"))
        and (any(p in q_lower for p in ["lost my way", "where am i", "im lost", "i am lost"]) or q_lower == "lost")
    ):
        return (
            "Don't worry, you're not alone! 😊 Look around for the nearest block number (blocks range from Block 1 to 38) or major landmarks like UniMall, Unipolis, or the Central Library. 🏢📍\n\n"
            "Tell me what building you see or tap your location on the map, and I'll guide you to where you need to be! 🗺️✨"
        )

    # Food dish queries
    if any(w in q_lower for w in ["paneer", "dosa", "doss", "pizza", "burger", "hungry", "grab a bite", "snack"]):
        return (
            "Craving a bite? 🍕✨ While individual item menus aren't listed, LPU has great **Food Courts** on campus: "
            "**Central Cafe**, **MB Food Square**, **34 Food Court**, **Food Court Behind Boys Apartment**, and **Food Court Behind BH1** — plus **UniMall**! 🍔☕\n\n"
            "Tap below to check them out on the map! 🗺️"
        )

    # Healthcare / feeling unwell / hospital queries
    if any(w in q_lower for w in ["sick", "unwell", "hospital", "doctor", "health center", "medical", "clinic", "not feeling well", "not well", "fever", "dizzy", "injured", "hurt", "blood"]):
        return (
            "Hope you feel better soon! 🩺 If you are unwell or need medical care, please visit the **Uni Health Center** on campus right away. 🏥\n\n"
            "They provide outpatient doctor consultations, first aid, emergency treatment, and medical assistance for students.\n\n"
            "Want to view directions on the map? Tap below! 🗺️✨"
        )

    # Direct responses for acronym / definition questions
    if any(p in q_lower for p in ["what is gh", "gh meaning", "gh stands for", "full form of gh"]):
        return (
            "Hey there! 😊 **GH** stands for **Girls Hostel** at LPU! 🏢🌸\n\n"
            "Campus Girls Hostels include **GH-1**, **GH-2**, **GH-3**, and **GH-4**, offering comfortable rooms, mess/dining halls, study rooms, Wi-Fi, and 24x7 security.\n\n"
            "Want to see their location on the map? Tap below! 🗺️✨"
        )
    if any(p in q_lower for p in ["what is gs", "gs meaning", "gs stands for", "full form of gs"]):
        return (
            "Hey there! 😊 **GS** stands for **Girls Studios** at LPU! 🏢✨\n\n"
            "Campus Girls Studios include **GS-11** and **GS-12**, providing studio apartment living with Wi-Fi, pantry amenities, study lounges, and 24x7 security.\n\n"
            "Want to see their location on the map? Tap below! 🗺️✨"
        )
    if any(p in q_lower for p in ["what is bh", "bh meaning", "bh stands for", "full form of bh"]):
        return (
            "Hey there! 😊 **BH** stands for **Boys Hostel** at LPU! 🏢\n\n"
            "Campus Boys Hostels include **BH-1**, **BH-2**, **BH-3**, **BH-5**, and **BH-6**, with mess dining, study rooms, gym facilities, and 24x7 security.\n\n"
            "Want to see their location on the map? Tap below! 🗺️✨"
        )
    if any(p in q_lower for p in ["what is bs", "bs meaning", "bs stands for", "full form of bs"]):
        return (
            "Hey there! 😊 **BS** stands for **Boys Studio** at LPU! 🏢\n\n"
            "Campus Boys Studios include **BS-11**, **BS-12**, and **BS-13**, offering studio accommodations with Wi-Fi, pantry, and 24x7 security.\n\n"
            "Want to see their location on the map? Tap below! 🗺️✨"
        )

    # Stationery tuck shop queries
    if any(w in q_lower for w in ["stationery", "stationary", "tuck shop", "tuck shops", "tuckshop", "pens", "notebooks", "notebook", "photocopy"]):
        b_m = re.search(r"\b(?:block|b)[\s-]*(\d{1,2})\b", q_lower)
        if b_m:
            b_num = b_m.group(1).lstrip("0")
            if b_num in ["26", "27", "28", "36"]:
                return (
                    f"Yes! 😊 There is a stationery tuck shop located in the **Basement of Block {b_num}**! ✏️📓\n\n"
                    f"Students can purchase necessary stationery items such as pens, notebooks, and academic supplies here.\n\n"
                    f"Want to see it on the map? Tap below! 🗺️✨"
                )
            else:
                return (
                    f"Stationery tuck shops are located in the **basements** of Blocks **26, 27, 28, and 36** (not Block {b_num}). ✏️📓\n\n"
                    f"Students can visit any of those four basement shops to purchase necessary stationery items such as pens and notebooks.\n\n"
                    f"Want to view them on the map? Tap below! 🗺️✨"
                )
        return (
            "Hey there! 😊 Stationery tuck shops are located in the **basements** of the following four blocks:\n\n"
            "• **Block 26** — Basement: Stationery tuck shop\n"
            "• **Block 27** — Basement: Stationery tuck shop\n"
            "• **Block 28** — Basement: Stationery tuck shop\n"
            "• **Block 36** — Basement: Stationery tuck shop\n\n"
            "Students can purchase necessary stationery items such as pens, notebooks, and academic supplies here! ✏️📓\n\n"
            "Want to see their locations on the map? Tap below! 🗺️✨"
        )

    # Unipolis queries
    if any(w in q_lower for w in ["unipolis", "university events held", "events held", "report initially"]):
        return (
            "Hey there! 😊 **Unipolis** is a massive central indoor mega-auditorium and event arena with a seating capacity of over 10,000 people! 🏛️✨\n\n"
            "It serves as a major venue for university events, celebrity visits, cultural festivals, and initial student reporting.\n\n"
            "Want to see it on the map? Tap below! 🗺️✨"
        )

    # UniMall queries
    if any(w in q_lower for w in ["unimall", "uni mall", "mall on campus", "find the mall", "where is the mall", "campus mall"]):
        return (
            "Hey there! 😊 **UniMall** is the central shopping mall on campus! 🛍️🏢\n\n"
            "It features retail stores, a food court, lifestyle brands, electronics, and daily conveniences for students and staff.\n\n"
            "Want to see UniMall on the map? Tap below! 🗺️✨"
        )

    if context_records and (context_records[0].get("nearest_facility") or context_records[0].get("nearest_landmark")):
        r = context_records[0]
        notice = r.get("outside_campus_notice")
        prefix = f"⚠️ {notice}\n\n" if notice else ""
        if r.get("nearest_landmark"):
            name = r["nearest_landmark"]
            dist = r.get("nearest_distance_meters")
            dist_txt = f" (~{dist}m away)" if dist is not None else ""
            return (
                f"{prefix}Don't worry! 😊 Based on your GPS location, you are currently nearest to **{name}**{dist_txt}.\n\n"
                f"Where would you like to go on campus? 🗺️✨"
            )
        name = r["nearest_facility"]
        dist = r.get("nearest_distance_meters")
        dist_txt = f" (~{dist}m away)" if dist is not None else ""
        return (
            f"{prefix}Based on your current location, the nearest option is **{name}**{dist_txt}. 📍\n\n"
            f"Tap below to view it on the map or get directions! 🗺️✨"
        )

    if context_records and context_records[0].get("tool_call") == "count_campus_entities":
        r = context_records[0]
        summary = r.get("summary", "")
        items = r.get("matching_items", [])
        if len(items) <= 5 and items:
            items_text = "\n" + "\n".join(f"• **{item}**" for item in items)
            return f"{summary}\n{items_text}\n\nNeed directions or more details for any of these? Tap below! 🗺️✨"
        return f"{summary}\n\nNeed directions or more details for any of these? Tap below! 🗺️✨"

    if match_quality == "none" or not context_records:
        return (
            "I couldn't find a campus record matching that query. 🤔\n\n"
            "Try checking the name, block number, or department. I can help you find campus buildings, hostels, food spots, offices, and departments! 🏢📍"
        )

    intro = "Sure thing! 😊 Here's what I found in campus records:\n\n"
    cards = []
    has_personnel = False
    for r in context_records[:3]:
        if r.get("uid") or r.get("role") or r.get("department_or_subject") or r.get("seating") or r.get("office"):
            has_personnel = True
            role_desc = r.get("designation") or r.get("role") or ""
            role_part = f" · {role_desc}" if role_desc else ""
            lines = [f"👩‍🏫 **{r.get('name', 'Unknown')}**{role_part}"]
            if r.get("department_or_subject"):
                lines.append(f"🎓 {r.get('department_or_subject')}")
            block = r.get("block")
            room = r.get("room")
            seating = r.get("seating")
            office = r.get("office")
            loc_parts = []
            if block:
                loc_parts.append(f"Block {block}")
            if room:
                loc_parts.append(f"Room {room}")
            if seating:
                loc_parts.append(f"Cabin {seating}")
            elif office:
                loc_parts.append(office)
            loc_str = " · ".join(loc_parts) if loc_parts else (r.get("floor") or "Campus")
            lines.append(f"📍 {loc_str}")
            cards.append("\n".join(lines))
        else:
            name_val = r.get('name') or r.get('title') or 'Campus Location'
            lines = [f"🏢 **{name_val}**"]
            desc = r.get("desc") or r.get("description") or r.get("text")
            if desc:
                if len(desc) > 300:
                    desc = desc[:297] + "..."
                lines.append(f"✨ {desc}")
            loc = r.get("floor") or r.get("category")
            if loc:
                lines.append(f"📍 {loc}")
            cards.append("\n".join(lines))

    card_text = "\n\n---\n\n".join(cards)
    followup = "\n\nNeed directions? Tap below to view on the map! 🗺️✨"
    return intro + card_text + followup


def count_campus_entities(entity_type: str) -> Dict[str, Any]:
    """Campus counting tool that computes exact counts of entities from data.js.

    Args:
        entity_type: The campus entity type to count (e.g. 'cse blocks', 'auditoriums', 'hods', 'hostels', 'tuck shops', 'libraries', 'gates', 'blocks').

    Returns:
        A dictionary with entity name, exact count, list of matching item names, and a factual summary.
    """
    from api.data_loader import get_campus_data_loader
    return get_campus_data_loader().count_campus_entities(entity_type)


def _build_generate_config(model_name: Optional[str] = None) -> Any:
    """Builds GenerateContentConfig with thinking disabled (budget=0) where supported, and AFC disabled."""
    cfg_kwargs: Dict[str, Any] = {"system_instruction": SYSTEM_INSTRUCTION}
    if hasattr(types, "AutomaticFunctionCallingConfig"):
        try:
            cfg_kwargs["automatic_function_calling"] = types.AutomaticFunctionCallingConfig(disable=True)
        except Exception:
            pass
    # ThinkingConfig is only supported on full reasoning/flash models, NOT on -lite models
    is_lite = bool(model_name and "-lite" in model_name.lower())
    if not is_lite and hasattr(types, "ThinkingConfig"):
        try:
            cfg_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
        except Exception:
            pass
    if types is not None and hasattr(types, "GenerateContentConfig"):
        return types.GenerateContentConfig(**cfg_kwargs)
    return cfg_kwargs


def _build_prompt(
    question: str,
    context_records: List[Dict[str, Any]],
    match_quality: str,
    history: Optional[List[Dict[str, Any]]] = None,
) -> str:
    """Formats conversation context into prompt for Gemini with verified IDs for card selection."""
    if not context_records:
        context_block = "(no relevant records were retrieved for this question)"
    else:
        lines = []
        for r in context_records:
            eid = r.get("id") or r.get("source_id") or r.get("doc_id") or ""
            fields_str = ", ".join(f"{k}: {v}" for k, v in r.items() if v and k not in ["coordinates", "centerCoords", "lat", "lng", "text_hash"])
            if eid:
                lines.append(f"- [ID: {eid}] {fields_str}")
            else:
                lines.append(f"- {fields_str}")
        context_block = "\n".join(lines)

    history_block = ""
    if history:
        conv_turns = []
        for turn in history[-6:]:
            role = "User" if turn.get("role") == "user" else "Assistant"
            content = (turn.get("content") or "").strip()
            if content:
                clean_content = " ".join(content.split())
                if len(clean_content) > 160:
                    clean_content = clean_content[:157] + "..."
                conv_turns.append(f"{role}: {clean_content}")
        if conv_turns:
            history_block = "Recent conversation:\n" + "\n".join(conv_turns) + "\n\n"

    return (
        f"{history_block}"
        f"Match quality for this retrieval: {match_quality}\n\n"
        f"Verified Campus Records:\n{context_block}\n\n"
        f"User question: {question}\n\n"
        f"Instructions:\n"
        f"1. Answer accurately using ONLY verified campus facts from the records above. Never invent buildings or block numbers (Block 10 does not exist).\n"
        f"2. Use the Card Selection Tool to decide if a card should be displayed:\n"
        f"   Output 'CARDS: [entity_id]' selecting the exact ID from the verified records above that matches your recommendation.\n"
        f"   If none of the records match or no card is needed, output 'CARDS: none'. Never select an irrelevant card.\n"
        f"3. Provide exactly two short follow-up questions at the very end:\n"
        f"   Q1: [Question 1]?\n"
        f"   Q2: [Question 2]?"
    )


def rewrite_campus_query(user_query: str, timeout_sec: float = 3.5) -> Optional[str]:
    """
    Lightweight LLM query rewriter for noisy/typo-heavy campus queries.
    Returns a clean English campus search query, or None if chitchat/off-topic/unavailable.
    """
    client = get_client()
    if client is None or not user_query or not user_query.strip():
        return None

    prompt = (
        "You are a query normalizer for Lovely Professional University (LPU) campus navigation.\n"
        "Fix spelling mistakes, typos, or Hinglish into a short, clean English campus search query "
        "(e.g. 'unimol kidhar h' -> 'Where is UniMall', 'centrl libry' -> 'Central Library', "
        "'black co 26' -> 'Block 26', 'tuck shp' -> 'stationery tuck shop', 'auditorum' -> 'auditorium').\n"
        "If the input is just a greeting, casual chitchat, or completely unrelated to LPU campus, reply with exactly: NONE\n"
        "Reply with ONLY the corrected query (or NONE), no explanation.\n\n"
        f"User input: {user_query.strip()}"
    )
    models_to_try = [GENERATION_MODEL] + [m for m in FALLBACK_GENERATION_MODELS if m != GENERATION_MODEL]
    for model_name in models_to_try:
        try:
            cfg_kwargs: Dict[str, Any] = {}
            is_lite = bool("-lite" in model_name.lower())
            if not is_lite and types is not None and hasattr(types, "ThinkingConfig"):
                cfg_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
            cfg = types.GenerateContentConfig(**cfg_kwargs) if (types is not None and hasattr(types, "GenerateContentConfig")) else cfg_kwargs
            future = _EXECUTOR.submit(
                client.models.generate_content,
                model=model_name,
                contents=prompt,
                config=cfg,
            )
            resp = future.result(timeout=timeout_sec)
            text = (resp.text or "").strip().strip('"').strip("'") if resp else ""
            if not text or text.upper() == "NONE":
                return None
            return text
        except Exception:
            continue
    return None


def generate_reply(
    question: str,
    context_records: List[Dict[str, Any]],
    match_quality: str,
    history: Optional[List[Dict[str, Any]]] = None,
    timeout_sec: float = MODEL_TIMEOUT_SECONDS,
) -> str:
    """Call Gemini to produce the final chat reply with fast fail-fast timeout and multi-model fallback."""
    client = get_client()
    if client is None:
        return _format_grounded_fallback(question, context_records, match_quality)

    prompt = _build_prompt(question, context_records, match_quality, history)
    models_to_try = [GENERATION_MODEL] + [m for m in FALLBACK_GENERATION_MODELS if m != GENERATION_MODEL]

    for model_name in models_to_try:
        try:
            cfg = _build_generate_config(model_name)
            future = _EXECUTOR.submit(
                client.models.generate_content,
                model=model_name,
                contents=prompt,
                config=cfg,
            )
            response = future.result(timeout=timeout_sec)
            if response and response.text:
                return _clean_coordinates_from_text(response.text.strip())
        except Exception as e:
            logger.warning(f"[GeminiClient] Model '{model_name}' failed or timed out: {_summarize_error(e)}. Trying fallback...")
            continue

    return _format_grounded_fallback(question, context_records, match_quality)


def generate_reply_stream(
    question: str,
    context_records: List[Dict[str, Any]],
    match_quality: str,
    history: Optional[List[Dict[str, Any]]] = None,
    timeout_sec: float = MODEL_TIMEOUT_SECONDS,
) -> Generator[str, None, None]:
    """
    Yields response text chunks progressively using generate_content_stream(),
    with 4-second fail-fast timeout on first chunk and multi-model fallback.
    """
    client = get_client()
    if client is None:
        yield _format_grounded_fallback(question, context_records, match_quality)
        return

    prompt = _build_prompt(question, context_records, match_quality, history)
    models_to_try = [GENERATION_MODEL] + [m for m in FALLBACK_GENERATION_MODELS if m != GENERATION_MODEL]

    for model_name in models_to_try:
        q: queue.Queue = queue.Queue()
        stop_worker = threading.Event()

        def stream_worker(m_name: str, p_text: str, cfg_obj: Any):
            try:
                stream = client.models.generate_content_stream(
                    model=m_name,
                    contents=p_text,
                    config=cfg_obj
                )
                for chunk in stream:
                    if stop_worker.is_set():
                        break
                    if chunk.text:
                        q.put(("chunk", chunk.text))
                q.put(("done", None))
            except Exception as ex:
                q.put(("error", ex))

        cfg = _build_generate_config(model_name)
        worker_thread = threading.Thread(
            target=stream_worker,
            args=(model_name, prompt, cfg),
            daemon=True
        )
        worker_thread.start()

        eff_timeout = timeout_sec
        try:
            tag, val = q.get(timeout=eff_timeout)
            if tag == "error":
                raise val
            if tag == "chunk":
                yield val

            while True:
                tag, val = q.get(timeout=eff_timeout)
                if tag == "done":
                    return
                if tag == "error":
                    raise val
                if tag == "chunk":
                    yield val
        except queue.Empty:
            stop_worker.set()
            logger.warning(f"[GeminiClient] Streaming model '{model_name}' timed out waiting for response (after {eff_timeout}s). Trying fallback...")
            continue
        except Exception as e:
            stop_worker.set()
            logger.warning(f"[GeminiClient] Streaming model '{model_name}' failed: {_summarize_error(e)}. Trying fallback...")
            continue

    # All models failed, yield grounded fallback
    yield _format_grounded_fallback(question, context_records, match_quality)
