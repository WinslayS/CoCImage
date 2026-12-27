"""Read-only composite review of pinned magic-item candidates."""
import concurrent.futures as cf
import hashlib,io,json
from pathlib import Path
from urllib.request import urlopen,Request
from urllib.parse import quote
from PIL import Image,ImageOps,ImageDraw
import numpy as np
from scipy import ndimage
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"reports/quality-magic-items"
assets={a["id"]:a for a in json.loads((ROOT/"manifest.json").read_text())["files"]}
recipe=json.loads((OUT/"candidates.json").read_text())
def load(raw):
    with Image.open(io.BytesIO(raw)) as opened:
        im=ImageOps.exif_transpose(opened).convert("RGBA")
    assert im.getchannel("A").getbbox() and im.getchannel("A").getextrema()[0]==0
    return im
def work(item):
    try:
        url="https://raw.githubusercontent.com/"+item["repo"]+"/"+item["ref"]+"/"+quote(item["path"],safe="/")
        with urlopen(Request(url,headers={"User-Agent":"CoCImage-review"}),timeout=20) as f:raw=f.read(12000001)
        assert hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==item["git_sha"]
        old=load((ROOT/assets[item["id"]]["original"]).read_bytes());new=load(raw)
        a=np.array(new.getchannel("A"));mask=a>=16
        labels,n=ndimage.label(mask,structure=np.ones((3,3),dtype=np.uint8))
        sizes=np.bincount(labels.ravel())[1:];total=int(mask.sum())
        oldbox=old.getchannel("A").getbbox();box=new.getchannel("A").getbbox()
        oc=[oldbox[2]-oldbox[0],oldbox[3]-oldbox[1]];nc=[box[2]-box[0],box[3]-box[1]]
        row={**item,"before":list(old.size),"after":list(new.size),"before_content":oc,"after_content":nc,"gain":round(min(n/o for n,o in zip(nc,oc)),3),"outside_largest_component_pixels":total-int(sizes.max()),"components":int(n),"edge_fractions":[round(float(x.mean()),3) for x in (mask[0,:],mask[-1,:],mask[:,0],mask[:,-1])]}
        return row,old,new
    except Exception as e:return {**item,"error":str(e) or type(e).__name__},None,None
def tile(im,bg):
    t=Image.new("RGBA",(192,174),bg)
    im=im.crop(im.getchannel("A").getbbox());im.thumbnail((182,164),Image.Resampling.LANCZOS)
    t.alpha_composite(im,((192-im.width)//2,(174-im.height)//2))
    return t.convert("RGB")
with cf.ThreadPoolExecutor(max_workers=8) as ex:results=list(ex.map(work,recipe))
ok=[x for x in results if x[1] is not None]
for start in range(0,len(ok),8):
    batch=ok[start:start+8];sheet=Image.new("RGB",(788,len(batch)*202),"#e5e9e7");d=ImageDraw.Draw(sheet)
    for i,(r,old,new) in enumerate(batch):
        y=i*202;d.text((5,y+2),r["id"]+" | "+str(r["before_content"])+" -> "+str(r["after_content"]),fill="#18211e")
        for j,(im,bg) in enumerate([(old,"#25292c"),(new,"#25292c"),(old,"#f4f4f4"),(new,"#f4f4f4")]):
            sheet.paste(tile(im,bg),(5+j*195,y+22))
    sheet.save(OUT/f"compare-{start//8+1:02d}.webp","WEBP",quality=92)
(OUT/"review.json").write_text(json.dumps({"decoded":len(ok),"results":[x[0] for x in results]},indent=2)+"\n")
print("Decoded",len(ok),"of",len(recipe),flush=True)
