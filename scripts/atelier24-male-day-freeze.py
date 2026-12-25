#!/usr/bin/env python3
"""Bind approved native prototypes to final immutable 88-frame garment ZIPs."""
from pathlib import Path
import hashlib,json,shutil
ROOT=Path(__file__).resolve().parents[1]
DOCS=ROOT/'docs/kling-atelier-24/male-day'
PREP=Path('/tmp/atelier24-male-day/prepared')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def main():
 release=json.loads((DOCS/'release.json').read_text());assert len(release['items'])==6
 checks=json.loads((DOCS/'archive-checks.json').read_text());assert checks['passed']and checks['nativeFrames']==528
 assert checks['releaseSha256']==sha(DOCS/'release.json')
 rows=[]
 for item in release['items']:
  gid=item['id'];assert sha(ROOT/item['file'])==item['sha256'];assert item['nativeFrames']==88
  assert sha(ROOT/item['donor']['file'])==item['donor']['sha256']
  assert sha(ROOT/item['definition']['file'])==item['definition']['sha256']
  prepared=Path('/tmp/atelier24-male-day/refinement') if item.get('authoring',{}).get('driverFile')=='scripts/atelier24-male-day-refine.py' else PREP
  before=json.loads((prepared/'prototype'/gid/'audit.json').read_text());after=json.loads((prepared/'full'/gid/'audit.json').read_text());full={r['frameId']:r for r in after['frames']};frames=[]
  assert len(before['frames'])==14 and len(after['frames'])==88
  for r in before['frames']:
   fid=r['frameId'];actual=full[fid]
   for field in ['rgbaSha256','ownershipSha256','clothingOnlyCompositeSha256']:assert r[field]==actual[field],(gid,fid,field)
   first=prepared/'prototype'/gid/f'native-{fid}.png';last=prepared/'full'/gid/f'native-{fid}.png';assert first.read_bytes()==last.read_bytes(),(gid,fid,'preview PNG changed')
   frames.append({'frameId':fid,'pngSha256':sha(last),'rgbaSha256':actual['rgbaSha256'],'ownershipSha256':actual['ownershipSha256']})
  native=DOCS/'native';native.mkdir(exist_ok=True)
  for fid in [0,86]:
   source=prepared/'full'/gid/f'native-{fid}.png';target=native/f'{gid}-{fid:03}.png'
   if target.exists():assert target.read_bytes()==source.read_bytes()
   else:shutil.copyfile(source,target)
  rows.append({'id':gid,'finalAssetSha256':item['sha256'],'prototypeNativeDirectory':str(prepared/'prototype'/gid),'fullNativeDirectory':str(prepared/'full'/gid),'all14ApprovedNativePngsByteExact':True,'frames':frames})
 report={'version':1,'passed':True,'group':'male-day','looks':6,'nativePrototypeFrames':84,'fullGarmentFrames':528,'releaseSha256':sha(DOCS/'release.json'),'currentBaseAuthorToolSha256':sha(ROOT/'scripts/atelier24-male-day-build.py'),'refinementDriverSha256':sha(ROOT/'scripts/atelier24-male-day-refine.py'),'historicalDriverHashNotAssertedForOriginalFour':True,'checkerSha256':sha(Path(__file__)),'method':'Read full atlases independently with archive-checks.json, then bind approved prototype RGBA/ownership/native PNGs to the final complete banks. The two refined banks capture their actual driver hash at invocation in authoring; the original four did not capture historical driver bytes at invocation, so the current reference tool hash is not represented as their historical producer hash. Browser/CharacterPack export acceptance is separate.','items':rows}
 (DOCS/'prototype-full-match.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps({'releaseSha256':report['releaseSha256'],'nativePngsExact':84,'assetBytes':sum(i['bytes']for i in release['items'])},indent=2))
if __name__=='__main__':main()
