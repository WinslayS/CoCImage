"""Stage 1: local-only native-resolution WebP, no source changes or downloads."""
import argparse
import hashlib
import io
import json
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]

def native_webp(raw, dimensions):
    with Image.open(io.BytesIO(raw)) as opened:
        image = ImageOps.exif_transpose(opened).convert("RGBA")
        assert image.size == tuple(dimensions), (image.size, dimensions)
        # Existing WebP is already encoded; do not introduce a second lossy pass.
        if opened.format == "WEBP" and opened.size == image.size and opened.getexif().get(274, 1) == 1:
            result = raw
        else:
            buf = io.BytesIO()
            image.save(buf, "WEBP", lossless=True, method=6, exact=True)
            result = buf.getvalue()
    with Image.open(io.BytesIO(result)) as check:
        assert check.format == "WEBP" and check.size == image.size
        assert check.convert("RGBA").tobytes() == image.tobytes(), "Native WebP altered decoded pixels"
    return result

def safe_path(root, relative):
    p = (root / relative).resolve()
    assert p.is_relative_to(root) and relative.startswith(("originals/", "web/")), relative
    return p

def run(root, check_only=False):
    manifest_path = root / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assets = manifest["files"]
    assert manifest["asset_count"] == len(assets)
    old_paths = {p for a in assets for p in (a["original"],a["web"],*a["variants"].values())}
    full_paths = set()
    changed = 0
    before_bytes = sum(safe_path(root,p).stat().st_size for p in old_paths)
    for asset in assets:
        original = safe_path(root, asset["original"])
        default = safe_path(root, asset["web"])
        raw = original.read_bytes()
        assert len(raw) == asset["bytes"] and hashlib.sha256(raw).hexdigest() == asset["sha256"], asset["id"]
        max_side = max(asset["dimensions"])
        full_path = asset["web"].removesuffix(".webp") + "-full.webp"
        assert full_path not in old_paths and full_path not in full_paths, full_path
        full_paths.add(full_path)
        full = safe_path(root,full_path)
        if check_only:
            assert asset.get("full_web") == full_path, asset["id"]
            with Image.open(io.BytesIO(raw)) as source, Image.open(full) as result:
                assert result.format == "WEBP" and result.size == tuple(asset["dimensions"])
                assert result.convert("RGBA").tobytes() == ImageOps.exif_transpose(source).convert("RGBA").tobytes(), asset["id"]
        else:
            encoded = native_webp(raw,asset["dimensions"])
            full.write_bytes(encoded)
            asset["full_web"] = full_path
        with Image.open(default) as opened:
            default_size = max(opened.size)
            assert opened.format == "WEBP"
        expected = min(128,max_side)
        if default_size != expected:
            assert not check_only and max_side < 128 and default_size < max_side, asset["id"]
            default.write_bytes(full.read_bytes())
            changed += 1
        with Image.open(default) as opened:
            assert max(opened.size) == expected, asset["id"]
        for size,path in asset["variants"].items():
            with Image.open(safe_path(root,path)) as im:
                assert im.format == "WEBP" and max(im.size) == int(size) <= max_side, path
    if not check_only:
        manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"assets":len(assets),"full_webp":len(full_paths),"corrected_defaults":changed,"existing_files":len(old_paths),"indexed_files":len(old_paths|full_paths),"old_bytes":before_bytes,"new_bytes":sum(safe_path(root,p).stat().st_size for p in old_paths|full_paths),"check_only":check_only}),flush=True)

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--check",action="store_true")
    args=parser.parse_args()
    run(ROOT,args.check)
