"""Check the visible shoe panels in the downloaded pack, independently of the rig."""
import json
from math import atan2, degrees, isqrt
from statistics import mean

from PIL import Image, ImageChops, ImageDraw

from jump_frames import QA, jump_frames


def shoe_panel(image, threshold, *, far=False):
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
    return pair[centres.index(max(centres) if far else min(centres))]


def angle(points):
    # Principal axis of the painted region, not the underlying ankle angle.
    cx, cy = map(mean, zip(*points))
    xx = sum((x-cx)**2 for x, y in points)
    yy = sum((y-cy)**2 for x, y in points)
    xy = sum((x-cx)*(y-cy) for x, y in points)
    return degrees(atan2(2*xy, xx-yy)) / 2


def silhouette_iou(kling, astra, reference):
    """Use the same area around the reference shoe for both silhouettes."""
    # Include the outline, heel and sole around the light panel. Use a disk
    # so the margin stays 20 native pixels when the shoe rotates.
    radius = 20
    disk = Image.new('1', (2*radius+1, 2*radius+1))
    draw = ImageDraw.Draw(disk)
    for dy in range(-radius, radius+1):
        dx = isqrt(radius**2 - dy**2)
        draw.line((radius-dx, radius+dy, radius+dx, radius+dy), fill=1)
    window = Image.new('L', kling.size)
    for x, y in reference:
        window.paste(255, (x-radius, y-radius, x+radius+1, y+radius+1), disk)
    a, b = (im.getchannel('A').point(lambda v: 255 if v >= 128 else 0) for im in (kling, astra))
    intersection = ImageChops.darker(a, b).histogram(window)[255]
    union = ImageChops.lighter(a, b).histogram(window)[255]
    return intersection / union


def check_lift(threshold):
    # At frame 71 the near shin can split the far panel. Check visible
    # area and the surrounding silhouette there instead of fitting an axis.
    errors = []
    for frame, kling, astra in jump_frames((69, 70, 71)):
        reference = shoe_panel(kling, threshold, far=True)
        current = shoe_panel(astra, threshold, far=True)
        if frame == 71:
            overlap = silhouette_iou(kling, astra, reference)
            if overlap < .77 or len(current) < 950:
                raise ValueError(f'Far shoe obscured at {threshold}: {len(current)} px, IoU {overlap}')
            print(f'Far shoe {threshold}, frame 71 visible panel {len(current)} px, IoU {overlap:.2%}')
            continue
        errors.append(abs(angle(current) - angle(reference)))
        if frame == 70:
            overlap = silhouette_iou(kling, astra, reference)
            if overlap < .803:
                raise ValueError(f'Far shoe silhouette drift at threshold {threshold}: {overlap}')
    if errors[0] >= 10.6 or errors[1] >= 6.9:
        raise ValueError(f'Far shoe pitch drift at threshold {threshold}: {errors}')
    print(f'Far shoe {threshold}, angle errors (69–70) {errors[0]:.2f}°, {errors[1]:.2f}°')


def compare(threshold):
    rows = []
    for frame, kling, astra in jump_frames(range(72, 77)):
        reference = shoe_panel(kling, threshold)
        a, b = angle(reference), angle(shoe_panel(astra, threshold))
        row = dict(frame=frame, kling=a, astra=b, delta=b-a)
        if frame >= 74:
            row['iou'] = silhouette_iou(kling, astra, reference)
        rows.append(row)
    return rows


if __name__ == '__main__':
    results = {}
    for threshold in (158, 165, 172):
        check_lift(threshold)
        rows = results[threshold] = compare(threshold)
        errors = [abs(r['delta']) for r in rows[1:4]]
        steps = [a['astra'] - b['astra'] for a, b in zip(rows, rows[1:])]
        print(f'Shoe panel {threshold}, MAE (73–75) {mean(errors):.2f}°, max step {max(steps):.2f}°')
        if mean(errors) > 10 or max(errors) > 13 or errors[-1] > 8 or not 0 < min(steps) <= max(steps) < 20:
            raise ValueError(f'Near shoe pitch drift at threshold {threshold}: {rows}')
        overlap = [r['iou'] for r in rows if 'iou' in r]
        print(f'Near shoe IoU (74–76) {mean(overlap):.2%} at threshold {threshold}')
        if mean(overlap) < .69 or overlap[0] < .64 or min(overlap[1:]) < .70:
            raise ValueError(f'Near shoe silhouette drift: {overlap}')
    (QA / 'shoe-pitch.json').write_text(json.dumps(results, indent=2) + '\n')
