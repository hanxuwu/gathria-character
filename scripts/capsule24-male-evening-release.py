#!/usr/bin/env python3
"""Publish only the six reviewed, fully generated V5-cut garment archives.

This writes the independent evening batch and its release manifest. It does not
change the application catalog, frozen registries or older asset files.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import shutil
import zipfile
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
GROUP = 'male-evening'
ART = ROOT / 'artwork/kling-capsule-24' / GROUP
DOC = ROOT / 'docs/kling-capsule-24' / GROUP
ASSETS = ROOT / 'docs/kling-capsule-24/assets' / GROUP
BASE = ROOT / 'docs/kling-wardrobe/garments/male/teal-camp-shirt-v5.zip'

def sha(data):
    return hashlib.sha256(data).hexdigest()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run-a', default='full-a-final-v1')
    parser.add_argument('--run-b', default='full-b-final-v1')
    args = parser.parse_args()
    with zipfile.ZipFile(BASE) as z:
        baseline = json.loads(z.read('manifest.json'))
        baseline_files = {n: z.read(n) for n in z.namelist()}
    ASSETS.mkdir(parents=True, exist_ok=True)
    DOC.mkdir(parents=True, exist_ok=True)
    rows = []
    looks = {
        'navy-crimson-rugby': ('海军蓝酒红橄榄球衫', 'navy-suit-trousers-v1', None, 'swept-quiff', 'chestnut', 'joyful-v2'),
        'graphite-deco-vest': ('石墨金线装饰背心', 'navy-suit-trousers-v1', 'brown-shoes', 'side-part', 'espresso', 'gentle-v2'),
        'ivory-bow-bib': ('象牙白领结褶襟衬衫', 'navy-suit-trousers-v1', 'brown-shoes', 'soft-curls', 'espresso', 'gentle-v2'),
        'mint-argyle': ('薄荷菱格针织衫', 'ochre-chinos-v1', 'brown-shoes', 'soft-crop', 'chestnut', 'gentle-v2'),
        'brick-denim-layer': ('砖红牛仔叠穿', 'navy-suit-trousers-v1', None, 'airy-tousle', 'copper', 'joyful-v2'),
        'ecru-woven-border': ('米白织纹边衬衫', 'ochre-chinos-v1', 'brown-shoes', 'side-part', 'chestnut', 'gentle-v2'),
    }
    for board in ['a', 'b']:
        run = ART / 'prepared' / getattr(args, f'run_{board}')
        audit = json.loads((run / 'audit.json').read_text())
        definitions = json.loads((ART / f'source/donors-{board}.json').read_text())
        assert not audit['prototype'] and len(audit['items']) == 3
        assert audit['baselineSha256'] == sha(BASE.read_bytes())
        assert audit['donorSha256'] == sha((ART / f'source/board-{board}.png').read_bytes())
        assert audit['definitionsSha256'] == sha((ART / f'source/donors-{board}.json').read_bytes())
        for item in audit['items']:
            item_id = item['id']; key = item_id.removeprefix('capsule24-').removesuffix('-v1')
            cn, bottom, shoes, hair, color, face = looks[key]
            path = run / f'{item_id}.zip'
            # Published ZIPs are canonical. Temporary duplicate archives can be
            # removed after freezing while retained audits still verify them.
            if not path.exists():
                path = ASSETS / path.name
            data = path.read_bytes()
            assert sha(data) == item['sha256']
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                assert z.testzip() is None
                manifest = json.loads(z.read('manifest.json'))
                for field, value in baseline.items():
                    if field not in ['id', 'name', 'provenance']:
                        assert manifest[field] == value, (item_id, field)
                for page in manifest['pages']:
                    assert z.read(page['maskFile']) == baseline_files[page['maskFile']]
                    before = np.asarray(Image.open(io.BytesIO(baseline_files[page['file']])).convert('RGBA'))
                    after = np.asarray(Image.open(io.BytesIO(z.read(page['file']))).convert('RGBA'))
                    assert np.array_equal(before[:, :, 3], after[:, :, 3])
            poses = [r for r in audit['poses'] if r['item'] == item_id]
            assert len(poses) == 88 and all(p['ownershipExact'] and p['alphaExact'] and p['protectedExact'] for p in poses)
            target = ASSETS / path.name
            if target.exists():
                assert target.read_bytes() == data, f'Refuse to overwrite an already published bank: {target}'
            else:
                shutil.copyfile(path, target)
            rows.append({
                'id': item_id, 'name': manifest['name'], 'cnName': cn,
                'file': str(target.relative_to(ROOT)), 'sha256': sha(data), 'bytes': len(data),
                'sourceTemplate': str(BASE.relative_to(ROOT)), 'baselinePath': str(BASE.relative_to(ROOT)),
                'sourceTemplateSha256': sha(BASE.read_bytes()), 'sourceSha256': manifest['sourceSha256'],
                'registrationSha256': manifest['registrationSha256'],
                'preset': {'id': f'capsule24-{key}', 'name': f'新套装 · {cn}', 'selection': {'top': item_id, 'bottom': bottom, 'fullBody': None, 'shoes': shoes}},
                'suggestedAppearance': {'hair': hair, 'color': color, 'face': face, 'note': 'Coordinated review suggestion; ordinary clothing presets retain the current appearance.'},
                'donor': {'file': str((ART / f'source/board-{board}.png').relative_to(ROOT)), 'sha256': audit['donorSha256']},
                'donorDefinitions': {'file': str((ART / f'source/donors-{board}.json').relative_to(ROOT)), 'sha256': audit['definitionsSha256']},
                'review': f'docs/kling-capsule-24/{GROUP}/README.md',
                'nativeCheck': {'frames': len(poses), 'ownershipPngByteExact': True, 'alphaExact': True,
                                'sourceBindingsAndFrameOrderExact': True, 'existingHandReviewsExact': True,
                                'audit': str((run / 'audit.json').relative_to(ROOT))},
            })
    assert len(rows) == 6 and len({r['id'] for r in rows}) == 6
    report = {'version': 1, 'group': GROUP, 'character': 'male', 'items': rows,
              'scope': 'Six newly painted clothing designs on the existing reviewed male V5 short-sleeve cut. Existing trousers, shoes and appearance options complete the coordinated looks. Runtime exports and visual review are recorded separately.'}
    (DOC / 'release.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'items': len(rows), 'nativePoses': 528, 'release': str((DOC / 'release.json').relative_to(ROOT))}))

if __name__ == '__main__':
    main()
