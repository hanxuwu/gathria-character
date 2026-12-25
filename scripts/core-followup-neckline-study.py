#!/usr/bin/env python3
"""Bounded inside-owned neckline study; source skin and all masks stay exact."""
from pathlib import Path
from importlib.machinery import SourceFileLoader
import json,hashlib,sys
import numpy as np
from scipy import ndimage as nd
from PIL import Image,ImageDraw
from kling_wardrobe_common import load_source,protected_mask,sha
ROOT=Path(__file__).resolve().parents[1]
A=ROOT/'artwork/core-look-followup/neckline';O=ROOT/'docs/core-look-followup/neckline';T=Path('/tmp/core-followup-neckline')
for p in (A,O,T):p.mkdir(parents=True,exist_ok=True)
banks=SourceFileLoader('followup_neck_bank',str(ROOT/'scripts/finish-female-neckline-coverage.py')).load_module()
sb,manifest,_,source=load_source('female')
regbytes=(ROOT/'docs/kling-wardrobe/registration/female.json').read_bytes();regs={f['frameId']:f for f in json.loads(regbytes)['frames']}
refs=json.loads((A/'native-review-rois.json').read_text())
boxes={r['frameId']:r['crop'] for r in refs}
# Genuine generated collar shading is sampled as a relative cloth-side profile.
# No generated skin, silhouette, coordinates or alpha enters this study.
donorPath=ROOT/'docs/core-look-release/female/neckline-paint/imagegen-f90-native-size.png'
donor=np.asarray(Image.open(donorPath).convert('RGBA'))
profiles=[]
for x in range(80,116):
 y=78+np.argmin(donor[78:96,x,:3].mean(axis=1))
 base=donor[y+12,x,:3].astype(float)
 profiles.append(donor[y:y+10,x,:3]/base)
