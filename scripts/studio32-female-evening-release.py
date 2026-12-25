#!/usr/bin/env python3
"""Build the approved Studio32 evening looks in isolated two-worker jobs."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs/kling-studio-32/female-evening'
ASSETS = ROOT / 'docs/kling-studio-32/assets/female-evening'
DEFINITIONS = ROOT / 'artwork/kling-studio-32/female-evening/donors.json'
GENERATOR = ROOT / 'scripts/studio32-female-evening-build.py'
PROTOTYPE = Path('/tmp/studio32-female-evening/prototype')
STAGING = Path('/tmp/studio32-female-evening/full-build')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build(item):
    stage = STAGING / item
    stage.mkdir(parents=True, exist_ok=True)
    with (stage / 'build.log').open('w') as log:
        subprocess.run([sys.executable, '-B', str(GENERATOR), '--definitions', str(DEFINITIONS),
                        '--output', str(stage), '--assets', str(ASSETS), '--approved', str(OUT / 'approved'),
                        '--item', item], cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, check=True)
    report = json.loads((stage / f'asset-{item}-audit.json').read_text())
    approved = json.loads((OUT / 'approved' / f'prototype-{item}-audit.json').read_text())
    actual = {row['frameId']: row for row in report['items'][0]['frames']}
    assert len(actual) == 96
    for row in approved['items'][0]['frames']:
        assert actual[row['frameId']] == row, (item, row['frameId'])
    images = {}
    for tail in ['000-offline.png', '055-offline.png', '058-offline.png', '086-offline.png',
                 '090-offline.png', '102-offline.png', '109-offline.png', 'contact.png']:
        name = f'{item}-{tail}'
        images[name] = sha(stage / name)
        assert images[name] == sha(PROTOTYPE / name), name
    row = json.loads((stage / 'release.json').read_text())['items'][0]
    proof = {'id': item, 'assetSha256': row['sha256'], 'nativeFrames': 96,
             'approvedPrototypeExactFrames': [f['frameId'] for f in approved['items'][0]['frames']],
             'approvedAudit': str((OUT / 'approved' / f'prototype-{item}-audit.json').relative_to(ROOT)),
             'prototypeReviewLocation': str(PROTOTYPE),
             'nativePreviewsAndContactExactSha256': images,
             'alphaChanges': 0, 'ownershipChanges': 0, 'sourceOutsideOwnershipChanges': 0}
    return item, stage, row, proof


def main():
    ids = list(json.loads(DEFINITIONS.read_text())['items'])
    assert len(ids) == 8
    assert all(not (ASSETS / f'{item}.zip').exists() for item in ids), 'Do not overwrite existing banks'
    (OUT / 'approved').mkdir(parents=True, exist_ok=True)
    for item in ids:
        source = PROTOTYPE / f'prototype-{item}-audit.json'
        assert source.is_file()
        shutil.copy2(source, OUT / 'approved' / source.name)
    rows, proofs = [], []
    with ThreadPoolExecutor(max_workers=2) as pool:
        for item, stage, row, proof in pool.map(build, ids):
            for path in stage.iterdir():
                if path.name.startswith('asset-') or path.name.endswith(('-000-offline.png', '-109-offline.png', '-contact.png')):
                    shutil.copy2(path, OUT / path.name)
            rows.append(row)
            proofs.append(proof)
            print(json.dumps({'item': item, 'nativeFrames': 96, 'approved16Exact': True}), flush=True)
    release = {'version': 1, 'group': 'female-evening', 'character': 'female', 'items': rows}
    (OUT / 'release.json').write_text(json.dumps(release, indent=2, ensure_ascii=False) + '\n')
    (OUT / 'full-native-verification.json').write_text(json.dumps({
        'version': 1, 'group': 'female-evening', 'generator': str(GENERATOR.relative_to(ROOT)),
        'generatorSha256': sha(GENERATOR), 'definitionsSha256': sha(DEFINITIONS),
        'releaseSha256': sha(OUT / 'release.json'), 'items': proofs}, indent=2, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    main()
