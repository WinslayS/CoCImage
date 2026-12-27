"""Reviewed second artwork pass. Stable URLs; never upscale or replace a reviewed trim."""
import hashlib,io,json
from pathlib import Path
from urllib.request import urlopen,Request
from urllib.parse import quote
from PIL import Image,ImageOps,ImageDraw
from optimize_native import native_webp
from extend_quality_formats import run as extend_quality,measure

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"reports/quality-magic-items"
mp=ROOT/"manifest.json"
manifest=json.loads(mp.read_text())
assets={a["id"]:a for a in manifest["files"]}
previous={a["id"]:dict(a) for a in manifest["files"]}
recipe=json.loads((OUT/"approved.json").read_text())
pending={};rows=[];skipped=[];previews=[]
def sha(raw):return hashlib.sha256(raw).hexdigest()
def load(raw):
    with Image.open(io.BytesIO(raw)) as opened:
        assert opened.format in ("PNG","WEBP") and getattr(opened,"n_frames",1)==1
        im=ImageOps.exif_transpose(opened).convert("RGBA")
    assert im.getchannel("A").getbbox() and im.getchannel("A").getextrema()[0]==0 and max(im.size)<=4096
    return im
def encode(im,fmt="WEBP",lossless=False):
    b=io.BytesIO()
    if fmt=="PNG":im.save(b,"PNG",optimize=True)
    else:im.save(b,"WEBP",quality=82,method=6,exact=True,lossless=lossless)
    return b.getvalue()
def paths(a):return {a["original"],a["web"],a["full_web"],*a["variants"].values(),*([a["trim"]["path"]] if a.get("trim") else [])}
existing=set().union(*(paths(a) for a in previous.values()))
for item in recipe:
    ident=item["id"]
    try:
        # All downloaded source bytes must match the visually reviewed Git blob.
        url="https://raw.githubusercontent.com/"+item["repo"]+"/"+item["ref"]+"/"+quote(item["path"],safe="/")
        with urlopen(Request(url,headers={"User-Agent":"CoCImage-reviewed-quality"}),timeout=30) as f:raw=f.read(12000001)
        assert len(raw)<=12000000 and hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==item["git_sha"],"source hash mismatch"
        im=load(raw);source_dims=list(im.size);source_hash=sha(raw)
        source_url="https://github.com/"+item["repo"]+"/blob/"+item["ref"]+"/"+item["path"]
        old=None
        if item.get("replace"):
            a=dict(assets[ident]);assert not a.get("trim"),"protected crop"
            old=load((ROOT/a["original"]).read_bytes())
            oc=measure(old)["content_dimensions"];nc=measure(im)["content_dimensions"]
            if min(n/o for n,o in zip(nc,oc))<1.15:
                skipped.append({"id":ident,"reason":"effective size gain below 15%","old":oc,"candidate":nc});continue
            l,t,r,b=im.getchannel("A").getbbox()
            im=im.crop((max(0,l-2),max(0,t-2),min(im.width,r+2),min(im.height,b+2)))
            original_fmt="PNG" if a["original"].endswith(".png") else "WEBP"
            stored=encode(im,original_fmt,True)
            assert load(stored).tobytes()==im.tobytes(),"lossless conversion changed pixels"
            a["quality_upgrade"]={"previous":{"dimensions":a["dimensions"],"bytes":a["bytes"],"sha256":a["sha256"],"source":a["source"],"revision":"55d8f612a6305e5c2cd14079be1d34b52aef6133"},"source_sha256":source_hash,"source_dimensions":source_dims,"effective_gain":round(min(n/o for n,o in zip(nc,oc)),3),"source_canvas_trimmed":True}
        else:
            assert ident not in assets
            icon=assets[ident.removesuffix("_portrait")+"_icon"]
            if item.get("local_id"):
                shared=assets[item["local_id"]]
                stored=(ROOT/shared["original"]).read_bytes();assert sha(stored)==shared["sha256"]
                im=load(stored);source_url=shared["source"]
                suffix=Path(shared["original"]).suffix
                source_path=shared["source_path"]
            else:
                stored=raw;suffix=".png";source_path=item["path"]
            a={"id":ident,"slug":ident.split("/")[-1],"category":"clan_capital","name_en":icon["name_en"],"kind":"portrait","level":None,"original":"originals/"+ident+suffix,"web":"web/"+ident+".webp","full_web":"web/"+ident+"-full.webp","source_display_name":icon["name_en"],"artwork_scope":item["scope"],"model_reference":"https://github.com/"+item["repo"]+"/blob/"+item["ref"]+"/"+item["path"]}
            if item.get("local_id"):a["shared_artwork_id"]=item["local_id"]
            a["source_path"]=source_path
        full=native_webp(stored,list(im.size))
        outputs={a["original"]:stored,a["full_web"]:full}
        variants={}
        for size in (64,128,256,512):
            if max(im.size)<size:continue
            p=a["web"].removesuffix(".webp")+f"-{size}.webp"
            v=im.copy();v.thumbnail((size,size),Image.Resampling.LANCZOS)
            assert max(v.size)==size
            variants[str(size)]=p;outputs[p]=encode(v)
        outputs[a["web"]]=outputs[variants["128"]] if "128" in variants else full
        if old is not None:assert set(previous[ident]["variants"])<=set(variants),"would remove old preset"
        allowed=paths(previous[ident]) if old is not None else set()
        for p in outputs:
            assert p not in pending and (p not in existing or p in allowed),"path collision"
        a.update(variants=variants,dimensions=list(im.size),bytes=len(stored),sha256=sha(stored),source=source_url,reviewed_import=True,source_notes=item["notes"])
        if item.get("replace"):a["source_path"]=item["path"];a["source_display_name"]=Path(item["path"]).stem
        assets[ident]=a;pending.update(outputs)
        rows.append({"id":ident,"action":"replace" if old else "add","before":list(old.size) if old else None,"before_content":measure(old)["content_dimensions"] if old else None,"after":list(im.size),"after_content":measure(im)["content_dimensions"],"source":source_url,"reference":a.get("model_reference"),"scope":a.get("artwork_scope"),"notes":item["notes"]})
        previews.append((ident,old,im))
    except Exception as exc:
        skipped.append({"id":ident,"reason":str(exc) or type(exc).__name__})
