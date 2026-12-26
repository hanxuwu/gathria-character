"""Verify the built V3 deliverables and package a reproducible source tree."""
import argparse
import hashlib
import json
import subprocess
import sys
from fractions import Fraction
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
QA = ROOT / 'qa'
OUT = ROOT / 'out'
ASSETS = ROOT / 'assets/kling'
CLIPS = {'idle': range(21), 'walk': range(21, 39), 'run': range(39, 57), 'jump': range(63, 91)}


def require(ok, what):
    if not ok:
        raise ValueError(f'Check failed: {what}')


def load(file):
    return json.loads(file.read_bytes())


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def run(*args):
    return subprocess.run(args, stdout=subprocess.PIPE, check=True).stdout


def references():
    frozen = load(ROOT / 'night/frozen.json')
    require(len(frozen) == 12, 'frozen snapshot count')
    for file, expected in frozen.items():
        require(sha(ROOT / file) == expected, f'historical source or catalog changed: {file}')
    index = load(ASSETS / 'index.json')
    ref = load(QA / 'reference.json')
    styles = index['styles']
    require(len(styles) == len(set(styles)) == 5 and
            set(styles) == set(index['sheets']) == set(ref['styles']), 'styles')
    require(ref['size'] == [512, 768] and ref['anchor'] == [256, 710], 'native frame')
    require(set(index['actions']) == set(CLIPS), 'clips')
    files = set()
    count = 0
    for style in styles:
        sheets = index['sheets'][style]
        require(set(sheets) == set(CLIPS), style)
        for clip, frames in CLIPS.items():
            key = f'{style}-{clip}.webp'
            sheet = sheets[clip]
            record = ref['styles'][style]['sheets'][clip]
            path = ASSETS / key
            require(sheet['file'] == key and sha(path) == record['webpSha256'], key)
            files.add(key)
            require(index['actions'][clip]['frames'] == list(frames) and
                    set(record['verifiedFrames']) == set(map(str, frames)) and
                    len(sheet['rects']) == len(frames), f'{key} frame map')
            width, height = record['size']
            pixels = run('ffmpeg', '-v', 'error', '-xerror', '-i', path, '-frames:v', '1',
                         '-threads', '1', '-pix_fmt', 'rgba', '-f', 'rawvideo', 'pipe:1')
            require(len(pixels) == width * height * 4, f'{key} decoded bytes')
            for number, (x, y, w, h, dx, dy) in zip(frames, sheet['rects']):
                require(min(x, y, dx, dy) >= 0 and min(w, h) > 0 and
                        x+w <= width and y+h <= height and dx+w <= 512 and dy+h <= 768,
                        f'{key} rect {number}')
                native = bytearray(512 * 768 * 4)
                for row in range(h):
                    start = ((y+row)*width + x)*4
                    dest = ((dy+row)*512 + dx)*4
                    native[dest:dest+w*4] = pixels[start:start+w*4]
                expected = record['verifiedFrames'][str(number)]['rgbaSha256']
                require(hashlib.sha256(native).hexdigest() == expected, f'{key} RGBA {number}')
                count += 1
    require(len(files) == 20 and count == 425 and
            files == {p.name for p in ASSETS.glob('*.webp')}, '20 sheets / 425 frames')
    print('Verified 20 WebP files and 425 reconstructed RGBA frames', flush=True)


def download_checks(outfits, folder, bundle):
    """Compare the actual offline downloads and the final bundle to the reader report."""
    def check(path, record, name):
        require(record['filename'] == name and path.stat().st_size == record['bytes']
                and sha(path) == record['sha256'], f'download {name}')

    expected = {}
    for style, row in outfits.items():
        base = folder / style
        for clip, files in row['actions'].items():
            frame = row['pixels']['actions'][clip]['png']['frame']
            stem = f'astra-{style}-{clip}'
            check(base / f'{clip}.png', files['png'], f'{stem}-{frame:02}.png')
            check(base / f'{clip}.gif', files['gif'], f'{stem}.gif')
        name = f'astra-{style}-v3.zip'
        check(base / 'character.zip', row['archive'], name)
        expected[name] = row['archive']['sha256']
    with ZipFile(bundle) as archive:
        require(sorted(archive.namelist()) == sorted([*expected, 'README.txt']), 'bundle contents')
        guide = archive.read('README.txt').decode('utf-8')
        for name, digest in expected.items():
            require(name in guide and hashlib.sha256(archive.read(name)).hexdigest() == digest,
                    f'bundled character {name}')
    print('Verified 45 saved files and all five bundled CharacterPacks', flush=True)


