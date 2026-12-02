#!/usr/bin/env python3
"""Regression checks for immutable old assets during additive publication."""
import copy
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from wardrobe_collection_baseline import verify_preserved_collection


class PreservedCollectionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.assets = []
        for index in range(2):
            path = self.root / f"old-{index}.zip"
            path.write_bytes(f"approved artwork {index}".encode())
            self.assets.append({"path": path.name, "id": f"old-{index}",
                                "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})
        self.catalog = {"version": 1, "characters": [{
            "key": "male", "sourceUrl": "/approved-source.zip",
            "items": [{"id": row["id"], "sha256": row["sha256"]} for row in self.assets],
            "presets": [{"id": "old-look", "selection": {"top": "old-0"}}],
        }]}
        text = json.dumps(self.catalog)
        self.snapshot = self.root / "baseline.json"
        self.snapshot.write_text(json.dumps({
            "format": "gathria-wardrobe-collection-baseline", "version": 1,
            "commit": "approved-commit", "catalogPath": "catalog.json",
            "catalogText": text, "catalogSha256": hashlib.sha256(text.encode()).hexdigest(),
            "assets": self.assets,
        }))
        self.reference = {"file": "baseline.json", "commit": "approved-commit",
                          "assetCount": 2, "sha256": hashlib.sha256(self.snapshot.read_bytes()).hexdigest()}

    def verify(self, *, catalog=None, assets=None):
        return verify_preserved_collection(
            self.root, self.reference,
            current_catalog=self.catalog if catalog is None else catalog,
            current_assets={row["path"]: row for row in self.assets} if assets is None else assets,
        )

    def test_allows_new_rows_while_preserving_all_previous_rows_and_bytes(self):
        current = copy.deepcopy(self.catalog)
        current["characters"][0]["items"].append({"id": "new-shirt"})
        current["characters"][0]["presets"].append({"id": "new-look"})
        self.assertEqual(self.verify(catalog=current)["preservedAssets"], 2)

    def test_updated_inventory_cannot_hide_replaced_or_removed_old_artwork(self):
        current = {row["path"]: dict(row) for row in self.assets}
        path = self.root / self.assets[0]["path"]
        path.write_bytes(b"replacement artwork")
        with self.assertRaisesRegex(ValueError, "Preserved garment bytes changed"):
            self.verify(assets=current)
        current[path.name]["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
        with self.assertRaisesRegex(ValueError, "Preserved garment inventory changed"):
            self.verify(assets=current)
        del current[path.name]
        with self.assertRaisesRegex(ValueError, "Historical selectable garment removed"):
            self.verify(assets=current)

    def test_rejects_old_row_replacement_reordering_and_source_changes(self):
        for change in ("replace", "reorder", "preset", "source"):
            with self.subTest(change=change):
                current = copy.deepcopy(self.catalog)
                character = current["characters"][0]
                if change == "replace":
                    character["items"][0]["id"] = "replacement"
                elif change == "reorder":
                    character["items"].reverse()
                elif change == "preset":
                    character["presets"][0]["selection"]["top"] = "new-shirt"
                else:
                    character["sourceUrl"] = "/different-source.zip"
                with self.assertRaisesRegex(ValueError, "Preserved catalog rows changed"):
                    self.verify(catalog=current)

    def test_rejects_a_rewritten_prior_baseline_even_when_current_inventory_agrees(self):
        snapshot = json.loads(self.snapshot.read_text())
        snapshot["assets"].pop()
        self.snapshot.write_text(json.dumps(snapshot))
        with self.assertRaisesRegex(ValueError, "Preserved collection snapshot changed"):
            self.verify()


if __name__ == "__main__":
    unittest.main()
