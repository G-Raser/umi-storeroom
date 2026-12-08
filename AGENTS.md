# AGENTS.md | umi-storeroom

Umi Storeroom is a standalone household-scale physical inventory app with a web UI, SQLite canonical state, and a separate MCP adapter.

- Keep public source independent from private dashboards, private domains, VPN addresses, personal identity, and real inventory databases.
- Runtime data belongs under `instance/` or another configured local path and must never be committed.
- Keep the site/place/type distinction: site is a top-level physical location; place is a real storage position within a site; type is the item category. Do not model food/supplies as separate places when they share a physical pantry. Legacy `daily` maps to `pantry`.
- In icon view, item labels reserve two readable lines. Text view is a true full-width list, not square slots with text inside.
- Manual item icons override automatic matching. Automatic matching may use name/spec, whole-word English matching and more-specific/later category terms before falling back to the item type.
- Preserve revision-aware writes. Never overwrite a stale full-state snapshot; semantic MCP mutations refetch/replay on conflict.
- Tests must use temporary databases or in-memory fake backends and must never touch a real inventory.
- Keep secrets out of source, logs, README, fixtures, and tool descriptions.
- Public documentation should explain generic behavior and setup. Do not add private deployment instructions or internal workflow names.
- Third-party icon attribution in `THIRD_PARTY_LICENSES/` must remain intact.
- After behavior changes, run the Python tests and compile checks, review the diff for private values, then update CHANGELOG/VERSION when appropriate.
