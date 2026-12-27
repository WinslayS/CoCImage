#!/usr/bin/env python3
"""Mirror selected public ClashKing game-art files and make small website WebP assets."""
from __future__ import annotations

import concurrent.futures
import hashlib
import io
import json
import os
import re
import unicodedata
from pathlib import Path
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from PIL import Image, ImageOps

SOURCE_REPO = "ClashKingInc/ClashKingAssets"
SOURCE_BRANCH = "main"
SOURCE_TREE = f"https://raw.githubusercontent.com/{SOURCE_REPO}/{SOURCE_BRANCH}/assets/manifest.json"
SOURCE_RAW = f"https://raw.githubusercontent.com/{SOURCE_REPO}/{SOURCE_BRANCH}/"
SIZES = (64, 128, 256, 512)
ROOT = Path(__file__).resolve().parent.parent

# Only regular, permanent troops and permanent Squads; no event-only troops.
# Permanent roster checked against Supercell's November 2026 release notes.
PERMANENT_TROOPS = set("""
apprentice_warden archer baby_dragon balloon barbarian bowler dragon dragon_rider
druid electro_dragon electro_titan flame_flinger furnace giant goblin golem
headhunter healer hog_rider ice_golem ice_hound inferno_dragon lava_hound
log_launcher miner minion meteor_golem pekka rocket_balloon root_rider
ruin_witch siege_barracks sky_wagon sneaky_goblin stone_slammer
super_archer super_barbarian super_bowler super_dragon super_giant
super_hog_rider super_miner super_minion super_valkyrie super_wall_breaker
super_witch super_wizard super_yeti thrower troop_launcher valkyrie
wall_breaker wall_wrecker witch wizard yeti battle_blimp battle_drill
""".split()) | set("""
barch_squad giant_wizard_squad wall_breaker_squad minion_squad
balloon_squad golem_witch_squad hog_rider_squad miner_squad
healer_squad pekka_titan_squad dragons_squad baby_dragon_squad
""".split())

# Supplementary sources for two actual game icons missing from the primary
# upstream. If an external source is unavailable, the manifest reports this;
# the script must never manufacture or silently substitute an icon.
EXTERNAL_ASSETS = [
    {
        "path": "external/equipment/blizzard_axe.png",
        "target": "equipment/blizzard_axe.png",
        "display_name": "Blizzard Axe",
        "source_url": "https://clashcalc.com/assets/equipment/barbarian_king/BK_blizzard_axe.png",
    },
    {
        "path": "external/builder_base/baby_dragon_icon.png",
        "target": "builder_base/troops/baby_dragon_icon.png",
        "display_name": "Baby Dragon",
        "source_url": "https://media.githubusercontent.com/media/LOST-Family/LOSTAssets/main/assets/builder-base/troops/baby-dragon/baby-dragon-icon.png",
        "expected_sha256": "d9ce3c629393159c279c69326af73437cc9d96368513689d4c220bc751dc51f1d",
    },
]

# Builder Base's 11 distinct, non-seasonal troop types provided by upstream.
# Baby Dragon is a twelfth, shared-name troop whose Builder Base-specific art
# needs a separate verified image; its Home Village icon must not be relabeled.
PERMANENT_TROOPS |= set("""
raged_barbarian sneaky_archer boxer_giant beta_minion bomber cannon_cart
night_witch drop_ship power_pekka hog_glider electrofire_wizard
""".split())

PERMANENT_SPELLS = set("""
angry_spell bat_spell clone_spell earthquake_spell freeze_spell haste_spell
healing_spell heroic_spell ice_block_spell invisibility_spell jump_spell
lightning_spell overgrowth_spell poison_spell rage_spell recall_spell
revive_spell skeleton_spell totem_spell
""".split())


