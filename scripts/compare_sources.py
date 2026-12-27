"""Read-only, pinned-source candidate comparison. No image replacement."""
import concurrent.futures as cf
import hashlib, io, json, math, time
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.parse import quote
from PIL import Image,ImageOps,ImageDraw,ImageFont
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"reports/quality-stage3"
OUT.mkdir(parents=True,exist_ok=True)
manifest=json.loads((ROOT/"manifest.json").read_text())
assets={a["id"]:a for a in manifest["files"]}
recipe=json.loads((OUT/"candidates.json").read_text())
def load(raw):
    with Image.open(io.BytesIO(raw)) as im:
        if im.format not in ("PNG","WEBP") or getattr(im,"n_frames",1)!=1:raise ValueError("not a static PNG/WebP")
        if max(im.size)>4096:raise ValueError("oversized")
        im=ImageOps.exif_transpose(im).convert("RGBA")
    if not im.getchannel("A").getbbox():raise ValueError("empty")
    return im
def crop(im):return im.crop(im.getchannel("A").getbbox())
def visual(im):
    p=crop(im);p.thumbnail((96,96),Image.Resampling.LANCZOS)
    t=Image.new("RGBA",(96,96),"#777777");t.alpha_composite(p,((96-p.width)//2,(96-p.height)//2))
    return np.asarray(t.convert("RGB"),dtype=np.float32)
def work(c):
    try:
        url="https://raw.githubusercontent.com/"+c["repo"]+"/"+c["ref"]+"/"+quote(c["path"],safe="/")
        for attempt in range(2):
            try:
                with urlopen(Request(url,headers={"User-Agent":"CoCImage-quality-review"}),timeout=15) as f:raw=f.read(12000001)
                break
            except Exception:
                if attempt:raise
                time.sleep(.5)
        if len(raw)>12000000:raise ValueError("file too large")
        sha=hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
        if sha!=c["git_sha"]:raise ValueError("source git blob mismatch (possibly LFS)")
        old=load((ROOT/assets[c["id"]]["original"]).read_bytes())
        new=load(raw)
        ob,nb=crop(old),crop(new)
        ratio=min(nb.width/ob.width,nb.height/ob.height)
        # Both dimensions of nontransparent bounds must grow. No approval based on file size.
        delta=float(np.mean(np.abs(visual(old)-visual(new)))/255)
        alpha=new.getchannel("A").getextrema()
        status="candidate" if ratio>=1.15 and alpha[0]==0 else "no_gain"
        row={**c,"status":status,"original_size":list(old.size),"candidate_size":list(new.size),"original_content":list(ob.size),"candidate_content":list(nb.size),"gain":round(ratio,3),"visual_delta":round(delta,4),"sha256":hashlib.sha256(raw).hexdigest(),"bytes":len(raw)}
        return row,new if status=="candidate" else None
    except Exception as exc:return {**c,"status":"failed","error":str(exc)},None
def tile(im,bg):
    p=crop(im);p.thumbnail((116,104),Image.Resampling.LANCZOS)
    t=Image.new("RGBA",(122,110),bg);t.alpha_composite(p,((122-p.width)//2,(110-p.height)//2))
    return t.convert("RGB")
rows=[];review=[]
with cf.ThreadPoolExecutor(max_workers=10) as ex:
    for row,im in ex.map(work,recipe):
        rows.append(row)
        if im is not None:review.append((row,im))
review.sort(key=lambda x:(x[0]["id"],-x[0]["gain"],x[0]["repo"]))
font=ImageFont.load_default(size=13)
for start in range(0,len(review),18):
    batch=review[start:start+18]
    sheet=Image.new("RGB",(1024, math.ceil(len(batch)/2)*160),"#e5e9e7");d=ImageDraw.Draw(sheet)
    for j,(r,im) in enumerate(batch):
        x=j%2*512;y=j//2*160
        old=load((ROOT/assets[r["id"]]["original"]).read_bytes())
        d.text((x+4,y+2),f'{start+j+1:03d} {r["id"][-52:]}',font=font,fill="#18211e")
        for k,(p,bg) in enumerate([(old,"#25292c"),(im,"#25292c"),(old,"#f4f4f4"),(im,"#f4f4f4")]):sheet.paste(tile(p,bg),(x+3+k*126,y+20))
        d.text((x+4,y+132),f'{r["original_content"]} -> {r["candidate_content"]} | {r["gain"]:.2f}x | {r["repo"].split("/")[0]}',font=font,fill="#18211e")
        r["review_number"]=start+j+1
    sheet.save(OUT/f"compare-{start//18+1:02d}.webp","WEBP",quality=88)
summary={"assets":len(assets),"matched_assets":len({c["id"] for c in recipe}),"candidate_paths":len(recipe),"decoded":sum(r["status"]!="failed" for r in rows),"failures":sum(r["status"]=="failed" for r in rows),"larger_candidates":len(review),"assets_with_larger_candidates":len({r["id"] for r,_ in review}),"sheet_count":math.ceil(len(review)/18),"note":"Candidate only: larger alpha bounds do not prove genuine source quality. Manual visual review required."}
(OUT/"comparison.json").write_text(json.dumps({"summary":summary,"results":rows},indent=2)+"\n")
(OUT/"summary.json").write_text(json.dumps(summary,indent=2)+"\n")
print(json.dumps(summary),flush=True)
