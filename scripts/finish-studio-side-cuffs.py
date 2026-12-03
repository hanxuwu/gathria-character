#!/usr/bin/env python3
"""Bounded cloth contour corrections on the source-pinned Studio V2 shirts.

Retain anatomy from the source when trimming cloth; fill only enclosed cloth
holes and small cuff notches. No source rescaling, head/hand permission changes,
or invented skin. This uses the existing garment authoring/packing workflow.
"""
import argparse,importlib.util,io,json,zipfile
from pathlib import Path
from functools import lru_cache
import numpy as np
from scipy import ndimage as nd
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
s=importlib.util.spec_from_file_location('studio_v1',ROOT/'scripts/build-studio32-side.py');b=importlib.util.module_from_spec(s);s.loader.exec_module(b)
XX,YY=b.XX,b.YY
OUT=ROOT/'docs/kling-studio-cuffs'
KEYS=[24,39,42,48,63,67,73,78,89,91,97,103]
DISK=np.hypot(*np.indices((11,11))-np.array([5,5])[:,None,None])<=5

def runs(mask):
    rows=[]
    for y in np.where(mask.any(axis=1))[0]:
        xs=np.where(mask[y])[0];splits=np.split(xs,np.where(np.diff(xs)>1)[0]+1)
        rows.extend([int(y),int(a[0]),int(a[-1])]for a in splits)
    return rows

@lru_cache(maxsize=107)
def contour(fid):
    ctx=CONTEXT
    patch,own=REFERENCE.frame(fid);source=ctx.frames[fid];p=ctx.registered[fid]['points']
    protected=b.reviewed_protection(ctx,fid,REFERENCE.manifest.get('handProtectionReviews',[]))
    neck=b.point(p,'neck');waist=(b.point(p,'waistLeft')+b.point(p,'waistRight'))/2
    roi=np.zeros(own.shape,bool);upper=np.zeros(own.shape,bool)
    for side in ['near','far']:
        sh,el=b.point(p,side+'Shoulder'),b.point(p,side+'Elbow')
        vec=el-sh;length=max(1,float(np.linalg.norm(vec)));unit=vec/length
        dx,dy=XX-sh[0],YY-sh[1];phase=(dx*unit[0]+dy*unit[1])/length
        distance=np.hypot(dx,dy)
        roi|=(distance<85)&(phase>.18)&(phase<1.25)
        upper|=(distance<85)
    # Keep collars, front placket and waist entirely out of the contour pass.
    roi&=(YY<waist[1]-16)&(np.abs(XX-neck[0])>22)&~protected
    upper&=(YY<waist[1]-16)&(np.abs(XX-neck[0])>22)&~protected
    solid=own&(patch[:,:,3]>=128)
    rounded=nd.binary_opening(nd.binary_closing(solid,structure=DISK),structure=DISK)
    # Additions may cover real source arm pixels, never bridge empty air.
    rounded[~solid&(source[:,:,3]<240)]=False
    target=solid.copy();target[roi]=rounded[roi]
    tank=nd.binary_fill_holes(nd.binary_closing(ctx.masks(fid)['top'],iterations=2))&(source[:,:,3]>0)
    # Trimming a cuff must never reveal the original gray tank underneath.
    target|=solid&tank
    labels,n=nd.label(nd.binary_fill_holes(own)&~own)
    holes=np.zeros(own.shape,bool)
    for label in range(1,n+1):
        local=labels==label
        if local.sum()<=160 and local[upper].sum()==local.sum() and not (local&protected).any():holes|=local
    target|=holes
    shape_change=solid^target
    # Only a one-pixel antialias rim around reviewed local edits is recomputed.
    affected=nd.binary_dilation(shape_change,iterations=2)&~protected
    distance=nd.distance_transform_edt(target)-nd.distance_transform_edt(~target)
    coverage=np.clip(.5+distance/2.4,0,1)
    coverage[~affected]=solid[~affected]
    coverage[solid&tank]=1
    # Fill an exposed skin pinhole together with its old dark ink halo.
    infill=nd.binary_dilation(holes,iterations=3)&~protected
    return coverage,affected,infill,holes,protected


def finish(ctx,fid,patch,own):
    coverage,affected,infill,holes,protected=contour(fid)
    source=ctx.frames[fid];before=source.copy();before[own]=patch[own]
    rgb=patch[:,:,:3].astype(float)
    repair=affected|infill
    # Sample retained interior fabric, excluding old outline pixels. Only the
    # local repair receives the completed cloth; motifs elsewhere stay exact.
    safe=own&(patch[:,:,3]>240)&(nd.distance_transform_edt(own)>3)&~repair
    assert safe.any()
    _,nearest=nd.distance_transform_edt(~safe,return_indices=True)
    fabric=rgb[tuple(nearest)]
    # Remove the former hole's ink halo instead of turning it into a dark plug.
    # A weighted local cloth continuation retains broad shading; no skin is
    # sampled, and no filtering is applied outside the tiny repair domains.
    weight=nd.gaussian_filter(safe.astype(float),sigma=5)
    for channel in range(3):
        total=nd.gaussian_filter(rgb[:,:,channel]*safe,sigma=5)
        valid=infill&(weight>.02)
        fabric[valid,channel]=total[valid]/weight[valid]
    use=repair&((~own)|infill|(nd.distance_transform_edt(own)<=2.5))
    rgb[use]=fabric[use]
    a=coverage.copy();a[infill&own]=1
    src_a=source[:,:,3].astype(float)/255
    final_a=a+src_a*(1-a)
    result=before.copy()
    color=(rgb*a[...,None]+source[:,:,:3]*src_a[...,None]*(1-a[...,None]))/np.maximum(final_a[...,None],1e-8)
    result[repair,:3]=np.rint(np.clip(color[repair],0,255)).astype(np.uint8)
    result[repair,3]=np.rint(final_a[repair]*255).astype(np.uint8)
    result[repair&(result[:,:,3]==0)]=0
    changed=np.any(result!=before,axis=2)
    out=patch.copy();ownership=own.copy()
    ownership[changed]=np.any(result[changed]!=source[changed],axis=1)
    out[changed]=0;use=changed&ownership;out[use]=result[use]
    assert not (changed&protected).any() and not out[~ownership].any()
    assert np.array_equal(result[~repair],before[~repair])
    return out,ownership,{'frameId':fid,'changedPixels':int(changed.sum()),'closedHolePixels':int(holes.sum()),'addedOwnership':int((ownership&~own).sum()),'releasedOwnership':int((own&~ownership).sum()),'protectedChangedPixels':0,'patchSha256':b.sha(out.tobytes()),'ownershipSha256':b.sha(ownership.tobytes())}


