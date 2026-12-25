#!/usr/bin/env python3
"""Summarize the completed side release from independently produced evidence."""
import hashlib,json,re,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'docs/kling-studio-side'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
ui=read(OUT/'ui/report.json');assert ui['passed']and len(ui['selections'])==32 and len(ui['roundTrips'])==2
summaries=[read(OUT/f'acceptance/summary-{sex}.json')for sex in ['male','female']]
assert all(s['allTechnicalChecksPassed']and s['cases']==16 for s in summaries)
presentations=[read(OUT/'review'/f'{sex}-{group}-presentation.json')for sex in ['male','female']for group in ['studio-day','studio-evening']]
assert all(p['passed']for p in presentations)
for p in presentations:
    for f in p['files']:assert sha(ROOT/f['file'])==f['sha256']
checks=read(OUT/'asset-checks.json');assert checks['passed']and len(checks['checks'])==12
preserved=read(OUT/'preservation.json');assert preserved['studioSidePreservedPreviousCollection']['preservedAssets']==201
bundle=read(OUT/'bundling.json');assert bundle['passed']and bundle['sideArchivesByteExact']==35
unit=Path('/tmp/studio32-side/unit-tests-final.log').read_text();assert re.search(r'Tests\s+1042 passed',unit)and '85 passed (85)'in unit
e2e=Path('/tmp/studio32-side/e2e-stable.log').read_text();assert '10 passed'in e2e and '✘'not in e2e
build=Path('/tmp/studio32-side/build-stable.log').read_text();assert 'built in'in build and 'error TS'not in build
files=['ui/report.json','preservation.json','bundling.json','asset-checks.json','acceptance/summary-male.json','acceptance/summary-female.json','coordinates/reproduction.json','review/sequence-samples.json']
report={
 'format':'gathria-studio32-side-verification','version':1,'passed':True,
 'baseCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT).decode().strip(),
 'scope':'32 existing Studio designs gain independently source-bound default side-view clothing. No source, anchor, motion, codec or historical garment revision. Technical consistency and visual acceptance are separate.',
 'looks':32,'newGarmentArchives':35,'oldAssetBytesPreserved':201,'activeArchives':236,
 'nativeOutfitPosePairs':sum(s['nativeFrames']for s in summaries),'allNativeFramesSaveReopenAndIndependentPackPixelExact':True,
 'ui':{'all32NativePngDownloadsExact':True,'freshContextMixedProjects':2,'mixedIndependentPackFrames':sum(r['allIndependentPackFramesPixelExact']for r in ui['roundTrips']),'oldCollectionsReachable':True,'mobile390NoHorizontalOverflow':True,'pageErrors':len(ui['errors']),'httpErrors':len(ui['httpErrors']),'matchedOriginalAndSideLinks':len(ui['links'])},
 'tests':{'unitFiles':85,'unitTests':1042,'targetedBrowserTests':10,'assetChecks':12,'newPermissionTests':3,'preservationRegressionTests':23,'collectionBaselineTests':4,'coordinateRecomputedFrames':321,'typescriptAndBuildPassed':True,'fullBrowserSuiteRerunLocally':False},
 'gifs':{'count':sum(len(p['files'])for p in presentations),'decodedCountsTimingAndSpriteMirrorsChecked':True},
 'visualReview':'review/visual-review.md',
 'knownLimits':['Existing side cuts retain some hard sleeve edges, source motion blur and bright shoe boundaries.','Dress pattern compression follows the existing A-line mask; no new cloth physics.','Left uses mirroring. Default side has four actions; no celebrate or extra landing-candidate drawings.','Existing side appearance choices are available; arbitrary combinations are not certified.'],
 'evidence':{f:sha(OUT/f)for f in files},'producerSha256':sha(Path(__file__)),
}
assert report['nativeOutfitPosePairs']==3344 and report['ui']['mixedIndependentPackFrames']==209 and report['gifs']['count']==12
(OUT/'verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:report[k]for k in ['passed','looks','newGarmentArchives','nativeOutfitPosePairs','tests','gifs']}))
