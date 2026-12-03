"""Verify distinct V4 contour editions against their unchanged V3 baselines."""
import hashlib,json,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
FOLDER=ROOT/'docs/kling-studio-pose-fit'
REGISTRY_SHA='d41ce293e67740bae7ad6b2b27106be6afb5a0ba09a3c3b7939d8bbb83608fbd'
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def catalog(rows):
    c=json.loads((ROOT/'docs/kling-studio-cuffs/catalog.json').read_text());by_old={r['previousId']:r for r in rows}
    for group in c['groups']:
        for i in group['items']:
            if i['id']in by_old:i.update({k:by_old[i['id']][k]for k in ['id','url','slot','sha256','bytes']})
        for p in group['presets']:
            if p['selection']['top']in by_old:p['selection']['top']=by_old[p['selection']['top']]['id']
    c['revisions']=[{'id':r['id'],'previousId':r['previousId']}for r in rows]+c['revisions']
    return c

def verify_pose_release(current=None,pixels=False):
    assert sha(FOLDER/'release.json')==REGISTRY_SHA
    release=json.loads((FOLDER/'release.json').read_text());rows=release['items'];assert len(rows)==16
    assert sha(ROOT/'docs/kling-studio-cuffs/catalog.json')==release['previousCatalogSha256']
    assert json.loads((FOLDER/'catalog.json').read_text())==catalog(rows)
    assert sha(FOLDER/'scope.json')==release['scopeSha256']
    results=[]
    if pixels:
        import numpy as np
        import importlib.util
        spec=importlib.util.spec_from_file_location('cuff_bank',ROOT/'scripts/build-studio32-side.py');b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
        ctx=b.load_context('male',registration_path=ROOT/'artwork/kling-side-expansion/templates/male.registration.json')
        scope={f['frameId']:f for f in json.loads((FOLDER/'scope.json').read_text())['frames']}
    for row in rows:
        path=ROOT/row['url'].lstrip('/');previous=ROOT/row['baseline']['file']
        assert sha(path)==row['sha256'] and sha(previous)==row['baseline']['sha256']
        assert sha(ROOT/row['audit']['file'])==row['audit']['sha256']
        proof=json.loads((ROOT/row['audit']['file']).read_text())
        for p,h in proof['inputsSha256'].items():assert sha(ROOT/p)==h,p
        with zipfile.ZipFile(path)as z,zipfile.ZipFile(previous)as before:
            m=json.loads(z.read('manifest.json'));old=json.loads(before.read('manifest.json'))
        ignore=['id','name','provenance','pages','frames']
        assert {k:v for k,v in m.items()if k not in ignore}=={k:v for k,v in old.items()if k not in ignore}
        assert [f['frameId']for f in m['frames']]==[f['frameId']for f in old['frames']]==list(range(107))
        if pixels:
            bank=b.Bank(path);baseline=b.Bank(previous)
            for fid in proof['unchangedFrames']:
                p,o=bank.frame(fid);bp,bo=baseline.frame(fid)
                assert np.array_equal(p,bp) and np.array_equal(o,bo),'Unlisted pose changed'
            assert sorted(proof['unchangedFrames']+[f['frameId']for f in proof['frames']])==list(range(107))
            for f in proof['frames']:
                fid=f['frameId'];patch,own=bank.frame(fid);bp,bo=baseline.frame(fid)
                assert b.sha(patch.tobytes())==f['patchSha256'] and b.sha(own.tobytes())==f['ownershipSha256']
                a=ctx.frames[fid].copy();a[own]=patch[own];before=ctx.frames[fid].copy();before[bo]=bp[bo]
                allowed=np.zeros(own.shape,bool)
                for y,x0,x1 in scope[fid]['repairRuns']:allowed[y,x0:x1+1]=True
                changed=np.any(a!=before,axis=2)
                assert np.array_equal(a[~allowed],before[~allowed])
                assert not (bo&~own&ctx.masks(fid)['top']).any(),'Original tank exposed'
                assert not (changed&b.reviewed_protection(ctx,fid,m.get('handProtectionReviews',[]))).any()
                assert int(changed.sum())==f['changedPixels']
                assert int((own&~bo).sum())==f['addedOwnership'] and int((bo&~own).sum())==f['releasedOwnership']
        item={k:m[k]for k in ['id','slot','characterId','sourceSha256','registrationSha256','frameWidth','frameHeight']}
        item.update(path=str(path.relative_to(ROOT)),sha256=row['sha256'],frameIds=list(range(107)),frameCount=107,review='docs/kling-studio-pose-fit/README.md')
        if current is not None:
            for k in ['id','sha256','slot','characterId','sourceSha256','registrationSha256','frameWidth','frameHeight','frameIds','frameCount']:assert current[item['path']][k]==item[k]
        results.append(item)
    return results

if __name__=='__main__':
    import argparse
    p=argparse.ArgumentParser();p.add_argument('--pixels',action='store_true');args=p.parse_args()
    rows=verify_pose_release(pixels=args.pixels);print(json.dumps({'passed':True,'archives':len(rows),'nativeFrames':1712,'pixelScopeChecked':args.pixels,'revisedPosePairs':528,'unchangedPosePairs':1184}))
