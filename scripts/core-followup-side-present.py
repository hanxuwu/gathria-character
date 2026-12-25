#!/usr/bin/env python3
"""Review PNGs/GIFs from actual production compositor exports; no pose edits."""
import json,math
from pathlib import Path
from PIL import Image,ImageDraw
from hashlib import sha256
R=Path(__file__).resolve().parents[1];O=R/'docs/core-look-followup/side';T=Path('/tmp/core-followup-side')
reg={r['frameId']:r for r in json.loads((R/'artwork/kling-side-expansion/templates/female.registration.json').read_text())['frames']}
recipe=json.loads((R/'artwork/core-look-followup/side/fit-controls.json').read_text())
runtime=json.loads((O/'runtime-report.json').read_text())
assert runtime['candidateSha256']==recipe['candidateSha256'], 'Stale runtime evidence'
assert sha256((R/recipe['candidate']).read_bytes()).hexdigest()==recipe['candidateSha256']
BG='#eee9df';outputs=[]
def review(ids,name,scale=1,loop=True):
 for facing in ['right','left']:
  frames=[]
  for tick,f in enumerate(ids):
   w,h=round(512*scale),round(768*scale);im=Image.new('RGB',(w*2,h+28),BG);d=ImageDraw.Draw(im)
   for col,label in enumerate(['before','after']):
    q=Image.open(T/f'{f}-{label}.png').convert('RGBA')
    if facing=='left':q=q.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if scale!=1:q=q.resize((w,h),Image.Resampling.LANCZOS)
    im.paste(q,(col*w,28),q);d.text((col*w+8,8),f'{label} / native {f} / tick {tick} / {facing}',fill='black')
   frames.append(im)
  palette=Image.new('RGB',(512,math.ceil(len(frames)/4)*96),BG)
  for i,im in enumerate(frames):palette.paste(im.resize((128,96)),(i%4*128,i//4*96))
  pal=palette.quantize(colors=255);qs=[im.quantize(palette=pal,dither=Image.Dither.NONE) for im in frames]
  delays=[round((i+1)*100/24)*10-round(i*100/24)*10 for i in range(len(qs))]
  path=O/'review'/f'{name}-{facing}.gif';qs[0].save(path,save_all=True,append_images=qs[1:],duration=delays,disposal=2,optimize=False,**({'loop':0} if loop else {}))
  outputs.append({'path':str(path.relative_to(R)),'sha256':sha256(path.read_bytes()).hexdigest(),'frames':ids,'fps':24,'durationsMs':delays,'loop':loop,'candidateSha256':recipe['candidateSha256'],'purpose':'diagnostic source strip' if loop else 'actual gameplay one-shot flow','displayScale':scale,'facing':facing})
review(recipe['animations']['jump']['frames'],'raw-jump-before-after',.75)
review(list(range(55,71)),'neighbors-55-70-before-after',1)
review([f['frameId'] for f in runtime['sequence']['frames']],'gameplay-run-jump-run-comparison',.75,False)
for f in [56,57,67,68]:
 board=Image.new('RGB',(1024,792),BG);d=ImageDraw.Draw(board)
 for col,label in enumerate(['before','after']):
  q=Image.open(T/f'{f}-{label}.png').convert('RGBA');board.paste(q,(512*col,24),q);d.text((512*col+6,6),f'{f} {label} actual runtime/native1x',fill='black')
 board.save(O/'review'/f'boundary-{f}-native.png')
(O/'presentation.json').write_text(json.dumps({'candidateSha256':recipe['candidateSha256'],'gameplayProfileId':runtime['gameplayProfileId'],'format':'gathria-female-side-sleeve-root-presentation','method':'Actual production compositor PNGs; same source frame order/24fps; fixed display scale and one palette per clip; full raw strip loops diagnostically; gameplay comparison uses unchanged actual production sequence and plays once.','outputs':outputs},indent=2)+'\n')
print(json.dumps({'gifs':len(outputs),'method':'actual compositor PNGs'}))

# Native sleeve boundaries: artwork changes do not alter the source-body clock.
for name,ids in [('entry',[50,51,52,53,54,55,56,57]),('raised-lowered',[59,60,61,62,63,64,65,66]),('flight',[67,68,69,70,71,74,75,76]),('recovery',[91,92,93,94,95,96,97,101]),('tail',[97,98,99,100,101]),('gameplay-entry',[50,51,34,55,56,57]),('gameplay-landing',[78,79,80,83,84,41,42,43])]:
 board=Image.new('RGB',(180*len(ids),470),BG);d=ImageDraw.Draw(board)
 for col,f in enumerate(ids):
  controls=recipe['frames'].get(str(f),{}).get('controls')
  y=int(min(p[1] for p in controls))-24 if controls else int(reg[f]['points']['neck']['y'])-55
  for row,label in enumerate(['before','after']):
   q=Image.open(T/f'{f}-{label}.png').convert('RGBA').crop((125,y,305,y+210))
   board.paste(q,(col*180,row*235+25),q);d.text((col*180+4,row*235+6),f'{f} {label} native',fill='black')
 board.save(O/'review'/f'boundary-{name}-native.png')

# The fitting previews reviewed by artists must agree with the production path.
for f in map(int,recipe['frames']):
 for runtime_label,fit_label in [('before','before'),('after','candidate')]:
  actual=Image.open(T/f'{f}-{runtime_label}.png').convert('RGBA')
  preview=Image.open(O/'review'/f'{fit_label}-{f}.png').convert('RGBA')
  assert actual.size==preview.size and actual.tobytes()==preview.tobytes(), (f,runtime_label)
(O/'native-runtime-match.json').write_text(json.dumps({'candidateSha256':recipe['candidateSha256'],'frames':list(map(int,recipe['frames'])),'beforeAndAfterMatchActualCompositorRgba':True,'scope':'Native fit comparison PNGs match actual production compositor PNGs byte-for-byte for all 50 changed frames; this checks the artwork preview path as well as the archive.'},indent=2)+'\n')
