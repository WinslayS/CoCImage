"""Apply only manually reviewed, fully transparent edge crops. Preserve sources."""
import argparse
import hashlib
import io
import json
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw

ROOT=Path(__file__).resolve().parents[1]
APPROVED={
    "battle_ui/icon_hv_gold_pass":"Excessive empty canvas: only 28% of the original bounding area contains the badge.",
    "battle_ui/icon_hv_start_flag":"Large empty outer margins around the isolated flag.",
    "battle_ui/icon_hv_podium":"Excessive vertical margins around the isolated podium.",
    "town_halls/town_hall_10":"Unusually large asymmetric transparent fields compared with neighboring Town Hall renders.",
    "builder_base/baby_dragon_portrait":"Large outer transparent margins around the isolated official portrait."
}

def encode(im,lossless=False):
    buf=io.BytesIO()
    im.save(buf,"WEBP",lossless=lossless,quality=82,method=6,exact=True)
    return buf.getvalue()

def bounds(im):
    x,y,r,b=im.getchannel("A").getbbox()
    # Leave a small transparent safety margin wherever the source permits.
    return (max(0,x-2),max(0,y-2),min(im.width,r+2),min(im.height,b+2))

def tile(im,background):
    t=Image.new("RGBA",(180,172),background)
    p=im.copy();p.thumbnail((168,160),Image.Resampling.LANCZOS)
    t.alpha_composite(p,((180-p.width)//2,(172-p.height)//2))
    return t.convert("RGB")

def run(root,check_only):
    manifest_path=root/"manifest.json"
    manifest=json.loads(manifest_path.read_text())
    out=root/"reports/quality-stage2"
    evidence=json.loads((out/"audit.json").read_text())
    by_id={r["id"]:r for r in evidence["assets"]}
    archived={r["id"]:r for r in json.loads((out/"corrections.json").read_text())["assets"]} if (out/"corrections.json").exists() else {}
    rows=[]
    sheet=Image.new("RGB",(764,len(APPROVED)*212+28),"#e5e9e7")
    d=ImageDraw.Draw(sheet)
    d.text((10,5),"ORIGINAL / TRIMMED (dark)     |     ORIGINAL / TRIMMED (light)",fill="#18211e")
    for a in manifest["files"]:
        if a["id"] not in APPROVED:continue
        raw=(root/a["original"]).read_bytes()
        assert hashlib.sha256(raw).hexdigest()==a["sha256"],a["id"]
        superseded=a["sha256"]!=by_id[a["id"]]["sha256"]
        if superseded:
            assert check_only and a.get("quality_upgrade",{}).get("previous",{}).get("sha256")==by_id[a["id"]]["sha256"],"Historical crop source replaced without reviewed provenance"
        with Image.open(io.BytesIO(raw)) as opened:
            original=ImageOps.exif_transpose(opened).convert("RGBA")
        assert list(original.size)==a["dimensions"]
        if not superseded:assert list(original.getchannel("A").getbbox())==by_id[a["id"]]["alpha_bbox"]
        assert "transparent_padding" in by_id[a["id"]]["flags"]
        crop=bounds(original)
        cropped=original.crop(crop)
        # Reconstruct the full original alpha/composited image with the cropped
        # visible pixels. Outside the crop, all alpha is exactly zero.
        alpha=original.getchannel("A")
        l,t,r,b=crop
        for edge in [(0,0,original.width,t),(0,b,original.width,original.height),(0,t,l,b),(r,t,original.width,b)]:
            assert not alpha.crop(edge).getbbox(),"Nontransparent pixels would be lost"
        assert max(cropped.size)>=max([128,*map(int,a["variants"])])
        path=a["web"].removesuffix(".webp")+"-trimmed.webp"
        meta={"path":path,"dimensions":list(cropped.size),"bounds":list(crop),"reason":APPROVED[a["id"]],"source_sha256":a["sha256"]}
        if not check_only:
            (root/path).write_bytes(encode(cropped,True))
            a["trim"]=meta
        else:assert a["trim"]==meta
        with Image.open(root/path) as full:
            assert full.format=="WEBP" and full.convert("RGBA").tobytes()==cropped.tobytes() and full.size==cropped.size
        # Preserve stage 1 native WebP and original; refresh existing web-size
        # files from the lossless crop without resizing above native resolution.
        with Image.open(root/a["full_web"]) as full:
            assert full.convert("RGBA").tobytes()==original.tobytes()
        outputs={}
        for size,vpath in a["variants"].items():
            im=cropped.copy();im.thumbnail((int(size),int(size)),Image.Resampling.LANCZOS)
            assert max(im.size)==int(size)
            outputs[vpath]=encode(im)
        outputs[a["web"]]=outputs[a["variants"]["128"]]
        for vpath,data in outputs.items():
            dest=root/vpath
            if not check_only:dest.write_bytes(data)
            else:assert dest.read_bytes()==data,vpath
        row={"id":a["id"],"before":list(original.size),"after":list(cropped.size),"crop":list(crop),"removed_pixels":original.width*original.height-cropped.width*cropped.height,"removed_visible_pixels":0,"updated_web_paths":list(outputs),"trimmed_web":path}
        # Keep the stage-2 report historical; current crop and outputs above are still verified.
        rows.append(archived[a["id"]] if superseded else row)
        y=28+(len(rows)-1)*212
        d.text((8,y),a["id"]+"   "+str(original.size)+" -> "+str(cropped.size),fill="#18211e")
        for i,(im,bg) in enumerate([(original,"#202529"),(cropped,"#202529"),(original,"#f4f4f4"),(cropped,"#f4f4f4")]):
            sheet.paste(tile(im,bg),(8+i*188,y+22))
    assert len(rows)==len(APPROVED)
    if not check_only:
        manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
        sheet.save(out/"confirmed-before-after.webp","WEBP",quality=92)
        (out/"corrections.json").write_text(json.dumps({"approved":len(rows),"assets":rows},indent=2)+"\n")
    else:assert json.loads((out/"corrections.json").read_text())["assets"]==rows
    print(json.dumps({"approved":len(rows),"zero_visible_pixels_removed":True,"corrections":rows}),flush=True)

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--check",action="store_true")
    run(ROOT,p.parse_args().check)
