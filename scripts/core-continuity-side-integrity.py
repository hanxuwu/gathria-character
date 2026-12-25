#!/usr/bin/env python3
"""Source, silhouette and explicit foreground/far-arm evidence for run repair.
The coarse nearest-segment labels are diagnostic hints, not anatomy truth.
"""
import importlib.util,json
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from kling_side_authoring import ROOT,load_context,sha
s=importlib.util.spec_from_file_location('continuity_integrity_core',ROOT/'scripts/core-look-side-fit.py');core=importlib.util.module_from_spec(s);s.loader.exec_module(core)
A=ROOT/'artwork/core-look-continuity/side';O=ROOT/'docs/core-look-continuity/side';T=Path('/tmp/core-continuity-side-forward');P=A/'proof';P.mkdir(exist_ok=True)
r=json.loads((A/'fit-controls.json').read_text());assert sha((ROOT/r['candidate']).read_bytes())==r['candidateSha256'];assert sha((ROOT/r['baseline']).read_bytes())==r['baselineSha256']
c=load_context('female',registration_path=ROOT/'artwork/kling-side-expansion/templates/female.registration.json');assert c.source_sha256==r['sourceSha256'] and c.registration_sha256==r['registrationSha256']
m,_,_,_,before=core.bank.read_bank(ROOT/r['baseline']);_,_,_,_,after=core.bank.read_bank(ROOT/r['candidate'])
rows=[]
for fid in range(102):
 source=c.frames[fid];b=core.compose(source,before[fid]);a=core.compose(source,after[fid]);d=np.any(a!=b,axis=2)
 changed=fid in map(int,r['frames']);assert bool(d.any())==changed
 if not changed:continue
 protect=core.effective_protection(c,fid,m);masks=c.masks(fid)
 assert not (d&protect).any();assert not (d&(masks['bottom']|masks['shoes'])).any()
 assert not ((source[:,:,3]==255)&(b[:,:,3]==255)&(a[:,:,3]<255)).any()
 rgb=source[:,:,:3].astype(float);warm=(rgb[:,:,0]>rgb[:,:,1]+25)&(rgb[:,:,1]>rgb[:,:,2]+12)&(rgb[:,:,0]>85)&(source[:,:,3]>0)
 seg=c.source_visible_segments(fid)['masks'];hint=warm&(seg['farUpperArm']|seg['farForearm']);restored=d&hint&~np.any(a!=source,axis=2);not_source=d&hint&np.any(a!=source,axis=2)
 new_opaque=not_source&(source[:,:,3]>=128)&~np.any(b!=source,axis=2);assert not new_opaque.any()
 row={'frameId':fid,'sourceRgbaSha256':sha(source.tobytes()),'headAndHandsChangedPixels':0,'bottomAndShoesChangedPixels':0,'newOpaqueSourceBodyHoles':0,'coarseFarHintChangedPixels':int((d&hint).sum()),'coarseFarHintRestoredSourcePixels':int(restored.sum()),'coarseFarHintChangedPreviouslyClothedPixels':int(not_source.sum()),'previouslyVisibleOpaqueCoarseFarHintNewOcclusionPixels':0}
 if r['frames'][str(fid)]['method']=='forward':
  far=np.array(Image.open(T/f'{fid}-far.png'))>0;near=np.array(Image.open(T/f'{fid}-near.png'))>0;restore=np.array(Image.open(T/f'{fid}-restore.png'))>0
  assert not (far&np.any(a!=source,axis=2)).any()
  files={}
  for name,mask in [('reviewed-far-region',far),('reviewed-near-contour',near),('source-restoration',restore),('coarse-far-hint',hint)]:
   path=P/f'{fid}-{name}.png';Image.fromarray(mask.astype('uint8')*255).save(path);files[name]={'path':str(path.relative_to(ROOT)),'sha256':sha(path.read_bytes())}
  row.update({'reviewedFarRegionSourceExact':True,'reviewedFarRegionPixels':int(far.sum()),'reviewedFarRegionRestoredSourcePixels':int((d&far).sum()),'proof':files})
  if fid in [34,38,51]:
   y=int(c.registered[fid]['points']['neck']['y'])-60;crop=(165,y,310,y+155);board=Image.new('RGB',(145*4,177),'#eee8dd');draw=ImageDraw.Draw(board)
   overlay=source.copy();overlay[far,:3]=np.rint(overlay[far,:3]*.4+np.array([30,220,220])*.6).astype('uint8');overlay[far&d,:3]=[20,255,70]
   near_image=Image.fromarray(overlay);nd=ImageDraw.Draw(near_image);pts=next(x for x in r['records'] if x['frameId']==fid)['reviewedNearArmPolygon'];nd.line([tuple(p) for p in pts]+[tuple(pts[0])],fill=(255,60,170,255),width=1)
   for col,(label,im) in enumerate([('source',Image.fromarray(source)),('before',Image.fromarray(b)),('after',Image.fromarray(a)),('far proof',near_image)]):
    q=im.crop(crop);board.paste(q,(col*145,22),q);draw.text((col*145+3,4),f'{fid} {label}',fill='black')
   board.save(O/'review'/f'far-proof-native-{fid}.png')
 rows.append(row)
report={'format':'gathria-continuous-side-sleeve-source-integrity','version':1,'candidateSha256':r['candidateSha256'],'sourceSha256':c.source_sha256,'registrationSha256':c.registration_sha256,'frames':rows,'changedFrames':18,'unchangedFrames':84,'headAndHandsChangedPixels':0,'bottomAndShoesChangedPixels':0,'newOpaqueSourceBodyHoles':0,'scope':'Actual source bytes and geometry unchanged. New artwork is cloth only. Effective original head/hand protection and all lower garments remain exact. Nine forward poses have explicit reviewed native near-arm contours and partial visible far-region source restoration proof. Coarse nearest-anchor far labels misclassify some near shoulder and neck pixels, and are retained as diagnostic counts. Remaining non-source pixels in those labels were already clothed in the baseline; no previously visible opaque far-hint pixel gains new occlusion. This is not a claim that every hidden limb can be reconstructed or every far-hint label is anatomically correct.'}
(O/'source-integrity.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({'changed':18,'unchanged':84,'newBodyHoles':0,'newVisibleOpaqueFarHintOcclusion':0}))
