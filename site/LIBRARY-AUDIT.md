# Library audit — 2026-12-25

Scope: permanent gameplay artwork from the existing repository. The audit is a snapshot, not an assertion that every game asset is present.

- 586 indexed assets; 2,486 image files; 20 categories. All manifest paths exist in the repository tree.
- 15 groups of identical original checksums, each consisting of two assets: one battle UI pair and 14 clan/player label pairs. Keep these separate IDs because the contexts differ.
- Town Hall 1–19 plus three TH19 variants; Builder Hall 1–10; Capital Hall 1–10. Hall sorting uses numeric levels.
- Home Village troop groups: Elixir troops, Dark Elixir troops, Super troops, Siege machines, Squads. The November 2026 release notes confirm the permanent Squads and the Elixir/Dark Elixir distinction; the existing icons and portraits are preserved.
- Two known supplementary imports are missing: Blizzard Axe (source request failed) and Builder Base Baby Dragon (source returns bytes that did not match the recorded LFS object checksum). The upstream ClashKingAssets tree has no Blizzard Axe or separate Builder Base Baby Dragon. The LOSTAssets Git tree contains only an LFS pointer for the Builder Base icon; do not use the Home Village icon as a substitute.
- No cosmetic, temporary event or other new files added. Full comparison of all game data and art has not been completed.

References:
- https://supercell.com/en/games/clashofclans/blog/release-notes/the-clash-of-titans-update-is-rolling-out/
- https://supercell.com/en/games/clashofclans/blog/news/an-all-new-equipment-rarity-is-coming-to-clash-of-clans-2/
- https://sc-clashofclans.zendesk.com/hc/en-us/articles/49529094478875-Builder-Base-Heroes-Troops
