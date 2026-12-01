#!/usr/bin/env python3
"""Package independently versioned V10, preserving the reviewed V9 profile."""
from pathlib import Path
import json,zipfile
from importlib.machinery import SourceFileLoader
import numpy as np
from kling_wardrobe_common import save_garment,sha
R=Path(__file__).resolve().parents[1]
m=SourceFileLoader('female_finish_pack',str(R/'scripts/finish-female-neckline-coverage.py')).load_module()
old=R/'docs/kling-wardrobe/garments/female/ivory-wedding-dress-v9.zip';oldhash=sha(old.read_bytes());meta,bank=m.read_bank(old.read_bytes())
C=Path('/tmp/core-look-release/female/waist-v10');A=R/'artwork/core-look-release/female';report=json.loads((A/'waist-v10/review.json').read_text())
ids=[r['frameId'] for r in report['records'] if r['changedPixels']]
assert ids==list(range(99,108))
for fid in ids:
 d=np.load(C/f'{fid}.npz');bank[fid]=(d['patch'],d['ownership'])
out=R/'docs/core-look-release/female/assets/ivory-wedding-dress-v10.zip'
provenance=meta['provenance']+' Core V10 upper-skirt landing contour: source-transparent garment-only cubic Hermite trim in native99-107; thin outline sampled from existing skirt seam. Old body/source/skin/head/hands and all other87 native frames remain exact. No ownership additions, registration edits, timing changes or new permissions. scripts/core-look-female-waist-candidate.py; artwork/core-look-release/female/waist-v10/review.json.'
save_garment('female','ivory-wedding-dress-v10','Ivory reviewed landing waist','fullBody',(R/'docs/kling-wardrobe/registration/female.json').read_bytes(),bank,provenance,output=out,hand_reviews=meta.get('handProtectionReviews'))
with zipfile.ZipFile(out) as z:files={n:z.read(n)for n in z.namelist()}
packed=json.loads(files['manifest.json']);packed['version']=meta['version'];packed['necklinePermissionProfile']=meta['necklinePermissionProfile'];files['manifest.json']=(json.dumps(packed,separators=(',',':'))+'\n').encode()
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6)as z:
 for n,data in sorted(files.items()):
  info=zipfile.ZipInfo(n,(1980,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;z.writestr(info,data)
actualmeta,actual=m.read_bank(out.read_bytes())
assert set(bank)==set(actual)
for fid in bank:
 assert np.array_equal(bank[fid][0],actual[fid][0]),(fid,'rgba')
 assert np.array_equal(bank[fid][1],actual[fid][1]),(fid,'ownership')
assert sha(old.read_bytes())==oldhash
for key in ['sourceSha256','registrationSha256','version','necklinePermissionProfile','frameWidth','frameHeight','slot']:
 assert actualmeta[key]==meta[key],key
result={'id':packed['id'],'name':packed['name'],'slot':packed['slot'],'url':'/'+str(out.relative_to(R)),'sha256':sha(out.read_bytes()),'bytes':out.stat().st_size,'baselineSha256':oldhash,'changedFrameIds':ids,'unchangedFrameCount':len(bank)-len(ids),'decodedFramesVerified':len(actual),'permissionProfile':actualmeta['necklinePermissionProfile'],'sourceAndRegistrationBindingsExact':True,'oldV9BytesExact':True}
(A/'waist-v10/pack.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
report['status']='PACKAGED_REVIEWED_LOCAL_REVISION'
report['package']=result
(A/'waist-v10/review.json').write_text(json.dumps(report,indent=2)+'\n')
