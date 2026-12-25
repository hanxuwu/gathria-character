#!/usr/bin/env python3
"""Inspect exact production exports; present fixed-scale source motion comparisons."""
from pathlib import Path
import hashlib,json,math
from PIL import Image,ImageDraw,ImageFont
import numpy as np
R=Path(__file__).resolve().parents[1];P=R/'docs/core-look-release/motion';report=json.loads((P/'acceptance.json').read_text())
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',12)
small=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',10)
BG=(238,233,223);INK=(48,54,47)
def decoded(p):
 im=Image.open(p);frames=[];dur=[]
 for n in range(im.n_frames):
  im.seek(n);frames.append(im.convert('RGB'));dur.append(im.info.get('duration',0))
 return frames,dur,im.info.get('loop')
checks=[];framesById={}
for r in report['records']:
 right,delays,loop=decoded(P/r['gifs'][0]['file']);left,ld,lloop=decoded(P/r['gifs'][1]['file']);n=len(r['sequence']['frames']);fps=r['sequence']['fps']
 expected=[(math.floor((i+1)*100/fps+.5)-math.floor(i*100/fps+.5))*10 for i in range(n)]
 assert len(right)==len(left)==n and delays==ld==expected
 assert loop is None and lloop is None,'raw review export must be one-shot'
 for a,b in zip(right,left):assert np.array_equal(np.array(a)[:,::-1],np.array(b))
 framesById[r['id']]={'right':right,'left':left,'delays':delays}
 checks.append({'id':r['id'],'frames':n,'encodedDurationMs':sum(delays),'originalDurationMs':r['sequence']['durationMs'],'gifRoundingErrorMs':sum(delays)-r['sequence']['durationMs'],'everyFrameExactMirror':True,'oneShot':True,'sha256':{x['facing']:sha(P/x['file']) for x in r['gifs']}})
 # Every row shares one fixed full native frame; no pose-wise centering/cropping.
 cols=6;rows=2;w,h=right[0].size;scale=min(1,200/w);dw,dh=round(w*scale),round(h*scale);board=Image.new('RGB',((dw+8)*cols+8,(dh+28)*rows+34),BG);d=ImageDraw.Draw(board)
 d.text((8,5),r['id']+' / landing / full native canvas at fixed display scale',font=font,fill=INK)
 for i,f in enumerate(r['landingFrames']):
  im=Image.open(P/f['file']).convert('RGBA');im=im.resize((dw,dh),Image.Resampling.LANCZOS);x=8+(i%cols)*(dw+8);y=30+(i//cols)*(dh+28);d.text((x,y),f"t{f['tick']} / source {f['frameId']} / {f['action']}",font=small,fill=INK);board.paste(im,(x,y+18),im)
 board.save(P/'review'/f"{r['id']}-landing-board.png",optimize=True)
comparisons=[]
for facing in ['right','left']:
 a=framesById['side-male'];b=framesById['side-landing-candidate-male'];assert a['delays']==b['delays'];assert len(a[facing])==len(b[facing]);w,h=a[facing][0].size
 frames=[]
 for i,(left,right) in enumerate(zip(a[facing],b[facing])):
  canvas=Image.new('RGB',(w*2+16,h+45),BG);d=ImageDraw.Draw(canvas);d.text((8,4),'Male V7 default / V4 painted candidate',font=font,fill=INK);d.text((8,22),f'DEFAULT / tick {i}',font=small,fill=INK);d.text((w+16,22),f'CANDIDATE / tick {i}',font=small,fill=INK);canvas.paste(left,(0,45));canvas.paste(right,(w+16,45));frames.append(canvas)
 sheet=Image.new('RGB',(frames[0].width,frames[0].height*len(frames)))
 for i,im in enumerate(frames):sheet.paste(im,(0,i*im.height))
 palette=sheet.quantize(colors=256,method=Image.Quantize.MEDIANCUT)
 encoded=[im.quantize(palette=palette,dither=Image.Dither.NONE) for im in frames]
 fn=f'review/male-default-vs-candidate-{facing}.gif';encoded[0].save(P/fn,save_all=True,append_images=encoded[1:],duration=a['delays'],disposal=1,optimize=False)
 _,dur,loop=decoded(P/fn);assert dur==a['delays'] and loop is None
 comparisons.append({'file':fn,'sha256':sha(P/fn),'frames':len(frames),'durationMs':sum(dur),'sameEncodedTimes':True,'oneShot':True,'method':'Production-export images side by side at unchanged export size; shared 256-color presentation palette. Labels only, no pose interpolation/recentering or delay changes. Raw production GIFs retained separately.'})
result={'format':'gathria-core-motion-gif-integrity','version':1,'acceptanceSha256':sha(P/'acceptance.json'),'rawExports':checks,'comparisons':comparisons,'scope':'All decoded frames, directions, loop flags and encoded delays checked. This is a technical export check, not full artistic acceptance.'}
(P/'gif-integrity.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'rawGifs':len(checks)*2,'comparisons':len(comparisons),'allDecodedFramesAndTimingPassed':True}))
