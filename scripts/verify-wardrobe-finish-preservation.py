#!/usr/bin/env python3
"""Verify source pixels/timing, shared anchors and frame identities after refits.

The frozen, hash-pinned input needs no temporary files or Git history. Garment
artwork itself is checked by the separate per-repair pixel-scope verifiers.
This check does not certify visual quality or arbitrary outfit combinations.
"""
import argparse
import hashlib
import json
import zipfile
from pathlib import Path

from wardrobe_collection_baseline import verify_preserved_collection
from studio_side_release import verify_side_release

ROOT = Path(__file__).resolve().parents[1]
BASELINE = ROOT / "artwork/wardrobe-finish/baseline-bindings.json"
BASELINE_SHA = "ced6d00694c81d3d917fd6688c37a5f275c12b768f5c17e762d9afbf9eeac0e2"
ADDITIONS = ROOT / "artwork/wardrobe-finish/accepted-additions.json"
ADDITIONS_SHA = "954d43cac61a8a2b2ac4d5408188104d500738b242c0a888a6b5bed76f127f66"
FOLLOWUP_ADDITIONS = ROOT / "artwork/core-look-followup/accepted-additions.json"
FOLLOWUP_ADDITIONS_SHA = "9d4f41818f9f2f4fd6dd40179e7b836542879aab15b7d55dd934b8d5c48aae91"
CONTINUITY_ADDITIONS = ROOT / "artwork/core-look-continuity/accepted-additions.json"
CONTINUITY_ADDITIONS_SHA = "2b971aa7a08a4c62bc8f6e2a9462a13d9af7a85892b99e049d4f04c55617b53c"
CAPSULE_ADDITIONS = ROOT / "artwork/kling-capsule-24/accepted-additions.json"
CAPSULE_ADDITIONS_SHA = "860c8e221b7113574b5b9e2e5d406d938677f36946a9bf1495237e566e157b21"
ATELIER_ADDITIONS = ROOT / "artwork/kling-atelier-24/accepted-additions.json"
ATELIER_ADDITIONS_SHA = "fdf90fb217e34968cfd4a6f86303116647d406fee9e202c45f253bedf44f5520"
STUDIO_ADDITIONS = ROOT / "artwork/kling-studio-32/accepted-additions.json"
STUDIO_ADDITIONS_SHA = "26d7f558c1e8c4fa6010d6ed172813189a31e569a35fc3e3fe23541749eaf425"
STUDIO_SIDE_ADDITIONS = ROOT / "artwork/kling-studio-side/accepted-additions.json"
STUDIO_SIDE_ADDITIONS_SHA = "435878f7577ed0888af88eda40a8eb5be7acd32d7a742b73ab5f59ca8cf8bd2a"
BINDING_KEYS = ("slot", "characterId", "sourceSha256", "registrationSha256",
                "frameWidth", "frameHeight")


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate_additions_registry(baseline, registry):
    """Only new paths may opt into reviewed artwork; none replace old entries."""
    require(registry.get("format") == "gathria-wardrobe-finish-additions"
            and registry.get("version") == 1, "Invalid additions registry format")
    require(registry.get("baselineBindingsSha256") == BASELINE_SHA,
            "Additions registry uses another frozen baseline")
    rows = registry.get("additions")
    require(isinstance(rows, list), "Invalid additions registry rows")
    old = {row["path"]: row for row in baseline["garments"]}
    paths, ids = set(), {row["id"] for row in baseline["garments"]}
    for row in rows:
        path = row["path"]
        require(isinstance(path, str) and path and not Path(path).is_absolute()
                and Path(path).as_posix() == path and ".." not in Path(path).parts,
                "Addition path must be repository-relative")
        require(path not in old, f"Addition cannot replace a baseline path: {path}")
        require(path not in paths, f"Duplicate addition path: {path}")
        require(isinstance(row["id"], str) and row["id"] and row["id"] not in ids,
                f"Duplicate or invalid addition ID: {path}")
        require(row["baselinePath"] in old, f"Unknown addition baseline: {path}")
        reference = old[row["baselinePath"]]
        # This is the frozen binding row, not the current artwork donor's hash.
        # Historical garment refits keep their original checks below.
        require(row["baselineId"] == reference["id"]
                and row["baselineSha256"] == reference["sha256"],
                f"Addition baseline identity changed: {path}")
        require(isinstance(row["sha256"], str) and len(row["sha256"]) == 64
                and all(c in "0123456789abcdef" for c in row["sha256"]),
                f"Invalid reviewed addition hash: {path}")
        paths.add(path)
        ids.add(row["id"])
    return rows