# Mixed upstream categories contain retired and event-only items.
# Only confirmed permanent items are accepted; review new items before adding them.
PERMANENT_ITEMS = {
    "chests": set("""
chest epic_chest rare_chest legendary_chest ore_chest snack_pack 2_star_snack_pack 5_star_snack_pack
""".split()),
    "magic_snacks": set("""
2x_battle_bake 3x_battle_bake 4x_battle_bake builder_bite clan_castle_cake clan_castle_slice mighty_morsel power_pancakes star_bonus_snack study_soup loot_cart_lolly
""".split()),
    "magic_items": set("""
book_of_building book_of_everything book_of_fighting book_of_heroes book_of_spells builder_potion builder_star_jar clock_tower_potion hammer_of_building hammer_of_fighting hammer_of_heroes hammer_of_spells hero_potion pet_potion power_potion research_potion resource_potion rune_of_builder_elixir rune_of_builder_gold rune_of_dark_elixir rune_of_elixir rune_of_gold shovel_of_obstacles super_potion wall_ring
""".split()),
    "resources": set("""
builder_elixir builder_gold capital_gold dark_elixir elixir gems glowy_ore gold league_medals raid_medals ranked_medals shiny_ore sparky_stones starry_ore
""".split()),
}


def get_bytes(url: str, max_attempts: int = 4) -> bytes:
    request = Request(url, headers={"User-Agent": "CoCImage-fan-asset-sync", "Accept": "application/octet-stream"})
    for attempt in range(max_attempts):
        try:
            with urlopen(request, timeout=35) as response:
                return response.read()
        except (HTTPError, URLError, TimeoutError) as exc:
            if attempt == max_attempts - 1:
                raise RuntimeError(f"Download failed: {url}") from exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(url)


def include(path: str) -> bool:
    if not path.startswith("assets/") or not path.lower().endswith((".webp", ".png")):
        return False
    parts = path.split("/")
    cat = parts[1]
    file = parts[-1]
    if cat == "troops":
        return file in {"icon.webp", "portrait.webp"} and parts[2] in PERMANENT_TROOPS
    if cat in {"heroes", "pets", "guardians"}:
        return file in {"icon.webp", "portrait.webp"}
    if cat == "spells":
        return Path(file).stem in PERMANENT_SPELLS
    if cat in {"skins", "sceneries"}:
        return False
    if cat in PERMANENT_ITEMS:
        return Path(file).stem in PERMANENT_ITEMS[cat]
    if cat in {"equipment", "helpers", "clan_labels", "player_labels"}:
        return True
    # For base progression only the primary halls matter: no defenses,
    # traps, resource buildings, or district halls.
    if cat == "buildings":
        return (
            path.startswith("assets/buildings/home-village/town_hall/")
            or path.startswith("assets/buildings/builder-base/builder_hall/")
        )
    if cat == "capital-base":
        return (
            path.startswith("assets/capital-base/capital-hall-pics/Building_CC_Capital_Hall_level_")
            or path.startswith("assets/capital-base/troop-pics/")
            or path.startswith("assets/capital-base/spell-pics/")
        )
    if cat == "leagues":
        return parts[2] in {"builder-base", "capital-leagues", "cwl", "league-tier"}
    if cat == "icons":
        # Battle, stars, shields, war, raid, trophies, rank and related UI symbols.
        return file.startswith(("Icon_HV_", "Icon_BB_", "Icon_CC_", "Icon_DC_"))
    return False


def slug(text: str) -> str:
    # English ASCII, lowercase, stable in URLs, imports, and filenames.
    normalized = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"_+", "_", re.sub(r"[^a-z0-9]+", "_", normalized.lower())).strip("_")


