#!/usr/bin/env python3
"""Independent native bank comparison for V8→existingV9 core recommendations."""
from pathlib import Path
import json,sys
import numpy as np
from importlib.machinery import SourceFileLoader
from kling_wardrobe_common import protected_mask,sha
R=Path(__file__).resolve().parents[1];m=SourceFileLoader('finish',str(R/'scripts/finish-female-neckline-coverage.py')).load_module();rp=R/'docs/kling-wardrobe/registration/female.json';regs={r['frameId']:r for r in json.loads(rp.read_text())['frames']};items=[]
for prefix in ['coral-daydress','ivory-wedding-dress']:
 paths=[R/f'docs/kling-wardrobe/garments/female/{prefix}-v{i}.zip' for i in [8,9]];banks=[m.read_bank(p.read_bytes()) for p in paths];assert set(banks[0][1])==set(banks[1][1]);changed=[]
 for fid in sorted(banks[0][1]):
  a,owna=banks[0][1][fid];b,ownb=banks[1][1][fid];assert np.array_equal(owna,ownb);assert np.array_equal(a[:,:,3],b[:,:,3]);diff=np.any(a!=b,axis=2);assert not (diff&protected_mask(regs[fid])).any();assert not (diff&~owna).any()
  if diff.any():changed.append({'frameId':fid,'pixels':int(diff.sum())})
 assert [f['frameId'] for f in changed]==[55,63]
 for k in ['sourceSha256','registrationSha256','frameWidth','frameHeight','characterId','slot','necklinePermissionProfile']:
  assert banks[0][0].get(k)==banks[1][0].get(k),(prefix,k)
 items.append({'id':prefix+'-v9','oldId':prefix+'-v8','inputSha256':[sha(p.read_bytes())for p in paths],'frames':len(banks[0][1]),'changedFrames':changed,'allOwnershipExact':True,'allAlphaExact':True,'headHandsProtectedPixelsExact':True,'outsideOwnedClothingExact':True,'sourceAndRegistrationBindingExact':True,'necklinePermissionsUnchanged':True})
report={'format':'gathria-female-core-existing-v9-integrity','version':1,'registrationSha256':sha(rp.read_bytes()),'newArtworkGenerated':False,'items':items}
p=R/'docs/core-look-release/female/integrity.json';p.write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(items))
