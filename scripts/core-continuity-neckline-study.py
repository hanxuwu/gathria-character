#!/usr/bin/env python3
"""Local garment-side finishing study; existing permissions stay frozen."""
from pathlib import Path
from importlib.machinery import SourceFileLoader
import json
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
R=Path(__file__).resolve().parents[1];O=R/'docs/core-look-continuity/neckline/review';T=Path('/tmp/core-continuity-neckline');A=R/'artwork/core-look-continuity/neckline'
m=SourceFileLoader('continuity_finish_bank',str(R/'scripts/finish-female-neckline-coverage.py')).load_module()
refs={r['frameId']:r for r in json.loads((A/'diagnosis.json').read_text())['frames']}
# Bounds recorded in native pixels; the source-neutral gate excludes skin.
STRAPS={88:[(320,582,359,665),(423,611,451,690)],89:[(318,553,354,647),(430,588,452,660)],90:[(316,485,359,555),(430,504,453,568)],91:[(316,426,355,488),(430,440,454,502)],99:[(313,346,352,425),(415,371,442,439)],102:[(310,500,350,582),(420,532,446,606)],103:[(312,559,350,643),(423,588,448,665)],109:[(313,548,350,640),(413,583,441,665)],110:[(316,548,356,635),(420,577,448,657)],111:[(315,528,353,608),(420,552,448,629)]}
reports=[]
for look in ['day','wedding']:
 rows=[]
 for fid in [88,89,90,91,99,102,103,109,110,111]:
  data=np.load(T/f'{look}-{fid}.npz');source=data['source'];before=data['before'];own=data['ownership'];head=data['head'];patch=data['patch'];after=before.copy();newown=own.copy()
  sr,sg,sb=np.moveaxis(source[:,:,:3].astype(float),2,0);p=before[:,:,:3].astype(float);lum=p.mean(2);yy,xx=np.indices(own.shape)
  # Existing real garment cloth: broad under-head shoulder shading is currently
  # too gray, not a missing head-mask release. Retain source dark ink.
  field=np.zeros(own.shape,float)
  for l,t,r,b in STRAPS[fid]:
   t-=24; b+=10
   fade=np.clip(np.minimum.reduce([xx-l,r-xx,yy-t,b-yy])/8,0,1)
   field=np.maximum(field,fade)
  neutral=np.clip((35-(sr-sg))/12,0,1)*np.clip((52-(sr-sb))/16,0,1)
  source_ink=np.clip((sr-65)/55,0,1)
  strength=field*neutral*source_ink*own*(source[:,:,3]==255)
  if look=='wedding':
   # Use the current ivory hue and preserve relative folds; gently compress
   # the inherited gray contrast toward the same garment's lit cloth value.
   target=np.array([248,245,232],float)
   v=np.clip((p-35)/(target-35),0,1)
   uplift=35+(target-35)*np.power(v,.32)
   color=p*(1-strength[:,:,None]*.96)+uplift*strength[:,:,None]*.96
  else:
   # Coral cloth already has appropriate hue; only a small highlight lift.
   target=np.array([250,151,125],float);v=np.clip((p-30)/(target-30),0,1);uplift=30+(target-30)*np.power(v,.8)
   color=p*(1-strength[:,:,None]*.0)+uplift*strength[:,:,None]*.0
  after[:,:,:3]=np.rint(np.clip(color,0,255)).astype('uint8')
  added=np.zeros(own.shape,bool)
  if fid in [109,110,111]:
   y=int(refs[fid]['neck']['y']);roi=np.zeros(own.shape,bool);roi[y-35:y+85,325:445]=True
   near=nd.distance_transform_edt(~own)<=3
   # Candidate old neutral cloth outside head only; retained dark outline and
   # warm mixed skin are explicitly excluded rather than silently released.
   eligible=roi&(source[:,:,3]==255)&(sr-sg<29)&(sr-sb<46)&(sr>95)
   added=eligible&near&~own&~head
   ring=eligible&own&(nd.distance_transform_edt(own)<=4)&(lum>95)
   if look=='day':ring&=(p[:,:,0]-p[:,:,1]<45)&(p[:,:,0]-p[:,:,2]<65)
   else:ring&=lum<190
   repair=added|ring
   if repair.any():
    new=m.cloth_color(source,patch,own,repair);after[repair]=new[repair];newown|=added
  changed=np.any(after!=before,2);assert np.array_equal(after[:,:,3],before[:,:,3]);assert not(changed&~(own|added)).any();assert not(added&head).any()
  record={'frameId':fid,'changedPixels':int(changed.sum()),'addedSourceClothPixelsOutsideHead':int(added.sum()),'oldOwnershipChangedPixels':int((changed&own).sum()),'sourceClothNotNewSkin':True};rows.append(record)
  Image.fromarray(after).save(T/f'{look}-candidate-{fid}.png');np.savez_compressed(T/f'{look}-candidate-{fid}.npz',after=after,ownership=newown,added=added)
 for group,ids in [('straps',[88,89,90,91,99,102]),('late',[109,110,111])]:
  board=Image.new('RGB',(780,220*len(ids)),'#eee9df');d=ImageDraw.Draw(board)
  for row,fid in enumerate(ids):
   box=refs[fid]['crop']
   for col,(label,path)in enumerate([('source',T/f'source-{fid}.png'),('current',T/f'{look}-current-{fid}.png'),('candidate',T/f'{look}-candidate-{fid}.png')]):
    im=Image.open(path).convert('RGBA').crop(box);bg=Image.new('RGBA',im.size,'#eee9df');bg.alpha_composite(im);board.paste(bg.convert('RGB'),(col*260,row*220+20));d.text((col*260+4,row*220+4),f'{look} {fid} {label}',fill='black')
  board.save(O/f'{look}-{group}-study-native.png')
 reports.append({'look':look,'frames':rows})
(A/'study.json').write_text(json.dumps({'status':'STATIC_CLOTH_ONLY_STUDY','runtimePermissionChanges':False,'items':reports},indent=2)+'\n')
print(json.dumps(reports))
