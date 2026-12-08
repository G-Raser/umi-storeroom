"""Server-side canonical state for Umi Storeroom."""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "instance" / "storeroom.db"
MAX_STATE_BYTES = 1024 * 1024
DEFAULT_SITE_ID = "home"
DEFAULT_SITES = [{"id": DEFAULT_SITE_ID, "name": "Home"}]
DEFAULT_PANTRY = {"id": "pantry", "name": "储物柜", "mode": "stock", "checkDays": 60}
PLACE_ALIASES = {"daily": "pantry"}

class StoreroomError(ValueError):
    pass


class RevisionConflict(StoreroomError):
    pass


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def database(path=None) -> sqlite3.Connection:
    target = Path(path) if path else DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(target, timeout=20)
    conn.row_factory = sqlite3.Row
    conn.execute("""
        CREATE TABLE IF NOT EXISTS storeroom_state(
            id INTEGER PRIMARY KEY CHECK(id=1),
            data_json TEXT NOT NULL,
            revision INTEGER NOT NULL,
            updated_at TEXT NOT NULL
        )
    """)
    conn.commit()
    return conn


def _clean_text(value, limit: int) -> str:
    return str(value or "")[:limit]


def validate_state(value) -> dict:
    if not isinstance(value, dict):
        raise StoreroomError("储藏间数据格式无效。")
    sites = value.get("sites", DEFAULT_SITES)
    places = value.get("places")
    items = value.get("items")
    notes = value.get("notes", [])
    if not isinstance(sites, list) or not isinstance(places, list) or not isinstance(items, list) or not isinstance(notes, list):
        raise StoreroomError("储藏间数据格式无效。")
    if not 1 <= len(sites) <= 80 or not 1 <= len(places) <= 40 or len(items) > 10000 or len(notes) > 1000:
        raise StoreroomError("储藏间数据数量超出限制。")

    clean_sites = []
    site_ids = set()
    for raw in sites:
        if not isinstance(raw, dict):
            raise StoreroomError("地点格式无效。")
        sid = _clean_text(raw.get("id"), 80)
        name = _clean_text(raw.get("name"), 48).strip()
        if not sid or not name or sid in site_ids:
            raise StoreroomError("地点格式无效。")
        site_ids.add(sid)
        clean_sites.append({"id": sid, "name": name})
    if DEFAULT_SITE_ID not in site_ids:
        clean_sites.insert(0, dict(DEFAULT_SITES[0]))
        site_ids.add(DEFAULT_SITE_ID)

    clean_places = []
    place_ids = set()
    needs_pantry = any(isinstance(raw, dict) and raw.get("id") == "daily" for raw in places) or any(
        isinstance(raw, dict) and raw.get("placeId") == "daily" for raw in items
    )
    for raw in places:
        if not isinstance(raw, dict):
            raise StoreroomError("收纳位置格式无效。")
        pid = _clean_text(raw.get("id"), 80)
        if pid in PLACE_ALIASES:
            continue
        name = _clean_text(raw.get("name"), 32).strip()
        mode = raw.get("mode") if raw.get("mode") in {"fresh", "stock", "medicine", "general"} else "general"
        if not pid or not name or pid in place_ids:
            raise StoreroomError("收纳位置格式无效。")
        place_ids.add(pid)
        try:
            check_days = min(365, max(0, int(raw.get("checkDays") or 0)))
        except (TypeError, ValueError):
            check_days = 0
        clean_places.append({"id": pid, "name": name, "mode": mode, "checkDays": check_days})
    if needs_pantry and "pantry" not in place_ids:
        clean_places.append(dict(DEFAULT_PANTRY))
        place_ids.add("pantry")

    clean_items = []
    item_ids = set()
    for raw in items:
        if not isinstance(raw, dict):
            raise StoreroomError("物品格式无效。")
        iid = _clean_text(raw.get("id"), 120)
        name = _clean_text(raw.get("name"), 80).strip()
        place_id = _clean_text(raw.get("placeId"), 80)
        place_id = PLACE_ALIASES.get(place_id, place_id)
        site_id = _clean_text(raw.get("siteId") or DEFAULT_SITE_ID, 80)
        if not iid or not name or iid in item_ids or place_id not in place_ids or site_id not in site_ids:
            raise StoreroomError("物品格式无效。")
        item_ids.add(iid)
        try:
            quantity = float(raw.get("quantity", 0))
            min_qty = float(raw.get("minQty", 0))
        except (TypeError, ValueError) as exc:
            raise StoreroomError("物品数量格式无效。") from exc
        if quantity < 0 or min_qty < 0 or quantity > 99999 or min_qty > 99999:
            raise StoreroomError("物品数量超出限制。")
        item = dict(raw)
        item.update({
            "id": iid,
            "name": name,
            "placeId": place_id,
            "siteId": site_id,
            "type": raw.get("type") if raw.get("type") in {"food", "medicine", "supply", "other"} else "other",
            "storage": raw.get("storage") if raw.get("storage") in {"chilled", "frozen", "room"} else "room",
            "quantity": quantity,
            "minQty": min_qty,
            "unit": _clean_text(raw.get("unit") or "件", 12),
            "spec": _clean_text(raw.get("spec"), 120),
            "notes": _clean_text(raw.get("notes"), 1000),
            "photo": _clean_text(raw.get("photo"), 80),
            "emoji": _clean_text(raw.get("emoji"), 8),
            "useBy": _clean_text(raw.get("useBy"), 20),
            "expiresAt": _clean_text(raw.get("expiresAt"), 20),
            "lastCheckedAt": _clean_text(raw.get("lastCheckedAt"), 40),
        })
        clean_items.append(item)

    clean_notes = []
    for raw in notes:
        if not isinstance(raw, dict):
            continue
        nid = _clean_text(raw.get("id"), 120)
        text = _clean_text(raw.get("text"), 3000)
        if nid and text:
            clean_notes.append({
                "id": nid,
                "text": text,
                "itemId": _clean_text(raw.get("itemId"), 120),
                "createdAt": _clean_text(raw.get("createdAt"), 40),
            })

    clean = {
        "schema": 4,
        "demo": bool(value.get("demo", False)),
        "sites": clean_sites,
        "places": clean_places,
        "items": clean_items,
        "notes": clean_notes,
    }
    encoded = json.dumps(clean, ensure_ascii=False, separators=(",", ":"))
    if len(encoded.encode("utf-8")) > MAX_STATE_BYTES:
        raise StoreroomError("储藏间数据太大。")
    return clean


