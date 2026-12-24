#!/usr/bin/env python3
"""Mirror selected public ClashKing game-art files and make small website WebP assets."""
from __future__ import annotations

import concurrent.futures
import hashlib
import io
import json
import os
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


def get_bytes(url: str) -> bytes:
    request = Request(url, headers={"User-Agent": "CoCImage-fan-asset-sync", "Accept": "application/octet-stream"})
    for attempt in range(4):
        try:
            with urlopen(request, timeout=35) as response:
                return response.read()
        except (HTTPError, URLError, TimeoutError) as exc:
            if attempt == 3:
                raise RuntimeError(f"Download failed: {url}") from exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(url)


def include(path: str) -> bool:
    if not path.startswith("assets/") or not path.lower().endswith((".webp", ".png")):
        return False
    parts = path.split("/")
    cat = parts[1]
    file = parts[-1]
    if cat in {"troops", "heroes", "pets", "guardians"}:
        return file in {"icon.webp", "portrait.webp"}
    if cat in {"equipment", "spells", "magic_items", "magic_snacks", "helpers",
               "resources", "chests", "clan_labels", "player_labels"}:
        return True
    if cat == "skins" or cat == "sceneries":
        return file == "icon.webp"
    # For base progression only the primary halls matter: no defenses,
    # traps, resource buildings, or district halls.
    if cat == "buildings":
        return (
            path.startswith("assets/buildings/home-village/town_hall/")
            or path.startswith("assets/buildings/builder-base/builder_hall/")
        )
    if cat == "capital-base":
        return path.startswith("assets/capital-base/capital-hall-pics/Building_CC_Capital_Hall_level_")
    return False


def convert(entry: dict) -> dict:
    rel = entry["path"][len("assets/"):]
    original = ROOT / "originals" / rel
    web_base = ROOT / "web" / Path(rel).with_suffix("")
    raw = get_bytes(SOURCE_RAW + entry["path"])
    original.parent.mkdir(parents=True, exist_ok=True)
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
            pick = "128" if "128" in variants else min(variants.keys(), key=lambda x: abs(int(x) - 128))
            default.write_bytes((ROOT / variants[pick]).read_bytes())
        else:
            image.save(default, "WEBP", quality=82, method=6, exact=True)
    return {
        "path": rel,
        "original": str(original.relative_to(ROOT)),
        "web": str(default.relative_to(ROOT)),
        "variants": variants,
        "dimensions": [source_width, source_height],
        "bytes": len(raw),
        "sha256": hashlib.sha256(raw).hexdigest(),
        "source": f"https://github.com/{SOURCE_REPO}/blob/{SOURCE_BRANCH}/{entry['path']}",
    }


def main() -> None:
    upstream_manifest = json.loads(get_bytes(SOURCE_TREE))
    entries = [{"type": "blob", "path": "assets/" + item["path"]}
               for group in upstream_manifest["assets"].values()
               for item in group if include("assets/" + item["path"])]
    entries.sort(key=lambda item: item["path"])
    print(f"Syncing {len(entries)} upstream assets", flush=True)
    files, failures = [], []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futures = {pool.submit(convert, entry): entry["path"] for entry in entries}
        for future in concurrent.futures.as_completed(futures):
            path = futures[future]
            try:
                files.append(future.result())
            except Exception as error:
                failures.append({"path": path, "error": str(error)})
                print(f"FAILED {path}: {error}", flush=True)
    files.sort(key=lambda f: f["path"])
    manifest = {
        "description": "Clash of Clans fan-content image library",
        "source_repository": f"https://github.com/{SOURCE_REPO}",
        "source_manifest_version": upstream_manifest.get("version"),
        "copyright": "Clash of Clans game imagery © Supercell",
        "asset_count": len(files),
        "failed_count": len(failures),
        "files": files,
        "failures": failures,
    }
    (ROOT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Synced {len(files)} files; failed {len(failures)}", flush=True)
    if failures:
        print("Partial sync committed; failed asset details are in manifest.json", flush=True)


if __name__ == "__main__":
    main()
