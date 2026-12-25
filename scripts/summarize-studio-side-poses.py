#!/usr/bin/env python3
"""Summarize completed production, browser, artifact and immutable-baseline checks."""
import json
from pathlib import Path
from studio_pose_release import ROOT,FOLDER,sha,verify_pose_release

def read(p):return json.loads(p.read_text())
rows=verify_pose_release()
runtime=[read(FOLDER/'acceptance'/f'summary-studio-{g}.json')for g in ['day','evening']]
assert all(r['allTechnicalChecksPassed']for r in runtime)and sum(r['nativeFrames']for r in runtime)==1712
ui=read(FOLDER/'ui/report.json')
assert ui['passed']and len(ui['selections'])==16 and len(ui['roundTrips'])==1
assert ui['roundTrips'][0]['allIndependentPackFramesPixelExact']==107
assert ui['roundTrips'][0]['pausedJumpLeftFrame4Restored']
assert all(r['changedJumpPose67PngBytesExact']for r in ui['selections'])
assert len(ui['legacyEditions'])==3 and all(r['nativePngExact']and r['presetSelectable']and r['newClothingRequests']==0 for r in ui['legacyEditions'])
gif=read(FOLDER/'review/presentation.json');assert len(gif['outputs'])==3
for r in gif['outputs']:assert sha(ROOT/r['file'])==r['sha256']
before=read(ROOT/'artwork/kling-studio-side/preserved-baseline.json')['assets']+read(ROOT/'artwork/kling-studio-side/accepted-additions.json')['additions']
for folder in ['kling-studio-shoulders','kling-studio-cuffs']:
 before.extend({'path':r['url'].lstrip('/'),'sha256':r['sha256']}for r in read(ROOT/f'docs/{folder}/release.json')['items'])
assert len(before)==268
for r in before:assert sha(ROOT/r['path'])==r['sha256']
items={i['id']:i for g in read(FOLDER/'catalog.json')['groups']for i in g['items']}
built={sha(p)for p in (ROOT/'dist/assets').glob('studio32-side-*.zip')}
for i in items.values():assert i['sha256']in built
logs=Path('/tmp/studio-pose-fit')
assert '31 passed' in (logs/'unit.log').read_text()
assert '2 passed' in (logs/'e2e.log').read_text()
assert 'built in' in (logs/'build.log').read_text()
assert read(logs/'pixels.json')['passed']
audits=[read(ROOT/r['audit']['file'])for r in read(FOLDER/'release.json')['items']]
assert all(len(r['frames'])==33 and len(r['unchangedFrames'])==74 for r in audits)
report={'format':'gathria-studio-pose-fit-verification','version':1,'technicalChecksPassed':True,'newShirtArchives':16,'nativeFramesSavedReopenedAndIndependentlyExported':1712,'revisedPosePairs':528,'unchangedPosePairs':1184,'preservedPreviousArchivesByteExact':268,'builtCurrentArchivesByteExact':len(items),'sourceAndSharedRegistrationUnchanged':True,'headAndHandsUnchanged':True,'noOriginalTankReexposed':True,'changedPixelsAcrossAllOutfits':sum(f['changedPixels']for a in audits for f in a['frames']),'catalogUnitTests':31,'browserRegressions':2,'actualUiSelections':16,'actualUiMixedExportFrames':107,'legacyEditions':ui['legacyEditions'],'gifOutputs':gif['outputs'],'visualReview':{'status':'bounded-improvement-with-remaining-limits','reviewed':'Difficult poses in sixteen shirts, consecutive representative jump poses, decoded production GIFs and actual mixed-hair workbench output.','improved':['Visible left sleeve follows the native upper arm with a curved cuff, removing large rectangular cuts.','Old distal sleeve pixels restore source skin without a detached cloth stripe.','Lower torso UV reaches the visible hem instead of repeating a clamped waist row.'],'remaining':['Right/far sleeve and old collar corners remain.','Some root fabric folds and deep crouch compressions still need manual finishing.','Source video blur remains; second-hop native poses91–106 are intentionally unchanged.','This is not cloth simulation or universal visual acceptance.']},'evidenceSha256':{str(p.relative_to(ROOT)):sha(p)for p in [FOLDER/'release.json',FOLDER/'scope.json',FOLDER/'ui/report.json',FOLDER/'review/presentation.json',*[FOLDER/'acceptance'/f'summary-studio-{g}.json'for g in ['day','evening']]]}}
(FOLDER/'verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'passed':True,'outfits':16,'nativeFrames':1712,'unchangedPosePairs':1184,'previousArchivesPreserved':268}))
