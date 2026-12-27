"""Read-only pixel audit of local CoCImage originals. No downloads or image edits."""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps, ImageDraw, ImageFont
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
KNOWN = ("barch_squad_portrait", "balloon_squad_portrait", "battle_machine_icon", "battle_copter_icon", "mega_sparky_icon", "shiny_ore", "glowy_ore", "starry_ore", "legendary_chest")

def bbox(mask):
    ys, xs = np.nonzero(mask)
    return [int(xs.min()), int(ys.min()), int(xs.max()+1), int(ys.max()+1)] if xs.size else None

def longest_run(line):
    v=np.flatnonzero(np.diff(np.r_[False,line,False]))
    return int(np.max(v[1::2]-v[::2])) if len(v) else 0

def measure(im):
    rgba=np.asarray(im.convert("RGBA"))
    a=rgba[:,:,3]
    h,w=a.shape
    visible=a>0
    strong=a>=16
    opaque=a>=250
    box=bbox(visible)
    body=bbox(strong)
    if not box: raise ValueError("Fully transparent image")
    l,t,r,b=box
    margins=[l,t,w-r,h-b]
    retained=(r-l)*(b-t)/(w*h)
    edges={}
    for name,line in (("top",strong[0,:]),("bottom",strong[-1,:]),("left",strong[:,0]),("right",strong[:,-1])):
        edges[name]={"fraction":round(float(line.mean()),5),"longest_run":longest_run(line)}
    flags=[]
    if retained<=.80 and max((l+w-r)/w,(t+h-b)/h)>=.10 and max(margins)>=4:
        flags.append("transparent_padding")
    if any(v["fraction"]>=.08 and v["longest_run"]>=3 for v in edges.values()):
        flags.append("edge_contact")
    if visible.all(): flags.append("no_fully_transparent_pixels")
    if opaque.all(): flags.append("opaque_canvas")
    # Disconnected strong-alpha islands are candidates only: particles, stars and
    # equipment details can legitimately be separate. Never remove by threshold.
    labels,n=ndimage.label(strong,structure=np.ones((3,3),dtype=np.uint8))
    counts=np.bincount(labels.ravel())[1:]
    total=int(strong.sum())
    tiny=int(counts[counts<=max(3,total*.0003)].sum()) if counts.size else 0
    significant=int(np.sum(counts>=max(4,total*.001)))
    if tiny>=max(4,total*.001) and n>=4: flags.append("small_islands")
    # Measure high-contrast bright/dark semitransparent fringe against nearest
    # strong opaque interior. This is a review signal, not proof of corruption.
    soft=(a>=8)&(a<=160)
    solid=a>=240
    fringe=0
    if soft.any() and solid.any():
        iy,ix=np.nonzero(soft)
        if len(iy)>24000:
            step=(len(iy)+23999)//24000
            iy,ix=iy[::step],ix[::step]
        distances,inds=ndimage.distance_transform_edt(~solid,return_indices=True)
        near=distances[iy,ix]<=2.5
        col=rgba[iy,ix,:3].astype(np.int16)
        ref=rgba[inds[0,iy,ix],inds[1,iy,ix],:3].astype(np.int16)
        bright=(col.min(axis=1)>=225)&(ref.mean(axis=1)<155)
        dark=(col.max(axis=1)<=30)&(ref.mean(axis=1)>110)
        fringe=int(np.count_nonzero(near&(bright|dark)))
        if fringe>=max(8,int(len(iy)*.08)): flags.append("contrast_fringe")
    return {"dimensions":[w,h],"alpha_bbox":box,"alpha16_bbox":body,"transparent_margins":margins,
            "bbox_area_fraction":round(retained,6),"visible_fraction":round(float(visible.mean()),6),
            "opaque_fraction":round(float(opaque.mean()),6),"soft_fraction":round(float(((a>0)&(a<255)).mean()),6),
            "edges":edges,"components":int(n),"significant_components":significant,"tiny_component_pixels":tiny,
            "contrast_fringe_samples":fringe,"flags":flags}

def thumb(im,size):
    p=im.copy();p.thumbnail(size,Image.Resampling.LANCZOS);return p

