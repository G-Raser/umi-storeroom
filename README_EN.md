# Umi Storeroom

[中文](README.md) · **English**

A small personal physical-inventory app with a web UI, SQLite persistence, and an MCP interface for assistants and automation.

Umi Storeroom is designed for household-scale inventory: food, medicine, daily supplies, and miscellaneous items across multiple physical sites and storage places. It tracks quantities, use-by/expiry dates, low-stock thresholds, periodic stock checks, notes, and optional item photos.

## What is included

- Dark, mobile-friendly inventory UI with icon shelves and a compact text-list mode
- Multi-site and per-site storage-place model
- SQLite-backed canonical state with optimistic revision checks
- Expiry, use-by, low-stock, and overdue-check attention states
- JSON backup/import in the web UI
- Item photos stored outside the database
- Two-line item labels in icon view and full-width rows in text view
- Automatic bilingual item-icon matching with manual icon override
- Standalone MCP server exposing read and semantic mutation tools
- MCP tools for listing, adding, editing, removing, and optionally item-linking sticky notes
- In-memory tests for MCP mutations so automated tests never touch real inventory

## Quick start

Requires Python 3.11+.

```bash
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open `http://127.0.0.1:8765/`.

The app stores runtime data under `instance/`, which is gitignored.

## MCP

Start the web app first, then run:

```bash
python storeroom_mcp.py --port 18768
```

The MCP server talks to the web app's canonical state API. By default it connects to `http://127.0.0.1:8765`; override with `STOREROOM_APP_URL`.

For the normal `/mcp` endpoint, configure a bearer token with `STOREROOM_MCP_AUTH_TOKEN` or `STOREROOM_MCP_AUTH_TOKEN_FILE`. A separate exact secret-path endpoint is optionally available for clients that cannot send authorization headers; configure `STOREROOM_PATH_SECRET`. Do not expose either endpoint to the public internet without an authenticated reverse proxy and transport security.

## Data model

A **site** is a top-level physical location such as Home, a second home, or temporary accommodation. A **place** is a real storage position inside a site, such as a fridge, pantry, or medicine cabinet. Item category is separate: food, medicine, supplies, and other items can share the same physical place and be filtered by type. Legacy `daily` / daily-supplies places are migrated into the pantry instead of duplicating a category as a location.

Writes use an integer revision. If two browser/MCP writers race, stale writes are rejected; the MCP adapter refetches the current state and replays the semantic operation instead of replacing a newer snapshot.

## Photos and recognition

Photo upload and local thumbnail/original storage are included. Optional automatic recognition can be connected separately; no external recognition provider is bundled in this repository. Photos still save normally and fields can always be entered manually.

## Configuration

See `.env.example`. Runtime paths can also be set through Flask config when embedding or testing the app.

## Privacy

Inventory data can reveal medication, food, residence, and routine information. Runtime databases, photos, tokens, secrets, and local environment files are ignored by git. See [SECURITY.md](SECURITY.md).

## Third-party assets

The bundled item icon symbols are derived from Microsoft Fluent UI Emoji, High Contrast style, under the MIT License. Attribution and the upstream license are preserved in `THIRD_PARTY_LICENSES/`.

## License

MIT. See [LICENSE](LICENSE).
