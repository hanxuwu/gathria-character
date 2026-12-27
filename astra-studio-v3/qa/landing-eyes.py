"""Compare the near eye in downloaded character packs and their Kling sheets."""
import argparse
import json
from itertools import islice


# Approximate search centres in native coordinates, not target values.
WINDOWS = [(314, 274), (327, 326), (345, 386), (357, 431),
           (357, 444), (355, 439), (351, 429)]


def components(mask):
    """Yield 8-connected regions, consuming the supplied pixel set."""
    while mask:
        region = [mask.pop()]
        for x, y in region:
            for u in range(x - 1, x + 2):
                for v in range(y - 1, y + 2):
                    if (u, v) in mask:
                        mask.remove((u, v))
                        region.append((u, v))
        yield region


def eye(image, centre):
    """Find the dark connected region most represented in the search window."""
    cx, cy = centre
    pixels = image.load()
    mask = set()
    for y in range(cy - 42, cy + 40):
        for x in range(cx - 48, cx + 48):
            r, g, b, a = pixels[x, y]
            if a >= 128 and r < 152 and g < 82 and b < 104:
                mask.add((x, y))
    # The eyebrow and hair can be darker than the iris. Count only pixels
    # near the seed for selection, then use the entire component for its centre.
    best, score = [], 0
    for region in components(mask):
        hits = sum(abs(x - cx) <= 12 and abs(y - cy) <= 11 for x, y in region)
        if hits > score:
            best, score = region, hits
    if not 460 < len(best) < 1550:
        raise ValueError(f'Eye region near {centre} has {len(best)} pixels')
    xs, ys = zip(*best)
    if not 26 < max(ys) - min(ys) < 54:
        raise ValueError(f'Unexpected eye height near {centre}')
    return sum(xs) / len(xs), sum(ys) / len(ys)


# Fixed windows locate the two features independently in each native frame.
# Re-centre once so that a large offset cannot crop the edge of the iris.
LIFT = [(305, 292), (287, 243), (287, 216)]
FLIGHT = [(294, 204), (293, 194), (296, 193), (300, 206), (307, 235)]
CHEEK = {74: (328, 190, 512, 294), 75: (334, 203, 512, 286), 76: (338, 240, 512, 306)}


def centred_eye(image, seed):
    x, y = eye(image, seed)
    return eye(image, (round(x), round(y)))


def gap(image, box, alpha=128):
    """Distance between jaw and far fist silhouettes. Touching counts as zero."""
    crop = image.crop(box).getchannel('A')
    mask = {(x, y) for y in range(crop.height) for x in range(crop.width)
            if crop.getpixel((x, y)) >= alpha}
    # The left edge cuts through the face. A patch near the bottom
    # right must contain the fist even when the two outlines touch.
    if not any(x == 0 for x, y in mask) or not any(
            x + box[0] >= 365 and y >= crop.height - 10 for x, y in mask):
        raise ValueError(f'Missing jaw or far fist at {box}')
    parts = [set(region) for region in components(mask) if len(region) >= 40]
    if not 1 <= len(parts) <= 2:
        raise ValueError(f'Unexpected face and hand silhouette at {box}')
    if len(parts) == 1:
        return 0

    def edge(part):
        return [(x, y) for x, y in part if (x-1, y) not in part or (x+1, y) not in part
                or (x, y-1) not in part or (x, y+1) not in part]
    jaw, hand = map(edge, parts)
    return min((x-u)**2 + (y-v)**2 for x, y in jaw for u, v in hand)**.5


