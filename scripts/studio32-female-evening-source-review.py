#!/usr/bin/env python3
"""Render manual donor traces for review; never synthesizes a garment."""
from pathlib import Path
import hashlib
import json
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'artwork/kling-studio-32/female-evening'

def main():
 spec = json.loads((ART/'donors.json').read_text())
 canvas=Image.new('RGB',(1254,700),'#e9e5df')
 draw=ImageDraw.Draw(canvas)
 for i,(key,d) in enumerate(spec['items'].items()):
  original=Image.open(ART/d['image']).convert('RGBA')
  mask=Image.new('L',original.size); md=ImageDraw.Draw(mask)
  for region in ('torso','skirt'): md.polygon([tuple(p) for p in d[region]],fill=255)
  original.putalpha(mask)
  x,y,w,h=d['sourceQuadrant'];crop=original.crop((x,y,x+w,y+h))
  crop.thumbnail((306,315),Image.Resampling.LANCZOS)
  cx,cy=(i%4)*313,(i//4)*350
  canvas.paste(crop,(cx+(313-crop.width)//2,cy+30),crop)
  draw.text((cx+8,cy+5),key.replace('studio32-','').replace('-v1',''),fill='#39434a')
 canvas.save(ART/'cloth-trace-overview.png')
 records={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(ART.iterdir()) if p.suffix in ('.png','.txt','.json') and p.name!='source-provenance.json'}
 (ART/'source-provenance.json').write_text(json.dumps({'version':1,'generator':'OpenAI image_gen imagegen','images':['board-1.png','board-2.png'],'sourceSize':[1254,1254],'layout':'2x2 garments per original board; 8 independent dresses','secondBoardReference':'board-1.png','bodyPixelsIncluded':False,'method':'Manual cloth-only torso/skirt traces. Cropped collars exclude the neck cavity; padding uses painted cloth inside the region. Donor boards are immutable original generation outputs. Native body/alpha/registration remain owned by baseline.','sha256':records},indent=2,ensure_ascii=False)+'\n')
if __name__=='__main__': main()