def browser_checks(verify_downloads=False):
    studio = sha(OUT / 'Astra-Studio.html')
    ui = load(QA / 'ui.json')
    exports = load(QA / 'exports/report.json')
    live = load(QA / 'live-switch.json')
    require(ui['sha256'] == studio and ui['soloSHA256'] == sha(OUT / 'Astra-Solo.html'),
            'UI report HTML hashes')
    require(ui['errors'] == ui['requests'] == [] and
            {(c['look'], c['action']) for c in ui['cases']} ==
            {(i, clip) for i in range(1, 6) for clip in CLIPS}, 'UI coverage')
    require(exports['htmlSHA256'] == studio and exports['passed'] is True and
            exports['errors'] == exports['network'] == [] and
            {'png', 'gif', 'pack'} <= exports['downloads'].keys(), 'exports report')
    styles = load(ASSETS / 'index.json')['styles']
    require(set(exports['outfits']) == set(styles), 'five exported outfits')
    for style, row in exports['outfits'].items():
        pack, pixels = row['pack'], row['pixels']
        require(pack['id'] == 'astra-' + style and pack['version'] == 3 and
                pack['anchor'] == dict(x=256, y=710, units='pixels', origin='top-left') and
                pack['frameCount'] == pixels['verifiedPackFrames'] == 112 and
                pack['readers'] == ['readPortableCharacterPackArchive', 'loadPortableCharacterPack']
                and pack['decodedPages'] == [[3584, 3072]] * 4, f'pack {style}')
        require(set(row['actions']) == set(pixels['actions']) == CLIPS.keys(), f'clips {style}')
        for clip, files in row['actions'].items():
            check = pixels['actions'][clip]
            frames = 48 if clip == 'idle' else len(CLIPS[clip])
            require(pack['actions'][clip] == dict(count=frames, fps=24, loop=clip != 'jump') and
                    set(files) == {'png', 'gif'} and check['gif']['distinctFrames'] == frames and
                    check['gif']['durationMs'] == sum(check['gif']['delaysMs']) == 10 * round(frames * 100 / 24) and
                    1 <= check['png']['frame'] <= frames and
                    check['png']['meanRGBErrorVsPack'] <= .02 and
                    check['gif']['maxMeanRGBErrorVsPack'] < 3, f'pixels {style} {clip}')
    if verify_downloads:
        download_checks(exports['outfits'], QA / 'exports', OUT / 'Astra-V3-Characters.zip')
        subprocess.run([sys.executable, '-B', QA / 'landing-eyes.py', '--all-outfits'], check=True)
        for check in ('shoe-pitch.py', 'landing-outline.py'):
            subprocess.run([sys.executable, '-B', QA / check], check=True)
    mobile = load(QA / 'mobile.json')
    require(mobile['passed'] and not mobile['errors'] and
            [p['file'] for p in mobile['pages']] == ['Astra-Studio.html', 'Astra-Solo.html'],
            'mobile pages')
    for page in mobile['pages']:
        require(page['sha256'] == sha(OUT / page['file']) and len(page['screens']) == 6 and
                all(not any(screen['covered']) for screen in page['screens']) and
                {pair['clip'] for pair in page['pngPairs']} == CLIPS.keys(), page['file'])
    ends = [entry for page in mobile['pages'] for entry in page['endFrames']]
    require([entry['version'] for entry in ends] == ['Kling V7', 'Astra V2', 'Astra V1', 'Solo']
            and len({entry['sha256'] for entry in ends}) == 1, 'same final PNG across references')
    require(live['sha256'] == studio and live['errors'] == [] and live['stable'] is True,
            'live switching report')
    for phase in ('cold', 'rapid', 'paused'):
        group = live['results'][phase]
        require(group['frames'] > 0 and all(group[k]['frames'] == 0 for k in
                ('left', 'right', 'wrongSheet', 'wrongFrame')), f'switching {phase}: {group}')
    index_hash = sha(ROOT / 'index.html')
    for stagger, name in ((False, 'decode-pressure.json'), (True, 'decode-stagger.json')):
        pressure = load(QA / name)
        require(pressure['sha256'] == index_hash and pressure['stagger'] is stagger and
                pressure['passed'] is True and not pressure['errors'] and
                pressure['held']['sameFilePeak'] == 1 and 0 < pressure['held']['peak'] <= 3 and
                pressure['presented'] == pressure['settled'], name)
    controls = load(QA / 'pending-controls.json')
    require(controls['indexSHA256'] == index_hash and controls['passed'] is True and
            not controls['errors'] and len(controls['tests']) == 6, 'pending controls')
    pending = load(QA / 'pending-export.json')
    require(pending['indexSHA256'] == index_hash and
            pending['identicalAfterLateResponse'] is True and not pending['errors'] and
            pending['pending']['file'] == 'astra-royal-acanthus-jump-07.png',
            'export during delayed reference load')
    bounds = load(QA / 'bounds.json')
    require(bounds['frames'] == 560 and not bounds['warnings'], 'bounds')
    for mode, count in (('', 560), ('-sequence', 740)):
        for sample in ('', '-midpoint'):
            filename = f'fitting{mode}{sample}.json'
            fit = load(QA / filename)
            require(fit['looks'] == styles and fit['frames'] == count and not fit['failures'], filename)
            for part in ('Trim', 'Knot', 'Brooch'):
                require(fit['min'][f'landing{part}Area']['value'] > 0 and
                        fit['max'][f'headOverLanding{part}']['value'] == 0 and
                        fit['min'][f'landing{part}Gap']['value'] >= {'Trim': 1, 'Knot': 28, 'Brooch': 8}[part],
                        f'{filename} landing {part}')
    cuffs = load(QA / 'cuff-shading.json')
    for report, frames in ((cuffs, (1, 2, 5.5, 7)), (cuffs['jump'], (5.5, 6.25, 6.5, 7))):
        require(report['samples'] == len(report['rows']) == 40 and
                {(r['look'], r['frame'], r['flip']) for r in report['rows']} ==
                {(s, f, flip) for s in styles for f in frames for flip in (False, True)} and
                max(r['peak'] for r in report['rows']) == report['peak'] <= 16, 'cuff shading')
    boots = load(QA / 'boot-visibility.json')
    require(len(boots) == 2 * len(styles) and
            {(case['look'], case['flip']) for case in boots} ==
            {(s, flip) for s in styles for flip in (False, True)} and
            all(len(case['samples']) == 33 and
                all(row['f'] == i / 8 - 1 for i, row in enumerate(case['samples'])) and
                case['samples'][8]['fraction'] > .97 and case['samples'][24]['fraction'] > .6 and
                len(case.get('tuck', [])) == 97 and
                all(row['f'] == 6 + i / 8 and row['fraction'] > .50 and
                    0 < row['visible'] <= row['exposed'] and
                    abs(row['visible'] / row['exposed'] - row['fraction']) <= .0000051
                    for i, row in enumerate(case['tuck'])) and
                case['tuck'][8]['fraction'] > .985 and case['tuck'][16]['fraction'] > .68 and
                all(s['visible'] > 1180 and s['exposed'] > 2280 and
                    (not i or abs(s['visible'] - case['tuck'][i-1]['visible']) < 125)
                    for i, s in enumerate(case['tuck'][:49])) and
                case['tuck'][24]['fraction'] > .525 and case['tuck'][40]['fraction'] > .66 and
                all(s['fraction'] > .98 and s['visible'] > 2280 and s['exposed'] > 2300
                    for s in case['tuck'][64:73]) and
                all(abs(a['fraction'] - b['fraction']) < .055
                    for a, b in zip(case['tuck'], case['tuck'][1:])) and
                (case['look'] != 'chalk-sailor' or
                 (abs(case['outline'][0] - 159) <= 20 and abs(case['outline'][1] - 98) <= 53))
                for case in boots), 'trailing boot through takeoff and tuck in both directions')
    hands = load(QA / 'hand-visibility.json')
    reach = [hands, *hands['others']]
    require([case['look'] for case in reach] == styles and
            all(len(case['impact']) == 81 and
                all(row['klingFrame'] == 74 + i / 8 and row['near'] >= .999 and row['far'] >= .99
                    for i, row in enumerate(case['impact'])) for case in reach),
            'hands through approach and landing')
    sequence = load(QA / 'sequence-ui.json')
    saved = sequence['downloads']
    require(sequence['htmlSHA256'] == studio and sequence['passed'] and not sequence['errors'] and
            len(sequence['checks']) == 41 and sum(d['file'].endswith('.png') for d in saved) == 49 and
            all({(d['sequence'], d['flip']) for d in saved if d['file'].endswith(f'-jump-{frame:02}.png')} ==
                {(True, True), (False, False)} for frame in (*range(1, 23), 26, 28)),
            'sequence steps, cuts and PNGs')
    for kind in ('gif', 'pack'):
        item = exports['downloads'][kind]
        require([d['sha256'] for d in saved if d['sequence'] and d['file'] == item['filename']] ==
                [item['sha256']], f'sequence {kind} differs from standalone export')
    print('Verified UI, touch, five packs, PNG/GIF, live switches, decode pressure, pending controls, bounds and garments', flush=True)


