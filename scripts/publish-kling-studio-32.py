#!/usr/bin/env python3
"""Read-check or publish 32 visually approved Studio outfits, preserving 169 prior assets."""
import argparse

from wardrobe_collection_publisher_v2 import CollectionConfig, publish

COLLECTION = CollectionConfig(
    directory="kling-studio-32",
    id_prefix="studio32",
    label_prefix="风格系列",
    guard_pin="STUDIO_ADDITIONS_SHA",
    publication_format="gathria-studio32-publication",
    items_per_group=8,
    max_catalog_items=128,
    scope='Thirty-two independent original-view cloth designs on reviewed cuts. The complete 169-asset and catalog baseline at 1fd9f74b remains exact, including both prior collections. Body source, native motion, ownership, alpha, registration and protection metadata are preserved. The catalog capacity is separate from unchanged embedded-project limits; visual acceptance is recorded independently.',
    baseline_reference={'file': 'artwork/kling-studio-32/preserved-baseline.json', 'sha256': '64a5891dc3bcb47891ff6944bacbd7507dcc195b0f75f157b24206ad1626f0f3', 'commit': '1fd9f74b1bbe29bcd347ca9fb08a484b213714ec', 'assetCount': 169},
)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Validate without writing files (default).")
    mode.add_argument("--publish", action="store_true", help="Append the 32 visually approved garments and pin their registry.")
    publish(COLLECTION, parser.parse_args().publish)
