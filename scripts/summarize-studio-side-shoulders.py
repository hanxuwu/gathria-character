#!/usr/bin/env python3
"""Assemble completed checks without treating technical consistency as art approval."""
import hashlib
import json
from pathlib import Path
from studio_shoulder_release import ROOT,FOLDER,verify_shoulder_release

def read(path):return json.loads(path.read_text())
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

rows=verify_shoulder_release()
summaries=[read(FOLDER/'acceptance'/f'summary-studio-{g}.json')for g in ['day','evening']]
assert all(s['allTechnicalChecksPassed']for s in summaries)
assert sum(s['cases']for s in summaries)==16 and sum(s['nativeFrames']for s in summaries)==1712
ui=read(FOLDER/'ui/report.json');assert ui['passed'] and len(ui['selections'])==16 and len(ui['roundTrips'])==1
assert ui['roundTrips'][0]['allIndependentPackFramesPixelExact']==107
assert ui['legacyV1']=={'presetStillSelectable':True,'nativePngExact':True,'newClothingRequests':0}
presentation=read(FOLDER/'review/presentation.json');assert len(presentation['outputs'])==4
for item in presentation['outputs']:assert sha(ROOT/item['file'])==item['sha256']
bundle=read(FOLDER/'bundling.json');assert bundle['passed'] and bundle['currentArchivesByteExact']==35
assert sha(ROOT/'dist/workbench.html')==bundle['builtEntrySha256']
for item in bundle['items']:assert sha(ROOT/item['builtFile'])==item['sha256']
before=read(ROOT/'artwork/kling-studio-side/preserved-baseline.json')['assets']+read(ROOT/'artwork/kling-studio-side/accepted-additions.json')['additions']
assert len(before)==236
for item in before:assert sha(ROOT/item['path'])==item['sha256']
logs=Path('/tmp/shoulder-study')
unit=(logs/'unit.log').read_text();retry=(logs/'unit-retry.log').read_text();e2e=(logs/'e2e.log').read_text();build=(logs/'build.log').read_text()
assert '1043 passed (1044)' in unit and 'Test timed out in 5000ms' in unit
assert '6 passed (6)' in retry and '1 passed (1)' in retry
assert '2 passed' in e2e and 'built in' in build
result={
 'format':'gathria-studio-shoulder-verification','version':1,'technicalChecksPassed':True,
 'scope':'Sixteen male Studio side shirts. Source frames, original-view outfits, female outfits and garment alpha/ownership unchanged.',
 'newShirtArchives':len(rows),'preservedPreviousArchivesByteExact':len(before),
 'allNativeFramesSavedReopenedAndIndependentlyExported':1712,
 'sourceAndRegistrationByteExact':True,'headAndHandsExact':True,'ownershipAndAlphaExact':True,
 'unitTests':{'uniqueCases':1044,'initialPassed':1043,'initialTimeouts':1,'timeoutFile':'src/wardrobe/neckline-permissions.test.ts','isolatedRerunPassedCases':6,'rerunPassedFiles':1,'note':'One existing 5-second test timed out during parallel asset validation; the complete affected file passed in isolation. No timeout setting or test expectation was relaxed.'},
 'browserRegressionCasesPassed':2,'actualUiSelectedAndDownloadedLooks':16,
 'actualUiMixedProjectSavedReopenedAndExportedFrames':107,'oldV1SaveUsableWithoutUpgradeOrFetch':ui['legacyV1'],
 'builtCurrentArchivesByteExact':35,'gifs':presentation['outputs'],
 'visualReview':{'status':'bounded-improvement-with-known-limits','reviewed':'All sixteen shirts at standing/walking/running/crouched/raised key poses; actual decoded GIF samples for three representative designs and full run-jump-run sequences. Actual built UI screenshot with existing hair and alternate trousers.','improvements':['Removed stretched collar-row stripes across raised shoulder caps.','Continued sleeve cloth across the visible cap and softened the material junction within existing coverage.','Retained contrasting sleeve fabrics and front collar/placket details.'],'remaining':['Existing sleeve silhouette/cuff corners and small axilla gaps are unchanged.','Deep-crouch texture compression and source blur remain.','No claim of cloth physics or exhaustive visual certification of every frame and arbitrary mix.']},
 'evidenceSha256':{str(p.relative_to(ROOT)):sha(p)for p in [FOLDER/'release.json',FOLDER/'catalog.json',FOLDER/'bundling.json',FOLDER/'ui/report.json',FOLDER/'review/presentation.json',*[FOLDER/'acceptance'/f'summary-studio-{g}.json'for g in ['day','evening']]]},
}
(FOLDER/'verification.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'passed':True,'outfits':16,'nativeFrames':1712,'uiFrames':107,'gifs':4,'previousArchivesExact':236}))
