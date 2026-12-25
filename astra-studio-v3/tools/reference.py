"""Rebuild comparison assets from the neighboring read-only Kling review (Pillow with WebP)."""
import hashlib
import io
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = ROOT.parent if (ROOT.parent / 'src/core/gameplay-motion-profiles.json').is_file() else ROOT.parent / 'gathria-character'
SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SOURCE
REVIEW = SOURCE / '.review-tmp/kling-studio-detail-fit'
OUT = ROOT / 'assets/kling'
STYLES = ['chalk-sailor', 'coral-bowling', 'olive-ranger', 'celestial-chart', 'royal-acanthus']
SIZE = (512, 768)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def require(condition, context):
    if not condition:
        raise ValueError(f'Failed verification for {context}')


def pack(tiles, columns):
    # Two clear pixels on each side protect bilinear sampling near the rect edge.
    rects = []
    width = 0
    y = 0
    for start in range(0, len(tiles), columns):
        row = tiles[start:start + columns]
        x = 0
        for tile, dx, dy in row:
            rects.append([x + 2, y + 2, tile.width, tile.height, dx, dy])
            x += tile.width + 4
        y += max(tile.height for tile, _, _ in row) + 4
        width = max(width, x)
    return (width, y), rects


def build(style, action, frames, hashes):
    folder = REVIEW / ('studio32-' + style)
    tiles = []
    checked = {}
    for number in frames:
        path = folder / 'frames' / f'{number}.png'
        data = path.read_bytes()
        expected = hashes[number]
        require(expected['frameId'] == number and digest(data) == expected['pngSha256'], path)
        image = Image.open(io.BytesIO(data)).convert('RGBA')
        require(image.size == SIZE and digest(image.tobytes()) == expected['rgbaSha256'], path)
        checked[number] = {k: expected[k] for k in ('pngSha256', 'rgbaSha256')}
        box = image.getbbox(alpha_only=False)  # Preserve hidden RGB under zero alpha.
        tiles.append((image.crop(box), *box[:2]))
    sizes = [pack(tiles, n) for n in range(3, 12)]
    size, rects = min(sizes, key=lambda p: max(p[0]))
    require(max(size) <= 4096, size)
    atlas = Image.new('RGBA', size)
    for (tile, _, _), (x, y, *_) in zip(tiles, rects):
        atlas.paste(tile, (x, y))
    path = OUT / f'{style}-{action}.webp'
    atlas.save(path, lossless=True, exact=True, quality=85, method=4)
    decoded = Image.open(path).convert('RGBA')
    for number, (x, y, w, h, dx, dy) in zip(frames, rects):
        native = Image.new('RGBA', SIZE)
        native.paste(decoded.crop((x, y, x+w, y+h)), (dx, dy))
        require(digest(native.tobytes()) == checked[number]['rgbaSha256'], (style, action, number))
    print(path.name, size, path.stat().st_size, flush=True)
    return ({'file': path.name, 'rects': rects},
            {'webpSha256': digest(path.read_bytes()), 'size': size, 'verifiedFrames': checked})


def main():
    profiles = SOURCE / 'src/core/gameplay-motion-profiles.json'
    profile = next(r['profile'] for r in json.loads(profiles.read_text())
                   if r['profile']['id'] == 'kling-male-side-single-jump-v7')
    manifest = {'styles': STYLES, 'actions': profile['actions'], 'sheets': {}}
    qa = {'profile': profile['id'], 'profilesSha256': digest(profiles.read_bytes()),
          'size': SIZE, 'anchor': [256, 710],
          'verification': 'Source PNG SHA-256 and decoded RGBA SHA-256 match V7 reports. '
          'Every decoded WebP rect placed on a blank native canvas matches the full RGBA hash.',
          'styles': {}}
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = {}
    with ProcessPoolExecutor(max_workers=3) as workers:
        for style in STYLES:
            path = REVIEW / ('studio32-' + style) / 'report.json'
            report = json.loads(path.read_bytes())
            garment = report['comparison']['afterGarment']
            require(garment['id'] == f'studio32-side-{style}-v7', garment)
            require(report['inputsSha256']['docs/kling-side-workspace/assets/male.source.zip']
                    == profile['sourceSha256'], style)
            require(report['actions'] == profile['actions'], style)
            require([report['anchor'][k] for k in ('x','y')] == qa['anchor'], style)
            qa['styles'][style] = {'reportSha256': digest(path.read_bytes()),
                                   'selection': report['comparison']['afterSelection'],
                                   'garmentSha256': garment['sha256'], 'sheets': {}}
            manifest['sheets'][style] = {}
            for action, spec in profile['actions'].items():
                jobs[style, action] = workers.submit(build, style, action, spec['frames'], report['frameHashes'])
        for (style, action), job in jobs.items():
            sheet, result = job.result()
            manifest['sheets'][style][action] = sheet
            qa['styles'][style]['sheets'][action] = result
    (ROOT / 'qa').mkdir(exist_ok=True)
    (ROOT / 'qa/reference.json').write_text(json.dumps(qa, indent=2) + '\n')
    (OUT / 'index.json').write_text(json.dumps(manifest, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
