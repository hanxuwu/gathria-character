#!/usr/bin/env python3
"""Publication admission checks for configurable, bounded clothing batches."""
import copy
import dataclasses
import json
from pathlib import Path
import re
import tempfile
import unittest
from unittest.mock import patch

import wardrobe_collection_publisher_v2 as publisher


class PublisherBatchTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.config = publisher.CollectionConfig(
            directory="studio", id_prefix="studio32", label_prefix="风格系列",
            guard_pin="STUDIO_ADDITIONS_SHA", publication_format="test", scope="test",
            items_per_group=8, max_catalog_items=128,
        )
        self.catalog = {"characters": [{"key": key, "sourceUrl": "/source.zip", "registrationUrl": "/registration.json"}
                                       for key in ("male", "female")]}
        for group in publisher.GROUPS:
            path = self.root / "docs/studio" / group / "release.json"
            path.parent.mkdir(parents=True)
            path.write_text(json.dumps({"version": 1, "group": group,
                "character": group.split("-")[0], "items": [
                    {"id": f"{group}-{i}", "file": f"{group}-{i}.zip", "preset": {"id": f"look-{group}-{i}"}}
                    for i in range(8)]}))

    def load(self):
        with patch.object(publisher, "ROOT", self.root):
            return publisher.load_releases(self.catalog, self.config)

    def mutate(self, callback):
        path = self.root / "docs/studio/female-evening/release.json"
        data = json.loads(path.read_text())
        callback(data)
        path.write_text(json.dumps(data))

    def test_accepts_four_complete_eight_outfit_groups_and_fingerprints_each_release(self):
        rows, files = self.load()
        self.assertEqual(len(rows), 32)
        self.assertEqual(len(files), 4)
        self.assertEqual([row[0] for row in rows].count("female-evening"), 8)
        for record in files:
            self.assertEqual(record["sha256"], publisher.digest(self.root / record["file"]))

    def test_rejects_missing_last_look_instead_of_publishing_a_partial_collection(self):
        self.mutate(lambda data: data["items"].pop())
        with self.assertRaisesRegex(ValueError, "Expected 8 ready items"):
            self.load()

    def test_checks_duplicates_and_wrong_bindings_in_the_new_rows_beyond_old_six(self):
        original = (self.root / "docs/studio/female-evening/release.json").read_text()
        for field in ("id", "file", "preset"):
            with self.subTest(field=field):
                (self.root / "docs/studio/female-evening/release.json").write_text(original)
                self.mutate(lambda data: data["items"][7].update({field: copy.deepcopy(data["items"][0][field])}))
                with self.assertRaisesRegex(ValueError, "Duplicate"):
                    self.load()
        (self.root / "docs/studio/female-evening/release.json").write_text(original)
        self.mutate(lambda data: data.update(sourceUrl="/different-source.zip"))
        with self.assertRaisesRegex(ValueError, "another sourceUrl"):
            self.load()

    def test_capacity_is_bounded_and_matches_runtime_while_old_defaults_stay_six_and64(self):
        for count in (0, -1, 65, True, 8.0):
            with self.assertRaisesRegex(ValueError, "group size"):
                dataclasses.replace(self.config, items_per_group=count)
        with self.assertRaisesRegex(ValueError, "catalog capacity"):
            dataclasses.replace(self.config, max_catalog_items=10000)
        text = (publisher.ROOT / "src/wardrobe/catalog.ts").read_text()
        limit = int(re.search(r"WARDROBE_MAX_CATALOG_ITEMS = (\d+)", text).group(1))
        self.assertEqual(self.config.max_catalog_items, limit)
        old = publisher.CollectionConfig("old", "old", "Old", "OLD", "test", "test")
        self.assertEqual((old.items_per_group, old.expected_items, old.max_catalog_items), (6, 24, 64))


if __name__ == "__main__":
    unittest.main()
