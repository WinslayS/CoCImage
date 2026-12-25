# Library audit — 2026-12-25

Scope: permanent gameplay artwork from the existing repository. The audit is a snapshot, not an assertion that every game asset is present.

- 593 indexed assets; 2,522 image files; 20 manifest categories (23 display collections). All manifest paths exist in the repository tree.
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
