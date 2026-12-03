#!/usr/bin/env python3
import json
from studio_shoulder_release import ROOT,FOLDER,sha,current_catalog

rows=[]
for group in ['day','evening']:
    for record in json.loads((FOLDER/f'release-{group}.json').read_text())['items']:
        path=FOLDER/'authoring'/record['id']/'audit.json'
        row={k:record[k]for k in ['id','previousId','character','group','slot','url','sha256','bytes','baseline']}
        row['audit']={'file':str(path.relative_to(ROOT)),'sha256':sha(path)}
        rows.append(row)
assert len(rows)==16
release={'format':'gathria-studio-side-shoulder-revisions','version':1,'previousCatalogSha256':sha(ROOT/'docs/kling-studio-side/catalog.json'),'items':rows}
for name,value in [('release.json',release),('catalog.json',current_catalog(rows))]:
    (FOLDER/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
helper=ROOT/'scripts/studio_shoulder_release.py'
text=helper.read_text();assert "REGISTRY_SHA='PENDING_PUBLICATION'" in text
helper.write_text(text.replace("REGISTRY_SHA='PENDING_PUBLICATION'",f"REGISTRY_SHA='{sha(FOLDER/'release.json')}'"))
print(json.dumps({'newArchives':len(rows),'catalog':str(FOLDER/'catalog.json')}))
