#!/usr/bin/env python3
"""Native-time before/after GIFs from the V10 production compositor output."""
from pathlib import Path
import hashlib,json,math
from PIL import Image,ImageDraw,ImageOps
R=Path(__file__).resolve().parents[1];O=R/'docs/core-look-release/female/waist-v10';T=Path('/tmp/core-look-release/female/wedding');ids=json.loads(Path('/tmp/core-look-release/female/actions.json').read_text())['jump']['frames'];outputs=[]
board=Image.new('RGB',(264*6,396*2+30),'#eee9df');d=ImageDraw.Draw(board)
for c,fid in enumerate(range(103,109)):
 for r,version in enumerate(['v9','v10']):
  im=Image.open(T/version/f'{fid}.png').convert('RGBA');bg=Image.new('RGBA',im.size,'#eee9df');bg.alpha_composite(im);board.paste(bg.convert('RGB').resize((264,396),Image.Resampling.LANCZOS),(c*264,30+r*396))
 d.text((c*264+8,8),f'{fid} / above V9 / below V10',fill='#283c32')
board.save(O/'wedding-103-108-production-before-after.png')
for facing in ['right','left']:
 frames=[]
 for fid in ids:
  b=Image.new('RGB',(704,552),'#eee9df');d=ImageDraw.Draw(b)
  for c,version in enumerate(['v9','v10']):
   im=Image.open(T/version/f'{fid}.png').convert('RGBA')
   if facing=='left':im=ImageOps.mirror(im)
   bg=Image.new('RGBA',im.size,'#eee9df');bg.alpha_composite(im);b.paste(bg.convert('RGB').resize((352,528),Image.Resampling.LANCZOS),(c*352,24));d.text((c*352+8,7),f'{version.upper()} / frame{fid} / actual compositor',fill='#283c32')
  frames.append(b)
 sample=Image.new('RGB',(704,552*6))
 for c,i in enumerate([0,8,16,19,25,38]):sample.paste(frames[i],(0,c*552))
 palette=sample.quantize(colors=256,method=Image.Quantize.MEDIANCUT);q=[f.quantize(palette=palette,dither=Image.Dither.NONE)for f in frames];dur=[(math.floor((i+1)*100/24+.5)-math.floor(i*100/24+.5))*10 for i in range(len(frames))]
 path=O/f'wedding-jump-v9-v10-{facing}.gif';q[0].save(path,save_all=True,append_images=q[1:],duration=dur,disposal=2,optimize=False)
 with Image.open(path)as check:
  assert check.n_frames==39 and 'loop' not in check.info
  for i,expected in enumerate(dur):check.seek(i);assert check.info['duration']==expected
 outputs.append({'file':path.name,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'frames':len(frames),'durationMs':sum(dur),'loop':False,'facing':facing,'fixedDisplayScale':.5})
(O/'presentation.json').write_text(json.dumps({'format':'gathria-female-waist-v10-presentation','method':'Actual production compositor PNGs, fixed0.5 scale, one shared palette per clip, source24FPS rounded cumulatively to GIF centiseconds. Full39-frame jump plays once. No per-frame recentering, pose warping or transition additions.','outputs':outputs},indent=2)+'\n');print(json.dumps(outputs))
