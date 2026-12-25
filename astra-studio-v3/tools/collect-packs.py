"""Collect the five validated, unchanged CharacterPacks into one download."""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo
import json

from release import ROOT, QA, OUT, require, sha


def collect():
    report = json.loads((QA / 'exports/report.json').read_bytes())
    require(report['passed'] and report['htmlSHA256'] == sha(OUT / 'Astra-Studio.html'),
            'export again from the current build with node qa/test-exports.cjs')
    styles = json.loads((ROOT / 'assets/kling/index.json').read_bytes())['styles']
    require(len(styles) == 5 and set(styles) == report['outfits'].keys(), 'outfit list')
    guide = ['Astra V3 · 五套服装', '',
             '请先解压外层 ZIP，再选取单个服装的 ZIP 交给支持 CharacterPack V3 的读取器。',
             '每套有 112 帧，按 24 FPS 播放。待机 48 帧，行走和跑步各 18 帧，跳跃 28 帧。',
             '各包共用脚底锚点 (256, 710)。原生朝右，向左时水平镜像。',
             '包内为渲染好的动作帧。需实时换装和对照时，请打开另行提供的 Astra-Studio.html。', '']
    with TemporaryDirectory(dir=OUT) as work:
        download = Path(work) / 'Astra-V3-Characters.zip'
        expected = {}
        with ZipFile(download, 'w') as archive:
            for style in styles:
                row = report['outfits'][style]
                name = f'astra-{style}-v3.zip'
                digest = row['archive']['sha256']
                data = (QA / 'exports' / style / 'character.zip').read_bytes()
                require(row['archive']['filename'] == name and sha256(data).hexdigest() == digest
                        and row['pack']['frameCount'] == 112 and row['pack']['version'] == 3,
                        f'wrong or stale file for {style}')
                archive.writestr(ZipInfo(name), data)
                expected[name] = digest
                guide.append(f"{row['name']}   {name}")
            archive.writestr(ZipInfo('README.txt'), ('\n'.join(guide) + '\n').encode('utf-8'))
        with ZipFile(download) as archive:
            require(archive.testzip() is None and len(archive.namelist()) == 6, 'archive CRC')
            for name, digest in expected.items():
                require(sha256(archive.read(name)).hexdigest() == digest, name)
        dest = download.replace(OUT / download.name)
        print(dest.name, dest.stat().st_size, 'bytes', sha(dest))


if __name__ == '__main__':
    collect()
