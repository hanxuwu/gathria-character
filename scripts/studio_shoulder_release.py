"""Additive shoulder editions: preserve all released banks and saved projects."""
import hashlib
import json
from pathlib import Path
import zipfile

ROOT=Path(__file__).resolve().parents[1]
FOLDER=ROOT/'docs/kling-studio-shoulders'
REGISTRY_SHA='cd2fa1bf061bf779bd304c2edd9ac973a4d21b4a9b126a7ed50888626a391b85'

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

def current_catalog(rows):
    catalog=json.loads((ROOT/'docs/kling-studio-side/catalog.json').read_text())
    by_old={r['previousId']:r for r in rows}
    for group in catalog['groups']:
        if group['character']!='male':continue
        for item in group['items']:
            if item['id'] in by_old:
                revision=by_old[item['id']]
                item.update({k:revision[k] for k in ['id','url','slot','sha256','bytes']})
        for preset in group['presets']:
            old=preset['selection']['top']
            if old in by_old:preset['selection']['top']=by_old[old]['id']
    catalog['revisions']=[{'id':r['id'],'previousId':r['previousId']}for r in rows]
    return catalog

def verify_shoulder_release(current=None,pixels=False):
    assert sha(FOLDER/'release.json')==REGISTRY_SHA,'Shoulder registry changed'
    release=json.loads((FOLDER/'release.json').read_text());rows=release['items']
    assert len(rows)==16 and len({r['id']for r in rows})==16
    assert sha(ROOT/'docs/kling-studio-side/catalog.json')==release['previousCatalogSha256']
    assert json.loads((FOLDER/'catalog.json').read_text())==current_catalog(rows)
    additions=[]
    if pixels:
        import numpy as np
        from PIL import Image
        import io
    for row in rows:
        path=ROOT/row['url'].lstrip('/');previous=ROOT/row['baseline']['file']
        assert sha(path)==row['sha256'] and path.stat().st_size==row['bytes']
        assert sha(previous)==row['baseline']['sha256']
        assert sha(ROOT/row['audit']['file'])==row['audit']['sha256']
        audit=json.loads((ROOT/row['audit']['file']).read_text())
        for p,h in audit['inputsSha256'].items():assert sha(ROOT/p)==h,p
        with zipfile.ZipFile(path)as new,zipfile.ZipFile(previous)as old:
            m=json.loads(new.read('manifest.json'));b=json.loads(old.read('manifest.json'))
            assert m['id']==row['id'] and b['id']==row['previousId']
            assert {k:v for k,v in m.items()if k not in ['id','name','provenance']}=={k:v for k,v in b.items()if k not in ['id','name','provenance']}
            assert new.namelist()==old.namelist()
            assert len(m['frames'])==len(audit['frames'])==107
            for page in m['pages']:
                assert new.read(page['maskFile'])==old.read(page['maskFile'])
                if pixels:
                    a=np.array(Image.open(io.BytesIO(new.read(page['file']))).convert('RGBA'))
                    before=np.array(Image.open(io.BytesIO(old.read(page['file']))).convert('RGBA'))
                    own=np.array(Image.open(io.BytesIO(old.read(page['maskFile']))).convert('RGBA'))[:,:,3]>0
                    assert np.array_equal(a[:,:,3],before[:,:,3])
                    assert np.array_equal(a[~own],before[~own])
                    for frame,proof in zip(m['frames'],audit['frames']):
                        assert frame['frameId']==proof['frameId']
                        if m['pages'][frame['page']]!=page:continue
                        r,o=frame['rect'],frame['offset'];native=np.zeros((768,512,4),np.uint8)
                        crop=np.s_[r['y']:r['y']+r['height'],r['x']:r['x']+r['width']]
                        native[o['y']:o['y']+r['height'],o['x']:o['x']+r['width']]=a[crop]
                        assert hashlib.sha256(native.tobytes()).hexdigest()==proof['patchSha256']
                        assert int(np.any(a[crop]!=before[crop],axis=2).sum())==proof['changedClothPixels']
            item={k:m[k]for k in ['id','slot','characterId','sourceSha256','registrationSha256','frameWidth','frameHeight']}
        item.update(path=str(path.relative_to(ROOT)),sha256=row['sha256'],bytes=row['bytes'],frameIds=[f['frameId']for f in m['frames']],frameCount=107,review='docs/kling-studio-shoulders/README.md')
        if current is not None:
            for k in ['id','sha256','slot','characterId','sourceSha256','registrationSha256','frameWidth','frameHeight','frameIds','frameCount']:
                assert current[item['path']][k]==item[k],(item['path'],k)
        additions.append(item)
    return additions

if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser();parser.add_argument('--pixels',action='store_true');args=parser.parse_args()
    rows=verify_shoulder_release(pixels=args.pixels)
    print(json.dumps({'passed':True,'archives':len(rows),'nativeFrames':sum(r['frameCount']for r in rows),'pixelScopeChecked':args.pixels}))
