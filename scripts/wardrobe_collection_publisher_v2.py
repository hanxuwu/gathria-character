#!/usr/bin/env python3
"""Configurable append-only publisher for new independently reviewed collections.

The earlier Capsule24 and Atelier24 publishers stay byte-identical. New wrappers
provide their batch size and bounded catalog capacity along with source bindings.
"""
from __future__ import annotations

import copy
from dataclasses import dataclass
import hashlib
import io
import json
from pathlib import Path
import re
import zipfile

from PIL import Image, ImageChops

from wardrobe_collection_baseline import verify_preserved_collection


ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "docs/kling-wardrobe/catalog.json"
BASELINE = ROOT / "artwork/wardrobe-finish/baseline-bindings.json"
BASELINE_SHA = "ced6d00694c81d3d917fd6688c37a5f275c12b768f5c17e762d9afbf9eeac0e2"
GUARD = ROOT / "scripts/verify-wardrobe-finish-preservation.py"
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


@dataclass(frozen=True)
class CollectionConfig:
    directory: str
    id_prefix: str
    label_prefix: str
    guard_pin: str
    publication_format: str
    scope: str
    baseline_reference: dict | None = None
    items_per_group: int = 6
    max_catalog_items: int = 64

    def __post_init__(self):
        if type(self.items_per_group) is not int or not 1 <= self.items_per_group <= 64:
            raise ValueError("Invalid collection group size")
        if self.max_catalog_items not in (64, 128):
            raise ValueError("Invalid bounded catalog capacity")

    @property
    def expected_items(self):
        return len(GROUPS) * self.items_per_group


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


def load_releases(catalog, collection):
    records, releases = [], []
    for group in GROUPS:
        path = ROOT / f"docs/{collection.directory}/{group}/release.json"
        release = json.loads(path.read_text())
        character = group.split("-")[0]
        require(release.get("version") == 1 and release.get("group") == group
                and release.get("character") == character,
                f"Wrong release identity: {path}")
        require(len(release.get("items", [])) == collection.items_per_group,
                f"Expected {collection.items_per_group} ready items in {group}")
        entry = next(c for c in catalog["characters"] if c["key"] == character)
        for field in ("sourceUrl", "registrationUrl"):
            require(field not in release or release[field] == entry[field],
                    f"Release declares another {field}: {path}")
        releases.append({"file": str(path.relative_to(ROOT)), "sha256": digest(path)})
        for row in release["items"]:
            records.append((group, character, row))
    require(len(records) == collection.expected_items,
            f"Expected exactly {collection.expected_items} reviewed collection garments")
    for key in ("id", "file"):
        require(len({row[key] for _, _, row in records}) == collection.expected_items,
                f"Duplicate collection garment {key}")
    require(len({row["preset"]["id"] for _, _, row in records}) == collection.expected_items,
            "Duplicate collection preset ID")
    return records, releases


