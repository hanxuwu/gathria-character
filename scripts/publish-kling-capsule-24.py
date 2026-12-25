#!/usr/bin/env python3
"""Validate and append 24 source-bound capsule looks without rewriting history.

Default mode is read-only. Use --publish only after the frozen donor fits and
actual visual evidence have been reviewed. No archive artwork is modified here.
The actual fitting template and frozen preservation baseline are separate facts.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import io
import json
from pathlib import Path
import re
import zipfile

from PIL import Image, ImageChops


ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "docs/kling-wardrobe/catalog.json"
BASELINE = ROOT / "artwork/wardrobe-finish/baseline-bindings.json"
BASELINE_SHA = "ced6d00694c81d3d917fd6688c37a5f275c12b768f5c17e762d9afbf9eeac0e2"
REGISTRY = ROOT / "artwork/kling-capsule-24/accepted-additions.json"
GUARD = ROOT / "scripts/verify-wardrobe-finish-preservation.py"
REPORT = ROOT / "docs/kling-capsule-24/publication.json"
GROUPS = ("male-day", "male-evening", "female-day", "female-evening")
SLOTS = {"top", "bottom", "fullBody", "shoes"}
BINDINGS = ("slot", "characterId", "sourceSha256", "registrationSha256",
            "frameWidth", "frameHeight")
TEMPLATE_BASELINES = {
    "docs/kling-wardrobe/garments/male/teal-camp-shirt-v5.zip":
        "docs/kling-wardrobe/garments/male/teal-camp-shirt-v5.zip",
    "docs/core-look-continuity/neckline/assets/core-ivory-finished-collar-v2.zip":
        "docs/kling-wardrobe/garments/female/ivory-wedding-dress-v9.zip",
    "docs/core-look-followup/neckline/assets/core-ivory-raised-collar-v1.zip":
        "docs/kling-wardrobe/garments/female/ivory-wedding-dress-v9.zip",
    "docs/core-look-followup/neckline/assets/core-coral-raised-collar-v1.zip":
        "docs/kling-wardrobe/garments/female/coral-daydress-v9.zip",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def local_path(value):
    require(isinstance(value, str) and value and not value.startswith("/"),
            f"Expected repository-relative path: {value!r}")
    path = (ROOT / value).resolve()
    require(path.is_relative_to(ROOT) and Path(value).as_posix() == value
            and ".." not in Path(value).parts, f"Unsafe asset path: {value}")
    return path


def load_archive(path):
    with zipfile.ZipFile(path) as archive:
        require(archive.testzip() is None, f"Corrupt archive: {path}")
        names = archive.namelist()
        require(len(names) == len(set(names)), f"Duplicate ZIP entries: {path}")
        manifest = json.loads(archive.read("manifest.json"))
        files = {name: archive.read(name) for name in names}
    return manifest, files


def append_exact(entry, field, row):
    existing = next((item for item in entry[field] if item["id"] == row["id"]), None)
    if existing is None:
        entry[field].append(row)
    else:
        require(existing == row, f"Refuse to replace published {field}/{row['id']}")


def frozen_metadata(manifest):
    return {key: value for key, value in manifest.items()
            if key not in ("id", "name", "provenance")}


def load_releases(catalog):
    records, releases = [], []
    for group in GROUPS:
        path = ROOT / f"docs/kling-capsule-24/{group}/release.json"
        release = json.loads(path.read_text())
        character = group.split("-")[0]
        require(release.get("version") == 1 and release.get("group") == group
                and release.get("character") == character,
                f"Wrong release identity: {path}")
        require(len(release.get("items", [])) == 6, f"Expected six ready items in {group}")
        entry = next(c for c in catalog["characters"] if c["key"] == character)
        for field in ("sourceUrl", "registrationUrl"):
            require(field not in release or release[field] == entry[field],
                    f"Release declares another {field}: {path}")
        releases.append({"file": str(path.relative_to(ROOT)), "sha256": digest(path)})
        for row in release["items"]:
            records.append((group, character, row))
    require(len(records) == 24, "Expected exactly 24 reviewed capsule garments")
    for key in ("id", "file"):
        require(len({row[key] for _, _, row in records}) == 24,
                f"Duplicate capsule garment {key}")
    require(len({row["preset"]["id"] for _, _, row in records}) == 24,
            "Duplicate capsule preset ID")
    return records, releases


def publication_plan():
    before_bytes = CATALOG.read_bytes()
    before = json.loads(before_bytes)
    output = copy.deepcopy(before)
    require(digest(BASELINE) == BASELINE_SHA, "Frozen baseline changed")
    frozen = {row["path"]: row for row in json.loads(BASELINE.read_text())["garments"]}
    records, release_files = load_releases(before)
    inventory = json.loads((ROOT / "docs/wardrobe-coverage/inventory.json").read_text())
    require(not inventory["issues"], "Current inventory has unresolved source-binding issues")
    for prior in inventory["assets"]:
        require(digest(local_path(prior["path"])) == prior["sha256"],
                f"A previously inventoried garment changed: {prior['path']}")
    archive_cache, source_cache = {}, {}
    new_rows, accepted, art_hashes = [], [], set()
    for group, character, row in records:
        entry = next(c for c in output["characters"] if c["key"] == character)
        prefix = f"docs/kling-capsule-24/assets/{group}/"
        require(row["file"].startswith(prefix) and row["file"].endswith(".zip"),
                f"Garment is outside its independently owned group: {row['file']}")
        path = local_path(row["file"])
        require(digest(path) == row["sha256"], f"Release hash mismatch: {path}")
        require("bytes" not in row or row["bytes"] == path.stat().st_size,
                f"Release size mismatch: {path}")
        manifest, files = load_archive(path)
        template_path = row["sourceTemplate"]
        require(template_path in TEMPLATE_BASELINES, f"Unreviewed fitting template: {template_path}")
        if template_path not in archive_cache:
            archive_cache[template_path] = load_archive(local_path(template_path))
        template, template_files = archive_cache[template_path]
        template_sha = digest(local_path(template_path))
        for key in ("sourceTemplateSha256", "baseSha256"):
            require(key not in row or row[key] == template_sha,
                    f"Release fitting-template hash mismatch: {path}: {key}")
        old = frozen[TEMPLATE_BASELINES[template_path]]
        require(manifest.get("format") == "gathria-sprite-garment"
                and manifest["id"] == row["id"] and manifest["name"] == row["name"],
                f"Release identity does not match garment: {path}")
        require(manifest["slot"] == ("top" if character == "male" else "fullBody"),
                f"Wrong capsule slot: {path}")
        require(manifest["characterId"] == entry["characterId"], f"Wrong source character: {path}")
        require(frozen_metadata(manifest) == frozen_metadata(template),
                f"Fitting changed protection, atlas geometry or bindings: {path}")
        for key in BINDINGS:
            require(manifest[key] == old[key], f"Frozen binding changed: {path}: {key}")
        frame_ids = [f["frameId"] for f in manifest["frames"]]
        require(frame_ids == old["frameIds"], f"Frozen frame order changed: {path}")
        require(len(frame_ids) == (88 if character == "male" else 96), f"Incomplete native bank: {path}")
        require("nativeFrames" not in row or row["nativeFrames"] == len(frame_ids),
                f"Release frame-count mismatch: {path}")
        if character not in source_cache:
            source = local_path(entry["sourceUrl"].lstrip("/"))
            registration = local_path(entry["registrationUrl"].lstrip("/"))
            with zipfile.ZipFile(source) as archive:
                native = json.loads(archive.read("manifest.json"))
            source_cache[character] = (digest(source), digest(registration),
                                       [f["id"] for f in native["frames"]])
        source_sha, registration_sha, source_ids = source_cache[character]
        require(manifest["sourceSha256"] == source_sha
                and manifest["registrationSha256"] == registration_sha
                and frame_ids == source_ids, f"Current source binding mismatch: {path}")
        patch_hash = hashlib.sha256()
        has_new_cloth = False
        for page in manifest["pages"]:
            require(files[page["maskFile"]] == template_files[page["maskFile"]],
                    f"Ownership PNG bytes changed: {path}")
            with Image.open(io.BytesIO(files[page["file"]])) as candidate_image, \
                    Image.open(io.BytesIO(template_files[page["file"]])) as template_image:
                require(candidate_image.size == template_image.size,
                        f"Atlas dimensions changed: {path}: {page['file']}")
                alpha_difference = ImageChops.difference(candidate_image.convert("RGBA").getchannel("A"),
                                                        template_image.convert("RGBA").getchannel("A"))
                require(alpha_difference.getbbox() is None,
                        f"Reviewed cloth alpha changed: {path}: {page['file']}")
            patch_hash.update(files[page["file"]])
            has_new_cloth |= files[page["file"]] != template_files[page["file"]]
        require(has_new_cloth, f"No new cloth artwork in {path}")
        require(patch_hash.hexdigest() not in art_hashes, f"Duplicate artwork under another ID: {path}")
        art_hashes.add(patch_hash.hexdigest())
        donor = row["donor"]
        require(digest(local_path(donor["file"])) == donor["sha256"], f"Donor hash mismatch: {path}")
        require(local_path(row["review"]).is_file(), f"Missing review document: {row['review']}")
        require(isinstance(row["cnName"], str) and row["cnName"].strip(), f"Missing display name: {path}")
        item = {key: manifest[key] for key in ("id", "name", "slot")}
        item.update(url="/" + row["file"], sha256=row["sha256"])
        append_exact(entry, "items", item)
        preset = row["preset"]
        require(re.fullmatch(r"capsule24-[a-z0-9-]+", preset["id"]) is not None,
                f"Preset does not use its capsule entry prefix: {preset['id']}")
        require(preset["name"] == "新套装 · " + row["cnName"], f"Inconsistent new-look label: {preset['id']}")
        selection = preset["selection"]
        require(set(selection) == SLOTS, f"Incomplete preset selection: {preset['id']}")
        require(selection[manifest["slot"]] == row["id"], f"Preset does not select its new garment: {preset['id']}")
        require(not (selection["fullBody"] and (selection["top"] or selection["bottom"])),
                f"Conflicting clothing selection: {preset['id']}")
        for slot, selected in selection.items():
            require(selected is None or any(i["id"] == selected and i["slot"] == slot for i in entry["items"]),
                    f"Unavailable outfit component {preset['id']}/{slot}: {selected}")
        append_exact(entry, "presets", {key: preset[key] for key in ("id", "name", "selection")})
        accepted.append({"path": row["file"], "id": row["id"], "sha256": row["sha256"],
                         "baselinePath": old["path"], "baselineId": old["id"],
                         "baselineSha256": old["sha256"], "review": row["review"]})
        new_rows.append({"character": character, "group": group, "item": item, "preset": preset,
                         "sourceTemplate": template_path, "sourceTemplateSha256": template_sha,
                         "nativeFrames": len(frame_ids), "ownershipPngBytesExact": True,
                         "atlasAlphaExact": True,
                         "geometryAndProtectionMetadataExact": True, "clothArtworkSha256": patch_hash.hexdigest(),
                         "donor": donor, "sourceSha256": source_sha, "registrationSha256": registration_sha})
    for original in before["characters"]:
        current = next(c for c in output["characters"] if c["key"] == original["key"])
        for field, value in original.items():
            require(current[field][:len(value)] == value if field in ("items", "presets")
                    else current[field] == value, f"Historical catalog data changed: {original['key']}/{field}")
        require(len(current["items"]) <= 64, f"Character item limit exceeded: {original['key']}")
    registry = {"format": "gathria-wardrobe-finish-additions", "version": 1,
                "baselineBindingsSha256": BASELINE_SHA,
                "scope": "Twenty-four independent original-view cloth designs on reviewed cuts. Previous 121 selectable archives, source artwork, ownership/alpha and protection profiles are retained. This registry pins accepted artwork and native source bindings; visual acceptance is recorded separately.",
                "immutablePermissionFiles": [], "additions": accepted}
    output_bytes = (json.dumps(output, ensure_ascii=False, indent=2) + "\n").encode()
    require(len(output_bytes) <= 256 * 1024, "Catalog network budget exceeded")
    require(CATALOG.read_bytes() == before_bytes, "Catalog changed during validation")
    report = {"format": "gathria-capsule24-publication", "version": 1,
              "releaseFiles": release_files, "garments": len(new_rows), "looks": len(new_rows),
              "nativeGarmentFrames": sum(row["nativeFrames"] for row in new_rows),
              "catalogBeforeSha256": hashlib.sha256(before_bytes).hexdigest(),
              "catalogAfterSha256": hashlib.sha256(output_bytes).hexdigest(),
              "previousInventoryFilesChecked": len(inventory["assets"]),
              "oldCatalogRowsExact": True, "newSourceViews": ["original"], "releases": new_rows}
    return before_bytes, output_bytes, registry, report


def publish(write=False):
    before_bytes, output_bytes, registry, report = publication_plan()
    registry_bytes = (json.dumps(registry, ensure_ascii=False, indent=2) + "\n").encode()
    registry_sha = hashlib.sha256(registry_bytes).hexdigest()
    report["registrySha256"] = registry_sha
    report["mode"] = "publish" if write else "check"
    if write:
        existing = json.loads(REGISTRY.read_text()) if REGISTRY.exists() else None
        require(not existing or not existing.get("additions") or existing == registry,
                "Refuse to replace a previously accepted nonempty capsule registry")
        guard_before = GUARD.read_text()
        if existing == registry and REPORT.exists():
            published = json.loads(REPORT.read_text())
            require(published["catalogAfterSha256"] == report["catalogAfterSha256"]
                    and published["registrySha256"] == registry_sha
                    and published["releaseFiles"] == report["releaseFiles"]
                    and f'CAPSULE_ADDITIONS_SHA = "{registry_sha}"' in guard_before,
                    "Already-published capsule evidence no longer matches its files")
            print(json.dumps({"mode": "already-published", "garments": 24,
                              "registrySha256": registry_sha, "publishedReportRetained": True}))
            return
        require(len(re.findall(r'^CAPSULE_ADDITIONS_SHA = "[a-f0-9]{64}"$', guard_before, re.M)) == 1,
                "Independent capsule registry pin is not installed in the guard")
        updated_guard = re.sub(r'^CAPSULE_ADDITIONS_SHA = "[a-f0-9]{64}"$',
                               f'CAPSULE_ADDITIONS_SHA = "{registry_sha}"', guard_before, flags=re.M)
        require(CATALOG.read_bytes() == before_bytes, "Catalog changed before publication")
        REGISTRY.parent.mkdir(parents=True, exist_ok=True)
        REPORT.parent.mkdir(parents=True, exist_ok=True)
        REGISTRY.write_bytes(registry_bytes)
        GUARD.write_text(updated_guard)
        CATALOG.write_bytes(output_bytes)
        REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({key: value for key, value in report.items() if key != "releases"}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Validate all frozen releases without writing files (the default).")
    mode.add_argument("--publish", action="store_true", help="Append the reviewed assets and freeze their separate registry.")
    publish(parser.parse_args().publish)