def asset_location(entry: dict) -> Path:
    if entry.get("target"):
        return Path(entry["target"])
    source = Path(entry["path"][len("assets/"):])
    category = source.parts[0]
    if category == "buildings":
        if source.parts[1:3] == ("home-village", "town_hall"):
            target_cat, hall = "town_halls", "town_hall"
        elif source.parts[1:3] == ("builder-base", "builder_hall"):
            target_cat, hall = "builder_halls", "builder_hall"
        else:
            raise ValueError("Unexpected non-hall building: " + entry["path"])
        return Path(target_cat) / f"{hall}_{slug(source.stem.removeprefix('level_'))}{source.suffix.lower()}"
    if category == "capital-base":
        if source.parts[1] == "capital-hall-pics":
            if not source.stem.startswith("Building_CC_Capital_Hall_level_"):
                raise ValueError("Unexpected non-capital-hall: " + entry["path"])
            level = source.stem.removeprefix("Building_CC_Capital_Hall_level_")
            return Path("capital_halls") / f"capital_hall_{slug(level)}{source.suffix.lower()}"
        if source.parts[1] in {"troop-pics", "spell-pics"}:
            subcategory = "troops" if source.parts[1] == "troop-pics" else "spells"
            prefix = "Icon_CC_Troop_" if subcategory == "troops" else "Icon_CC_Spell_"
            if subcategory == "troops":
                clean = source.stem.removeprefix("Icon_CC_Mega_Troop_").removeprefix(prefix)
            else:
                clean = source.stem.removeprefix(prefix)
            return Path("clan_capital") / subcategory / f"{slug(clean)}_icon{source.suffix.lower()}"
        raise ValueError("Unsupported Capital asset: " + entry["path"])
    if category == "leagues":
        return Path("leagues") / source.parts[1] / f"{slug(source.stem)}{source.suffix.lower()}"
    if category == "icons":
        return Path("battle_ui") / f"{slug(source.stem)}{source.suffix.lower()}"
    # Clearly identifiable Builder Base-exclusive troops are kept in their own namespace.
    # Shared names such as Baby Dragon need a validated separate source before being duplicated.
    builder_only = {
        "raged_barbarian", "sneaky_archer", "boxer_giant", "beta_minion",
        "bomber", "cannon_cart", "night_witch", "drop_ship",
        "power_pekka", "hog_glider", "electrofire_wizard",
    }
    if category == "troops" and source.parts[1] in builder_only:
        return Path("builder_base") / "troops" / f"{slug(source.parts[1])}_{slug(source.stem)}{source.suffix.lower()}"
    if category == "heroes" and source.parts[1] in {"battle_machine", "battle_copter"}:
        return Path("builder_base") / "heroes" / f"{slug(source.parts[1])}_{slug(source.stem)}{source.suffix.lower()}"
    # Preserve troop / hero / pet type as part of the filename instead of 100s of icon.webp files.
    base = "_".join(source.with_suffix("").parts[1:])
    return Path(category) / f"{slug(base)}{source.suffix.lower()}"


