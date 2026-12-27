# Library audit — 2026-12-25

Scope: permanent gameplay artwork from the existing repository. The audit is a snapshot, not an assertion that every game asset is present.

- 593 indexed assets; 3,205 image files; 20 manifest categories (23 display collections). All manifest paths exist in the repository tree.
- 15 groups of identical original checksums, each consisting of two assets: one battle UI pair and 14 clan/player label pairs. Keep these separate IDs because the contexts differ.
- Town Hall 1–19 plus three TH19 variants; Builder Hall 1–10; Capital Hall 1–10. Hall sorting uses numeric levels.
- Home Village troop groups: Elixir troops, Dark Elixir troops, Super troops, Siege machines, Squads. The November 2026 release notes confirm the permanent Squads and the Elixir/Dark Elixir distinction; the existing icons and portraits are preserved.
- Previously missing Blizzard Axe and Builder Base Baby Dragon (icon and portrait) are now imported from reviewed sources. Three ore icons replaced with higher-resolution transparent art. Loot Cart Lolly and both daily Snack Packs added; the latter are lossless crops of the official two-icon image. All source URLs and dimensions are recorded in the manifest.
- Still missing: a consistent set of authentic half-body hero renders. Training Treat is retired and intentionally excluded. Three distinct Hero Journey ore chest icons remain to be verified if added later.
- The one-off asset import completed; its workflow and staging files were removed. The existing manual upstream sync has not been redesigned to preserve these reviewed overrides: do not run it before integrating that preservation logic.
- No cosmetic or temporary event items added. Full comparison of all game data and art has not been completed.

References:
- https://supercell.com/en/games/clashofclans/blog/release-notes/the-clash-of-titans-update-is-rolling-out/
- https://supercell.com/en/games/clashofclans/blog/news/an-all-new-equipment-rarity-is-coming-to-clash-of-clans-2/
- https://sc-clashofclans.zendesk.com/hc/en-us/articles/49529094478875-Builder-Base-Heroes-Troops

- All four Treasure Chests now use user-supplied Wiki artwork with the cast shadow removed. The cleaned high-quality WebP originals and downscaled variants are indexed; Legendary Chest is added. Existing Snack Packs are unchanged.

## Quality stage 1 — 2026-12-27

- 593 native-size WebP files added; decoded RGBA pixels and dimensions match the corresponding local originals. Existing WebP sources are copied without recompression; PNG sources use lossless WebP.
- 81 undersized default WebP files restored to native size. The remaining defaults keep their existing 128 px or native dimensions. All 593 original files and every explicit 64/128/256/512 variant are byte-identical to the previous main revision.
- Stable paths and asset IDs retained. `full_web` is an additional manifest field; full-size single and bulk downloads and responsive catalog previews are available. No upscaling or crop changes.
- Indexed file count: 2,522 → 3,115; indexed image bytes: 43,904,059 → 67,700,815. Vercel continues to serve no game artwork.
- Local-only migration and verification: `python scripts/optimize_native.py` and `python scripts/optimize_native.py --check`. No scheduled source synchronization; the temporary staging workflow is removed. Do not run legacy upstream synchronization until reviewed overrides are protected.
- Stage 2 alpha/cropping audit, stage 3 replacement sources, and 1024 px variants remain out of scope.

## Quality stage 2 — 2026-12-27

- Pixel audit: 593 originals; 198 assets flagged for review (73 padding, 89 contrast-fringe, 48 edge contact, 3 islands; overlaps). All 201 selected images inspected across 11 comparison sheets, including 3 unflagged known candidates. No opaque canvas detected. Heuristic signals are not diagnoses.
- Five verified outer-padding improvements: Gold Pass, Start Flag, Podium, Town Hall 10, Builder Base Baby Dragon portrait. A strict nonzero-alpha bounding rectangle with 2px safety margin preserves every visible pixel. Existing default and explicit WebP sizes for these assets use the crop; the original and native `-full.webp` retain the source canvas, and `-trimmed.webp` is available as an additional lossless native crop.
- Barch and Balloon Squad original padding concerns were not confirmed by alpha bounds (98.4% and 98.8% of canvas bounding area). Preserve both. League families and Capital Halls use intentionally consistent framing; retain it. Existing no-padding Legend variants are distinct. Bright/dark fringes are largely normal shading and antialiasing; no blanket removal. Particle islands on Apprentice Warden, Meteor Golem and Electrofire Wizard are intentional effects.
- Builder Base Battle Machine and Battle Copter use strongly cropped source artwork, Mega Sparky touches the source edge. Missing image content cannot be restored by cropping: compare better sources in stage 3. Ore edges remain tightly cropped, but no obvious missing large section on the comparison sheets; preserve until better sources are found. Legendary Chest has clean margin on all four sides.
- Reports: `reports/quality-stage2/audit.json`, `summary.json`, `review-01.webp` through `review-11.webp`, `corrections.json`, `confirmed-before-after.webp`. Local-only commands: `python scripts/audit_graphics.py`, `python scripts/apply_reviewed_trims.py --check`, `python scripts/optimize_native.py --check`. Audit requires Pillow, NumPy and SciPy. No new scheduled workflow. Stage 3 and stage 4 not started.

## Quality stage 3 — 2026-12-27

- 542 alternatives matched to 358 assets; 481 decoded; 156 larger candidates reviewed on nine comparison sheets; 61 approved replacements imported, with 68 additional preset files. 593 assets and 3,188 image paths after import. Source artwork and existing URLs retained except the approved source replacements; lossless format conversion where necessary. Stage 2 trims retained. See `reports/quality-stage3/applied.json` and comparison evidence. No claim that all third-party artwork is verified native-resolution.
- Merged stage-1 branch removed after ancestor verification. Stage 3 import workflow removed after successful verification.

## Quality stage 4 — 2026-12-27

- Added 17 eligible 1024 px WebP presets from current local sized-source canvases, with no upscaling; all 3,188 previously indexed image files are byte-identical. Two native sources exceed 1024 px but have reviewed cropped canvases below 1024 px; keep native full-size WebP available without creating an upscaled crop.
- 593 assets, 3,205 indexed image files. Additional image storage: 1613318 bytes. All 593 entries have `quality` metadata schema version 1 (decoded canvas, nonzero-alpha bounding box, effective content dimensions, transparency, native format, largest preset and actual variant dimensions). Bands measure stored pixels, not visual fidelity. Counts: {"under_128":124,"256_to_511":191,"128_to_255":222,"512_to_1023":46,"1024_plus":10}.
- Inspector and JSON export expose quality data; single and bulk 1024 downloads with closest-smaller fallback. Catalog thumbnails unchanged. No raster assets deployed to Vercel.
- Local generation and verification: `python scripts/extend_quality_formats.py` and `python scripts/extend_quality_formats.py --check`. Evidence in `reports/quality-stage4/quality.json`. Temporary workflow removed; no scheduled sync added. Legacy upstream synchronization remains unsafe for reviewed overrides.