def draw_panel(sheet,im,x,y,w,h,bg):
    tile=Image.new("RGBA",(w,h),bg)
    p=thumb(im,(w-8,h-8))
    tile.alpha_composite(p,((w-p.width)//2,(h-p.height)//2))
    sheet.paste(tile.convert("RGB"),(x,y))

def sheets(root,out,rows):
    # Every asset gets its own audit record. Visual sheets cover all flagged
    # assets, and the known review candidates even if no heuristic fires.
    selected=[r for r in rows if r["flags"] or any(k in r["id"] for k in KNOWN)]
    selected.sort(key=lambda r:(not any(k in r["id"] for k in KNOWN),-("transparent_padding" in r["flags"]),r["bbox_area_fraction"],r["id"]))
    font=ImageFont.load_default(size=13)
    for i in range(0,len(selected),20):
        batch=selected[i:i+20]
        sheet=Image.new("RGB",(1120, len(batch[::4])*182+20),"#e5e9e7")
        d=ImageDraw.Draw(sheet)
        for j,r in enumerate(batch):
            x=(j%4)*280;y=(j//4)*182
            with Image.open(root/r["original"]) as opened:
                im=ImageOps.exif_transpose(opened).convert("RGBA")
            # Same asset on dark and light; right panel is a strict alpha>0 crop
            # (not a change to the original). Never threshold away effects.
            draw_panel(sheet,im,x+3,y+22,88,116,"#202529")
            draw_panel(sheet,im,x+94,y+22,88,116,"#f4f4f4")
            draw_panel(sheet,im.crop(tuple(r["alpha_bbox"])),x+185,y+22,88,116,"#202529")
            d.text((x+4,y+3),r["id"].split("/")[-1][:37],font=font,fill="#18211e")
            d.text((x+4,y+141),f'{r["dimensions"][0]}x{r["dimensions"][1]} | bbox {r["bbox_area_fraction"]:.0%}',font=font,fill="#18211e")
            d.text((x+4,y+157),",".join(r["flags"]).replace("transparent_padding","padding").replace("edge_contact","edge").replace("no_fully_transparent_pixels","no-clear").replace("contrast_fringe","fringe").replace("small_islands","islands")[:39],font=font,fill="#394a43")
        sheet.save(out/f"review-{i//20+1:02d}.webp","WEBP",quality=88,method=4)
    return len(selected)

def run(root,out):
    out.mkdir(parents=True,exist_ok=True)
    for p in out.glob("review-*.webp"):p.unlink()
    manifest=json.loads((root/"manifest.json").read_text())
    rows=[]
    for item in manifest["files"]:
        path=root/item["original"]
        raw=path.read_bytes()
        assert hashlib.sha256(raw).hexdigest()==item["sha256"],item["id"]
        with Image.open(path) as opened:
            im=ImageOps.exif_transpose(opened).convert("RGBA")
            assert list(im.size)==item["dimensions"],item["id"]
            row=measure(im)
        row.update(id=item["id"],category=item["category"],kind=item["kind"],original=item["original"],sha256=item["sha256"])
        rows.append(row)
    assert len(rows)==manifest["asset_count"]
    flags=Counter(flag for row in rows for flag in row["flags"])
    counts=Counter(r["category"] for r in rows if r["flags"])
    selected=sheets(root,out,rows)
    summary={"assets":len(rows),"flag_counts":dict(flags),"flagged_assets":sum(bool(r["flags"]) for r in rows),"flagged_by_category":dict(counts),"visual_review_assets":selected,"sheet_count":(selected+19)//20,"notes":"Heuristic flags are review candidates, not confirmed defects. Alpha bbox uses every nonzero alpha pixel. Edge contacts may be intentional. No images altered."}
    (out/"audit.json").write_text(json.dumps({"summary":summary,"assets":rows},indent=2)+"\n")
    (out/"summary.json").write_text(json.dumps(summary,indent=2)+"\n")
    print(json.dumps(summary),flush=True)

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--out",type=Path,default=ROOT/"reports/quality-stage2")
    run(ROOT,p.parse_args().out)