def convert(entry: dict) -> dict:
    rel = entry["path"].removeprefix("assets/")
    destination = asset_location(entry)
    original = ROOT / "originals" / destination
    web_base = ROOT / "web" / destination.with_suffix("")
    raw = get_bytes(entry.get("source_url", SOURCE_RAW + entry["path"]), max_attempts=1 if entry.get("source_url") else 4)
    if entry.get("expected_sha256") and hashlib.sha256(raw).hexdigest() != entry["expected_sha256"]:
        raise RuntimeError(f"Image checksum mismatch: {entry['path']}")
    original.parent.mkdir(parents=True, exist_ok=True)
    web_base.parent.mkdir(parents=True, exist_ok=True)
    original.write_bytes(raw)

    with Image.open(io.BytesIO(raw)) as opened:
        image = ImageOps.exif_transpose(opened)
        if image.mode not in ("RGB", "RGBA"):
            image = image.convert("RGBA" if "A" in image.getbands() or "transparency" in image.info else "RGB")
        source_width, source_height = image.size
        max_side = max(source_width, source_height)
        variants = {}
        for size in SIZES:
            if max_side < size:
                continue
            thumb = image.copy()
            thumb.thumbnail((size, size), Image.Resampling.LANCZOS)
            output = web_base.parent / (web_base.name + f"-{size}.webp")
            output.parent.mkdir(parents=True, exist_ok=True)
            thumb.save(output, "WEBP", quality=82, method=6, exact=True)
            variants[str(size)] = str(output.relative_to(ROOT))
        default = web_base.parent / (web_base.name + ".webp")
        if variants:
            if '128' in variants:
                default.write_bytes((ROOT / variants['128']).read_bytes())
            else:
                image.save(default, 'WEBP', lossless=True, method=6, exact=True)
        else:
            image.save(default, "WEBP", quality=82, method=6, exact=True)
    from optimize_native import native_webp
    full = web_base.parent / (web_base.name + '-full.webp')
    full.write_bytes(native_webp(raw, (source_width, source_height)))
    # Migrate previously imported original paths only AFTER replacement is created.
    legacy_original = ROOT / "originals" / rel
    legacy_base = ROOT / "web" / Path(rel).with_suffix("")
    if legacy_original != original:
        legacy_original.unlink(missing_ok=True)
    legacy_web = legacy_base.parent / (legacy_base.name + ".webp")
    if legacy_web != default:
        legacy_web.unlink(missing_ok=True)
        for obsolete in legacy_base.parent.glob(legacy_base.name + "-*.webp"):
            obsolete.unlink(missing_ok=True)

    source_parts = Path(rel).parts
    category = destination.parts[0]
    name_slug = destination.stem
    upstream_name = entry.get("display_name")

    def humanize(value: str) -> str:
        value = value.replace("_", " ").replace("-", " ").title()
        value = value.replace("P E K K A", "P.E.K.K.A.")
        value = re.sub(r"\bPekka\b", "P.E.K.K.A.", value)
        value = re.sub(r"(\d+)Th\b", r"\1th", value)
        value = value.replace("2X", "2x").replace("3X", "3x").replace("4X", "4x")
        value = value.replace("Dragons Squad", "Dragon Squad")
        value = value.replace("Builder S Apprentice", "Builder's Apprentice")
        return value

    level_match = re.search(r"(?:hall_)(\d+)(?:_|$)", name_slug)
    if entry.get("target"):
        name_en = entry["display_name"]
        kind = "icon"
    elif category in {"town_halls", "builder_halls", "capital_halls"}:
        noun = {"town_halls": "Town Hall", "builder_halls": "Builder Hall", "capital_halls": "Capital Hall"}[category]
        level = level_match.group(1) if level_match else "Unknown"
        suffix = name_slug.split(f"hall_{level}_", 1)[-1] if f"hall_{level}_" in name_slug else ""
        name_en = f"{noun} {level}" + (f" — {humanize(suffix)}" if suffix else "")
        kind = "hall"
    elif source_parts[-1] in {"icon.webp", "portrait.webp"}:
        name_en = humanize(source_parts[-2])
        kind = Path(source_parts[-1]).stem
    elif category == "clan_capital":
        name_en = humanize(name_slug.removesuffix("_icon"))
        kind = destination.parent.name.rstrip("s") + "_icon"
    elif category == "leagues":
        name_en = humanize(name_slug)
        kind = "league"
    elif category in {"equipment", "spells", "resources", "magic_items", "magic_snacks",
                      "chests", "clan_labels", "player_labels", "helpers"}:
        name_en = humanize(name_slug)
        kind = "image"
    else:
        name_en = str(upstream_name or humanize(name_slug)).strip()
        kind = "image"
    return {
        "id": destination.with_suffix("").as_posix(),
        "slug": name_slug,
        "category": category,
        "name_en": name_en,
        "kind": kind,
        "level": int(level_match.group(1)) if level_match and kind == "hall" else None,
        "source_path": entry["path"],
        "source_display_name": upstream_name,
        "original": str(original.relative_to(ROOT)),
        "web": str(default.relative_to(ROOT)),
        "full_web": str(full.relative_to(ROOT)),
        "variants": variants,
        "dimensions": [source_width, source_height],
        "bytes": len(raw),
        "sha256": hashlib.sha256(raw).hexdigest(),
        "source": entry.get("source_url") or f"https://github.com/{SOURCE_REPO}/blob/{SOURCE_BRANCH}/{entry['path']}",
    }


