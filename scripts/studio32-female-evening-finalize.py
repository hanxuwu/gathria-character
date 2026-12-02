#!/usr/bin/env python3
"""Verify frozen Studio32 evening inputs and present final approved native views."""
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs/kling-studio-32/female-evening'
ART=ROOT/'artwork/kling-studio-32/female-evening'
GENERATOR=ROOT/'scripts/studio32-female-evening-build.py'
PROTOTYPE=Path('/tmp/studio32-female-evening/prototype')

def sha(path):
 return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
 definitions=json.loads((ART/'donors.json').read_text())
 release=json.loads((OUT/'release.json').read_text())
 verification=json.loads((OUT/'full-native-verification.json').read_text())
 assert len(release['items'])==len(definitions['items'])==8
 assert verification['definitionsSha256']==sha(ART/'donors.json')=='527c4997730dfb645c15b2510c4b135da35216eddb339219aeaf8143e9b6b735'
 assert verification['generatorSha256']==sha(GENERATOR)=='e272ce3a09477e69ab95dea31f71f658257a3a1f92be00cb97d07bca1e92c795'
 assert verification['releaseSha256']==sha(OUT/'release.json')
 for item in release['items']:
  assert item['nativeFrames']==96
  approved=json.loads((OUT/'approved'/f'prototype-{item["id"]}-audit.json').read_text())
  assert approved['items'][0]['donor']['sha256']==sha(ROOT/item['donor']['file'])==item['donor']['sha256']
  assert sha(ROOT/item['file'])==item['sha256']
  full=json.loads((OUT/f'asset-{item["id"]}-audit.json').read_text())
  assert full['definitionsSha256']==approved['definitionsSha256']
  assert full['generatorSha256']==approved['generatorSha256']
  assert full['sourceTemplateSha256']==sha(ROOT/definitions['sourceTemplate'])
  assert full['fitterSha256']==sha(ROOT/'scripts/capsule24-female-common.py')=='64a7386291f93b2a35851b19a72700b15c6ac5022afa17725b298020b1becb95'
  assert len(full['items'][0]['frames'])==96
  assert all(f['alphaChanges']==f['ownershipChanges']==f['sourceOutsideOwnershipChanges']==0 for f in full['items'][0]['frames'])
  for tail in ('000-offline.png','109-offline.png','contact.png'):
   assert sha(OUT/f'{item["id"]}-{tail}')==sha(PROTOTYPE/f'{item["id"]}-{tail}')
 for fid in (0,109):
  sheet=Image.new('RGB',(1408,1120),'#ede8df');draw=ImageDraw.Draw(sheet)
  for i,item in enumerate(release['items']):
   im=Image.open(OUT/f'{item["id"]}-{fid:03}-offline.png').convert('RGBA').resize((352,528),Image.Resampling.LANCZOS)
   x,y=i%4*352,i//4*560;sheet.paste(im,(x,y+25),im)
   draw.text((x+10,y+5),item['id'].replace('studio32-','').replace('-v1','')+f' / {fid}',fill='#34443a')
  sheet.save(OUT/f'final-all-eight-{fid:03}.png')
  assert sha(OUT/f'final-all-eight-{fid:03}.png')==sha(PROTOTYPE/f'all-eight-{fid:03}.png')
 print(json.dumps({'group':'female-evening','outfits':8,'frames':768,'releaseSha256':sha(OUT/'release.json'),'allInputsStillFrozen':True,'approvedPrototypeExact':True},ensure_ascii=False))
if __name__=='__main__': main()
