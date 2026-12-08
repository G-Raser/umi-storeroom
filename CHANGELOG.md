# Changelog

## 0.3.0 — 2026-12-08

- Add MCP sticky-note tools to list, create, edit and remove Storeroom notes.
- Notes can optionally link to an inventory item, and note mutations use the same revision-aware semantic retry path as inventory changes.
- Note references accept an id, exact note text or a unique text fragment; ambiguous fragments fail closed.

## 0.2.2 — 2026-12-08

- Keep the standalone web UI in component-level visual parity with the canonical Storeroom interface while retaining its own public standalone background.
- Make the GitHub README Chinese-first and add a linked English README for language switching.

## 0.2.1 — 2026-12-08

- Align typography across the Storeroom family: Noto Sans SC for general UI and item text, Noto Serif SC for place/section headings, and Cormorant Garamond for quantities and counts.
- Remove inconsistent fallback font mixes while keeping the standalone public shell visually distinct.

## 0.2.0 — 2026-12-08

- Separate physical storage places from item categories: remove the default daily-supplies place and migrate legacy `daily` items into the pantry. Food and supplies can share a pantry and be filtered by type.
- Keep icon-view labels readable for two lines, including photo-backed items.
- Turn text view into a real full-width inventory list with item/location on the left and quantity/unit on the right.
- Improve automatic item-icon matching with bilingual keywords, whole-word English matching, specific-term priority, and manual override.
- Add migration coverage for legacy daily-supplies data and update MCP defaults.

## 0.1.0 — 2026-12-08

- Initial standalone public release.
- Add the inventory web UI, SQLite canonical state, revision-aware concurrent writes, photos, reminders, notes, sites/places, and MCP tools.
- Keep runtime data and deployment credentials outside the repository.
- Preserve Microsoft Fluent UI Emoji attribution for bundled High Contrast item icons.