def read(conn: sqlite3.Connection) -> dict:
    row = conn.execute(
        "SELECT data_json, revision, updated_at FROM storeroom_state WHERE id=1"
    ).fetchone()
    if not row:
        return {"exists": False, "state": None, "revision": 0, "updated_at": None}
    return {
        "exists": True,
        "state": validate_state(json.loads(row["data_json"])),
        "revision": int(row["revision"]),
        "updated_at": row["updated_at"],
    }


def save(conn: sqlite3.Connection, state, *, expected_revision: int, seed: bool = False) -> dict:
    clean = validate_state(state)
    try:
        expected = int(expected_revision)
    except (TypeError, ValueError) as exc:
        raise StoreroomError("储藏间版本号无效。") from exc
    conn.execute("BEGIN IMMEDIATE")
    row = conn.execute(
        "SELECT data_json, revision, updated_at FROM storeroom_state WHERE id=1"
    ).fetchone()
    if row and seed:
        conn.rollback()
        return read(conn)
    current = int(row["revision"]) if row else 0
    if expected != current:
        conn.rollback()
        raise RevisionConflict("储藏间已在别处更新。")
    revision = current + 1
    updated_at = _now()
    encoded = json.dumps(clean, ensure_ascii=False, separators=(",", ":"))
    conn.execute(
        """
        INSERT INTO storeroom_state(id, data_json, revision, updated_at)
        VALUES(1, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            data_json=excluded.data_json,
            revision=excluded.revision,
            updated_at=excluded.updated_at
        """,
        (encoded, revision, updated_at),
    )
    conn.commit()
    return {
        "exists": True,
        "state": clean,
        "revision": revision,
        "updated_at": updated_at,
    }