def flight(frames):
    rows = []
    for frame, reference, candidate in frames:
        seed = (LIFT + FLIGHT)[frame - 69]
        a, b = centred_eye(reference, seed), centred_eye(candidate, seed)
        row = dict(frame=frame, kling=a, astra=b, dx=b[0]-a[0], dy=b[1]-a[1])
        if frame in CHEEK:
            row['gaps'] = [gap(im, CHEEK[frame]) for im in (reference, candidate)]
        rows.append(row)
    if [p['frame'] for p in rows] != list(range(69, 77)):
        raise ValueError('Missing flight frame')
    # Keep distinct limits for the faster rise and the apex. A small
    # offset on descent should not mask a delayed lift or vice versa.
    def check(samples, name, x_limit, y_limit, peak_x, peak_y):
        mx, my = (sum(abs(p[k]) for p in samples) / len(samples) for k in ('dx', 'dy'))
        print(f'{name} eye MAE {mx:.2f}, {my:.2f} px')
        if mx >= x_limit or my >= y_limit or any(
                abs(p['dx']) >= peak_x or abs(p['dy']) >= peak_y for p in samples):
            raise ValueError(f'Eye drifts during {name}')

    check(rows[:3], 'Rise (69–71)', 4.5, 14.5, 8, 24)
    check(rows[3:], 'Flight (72–76)', 3.3, 7.35, 7, 14)
    apex = next(row for row in rows if row['frame'] == 74)
    if max(abs(apex['dx']), abs(apex['dy'])) >= 3.2:
        raise ValueError('Near eye drifts at frame 74')
    # The last pair can already be touching in the composite. Check hand
    # occlusion separately with the layer masks in hand-visibility.cjs.
    for row, limit in zip(rows[-3:], (4, 6, 3)):
        a, b = row['gaps']
        if abs(b - a) > limit:
            raise ValueError(f'Far fist drifts from cheek at {row["frame"]}')
    return rows


def compare(frames=None):
    if frames is None:
        from jump_frames import jump_frames
        frames = jump_frames(range(77, 77 + len(WINDOWS)))
    rows = []
    for frame, reference, candidate in frames:
        centre = WINDOWS[frame - 77]
        a, b = eye(reference, centre), eye(candidate, centre)
        rows.append(dict(frame=frame, kling=a, astra=b, dx=b[0]-a[0], dy=b[1]-a[1]))
    if [p['frame'] for p in rows] != list(range(77, 77 + len(WINDOWS))):
        raise ValueError('Missing landing frame')
    return rows


def check_outfit(style):
    from jump_frames import jump_frames
    # Decode the large atlas once and use consecutive frames for both checks.
    frames = jump_frames(range(69, 77 + len(WINDOWS)), style)
    airborne = flight(islice(frames, 8))
    samples = compare(frames)
    mx, my = (sum(abs(p[k]) for p in samples) / len(samples) for k in ('dx', 'dy'))
    print(f'Landing eye MAE (77–83) {mx:.2f}, {my:.2f} px, frame 79 dy {samples[2]["dy"]:.2f} px')
    # Bound both axes at contact so a forward shift cannot mask a high eye.
    contact = samples[2]
    if (mx >= 2 or my >= 2.5 or abs(contact['dy']) >= 6.5 or abs(contact['dx']) >= 1.5
            or any(abs(samples[i]['dy']) >= 2.5 for i in (1, 3))):
        raise ValueError('Landing eye position drifts from the reference')
    return airborne, samples


if __name__ == '__main__':
    from jump_frames import ASSETS, QA
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--all-outfits', action='store_true', help='check all five downloaded packs')
    sailor = 'chalk-sailor'
    styles = [sailor]
    if parser.parse_args().all_outfits:
        styles = list(json.loads((ASSETS / 'index.json').read_bytes())['sheets'])
        if len(styles) != 5 or sailor not in styles:
            raise ValueError('Expected all five outfits')
    reports = {}
    for style in styles:
        print(f'Checking eyes and cheek clearance for {style}', flush=True)
        reports[style] = check_outfit(style)
    # Preserve the two original, single-outfit reports for older comparisons.
    airborne, samples = reports[sailor]
    (QA / 'flight-eyes.json').write_text(json.dumps(airborne, indent=2) + '\n')
    (QA / 'landing-eyes.json').write_text(json.dumps(samples, indent=2) + '\n')
