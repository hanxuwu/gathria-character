#!/usr/bin/env python3
"""Presentation only: production-rendered native frames, unchanged frame timing."""
from pathlib import Path
import hashlib,json,math
import numpy as np
from PIL import Image,ImageDraw,ImageOps
ROOT=Path(__file__).resolve().parents[1];TMP=Path('/tmp/core-look-release/male');OUT=ROOT/'docs/core-look-release/male';A=json.loads((TMP/'actions.json').read_text());BG='#eee9df'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def frame(look,edition,fid):return Image.open(TMP/look/edition/f'{fid}.png').convert('RGBA')
def flatten(im):
 b=Image.new('RGBA',im.size,BG);b.alpha_composite(im);return b.convert('RGB')
outputs=[]
for look in ['day','wedding-study']:
 for action in ['run','jump']:
  clip=A[action];ids=clip['frames'];delays=[(math.floor((i+1)*100/clip['fps']+.5)-math.floor(i*100/clip['fps']+.5))*10 for i in range(len(ids))]
  for facing in ['right','left']:
   frames=[]
   for fid in ids:
    b=Image.new('RGB',(704,556),BG);d=ImageDraw.Draw(b)
    for col,edition in enumerate(['before','after']):
     im=frame(look,edition,fid)
     if facing=='left':im=ImageOps.mirror(im)
     b.paste(flatten(im).resize((352,528),Image.Resampling.LANCZOS),(col*352,28));d.text((col*352+8,8),f'{look} / {edition} / {fid}',fill='#243d35')
    frames.append(b)
   sample=Image.new('RGB',(704,556*6))
   for i in range(6):sample.paste(frames[round(i*(len(frames)-1)/5)],(0,556*i))
   palette=sample.quantize(colors=256,method=Image.Quantize.MEDIANCUT);quantized=[im.quantize(palette=palette,dither=Image.Dither.NONE) for im in frames];path=OUT/f'{look}-{action}-before-after-{facing}.gif';kw={'loop':0} if clip.get('loop') else {};quantized[0].save(path,save_all=True,append_images=quantized[1:],duration=delays,disposal=2,optimize=False,**kw)
   with Image.open(path) as gif:
    assert gif.n_frames==len(ids);got=[]
    for i in range(gif.n_frames):gif.seek(i);got.append(gif.info['duration'])
    assert got==delays
   outputs.append({'file':path.name,'sha256':sha(path),'frames':len(ids),'durationMs':sum(delays),'loop':bool(clip.get('loop'))})
crops=[]
for look,fid,box in [('day',59,(340,480,425,585)),('wedding-study',89,(175,610,345,745)),('wedding-study',89,(490,625,602,745))]:
 size=((box[2]-box[0])*3,(box[3]-box[1])*3);board=Image.new('RGB',(size[0]*2,size[1]+26),BG);d=ImageDraw.Draw(board)
 for col,edition in enumerate(['before','after']):board.paste(flatten(frame(look,edition,fid).crop(box)).resize(size,Image.Resampling.NEAREST),(col*size[0],26));d.text((col*size[0]+5,6),f'{look} / {edition} / {fid}',fill='#243d35')
 path=OUT/f'{look}-{fid}-crop-{box[0]}-native-3x.png';board.save(path);crops.append({'file':path.name,'sha256':sha(path),'frameId':fid,'nativeCrop':list(box),'displayScale':3})
# Local consecutive poses make the scope and remaining uncorrected cuffs explicit.
ids=[87,88,89,90,91];board=Image.new('RGB',(352*5,556*2),BG);d=ImageDraw.Draw(board)
for row,edition in enumerate(['before','after']):
 for col,fid in enumerate(ids):board.paste(flatten(frame('wedding-study',edition,fid)).resize((352,528),Image.Resampling.LANCZOS),(col*352,row*556+28));d.text((col*352+8,row*556+8),f'{edition} / {fid}',fill='#243d35')
board.save(OUT/'wedding-study-neighbor-poses.png')
(OUT/'presentation.json').write_text(json.dumps({'format':'gathria-core-male-before-after-presentation','version':1,'method':'Actual production compositor native RGBA. Global0.5 display scaling, no frame recentering or interpolation. Shared256-color GIF palette; cumulative native24FPS centisecond rounding. Jump is one-shot. This is presentation packaging, not a substitute for the independent CharacterPack acceptance. Wedding remains a local study pending visual acceptance.','outputs':outputs,'crops':crops},indent=2)+'\n');print(json.dumps(outputs,indent=2))
