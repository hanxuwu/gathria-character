#!/usr/bin/env python3
"""Publish the complete additive V5 registry; fail rather than replace a release."""
import json
from pathlib import Path

import numpy as np
import studio_seam_release as release

ROOT, OUT = release.ROOT, release.FOLDER


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')


def main():
    release.preserved()
    assert release.REGISTRY_SHA == 'PENDING_PUBLICATION', 'Release already frozen'
    assert not (OUT / 'release.json').exists(), 'Do not overwrite a published registry'
    rows, masks = [], {}
    for group in ['day', 'evening']:
        scope = json.loads((OUT / f'scope-{group}.json').read_text())
        for row in scope['frames']:
            fid = row['frameId']
            masks[fid] = masks.get(fid, np.zeros((768, 512), bool)) | release.decode_runs(row['repairRuns'], np)
    frames = []
    for fid, mask in sorted(masks.items()):
        runs = []
        for y in np.where(mask.any(axis=1))[0]:
            xs = np.where(mask[y])[0]
            for part in np.split(xs, np.where(np.diff(xs) > 1)[0] + 1):
                runs.append([int(y), int(part[0]), int(part[-1])])
        frames.append({'frameId': fid, 'repairRuns': runs})
    write(OUT / 'scope.json', {
        'sourceSha256': scope['sourceSha256'], 'registrationSha256': scope['registrationSha256'],
        'reviewFrameIds': [58, 61, 64, 65, 67, 69, 71, 73, 75, 78, 81, 84, 87, 89, 90, 91],
        'frames': frames,
    })
    for path in sorted((OUT / 'release').glob('*/audit.json')):
        proof = json.loads(path.read_text())
        row = {key: proof[key] for key in ['id', 'previousId', 'character', 'group', 'slot', 'url', 'sha256', 'bytes', 'baseline']}
        row['audit'] = {'file': str(path.relative_to(ROOT)), 'sha256': release.sha(path)}
        rows.append(row)
    assert len(rows) == 16 and len({r['id'] for r in rows}) == 16
    write(OUT / 'catalog.json', release.catalog(rows))
    write(OUT / 'release.json', {
        'format': 'gathria-studio-side-seam-revisions', 'version': 1,
        'preservedBaselineSha256': release.BASELINE_SHA,
        'previousCatalogSha256': release.sha(ROOT / 'docs/kling-studio-pose-fit/catalog.json'),
        'scopeSha256': release.sha(OUT / 'scope.json'), 'items': rows,
    })
    verifier = ROOT / 'scripts/studio_seam_release.py'
    source = verifier.read_text()
    assert source.count("REGISTRY_SHA = 'PENDING_PUBLICATION'") == 1
    verifier.write_text(source.replace("REGISTRY_SHA = 'PENDING_PUBLICATION'", f"REGISTRY_SHA = '{release.sha(OUT / 'release.json')}'"))
    print(json.dumps({'published': len(rows), 'catalog': str((OUT / 'catalog.json').relative_to(ROOT))}))


if __name__ == '__main__':
    main()
