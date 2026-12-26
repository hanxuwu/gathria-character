"""Check the visible near-shoe panel in the downloaded pack, independently of the rig."""
import json
from math import atan2, degrees
from statistics import mean

from jump_frames import QA, jump_frames


def near_panel(image, threshold):
    # Exclude the shadow and search only the two cream shoe panels.
    pixels = image.load()
    floor = next(y for y in reversed(range(image.height))
                 if sum(pixels[x, y][3] >= 128 for x in range(image.width)) >= 3)
    mask = set()
    for y in range(floor - 109, floor + 1):
        for x in range(image.width):
            r, g, b, a = pixels[x, y]
            if a >= 128 and r >= threshold and g >= threshold - 29 and b >= threshold - 45 and r + 16 >= b:
                mask.add((x, y))

    # The larger component can switch sides. Order the two largest by x.
    components = []
    while mask:
        region = [mask.pop()]
        for x, y in region:
            for point in ((x-1, y), (x+1, y), (x, y-1), (x, y+1)):
                if point in mask:
                    mask.remove(point)
                    region.append(point)
        if len(region) >= 200:
            components.append(region)
    pair = sorted(components, key=len, reverse=True)[:2]
    if len(pair) != 2:
        raise ValueError('Missing shoe panel')
    centres = [mean(x for x, y in region) for region in pair]
    if abs(centres[0] - centres[1]) < 45:
        raise ValueError('Ambiguous shoe panels')
    return pair[centres.index(min(centres))]


def angle(points):
    # Principal axis of the painted region, not the underlying ankle angle.
    cx, cy = map(mean, zip(*points))
    xx = sum((x-cx)**2 for x, y in points)
    yy = sum((y-cy)**2 for x, y in points)
    xy = sum((x-cx)*(y-cy) for x, y in points)
    return degrees(atan2(2*xy, xx-yy)) / 2


def compare(threshold):
    rows = []
    for frame, kling, astra in jump_frames(range(72, 77)):
        a, b = (angle(near_panel(image, threshold)) for image in (kling, astra))
        rows.append(dict(frame=frame, kling=a, astra=b, delta=b-a))
    return rows


if __name__ == '__main__':
    results = {}
    for threshold in (158, 165, 172):
        rows = results[threshold] = compare(threshold)
        errors = [abs(r['delta']) for r in rows[1:4]]
        steps = [a['astra'] - b['astra'] for a, b in zip(rows, rows[1:])]
        print(f'Shoe panel {threshold}, MAE (73–75) {mean(errors):.2f}°, max step {max(steps):.2f}°')
        if mean(errors) > 10 or max(errors) > 13 or errors[-1] > 8 or not 0 < min(steps) <= max(steps) < 20:
            raise ValueError(f'Near shoe pitch drift at threshold {threshold}: {rows}')
    (QA / 'shoe-pitch.json').write_text(json.dumps(results, indent=2) + '\n')
