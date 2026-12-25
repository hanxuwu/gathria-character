"""Native diagnostic sheets from verified production renders, including adjacent poses."""
import hashlib

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

from studio_detail_release import OUT, REGISTRATION, ROOT, authoring, read_json, sha

WORK = ROOT / '.review-tmp' / OUT.name
POINTS = read_json(REGISTRATION)['frames']


def neck(fid):
    pt = POINTS[fid]['points']['neck']
    return round(pt['x']), round(pt['y'])


def render(name, frame, index):
    path = WORK / name / ('before-frames', 'frames')[index] / f"{frame['frameId']}.png"
    assert sha(path) == frame[('beforePngSha256', 'pngSha256')[index]]
    return Image.open(path).convert('RGBA')


def check_rendered_scope(name, frames, shirt):
    """Re-decode both PNGs and compare locations, not just the number of differences."""
    base, ctx, _ = authoring()
    old = base.Bank(ROOT / f"docs/kling-studio-side/assets/male/{shirt['previousId']}.zip")
    new = base.Bank(ROOT / shirt['url'].lstrip('/'))
    repeated = [0, 0]
    restored = 0
    for row in shirt['frames']:
        fid = row['frameId']
        pair = [np.asarray(render(name, frames[fid], i)) for i in (0, 1)]
        delta = np.any(pair[0] != pair[1], axis=2)
        assert hashlib.sha256(np.packbits(delta).tobytes()).hexdigest() == row['scopeSha256'], (name, fid)
        if row['releasedPixels']:
            _, prior = old.frame(fid)
            _, current = new.frame(fid)
            released = prior & ~current
            assert released.sum() == row['releasedPixels']
            assert np.array_equal(pair[1][released], ctx.frames[fid][released]), (name, fid)
            restored += int(released.sum())
        if 'collarPixels' in row:
            for i in (0, 1):
                repeated[i] += vertical_edges(pair[i], fid)
    return restored, repeated


def vertical_edges(pixels, fid):
    """Count repeated vertical edges inside the near collar. This is a diagnostic only."""
    x, y = neck(fid)
    pixels = pixels[y-29:y-5, x-31:x+6].astype(np.int16)
    high = np.abs(np.diff(pixels[:, :, :3], axis=1)).max(axis=2) >= 35
    solid = pixels[:, :, 3] == 255
    stationary = np.abs(np.diff(pixels[:, :, :3], axis=0)).max(axis=2) <= 3
    runs = high & solid[:, :-1] & solid[:, 1:]
    runs[1:] &= stationary[:, :-1] & stationary[:, 1:]
    return int(nd.binary_opening(runs, structure=np.ones((5, 1))).sum())


def sheets(reports):
    ctx = authoring()[1]
    font = ImageFont.load_default(size=16)
    plans = {
        'collar': ([
            ('coral-bowling', 72), ('chalk-sailor', 74), ('harlequin-theatre', 81),
            ('coral-bowling', 82), ('chalk-sailor', 83), ('celestial-chart', 88),
            ('indigo-western', 91)], (-42, -35, 110, 62), 3),
        'sleeve-root': ([(name, fid) for name in ['celestial-chart', 'chalk-sailor']
                          for fid in [75, 76, 77, 78]], (-114, -37, 145, 122), 2),
        'cuff': ([
            ('royal-acanthus', 96), ('royal-acanthus', 97), ('royal-acanthus', 98),
            ('royal-acanthus', 99), ('royal-acanthus', 100), ('chalk-sailor', 98),
            ('copper-paisley', 98)], (0, -45, 155, 130), 2),
    }
    for label, (rows, (dx, dy, w, h), scale) in plans.items():
        width, height = w*scale, h*scale
        sheet = Image.new('RGB', (188 + 3*(width+8), 49 + len(rows)*(height+10)), '#f4efe5')
        draw = ImageDraw.Draw(sheet)
        draw.rectangle((0, 0, sheet.width, 48), fill='#192b40')
        for x, title in enumerate(('Kling source', 'V6', 'V7')):
            draw.text((188+x*(width+8), 15), title, font=font, fill='white')
        for row, (look, fid) in enumerate(rows):
            name = 'studio32-' + look
            top = 54 + row*(height+10)
            draw.text((12, top+height//2-21), f'{look}\nFrame {fid}', font=font, fill='#192b40')
            frame = reports[name][fid]
            nx, ny = neck(fid)
            box = (nx+dx, ny+dy, nx+dx+w, ny+dy+h)
            images = [Image.fromarray(ctx.frames[fid]), render(name, frame, 0), render(name, frame, 1)]
            for i, image in enumerate(images):
                crop = image.crop(box).resize((width, height), Image.Resampling.NEAREST)
                sheet.paste(crop, (188+i*(width+8), top), crop)
            draw.line((0, top+height+4, sheet.width, top+height+4), fill='#c4c2bc')
        sheet.save(OUT / f'{label}.png')

    # Check all colorways at a single scale. Include the upper wrist, which
    # sits above the actual cut and is easy to miss in a close cuff crop.
    sheet = Image.new('RGB', (904, 824), '#eeeae1')
    draw = ImageDraw.Draw(sheet)
    for i, (name, frames) in enumerate(reports.items()):
        x, y = i % 4 * 226, i // 4 * 206
        draw.text((x+4, y+3), name, fill='black')
        crop = render(name, frames[98], 1).crop((276, 297, 386, 389))
        crop = crop.resize((220, 184), Image.Resampling.NEAREST)
        sheet.paste(crop, (x+2, y+18), crop)
    sheet.save(OUT / 'all-wrists.png')
