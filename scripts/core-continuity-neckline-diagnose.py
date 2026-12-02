#!/usr/bin/env python3
from pathlib import Path
from importlib.machinery import SourceFileLoader
import json
import numpy as np
from PIL import Image,ImageDraw
from kling_wardrobe_common import load_source,protected_mask,sha
R=Path(__file__).resolve().parents[1];O=R/'docs/core-look-continuity/neckline/review';T=Path('/tmp/core-continuity-neckline');O.mkdir(parents=True,exist_ok=True);T.mkdir(parents=True,exist_ok=True)
m=SourceFileLoader('continuity_bank',str(R/'scripts/finish-female-neckline-coverage.py')).load_module()
sb,manifest,_,src=load_source('female');rb=(R/'docs/kling-wardrobe/registration/female.json').read_bytes();reg={f['frameId']:f for f in json.loads(rb)['frames']}
summary=[]
for look,name in [('day','coral'),('wedding','ivory')]:
 path=R/f'docs/core-look-followup/neckline/assets/core-{name}-raised-collar-v1.zip';meta,bank=m.read_bank(path.read_bytes())
 for group,ids in [('early',[88,89,90,91,92,93]),('landing',[98,99,100,101,102,103]),('late',[107,108,109,110,111,112])]:
  board=Image.new('RGB',(780*2,220*3),'#eee9df');d=ImageDraw.Draw(board)
  for i,f in enumerate(ids):
   p,own=bank[f];before=src[f].copy();before[own]=p[own]
   head=protected_mask({'protected':[x for x in reg[f]['protected']if x['label']=='head']})
   overlay=before.copy();overlay[own,:3]=np.rint(overlay[own,:3]*.35+np.array([60,230,100])*.65).astype('uint8');overlay[head&~own,:3]=np.rint(overlay[head&~own,:3]*.35+np.array([230,50,210])*.65).astype('uint8')
   y=int(reg[f]['points']['neck']['y']);box=(260,y-45,520,y+155)
   for j,(label,img)in enumerate(zip(['source','current','ownership/head-unowned'],[src[f],before,overlay])):
    crop=Image.fromarray(img).crop(box);bg=Image.new('RGBA',crop.size,'#eee9df');bg.alpha_composite(crop);x=(i%2)*780+j*260;t=(i//2)*220;board.paste(bg.convert('RGB'),(x,t+20));d.text((x+4,t+4),f'{f} {label}',fill='black')
   Image.fromarray(src[f]).save(T/f'source-{f}.png');Image.fromarray(before).save(T/f'{look}-current-{f}.png');np.savez_compressed(T/f'{look}-{f}.npz',source=src[f],before=before,patch=p,ownership=own,head=head)
   if look=='day':summary.append({'frameId':f,'crop':box,'neck':reg[f]['points']['neck']})
  board.save(O/f'{look}-{group}-diagnosis-native.png')
(R/'artwork/core-look-continuity/neckline/diagnosis.json').write_text(json.dumps({'sourceSha256':sha(sb),'registrationSha256':sha(rb),'frames':summary},indent=2)+'\n')