def main():
    global REFERENCE,CONTEXT
    generator_sha=b.sha(Path(__file__).read_bytes())
    parser=argparse.ArgumentParser();parser.add_argument('--group',choices=['day','evening']);parser.add_argument('--items',nargs='*');parser.add_argument('--package',action='store_true');args=parser.parse_args()
    ctx=b.load_context('male',registration_path=ROOT/'artwork/kling-side-expansion/templates/male.registration.json')
    CONTEXT=ctx
    REFERENCE=b.Bank(ROOT/'docs/kling-studio-side/assets/male/studio32-side-chalk-sailor-v2.zip')
    rows=[r for r in b.definitions('male')if(not args.group or r['group']=='male-'+args.group)and(not args.items or r['id']in args.items)]
    for row in rows:
        gid=row['id'].replace('studio32-','studio32-side-')[:-2]+'v3';previous=gid[:-2]+'v2'
        bank=b.Bank(ROOT/f'docs/kling-studio-side/assets/male/{previous}.zip');frames={};owns={};audit=[];pairs=[]
        for fid in (sorted(ctx.frames)if args.package else KEYS):
            patch,own=bank.frame(fid);assert np.array_equal(own,REFERENCE.frame(fid)[1])
            out,owned,record=finish(ctx,fid,patch,own);frames[fid]=out;owns[fid]=owned;audit.append(record)
            if fid in KEYS:
                before=ctx.frames[fid].copy();before[own]=patch[own];after=ctx.frames[fid].copy();after[owned]=out[owned];pairs.append((fid,before,after))
        folder=OUT/('release'if args.package else'prototype')/gid;folder.mkdir(parents=True,exist_ok=True)
        for start in [0,6]:
            sheet=Image.new('RGB',(880,6*326),'#eee8dd');d=ImageDraw.Draw(sheet)
            for ri,(fid,before,after)in enumerate(pairs[start:start+6]):
                n=b.point(ctx.registered[fid]['points'],'neck');box=(round(n[0])-115,round(n[1])-35,round(n[0])+105,round(n[1])+115)
                for col,(label,rgba)in enumerate([('Before',before),('After',after)]):
                    im=Image.fromarray(rgba).crop(box).resize((440,300),Image.Resampling.NEAREST);sheet.paste(im,(440*col,ri*326+26),im);d.text((440*col+4,ri*326+5),f'{gid} {label} / {fid}',fill='black')
            sheet.save(folder/f'comparison-{start}.jpg',quality=94)
        inputs=[Path(__file__),ROOT/'scripts/build-studio32-side.py',ROOT/'scripts/kling_side_authoring.py',bank.path,REFERENCE.path,ROOT/'docs/kling-side-workspace/assets/male.source.zip',ROOT/'artwork/kling-side-expansion/templates/male.registration.json']
        report={'id':gid,'previousId':previous,'character':'male','group':'studio-'+row['group'].split('-')[1],'slot':'top','baseline':{'file':str(bank.path.relative_to(ROOT)),'sha256':b.sha(bank.path.read_bytes())},'frames':audit,'generatorSha256':b.sha(Path(__file__).read_bytes()),'inputsSha256':{str(p.relative_to(ROOT)):b.sha(p.read_bytes())for p in inputs}}
        if args.package:
            assert b.sha(Path(__file__).read_bytes())==generator_sha,'Authoring code changed during generation'
            target=ROOT/f'docs/kling-studio-side/assets/male/{gid}.zip';assert not target.exists(),target
            description=bank.manifest['provenance']+' V3 bounded cuff contour and enclosed axilla-hole correction. Existing skin is restored when trimming cloth; new coverage uses retained interior garment fabric. Shared source, registration, head/hand reviews, timeline and all unrelated pixels unchanged. See docs/kling-studio-cuffs/README.md.'
            result=b.pack_reviewed(ctx,bank.manifest.get('handProtectionReviews',[]),gid,bank.manifest['name'].replace('肩袖修订','袖口修订'),'top',frames,target,description,owns,painting_mode='patch')
            report.update(url='/'+str(target.relative_to(ROOT)),sha256=result['sha256'],bytes=result['bytes'])
        b.write_json(folder/'audit.json',report);print(json.dumps({'id':gid,'frames':len(audit),'changedPixels':sum(r['changedPixels']for r in audit),'holes':sum(r['closedHolePixels']for r in audit)}),flush=True)
    if args.package and args.group=='day':
        b.write_json(OUT/'scope.json',{'sourceSha256':ctx.source_sha256,'registrationSha256':ctx.registration_sha256,'referenceSha256':b.sha(REFERENCE.path.read_bytes()),'frames':[{'frameId':fid,'repairRuns':runs(contour(fid)[1]|contour(fid)[2]),'holeRuns':runs(contour(fid)[3])}for fid in sorted(ctx.frames)]})

if __name__=='__main__':main()
