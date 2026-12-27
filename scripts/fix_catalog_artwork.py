"""Correct two reviewed assets; preserve paths, full-size source pixels and all other images."""
import hashlib,io,json
from pathlib import Path
from PIL import Image,ImageOps,ImageDraw
from optimize_native import native_webp
from extend_quality_formats import run as extend_quality,measure
ROOT=Path(__file__).resolve().parents[1]
mp=ROOT/"manifest.json"
manifest=json.loads(mp.read_text())
assets={a["id"]:a for a in manifest["files"]}
OUT=ROOT/"reports/catalog-corrections";OUT.mkdir(parents=True,exist_ok=True)
def sha(raw):return hashlib.sha256(raw).hexdigest()
def decode(raw):
    with Image.open(io.BytesIO(raw)) as im:return ImageOps.exif_transpose(im).convert("RGBA")
def encode(im,fmt="WEBP",lossless=False):
    b=io.BytesIO()
    if fmt=="PNG":im.save(b,"PNG",optimize=True)
    else:im.save(b,"WEBP",lossless=lossless,quality=82,method=6,exact=True)
    return b.getvalue()
def save(p,raw):(ROOT/p).write_bytes(raw)
def refresh(a,im):
    assert max(im.size)>=max(map(int,a["variants"]))
    for n,p in a["variants"].items():
        v=im.copy();v.thumbnail((int(n),int(n)),Image.Resampling.LANCZOS)
        assert max(v.size)==int(n)
        save(p,encode(v))
    save(a["web"],(ROOT/a["variants"]["128"]).read_bytes())
rows=[];previews=[]
a=assets["clan_capital/troops/super_dragon_portrait"]
raw=(ROOT/a["original"]).read_bytes()
assert sha(raw)==a["sha256"]=="50180fa7e3315563085899b51ce93f7cb6ef5c6aef4f3c91893eeb9e53b46048"
before=decode(raw)
# Previous 90-degree turn still pointed the head to the lower left.
# One more counterclockwise quarter-turn matches the reference: head lower right,
# tail upper left; this is a total 180-degree rotation from the archived sprite.
after=before.transpose(Image.Transpose.ROTATE_90)
assert after.transpose(Image.Transpose.ROTATE_270).tobytes()==before.tobytes()
stored=encode(after,"PNG",True)
assert decode(stored).tobytes()==after.tobytes()
save(a["original"],stored);save(a["full_web"],native_webp(stored,list(after.size)))
a["orientation_correction"]={"degrees_counterclockwise":180,"previous_sha256":sha(raw),"reference":"User-supplied Clan Capital in-game info screen"}
a.update(dimensions=list(after.size),bytes=len(stored),sha256=sha(stored))
refresh(a,after)
rows.append({"id":a["id"],"before":list(before.size),"after":list(after.size),"action":"additional_90_ccw_total_180","pixel_exact":True})
previews.append((a["id"],before,after))
a=assets["town_halls/town_hall_19_archer"]
raw=(ROOT/a["original"]).read_bytes();assert sha(raw)==a["sha256"]
before=decode(raw);alpha=before.getchannel("A")
# The high-res replacement has a much taller faint-alpha canvas than the building.
# Retain the original and native WebP exactly; crop only the thumbnail source.
mask=alpha.point(lambda x:255 if x>=16 else 0)
l,t,r,b=mask.getbbox()
pad=4
crop=(max(0,l-pad),max(0,t-pad),min(before.width,r+pad),min(before.height,b+pad))
after=before.crop(crop)
assert max(after.size)>=256
outside=alpha.copy();outside.paste(0,crop)
assert outside.getextrema()[1]<16
assert after.height<before.height or after.width<before.width,"No excess margin found"
path=a["web"].removesuffix(".webp")+"-trimmed.webp"
assert not (ROOT/path).exists()
trimmed=encode(after,"WEBP",True);assert decode(trimmed).tobytes()==after.tobytes()
save(path,trimmed)
a["trim"]={"path":path,"dimensions":list(after.size),"bounds":list(crop),"source_sha256":a["sha256"],"reason":"Remove excess low-alpha outer padding from the Archer Town Hall 19 preview; full native image retained."}
refresh(a,after)
rows.append({"id":a["id"],"before":list(before.size),"after":list(after.size),"crop":list(crop),"outside_max_alpha":outside.getextrema()[1],"original_preserved":True})
previews.append((a["id"],before,after))
mp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
extend_quality(ROOT);extend_quality(ROOT,True)
sheet=Image.new("RGB",(720,340*len(previews)),"#e1e4e0");d=ImageDraw.Draw(sheet)
for i,(ident,old,new) in enumerate(previews):
    y=i*340;d.text((10,y+6),ident,fill="#111")
    for j,im in enumerate((old,new)):
        tile=Image.new("RGBA",(344,304),"#252b28");p=im.copy();p.thumbnail((332,292),Image.Resampling.LANCZOS);tile.alpha_composite(p,((344-p.width)//2,(304-p.height)//2));sheet.paste(tile.convert("RGB"),(8+j*352,y+27))
sheet.save(OUT/"before-after.webp","WEBP",quality=92)
(OUT/"applied.json").write_text(json.dumps(rows,indent=2)+"\n")
print(json.dumps(rows),flush=True)