def validate_additions_registries(baseline, registries):
    """Independent accepted batches keep their own pins and cannot shadow one another."""
    additions, paths, ids = [], set(), set()
    for registry in registries:
        for row in validate_additions_registry(baseline, registry):
            require(row["path"] not in paths,
                    f"Duplicate addition path across registries: {row['path']}")
            require(row["id"] not in ids,
                    f"Duplicate addition ID across registries: {row['id']}")
            paths.add(row["path"])
            ids.add(row["id"])
            additions.append(row)
    return additions


def verify_collection(current, baseline, additions):
    baseline_paths = {row["path"] for row in baseline["garments"]}
    addition_paths = {row["path"] for row in additions}
    require(not baseline_paths.intersection(addition_paths),
            "Addition registry cannot replace a baseline garment")
    require(baseline_paths <= set(current), "Historical selectable garment removed")
    require(set(current) == baseline_paths | addition_paths,
            "Selectable garment collection differs from baseline plus registered additions")


def verify_added_garment(root, row, baseline_row, current_row):
    """Pin accepted art bytes, then independently retain the old source binding."""
    path = root / row["path"]
    actual_sha = digest(path)
    require(actual_sha == row["sha256"], f"Reviewed addition archive changed: {row['path']}")
    require(actual_sha == current_row["sha256"], f"Stale current inventory: {row['path']}")
    with zipfile.ZipFile(path) as archive:
        manifest = json.loads(archive.read("manifest.json"))
    require(manifest["id"] == row["id"], f"Changed addition ID: {row['path']}")
    for key in BINDING_KEYS:
        require(manifest[key] == baseline_row[key],
                f"Changed addition {key}: {row['path']}")
    ids = [frame["frameId"] for frame in manifest["frames"]]
    require(ids == baseline_row["frameIds"],
            f"Addition native frame order or IDs changed: {row['path']}")
    for key in ("id", *BINDING_KEYS):
        require(current_row[key] == manifest[key],
                f"Stale addition inventory {key}: {row['path']}")
    require(current_row["frameIds"] == ids and current_row["frameCount"] == len(ids),
            f"Stale addition inventory frame IDs: {row['path']}")
    return {"path": row["path"], "id": row["id"], "sha256": actual_sha,
            "baselinePath": row["baselinePath"], "baselineId": baseline_row["id"],
            "frozenBaselineSha256": baseline_row["sha256"],
            "frameCount": len(ids), "review": row["review"]}


