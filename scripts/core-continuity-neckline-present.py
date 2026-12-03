#!/usr/bin/env python3
"""Present actual runtime PNGs without modifying poses, clocks, or anatomy."""
from pathlib import Path
from PIL import Image,ImageDraw
from hashlib import sha256
import json
R=Path(__file__).resolve().parents[1];T=Path('/tmp/core-continuity-neckline/runtime');O=R/'docs/core-look-continuity/neckline/review';O.mkdir(parents=True,exist_ok=True)
report=json.loads((O.parent/'runtime-report.json').read_text());study=json.loads((R/'artwork/core-look-continuity/neckline/finish.json').read_text());regs={r['frameId']:r for r in json.loads((R/'docs/kling-wardrobe/registration/female.json').read_text())['frames']}
BG='#eee9df';outputs=[]
for item in report['items']:
 look=item['look'];art=next(i for i in study['items']if i['look']==look)
 for row in art['frames']:
  for label in ['before','after']:
   actual=Image.open(T/f'{look}-{row["frameId"]}-{label}.png').convert('RGBA')
   assert sha256(actual.tobytes()).hexdigest()==row[f'{label}RgbaSha256']
 clips=[('raw-'+name,a['frames'],a['fps'],False)for name,a in item['animations'].items()]
 clips += [(name,list(range(start,end+1)),item['animations']['jump']['fps'],True)for name,start,end in [('takeoff-neighbors',87,94),('landing-neighbors',98,105),('late-neighbors',107,113)]]
 for name,ids,fps,close in clips:
  for facing in ['right','left']:
   frames=[]
   for f in ids:
    w,h=(220,190)if close else(352,528);im=Image.new('RGB',(w*2,h+26),BG);d=ImageDraw.Draw(im)
    for col,label in enumerate(['before','after']):
     q=Image.open(T/f'{look}-{f}-{label}.png').convert('RGBA')
     if close:
      y=round(regs[f]['points']['neck']['y']);q=q.crop((280,y-45,500,y+145))
     if facing=='left':q=q.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
     if not close:q=q.resize((w,h),Image.Resampling.LANCZOS)
     im.paste(q,(col*w,26),q);d.text((col*w+5,7),f'{label} / {f} / {facing}',fill='black')
    frames.append(im)
   atlas=Image.new('RGB',(frames[0].width,frames[0].height*len(frames)),BG)
   for i,im in enumerate(frames):atlas.paste(im,(0,i*im.height))
   pal=atlas.quantize(colors=256,method=Image.Quantize.MEDIANCUT);qs=[im.quantize(palette=pal,dither=Image.Dither.NONE)for im in frames]
   delays=[round((i+1)*100/fps)*10-round(i*100/fps)*10 for i in range(len(qs))]
   path=O/f'{look}-{name}-{facing}.gif';qs[0].save(path,save_all=True,append_images=qs[1:],duration=delays,disposal=2,optimize=False)
   encoded=Image.open(path);encoded_duration=0;encoded_count=encoded.n_frames
   assert 'loop'not in encoded.info
   for i in range(encoded_count):encoded.seek(i);encoded_duration+=encoded.info['duration']
   assert encoded_duration==sum(delays)
   outputs.append({'path':str(path.relative_to(R)),'sha256':sha256(path.read_bytes()).hexdigest(),'frames':ids,'fps':fps,'durationsMs':delays,'displayScale':1 if close else.5,'facing':facing,'roiTracking':close,'loop':False,'encodedFrameCount':encoded_count,'encodedDurationMs':encoded_duration,'encodedTimingExact':True})
 for f in [0,55,88,90,102,109,111]:
  board=Image.new('RGB',(1408,1086),BG);d=ImageDraw.Draw(board)
  for col,label in enumerate(['before','after']):
   q=Image.open(T/f'{look}-{f}-{label}.png').convert('RGBA');board.paste(q,(704*col,30),q);d.text((704*col+6,8),f'{look} {f} {label} actual compositor / native 1x',fill='black')
  board.save(O/f'{look}-{f}-actual-native-1x.png')
(O.parent/'presentation.json').write_text(json.dumps({'format':'gathria-clothing-side-finish-presentation','version':1,'runtimeReport':'runtime-report.json','authoredStudyMatchesActualCompositorAllChangedFrames':True,'method':'Actual production compositor PNGs; exact native source poses and source FPS clocks. Whole-character actions use fixed 0.5 display scale; neckline neighbor views crop at native1x following unchanged neck anchors. Left view mirrors whole source frames. One palette per clip; cumulative centisecond timing has no intentional slowdown. GIFs play once. No tweening, re-centering, retiming or body changes. Native diagnostic actions do not replace separate gameplay-route review.','outputs':outputs},indent=2)+'\n');print(json.dumps({'gifs':len(outputs),'compositorMatchesAuthored':True}))
