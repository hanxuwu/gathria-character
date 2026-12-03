#!/usr/bin/env python3
"""A separate cloth-only revision of Studio side shirts, retaining V1 saves.

The frozen V1 UV fitter clamps the torso at its first donor row and assigns
the sleeve through a hard source-segmentation cut. Raised caps consequently
repeat collar stripes and folded poses show rectangular material islands.
This revision continues the cloth plane and joins sleeve material within the
existing garment. Source, ownership, alpha, protection and timing stay exact.
"""
import argparse
import importlib.util
import io
import json
from pathlib import Path
import zipfile
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('studio_side_v1', ROOT/'scripts/build-studio32-side.py')
old = importlib.util.module_from_spec(spec)
spec.loader.exec_module(old)
XX, YY = old.XX, old.YY
OUT = ROOT/'docs/kling-studio-shoulders'
KEYS = [0,24,42,48,58,67,73,78,89,97]


def paint(row, donor, ctx, fid, before, own, geometry):
    gid, d = row['id'], row['definition']
    p = ctx.registered[fid]['points']
    neck = old.point(p,'neck')
    top = nd.binary_fill_holes(nd.binary_closing(ctx.masks(fid)['top'],iterations=3))
    top_interior = nd.distance_transform_edt(top)
    # A four-pixel material seam follows the real tank armhole. The collar,
    # placket and all interior torso decoration retain their released pixels.
    cloth_weight = np.clip((4-top_interior)/4,0,1)
    near_shoulder = old.point(p,'nearShoulder')
    active=own&(before[:,:,3]>0)
    lum=geometry[:,:,:3].astype(np.float32)@np.array([.2126,.7152,.0722],np.float32)
    shade=np.clip(lum/max(30,np.median(lum[active])),.3,1.25)
    strength=np.where(nd.distance_transform_edt(active)<=1.5,.65,.12)
    factor=1-strength+strength*shade
    result = before.copy()
    for side in ['far','near']:
        s,e = old.point(p,side+'Shoulder'),old.point(p,side+'Elbow')
        axis=e-s; length=max(1,float(np.linalg.norm(axis))); unit=axis/length
        dx,dy=XX-s[0],YY-s[1]
        t=(dx*unit[0]+dy*unit[1])/(length*.65)
        cross=dx*(-unit[1])+dy*unit[0]
        radius=np.hypot(dx,dy)
        weight = cloth_weight*own*np.clip((78-radius)/8,0,1)*np.clip((1.45-t)/.2,0,1)
        # Neck skin/collar is not a sleeve, even in a deeply crouched pose.
        if side=='near':
            weight*=np.clip((neck[0]-XX-8)/7,0,1)
        else:
            weight*=np.clip((XX-neck[0]-20)/7,0,1) if s[0]>neck[0] else np.clip((near_shoulder[0]-XX-25)/7,0,1)
        # Source colour masks have shadow holes around the tie/placket. Those
        # are not evidence of a sleeve. Keep the central front details exact.
        collar=(XX>neck[0]-16)&(XX<neck[0]+42)&(YY>neck[1]-8)&(YY<neck[1]+60)
        weight[collar]=0
        a,b=np.array(d[side+'Chain'],float);vec=b-a;normal=np.array([-vec[1],vec[0]])/np.linalg.norm(vec)
        donor_width=np.interp(t,[0,1],d[side+'Width'])
        u=cross/(23 if side=='near' else 17)
        tx=a[0]+vec[0]*t+normal[0]*u*donor_width
        ty=a[1]+vec[1]*t+normal[1]*u*donor_width
        use=(weight>0)&active
        if not use.any():continue
        color=donor.sample(gid,side,tx[use][None,:],ty[use][None,:])[0]*(1 if side=='near' else .94)
        # Reuse retained painted folds and boundary alpha. No image-wide blur.
        color=np.clip(color*factor[use,None],0,255)
        result[use,:3]=np.rint(result[use,:3]*(1-weight[use,None])+color*weight[use,None]).astype(np.uint8)
    assert np.array_equal(result[:,:,3],before[:,:,3])
    assert np.array_equal(result[~own],before[~own])
    return result


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--items',nargs='*')
    parser.add_argument('--package',action='store_true')
    args=parser.parse_args()
    ctx=old.load_context('male',registration_path=ROOT/'artwork/kling-side-expansion/templates/male.registration.json')
    geometry=old.Bank(ROOT/'docs/core-look-release/side/assets/male-shirt.garment.zip')
    rows=[r for r in old.definitions('male') if not args.items or r['id'] in args.items]
    for row in rows:
        gid=row['id'];side_id=gid.replace('studio32-','studio32-side-')
        bank=old.Bank(ROOT/f'docs/kling-studio-side/assets/male/{side_id}.zip')
        donor=(old.male_day if row['group']=='male-day' else old.male_evening).FabricDonor(row['definitionPath'])
        frames={};pairs=[]
        for fid in (sorted(ctx.frames) if args.package else KEYS):
            before,own=bank.frame(fid)
            after=paint(row,donor,ctx,fid,before,own,geometry.frame(fid)[0])
            protected=old.reviewed_protection(ctx,fid,bank.manifest.get('handProtectionReviews',[]))
            assert not (np.any(before!=after,axis=2)&protected).any()
            frames[fid]=after
            if fid in KEYS:
                raw=ctx.frames[fid]
                b=raw.copy();b[own]=before[own]
                a=raw.copy();a[own]=after[own]
                pairs.append((fid,b,a))
        folder=OUT/'prototype'/side_id;folder.mkdir(parents=True,exist_ok=True)
        for part in [0,5]:
            board=Image.new('RGB',(600,5*230),'#eee8dd');draw=ImageDraw.Draw(board)
            for i,(fid,b,a) in enumerate(pairs[part:part+5]):
                n=old.point(ctx.registered[fid]['points'],'neck');box=(int(n[0])-110,int(n[1])-35,int(n[0])+90,int(n[1])+110)
                for col,(label,pixels) in enumerate([('Before',b),('After',a)]):
                    im=Image.fromarray(pixels).crop(box).resize((300,217));board.paste(im,(col*300,i*230+13),im);draw.text((col*300+4,i*230),f'{label} / {fid}',fill='black')
            board.save(folder/f'shoulders-{part}.jpg',quality=94)
        print(gid,flush=True)
        if args.package:raise NotImplementedError('Review prototype before packaging')


if __name__=='__main__':main()
