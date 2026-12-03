#!/usr/bin/env python3
"""Regression checks for explicit additions without weakening frozen preservation.

Small temporary archives exercise the actual guard helpers. No checked-in
source, garment, inventory or frozen baseline is modified by these tests.
"""
import copy
import hashlib
import importlib.util
import json
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

SCRIPT = Path(__file__).with_name("verify-wardrobe-finish-preservation.py")
SPEC = importlib.util.spec_from_file_location("wardrobe_preservation_guard", SCRIPT)
GUARD = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(GUARD)


class RegisteredAdditionsPreservationTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.baseline = {
            "format": "gathria-wardrobe-finish-baseline",
            "version": 1,
            "commit": "d" * 40,
            "sources": [],
            "registrations": [],
            "immutablePermissionFiles": [],
            "garments": [],
        }
        self.registry = {
            "format": "gathria-wardrobe-finish-additions",
            "version": 1,
            "baselineBindingsSha256": GUARD.BASELINE_SHA,
            "additions": [],
        }
        self.current = {}
        self.manifests = []
        for number in range(3):
            old = {
                "path": f"docs/fixtures/old-{number}.zip",
                "sha256": str(number + 1) * 64,
                "id": f"old-{number}",
                "slot": "top",
                "characterId": f"fixture-character-{number}",
                "sourceSha256": "a" * 64,
                "registrationSha256": "b" * 64,
                "frameWidth": 16,
                "frameHeight": 24,
                "frameIds": [2, 5, 9],
            }
            self.baseline["garments"].append(old)
            self.current[old["path"]] = copy.deepcopy(old)
            manifest = {
                key: value for key, value in old.items()
                if key not in ("path", "sha256", "frameIds")
            }
            manifest["id"] = f"reviewed-new-{number}"
            manifest["frames"] = [{"frameId": item} for item in old["frameIds"]]
            self.manifests.append(manifest)
            row = {
                "path": f"docs/fixtures/reviewed-new-{number}.zip",
                "id": manifest["id"],
                "sha256": "",
                "baselinePath": old["path"],
                "baselineId": old["id"],
                "baselineSha256": old["sha256"],
                "review": "docs/core-look-release/README.md",
            }
            row["sha256"] = self.write_archive(row["path"], manifest)
            self.registry["additions"].append(row)
            self.current[row["path"]] = self.inventory_row(row, manifest)

    def write_archive(self, relative_path, manifest):
        path = self.root / relative_path
        path.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(path, "w") as archive:
            archive.writestr("manifest.json", json.dumps(manifest))
            # This guard checks bindings/bytes; image ownership is a separate guard.
            archive.writestr("reviewed-artwork.txt", "reviewed cloth revision")
        return hashlib.sha256(path.read_bytes()).hexdigest()

    @staticmethod
    def inventory_row(row, manifest):
        return {
            "path": row["path"],
            "sha256": row["sha256"],
            **{key: value for key, value in manifest.items() if key != "frames"},
            "frameIds": [frame["frameId"] for frame in manifest["frames"]],
            "frameCount": len(manifest["frames"]),
        }

    def verify_collection(self, registry=None, current=None):
        rows = GUARD.validate_additions_registry(
            self.baseline, registry if registry is not None else self.registry
        )
        GUARD.verify_collection(
            current if current is not None else self.current, self.baseline, rows
        )
        return rows

    def verify_first_archive(self, row=None, current=None):
        row = row if row is not None else self.registry["additions"][0]
        GUARD.verify_added_garment(
            self.root,
            row,
            self.baseline["garments"][0],
            current if current is not None else self.current[row["path"]],
        )

    def test_three_reviewed_additions_keep_all_historical_items(self):
        rows = self.verify_collection()
        self.assertEqual(len(rows), 3)
        for index, row in enumerate(rows):
            GUARD.verify_added_garment(
                self.root, row, self.baseline["garments"][index],
                self.current[row["path"]],
            )

    def test_registered_additions_cannot_hide_historical_item_removal(self):
        current = copy.deepcopy(self.current)
        del current[self.baseline["garments"][0]["path"]]
        with self.assertRaises(ValueError):
            self.verify_collection(current=current)

    def test_registry_cannot_move_an_old_item_into_additions(self):
        registry = copy.deepcopy(self.registry)
        registry["additions"][0]["path"] = self.baseline["garments"][0]["path"]
        with self.assertRaises(ValueError):
            GUARD.validate_additions_registry(self.baseline, registry)

    def test_unregistered_fourth_asset_is_rejected(self):
        current = copy.deepcopy(self.current)
        current["docs/fixtures/unreviewed.zip"] = {"sha256": "f" * 64}
        with self.assertRaises(ValueError):
            self.verify_collection(current=current)

    def test_missing_addition_registration_is_rejected(self):
        registry = copy.deepcopy(self.registry)
        registry["additions"].pop()
        with self.assertRaises(ValueError):
            self.verify_collection(registry=registry)

    def test_registered_asset_missing_from_selectable_inventory_is_rejected(self):
        current = copy.deepcopy(self.current)
        del current[self.registry["additions"][0]["path"]]
        with self.assertRaises(ValueError):
            self.verify_collection(current=current)

    def test_archive_tampering_cannot_be_hidden_by_refreshing_inventory_sha(self):
        row = self.registry["additions"][0]
        path = self.root / row["path"]
        with zipfile.ZipFile(path, "a") as archive:
            archive.writestr("unreviewed-change.txt", "unreviewed artwork")
        self.current[row["path"]]["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
        with self.assertRaises(ValueError):
            self.verify_first_archive()

    def test_stale_inventory_hash_is_rejected(self):
        current = copy.deepcopy(self.current[self.registry["additions"][0]["path"]])
        current["sha256"] = "f" * 64
        with self.assertRaises(ValueError):
            self.verify_first_archive(current=current)

    def test_changed_bindings_and_dimensions_fail_even_with_refreshed_archive_sha(self):
        mutations = {
            "id": "different-new-id",
            "slot": "bottom",
            "characterId": "different-character",
            "sourceSha256": "c" * 64,
            "registrationSha256": "d" * 64,
            "frameWidth": 17,
            "frameHeight": 25,
        }
        for field, value in mutations.items():
            with self.subTest(field=field):
                manifest = copy.deepcopy(self.manifests[0])
                manifest[field] = value
                row = copy.deepcopy(self.registry["additions"][0])
                row["sha256"] = self.write_archive(row["path"], manifest)
                current = self.inventory_row(row, manifest)
                with self.assertRaises(ValueError):
                    self.verify_first_archive(row=row, current=current)

    def test_changed_native_frame_order_or_membership_is_rejected(self):
        for ids in ([5, 2, 9], [2, 5], [2, 5, 9, 12], [2, 5, 5]):
            with self.subTest(ids=ids):
                manifest = copy.deepcopy(self.manifests[0])
                manifest["frames"] = [{"frameId": item} for item in ids]
                row = copy.deepcopy(self.registry["additions"][0])
                row["sha256"] = self.write_archive(row["path"], manifest)
                current = self.inventory_row(row, manifest)
                with self.assertRaises(ValueError):
                    self.verify_first_archive(row=row, current=current)

    def test_duplicate_registered_paths_and_ids_are_rejected(self):
        for field in ("path", "id"):
            with self.subTest(field=field):
                registry = copy.deepcopy(self.registry)
                registry["additions"][1][field] = registry["additions"][0][field]
                with self.assertRaises(ValueError):
                    GUARD.validate_additions_registry(self.baseline, registry)

    def test_separate_accepted_batches_preserve_each_registry(self):
        first, followup = copy.deepcopy(self.registry), copy.deepcopy(self.registry)
        first["additions"] = first["additions"][:2]
        followup["additions"] = followup["additions"][2:]
        originals = copy.deepcopy([first, followup])
        rows = GUARD.validate_additions_registries(self.baseline, [first, followup])
        self.assertEqual(rows, self.registry["additions"])
        self.assertEqual([first, followup], originals)
        GUARD.verify_collection(self.current, self.baseline, rows)

    def test_separate_batches_cannot_shadow_previously_accepted_paths_or_ids(self):
        for field in ("path", "id"):
            with self.subTest(field=field):
                first, followup = copy.deepcopy(self.registry), copy.deepcopy(self.registry)
                first["additions"] = first["additions"][:2]
                followup["additions"] = followup["additions"][2:]
                followup["additions"][0][field] = first["additions"][0][field]
                with self.assertRaisesRegex(ValueError, "across registries"):
                    GUARD.validate_additions_registries(self.baseline, [first, followup])

    def test_followup_must_reference_original_baseline_not_prior_addition(self):
        first, followup = copy.deepcopy(self.registry), copy.deepcopy(self.registry)
        first["additions"] = first["additions"][:2]
        followup["additions"] = followup["additions"][2:]
        donor = first["additions"][0]
        followup["additions"][0].update(
            baselinePath=donor["path"], baselineId=donor["id"],
            baselineSha256=donor["sha256"],
        )
        with self.assertRaisesRegex(ValueError, "Unknown addition baseline"):
            GUARD.validate_additions_registries(self.baseline, [first, followup])

    def test_wrong_baseline_path_id_or_sha_is_rejected(self):
        replacements = {
            "baselinePath": "docs/fixtures/unknown-old.zip",
            "baselineId": "wrong-old-id",
            "baselineSha256": "f" * 64,
        }
        for field, value in replacements.items():
            with self.subTest(field=field):
                registry = copy.deepcopy(self.registry)
                registry["additions"][0][field] = value
                with self.assertRaises(ValueError):
                    GUARD.validate_additions_registry(self.baseline, registry)

    def test_registry_cannot_reuse_historical_id(self):
        registry = copy.deepcopy(self.registry)
        registry["additions"][0]["id"] = self.baseline["garments"][0]["id"]
        with self.assertRaises(ValueError):
            GUARD.validate_additions_registry(self.baseline, registry)

    def test_registry_cannot_rebind_frozen_baseline(self):
        registry = copy.deepcopy(self.registry)
        registry["baselineBindingsSha256"] = "f" * 64
        with self.assertRaises(ValueError):
            GUARD.validate_additions_registry(self.baseline, registry)

    def test_main_entry_rejects_registry_tampering_before_artwork_checks(self):
        baseline_path = self.root / "baseline.json"
        baseline_path.write_text(json.dumps(self.baseline))
        baseline_sha = hashlib.sha256(baseline_path.read_bytes()).hexdigest()
        registry = copy.deepcopy(self.registry)
        registry["baselineBindingsSha256"] = baseline_sha
        registry_path = self.root / "additions.json"
        registry_path.write_text(json.dumps(registry))
        reviewed_sha = hashlib.sha256(registry_path.read_bytes()).hexdigest()
        # Even removing both the declaration and inventory row cannot silently
        # alter the explicit list accepted by the actual verify() entry point.
        removed = registry["additions"].pop()
        registry_path.write_text(json.dumps(registry))
        current = copy.deepcopy(self.current)
        del current[removed["path"]]
        inventory_path = self.root / "docs/wardrobe-coverage/inventory.json"
        inventory_path.parent.mkdir(parents=True, exist_ok=True)
        inventory_path.write_text(json.dumps({"issues": [], "assets": list(current.values())}))
        with patch.multiple(GUARD, ROOT=self.root, BASELINE=baseline_path,
                            BASELINE_SHA=baseline_sha, ADDITIONS=registry_path,
                            ADDITIONS_SHA=reviewed_sha):
            with self.assertRaisesRegex(ValueError, "Reviewed additions registry changed"):
                GUARD.verify()

    def check_independent_registry_pin(self, batch):
        baseline = {**self.baseline, "garments": []}
        baseline_path = self.root / "baseline.json"
        baseline_path.write_text(json.dumps(baseline))
        baseline_sha = hashlib.sha256(baseline_path.read_bytes()).hexdigest()
        first = {**self.registry, "baselineBindingsSha256": baseline_sha, "additions": []}
        first_path = self.root / "first.json"
        first_path.write_text(json.dumps(first))
        permission_path = self.root / "reviewed-permission.json"
        permission_path.write_text("reviewed authored collar coverage")
        followup = {**first, "immutablePermissionFiles": [{
            "path": permission_path.name,
            "sha256": hashlib.sha256(permission_path.read_bytes()).hexdigest(),
        }]}
        selected_path = self.root / f"{batch}.json"
        selected_path.write_text(json.dumps(followup))
        selected_sha = hashlib.sha256(selected_path.read_bytes()).hexdigest()
        other_path = self.root / "other.json"
        other_path.write_text(json.dumps(first))
        other_sha = hashlib.sha256(other_path.read_bytes()).hexdigest()
        followup_path = selected_path if batch == "followup" else other_path
        followup_sha = selected_sha if batch == "followup" else other_sha
        continuity_path = selected_path if batch == "continuity" else other_path
        continuity_sha = selected_sha if batch == "continuity" else other_sha
        capsule_path = selected_path if batch == "capsule" else other_path
        capsule_sha = selected_sha if batch == "capsule" else other_sha
        atelier_path = selected_path if batch == "atelier" else other_path
        atelier_sha = selected_sha if batch == "atelier" else other_sha
        studio_path = selected_path if batch == "studio" else other_path
        studio_sha = selected_sha if batch == "studio" else other_sha
        inventory_path = self.root / "docs/wardrobe-coverage/inventory.json"
        inventory_path.parent.mkdir(parents=True, exist_ok=True)
        inventory_path.write_text(json.dumps({"issues": [], "assets": []}))
        with patch.multiple(
            GUARD, ROOT=self.root, BASELINE=baseline_path, BASELINE_SHA=baseline_sha,
            ADDITIONS=first_path, ADDITIONS_SHA=hashlib.sha256(first_path.read_bytes()).hexdigest(),
            FOLLOWUP_ADDITIONS=followup_path, FOLLOWUP_ADDITIONS_SHA=followup_sha,
            CONTINUITY_ADDITIONS=continuity_path, CONTINUITY_ADDITIONS_SHA=continuity_sha,
            CAPSULE_ADDITIONS=capsule_path, CAPSULE_ADDITIONS_SHA=capsule_sha,
            ATELIER_ADDITIONS=atelier_path, ATELIER_ADDITIONS_SHA=atelier_sha,
            STUDIO_ADDITIONS=studio_path, STUDIO_ADDITIONS_SHA=studio_sha,
            # This fixture isolates the historical registry under test. The
            # side collection has separate source-bound integration checks.
            STUDIO_SIDE_ADDITIONS=other_path, STUDIO_SIDE_ADDITIONS_SHA=other_sha,
            verify_side_release=lambda current: ([], None),
        ):
            report = GUARD.verify()
            self.assertEqual(report[f"{batch}ImmutablePermissionFiles"], 1)
            selected_path.write_text(json.dumps({**followup, "scope": "unreviewed"}))
            with self.assertRaisesRegex(ValueError, f"Reviewed {batch} additions registry changed"):
                GUARD.verify()
            selected_path.write_text(json.dumps(followup))
            permission_path.write_text("broader unreviewed coverage")
            with self.assertRaisesRegex(ValueError, f"Immutable {batch} permission changed"):
                GUARD.verify()

    def test_main_entry_independently_pins_followup_registry_and_permissions(self):
        self.check_independent_registry_pin("followup")

    def test_main_entry_independently_pins_continuity_registry_and_permissions(self):
        self.check_independent_registry_pin("continuity")

    def test_main_entry_independently_pins_capsule_registry_and_permissions(self):
        self.check_independent_registry_pin("capsule")

    def test_main_entry_independently_pins_atelier_registry_and_permissions(self):
        self.check_independent_registry_pin("atelier")

    def test_main_entry_independently_pins_studio_registry_and_permissions(self):
        self.check_independent_registry_pin("studio")


if __name__ == "__main__":
    unittest.main()
