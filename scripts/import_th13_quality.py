"""Import three visually reviewed Hall artworks and measure five additional large sources."""
import hashlib,io,json,concurrent.futures as cf
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.parse import quote
from PIL import Image,ImageOps,ImageDraw
from optimize_native import native_webp
from extend_quality_formats import run as extend_quality,measure
from apply_reviewed_trims import bounds,encode as trim_encode
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"reports/hall-quality-th13";OUT.mkdir(parents=True,exist_ok=True)
mp=ROOT/"manifest.json";manifest=json.loads(mp.read_text());assets={a["id"]:a for a in manifest["files"]}
recipe=json.loads((OUT/"candidates.json").read_text())
def sha(raw):return hashlib.sha256(raw).hexdigest()
def decode(raw):
    with Image.open(io.BytesIO(raw)) as im:
        assert im.format in ("PNG","WEBP") and getattr(im,"n_frames",1)==1
        assert im.width*im.height<=50000000
        return ImageOps.exif_transpose(im).convert("RGBA")
def fetch(c):
    try:
        url="https://raw.githubusercontent.com/"+c["repo"]+"/"+c["ref"]+"/"+quote(c["path"],safe="/")
        with urlopen(Request(url,headers={"User-Agent":"CoCImage-quality-review"}),timeout=45) as f:raw=f.read(40000001)
        assert len(raw)<=40000000 and hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==c["git_sha"]
        assert sha(raw)==c["source_sha256"]
        a=assets[c["id"]];oldraw=(ROOT/a["original"]).read_bytes();assert sha(oldraw)==a["sha256"]
        old,new=decode(oldraw),decode(raw);assert new.getchannel("A").getextrema()[0]==0
        oc,nc=measure(old)["content_dimensions"],measure(new)["content_dimensions"]
        row={**c,"before":list(old.size),"after":list(new.size),"before_content":oc,"after_content":nc,"gain":round(min(n/o for n,o in zip(nc,oc)),3),"source_sha256":sha(raw)}
        return row,old,new,raw
    except Exception as e:return {**c,"error":str(e) or type(e).__name__},None,None,None
def encode(im,fmt,lossless=False):
    b=io.BytesIO()
    if fmt=="PNG":im.save(b,"PNG",optimize=True)
    else:im.save(b,"WEBP",lossless=lossless,quality=82,method=6,exact=True)
    return b.getvalue()
def tile(im,bg):
    t=Image.new("RGBA",(192,174),bg);p=im.crop(im.getchannel("A").getbbox());p.thumbnail((184,166),Image.Resampling.LANCZOS)
    t.alpha_composite(p,((192-p.width)//2,(174-p.height)//2));return t.convert("RGB")
with cf.ThreadPoolExecutor(max_workers=4) as ex:results=list(ex.map(fetch,recipe))
ok=[x for x in results if x[1] is not None]
sheet=Image.new("RGB",(788,max(1,len(ok))*202),"#e5e9e7");d=ImageDraw.Draw(sheet)
for i,(row,old,new,raw) in enumerate(ok):
    y=i*202;d.text((5,y+2),row["id"]+" | "+str(row["before_content"])+" -> "+str(row["after_content"]),fill="#18211e")
    for j,(im,bg) in enumerate([(old,"#25292c"),(new,"#25292c"),(old,"#f4f4f4"),(new,"#f4f4f4")]):sheet.paste(tile(im,bg),(5+j*195,y+22))
sheet.save(OUT/"comparison.webp","WEBP",quality=92)
pending={};applied=[]
for row,old,new,raw in ok:
    if not row["approved"]:continue
    a=assets[row["id"]]
    if row["gain"]<1.15:row["status"]="insufficient_gain";continue
    fmt="PNG" if a["original"].endswith(".png") else "WEBP"
    stored=raw if fmt=="PNG" else encode(new,fmt,True)
    assert decode(stored).tobytes()==new.tobytes()
    paths={a["original"]:stored,a["full_web"]:native_webp(stored,list(new.size))}
    sized=new
    oldtrim=a.get("trim")
    if oldtrim:
        crop=bounds(new);sized=new.crop(crop);paths[oldtrim["path"]]=trim_encode(sized,True)
        a["trim"]={**oldtrim,"dimensions":list(sized.size),"bounds":list(crop),"source_sha256":sha(stored)}
    variants={}
    for n in (64,128,256,512,1024):
        if max(sized.size)<n:continue
        p=a["web"].removesuffix(".webp")+f"-{n}.webp";v=sized.copy();v.thumbnail((n,n),Image.Resampling.LANCZOS)
        assert max(v.size)==n;variants[str(n)]=p;paths[p]=encode(v,"WEBP")
    assert set(a["variants"])<=set(variants)
    assert all(variants[n]==p for n,p in a["variants"].items())
    paths[a["web"]]=paths[variants["128"]]
    a["quality_upgrade"]={"previous":{"dimensions":a["dimensions"],"sha256":a["sha256"],"source":a["source"],"revision":"f48194e40e79dcedbe0d52940c17e92e37066e63"},"source_sha256":sha(raw),"effective_gain":row["gain"]}
    a.update(dimensions=list(new.size),bytes=len(stored),sha256=sha(stored),variants=variants,source="https://github.com/"+row["repo"]+"/blob/"+row["ref"]+"/"+row["path"],source_path=row["path"],reviewed_import=True)
    pending.update(paths);row["status"]="applied";applied.append(row)
for p,raw in pending.items():(ROOT/p).write_bytes(raw)
mp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
extend_quality(ROOT);extend_quality(ROOT,True)
(OUT/"review.json").write_text(json.dumps({"applied":len(applied),"results":[x[0] for x in results]},indent=2)+"\n")
print(json.dumps({"applied":len(applied),"results":[x[0] for x in results]}),flush=True)
