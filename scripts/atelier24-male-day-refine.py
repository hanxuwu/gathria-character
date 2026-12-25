#!/usr/bin/env python3
"""Unpublished espresso/cobalt cloth-padding refinement, RGB only.

The original Atelier build script and all four other garments remain frozen.
The apron keeps its original cream upper padding; only missing lower apron
material takes a safe, expressly traced brown fabric tile. No hardware or
pocket detail is copied into the completion region.
"""
from pathlib import Path
from functools import lru_cache
import hashlib,importlib.util,json
import numpy as np
from scipy import ndimage as nd

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('atelier_male_original',ROOT/'scripts/atelier24-male-day-build.py')
builder=importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)
BASE_DONOR=builder.fit.Donor
BASE_BANK=builder.fit.Bank
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
AUTHORING={'driverFile':'scripts/atelier24-male-day-refine.py','driverSha256':sha(__file__),'reusedBaseFile':'scripts/atelier24-male-day-build.py','reusedBaseSha256':sha(ROOT/'scripts/atelier24-male-day-build.py'),'scope':'Only the two unpublished clothes RGB; unchanged V5 ownership/alpha and unchanged other four garments.'}

class RefinedDonor(BASE_DONOR):
 def __init__(self,path):
  super().__init__(path)
  self.path=self.path.resolve()
 @lru_cache(maxsize=3)
 def texture(self,item,region):
  texture,padding,inside=super().texture(item,region)
  bands=self.definitions[item].get('paddingTileBands',{}).get(region,[])
  if not bands:return texture,padding,inside
  padding=padding.copy();yy,xx=np.indices(inside.shape,dtype=np.float32)
  for band in bands:
   left,top,right,bottom=band['box']
   assert inside[top:bottom,left:right].all(),(item,region,'Unsafe band fabric tile')
   def reflected(values,start,stop):
    span=stop-start-1;phase=np.mod(values-start,span*2)
    return start+np.where(phase<=span,phase,span*2-phase)
   sx,sy=reflected(xx,left,right),reflected(yy,top,bottom)
   tile=np.stack([nd.map_coordinates(self.rgb[:,:,c],[sy,sx],order=1,mode='nearest')for c in range(3)],axis=2)
   tile=nd.gaussian_filter(tile,sigma=(.6,.6,0))
   use=(yy>=band['startY'])&(yy<band.get('endY',self.rgb.shape[0]))
   # A narrow transition happens solely in previously missing material. All
   # original painted cloth RGB stays exact; cream above startY is untouched.
   blend=np.clip((yy-band['startY'])/max(1,band.get('blendRows',8)),0,1)
   padding[use]=padding[use]*(1-blend[use,None])+tile[use]*blend[use,None]
  texture=padding.copy();texture[inside]=self.rgb[inside]
  return texture,padding,inside

class RefinedBank(BASE_BANK):
 def write(self,pages,target,item,name,provenance):
  provenance+=' Unpublished RGB padding refinement by '+AUTHORING['driverFile']+' SHA256 '+AUTHORING['driverSha256']+'; reused original author '+AUTHORING['reusedBaseFile']+' SHA256 '+AUTHORING['reusedBaseSha256']+'. Upper cream apron cloth and all original valid donor RGB retained. Only safe cloth padding is extended; no original body or clothing masks change.'
  return super().write(pages,target,item,name,provenance)

def main():
 builder.fit.Donor=RefinedDonor;builder.fit.Bank=RefinedBank
 builder.SOURCE=ROOT/'artwork/kling-atelier-24/male-day/refinement'
 builder.PREP=Path('/tmp/atelier24-male-day/refinement')
 builder.DOCS=ROOT/'docs/kling-atelier-24/male-day/refinement'
 writer=builder.write_json
 def write_json(path,value):
  if isinstance(value,dict)and('frames'in value or'items'in value):value['authoring']=AUTHORING
  return writer(path,value)
 builder.write_json=write_json
 builder.main()

if __name__=='__main__':main()
