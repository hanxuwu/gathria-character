#!/usr/bin/env python3
"""Source-registered cloth-only donor for four forward-arm jump lead-in poses."""
from __future__ import annotations
import importlib.util,json
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as ndi
from kling_side_authoring import ROOT,sha
s=importlib.util.spec_from_file_location('forward_core',ROOT/'scripts/core-look-side-fit.py');core=importlib.util.module_from_spec(s);s.loader.exec_module(core)
YY,XX=np.indices((768,512));_cache=None

def data():
 global _cache
 if _cache is None:
  recipe=json.loads((ROOT/'artwork/core-look-followup/side/forward-fit.json').read_text())
  raw=(ROOT/recipe['donor']).read_bytes();assert sha(raw)==recipe['donorSha256']
  paint=np.array(Image.open(ROOT/recipe['donor']).convert('RGBA').resize((512,768),Image.Resampling.LANCZOS))
  a=Image.new('L',(2048,3072));ImageDraw.Draw(a).polygon([(x*4,y*4) for x,y in recipe['sleeveTrace']],fill=255)
  paint[:,:,3]=np.minimum(paint[:,:,3],np.array(a.resize((512,768),Image.Resampling.LANCZOS)));paint[paint[:,:,3]==0]=0
  _cache=recipe,paint
 return _cache

def fit(ctx,fid,before,manifest):
 recipe,paint=data();target=np.array(recipe['frames'][str(fid)],float)
 source=ctx.frames[fid];cap=target[0]
 patch=core.sleeves.sample(paint,target,np.array(recipe['donorControls'],float))
 protected=core.effective_protection(ctx,fid,manifest);m=ctx.masks(fid)
 rgb=source[:,:,:3].astype(float)
 warm=(rgb[:,:,0]>rgb[:,:,1]+30)&(rgb[:,:,1]>rgb[:,:,2]+15)&(source[:,:,3]>0)
 roi=(XX<cap[0]+135)&(XX>cap[0]-65)&(YY>cap[1]-10)&(YY<max(target[1][1],target[2][1])+40)
 # This source-bound strip follows the actual forward upper arm. Earlier
 # estimated source segments excluded its inner edge and left a cloth wedge.
 skin=ndi.binary_dilation(warm,iterations=3)&(XX>cap[0]-35)
 restore=roi&np.any(before!=source,axis=2)&((source[:,:,3]<128)|skin)&~protected&~m['bottom']&~m['shoes']
 after=before.copy();after[restore]=source[restore]
 patch[protected|m['bottom']|m['shoes']]=0
 patch[ndi.distance_transform_edt(source[:,:,3]<128)>12]=0
 after=core.sleeves.composite_over(after,patch);after[protected]=before[protected]
 return after,{'donor':recipe['donor'],'donorSha256':recipe['donorSha256'],'sleeveControls':target.tolist(),'restoredSourcePixels':int(restore.sum()),'sourceSilhouetteAllowance':12}
