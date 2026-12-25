#!/usr/bin/env python3
"""Check that each registered side ZIP is present byte-for-byte in the built app."""
import hashlib,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def sha(path):
    with path.open('rb')as f:return hashlib.file_digest(f,'sha256').hexdigest()
catalog=json.loads((ROOT/'docs/kling-studio-side/catalog.json').read_text())
expected={i['id']:i for g in catalog['groups']for i in g['items']};assert len(expected)==35
built={}
for path in (ROOT/'dist/assets').glob('studio32-side-*.zip'):
    h=sha(path);built.setdefault(h,[]).append(str(path.relative_to(ROOT)))
rows=[]
for key,item in expected.items():
    path=ROOT/item['url'].lstrip('/');assert sha(path)==item['sha256']
    assert item['sha256']in built,f'Missing or stale bundle {key}'
    rows.append({'id':key,'sha256':item['sha256'],'files':built[item['sha256']]})
report={'passed':True,'producerSha256':sha(Path(__file__)),'catalogSha256':sha(ROOT/'docs/kling-studio-side/catalog.json'),'builtEntrySha256':sha(ROOT/'dist/workbench.html'),'sideArchivesByteExact':len(rows),'rows':rows}
(ROOT/'docs/kling-studio-side/bundling.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'sideArchivesByteExact':len(rows)}))
