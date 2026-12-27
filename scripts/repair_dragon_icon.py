"""Replace the damaged Capital Super Dragon icon with the intact matching artwork."""
import hashlib,io,json
from pathlib import Path
from PIL import Image,ImageOps,ImageDraw
from optimize_native import native_webp
from extend_quality_formats import run as extend_quality
ROOT=Path(__file__).resolve().parents[1]
mp=ROOT/"manifest.json"
manifest=json.loads(mp.read_text())
assets={a["id"]:a for a in manifest["files"]}
a=assets["clan_capital/troops/super_dragon_icon"]
src=assets["troops/super_dragon_icon"]
def sha(raw):return hashlib.sha256(raw).hexdigest()
def decode(raw):
    with Image.open(io.BytesIO(raw)) as im:return ImageOps.exif_transpose(im).convert("RGBA")
old=(ROOT/a["original"]).read_bytes()
raw=(ROOT/src["original"]).read_bytes()
assert sha(old)==a["sha256"]=="42f34c8ba4e654c312779efe4df50f887bd65eec84ffdd43d982b3c70b04de80"
assert sha(raw)==src["sha256"]=="e945dc34edc514ad5e23b2b31611981ab0e9bb6c3d6bde5efc19c139b986aca1"
before,after=decode(old),decode(raw)
assert after.size==(306,306) and after.getchannel("A").getextrema()[0]==0
assert not a.get("trim") and not src.get("trim")
assert set(a["variants"])==set(src["variants"])
# Keep the existing PNG URL; encode the replacement losslessly, without upscaling.
b=io.BytesIO();after.save(b,"PNG",optimize=True);stored=b.getvalue()
assert decode(stored).tobytes()==after.tobytes()
outputs={a["original"]:stored,a["full_web"]:native_webp(stored,list(after.size))}
for n,p in a["variants"].items():
    outputs[p]=(ROOT/src["variants"][n]).read_bytes()
    assert max(decode(outputs[p]).size)==int(n)
outputs[a["web"]]=(ROOT/src["web"]).read_bytes()
assert max(decode(outputs[a["web"]]).size)==128
previous={k:a[k] for k in ("source","source_path","dimensions","sha256","bytes")}
a["source"]=src["source"];a["source_path"]=src["source_path"];a["source_display_name"]=src["source_display_name"]
a["shared_artwork_id"]=src["id"]
a["source_notes"]="Intact matching Super Dragon icon from Home Village; replaces damaged Capital icon with irregular transparency and clipped corners. PNG is a lossless conversion of the available WebP, not a higher-resolution source."
a["reviewed_import"]=True
a["source_correction"]={"previous":previous,"revision":"2bc4ee9be711ed12fa333160aaf30c6ab9378e36","replacement_source_sha256":sha(raw),"reason":"Damaged icon transparency and cropping"}
a.update(dimensions=list(after.size),bytes=len(stored),sha256=sha(stored))
for p,data in outputs.items():(ROOT/p).write_bytes(data)
mp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
extend_quality(ROOT);extend_quality(ROOT,True)
out=ROOT/"reports/super-dragon-icon";out.mkdir(parents=True,exist_ok=True)
sheet=Image.new("RGB",(680,706),"#ffffff");d=ImageDraw.Draw(sheet)
d.text((12,8),"Before / After - white background",fill="#111")
d.text((12,358),"Before / After - dark background",fill="#111")
for i,bg in enumerate(("#ffffff","#202622")):
    for j,im in enumerate((before,after)):
        tile=Image.new("RGBA",(332,332),bg)
        tile.alpha_composite(im.crop((0,0,im.width,im.height)) if im.width<=332 else im.resize((332,332),Image.Resampling.LANCZOS),((332-min(im.width,332))//2,(332-min(im.height,332))//2))
        sheet.paste(tile.convert("RGB"),(4+j*340,24+i*350))
sheet.save(out/"before-after.webp","WEBP",quality=95)
(out/"applied.json").write_text(json.dumps({"id":a["id"],"before":list(before.size),"after":list(after.size),"source":src["id"],"pixel_exact":True,"updated_paths":list(outputs)},indent=2)+"\n")
