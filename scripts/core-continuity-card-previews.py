#!/usr/bin/env python3
"""Present the new runtime-rendered idle PNGs using the existing gallery layout.

This is display-only cropping/resizing. Native PNGs and garment archives stay
untouched; the old gallery previews are kept as their historical snapshot.
"""
from pathlib import Path
import hashlib
import json
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / 'docs/core-look-continuity/thumbnails'
OUT = FOLDER / 'cards'

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    records = []
    for kind in ['wedding']:
        name = f'female-{kind}-finished-collar.png'
        source = FOLDER / 'native' / name
        im = Image.open(source).convert('RGBA')
        size = list(im.size)
        box = im.getbbox()
        if box is None:
            raise ValueError(f'Empty runtime preview: {source}')
        im = im.crop(box)
        scale = min(1, 420 / im.height, 300 / im.width)
        im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.Resampling.LANCZOS)
        canvas = Image.new('RGBA', (320, 460), (0, 0, 0, 0))
        canvas.alpha_composite(im, ((320 - im.width) // 2, 440 - im.height))
        path = OUT / name
        canvas.save(path)
        records.append({'file': str(path.relative_to(ROOT)), 'sha256': sha(path),
                        'nativeFile': str(source.relative_to(ROOT)), 'nativeSha256': sha(source),
                        'nativeSize': size, 'displayCrop': list(box), 'displaySize': [320, 460],
                        'displayOnly': True})
    report = {'format': 'gathria-current-core-card-previews', 'version': 1,
              'method': 'Actual native idle artwork from core-look-thumbnails.mjs; same 320x460, alpha-bounds, 420px-height/300px-width Lanczos presentation as the historical character gallery. No artwork repainting or native-file changes.',
              'previews': records}
    (FOLDER / 'cards.json').write_text(json.dumps(report, indent=2) + '\n')

if __name__ == '__main__':
    main()
