"""Verify a hash-pinned prior wardrobe collection without requiring Git history."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path


def require(condition, message):
    if not condition:
        raise ValueError(message)


def safe_path(root, value):
    require(isinstance(value, str) and value and not Path(value).is_absolute()
            and Path(value).as_posix() == value and ".." not in Path(value).parts,
            f"Invalid preserved collection path: {value!r}")
    path = (root / value).resolve()
    require(path.is_relative_to(root.resolve()), f"Preserved path escapes repository: {value}")
    return path


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify_preserved_collection(root, reference, *, current_assets=None, current_catalog=None):
    """Keep all previous artwork bytes and catalog rows while allowing appends."""
    path = safe_path(root, reference["file"])
    require(digest(path) == reference["sha256"], "Preserved collection snapshot changed")
    snapshot = json.loads(path.read_text())
    require(snapshot.get("format") == "gathria-wardrobe-collection-baseline"
            and snapshot.get("version") == 1
            and snapshot.get("commit") == reference["commit"],
            "Invalid preserved collection identity")
    assets = snapshot["assets"]
    require(len(assets) == reference["assetCount"]
            and len({row["path"] for row in assets}) == len(assets),
            "Preserved collection asset coverage changed")
    if current_assets is None:
        inventory = json.loads((root / "docs/wardrobe-coverage/inventory.json").read_text())
        current_assets = {row["path"]: row for row in inventory["assets"]}
    for row in assets:
        require(row["path"] in current_assets,
                f"Historical selectable garment removed: {row['path']}")
        current = current_assets[row["path"]]
        require(current["id"] == row["id"] and current["sha256"] == row["sha256"],
                f"Preserved garment inventory changed: {row['path']}")
        require(digest(safe_path(root, row["path"])) == row["sha256"],
                f"Preserved garment bytes changed: {row['path']}")
    require(hashlib.sha256(snapshot["catalogText"].encode()).hexdigest()
            == snapshot["catalogSha256"], "Preserved catalog snapshot checksum changed")
    old = json.loads(snapshot["catalogText"])
    current = current_catalog if current_catalog is not None else json.loads(
        safe_path(root, snapshot["catalogPath"]).read_text())
    require(set(old) == set(current)
            and [row["key"] for row in old["characters"]]
            == [row["key"] for row in current["characters"]],
            "Preserved catalog characters changed")
    for key, value in old.items():
        if key != "characters":
            require(current[key] == value, f"Preserved catalog field changed: {key}")
    for original, actual in zip(old["characters"], current["characters"]):
        require(set(original) == set(actual), f"Preserved character fields changed: {original['key']}")
        for key, value in original.items():
            require(actual[key][:len(value)] == value if key in ("items", "presets")
                    else actual[key] == value,
                    f"Preserved catalog rows changed: {original['key']}/{key}")
    return {"commit": reference["commit"], "preservedAssets": len(assets),
            "oldCatalogRowsExact": True, "snapshotSha256": reference["sha256"]}
