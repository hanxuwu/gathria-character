#!/usr/bin/env python3
"""Check actual compositor output against immutable native anatomy and permissions."""
from pathlib import Path
from hashlib import sha256
import json
import numpy as np
from PIL import Image, ImageDraw
from kling_wardrobe_common import load_source, protected_mask

R=Path(__file__).resolve().parents[1];A=R/'artwork/core-look-continuity/neckline';O=R/'docs/core-look-continuity/neckline';T=Path('/tmp/core-continuity-neckline/runtime')
srcbytes,_,_,source=load_source('female');regbytes=(R/'docs/kling-wardrobe/registration/female.json').read_bytes();regs={r['frameId']:r for r in json.loads(regbytes)['frames']}
study=json.loads((A/'finish.json').read_text());profilebytes=(R/'artwork/core-look-followup/neckline/female-core-collar-occlusion-v1.json').read_bytes();profile=json.loads(profilebytes)
assert study['status']=='PACKAGED_CANDIDATE';assert any(i.get('package')for i in study['items'])
v2=next(p for p in json.loads((R/'artwork/wardrobe-finish/female/neckline-profiles-v2.json').read_text())['profiles']if p['id']=='female-neckline-cloth-v2')
assert sha256(srcbytes).hexdigest()==study['sourceSha256'];assert sha256(regbytes).hexdigest()==study['registrationSha256'];assert sha256(profilebytes).hexdigest()==study['permissionProfileSha256']
def raster(rows):
 a=np.zeros((1056,704),bool)
 for r in rows:a[r['y'],r['x0']:r['x1']+1]=True
 return a
old={f['frameId']:raster(f['runs'])for f in v2['frames']};existing={f['frameId']:raster(f['authoredOcclusionRuns'])for f in profile['frames']};items=[]
for item in study['items']:
 if not item.get('package'):continue
 rows=[]
 for row in item['frames']:
  fid=row['frameId'];before=np.asarray(Image.open(T/f'{item["look"]}-{fid}-before.png').convert('RGBA'));after=np.asarray(Image.open(T/f'{item["look"]}-{fid}-after.png').convert('RGBA'))
  head=protected_mask({'protected':[p for p in regs[fid]['protected']if p['label']=='head']});hands=protected_mask({'protected':[p for p in regs[fid]['protected']if p['label']!='head']});zero=np.zeros(head.shape,bool)
  coverage=existing.get(fid,zero);retained=head&~old.get(fid,zero)&~coverage;added=raster(row['addedSourceClothRuns'])
  assert np.array_equal(after[retained],source[fid][retained]);assert np.array_equal(before[hands],after[hands]);assert np.array_equal(before[:,:,3],after[:,:,3]);assert np.array_equal(after[coverage,3],source[fid][coverage,3]);assert np.all(after[coverage,3]>0)
  assert not added.any();assert not(added&(head|hands)).any();assert np.all(source[fid][added,3]==255)
  rgb=source[fid][:,:,:3].astype(int);assert np.all(rgb[added,0]-rgb[added,1]<29);assert np.all(rgb[added,0]-rgb[added,2]<46);assert np.all(rgb[added,0]>95)
  assert sha256(after.tobytes()).hexdigest()==row['afterRgbaSha256'];assert sha256(before.tobytes()).hexdigest()==row['beforeRgbaSha256'];assert sha256(source[fid].tobytes()).hexdigest()==row['sourceRgbaSha256']
  rows.append({'frameId':fid,'sourceRgbaSha256':row['sourceRgbaSha256'],'actualRgbaSha256':row['afterRgbaSha256'],'retainedHeadPixelsCompared':int(retained.sum()),'retainedHeadSourceExact':True,'allHandRegionsUnchangedFromBaseline':True,'wholeFrameAlphaUnchangedFromBaseline':True,'existingCoverageAlphaSourceExactNonzero':True,'addedOwnershipPixels':int(added.sum()),'ownershipUnchangedFromBaseline':row['ownershipUnchangedFromBaseline'],'ownershipSha256':row['ownershipSha256']})
  if fid in [109,110,111]:
   ny=round(regs[fid]['points']['neck']['y']);box=(310,ny-40,460,ny+95);sheet=Image.new('RGB',(600,161),'#eee9df');draw=ImageDraw.Draw(sheet)
   marked=after.copy();marked[head,:3]=(marked[head,:3].astype(float)*.65+np.array([0,100,255])*.35).astype('uint8');marked[raster(row['changedRuns']),:3]=[255,0,255]
   for col,(label,pixels)in enumerate([('source',source[fid]),('before',before),('after',after),('changed=magenta head=blue',marked)]):
    crop=Image.fromarray(pixels).crop(box);sheet.paste(crop,(col*150,26),crop);draw.text((col*150+3,6),label,fill='black')
   sheet.save(O/'review'/f'{item["look"]}-{fid}-ownership-proof-native.png')
 items.append({'look':item['look'],'frames':rows})
report={'format':'gathria-clothing-side-finish-source-integrity','version':1,'passed':True,'sourceSha256':study['sourceSha256'],'registrationSha256':study['registrationSha256'],'profileSha256':sha256(profilebytes).hexdigest(),'meaning':'Retained protected head pixels equal source RGBA. Original hand regions and whole-frame alpha equal baseline composition. Existing authored collar permissions are immutable. Ownership masks do not expand. Proposed 54 warm mixed antialiased edge pixels were rejected; no new coverage or repainted skin is shipped.','items':items}
(O/'source-integrity.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({'passed':True,'actualFrames':sum(len(i['frames'])for i in items)}))
