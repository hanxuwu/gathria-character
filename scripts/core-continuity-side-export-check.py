#!/usr/bin/env python3
"""Independently decode actual delivered GIF timing and exported pack metadata."""
import json,math,hashlib,zipfile
from pathlib import Path
from PIL import Image
R=Path(__file__).resolve().parents[1];O=R/'docs/core-look-continuity/side';T=Path('/tmp/core-continuity-side')
sha=lambda b:hashlib.sha256(b).hexdigest()
r=json.loads((O/'runtime-report.json').read_text());p=json.loads((O/'presentation.json').read_text());assert r['candidateSha256']==p['candidateSha256']==sha((R/r['candidatePath']).read_bytes())
with zipfile.ZipFile(T/'female.character.zip') as z:manifest=json.loads(z.read('manifest.json'))
with zipfile.ZipFile(R/'docs/kling-side-workspace/assets/female.source.zip') as z:source=json.loads(z.read('manifest.json'))
assert sha((T/'female.character.zip').read_bytes())==r['characterPackSha256'];assert manifest['anchor']==source['anchor'];assert [f['id'] for f in manifest['frames']]==[f['id'] for f in source['frames']]
files=[]
for row in r['runGifs']:files.append((row,len(r['gameplayMotion']['actions']['run']['frames']),True))
for row in r['flowGifs']:files.append((row,len(r['sequence']['frames']),False))
for phase in r['phaseFlows']:
 for row in phase['gifs']:files.append((row,len(phase['frames']),False))
for row in p['outputs']:files.append((row,len(row['frames']),row['loop']))
records=[]
for row,count,loop in files:
 path=R/row['path'];assert sha(path.read_bytes())==row['sha256'];im=Image.open(path);assert im.n_frames==count,(path,im.n_frames,count)
 assert ('loop' in im.info)==loop,(path,im.info)
 expected=[(math.floor((i+1)*100/24+.5)-math.floor(i*100/24+.5))*10 for i in range(count)];actual=[]
 for i in range(count):im.seek(i);im.convert('RGBA').load();actual.append(im.info['duration'])
 assert actual==expected,(str(path),actual,expected)
 records.append({'path':row['path'],'sha256':row['sha256'],'decodedFrames':count,'durationMs':sum(actual),'loop':loop,'everyFrameCumulativeCentisecondTimingExact':True})
report={'format':'gathria-side-continuity-independent-export-decode','version':1,'candidateSha256':r['candidateSha256'],'actualUiCapture':False,'actualCharacterPackSha256':r['characterPackSha256'],'exportedSourceFrameIdsExact':True,'anchorExact':True,'actualProductionGifs':12,'comparisonGifs':6,'gifs':records,'scope':'Decode all actual production and comparison GIFs; cumulative centisecond timing agrees with JS round, loop flags and source-position counts exact. Real pack anchor/frameIDs inspected independently; native RGBA atlas equality is recorded in runtime-report.json. This is technical export fidelity, not visual acceptance.'}
(O/'export-container-check.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({'passed':True,'gifs':len(records),'anchorExact':True}))
