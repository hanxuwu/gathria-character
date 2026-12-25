#!/usr/bin/env python3
"""Bind reviewed 14-pose prototypes to eight complete immutable garment banks."""
from pathlib import Path
import argparse,hashlib,json,shutil
ROOT=Path(__file__).resolve().parents[1]
DOCS=ROOT/'docs/kling-studio-32/male-day'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('--run',required=True);p.add_argument('--approval-reference',required=True);args=p.parse_args()
 prepared=Path('/tmp/studio32-male-day/prepared')/args.run
 release=json.loads((DOCS/'release.json').read_text());assert len(release['items'])==8
 checks=json.loads((DOCS/'archive-checks.json').read_text());assert checks['passed']and checks['nativeFrames']==704
 assert checks['releaseSha256']==sha(DOCS/'release.json')
 rows=[]
 for item in release['items']:
  gid=item['id'];assert sha(ROOT/item['file'])==item['sha256'];assert item['nativeFrames']==88
  for field in ['donor','definition']:assert sha(ROOT/item[field]['file'])==item[field]['sha256']
  driver=item['authoring'];assert sha(ROOT/driver['driverFile'])==driver['driverSha256']
  for file,digest in driver['helperSha256'].items():assert sha(ROOT/file)==digest
  before=json.loads((prepared/'prototype'/gid/'audit.json').read_text());after=json.loads((prepared/'full'/gid/'audit.json').read_text());full={r['frameId']:r for r in after['frames']};frames=[]
  assert len(before['frames'])==14 and len(after['frames'])==88
  assert before['authoring']==after['authoring']==driver
  for r in before['frames']:
   fid=r['frameId'];actual=full[fid];assert r==actual,(gid,fid,'frame authorship changed')
   first=prepared/'prototype'/gid/f'native-{fid}.png';last=prepared/'full'/gid/f'native-{fid}.png';assert first.read_bytes()==last.read_bytes(),(gid,fid,'preview PNG changed')
   frames.append({'frameId':fid,'pngSha256':sha(last),'rgbaSha256':actual['rgbaSha256'],'ownershipSha256':actual['ownershipSha256']})
  native=DOCS/'native';native.mkdir(exist_ok=True)
  for fid in [0,86]:
   source=prepared/'full'/gid/f'native-{fid}.png';target=native/f'{gid}-{fid:03}.png'
   if target.exists():assert target.read_bytes()==source.read_bytes()
   else:shutil.copyfile(source,target)
  evidence=DOCS/'approved-prototypes';evidence.mkdir(exist_ok=True)
  shutil.copyfile(prepared/'prototype'/gid/'audit.json',evidence/f'{gid}.json')
  contact=prepared/'prototype'/gid/'contact.jpg';assert contact.read_bytes()==(prepared/'full'/gid/'contact.jpg').read_bytes()
  shutil.copyfile(contact,evidence/f'{gid}-contact.jpg')
  rows.append({'id':gid,'finalAssetSha256':item['sha256'],'prototypeAuditFile':str((evidence/f'{gid}.json').relative_to(ROOT)),'approvedContactFile':str((evidence/f'{gid}-contact.jpg').relative_to(ROOT)),'approvedContactSha256':sha(contact),'prototypeNativeDirectory':str(prepared/'prototype'/gid),'fullNativeDirectory':str(prepared/'full'/gid),'all14ApprovedNativePngsByteExact':True,'actualInvocationDriverSha256':driver['driverSha256'],'frames':frames})
 report={'version':1,'passed':True,'group':'male-day','looks':8,'nativePrototypeFrames':112,'fullGarmentFrames':704,'releaseSha256':sha(DOCS/'release.json'),'approvalReference':args.approval_reference,'checkerSha256':sha(Path(__file__)),'method':'Independent full ZIP decode checked by archive-checks.json, then all reviewed prototype frame authorship records and native PNG bytes matched to final banks. Actual invocation driver/helpers and donor/definition hashes are captured and unchanged. Browser/export acceptance remains separate.','items':rows}
 (DOCS/'prototype-full-match.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps({'releaseSha256':report['releaseSha256'],'nativePngsExact':112,'assetBytes':sum(i['bytes']for i in release['items'])},indent=2))
if __name__=='__main__':main()
