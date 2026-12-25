#!/usr/bin/env python3
"""Presentation-only boards/GIFs from actual production compositor frames."""
from pathlib import Path
import hashlib,json,math
import numpy as np
from PIL import Image,ImageDraw,ImageOps
R=Path(__file__).resolve().parents[1];T=Path('/tmp/core-look-release/female');OUT=R/'docs/core-look-release/female';A=json.loads((T/'actions.json').read_text());BG='#eee9df'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def flatten(im):
 b=Image.new('RGBA',im.size,BG);b.alpha_composite(im);return b.convert('RGB')
def frame(look,version,fid):return Image.open(T/look/version/f'{fid}.png').convert('RGBA')
def gif(frames,path,delays,loop):
 sample=Image.new('RGB',(frames[0].width,frames[0].height*min(6,len(frames))))
 for i in range(min(6,len(frames))):sample.paste(frames[round(i*(len(frames)-1)/max(1,min(6,len(frames))-1))],(0,i*frames[0].height))
 palette=sample.quantize(colors=256,method=Image.Quantize.MEDIANCUT);q=[f.quantize(palette=palette,dither=Image.Dither.NONE) for f in frames];kw={'loop':0} if loop else {};q[0].save(path,save_all=True,append_images=q[1:],duration=delays,disposal=2,optimize=False,**kw)
 with Image.open(path) as p:
  assert p.n_frames==len(frames);ds=[]
  for i in range(p.n_frames):p.seek(i);ds.append(p.info['duration'])
  assert ds==delays
 return {'file':path.name,'sha256':sha(path),'frames':len(frames),'durationMs':sum(delays),'loops':loop}
outputs=[]
for action in ['run','jump']:
 clip=A[action];ids=clip['frames'];delays=[(math.floor((i+1)*100/clip['fps']+.5)-math.floor(i*100/clip['fps']+.5))*10 for i in range(len(ids))]
 for facing in ['right','left']:
  frames=[]
  for fid in ids:
   b=Image.new('RGB',(4*264,424),BG);d=ImageDraw.Draw(b)
   for col,(look,version) in enumerate([('day','v8'),('day','v9'),('wedding','v8'),('wedding','v9')]):
    p=frame(look,version,fid)
    if facing=='left':p=ImageOps.mirror(p)
    p=flatten(p).resize((264,396),Image.Resampling.LANCZOS);b.paste(p,(col*264,28));d.text((col*264+6,8),f'{look} / {version} / {fid}',fill='#32483b')
   frames.append(b)
  outputs.append(gif(frames,OUT/f'female-core-{action}-v8-v9-{facing}.gif',delays,bool(clip.get('loop'))))
rows=[];cropRecords=[]
for look in ['day','wedding']:
 for fid in [55,63]:
  before=np.array(frame(look,'v8',fid));after=np.array(frame(look,'v9',fid));delta=np.any(before!=after,axis=2);yy,xx=np.where(delta);box=(max(0,int(xx.min())-30),max(0,int(yy.min())-35),min(704,int(xx.max())+31),min(1056,int(yy.max())+36))
  width=(box[2]-box[0])*3;height=(box[3]-box[1])*3;b=Image.new('RGB',(width*2,height+26),BG);d=ImageDraw.Draw(b)
  for c,version in enumerate(['v8','v9']):b.paste(flatten(frame(look,version,fid).crop(box)).resize((width,height),Image.Resampling.NEAREST),(c*width,26));d.text((c*width+5,7),f'{look} / frame{fid} / {version}',fill='#32483b')
  fn=f'{look}-{fid}-arm-join-native-3x.png';b.save(OUT/fn);cropRecords.append({'file':fn,'sha256':sha(OUT/fn),'frameId':fid,'look':look,'crop':list(box),'changedPixels':int(delta.sum()),'displayScale':3,'sourceScale':1})
  rows.append(b)
board=Image.new('RGB',(max(x.width for x in rows),sum(x.height for x in rows)),BG);y=0
for row in rows:board.paste(row,(0,y));y+=row.height
board.save(OUT/'arm-join-native-before-after.png')
(OUT/'presentation.json').write_text(json.dumps({'format':'gathria-female-core-v8-v9-presentation','method':'Existing V8 vs existing V9 through production compositor. Fixed global0.375 display scale, no per-frame recentering; per-clip shared GIF palette and native24FPS with cumulative centisecond rounding. Jump GIF does not loop. Native3x crops are only nearest-neighbor display.','outputs':outputs,'crops':cropRecords,'artConclusion':'V9 removes small rectangular dark sash-color interruptions under the crossed arm at55/63. Motion blur and neckline mixed edge remain. New neckline proposal is separately unapproved and is not used by these GIFs.'},ensure_ascii=False,indent=2)+'\n');print(json.dumps(outputs))
