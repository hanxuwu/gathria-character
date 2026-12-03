#!/usr/bin/env python3
import json
from studio_cuff_release import ROOT,FOLDER,sha,catalog
rows=[]
for path in sorted((FOLDER/'release').glob('*/audit.json')):
    proof=json.loads(path.read_text())
    row={k:proof[k]for k in ['id','previousId','character','group','slot','url','sha256','bytes','baseline']}
    row['audit']={'file':str(path.relative_to(ROOT)),'sha256':sha(path)};rows.append(row)
assert len(rows)==16
value={'format':'gathria-studio-side-cuff-revisions','version':1,'previousCatalogSha256':sha(ROOT/'docs/kling-studio-shoulders/catalog.json'),'scopeSha256':sha(FOLDER/'scope.json'),'items':rows}
for name,v in [('release.json',value),('catalog.json',catalog(rows))]:(FOLDER/name).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
p=ROOT/'scripts/studio_cuff_release.py';s=p.read_text();assert "REGISTRY_SHA='PENDING_PUBLICATION'"in s;p.write_text(s.replace("REGISTRY_SHA='PENDING_PUBLICATION'",f"REGISTRY_SHA='{sha(FOLDER/'release.json')}'"))
print('Published sixteen distinct V3 cuff revisions')
