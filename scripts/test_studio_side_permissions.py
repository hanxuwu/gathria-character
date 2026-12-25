"""Prove Studio dress permissions stay within shipped cloth and source bindings."""
import importlib.util
import json
from pathlib import Path
import unittest
import numpy as np
spec=importlib.util.spec_from_file_location('studio_side_builder',Path(__file__).with_name('build-studio32-side.py'))
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)

class StudioSidePermissions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ctx=b.load_context('female',registration_path=b.ROOT/'artwork/kling-side-expansion/templates/female.registration.json')
        cls.tank=b.Bank(b.ROOT/'docs/kling-side-workspace/assets/female-top.garment.zip')
        cls.core=b.Bank(b.ROOT/'docs/core-look-continuity/side/assets/female-continuous-sleeve.garment.zip')
        cls.skirt=b.Bank(b.ROOT/'docs/kling-side-expansion/assets/female-skirt.garment.zip')
        cls.permission=json.loads((b.ROOT/'artwork/kling-studio-side/female-hand-permissions.json').read_text())
        cls.original={f['frameId']:f for f in json.loads((b.ROOT/'docs/kling-side-workspace/assets/female.registration.json').read_text())['frames']}

    def test_neckline_releases_only_previously_owned_tank_cloth_not_original_head(self):
        self.assertEqual(b.NECKLINE['sourceSha256'],self.ctx.source_sha256)
        self.assertEqual(b.NECKLINE['registrationSha256'],self.ctx.registration_sha256)
        count=0
        for fid in self.ctx.frames:
            _,own=self.tank.frame(fid)
            permitted=b.neckline_mask(fid)
            self.assertFalse((permitted&~own).any(),fid)
            original_head=next(r for r in self.original[fid]['protected']if r['label']=='head')
            self.assertFalse((permitted&b.runtime_polygon_mask(original_head['polygon'])).any(),fid)
            count+=int(permitted.sum())
        self.assertGreater(count,0)

    def test_hand_reviews_are_subsets_and_all_final_cloth_respects_them(self):
        for r in self.permission['reviews']:
            self.assertIn(r['label'],['nearHand','farHand'])
            original=next(p for p in self.ctx.registered[r['frameId']]['protected']if p['label']==r['label'])
            mask=b.runtime_polygon_mask(r['polygon']);before=b.runtime_polygon_mask(original['polygon'])
            self.assertTrue(mask.any())
            self.assertFalse((mask&~before).any())
        for fid in self.ctx.frames:
            _,own=b.female_top_frame(self.ctx,fid,self.tank,self.core);_,skirt=self.skirt.frame(fid)
            self.assertFalse(((own|skirt)&b.reviewed_protection(self.ctx,fid,self.permission['reviews'])).any(),fid)

    def test_waist_completion_is_bounded_by_the_existing_blouse(self):
        for fid in self.ctx.frames:
            _,old=self.tank.frame(fid);_,reviewed=self.core.frame(fid)
            _,own=b.female_top_frame(self.ctx,fid,self.tank,self.core)
            self.assertFalse((own&~(old|reviewed)).any(),fid)
            self.assertFalse(((own&~old)&self.ctx.protected_mask(fid,'head')).any(),fid)
        _,old=self.tank.frame(73);_,new=b.female_top_frame(self.ctx,73,self.tank,self.core)
        self.assertFalse(old[483,233]);self.assertTrue(new[483,233])

if __name__=='__main__':unittest.main()
