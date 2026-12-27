"""Import only visually reviewed UI artwork and Capital full-unit art, no replacement."""
import hashlib,io,json
from pathlib import Path
from urllib.request import urlopen,Request
from urllib.parse import quote
from PIL import Image,ImageOps
from optimize_native import native_webp
from extend_quality_formats import run as extend_quality
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"reports/extra-artwork"
mp=ROOT/"manifest.json"
manifest=json.loads(mp.read_text())
assets={a["id"]:a for a in manifest["files"]}
old_paths={p for a in assets.values() for p in (a["original"],a["web"],a["full_web"],*a["variants"].values(),*([a["trim"]["path"]] if a.get("trim") else []))}
recipe=json.loads((OUT/"approved.json").read_text())
pending={};rows=[]
def encode(im):
    b=io.BytesIO();im.save(b,"WEBP",quality=82,method=6,exact=True);return b.getvalue()
for item in recipe:
    ident=item["id"]
    assert ident not in assets,ident
    url="https://raw.githubusercontent.com/"+item["repo"]+"/"+item["ref"]+"/"+quote(item["path"],safe="/")
    with urlopen(Request(url,headers={"User-Agent":"CoCImage-reviewed-artwork"}),timeout=30) as f:raw=f.read(12000001)
    assert len(raw)<=12000000 and hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==item["git_sha"],ident
    with Image.open(io.BytesIO(raw)) as opened:
        fmt=opened.format
        assert fmt in ("PNG","WEBP") and getattr(opened,"n_frames",1)==1
        im=ImageOps.exif_transpose(opened).convert("RGBA")
    assert im.getchannel("A").getbbox() and im.getchannel("A").getextrema()[0]==0 and max(im.size)<=4096
    original="originals/"+ident+(".png" if fmt=="PNG" else ".webp")
    web="web/"+ident+".webp"
    full="web/"+ident+"-full.webp"
    outputs={original:raw,full:native_webp(raw,list(im.size))}
    variants={}
    for size in (64,128,256,512):
        if max(im.size)<size:continue
        p="web/"+ident+"-"+str(size)+".webp"
        v=im.copy();v.thumbnail((size,size),Image.Resampling.LANCZOS)
        assert max(v.size)==size
        outputs[p]=encode(v);variants[str(size)]=p
    outputs[web]=outputs[variants["128"]] if "128" in variants else outputs[full]
    for p,data in outputs.items():
        assert p not in old_paths and p not in pending and not (ROOT/p).exists(),p
        pending[p]=data
    a={"id":ident,"slug":ident.split("/")[-1],"category":ident.split("/")[0],"name_en":item["name"],"kind":item["kind"],"level":None,"source_path":item["path"],"source_display_name":item["name"],"original":original,"web":web,"full_web":full,"variants":variants,"dimensions":list(im.size),"bytes":len(raw),"sha256":hashlib.sha256(raw).hexdigest(),"source":"https://github.com/"+item["repo"]+"/blob/"+item["ref"]+"/"+item["path"],"reviewed_import":True,"source_notes":item["notes"]}
    assets[ident]=a
    rows.append({"id":ident,"dimensions":list(im.size),"source":a["source"],"notes":item["notes"]})
for p,data in pending.items():
    path=ROOT/p;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
manifest["files"]=sorted(assets.values(),key=lambda a:(a["category"],a["id"]))
manifest["asset_count"]=len(assets)
mp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
# Stage-4 quality metadata and eligible HD variants for the additions.
extend_quality(ROOT)
extend_quality(ROOT,True)
(OUT/"applied.json").write_text(json.dumps({"added":len(rows),"assets":rows},indent=2)+"\n")
print(json.dumps({"added":len(rows),"assets":rows}),flush=True)
