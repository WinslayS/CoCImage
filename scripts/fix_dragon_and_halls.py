"""Correct Capital Super Dragon orientation and import visually reviewed TH19 artwork."""
import hashlib,io,json
from pathlib import Path
from urllib.request import Request,urlopen
from PIL import Image,ImageOps
from optimize_native import native_webp
from extend_quality_formats import run as extend_quality,measure
ROOT=Path(__file__).resolve().parents[1]
mp=ROOT/"manifest.json"
manifest=json.loads(mp.read_text())
assets={a["id"]:a for a in manifest["files"]}
def decode(raw):
    with Image.open(io.BytesIO(raw)) as im:
        return ImageOps.exif_transpose(im).convert("RGBA")
def sha(raw):return hashlib.sha256(raw).hexdigest()
def encode(im,fmt,lossless=False):
    b=io.BytesIO()
    if fmt=="PNG":im.save(b,"PNG",optimize=True)
    else:im.save(b,"WEBP",lossless=lossless,quality=82,method=6,exact=True)
    return b.getvalue()
rows=[];skipped=[];pending={}
def replace(a,im,oldraw,source=None,source_raw=None):
    assert not a.get("trim")
    old=decode(oldraw)
    assert sha(oldraw)==a["sha256"]
    fmt="PNG" if a["original"].endswith(".png") else "WEBP"
    raw=encode(im,fmt,True)
    assert decode(raw).tobytes()==im.tobytes()
    variants={}
    paths={a["original"]:raw,a["full_web"]:native_webp(raw,list(im.size))}
    for n in (64,128,256,512,1024):
        if max(im.size)<n:continue
        p=a["web"].removesuffix(".webp")+f"-{n}.webp"
        v=im.copy();v.thumbnail((n,n),Image.Resampling.LANCZOS)
        assert max(v.size)==n
        variants[str(n)]=p;paths[p]=encode(v,"WEBP")
    assert set(a["variants"])<=set(variants)
    assert all(variants[k]==p for k,p in a["variants"].items())
    paths[a["web"]]=paths[variants["128"]] if "128" in variants else paths[a["full_web"]]
    if source:
        a["quality_upgrade"]={"previous":{"dimensions":a["dimensions"],"sha256":a["sha256"],"source":a["source"],"revision":"60b7506b9b5b494c675f387d6883e96512e90b9e"},"source_sha256":sha(source_raw),"effective_gain":round(min(n/o for n,o in zip(measure(im)["content_dimensions"],measure(old)["content_dimensions"])),3)}
        a["source"]=source;a["source_path"]=source.split("/")[-1];a["reviewed_import"]=True
    a.update(dimensions=list(im.size),sha256=sha(raw),bytes=len(raw),variants=variants)
    pending.update(paths)
    rows.append({"id":a["id"],"before":list(old.size),"after":list(im.size),"before_content":measure(old)["content_dimensions"],"after_content":measure(im)["content_dimensions"],"source":a["source"],"action":"replace" if source else "rotate_90_ccw"})
a=assets["clan_capital/troops/super_dragon_portrait"]
raw=(ROOT/a["original"]).read_bytes()
assert sha(raw)=="39499def46e0cf721ff0a2c3d5a86399f75bc356cc5ec67e187e669fbf0806f8"
old=decode(raw)
rotated=old.transpose(Image.Transpose.ROTATE_90)
assert rotated.transpose(Image.Transpose.ROTATE_270).tobytes()==old.tobytes()
a["orientation_correction"]={"degrees_counterclockwise":90,"previous_sha256":sha(raw)}
replace(a,rotated,raw)
# These are the same TH19 designs; do not substitute the Wizard variant,
# whose existing artwork has different lighting effects.
for suffix,code in [("",168057),("_barbarian",168059),("_archer",168058)]:
    ident="town_halls/town_hall_19"+suffix
    url=f"https://cocwiki.com/images/game/th19/town-hall-19-{code}.webp"
    try:
        with urlopen(Request(url,headers={"User-Agent":"Mozilla/5.0"}),timeout=15) as f:newraw=f.read(8000001)
        assert len(newraw)<=8000000
        new=decode(newraw);a=assets[ident];raw=(ROOT/a["original"]).read_bytes();old=decode(raw)
        assert new.getchannel("A").getextrema()[0]==0
        assert min(n/o for n,o in zip(measure(new)["content_dimensions"],measure(old)["content_dimensions"]))>=1.15
        replace(a,new,raw,url,newraw)
    except Exception as e:skipped.append({"id":ident,"error":str(e) or type(e).__name__})
for p,raw in pending.items():
    (ROOT/p).write_bytes(raw)
mp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
extend_quality(ROOT)
extend_quality(ROOT,True)
out=ROOT/"reports/orientation-and-halls";out.mkdir(parents=True,exist_ok=True)
(out/"applied.json").write_text(json.dumps({"assets":rows,"skipped":skipped},indent=2)+"\n")
print(json.dumps({"assets":rows,"skipped":skipped}),flush=True)
