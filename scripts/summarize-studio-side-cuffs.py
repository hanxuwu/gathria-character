#!/usr/bin/env python3
import json
from pathlib import Path
from studio_cuff_release import ROOT,FOLDER,sha,verify_cuff_release
def read(p):return json.loads(p.read_text())
rows=verify_cuff_release()
runtime=[read(FOLDER/'acceptance'/f'summary-studio-{g}.json')for g in ['day','evening']]
assert all(r['allTechnicalChecksPassed']for r in runtime)and sum(r['nativeFrames']for r in runtime)==1712
ui=read(FOLDER/'ui/report.json');assert ui['passed']and len(ui['selections'])==16 and len(ui['roundTrips'])==1
assert ui['roundTrips'][0]['allIndependentPackFramesPixelExact']==107
assert len(ui['legacyEditions'])==2 and all(r['nativePngExact']and r['presetSelectable']and r['newClothingRequests']==0 for r in ui['legacyEditions'])
gif=read(FOLDER/'review/presentation.json');assert len(gif['outputs'])==4
for r in gif['outputs']:assert sha(ROOT/r['file'])==r['sha256']
before=read(ROOT/'artwork/kling-studio-side/preserved-baseline.json')['assets']+read(ROOT/'artwork/kling-studio-side/accepted-additions.json')['additions']
before.extend({'path':r['url'].lstrip('/'),'sha256':r['sha256']}for r in read(ROOT/'docs/kling-studio-shoulders/release.json')['items'])
assert len(before)==252
for r in before:assert sha(ROOT/r['path'])==r['sha256']
catalog=read(FOLDER/'catalog.json');items={i['id']:i for g in catalog['groups']for i in g['items']}
built={sha(p):str(p.relative_to(ROOT))for p in (ROOT/'dist/assets').glob('studio32-side-*.zip')}
for item in items.values():assert item['sha256']in built
logs=Path('/tmp/studio-edge-study')
assert '29 passed' in (logs/'unit.log').read_text()
assert '2 passed' in (logs/'e2e.log').read_text()
assert 'built in' in (logs/'build.log').read_text()
assert read(logs/'pixels.json')['passed']
audits=[read(ROOT/r['audit']['file'])for r in read(FOLDER/'release.json')['items']]
report={'format':'gathria-studio-cuff-verification','version':1,'technicalChecksPassed':True,'newShirtArchives':16,'nativeFramesSavedReopenedAndIndependentlyExported':1712,'preservedPreviousArchivesByteExact':252,'builtCurrentArchivesByteExact':len(items),'sourceAndSharedRegistrationUnchanged':True,'headAndHandsUnchanged':True,'ownershipAndAlpha':'Locally revised only within source-bound scope.json; not asserted globally unchanged.','noOriginalTankReexposed':True,'changedPixelsAcrossAllOutfits':sum(f['changedPixels']for a in audits for f in a['frames']),'enclosedHolePixelsPerOutfit':sum(f['closedHolePixels']for f in audits[0]['frames']),'catalogUnitTests':29,'preservationFixtureTests':23,'browserRegressions':2,'actualUiSelections':16,'actualUiMixedExportFrames':107,'legacyEditions':ui['legacyEditions'],'gifOutputs':gif['outputs'],'visualReview':{'status':'bounded-improvement-with-remaining-limits','reviewed':'Sixteen shirts at difficult native poses, decoded representative running/jumping GIFs, and actual mixed-hair workbench output.','improved':['Enclosed exposed-skin pinholes in raised-arm cloth are covered together with their dark borders.','Small cuff notches and corners are rounded without releasing original tank coverage.','V2 shoulder material and unchanged surrounding garment details remain.'],'remaining':['Large inherited sleeve shapes and deeply crouched cloth compression need separate painted fitting.','Original collar corners and source video blur remain.','This is not cloth simulation or an assertion that every arbitrary mix is visually perfect.']},'evidenceSha256':{str(p.relative_to(ROOT)):sha(p)for p in [FOLDER/'release.json',FOLDER/'scope.json',FOLDER/'ui/report.json',FOLDER/'review/presentation.json',*[FOLDER/'acceptance'/f'summary-studio-{g}.json'for g in ['day','evening']]]}}
(FOLDER/'verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'passed':True,'outfits':16,'nativeFrames':1712,'previousArchivesPreserved':252}))