def verify():
    require(digest(BASELINE) == BASELINE_SHA, "Frozen source/anchor baseline changed")
    baseline = json.loads(BASELINE.read_text())
    inventory = json.loads((ROOT / "docs/wardrobe-coverage/inventory.json").read_text())
    require(not inventory["issues"], "Active garment inventory has binding/frame errors")
    unchanged = {}
    for kind in ("sources", "registrations", "immutablePermissionFiles"):
        for row in baseline[kind]:
            require(digest(ROOT / row["path"]) == row["sha256"],
                    f"Immutable {kind} changed: {row['path']}")
        unchanged[kind] = len(baseline[kind])
    current = {row["path"]: row for row in inventory["assets"]}
    require(len(current) == len(inventory["assets"]), "Duplicate active asset path")
    require(digest(ADDITIONS) == ADDITIONS_SHA, "Reviewed additions registry changed")
    require(digest(FOLLOWUP_ADDITIONS) == FOLLOWUP_ADDITIONS_SHA,
            "Reviewed followup additions registry changed")
    require(digest(CONTINUITY_ADDITIONS) == CONTINUITY_ADDITIONS_SHA,
            "Reviewed continuity additions registry changed")
    require(digest(CAPSULE_ADDITIONS) == CAPSULE_ADDITIONS_SHA,
            "Reviewed capsule additions registry changed")
    require(digest(ATELIER_ADDITIONS) == ATELIER_ADDITIONS_SHA,
            "Reviewed atelier additions registry changed")
    require(digest(STUDIO_ADDITIONS) == STUDIO_ADDITIONS_SHA,
            "Reviewed studio additions registry changed")
    followup = json.loads(FOLLOWUP_ADDITIONS.read_text())
    continuity = json.loads(CONTINUITY_ADDITIONS.read_text())
    capsule = json.loads(CAPSULE_ADDITIONS.read_text())
    atelier = json.loads(ATELIER_ADDITIONS.read_text())
    studio = json.loads(STUDIO_ADDITIONS.read_text())
    additions = validate_additions_registries(
        baseline, [json.loads(ADDITIONS.read_text()), followup, continuity, capsule, atelier, studio])
    for row in followup.get("immutablePermissionFiles", []):
        require(digest(ROOT / row["path"]) == row["sha256"],
                f"Immutable followup permission changed: {row['path']}")
    for row in continuity.get("immutablePermissionFiles", []):
        require(digest(ROOT / row["path"]) == row["sha256"],
                f"Immutable continuity permission changed: {row['path']}")
    for row in capsule.get("immutablePermissionFiles", []):
        require(digest(ROOT / row["path"]) == row["sha256"],
                f"Immutable capsule permission changed: {row['path']}")
    for row in atelier.get("immutablePermissionFiles", []):
        require(digest(ROOT / row["path"]) == row["sha256"],
                f"Immutable atelier permission changed: {row['path']}")
    for row in studio.get("immutablePermissionFiles", []):
        require(digest(ROOT / row["path"]) == row["sha256"],
                f"Immutable studio permission changed: {row['path']}")
    studio_previous_collection = verify_preserved_collection(
        ROOT, studio["preservedBaseline"], current_assets=current,
    ) if studio.get("preservedBaseline") else None
    previous_collection = verify_preserved_collection(
        ROOT, atelier["preservedBaseline"], current_assets=current,
    ) if atelier.get("preservedBaseline") else None
    require(digest(STUDIO_SIDE_ADDITIONS) == STUDIO_SIDE_ADDITIONS_SHA,
            "Reviewed studio side additions registry changed")
    side_additions, side_previous_collection = verify_side_release(current)
    verify_collection(current, baseline, [*additions, *side_additions])
    changes = []
    for old in baseline["garments"]:
        path = ROOT / old["path"]
        actual_sha = digest(path)
        require(actual_sha == current[old["path"]]["sha256"],
                f"Stale current inventory: {old['path']}")
        with zipfile.ZipFile(path) as archive:
            manifest = json.loads(archive.read("manifest.json"))
        for key in ("id", "slot", "characterId", "sourceSha256", "registrationSha256",
                    "frameWidth", "frameHeight"):
            require(manifest[key] == old[key], f"Changed {key}: {old['path']}")
        ids = [row["frameId"] for row in manifest["frames"]]
        require(ids == old["frameIds"], f"Native frame order or IDs changed: {old['path']}")
        if actual_sha != old["sha256"]:
            changes.append({"path": old["path"], "beforeSha256": old["sha256"],
                            "sha256": actual_sha, "frameCount": len(ids)})
    old_by_path = {row["path"]: row for row in baseline["garments"]}
    reviewed = [verify_added_garment(ROOT, row, old_by_path[row["baselinePath"]],
                                    current[row["path"]]) for row in additions]
    reviewed.extend(side_additions)
    return {
        "format": "gathria-wardrobe-finish-preservation",
        "version": 1,
        "baselineCommit": baseline["commit"],
        "baselineBindingsSha256": BASELINE_SHA,
        "additionsRegistrySha256": ADDITIONS_SHA,
        "followupAdditionsRegistrySha256": FOLLOWUP_ADDITIONS_SHA,
        "followupImmutablePermissionFiles": len(followup.get("immutablePermissionFiles", [])),
        "continuityAdditionsRegistrySha256": CONTINUITY_ADDITIONS_SHA,
        "continuityImmutablePermissionFiles": len(continuity.get("immutablePermissionFiles", [])),
        "capsuleAdditionsRegistrySha256": CAPSULE_ADDITIONS_SHA,
        "capsuleImmutablePermissionFiles": len(capsule.get("immutablePermissionFiles", [])),
        "atelierAdditionsRegistrySha256": ATELIER_ADDITIONS_SHA,
        "atelierImmutablePermissionFiles": len(atelier.get("immutablePermissionFiles", [])),
        "atelierPreservedPreviousCollection": previous_collection,
        "studioAdditionsRegistrySha256": STUDIO_ADDITIONS_SHA,
        "studioImmutablePermissionFiles": len(studio.get("immutablePermissionFiles", [])),
        "studioPreservedPreviousCollection": studio_previous_collection,
        "studioSideAdditionsRegistrySha256": STUDIO_SIDE_ADDITIONS_SHA,
        "studioSidePreservedPreviousCollection": side_previous_collection,
        "byteExact": unchanged,
        "nativeGarmentIdentityAndFrameOrderExact": len(current),
        "baselineGarments": len(baseline["garments"]),
        "changedGarments": len(changes),
        "unchangedGarments": len(baseline["garments"]) - len(changes),
        "changes": changes,
        "reviewedAdditions": len(reviewed),
        "additions": reviewed,
        "limit": "Source pixels, timing, old permission maps and shared registration are exact. "
                 "Garment art changes require separate scoped repair validation and visual review.",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write-report", type=Path)
    args = parser.parse_args()
    result = verify()
    if args.write_report:
        args.write_report.parent.mkdir(parents=True, exist_ok=True)
        args.write_report.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({key: value for key, value in result.items() if key != "changes"}))
