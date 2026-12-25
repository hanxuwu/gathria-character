#!/usr/bin/env python3
"""Fit six original Atelier24 female cloth designs using the frozen capsule sampler.

Donor polygons only select real generated cloth. The baseline owns every pixel,
alpha, source pose, atlas rectangle and collar permission; this script changes
owned RGB and identity/provenance only. Existing files are never overwritten.
"""
import argparse
import importlib.util
import io
import json
from pathlib import Path
import zipfile
import numpy as np
from PIL import Image
from kling_wardrobe_common import ROOT, load_source, sha, json_bytes, png_bytes

COMMON = ROOT / 'scripts/capsule24-female-common.py'
SPEC = importlib.util.spec_from_file_location('atelier24_evening_frozen_fitter', COMMON)
fitter = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(fitter)
DEFAULT_DEFINITIONS = ROOT / 'artwork/kling-atelier-24/female-evening/donors.json'
DEFAULT_OUT = ROOT / 'docs/kling-atelier-24/female-evening'
DEFAULT_ASSETS = ROOT / 'docs/kling-atelier-24/assets/female-evening'
PROTOTYPE_ROOT = Path('/tmp/atelier24-female-evening/prototype')
REGISTRATION = ROOT / 'docs/kling-wardrobe/registration/female.json'
NATIVE_REVIEW = (0, 55, 58, 86, 90, 102, 109)