def main() -> None:
    upstream_manifest = json.loads(get_bytes(SOURCE_TREE))
    entries = [{"type": "blob", "path": "assets/" + item["path"], "display_name": item.get("display_name")}
               for group in upstream_manifest["assets"].values()
               for item in group if include("assets/" + item["path"])]
    entries.extend(EXTERNAL_ASSETS)
    entries.sort(key=lambda item: item["path"])
    seen_paths = {}
    for item in entries:
        dest = str(asset_location(item)).lower()
        if dest in seen_paths:
            raise RuntimeError(f"Destination collision: {seen_paths[dest]} and {item['path']} -> {dest}")
        seen_paths[dest] = item["path"]
    print(f"Syncing {len(entries)} selected assets", flush=True)
    old_manifest_path = ROOT / "manifest.json"
    old_manifest = json.loads(old_manifest_path.read_text(encoding="utf-8")) if old_manifest_path.exists() else {"files": []}
    files, failures, unavailable_supplementary = [], [], []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futures = {pool.submit(convert, entry): entry["path"] for entry in entries}
        for future in concurrent.futures.as_completed(futures):
            path = futures[future]
            try:
                files.append(future.result())
            except Exception as error:
                entry = next(item for item in entries if item["path"] == path)
                if entry.get("source_url"):
                    unavailable_supplementary.append({"path": path, "url": entry["source_url"], "reason": str(error)})
                    print(f"External image unavailable: {path}: {error}", flush=True)
                else:
                    failures.append({"path": path, "error": str(error)})
                    print(f"FAILED {path}: {error}", flush=True)
    files.sort(key=lambda f: f["id"])

    def all_paths(items):
        return {p for item in items for p in ([item["original"], item["web"]] + ([item["full_web"]] if item.get("full_web") else []) + list(item.get("variants", {}).values()))}

    # Remove only images generated by a PREVIOUS sync and no longer selected.
    # This avoids deleting independently added user assets.
    old_paths = all_paths(old_manifest.get("files", []))
    new_paths = all_paths(files)
    removed = 0
    for stale_path in old_paths - new_paths:
        if not stale_path.startswith(("originals/", "web/")):
            continue
        target = (ROOT / stale_path).resolve()
        if target.is_relative_to(ROOT) and target.is_file():
            target.unlink()
            removed += 1
    print(f"Removed {removed} obsolete generated files", flush=True)

    ids = [f["id"] for f in files]
    if len(ids) != len(set(ids)):
        raise RuntimeError("Duplicate website asset IDs after sync")
    expected_squads = set("barch giant_wizard wall_breaker minion balloon golem_witch hog_rider miner healer pekka_titan dragons baby_dragon".split())
    squad_icons = {f["slug"].removesuffix("_squad_icon") for f in files if f["category"] == "troops" and f["slug"].endswith("_squad_icon")}
    if expected_squads != squad_icons:
        raise RuntimeError(f"Missing permanent squads: {expected_squads - squad_icons}")
    expected_builder = set("raged_barbarian sneaky_archer boxer_giant beta_minion bomber cannon_cart night_witch drop_ship power_pekka hog_glider electrofire_wizard".split())
    builder_icons = {f["slug"].removesuffix("_icon") for f in files if f["category"] == "builder_base" and f["slug"].endswith("_icon") and "/troops/" in f["original"]}
    if expected_builder != builder_icons:
        raise RuntimeError(f"Missing permanent Builder Base troops: {expected_builder - builder_icons}")
    manifest = {
        "description": "Clash of Clans fan-content image library",
        "naming_convention": "English lowercase snake_case with stable category/id and source_path",
        "source_repository": f"https://github.com/{SOURCE_REPO}",
        "source_manifest_version": upstream_manifest.get("version"),
        "copyright": "Clash of Clans game imagery © Supercell",
        "asset_count": len(files),
        "failed_count": len(failures),
        "files": files,
        "failures": failures,
        "unavailable_supplementary": unavailable_supplementary,
        "temporary_troops_excluded": True,
        "cosmetics_excluded": True,
        "event_only_items_excluded": True,
    }
    (ROOT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Synced {len(files)} files; failed {len(failures)}", flush=True)
    if failures:
        print("Partial sync committed; failed asset details are in manifest.json", flush=True)


if __name__ == "__main__":
    main()