profile=np.clip(np.mean(profiles,axis=0),.5,1.05)
items=[];allimages={};framesToChange=[89,90,91,92,100,101,102,103]
for look,path in [('day','docs/kling-wardrobe/garments/female/coral-daydress-v9.zip'),('wedding','docs/core-look-release/female/assets/ivory-wedding-dress-v10.zip')]:
 meta,bank=banks.read_bank((ROOT/path).read_bytes());images={};rows=[]
 for fid in [r['frameId'] for r in refs]:
  patch,owned=bank[fid];before=source[fid].copy();before[owned]=patch[owned];after=before.copy();changed=np.zeros(owned.shape,bool)
  if fid in framesToChange:
   l,t,r,b=boxes[fid]
   # Inspect only the central U opening. The old registration neck point is not
   # used as a collar center; every native ROI is independently recorded.
   top=t+14;bottom=t+100;left=330;right=446
   roi=np.zeros(owned.shape,bool);roi[top:bottom,left:right]=True
   unowned=~owned&roi
   labels,count=nd.label(unowned)
   # The central head/neck component, excluding detached exposed arms.
   sizes=np.bincount(labels.ravel());sizes[0]=0
   neck=labels==sizes.argmax()
   dist=nd.distance_transform_edt(~neck)
   band=owned&roi&(dist<=8)&(source[fid][:,:,3]==255)
   # Keep a soft onset at the manually reviewed ROI sides/top, preventing an
   # abrupt seam endpoint even when the original pose is motion-blurred.
   yy,xx=np.indices(owned.shape)
   fade=np.clip(np.minimum.reduce([xx-left,right-1-xx,yy-top,bottom-1-yy])/8,0,1)
   width=6.0 if fid in [89,90,101,102] else 4.5
   position=np.clip(dist/width*9,0,9)
   low=np.floor(position).astype(int);high=np.minimum(low+1,9);frac=position-low
   ratio=profile[low]*(1-frac[:,:,None])+profile[high]*frac[:,:,None]
   strength=.55 if look=='day' else .40
   multiplier=1+(ratio-1)*fade[:,:,None]*strength
   candidate=np.rint(np.clip(before[:,:,:3].astype(float)*multiplier,0,255)).astype('uint8')
   after[band,:3]=candidate[band]
   changed=np.any(before!=after,axis=2)
   assert not (changed&~owned).any()
   assert np.array_equal(before[:,:,3],after[:,:,3])
   assert np.array_equal(source[fid][~owned],after[~owned])
   # Skin/head source pixels can only be replaced where the existing immutable
   # clothing profile already owns the pixel; source-visible head stays exact.
   protected=protected_mask(regs[fid])&~owned
   assert not (changed&protected).any()
   rows.append({'frameId':fid,'reviewRoi':[left,top,right,bottom],'changedPixels':int(changed.sum()),'changedRgbaSha256':sha(after.tobytes()),'beforeRgbaSha256':sha(before.tobytes()),'outsideExistingOwnershipExact':True,'alphaExact':True,'sourceVisibleProtectedExact':True})
  images[fid]=(before,after)
  for label,img in [('before',before),('candidate',after)]:
   out=T/look/label;out.mkdir(parents=True,exist_ok=True);Image.fromarray(img).save(out/f'{fid}.png')
 # One complete source jump, before/study, identical fixed display scale and
 # cumulative 24FPS GIF timing. This offline rejected study is not an app export.
 gifframes=[]
 clip=manifest['animations']['jump'];ids=clip['frames']
 for fid in ids:
  if fid in images:before,after=images[fid]
  else:
   p,owned=bank[fid];before=source[fid].copy();before[owned]=p[owned];after=before
  board=Image.new('RGB',(704,552),'#eee9df');d=ImageDraw.Draw(board)
  for col,(label,img) in enumerate(zip(['Current','REJECTED owned-edge study'],[before,after])):
   bg=Image.new('RGBA',(704,1056),'#eee9df');bg.alpha_composite(Image.fromarray(img));board.paste(bg.convert('RGB').resize((352,528),Image.Resampling.LANCZOS),(col*352,24));d.text((col*352+5,6),f'{label} / native{fid}',fill='#283c32')
  gifframes.append(board)
 montage=Image.new('RGB',(704,552*len(gifframes)))
 for i,img in enumerate(gifframes):montage.paste(img,(0,552*i))
 palette=montage.quantize(colors=256,method=Image.Quantize.MEDIANCUT)
 q=[im.quantize(palette=palette,dither=Image.Dither.NONE)for im in gifframes]
 fps=clip.get('fps',24);duration=[round((i+1)*100/fps)*10-round(i*100/fps)*10 for i in range(len(ids))]
 q[0].save(O/f'{look}-jump-study-right.gif',save_all=True,append_images=q[1:],duration=duration,disposal=2,optimize=False)
 allimages[look]=images
 items.append({'look':look,'baseline':path,'baselineSha256':sha((ROOT/path).read_bytes()),'rows':rows,'gif':{'path':str((O/f'{look}-jump-study-right.gif').relative_to(ROOT)),'nativeFrameIds':ids,'fps':fps,'durationMs':sum(duration),'loop':False,'productionExport':False}})
 # Native 4x closeups for90/102 plus true1x full-frame comparison.
 detail=Image.new('RGB',(170*4*2,120*4*2+60),'#eee9df');d=ImageDraw.Draw(detail)
 for row,fid in enumerate([90,102]):
  box=boxes[fid]
  for col,(label,im) in enumerate(zip(['Current','Inside-owned donor shading'],images[fid])):
   crop=Image.fromarray(im).crop(box);bg=Image.new('RGBA',crop.size,'#eee9df');bg.alpha_composite(crop)
   detail.paste(bg.convert('RGB').resize((680,480),Image.Resampling.NEAREST),(col*680,row*510+30));d.text((col*680+4,row*510+8),f'{look} native{fid} {label}',fill='black')
 detail.save(O/f'{look}-study-native-4x.png')
 full=Image.new('RGB',(704*2,1056+32),'#eee9df');d=ImageDraw.Draw(full)
 for col,(label,im) in enumerate(zip(['Current','Inside-owned donor shading'],images[90])):
  bg=Image.new('RGBA',(704,1056),'#eee9df');bg.alpha_composite(Image.fromarray(im));full.paste(bg.convert('RGB'),(col*704,32));d.text((col*704+8,8),label,fill='black')
 full.save(O/f'{look}-study-full-1x.png')
 triple=Image.new('RGB',(2040,510),'#eee9df');d=ImageDraw.Draw(triple)
 for col,(label,img) in enumerate(zip(['Kling original source','Current clothing','REJECTED owned-edge study'],[source[90],*images[90]])):
  crop=Image.fromarray(img).crop(boxes[90]);bg=Image.new('RGBA',crop.size,'#eee9df');bg.alpha_composite(crop);triple.paste(bg.convert('RGB').resize((680,480),Image.Resampling.NEAREST),(col*680,30));d.text((col*680+6,8),label,fill='black')
 triple.save(O/f'{look}-source-current-study-native90.png')
report={'format':'gathria-owned-neckline-donor-study','version':1,'status':'REJECTED_NO_CLEAR_NATIVE_IMPROVEMENT','sourceSha256':sha(sb),'registrationSha256':sha(regbytes),'donor':str(donorPath.relative_to(ROOT)),'donorSha256':sha(donorPath.read_bytes()),'donorUse':'Only relative cloth-side shading sampled from previously generated collar; no generated skin, shapes, alpha or source pixels adopted. Existing clothing ownership bounds the entire result.','sampledClothShadingProfile':profile.tolist(),'allOwnershipUnchanged':True,'permissionsUnchanged':True,'items':items,'limit':'This cannot remove unowned warm-gray mixed skin/cloth rim. Native and full-frame review found no clear positive improvement, so the study is rejected and is not packaged or selectable.'}
(A/'study.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'status':report['status'],'items':[(i['look'],sum(r['changedPixels']for r in i['rows']))for i in items]}))
