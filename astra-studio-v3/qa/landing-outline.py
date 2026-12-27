"""Compare the leading fist, trouser edges and sole placement in the actual five jump atlases."""
import json
from statistics import mean

from jump_frames import QA, ASSETS, jump_frames


def sole(alpha):
    # Ignore isolated antialiasing pixels at the edges and below the feet.
    width, height = alpha.size
    pixels = alpha.load()
    floor = next(y for y in reversed(range(height))
                 if sum(pixels[x, y] >= 128 for x in range(width)) >= 3)
    xs = [x for x in range(width)
          if sum(pixels[x, y] >= 128 for y in range(floor - 23, floor + 1)) >= 3]
    return xs[0], xs[-1], floor


def outline(alpha, floor, threshold):
    # Measure the same 56 native rows on both characters. Require a run
    # of three opaque pixels so stray highlights cannot set the edge.
    pixels = alpha.load()
    for y in range(floor - 134, floor - 78):
        row = [pixels[x, y] >= threshold for x in range(alpha.width)]
        hits = [x for x in range(2, len(row)) if row[x] and row[x-1] and row[x-2]]
        if not hits:
            raise ValueError(f'Missing trouser silhouette at row {y}')
        yield hits[0] - 2, hits[-1]


def check(style, frame, reference, candidate):
    a, b = (im.getchannel('A') for im in (reference, candidate))
    left, right, floor = sole(a)
    new_left, new_right, bottom = sole(b)
    if bottom != floor or max(abs(new_left - left), abs(new_right - right)) > 6:
        raise ValueError(f'{style} frame {frame} sole drift {(new_left-left, new_right-right, bottom-floor)}')
    limits = (21, 1.35) if frame == 77 else (17.5, 1.2)
    results = {}
    for threshold in (112, 128, 144):
        rows = zip(outline(a, floor, threshold), outline(b, floor, threshold))
        errors = [(abs(l1-l2), abs(r1-r2)) for (l1, r1), (l2, r2) in rows]
        pair = tuple(map(mean, zip(*errors)))
        if any(error > limit for error, limit in zip(pair, limits)):
            raise ValueError(f'{style} frame {frame} alpha {threshold} edge MAE {pair}')
        results[threshold] = pair
    return dict(frame=frame, klingSole=(left, right, floor),
                astraSole=(new_left, new_right, bottom), leftRightMAE=results)


def lift_centres(alpha, floor, threshold):
    # Sample below the hem, using alpha so dark and light boots use
    # the same test. Each pose has its own floor.
    def centre(start, stop):
        strip = alpha.crop((0, floor-stop+1, alpha.width, floor-start+1))
        total = count = 0
        for i, value in enumerate(strip.tobytes()):
            if value >= threshold:
                total += i % alpha.width
                count += 1
        if not count:
            raise ValueError('Missing lower-body silhouette')
        return total / count
    shoes = centre(0, 52)
    legs = centre(84, 111)
    return shoes, legs, shoes - legs


# Maximum horizontal errors in native pixels (leg centre, shoe relative
# to leg). The planted takeoff, folded legs and descent differ in profile.
LIFT_LIMITS = {
    68: (50, 16), 69: (44, 16), 70: (11, 16), 71: (18, 12),
    72: (13, 8), 73: (13, 8), 74: (19, 14), 75: (19, 14), 76: (14, 12),
}


def leg_opening(alpha, floor, threshold):
    # At takeoff the opening may still reach the background. Count
    # clear pixels between the legs, not just fully enclosed holes.
    # Exclude swinging hands, shoes and isolated edge highlights.
    band = alpha.crop((200, floor-135, 320, floor-76))
    data = band.point(lambda a: int(a >= threshold)).tobytes()
    widths = []
    solid = bytes([1, 1, 1])
    for start in range(0, len(data), band.width):
        row = data[start:start+band.width]
        left, right = row.find(solid), row.rfind(solid)
        if left < 0:
            raise ValueError('Missing inner leg silhouette')
        widths.append(row.count(0, left, right))
    return sum(widths), max(widths)


