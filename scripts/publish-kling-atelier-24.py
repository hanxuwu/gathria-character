#!/usr/bin/env python3
"""Validate and append Atelier24 after all four groups pass visual review.

The default is read-only. --publish appends the accepted 24 outfits and pins
their separate registry; the preceding 145 assets/catalog rows stay exact.
"""
import argparse

from wardrobe_collection_publisher import CollectionConfig, publish


COLLECTION = CollectionConfig(
    directory="kling-atelier-24",
    id_prefix="atelier24",
    label_prefix="新衣橱",
    guard_pin="ATELIER_ADDITIONS_SHA",
    publication_format="gathria-atelier24-publication",
    scope=(
        "Twenty-four independent original-view cloth designs on reviewed cuts. "
        "All 145 selectable archives and catalog rows from 946272fb are retained, "
        "including the previous Capsule24 collection. Source artwork, timing, "
        "ownership/alpha and protection profiles are unchanged. This independent "
        "registry pins accepted artwork and bindings; visual acceptance is separate."
    ),
    baseline_reference={
        "file": "artwork/kling-atelier-24/preserved-baseline.json",
        "sha256": "948d57324f935b271fcc70455532f41d627e9c32dc66e0c240e1de730b3b52ce",
        "commit": "946272fbed7024fa45d1490bbdd7da2494bcf2d1",
        "assetCount": 145,
    },
)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Validate without writing files (default).")
    mode.add_argument("--publish", action="store_true", help="Append visually approved releases and pin their registry.")
    publish(COLLECTION, parser.parse_args().publish)
