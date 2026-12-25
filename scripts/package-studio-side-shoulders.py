#!/usr/bin/env python3
"""Publish distinct V2 shirt archives; every V1 byte remains available."""
import argparse
import importlib.util
import io
import json
from pathlib import Path
import zipfile
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('shoulders',ROOT/'scripts/finish-studio-side-shoulders.py')
fit=importlib.util.module_from_spec(spec);spec.loader.exec_module(fit)
old=fit.old


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--group',choices=['day','evening'],required=True);args=parser.parse_args()
    ctx=old.load_context('male',registration_path=ROOT/'artwork/kling-side-expansion/templates/male.registration.json')
    geometry=old.Bank(ROOT/'docs/core-look-release/side/assets/male-shirt.garment.zip')
    rows=[r for r in old.definitions('male') if r['group']=='male-'+args.group]
    records=[]
    for row in rows:
        original_id=row['id'];before_id=original_id.replace('studio32-','studio32-side-');gid=before_id[:-2]+'v2'
        path=ROOT/f'docs/kling-studio-side/assets/male/{before_id}.zip';bank=old.Bank(path)
        output=ROOT/f'docs/kling-studio-side/assets/male/{gid}.zip';assert not output.exists(),output
        donor=(old.male_day if args.group=='day' else old.male_evening).FabricDonor(row['definitionPath'])
        pages=[p.copy() for p in bank.pages];audits=[]
        folder=fit.OUT/'authoring'/gid;folder.mkdir(parents=True,exist_ok=True)
        inputs=[path,geometry.path,row['definitionPath'],donor.path,ROOT/'scripts/finish-studio-side-shoulders.py',Path(__file__),ROOT/'scripts/build-studio32-side.py',ROOT/'scripts/prepare-kling-warm-date-male.py',ROOT/f'scripts/studio32-male-{args.group}-build.py',ROOT/'scripts/kling_side_authoring.py',ROOT/'docs/kling-side-workspace/assets/male.source.zip',ROOT/'artwork/kling-side-expansion/templates/male.registration.json']
        input_hashes={str(p.relative_to(ROOT)):old.sha(p.read_bytes()) for p in inputs}
        for fid in sorted(ctx.frames):
            before,own=bank.frame(fid)
            after=fit.paint(row,donor,ctx,fid,before,own,geometry.frame(fid)[0])
            changed=np.any(before!=after,axis=2)
            protected=old.reviewed_protection(ctx,fid,bank.manifest.get('handProtectionReviews',[]))
            assert not (changed&protected).any() and not (changed&~own).any()
            assert np.array_equal(before[:,:,3],after[:,:,3])
            entry=bank.frames[fid];r,o=entry['rect'],entry['offset']
            pages[entry['page']][r['y']:r['y']+r['height'],r['x']:r['x']+r['width']]=after[o['y']:o['y']+r['height'],o['x']:o['x']+r['width']]
            audits.append({'frameId':fid,'changedClothPixels':int(changed.sum()),'patchSha256':old.sha(after.tobytes()),'ownershipSha256':old.sha(own.tobytes()),'headAndHandsExact':True,'alphaExact':True})
            if fid in fit.KEYS:
                Image.fromarray(after).save(folder/f'patch-{fid}.png')
        files=dict(bank.files);m=dict(bank.manifest)
        m.update(id=gid,name=bank.manifest['name']+' · 肩袖修订',provenance=bank.manifest['provenance']+' V2 shoulder material revision: unclamped native sleeve cloth coordinates, continuous cap coverage, and a cloth-side armhole seam. Existing collar/placket, source, ownership, alpha and item-local protection unchanged. No new anatomy or timing. See docs/kling-studio-shoulders/README.md.')
        files['manifest.json']=(json.dumps(m,ensure_ascii=False,indent=2)+'\n').encode()
        for page,pixels,before in zip(m['pages'],pages,bank.pages):
            assert np.array_equal(pixels[:,:,3],before[:,:,3])
            stream=io.BytesIO();Image.fromarray(pixels).save(stream,format='PNG',compress_level=9);files[page['file']]=stream.getvalue()
            assert files[page['maskFile']]==bank.files[page['maskFile']]
        with zipfile.ZipFile(output,'w',compression=zipfile.ZIP_DEFLATED)as z:
            for name,data in sorted(files.items()):
                info=zipfile.ZipInfo(name,(2026,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;z.writestr(info,data)
        for p,h in input_hashes.items():assert old.sha((ROOT/p).read_bytes())==h
        record={'id':gid,'previousId':before_id,'character':'male','group':'studio-'+args.group,'slot':'top','url':'/'+str(output.relative_to(ROOT)),'sha256':old.sha(output.read_bytes()),'bytes':output.stat().st_size,'baseline':{'file':str(path.relative_to(ROOT)),'sha256':old.sha(path.read_bytes())},'sourceSha256':ctx.source_sha256,'registrationSha256':ctx.registration_sha256,'inputsSha256':input_hashes,'frames':audits}
        old.write_json(folder/'audit.json',record);records.append(record)
        print(json.dumps({'id':gid,'frames':len(audits),'changedPixels':sum(a['changedClothPixels']for a in audits)}),flush=True)
    old.write_json(fit.OUT/f'release-{args.group}.json',{'items':records})


if __name__=='__main__':main()
