#!/usr/bin/env python3
"""Fit new six-look evening donors with the reviewed immutable male V5 cut.

The established warm-date fitter is imported unchanged. This small entry point
redirects only donor definitions and new output, and selects useful prototype
poses. No old artwork, source registration or generator is rewritten.
"""
import argparse
import importlib.util
import json
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--board', required=True, choices=['a', 'b'])
    parser.add_argument('--run', required=True)
    parser.add_argument('--prototype', action='store_true')
    parser.add_argument('--item')
    args = parser.parse_args()
    spec = importlib.util.spec_from_file_location('capsule_evening_fitter', ROOT / 'scripts/prepare-kling-warm-date-male.py')
    fitter = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(fitter)
    # The accepted V5 bank already has five source-bound hand reviews. Match
    # runtime reviewedRegions exactly for authoring checks; never change those
    # reviews, shared guides, masks or protected source-hand pixels.
    with zipfile.ZipFile(fitter.BASE) as archive:
        base_manifest = json.loads(archive.read('manifest.json'))
    reviews = {(row['frameId'], row['label']): row['polygon']
               for row in base_manifest.get('handProtectionReviews', [])}
    raw_protected_mask = fitter.protected_mask
    def reviewed_mask(guide):
        effective = {**guide, 'protected': [
            {'label': region['label'], 'polygon': reviews.get(
                (guide['frameId'], region['label']), region['polygon'])}
            for region in guide['protected']
        ]}
        return raw_protected_mask(effective)
    fitter.protected_mask = reviewed_mask
    fitter.OUTPUT = ROOT / 'artwork/kling-capsule-24/male-evening/prepared'
    fitter.KEYS = (0, 35, 51, 55, 59, 78, 86, 96, 104)
    definitions = ROOT / f'artwork/kling-capsule-24/male-evening/source/donors-{args.board}.json'
    sys.argv = [sys.argv[0], '--run', args.run, '--definitions', str(definitions)]
    if args.prototype:
        sys.argv.append('--prototype')
    if args.item:
        sys.argv.extend(['--item', args.item])
    fitter.main()

if __name__ == '__main__':
    main()
