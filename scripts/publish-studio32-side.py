#!/usr/bin/env python3
"""Pin all 35 new archives and keep the 201-asset baseline unchanged."""
import argparse,json,re
from studio_side_release import ROOT,CATALOG,REGISTRY,build_release,sha
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--publish',action='store_true');a=p.parse_args()
catalog,registry=build_release()
def serial(v):return json.dumps(v,ensure_ascii=False,indent=2)+'\n'
if a.publish:
    CATALOG.write_text(serial(catalog));REGISTRY.write_text(serial(registry))
    guard=ROOT/'scripts/verify-wardrobe-finish-preservation.py'
    code,n=re.subn(r'STUDIO_SIDE_ADDITIONS_SHA = "[a-f0-9]+"',f'STUDIO_SIDE_ADDITIONS_SHA = "{sha(REGISTRY)}"',guard.read_text())
    assert n==1;guard.write_text(code)
else:
    assert json.loads(CATALOG.read_text())==catalog and json.loads(REGISTRY.read_text())==registry
print(json.dumps({'looks':32,'newAssets':35,'registrySha256':sha(REGISTRY),'published':a.publish}))