def publication_plan(collection):
    before_bytes = CATALOG.read_bytes()
    before = json.loads(before_bytes)
    output = copy.deepcopy(before)
    require(digest(BASELINE) == BASELINE_SHA, "Frozen baseline changed")
    frozen = {row["path"]: row for row in json.loads(BASELINE.read_text())["garments"]}
    records, release_files = load_releases(before, collection)
    inventory = json.loads((ROOT / "docs/wardrobe-coverage/inventory.json").read_text())
    require(not inventory["issues"], "Current inventory has unresolved source-binding issues")
    for prior in inventory["assets"]:
        require(digest(local_path(prior["path"])) == prior["sha256"],
                f"A previously inventoried garment changed: {prior['path']}")
    preservation = None
    if collection.baseline_reference:
        preservation = verify_preserved_collection(
            ROOT, collection.baseline_reference, current_catalog=before,
            current_assets={row["path"]: row for row in inventory["assets"]})
    archive_cache, source_cache = {}, {}
    new_rows, accepted, art_hashes = [], [], set()
    for group, character, row in records:
        entry = next(c for c in output["characters"] if c["key"] == character)
        prefix = f"docs/{collection.directory}/assets/{group}/"
        require(row["file"].startswith(prefix) and row["file"].endswith(".zip"),
                f"Garment is outside its independently owned group: {row['file']}")
        require(re.fullmatch(re.escape(collection.id_prefix) + r"-[a-z0-9-]+-v1", row["id"]) is not None,
                f"Garment ID does not use its collection prefix/version: {row['id']}")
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
                f"Wrong collection slot: {path}")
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
        for key, expected in (("sourceSha256", source_sha), ("registrationSha256", registration_sha)):
            require(key not in row or row[key] == expected,
                    f"Release source binding mismatch: {path}: {key}")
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
        for key in ("definition", "donorDefinitions"):
            if key in row:
                definition = row[key]
                require(digest(local_path(definition["file"])) == definition["sha256"],
                        f"Donor definition hash mismatch: {path}: {key}")
        require(local_path(row["review"]).is_file(), f"Missing review document: {row['review']}")
        require(isinstance(row["cnName"], str) and row["cnName"].strip(), f"Missing display name: {path}")
        item = {key: manifest[key] for key in ("id", "name", "slot")}
        item.update(url="/" + row["file"], sha256=row["sha256"])
        append_exact(entry, "items", item)
        preset = row["preset"]
        require(re.fullmatch(re.escape(collection.id_prefix) + r"-[a-z0-9-]+", preset["id"]) is not None,
                f"Preset does not use its collection entry prefix: {preset['id']}")
        require(preset["name"] == collection.label_prefix + " · " + row["cnName"], f"Inconsistent new-look label: {preset['id']}")
        require(preset["id"] == row["id"].removesuffix("-v1"),
                f"Preset ID does not identify its garment: {preset['id']}")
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
        require(len(current["items"]) <= collection.max_catalog_items, f"Character item limit exceeded: {original['key']}")
    registry = {"format": "gathria-wardrobe-finish-additions", "version": 1,
                "baselineBindingsSha256": BASELINE_SHA,
                "scope": collection.scope,
                "immutablePermissionFiles": [], "additions": accepted}
    if collection.baseline_reference:
        registry["preservedBaseline"] = copy.deepcopy(collection.baseline_reference)
    output_bytes = (json.dumps(output, ensure_ascii=False, indent=2) + "\n").encode()
    require(len(output_bytes) <= 256 * 1024, "Catalog network budget exceeded")
    require(CATALOG.read_bytes() == before_bytes, "Catalog changed during validation")
    report = {"format": collection.publication_format, "version": 1,
              "releaseFiles": release_files, "garments": len(new_rows), "looks": len(new_rows),
              "nativeGarmentFrames": sum(row["nativeFrames"] for row in new_rows),
              "catalogBeforeSha256": hashlib.sha256(before_bytes).hexdigest(),
              "catalogAfterSha256": hashlib.sha256(output_bytes).hexdigest(),
              "previousInventoryFilesChecked": len(inventory["assets"]),
              "oldCatalogRowsExact": True, "newSourceViews": ["original"], "releases": new_rows}
    if preservation:
        report["baseCommit"] = preservation["commit"]
        report["preservedPreviousCollection"] = preservation
    return before_bytes, output_bytes, registry, report


def publish(collection, write=False):
    registry_path = ROOT / f"artwork/{collection.directory}/accepted-additions.json"
    report_path = ROOT / f"docs/{collection.directory}/publication.json"
    before_bytes, output_bytes, registry, report = publication_plan(collection)
    registry_bytes = (json.dumps(registry, ensure_ascii=False, indent=2) + "\n").encode()
    registry_sha = hashlib.sha256(registry_bytes).hexdigest()
    report["registrySha256"] = registry_sha
    report["mode"] = "publish" if write else "check"
    if write:
        existing = json.loads(registry_path.read_text()) if registry_path.exists() else None
        require(not existing or not existing.get("additions") or existing == registry,
                "Refuse to replace a previously accepted nonempty collection registry")
        guard_before = GUARD.read_text()
        if existing == registry and report_path.exists():
            published = json.loads(report_path.read_text())
            require(published["catalogAfterSha256"] == report["catalogAfterSha256"]
                    and published["registrySha256"] == registry_sha
                    and published["releaseFiles"] == report["releaseFiles"]
                    and f'{collection.guard_pin} = "{registry_sha}"' in guard_before,
                    "Already-published collection evidence no longer matches its files")
            print(json.dumps({"mode": "already-published", "garments": collection.expected_items,
                              "registrySha256": registry_sha, "publishedReportRetained": True}))
            return
        require(len(re.findall(rf'^{re.escape(collection.guard_pin)} = "[a-f0-9]{{64}}"$', guard_before, re.M)) == 1,
                "Independent collection registry pin is not installed in the guard")
        updated_guard = re.sub(rf'^{re.escape(collection.guard_pin)} = "[a-f0-9]{{64}}"$',
                               f'{collection.guard_pin} = "{registry_sha}"', guard_before, flags=re.M)
        require(CATALOG.read_bytes() == before_bytes, "Catalog changed before publication")
        registry_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.parent.mkdir(parents=True, exist_ok=True)
        registry_path.write_bytes(registry_bytes)
        GUARD.write_text(updated_guard)
        CATALOG.write_bytes(output_bytes)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({key: value for key, value in report.items() if key != "releases"}, ensure_ascii=False, indent=2))
