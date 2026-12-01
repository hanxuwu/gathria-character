#!/usr/bin/env python3
"""Check real compositor PNGs against source protection and authored-only coverage."""
from pathlib import Path
from hashlib import sha256
import json
import numpy as np
from PIL import Image
from kling_wardrobe_common import load_source,protected_mask
R=Path(__file__).resolve().parents[1];A=R/'artwork/core-look-followup/neckline';O=R/'docs/core-look-followup/neckline';T=Path('/tmp/core-followup-neckline/runtime')
srcbytes,_,_,source=load_source('female');regbytes=(R/'docs/kling-wardrobe/registration/female.json').read_bytes();regs={r['frameId']:r for r in json.loads(regbytes)['frames']}
study=json.loads((A/'raised-collar-study.json').read_text());profile=json.loads((A/'female-core-collar-occlusion-v1.json').read_text());v2=next(p for p in json.loads((R/'artwork/wardrobe-finish/female/neckline-profiles-v2.json').read_text())['profiles']if p['id']=='female-neckline-cloth-v2')
assert sha256(srcbytes).hexdigest()==study['sourceSha256'];assert sha256(regbytes).hexdigest()==study['registrationSha256']
def raster(rows):
 a=np.zeros((1056,704),bool)
 for r in rows:a[r['y'],r['x0']:r['x1']+1]=True
 return a
old={f['frameId']:raster(f['runs'])for f in v2['frames']};new={f['frameId']:raster(f['authoredOcclusionRuns'])for f in profile['frames']};items=[]
for item in study['items']:
 rows=[]
 for row in item['frames']:
  fid=row['frameId'];before=np.asarray(Image.open(T/f'{item["look"]}-{fid}-before.png').convert('RGBA'));after=np.asarray(Image.open(T/f'{item["look"]}-{fid}-after.png').convert('RGBA'))
  head=protected_mask({'protected':[p for p in regs[fid]['protected']if p['label']=='head']});hands=protected_mask({'protected':[p for p in regs[fid]['protected']if p['label']!='head']})
  retained=head&~old.get(fid,np.zeros(head.shape,bool))&~new[fid]
  assert np.array_equal(after[retained],source[fid][retained]);assert np.array_equal(before[hands],after[hands]);assert np.array_equal(before[:,:,3],after[:,:,3]);assert np.array_equal(after[new[fid],3],source[fid][new[fid],3]);assert np.all(after[new[fid],3]>0)
  assert sha256(after.tobytes()).hexdigest()==row['afterRgbaSha256'];assert sha256(source[fid].tobytes()).hexdigest()==row['sourceRgbaSha256']
  rows.append({'frameId':fid,'sourceRgbaSha256':row['sourceRgbaSha256'],'actualRgbaSha256':row['afterRgbaSha256'],'retainedHeadPixelsCompared':int(retained.sum()),'retainedHeadSourceExact':True,'allHandRegionsUnchangedFromBaseline':True,'wholeFrameAlphaUnchangedFromBaseline':True,'newCoverageAlphaSourceExactNonzero':True})
 items.append({'look':item['look'],'frames':rows})
report={'format':'gathria-raised-collar-source-integrity','version':1,'passed':True,'sourceSha256':study['sourceSha256'],'registrationSha256':study['registrationSha256'],'profileSha256':sha256((A/'female-core-collar-occlusion-v1.json').read_bytes()).hexdigest(),'meaning':'All head-protected pixels other than inherited immutable V2 cloth and the separate authored collar coverage match exact source RGBA. Every original hand-region pixel and whole-frame alpha matches the preexisting garment composition. Newly covered collar pixels retain exact nonzero source alpha. This does not mislabel the newly occluded lower neck as unchanged source-visible skin.','items':items}
(O/'source-integrity.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({'passed':True,'actualFrames':sum(len(i['frames'])for i in items)}))