# No unapproved existing paths may change. Commit only after all validations.
for p,data in pending.items():
    dest=ROOT/p;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(data)
manifest["files"]=sorted(assets.values(),key=lambda a:(a["category"],a["id"]))
manifest["asset_count"]=len(assets)
mp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
extend_quality(ROOT)
extend_quality(ROOT,True)
for start in range(0,len(previews),8):
    batch=previews[start:start+8]
    sheet=Image.new("RGB",(680,190*len(batch)),"#e4e9e6");d=ImageDraw.Draw(sheet)
    for i,(ident,old,new) in enumerate(batch):
        y=i*190;d.text((5,y+2),ident,fill="#18211e")
        for j,(im,bg) in enumerate([(old,"#25292c"),(new,"#25292c"),(old,"#f4f4f4"),(new,"#f4f4f4")]):
            tile=Image.new("RGBA",(164,164),bg)
            if im is not None:
                p=im.copy();p.thumbnail((158,158),Image.Resampling.LANCZOS);tile.alpha_composite(p,((164-p.width)//2,(164-p.height)//2))
            sheet.paste(tile.convert("RGB"),(5+j*168,y+20))
    sheet.save(OUT/f"review-{start//8+1:02d}.webp","WEBP",quality=90)
report={"added":sum(r["action"]=="add" for r in rows),"replaced":sum(r["action"]=="replace" for r in rows),"skipped":skipped,"assets":rows}
(OUT/"applied.json").write_text(json.dumps(report,indent=2)+"\n")
print(json.dumps(report),flush=True)
