#!/usr/bin/env python3
"""Read frozen male-day ZIPs independently and check their retained contracts."""
from pathlib import Path
import hashlib,io,json,zipfile
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
DOCS=ROOT/'docs/kling-atelier-24/male-day'
sha=lambda b:hashlib.sha256(b).hexdigest()
def read(p):
 with zipfile.ZipFile(p)as z:
  assert z.testzip()is None
  files={n:z.read(n)for n in z.namelist()}
 return files,json.loads(files['manifest.json'])
def image(data):return np.asarray(Image.open(io.BytesIO(data)).convert('RGBA'))
def main():
 release=json.loads((DOCS/'release.json').read_text());assert len(release['items'])==6
 rows=[]
 for item in release['items']:
  path=ROOT/item['file'];assert sha(path.read_bytes())==item['sha256']
  before,bm=read(ROOT/item['sourceTemplate']);after,am=read(path)
  assert set(before)==set(after);assert set(bm)==set(am)
  assert am['id']==item['id']and am['name']==item['name']
  for key in set(bm)-{'id','name','provenance'}:assert bm[key]==am[key],(item['id'],key)
  assert len(am['frames'])==88
  assert [f['frameId']for f in am['frames']]==[f['frameId']for f in item['frames']]
  pages=[];masks=[];changed=0
  for page in am['pages']:
   assert before[page['maskFile']]==after[page['maskFile']]
   old=image(before[page['file']]);new=image(after[page['file']]);own=image(after[page['maskFile']])[:,:,3]>0
   assert new.shape==old.shape;assert np.array_equal(old[:,:,3],new[:,:,3]);assert np.array_equal(old[~own],new[~own]);assert not new[~own].any()
   pages.append(new);masks.append(own);changed+=int(np.any(old!=new,axis=2).sum())
  for frame,authored in zip(am['frames'],item['frames']):
   rect=frame['rect'];off=frame['offset'];crop=np.s_[rect['y']:rect['y']+rect['height'],rect['x']:rect['x']+rect['width']]
   dest=np.s_[off['y']:off['y']+rect['height'],off['x']:off['x']+rect['width']]
   rgba=np.zeros((am['frameHeight'],am['frameWidth'],4),np.uint8);own=np.zeros(rgba.shape[:2],bool)
   rgba[dest]=pages[frame['page']][crop];own[dest]=masks[frame['page']][crop]
   assert sha(rgba.tobytes())==authored['rgbaSha256'];assert sha(own.tobytes())==authored['ownershipSha256']
  rows.append({'id':item['id'],'file':item['file'],'sha256':item['sha256'],'frames':88,'decodedAtlasExactToAuthorship':True,'atlasAlphaExact':True,'ownershipPngBytesExact':True,'allOtherManifestMetadataExact':True,'changedClothRgbPixels':changed})
  print(item['id'],'88 native poses exact to authorship',flush=True)
 report={'version':1,'passed':True,'verifierSha256':sha(Path(__file__).read_bytes()),'releaseSha256':sha((DOCS/'release.json').read_bytes()),'items':rows,'nativeFrames':528,'scope':'Independent ZIP/Pillow atlas contract check; actual runtime/browser/export acceptance is separate.'}
 (DOCS/'archive-checks.json').write_text(json.dumps(report,indent=2)+'\n')
if __name__=='__main__':main()
