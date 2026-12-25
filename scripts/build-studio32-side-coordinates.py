#!/usr/bin/env python3
"""Match the existing navy/ochre trouser and brown-shoe palettes in side view."""
import importlib.util,io,json,zipfile
from pathlib import Path
import numpy as np
from PIL import Image
spec=importlib.util.spec_from_file_location('sidebuilder',Path(__file__).with_name('build-studio32-side.py'))
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
ctx=b.load_context('male',registration_path=b.ROOT/'artwork/kling-side-expansion/templates/male.registration.json')
catalog=json.loads((b.ROOT/'docs/kling-wardrobe/catalog.json').read_text())
entry=next(c for c in catalog['characters']if c['key']=='male');original={i['id']:b.ROOT/i['url'].lstrip('/')for i in entry['items']}

def reference_color(path):
    with zipfile.ZipFile(path) as z:
        m=json.loads(z.read('manifest.json'));f=next(f for f in m['frames'] if f['frameId']==0);p=m['pages'][f['page']];r=f['rect'];sl=np.s_[r['y']:r['y']+r['height'],r['x']:r['x']+r['width']]
        a=np.array(Image.open(io.BytesIO(z.read(p['file']))).convert('RGBA'))[sl];mask=np.array(Image.open(io.BytesIO(z.read(p['maskFile']))).convert('RGBA'))[sl][:,:,3]>0
        active=mask&(a[:,:,3]>240)&(a[:,:,:3].mean(axis=2)>35)
        return np.median(a[active,:3],axis=0)
results=[]
for original_id,new_id,slot,base_path in [
    ('navy-suit-trousers-v1','studio32-side-navy-trousers-v1','bottom','docs/kling-side-expansion/assets/male-trousers.garment.zip'),
    ('ochre-chinos-v1','studio32-side-ochre-trousers-v1','bottom','docs/kling-side-expansion/assets/male-trousers.garment.zip'),
    ('brown-shoes','studio32-side-brown-shoes-v1','shoes','docs/kling-side-workspace/assets/male-shoes.garment.zip')]:
    out=b.OUT/'assets/male'/f'{new_id}.zip'
    if out.exists():
        previous=json.loads((b.OUT/'coordinates'/f'{new_id}.json').read_text());assert previous['sha256']==b.sha(out.read_bytes());results.append({k:previous[k]for k in ['id','file','sha256','bytes']});continue
    base=b.Bank(b.ROOT/base_path);reference=original[original_id];target=reference_color(reference);old=reference_color(base.path);factor=target/np.maximum(1,old)
    frames={};ownership={};reviews=base.manifest.get('handProtectionReviews',[])
    for fid in sorted(ctx.frames):
        a,own=base.frame(fid)
        if slot=='shoes':
            own=own & ~ctx.protected_mask(fid);a[~own]=0
        active=own&(a[:,:,3]>0);after=a.copy();after[active,:3]=np.rint(np.clip(a[active,:3]*factor,0,255)).astype(np.uint8)
        assert np.array_equal(after[:,:,3],a[:,:,3]) and np.array_equal(after[~own],a[~own])
        assert not (own&b.reviewed_protection(ctx,fid,reviews)).any(),(new_id,fid)
        frames[fid]=after;ownership[fid]=own
    out=b.OUT/'assets/male'/f'{new_id}.zip';assert not out.exists(),out
    audit=b.pack_reviewed(ctx,reviews,new_id,new_id.replace('studio32-side-',''),'bottom'if slot=='bottom'else'shoes',frames,out,f'Palette match to approved original-view {original_id} SHA256 {b.sha(reference.read_bytes())}; unchanged side cut {base_path} SHA256 {b.sha(base.path.read_bytes())}. Fixed RGB ratios measured from their owned frame0 cloth. Side garment alpha, ownership, native source and all motion remain unchanged.',ownership,painting_mode='patch')
    audit.update(file=str(out.relative_to(b.ROOT)),referenceFile=str(reference.relative_to(b.ROOT)),targetMedian=target.tolist(),baselineMedian=old.tolist(),generatorSha256=b.sha(Path(__file__).read_bytes()))
    b.write_json(b.OUT/'coordinates'/f'{new_id}.json',audit);results.append({k:audit[k]for k in ['id','file','sha256','bytes']})
    print(json.dumps(results[-1]),flush=True)
b.write_json(b.OUT/'coordinates/summary.json',{'items':results})
