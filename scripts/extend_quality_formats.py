"""Stage 4: measure local source artwork and add 1024px WebP without upscaling.

No downloads, original edits, or changes to existing size variants.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
from PIL import Image, ImageOps

ROOT=Path(__file__).resolve().parents[1]
SIZES=(64,128,256,512,1024)

def safe(root,p):
    dest=(root/p).resolve()
    assert p.startswith(("originals/","web/")) and dest.is_relative_to(root),p
    return dest

def opened(raw):
    with Image.open(io.BytesIO(raw)) as im:
        fmt=im.format
        assert fmt in ("PNG","WEBP") and getattr(im,"n_frames",1)==1
        return ImageOps.exif_transpose(im).convert("RGBA"),fmt

def measure(im):
    alpha=im.getchannel("A")
    bounds=alpha.getbbox()
    assert bounds is not None,"Empty source artwork"
    x,y,r,b=bounds
    return {"dimensions":list(im.size),"content_bbox":list(bounds),
            "content_dimensions":[r-x,b-y],
            "content_bbox_fraction":round((r-x)*(b-y)/(im.width*im.height),6),
            "has_transparency":alpha.getextrema()[0]<255}

def resolution_band(n):
    if n<128:return "under_128"
    if n<256:return "128_to_255"
    if n<512:return "256_to_511"
    if n<1024:return "512_to_1023"
    return "1024_plus"

def encode(im):
    b=io.BytesIO()
    im.save(b,"WEBP",quality=82,method=6,exact=True)
    return b.getvalue()

def run(root,check=False):
    manifest_path=root/"manifest.json"
    manifest=json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest["asset_count"]==len(manifest["files"])
    pending={}
    rows=[]
    for a in manifest["files"]:
        raw=safe(root,a["original"]).read_bytes()
        assert len(raw)==a["bytes"] and hashlib.sha256(raw).hexdigest()==a["sha256"],a["id"]
        original,fmt=opened(raw)
        assert list(original.size)==a["dimensions"]
        full,ffmt=opened(safe(root,a["full_web"]).read_bytes())
        assert ffmt=="WEBP" and full.size==original.size and full.tobytes()==original.tobytes(),a["id"]
        source=original
        if a.get("trim"):
            t=a["trim"]
            source,tfmt=opened(safe(root,t["path"]).read_bytes())
            assert tfmt=="WEBP" and list(source.size)==t["dimensions"]
            assert t["source_sha256"]==a["sha256"]
            assert source.tobytes()==original.crop(tuple(t["bounds"])).tobytes()
        longest=max(source.size)
        variants=a["variants"]
        existing_expected={str(n) for n in SIZES[:-1] if n<=longest}
        assert set(variants)-{"1024"}==existing_expected,a["id"]
        variant_dimensions={}
        for size,path in variants.items():
            n=int(size)
            v,vfmt=opened(safe(root,path).read_bytes())
            assert vfmt=="WEBP" and max(v.size)==n<=longest,a["id"]
            variant_dimensions[size]=list(v.size)
        if longest>=1024:
            p=a["web"].removesuffix(".webp")+"-1024.webp"
            target=source.copy()
            target.thumbnail((1024,1024),Image.Resampling.LANCZOS)
            assert max(target.size)==1024
            if "1024" in variants:
                assert variants["1024"]==p and variant_dimensions["1024"]==list(target.size)
                vbytes=safe(root,p).read_bytes()
                if not check:
                    assert vbytes==encode(target),"Existing 1024 output differs; refusing overwrite"
            else:
                assert not check,"Missing 1024 variant"
                assert not safe(root,p).exists(),"Unindexed target already exists"
                vbytes=encode(target)
                decoded,vfmt=opened(vbytes)
                assert vfmt=="WEBP" and decoded.size==target.size
                assert decoded.getchannel("A").tobytes()==target.getchannel("A").tobytes()
                pending[p]=vbytes
                variants["1024"]=p
                variant_dimensions["1024"]=list(target.size)
        else:
            assert "1024" not in variants,"Upscaled variant"
        native=measure(original)
        effective=measure(source)
        quality={
            "source_format":fmt.lower(),
            "source":native,
            "sized_source":effective,
            "sized_source_kind":"trimmed" if a.get("trim") else "original",
            "resolution_band":resolution_band(max(effective["content_dimensions"])),
            "max_variant_px":max(map(int,variants),default=0),
            "variant_dimensions":variant_dimensions,
            "reviewed_replacement":bool(a.get("quality_upgrade")),
            "source_sha256":a["sha256"]
        }
        if check:assert a.get("quality")==quality,a["id"]
        else:a["quality"]=quality
        rows.append({"id":a["id"],"quality":quality,"variant_1024":variants.get("1024")})
    paths={p for a in manifest["files"] for p in (a["original"],a["web"],a["full_web"],*a["variants"].values(),*([a["trim"]["path"]] if a.get("trim") else []))}
    summary={"assets":len(rows),"native_at_least_1024":sum(max(r["quality"]["source"]["dimensions"])>=1024 for r in rows),"variants_1024":sum(bool(r["variant_1024"]) for r in rows),"indexed_files":len(paths),"resolution_bands":{b:sum(r["quality"]["resolution_band"]==b for r in rows) for b in ("under_128","128_to_255","256_to_511","512_to_1023","1024_plus")},"notes":"Bands describe measured nonzero-alpha content dimensions, not visual fidelity or provenance. Sized variants never upscale. Source canvas retained in full_web."}
    report={"summary":summary,"assets":rows}
    report_path=root/"reports/quality-stage4/quality.json"
    if check:
        assert manifest["quality_schema_version"]==1
        assert json.loads(report_path.read_text())==report
        assert not pending
    else:
        for p,data in pending.items():safe(root,p).write_bytes(data)
        manifest["quality_schema_version"]=1
        manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        report_path.parent.mkdir(parents=True,exist_ok=True)
        report_path.write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({**summary,"new_files":len(pending),"new_bytes":sum(map(len,pending.values())),"check_only":check}),flush=True)

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--check",action="store_true")
    args=p.parse_args()
    run(ROOT,args.check)