def sole_gap(image):
    # Use just the bottom 44 rows so the trouser legs cannot join the
    # shoes. Ignore small isolated specks in the reference atlas.
    alpha = image.getchannel('A')
    floor = sole(alpha)[2]
    band = alpha.crop((0, floor-43, alpha.width, floor+1))
    pending = {(i % band.width, i // band.width)
               for i, value in enumerate(band.tobytes()) if value >= 128}
    boots = []
    while pending:
        stack = [pending.pop()]
        component = []
        while stack:
            x, y = stack.pop()
            component.append((x, y))
            for u in range(x-1, x+2):
                for v in range(y-1, y+2):
                    if (u, v) in pending:
                        pending.remove((u, v))
                        stack.append((u, v))
        if len(component) >= 150:
            boots.append(component)
    if len(boots) == 1:
        return 0
    if len(boots) != 2:
        raise ValueError(f'Unexpected number of shoe silhouettes {len(boots)}')

    # Measure between the facing edges, allowing for a diagonal gap.
    left, right = sorted(boots, key=min)
    inner_left, inner_right = {}, {}
    for x, y in left:
        inner_left[y] = max(x, inner_left.get(y, x))
    for x, y in right:
        inner_right[y] = min(x, inner_right.get(y, x))
    return min((a-b)**2 + (u-v)**2 for u, a in inner_left.items()
               for v, b in inner_right.items()) ** .5


def check_lift(style, frames):
    if [k for k, _, _ in frames] != list(LIFT_LIMITS):
        raise ValueError(f'{style} incomplete lift sequence')
    previous = {}
    for frame, reference, candidate in frames:
        a, b = (im.getchannel('A') for im in (reference, candidate))
        y0, y1 = sole(a)[2], sole(b)[2]
        for threshold in (112, 128, 144):
            ref = lift_centres(a, y0, threshold)
            cur = lift_centres(b, y1, threshold)
            shoes, legs, local = (v-u for u, v in zip(ref, cur))
            leg_limit, local_limit = LIFT_LIMITS[frame]
            label = f'{style} frame {frame} alpha {threshold}'
            if abs(legs) > leg_limit or abs(local) > local_limit:
                raise ValueError(f'{label} leg or relative shoe drift {(legs, local)}')
            if 68 <= frame <= 72:
                ref_area, ref_width = leg_opening(a, y0, threshold)
                area, width = leg_opening(b, y1, threshold)
                # Keep the legs visibly apart at release. They overlap
                # as the near shin swings across the far leg.
                if frame == 68:
                    if area > ref_area + 360 or width > ref_width + 19:
                        raise ValueError(f'{label} opening before release {(area, width)}')
                elif frame == 69:
                    if area < ref_area / 2 or area > ref_area + 270 or width > ref_width + 10:
                        raise ValueError(f'{label} opening at release {(area, width)}')
                elif area > ref_area + 16 or width > ref_width + 3:
                    raise ValueError(f'{label} opening during tuck {(area, width)}')
            if threshold in previous:
                old_shoes, old_local = previous[threshold]
                if abs(shoes-old_shoes) > 41 or abs(local-old_local) > 11:
                    raise ValueError(f'{label} abrupt change in shoe alignment')
            previous[threshold] = shoes, local


def fist_height(image, threshold):
    # The near hand is the leftmost shape inside this window at 66–67.
    # Measure its first 32 columns, well short of the sleeve. Skip sparse
    # edge pixels and reject empty or truncated silhouettes.
    alpha = image.getchannel('A').crop((70, 400, 178, 540))
    mask = alpha.point(lambda a: int(a >= threshold))
    pixels = mask.load()
    edge = next((x for x in range(mask.width)
                 if sum(pixels[x, y] for y in range(mask.height)) >= 4), mask.width)
    if edge == 0 or edge + 32 > mask.width:
        raise ValueError('Near fist outside measurement window')
    rows = [sum(pixels[x, y] for x in range(edge, edge+32)) for y in range(mask.height)]
    if rows[0] or rows[-1] or sum(rows) < 900:
        raise ValueError('Near fist missing or clipped')
    return 400 + sum(y * count for y, count in enumerate(rows)) / sum(rows)


if __name__ == '__main__':
    styles = json.loads((ASSETS / 'index.json').read_bytes())['sheets']
    report = {}
    for style in styles:
        first, second, *frames = jump_frames((66, 67, *LIFT_LIMITS, 77, 78), style)
        for frame, reference, candidate in (first, second):
            for threshold in (112, 128, 144):
                delta = fist_height(candidate, threshold) - fist_height(reference, threshold)
                if abs(delta) > (12.5 if frame == 66 else 2):
                    raise ValueError(f'{style} frame {frame} near fist at {threshold}: {delta:.2f}')
        check_lift(style, frames[:-2])
        for frame, reference, candidate in frames[-3:]:
            gap = sole_gap(candidate)
            if gap > sole_gap(reference) + (1 if frame < 78 else 3.5):
                raise ValueError(f'{style} frame {frame} excessive shoe gap {gap:.2f}')
        report[style] = [check(style, *pair) for pair in frames[-2:]]
    if len(report) != 5:
        raise ValueError('Expected all five outfits')
    (QA / 'landing-outline.json').write_text(json.dumps(report, indent=2) + '\n')
    print('Verified near fist height in 5 packs at frames 66 and 67')
    print('Verified lower leg and shoe alignment in 5 packs at frames 68–76')
    print('Verified inner leg spacing in 5 packs at frames 68–72')
    print('Verified inner shoe spacing in 5 packs at frames 76–78')
    print('Verified both trouser edges and sole placement in 5 packs at frames 77 and 78')
