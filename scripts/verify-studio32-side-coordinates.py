#!/usr/bin/env python3
"""Recompute the three coordinate banks' pixels from their frozen source cuts.

The pants retain every original mask/alpha pixel. Shoes explicitly restore
pixels inside the current hand protection instead of inheriting the older mask.
This separately records that exception to the archive's generic recolor note.
"""
import importlib.util,json
from pathlib import Path
import numpy as np
spec=importlib.util.spec_from_file_location('studio_side',Path(__file__).with_name('build-studio32-side.py'))
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
ctx=b.load_context('male',registration_path=b.ROOT/'artwork/kling-side-expansion/templates/male.registration.json')
catalog=json.loads((b.ROOT/'docs/kling-wardrobe/catalog.json').read_text());entry=next(c for c in catalog['characters']if c['key']=='male')
original={i['id']:b.ROOT/i['url'].lstrip('/')for i in entry['items']}
def reference(bank):
    rgba,own=bank.frame(0);active=own&(rgba[:,:,3]>240)&(rgba[:,:,:3].mean(axis=2)>35)
    return np.median(rgba[active,:3],axis=0)
# Original banks have a different native size, so their reference statistic is
# read through their own atlas rectangles without changing any side geometry.
def original_median(path):
    import zipfile,io
    from PIL import Image
    with zipfile.ZipFile(path)as z:
        m=json.loads(z.read('manifest.json'));f=next(f for f in m['frames']if f['frameId']==0);p=m['pages'][f['page']];r=f['rect'];sl=np.s_[r['y']:r['y']+r['height'],r['x']:r['x']+r['width']]
        rgba=np.array(Image.open(io.BytesIO(z.read(p['file']))).convert('RGBA'))[sl];own=np.array(Image.open(io.BytesIO(z.read(p['maskFile']))).convert('RGBA'))[sl][:,:,3]>0
        active=own&(rgba[:,:,3]>240)&(rgba[:,:,:3].mean(axis=2)>35)
        return np.median(rgba[active,:3],axis=0)
rows=[]
for old,new,slot,path in [('navy-suit-trousers-v1','navy-trousers','bottom','docs/kling-side-expansion/assets/male-trousers.garment.zip'),('ochre-chinos-v1','ochre-trousers','bottom','docs/kling-side-expansion/assets/male-trousers.garment.zip'),('brown-shoes','brown-shoes','shoes','docs/kling-side-workspace/assets/male-shoes.garment.zip')]:
    base=b.Bank(b.ROOT/path);actual=b.Bank(b.OUT/f'assets/male/studio32-side-{new}-v1.zip');factor=original_median(original[old])/np.maximum(1,reference(base));removed=[]
    for fid in sorted(ctx.frames):
        rgba,own=base.frame(fid);prior=own.copy()
        if slot=='shoes':own=own&~ctx.protected_mask(fid);rgba[~own]=0
        active=own&(rgba[:,:,3]>0);rgba[active,:3]=np.rint(np.clip(rgba[active,:3]*factor,0,255)).astype(np.uint8)
        expected,mask=actual.frame(fid);assert np.array_equal(mask,own),(new,fid,'ownership');assert np.array_equal(expected,rgba),(new,fid,'RGBA')
        if (prior&~own).any():removed.append({'frameId':fid,'protectedPixelsRestored':int((prior&~own).sum())})
    rows.append({'id':actual.manifest['id'],'sha256':b.sha(actual.path.read_bytes()),'sourceCutSha256':b.sha(base.path.read_bytes()),'referenceSha256':b.sha(original[old].read_bytes()),'framesVerified':len(ctx.frames),'ownedPixelsAndRgbaRecomputedExact':True,'sourceProtectionCorrections':removed})
b.write_json(b.OUT/'coordinates/reproduction.json',{'passed':True,'producerSha256':b.sha(Path(__file__).read_bytes()),'rows':rows,'note':'This recomputes exact packed pixels with the final protection rule. Earlier coordinate audit generator hashes record the revision that first produced each file; they are not overwritten. Shoe protection narrowing is an explicit exception to the generic unchanged ownership recolor note.'})
print(json.dumps({'banks':3,'frames':sum(r['framesVerified']for r in rows),'protectedShoePixelsRestored':sum(f['protectedPixelsRestored']for r in rows for f in r['sourceProtectionCorrections'])}))
