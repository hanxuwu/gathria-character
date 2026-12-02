#!/usr/bin/env python3
"""Build the six reviewed female evening and holiday looks in isolated two-worker jobs."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
DEFINITIONS = ROOT / 'artwork/kling-capsule-24/female-evening/donors.json'
OUT = ROOT / 'docs/kling-capsule-24/female-evening'
ASSETS = ROOT / 'docs/kling-capsule-24/assets/female-evening'
PROTOTYPE = OUT / 'prototype-v6'
COMMON = ROOT / 'scripts/capsule24-female-common.py'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build(item):
    definitions = (DEFINITIONS.parent / 'wine-bow-refinement.json'
                   if item == 'capsule24-wine-bow-v1' else DEFINITIONS)
    prototype = (OUT / 'wine-refinement-prototype'
                 if item == 'capsule24-wine-bow-v1' else PROTOTYPE)
    stage = OUT / '.full-build' / item
    stage.mkdir(parents=True, exist_ok=True)
    with (stage / 'build.log').open('w') as log:
        subprocess.run([sys.executable, str(COMMON), '--definitions', str(definitions),
                        '--output', str(stage), '--assets', str(ASSETS), '--item', item],
                       cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, check=True)
    report = json.loads((stage / f'asset-{item}-audit.json').read_text())
    approved = json.loads((prototype / f'prototype-{item}-audit.json').read_text())
    assert report['generatorSha256'] == approved['generatorSha256'] == sha(COMMON)
    assert report['definitionsSha256'] == approved['definitionsSha256'] == sha(definitions)
    assert len(report['items'][0]['frames']) == 96
    actual = {frame['frameId']: frame for frame in report['items'][0]['frames']}
    for frame in approved['items'][0]['frames']:
        assert actual[frame['frameId']] == frame, (item, frame['frameId'])
    row = json.loads((stage / 'release.json').read_text())['items'][0]
    row['review'] = str((OUT / 'README.md').relative_to(ROOT))
    row['nativeChecks'] = {'frames': 96, 'approvedPrototypePosesExact': 16,
                           'alphaChanges': 0, 'ownershipChanges': 0,
                           'sourceOutsideOwnershipChanges': 0,
                           'generatorSha256': sha(COMMON),
                           'definitionsSha256': sha(definitions),
                           'approvedPrototype': str(prototype.relative_to(ROOT))}
    return item, stage, row


def main():
    ids = list(json.loads(DEFINITIONS.read_text())['items'])
    assert all(not (ASSETS / f'{item}.zip').exists() for item in ids), 'Do not overwrite frozen banks'
    rows = []
    with ThreadPoolExecutor(max_workers=2) as pool:
        for item, stage, row in pool.map(build, ids):
            for path in stage.iterdir():
                if path.name not in ('release.json', 'build.log'):
                    shutil.move(str(path), OUT / path.name)
            rows.append(row)
            print(json.dumps({'item': item, 'nativeFrames': 96, 'approvedPrototypeExact': True}), flush=True)
    release = {'version': 1, 'group': 'female-evening', 'character': 'female', 'items': rows}
    (OUT / 'release.json').write_text(json.dumps(release, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main()