def movie(tmp):
    path = OUT / 'Astra-V3-vs-Kling.mp4'
    reel = load(QA / 'reel.json')
    digest = sha(path)
    require(reel['indexSHA256'] == sha(ROOT / 'index.html') and reel['sha256'] == digest,
            'movie or build changed since rendering, run npm run reel')
    info = json.loads(run('ffprobe', '-v', 'error', '-count_frames', '-show_streams',
                          '-show_chapters', '-of', 'json', path))
    video, = [s for s in info['streams'] if s['codec_type'] == 'video']
    require((video['width'], video['height']) == (1920, 1080) and
            int(video['nb_read_frames']) == int(video['nb_frames']) == 934 and
            Fraction(video['r_frame_rate']) == Fraction(video['avg_frame_rate']) == 24 and
            abs(float(video['duration']) - 934/24) < .001, 'video dimensions, fps or duration')
    starts = [0, 458, 530, 642, 754]
    require(reel['chapterStartFrames'] == starts and
            len(info['chapters']) == 5, 'chapter count and schedule')
    samples = []
    chapters = ['全身动作', '跑步摆臂', '跳跃收腿', '起跳与落地神态', '领口与袖口']
    for ch, first, end, title in zip(info['chapters'], starts, starts[1:] + [934], chapters):
        require(ch['tags']['title'] == title, f'chapter title {first}')
        require(abs(float(ch['start_time']) - first/24) <= .001 and
                abs(float(ch['end_time']) - end/24) <= .001, f'chapter timing {first}')
        samples.extend([first, (first+end)//2, end-1])
    # Decode once, including frame 933. Cover the first outfit's two distinct
    # runs and jump, then check both swing extremes for all five outfits.
    cuts = [47, 48, 66, 79, 84, 97, 101, 102, 108, 113, 117, 118, 119, 129, 130]
    cuffs = [754 + look*36 + pose*2 for look in range(5) for pose in (4, 13)]
    sheets = [('movie-check.jpg', samples, 480, 3),
              ('transitions-check.jpg', cuts, 640, 3),
              ('garments-check.jpg', cuffs, 768, 2)]
    filters = ['[0:v:0]split=3[base][cut][cuff]']
    outputs = []
    for src, (name, frames, width, columns) in zip(('base', 'cut', 'cuff'), sheets):
        select = '+'.join(f'eq(n,{n})' for n in frames)
        filters.append(f"[{src}]select='{select}',scale={width}:-2,tile={columns}x5[{src}out]")
        outputs.extend(['-map', f'[{src}out]', '-q:v', '2', '-threads', '1', '-update', '1', tmp / name])
    run('ffmpeg', '-v', 'error', '-xerror', '-err_detect', 'explode', '-i', path,
        '-filter_complex_threads', '2', '-filter_complex', ';'.join(filters), *outputs)
    for name, frames, width, columns in sheets:
        sheet = tmp / name
        require(sheet.stat().st_size > 0, name)
        sheet.replace(QA / name)
    info.update(sha256=digest, contactSheetFrames=samples,
                transitionFrames=cuts, garmentFrames=cuffs)
    report = tmp / 'video.json'
    report.write_text(json.dumps(info, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    report.replace(QA / report.name)
    print('Verified 934 decoded frames and 5 chapters', flush=True)


def package(tmp, verify_build=False):
    files = {ROOT / name for name in ('README.md', 'THIRD-PARTY.txt', 'index.html',
             'package.json', 'package-lock.json', 'out/Astra-Solo.html', 'night/PROGRESS.md',
             'qa/exports/report.json', 'qa/movie-check.jpg', 'qa/transitions-check.jpg', 'qa/garments-check.jpg',
             'out/Astra-Contacts.png', 'out/Astra-Looks.png', 'qa/ui-desk.png', 'qa/ui-mobile.png')}
    for folder in (ROOT / 'src', ROOT / 'tools', ASSETS):
        files.update(p for p in folder.rglob('*') if p.is_file() and
                     '__pycache__' not in p.parts and p.suffix != '.pyc' and not p.name.startswith('.'))
    files.update((ROOT / 'night').glob('*.json'))
    for version in ('initial', 'v2'):
        folder = QA / 'review' / version
        files.add(folder / 'character.js')
        files.update(folder.glob('*.js'))
    files.update(p for p in QA.iterdir() if p.is_file() and
                 p.suffix in {'.js', '.cjs', '.mjs', '.py', '.json', '.csv', '.md', '.txt'})
    for name in ('ui-versions.png', 'ui-jump.png', 'ui-solo.png', 'mobile-320.png', 'mobile-568.png',
                 'fitting.png', 'kinetics-jump.png', 'kinetics-run.png'):
        if (QA / name).is_file():
            files.add(QA / name)
    archive = tmp / 'Astra-V3-Source.zip'
    with ZipFile(archive, 'w') as z:
        for file in sorted(files):
            method = ZIP_STORED if file.suffix in {'.webp', '.jpg', '.png'} else ZIP_DEFLATED
            z.write(file, file.relative_to(ROOT).as_posix(), compress_type=method)
    with ZipFile(archive) as z:
        bad = z.testzip()
        require(bad is None and len(z.infolist()) == len(files), f'ZIP integrity {bad}')
        if verify_build:
            work = tmp / 'unpacked'
            z.extractall(work)
            # Do not let prebuilt pages in the ZIP stand in for build outputs.
            for name in ('index.html', 'out/Astra-Solo.html'):
                (work / name).unlink()
            subprocess.run(['node', 'tools/build.cjs'], cwd=work, check=True)
            for name in ('index.html', 'out/Astra-Studio.html', 'out/Astra-Solo.html'):
                require(sha(work / name) == sha(ROOT / name), f'ZIP rebuild {name}')
            print('Verified all three rebuilt pages from extracted ZIP', flush=True)
    dest = archive.replace(OUT / archive.name)
    print(dest.name, len(files), 'files', dest.stat().st_size, 'bytes', sha(dest))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify-build', action='store_true',
                        help='rebuild the extracted sources with the installed Node dependencies')
    parser.add_argument('--verify-downloads', action='store_true',
                        help='require the actual PNGs, GIFs, packs and final character bundle')
    args = parser.parse_args()
    browser_checks(args.verify_downloads)
    references()
    with TemporaryDirectory(dir=OUT) as work:
        movie(Path(work))
        package(Path(work), verify_build=args.verify_build)
