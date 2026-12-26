"""Compare trouser edges and sole placement in the actual five jump atlases."""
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
    limits = (21, 1.7) if frame == 77 else (17.5, 1.4)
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


if __name__ == '__main__':
    styles = json.loads((ASSETS / 'index.json').read_bytes())['sheets']
    report = {style: [check(style, *pair) for pair in jump_frames((77, 78), style)]
              for style in styles}
    if len(report) != 5:
        raise ValueError('Expected all five outfits')
    (QA / 'landing-outline.json').write_text(json.dumps(report, indent=2) + '\n')
    print('Verified both trouser edges and sole placement in 5 packs at frames 77 and 78')
