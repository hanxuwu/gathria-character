#!/usr/bin/env python3
"""Audit frozen Studio32 female-day archives and their approved native previews."""
import argparse
import io
import json
from pathlib import Path
import zipfile
import numpy as np
from PIL import Image
from kling_wardrobe_common import ROOT, load_source, sha

OUT = ROOT / 'docs/kling-studio-32/female-day'

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--prototype-root', type=Path, default=Path('/tmp/studio32-female-day/prototype-v1'))
    a = p.parse_args()
    release = json.loads((OUT / 'release.json').read_text())
    assert release['group'] == 'female-day' and len(release['items']) == 8
    assert len({r['id'] for r in release['items']}) == 8
    source, _, _, source_frames = load_source('female')
    results=[]
    for row in release['items']:
        item = row['id']
        audit = json.loads((OUT / f'asset-{item}-audit.json').read_text())
        approved = json.loads((OUT / 'approved' / f'prototype-{item}-audit.json').read_text())
        for key in ['sourceSha256','sourceTemplateSha256','definitionsSha256','registrationSha256','generatorSha256','fitterSha256']:
            assert audit[key] == approved[key], (item,key)
        actual_frames = {f['frameId']:f for f in audit['items'][0]['frames']}
        assert len(actual_frames) == 96
        for frame in approved['items'][0]['frames']:
            assert actual_frames[frame['frameId']] == frame
        prototype_root = Path('/tmp/studio32-female-day/city-v2b-prototype') if '/city-v2/' in row['file'] else a.prototype_root
        assert sha((ROOT / audit['definitions']).read_bytes()) == audit['definitionsSha256']
        driver = ROOT / ('scripts/studio32-female-day-city-v2-build.py' if '/city-v2/' in row['file'] else 'scripts/studio32-female-day-build.py')
        assert sha(driver.read_bytes()) == audit['generatorSha256']
        for key in ['beforeAsset', 'beforeAssetSha256']:
            if key in audit: assert audit[key] == approved[key]
        for suffix in ['000-offline.png','109-offline.png','contact.png']:
            assert (OUT / f'{item}-{suffix}').read_bytes() == (prototype_root / f'{item}-{suffix}').read_bytes(),(item,suffix)
        path=ROOT/row['file']
        assert sha(path.read_bytes())==row['sha256']
        assert sha((ROOT/row['donor']['file']).read_bytes())==row['donor']['sha256']
        with zipfile.ZipFile(ROOT/row['sourceTemplate']) as bz, zipfile.ZipFile(path) as z:
            assert z.testzip() is None
            base=json.loads(bz.read('manifest.json'));m=json.loads(z.read('manifest.json'))
            assert set(z.namelist())==set(bz.namelist())
            for key in base:
                if key not in ['id','name','provenance']:assert m[key]==base[key],(item,key)
            assert sha(source)==m['sourceSha256']
            pages=[];masks=[]
            for page in m['pages']:
                before=np.asarray(Image.open(io.BytesIO(bz.read(page['file']))).convert('RGBA'))
                after=np.asarray(Image.open(io.BytesIO(z.read(page['file']))).convert('RGBA'))
                assert np.array_equal(before[:,:,3],after[:,:,3]),item
                assert z.read(page['maskFile'])==bz.read(page['maskFile']),item
                pages.append(after)
                masks.append(np.asarray(Image.open(io.BytesIO(z.read(page['maskFile']))).convert('RGBA'))[:,:,3]>0)
            for frame in m['frames']:
                fid,pi=frame['frameId'],frame['page'];r,o=frame['rect'],frame['offset']
                crop=np.s_[r['y']:r['y']+r['height'],r['x']:r['x']+r['width']]
                dest=np.s_[o['y']:o['y']+r['height'],o['x']:o['x']+r['width']]
                rgba=np.zeros((1056,704,4),np.uint8);own=np.zeros((1056,704),bool)
                rgba[dest]=pages[pi][crop];own[dest]=masks[pi][crop]
                composed=source_frames[fid].copy();composed[own]=rgba[own]
                record=actual_frames[fid]
                assert sha(rgba.tobytes())==record['rgbaSha256'],(item,fid,'atlas RGBA')
                assert sha(own.tobytes())==record['ownershipSha256'],(item,fid,'ownership')
                assert sha(composed.tobytes())==record['composedSha256'],(item,fid,'composed')
                assert all(record[k]==0 for k in ['alphaChanges','ownershipChanges','sourceOutsideOwnershipChanges'])
        results.append({'id':item,'frames':96,'approvedPrototypeFramesExact':16,'nativePngsByteExact':[0,109],
                        'contactByteExact':True,'alphaChanges':0,'ownershipChanges':0,'sourceOutsideOwnershipChanges':0,
                        'archiveSha256':row['sha256']})
        print(item, '96 archive frames exact',flush=True)
    guard_path = OUT / 'city-v2/prior-seven-freeze.json'
    guard = json.loads(guard_path.read_text())
    for record in guard['files']:
        assert sha((ROOT / record['file']).read_bytes()) == record['sha256'], ('Prior frozen file changed', record['file'])
    report={'version':1,'group':'female-day','items':results,'totalNativeFrames':sum(r['frames'] for r in results),
            'approvedPrototypePoses':128,'nativePngsByteExact':16,'contactSheetsByteExact':8,
            'releaseSha256':sha((OUT/'release.json').read_bytes()),
            'priorSevenAndSharedInputFilesByteExact':len(guard['files']), 'priorSevenGuard':'docs/kling-studio-32/female-day/city-v2/prior-seven-freeze.json',
            'cityRevision':'Independent city-v2 driver and donor-space cloth completion; attached main bow/tail retained; second disconnected ribbon removed for all frames',
            'visualReview':'Eight generated cloth designs on unchanged approved A-line cut. Inherited skirt waist platform, deep-crouch compression and source motion blur remain; no new silhouette or cloth physics claimed.'}
    (OUT/'full-native-verification.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')

if __name__=='__main__':main()
