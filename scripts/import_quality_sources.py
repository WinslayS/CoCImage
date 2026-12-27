"""Import only visually approved alternatives; stable paths; no upscaling."""
import hashlib,io,json,math
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.parse import quote
from PIL import Image,ImageOps,ImageDraw,ImageFont
from optimize_native import native_webp

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"reports/quality-stage3"
manifest_path=ROOT/"manifest.json"
manifest=json.loads(manifest_path.read_text())
assets={a["id"]:a for a in manifest["files"]}
approved=json.loads((OUT/"approved.json").read_text())
assert len({r["target_id"] for r in approved})==len(approved)
def load(raw):
    with Image.open(io.BytesIO(raw)) as opened:
        fmt=opened.format
        assert fmt in ("PNG","WEBP") and getattr(opened,"n_frames",1)==1
        im=ImageOps.exif_transpose(opened).convert("RGBA")
    assert im.getchannel("A").getextrema()[0]==0 and im.getchannel("A").getbbox()
    return im,fmt
def encode(im,fmt="WEBP",lossless=True):
    b=io.BytesIO()
    if fmt=="PNG":im.save(b,"PNG",optimize=True)
    else:im.save(b,"WEBP",lossless=lossless,quality=82,method=6,exact=True)
    return b.getvalue()
def crop(im):return im.crop(im.getchannel("A").getbbox())
def tile(im,background):
    p=crop(im)
    p.thumbnail((160,160),Image.Resampling.LANCZOS)
    t=Image.new("RGBA",(166,166),background)
    t.alpha_composite(p,((166-p.width)//2,(166-p.height)//2))
    return t.convert("RGB")
pending={}; rows=[]; previews=[]
for r in approved:
    a=assets[r["target_id"]]
    assert not a.get("trim"),"Reviewed stage-2 trim may not be superseded here"
    rawold=(ROOT/a["original"]).read_bytes()
    assert hashlib.sha256(rawold).hexdigest()==a["sha256"]
    old,_=load(rawold)
    url="https://raw.githubusercontent.com/"+r["repo"]+"/"+r["ref"]+"/"+quote(r["path"],safe="/")
    with urlopen(Request(url,headers={"User-Agent":"CoCImage-reviewed-quality-import"}),timeout=30) as f:raw=f.read(12000001)
    assert hashlib.sha256(raw).hexdigest()==r["sha256"] and hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==r["git_sha"],r["target_id"]
    new,fmt=load(raw)
    assert list(new.size)==r["candidate_size"]
    oc,nc=crop(old),crop(new)
    ratio=min(nc.width/oc.width,nc.height/oc.height)
    assert ratio>=1.15 and max(new.size)>max(old.size),r["target_id"]
    original_fmt="PNG" if a["original"].endswith(".png") else "WEBP"
    # Retain exact source bytes when format matches, otherwise lossless conversion
    # to the existing public URL's format. Verify decoded RGBA equality.
    stored=raw if fmt==original_fmt else encode(new,original_fmt)
    stored_im,stored_fmt=load(stored)
    assert stored_fmt==original_fmt and stored_im.size==new.size
    assert stored_im.tobytes()==new.tobytes()
    full=native_webp(stored,list(new.size))
    outputs={a["original"]:stored,a["full_web"]:full}
    old_variants=dict(a["variants"])
    variants={}
    for size in (64,128,256,512):
        if max(new.size)<size:continue
        p=a["web"].removesuffix(".webp")+f"-{size}.webp"
        if str(size) in old_variants:assert old_variants[str(size)]==p
        im=new.copy();im.thumbnail((size,size),Image.Resampling.LANCZOS)
        assert max(im.size)==size
        outputs[p]=encode(im,lossless=False);variants[str(size)]=p
    assert set(old_variants)<=set(variants)
    outputs[a["web"]]=outputs[variants["128"]] if "128" in variants else full
    for p,data in outputs.items():
        assert p not in pending and (p.startswith("originals/") or p.startswith("web/"))
        pending[p]=data
    prev={"dimensions":a["dimensions"],"bytes":a["bytes"],"sha256":a["sha256"],"source":a["source"],"revision":"1986a8eea0825463ab554244619bc9d6ddd373e8"}
    a.update(dimensions=list(new.size),bytes=len(stored),sha256=hashlib.sha256(stored).hexdigest(),variants=variants,
             source="https://github.com/"+r["repo"]+"/blob/"+r["ref"]+"/"+r["path"],source_path=r["path"],reviewed_import=True,
             quality_upgrade={"previous":prev,"source_sha256":r["sha256"],"source_format":fmt,"stored_format":original_fmt,"source_content_dimensions":list(nc.size),"effective_gain":round(ratio,3),"review_number":r["review_number"]})
    rows.append({"id":a["id"],"before":list(old.size),"after":list(new.size),"before_content":list(oc.size),"after_content":list(nc.size),"effective_gain":round(ratio,3),"source":a["source"],"source_format":fmt,"stored_format":original_fmt,"added_variants":sorted(set(variants)-set(old_variants))})
    previews.append((a["id"],old,new))
# No changes are written until every approved download and validation succeeds.
for p,data in pending.items():
    dest=ROOT/p;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(data)
manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
font=ImageFont.load_default(size=13)
for start in range(0,len(previews),12):
    batch=previews[start:start+12]
    sheet=Image.new("RGB",(688,len(batch)*194),"#e5e9e7");d=ImageDraw.Draw(sheet)
    for i,(ident,old,new) in enumerate(batch):
        y=i*194;d.text((5,y+2),ident+"   "+str(old.size)+" → "+str(new.size),font=font,fill="#18211e")
        for j,(im,bg) in enumerate([(old,"#25292c"),(new,"#25292c"),(old,"#f4f4f4"),(new,"#f4f4f4")]):
            sheet.paste(tile(im,bg),(5+j*170,y+22))
    sheet.save(OUT/f"applied-{start//12+1:02d}.webp","WEBP",quality=90)
paths={p for a in manifest["files"] for p in (a["original"],a["web"],a["full_web"],*a["variants"].values(),*([a["trim"]["path"]] if a.get("trim") else []))}
summary={"approved":len(rows),"asset_count":len(assets),"indexed_files":len(paths),"new_size_variants":sum(len(r["added_variants"]) for r in rows),"assets":rows}
(OUT/"applied.json").write_text(json.dumps(summary,indent=2)+"\n")
print(json.dumps({k:v for k,v in summary.items() if k!="assets"}),flush=True)
