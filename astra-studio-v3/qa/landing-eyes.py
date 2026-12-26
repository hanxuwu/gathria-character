"""Compare the near eye in the exported sailor pack and the original Kling sheet."""
import json


# Approximate search centres in native coordinates, not target values.
WINDOWS = [(314, 274), (327, 326), (345, 386), (357, 431),
           (357, 444), (355, 439), (351, 429)]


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
    while mask:
        region = [mask.pop()]
        hits = 0
        for x, y in region:
            hits += abs(x - cx) <= 12 and abs(y - cy) <= 11
            for u in range(x - 1, x + 2):
                for v in range(y - 1, y + 2):
                    if (u, v) in mask:
                        mask.remove((u, v))
                        region.append((u, v))
        if hits > score:
            best, score = region, hits
    if not 460 < len(best) < 1550:
        raise ValueError(f'Eye region near {centre} has {len(best)} pixels')
    xs, ys = zip(*best)
    if not 26 < max(ys) - min(ys) < 54:
        raise ValueError(f'Unexpected eye height near {centre}')
    return sum(xs) / len(xs), sum(ys) / len(ys)


def compare():
    from jump_frames import jump_frames
    rows = []
    for frame, reference, candidate in jump_frames(range(77, 77 + len(WINDOWS))):
        centre = WINDOWS[frame - 77]
        a, b = eye(reference, centre), eye(candidate, centre)
        rows.append(dict(frame=frame, kling=a, astra=b, dx=b[0]-a[0], dy=b[1]-a[1]))
    return rows


if __name__ == '__main__':
    from jump_frames import QA
    samples = compare()
    mx, my = (sum(abs(p[k]) for p in samples) / len(samples) for k in ('dx', 'dy'))
    print(f'Landing eye MAE (77–83) {mx:.2f}, {my:.2f} px, frame 79 dy {samples[2]["dy"]:.2f} px')
    # Bound both axes at contact so a forward shift cannot mask a high eye.
    contact = samples[2]
    if (mx >= 2 or my >= 2.5 or abs(contact['dy']) >= 6.5 or abs(contact['dx']) >= 1.5
            or any(abs(samples[i]['dy']) >= 2.5 for i in (1, 3))):
        raise ValueError('Landing eye position drifts from the reference')
    (QA / 'landing-eyes.json').write_text(json.dumps(samples, indent=2) + '\n')
