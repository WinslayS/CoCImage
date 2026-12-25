"""One-off reviewed image import; never runs on a schedule."""
import hashlib
import io
import json
from pathlib import Path
from urllib.request import Request, urlopen
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
manifest_path = ROOT / "manifest.json"
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
by_id = {a["id"]: a for a in manifest["files"]}
recipe = json.loads((ROOT / "scripts/reviewed-assets/import.json").read_text())
results = []
cache = {}
for item in recipe:
    try:
        if item.get("local"):
            raw = (ROOT / item["local"]).read_bytes()
        else:
            url = item["url"]
            if url not in cache:
                with urlopen(Request(url, headers={"User-Agent":"CoCImage/1.2 (reviewed fan-content asset import)"}), timeout=25) as response:
                    cache[url] = response.read(12*1024*1024+1)
            raw = cache[url]
        if len(raw) > 12*1024*1024:
            raise ValueError("File too large")
        with Image.open(io.BytesIO(raw)) as opened:
            fmt = opened.format
            image = ImageOps.exif_transpose(opened).convert("RGBA")
            image.load()
        if fmt not in ("PNG","WEBP") or image.getchannel("A").getextrema()[0] == 255:
            raise ValueError("Expected transparent PNG or WebP")
        if min(image.size) < 32 or max(image.size) > 4096:
            raise ValueError("Unexpected image size")
        if item.get("split"):
            # Official support sheet contains two separate icons with a gap.
            # Split at a fully transparent vertical column near the centre.
            alpha = image.getchannel("A")
            w,h = image.size
            gaps = [x for x in range(w*35//100,w*65//100) if not alpha.crop((x,0,x+1,h)).getbbox()]
            if not gaps:
                raise ValueError("No transparent gap between Snack Pack images")
            mid = min(gaps,key=lambda x:abs(x-w//2))
            image = image.crop((0,0,mid,h) if item["split"]=="left" else (mid,0,w,h))
            bbox = image.getchannel("A").getbbox()
            if bbox is None: raise ValueError("Empty crop")
            image = image.crop(bbox)
            buf = io.BytesIO()
            image.save(buf,"PNG")
            raw,fmt = buf.getvalue(),"PNG"
        if not image.getchannel("A").getbbox(): raise ValueError("Empty art")
        id = item["id"]
        category,slug = id.split("/")
        ext = "png" if fmt=="PNG" else "webp"
        original = "originals/"+id+"."+ext
        web = "web/"+id+".webp"
        variants = {}
        outputs = {original:raw}
        def encode(im):
            buf = io.BytesIO()
            im.save(buf,"WEBP",quality=82,method=6,exact=True)
            return buf.getvalue()
        for size in (64,128,256,512):
            if max(image.size) < size: continue
            thumb=image.copy()
            thumb.thumbnail((size,size),Image.Resampling.LANCZOS)
            path="web/"+id+"-"+str(size)+".webp"
            variants[str(size)]=path
            outputs[path]=encode(thumb)
        # Preserve native resolution for small UI art rather than making it blurry.
        outputs[web]=outputs[variants["128"]] if "128" in variants else encode(image)
        old=by_id.get(id,{})
        row={
            "id":id,"slug":slug,"category":category,"name_en":item["name"],"kind":item["kind"],"level":None,
            "source_path":item["source_path"],"source_display_name":item["name"],"original":original,"web":web,
            "variants":variants,"dimensions":list(image.size),"bytes":len(raw),"sha256":hashlib.sha256(raw).hexdigest(),
            "source":item["source"],"reviewed_import":True
        }
        if item.get("split"): row["source_transform"]="Lossless crop of the "+item["split"]+" icon in the official two-icon image"
        for path,data in outputs.items():
            dest=ROOT/path
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(data)
        for path in [old.get("original"),old.get("web"),*old.get("variants",{}).values()]:
            if path and path not in outputs:
                (ROOT/path).unlink(missing_ok=True)
        by_id[id]=row
        results.append({"id":id,"status":"imported","dimensions":list(image.size),"source":item["source"]})
    except Exception as exc:
        results.append({"id":item["id"],"status":"failed","error":str(exc),"source":item["source"]})
        print("FAILED",item["id"],str(exc),flush=True)
manifest["files"]=sorted(by_id.values(),key=lambda a:(a["category"],a["id"]))
manifest["asset_count"]=len(by_id)
imported={r["id"] for r in results if r["status"]=="imported"}
resolved={"external/equipment/blizzard_axe.png":"equipment/blizzard_axe","external/builder_base/baby_dragon_icon.png":"builder_base/baby_dragon_icon"}
manifest["unavailable_supplementary"]=[r for r in manifest.get("unavailable_supplementary",[]) if resolved.get(r.get("path")) not in imported]
manifest["reviewed_import_results"]=results
for a in manifest["files"]:
    for p in (a["original"],a["web"],*a["variants"].values()):
        assert (ROOT/p).is_file(),p
    assert hashlib.sha256((ROOT/a["original"]).read_bytes()).hexdigest()==a["sha256"],a["id"]
manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(json.dumps(results,indent=2),flush=True)
if not imported: raise RuntimeError("No images were imported")
