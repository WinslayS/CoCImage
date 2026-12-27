# CoCImage

Unofficial, source-traceable Clash of Clans image library intended for fast websites.

## Asset naming

All generated paths use descriptive **English lowercase snake_case** names. Numeric levels and variants are explicit. These are stable, website-friendly filenames derived from the source's English asset identifiers — not claims about Supercell's internal file naming.

| Purpose | Example |
| --- | --- |
| Troop icon | `originals/troops/ice_golem_icon.webp` |
| Troop portrait | `originals/troops/ice_golem_portrait.webp` |
| Hero equipment | `originals/equipment/giant_arrow.webp` |
| Home Village Town Hall | `originals/town_halls/town_hall_19.webp` |
| Builder Base Builder Hall | `originals/builder_halls/builder_hall_10.webp` |
| Clan Capital Hall | `originals/capital_halls/capital_hall_10.png` |
| Small website icon | `web/troops/ice_golem_icon-64.webp` |
| Normal website icon | `web/troops/ice_golem_icon-128.webp` |

For the web, 64, 128, 256, 512 and 1024 px variants are produced when the source image is large enough; tiny images are never upscaled. Stored source artwork is preserved in `originals/`; reviewed source replacements may be converted losslessly to retain existing URLs, while `web/` uses compressed WebP. The unsuffixed WebP is 128 px or native size for smaller images. Every asset also has a `-full.webp` at native resolution, referenced as `full_web` in the manifest. Existing size-specific URLs remain stable. Reviewed transparent-padding corrections are recorded as an optional `trim` object; `-trimmed.webp` retains the cropped native pixels, size variants use that crop, and originals and full-size WebP retain the source canvas.

Every entry in `manifest.json` contains `id`, `slug`, `category`, `name_en`, `kind`, `level` (for hall images), `original`, `web`, `full_web`, `variants`, image dimensions, checksum, and the original upstream path and link. The stable website asset ID uses the same category and slug, for example `troops/ice_golem_icon` and `town_halls/town_hall_19`. Display names may be refined without changing those identifiers.

`quality_schema_version: 1` adds an objective `quality` record per asset: decoded source format, source and sized-source measurements (canvas, alpha bounds, content dimensions, bounding-box fraction and transparency), visible-content resolution band, largest preset, actual variant dimensions, source hash and reviewed-replacement status. The bands are measured pixel dimensions, not visual fidelity scores. `python scripts/extend_quality_formats.py` updates the local metadata and creates missing 1024 px files; `--check` verifies them. No upscaling.

### Scope

- Troops, heroes, equipment, pets, guardians, spells, permanent magic items, permanent Magic Snacks, and relevant icons. Hero skins, sceneries, temporary event-only content and retired items are excluded. Equipment introduced through events remains in scope when it is permanently usable. Mixed item categories use explicit permanent-item allowlists; review new permanent items before adding them.
- Three game contexts are kept separate whenever their in-game artwork differs: regular troop icons under `troops/`, identifiable Builder Base-exclusive troops and heroes under `builder_base/`, and dedicated Capital army/spell icons under `clan_capital/`. Do not assume identical names mean identical icons.
- League badges for the Home Village, Builder Base, Clan War Leagues and Clan Capital under `leagues/`, plus game attack/war/raid/trophy/shield UI icons under `battle_ui/`.
- Gold, elixir, dark elixir, builder resources, capital resources, ores and medals under `resources/`.
- Only the **main hall** for each village: all available Town Hall levels, all Builder Hall levels, all Clan Capital Hall levels; **no defenses, resource buildings, traps, or District Hall buildings**.
- Ambiguous shared troop names (e.g. Baby Dragon across modes) require a verified mode-specific icon before assigning them to another context. Distinct source images are preserved even if art looks similar.
- New image sets depend on the availability and completeness of the upstream source.

### Sync

The workflow `.github/workflows/sync-assets.yml` runs `scripts/sync_assets.py` to fetch public source files and generate the website variants. Check the Actions run and `manifest.json` for actual import status and errors.

### Copyright and fan content

Clash of Clans game artwork © Supercell. CoCImage is an unofficial fan project and is not endorsed by Supercell. Use of game artwork is subject to the [Supercell Fan Content Policy](https://supercell.com/en/fan-content-policy/). Original asset provenance is retained in `manifest.json`.

## Developer website

The static Astro + TypeScript catalog lives in [`site/`](site/). See [website setup and deployment](site/README.md) for local development and Vercel configuration. The site reads the existing manifest and links directly to the repository images; it does not deploy game artwork to Vercel. The local stage-1 quality migration (`python scripts/optimize_native.py`) never downloads or replaces originals. Do not run the legacy upstream sync until manually reviewed overrides are protected.