def display(path):
    return str(path.relative_to(ROOT)) if path.is_relative_to(ROOT) else str(path)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--definitions', type=Path, default=DEFAULT_DEFINITIONS)
    p.add_argument('--output', type=Path)
    p.add_argument('--assets', type=Path, default=DEFAULT_ASSETS)
    p.add_argument('--prototype', action='store_true')
    p.add_argument('--approved', type=Path, default=DEFAULT_OUT / 'approved')
    p.add_argument('--item')
    args = p.parse_args()
    definitions = args.definitions.resolve()
    spec = json.loads(definitions.read_text())
    source_dir = definitions.parent
    out = (args.output or (PROTOTYPE_ROOT if args.prototype else DEFAULT_OUT)).resolve()
    assets = args.assets.resolve()
    baseline = ROOT / spec['sourceTemplate']
    fitter.SPEC, fitter.SOURCE = spec, source_dir
    out.mkdir(parents=True, exist_ok=True)
    assets.mkdir(parents=True, exist_ok=True)
    source, _, _, frames = load_source('female')
    registration = REGISTRATION.read_bytes()
    records = {r['frameId']: r for r in json.loads(registration)['frames']}
    with zipfile.ZipFile(baseline) as z:
        assert z.testzip() is None
        original_files = {n: z.read(n) for n in z.namelist()}
    manifest = json.loads(original_files['manifest.json'])
    assert sha(source) == manifest['sourceSha256']
    assert sha(registration) == manifest['registrationSha256']
    assert set(records) == {f['frameId'] for f in manifest['frames']} == set(frames)
    source_sha, base_sha = sha(source), sha(baseline.read_bytes())
    generator_sha, fitter_sha = sha(Path(__file__).read_bytes()), sha(COMMON.read_bytes())
    assert fitter_sha == '64a7386291f93b2a35851b19a72700b15c6ac5022afa17725b298020b1becb95'
    report = {'format': 'gathria-atelier24-female-evening-cloth', 'version': 1,
              'sourceSha256': source_sha, 'sourceTemplate': display(baseline),
              'sourceTemplateSha256': base_sha, 'definitions': display(definitions),
              'definitionsSha256': sha(definitions.read_bytes()),
              'registrationSha256': sha(registration), 'generatorSha256': generator_sha,
              'fitter': display(COMMON), 'fitterSha256': fitter_sha,
              'prototype': args.prototype, 'necklinePermissionProfile': manifest.get('necklinePermissionProfile')}
    selected = [args.item] if args.item else list(spec['items'])
    assert all(i in spec['items'] for i in selected)
    release_path = out / 'release.json'
    release = json.loads(release_path.read_text()) if release_path.exists() else {'version': 1, 'group': 'female-evening', 'character': 'female', 'items': []}
    with zipfile.ZipFile(ROOT / 'docs/kling-wardrobe/templates/female.wardrobe-template.zip') as template:
        assert template.read('registration.json') == registration
        for item in selected:
            d = spec['items'][item]
            assert item.startswith('atelier24-') and item.endswith('-v1')
            donor = source_dir / d['image']
            target = assets / f'{item}.zip'
            if not args.prototype:
                assert not target.exists(), f'Refuse overwrite: {target}'
                approved = json.loads((args.approved / f'prototype-{item}-audit.json').read_text())
                for key in ['sourceSha256', 'sourceTemplateSha256', 'definitionsSha256', 'registrationSha256', 'generatorSha256', 'fitterSha256']:
                    assert approved[key] == report[key], (item, key, 'approved input changed')
            fitter.texture.cache_clear()
            _, skirt_inside = fitter.texture(item, 'skirt')
            first_cloth_row = int(np.where(skirt_inside)[0].min())
            skirt_start = float(d['waist'][2] + d.get('skirtTopInset', 2))
            assert skirt_start >= first_cloth_row + 1, (item, 'Skirt start must be inside eroded cloth, not padding', skirt_start, first_cloth_row)
            pages = [np.asarray(Image.open(io.BytesIO(original_files[v['file']])).convert('RGBA')).copy() for v in manifest['pages']]
            masks = [np.asarray(Image.open(io.BytesIO(original_files[v['maskFile']])).convert('RGBA'))[:, :, 3] > 0 for v in manifest['pages']]
            audit, images = [], []
            for entry in manifest['frames']:
                fid, page = entry['frameId'], entry['page']
                if args.prototype and fid not in fitter.KEYS:
                    continue
                r, o = entry['rect'], entry['offset']
                crop = np.s_[r['y']:r['y']+r['height'], r['x']:r['x']+r['width']]
                dest = np.s_[o['y']:o['y']+r['height'], o['x']:o['x']+r['width']]
                base = np.zeros((1056,704,4), np.uint8)
                own = np.zeros((1056,704), bool)
                base[dest], own[dest] = pages[page][crop], masks[page][crop]
                tank, shorts = [np.asarray(Image.open(io.BytesIO(template.read(f'masks/{fid:03}/{n}.png')))) > 0 for n in ['tank','shorts']]
                patch, controls = fitter.paint_frame(item, frames[fid], base, own, records[fid]['points'], tank, shorts)
                pages[page][crop] = patch[dest]
                changed = np.any(patch != base, axis=2)
                assert not (changed & ~own).any()
                assert np.array_equal(patch[:,:,3],base[:,:,3])
                composed = frames[fid].copy()
                composed[own] = patch[own]
                assert np.array_equal(composed[~own],frames[fid][~own])
                audit.append({'frameId':fid,'changedOwnedRgbPixels':int(changed.sum()),
                              'alphaChanges':0,'ownershipChanges':0,'sourceOutsideOwnershipChanges':0,
                              'rgbaSha256':sha(patch.tobytes()),'composedSha256':sha(composed.tobytes()),
                              'ownershipSha256':sha(own.tobytes()),'paintControls':controls})
                if fid in fitter.KEYS:
                    images.append((fid,composed))
                    if args.prototype or fid in NATIVE_REVIEW:
                        Image.fromarray(composed).save(out/f'{item}-{fid:03}-offline.png')
            fitter.contact(images,out/f'{item}-contact.png')
            result={'id':item,'name':d['name'],'cnName':d['cnName'],
                    'donor':{'file':display(donor),'sha256':sha(donor.read_bytes())},'frames':audit}
            if not args.prototype:
                assert len(audit)==96
                actual={f['frameId']:f for f in audit}
                for f in approved['items'][0]['frames']:
                    assert actual[f['frameId']]==f,(item,f['frameId'],'prototype/full mismatch')
                files=original_files.copy()
                for index,page in enumerate(manifest['pages']):
                    files[page['file']]=png_bytes(pages[index])
                    assert files[page['maskFile']]==original_files[page['maskFile']]
                updated=json.loads(original_files['manifest.json'])
                updated.update(id=item,name=d['name'])
                updated['provenance']=(
                    f'New OpenAI generated Atelier24 clothing donor {display(donor)} SHA256 {result["donor"]["sha256"]}; '
                    f'explicit cloth traces and sampling {display(definitions)} SHA256 {report["definitionsSha256"]}. '
                    f'RGB-only derivative of immutable reviewed bank {display(baseline)} SHA256 {base_sha}. '
                    f'Generator scripts/atelier24-female-evening-build.py SHA256 {generator_sha}; frozen fitter {display(COMMON)} SHA256 {fitter_sha}. '
                    'Generated faces, bodies, arms, hands, shoes and background are discarded. Every ownership mask PNG, alpha byte, source binding, pose, atlas geometry and collar permission remains exact. '
                    'Adjacent painted cloth completes hidden donor material, including reflected safe cloth rows; this is authored completion, not extracted hidden video layers. '
                    'New cloth construction and motifs on the reviewed sleeveless A-line cut; no new silhouette or cloth physics.')
                files['manifest.json']=json_bytes(updated)
                with zipfile.ZipFile(target,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
                    for name,value in sorted(files.items()):
                        info=zipfile.ZipInfo(name,(1980,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;z.writestr(info,value)
                with zipfile.ZipFile(target) as z:
                    assert z.testzip() is None
                    final=json.loads(z.read('manifest.json'))
                    for k in manifest:
                        if k not in ['id','name','provenance']:assert final[k]==manifest[k],(item,k)
                    for page in manifest['pages']:
                        before=np.asarray(Image.open(io.BytesIO(original_files[page['file']])).convert('RGBA'))
                        after=np.asarray(Image.open(io.BytesIO(z.read(page['file']))).convert('RGBA'))
                        assert np.array_equal(before[:,:,3],after[:,:,3])
                        assert z.read(page['maskFile'])==original_files[page['maskFile']]
                result.update(file=display(target),sha256=sha(target.read_bytes()),bytes=target.stat().st_size)
                preset={'id':d['presetId'],'name':'新衣橱 · '+d['cnName'],
                        'selection':{'top':None,'bottom':None,'fullBody':item,'shoes':d.get('shoes')}}
                assert preset['id'].startswith('atelier24-')
                row={k:result[k] for k in ['id','name','cnName','file','sha256','bytes','donor']}
                row.update(sourceTemplate=display(baseline),sourceTemplateSha256=base_sha,preset=preset,
                           review='docs/kling-atelier-24/female-evening/README.md',nativeFrames=96,ownershipAndAlphaExact=True,
                           necklinePermissionProfile=manifest.get('necklinePermissionProfile'),
                           nativeChecks={'frames':96,'approvedPrototypePosesExact':16,'alphaChanges':0,'ownershipChanges':0,
                                         'sourceOutsideOwnershipChanges':0,'generatorSha256':generator_sha,'fitterSha256':fitter_sha,
                                         'definitionsSha256':report['definitionsSha256']})
                release['items']=[old for old in release['items'] if old['id']!=item]+[row]
                release_path.write_text(json.dumps(release,indent=2,ensure_ascii=False)+'\n')
            kind='prototype' if args.prototype else 'asset'
            (out/f'{kind}-{item}-audit.json').write_text(json.dumps({**report,'items':[result]},indent=2,ensure_ascii=False)+'\n')
            print(json.dumps({'item':item,'poses':len(audit),'prototype':args.prototype,'bytes':result.get('bytes')}),flush=True)
    assert sha(baseline.read_bytes())==base_sha
    assert sha((ROOT/'docs/kling-motion/exports/female.character.zip').read_bytes())==source_sha
    assert sha(COMMON.read_bytes())==fitter_sha


if __name__=='__main__':
    main()
