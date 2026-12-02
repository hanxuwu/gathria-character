#!/usr/bin/env python3
"""Rehash completed Studio32 production evidence and its published catalog bindings."""
from pathlib import Path
import argparse
import hashlib
import json

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
COLLECTION = "docs/kling-studio-32"
GROUPS = ("male-day", "male-evening", "female-day", "female-evening")
SELF = str(Path(__file__).relative_to(ROOT))


def local(name):
    path = (ROOT / name.removeprefix("/")).resolve()
    assert path.is_relative_to(ROOT), name
    return path


def read(name):
    return json.loads(local(name).read_text())


def write(name, value):
    path = local(name)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n")


class Rehash:
    def __init__(self):
        self.files = {}

    def digest(self, name):
        path = local(name)
        if path not in self.files:
            before = path.stat()
            digest = hashlib.sha256()
            with path.open("rb") as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                    digest.update(chunk)
            after = path.stat()
            assert self.identity(before) == self.identity(after), name
            self.files[path] = (digest.hexdigest(), self.identity(after))
        return self.files[path][0]

    @staticmethod
    def identity(stat):
        return stat.st_dev, stat.st_ino, stat.st_size, stat.st_mtime_ns

    def check(self, name, expected):
        actual = self.digest(name)
        assert actual == expected, f"Stale SHA: {name} ({actual} != {expected})"

    def artifact(self, row):
        self.check(row["file"], row["sha256"])
        if "bytes" in row:
            assert local(row["file"]).stat().st_size == row["bytes"], row["file"]

    def stable(self):
        for path, (_, identity) in self.files.items():
            assert self.identity(path.stat()) == identity, f"Changed while aggregating: {path}"


def accept(verify):
    output = f"{COLLECTION}/acceptance/collection-summary.json"
    write(output, {"format": "gathria-studio-collection-acceptance", "version": 2,
                   "allTechnicalChecksPassed": False})
    catalog_path = "docs/kling-wardrobe/catalog.json"
    catalog_sha = verify.digest(catalog_path)
    catalog = read(catalog_path)
    cases, groups, thumbnails, common_code = [], [], set(), None
    for group in GROUPS:
        gender = group.split("-")[0]
        expected_count = 88 if gender == "male" else 96
        summary_path = f"{COLLECTION}/acceptance/{group}/summary.json"
        summary = read(summary_path)
        assert summary["allTechnicalChecksPassed"] and summary["completeGroup"]
        assert summary["cases"] == summary["groupSize"] == 8
        assert summary["group"] == group and summary["character"] == gender
        assert summary["nativeFrames"] == 8 * expected_count
        release_path = f"{COLLECTION}/{group}/release.json"
        assert summary["releasePath"] == release_path
        verify.check(release_path, summary["releaseSha256"])
        release = read(release_path)
        assert release["group"] == group and release["character"] == gender
        assert len(release["items"]) == 8
        assert [r["id"] for r in release["items"]] == [r["id"] for r in summary["records"]]
        if common_code is None:
            common_code = summary["codeSha256"]
        assert common_code == summary["codeSha256"]
        entry = next(r for r in catalog["characters"] if r["key"] == gender)
        catalog_items = {r["id"]: r for r in entry["items"]}
        catalog_presets = {r["id"]: r for r in entry["presets"]}
        for item, record in zip(release["items"], summary["records"], strict=True):
            report_path = f"{COLLECTION}/acceptance/{group}/{record['report']}"
            report = read(report_path)
            assert report["passed"] and report["id"] == item["id"] == record["id"]
            assert report["group"] == group and report["character"] == gender
            assert report["nativeFrames"] == record["nativeFrames"] == expected_count
            assert report["inputSignature"] == record["inputSignature"]
            assert report["sourceTemplate"] == item["sourceTemplate"]
            assert report["preset"] == item["preset"] == catalog_presets[item["preset"]["id"]]
            assert report["codeSha256"] == common_code
            inputs = {path.removeprefix("/"): value for path, value in report["inputsSha256"].items()}
            for name, digest in {**report["codeSha256"], **report["inputsSha256"]}.items():
                verify.check(name, digest)
            verify.check(item["file"], item["sha256"])
            bound_item = catalog_items[item["id"]]
            assert bound_item["url"].removeprefix("/") == item["file"].removeprefix("/")
            assert bound_item["sha256"] == item["sha256"]
            for selected_id in set(filter(None, report["preset"]["selection"].values())):
                selected = catalog_items[selected_id]
                assert inputs[selected["url"].removeprefix("/")] == selected["sha256"]
            assert inputs[entry["sourceUrl"].removeprefix("/")] == report["sourceSha256"]
            assert inputs[entry["registrationUrl"].removeprefix("/")] == report["registrationSha256"]
            geometry = report["garmentGeometry"]
            assert all(geometry[k] for k in ("atlasGeometryExact", "ownershipPngBytesExact", "alphaExact", "permissionsExact"))
            cloth = report["clothesOnly"]
            assert cloth["nativeFrames"] == expected_count
            assert cloth["sourceOutsideSelectedOwnershipExact"] and cloth["rendererHeadAndHandProtectionValidated"]
            assert cloth["checkedSourcePixels"] > 0
            cloth_hashes = {r["frameId"]: r["rgbaSha256"] for r in cloth["frameHashes"]}
            styled_hashes = {r["frameId"]: r["rgbaSha256"] for r in report["styledFrameHashes"]}
            assert len(cloth_hashes) == len(styled_hashes) == expected_count
            assert set(cloth_hashes) == set(styled_hashes)
            assert len(report["compactFrames"]) == expected_count
            assert {r["frameId"] for r in report["compactFrames"]} == set(styled_hashes)
            assert report["actions"]["jump"]["loop"] is False
            assert report["motion"]["actions"] == report["actions"]
            assert set(report["actions"]) == {"idle", "walk", "run", "jump", "celebrate"}
            assert {f for action in report["actions"].values() for f in action["frames"]} == set(styled_hashes)
            thumbnail = report["nativeThumbnail"]
            assert thumbnail == record["nativeThumbnail"]
            assert thumbnail["frameId"] == 0 and thumbnail["stage"] == "clothes-only"
            assert thumbnail["presetId"] == item["preset"]["id"]
            assert thumbnail["file"] == f"{COLLECTION}/thumbnails/native/{gender}-{thumbnail['presetId']}.png"
            assert thumbnail["file"] not in thumbnails
            thumbnails.add(thumbnail["file"])
            previews = report["nativePreviews"]
            assert [p for p in previews if p["stage"] == "clothes-only"] == [thumbnail]
            styled_previews = [p for p in previews if p["stage"] == "styled"]
            assert len(styled_previews) == 5
            expected_run = report["actions"]["run"]["frames"][len(report["actions"]["run"]["frames"]) // 3]
            assert {p["frameId"] for p in styled_previews} == {0, expected_run, 86 if gender == "male" else 89, 102, 109}
            for preview in previews:
                verify.artifact(preview)
                image = Image.open(local(preview["file"])).convert("RGBA")
                expected = cloth_hashes if preview["stage"] == "clothes-only" else styled_hashes
                assert hashlib.sha256(image.tobytes()).hexdigest() == expected[preview["frameId"]]
            round_trip = report["roundTrip"]
            assert all(round_trip[k] for k in ("savedProjectAllFramesPixelExact", "sourceAndRegistrationByteExact",
                                              "independentPackAllFramesPixelExact", "independentGameplayMetadataExact", "anchorExact"))
            assert round_trip["characterPack"]["bytes"] <= 64 * 1024 * 1024
            assert round_trip["editableProject"]["sha256"] == record["wardrobeSha256"]
            assert round_trip["characterPack"]["sha256"] == record["packSha256"]
            for artifact in [*report["compactFrames"], round_trip["editableProject"], round_trip["characterPack"]]:
                verify.artifact(artifact)
            cases.append({"group": group, "id": item["id"], "cnName": report["cnName"],
                          "sourcePoses": expected_count, "report": report_path, "reportSha256": verify.digest(report_path),
                          "preset": report["preset"], "appearance": report["appearance"], "nativeThumbnail": thumbnail,
                          "elapsedMs": report["elapsedMs"], "characterPackBytes": round_trip["characterPack"]["bytes"],
                          "characterPackSha256": round_trip["characterPack"]["sha256"]})
        groups.append({"group": group, "summary": summary_path, "summarySha256": verify.digest(summary_path),
                       "release": release_path, "releaseSha256": verify.digest(release_path),
                       "looks": 8, "nativeSourcePoses": 8 * expected_count})
    assert len(cases) == len({r["id"] for r in cases}) == len(thumbnails) == 32
    assert sum(r["sourcePoses"] for r in cases) == 2944
    result = {"format": "gathria-studio-collection-acceptance", "version": 2,
              "allTechnicalChecksPassed": True, "producer": SELF, "producerSha256": verify.digest(SELF),
              "looks": 32, "maleLooks": 16, "femaleLooks": 16, "nativeSourcePoses": 2944,
              "uniqueNativeThumbnailFiles": 32, "groups": groups, "cases": cases, "codeSha256": common_code,
              "publishedCatalog": {"file": catalog_path, "sha256": catalog_sha},
              "currentReleasesInputsCodeAndArtifactsRehashed": True, "publishedCatalogSelectionsMatchAcceptedInputs": True,
              "oneShotJumpUnchanged": True, "sourcePixelsOutsideSelectedOwnershipExact": True,
              "savedProjectsAndIndependentPacksAllFramesExact": True,
              "nativeThumbnails": "One default-encoder, unscaled clothes-only frame-0 PNG per look. Styled source previews remain separate.",
              "temporaryArchives": "Actual full editable projects, CharacterPacks and compact review frames were rehashed under ignored .review-tmp; they are not duplicate published archives.",
              "visualAcceptance": "Pixel protection and faithful export are technical findings. Actual images require separate visual review; source silhouettes, compressed poses and existing hair limitations remain."}
    verify.stable()
    write(output, result)
    return output, result


def present(verify, acceptance_path, acceptance):
    output = f"{COLLECTION}/review/collection-presentation.json"
    write(output, {"format": "gathria-studio-collection-presentation", "version": 2, "passed": False})
    assert acceptance["allTechnicalChecksPassed"] and acceptance["looks"] == 32
    groups, artifacts, overviews = [], [], []
    case_map = {row["id"]: row for row in acceptance["cases"]}
    for group in GROUPS:
        path = f"{COLLECTION}/review/{group}-presentation.json"
        report = read(path)
        assert report["passed"] and report["group"] == group
        assert report["groupSize"] == 8 and report["columns"] == 4 and report["rows"] == 2
        assert report["displayScale"] == .25 and report["loop"] is False
        assert all(report[k] for k in ("currentReleaseInputsAndCodeRevalidated", "sourceNativeTimingRetained",
                                       "decodedEveryFrameTimingExact", "decodedLeftRightPanelReflectionExact"))
        for key in ("producer", "engine", "summaryFile"):
            hash_key = "summarySha256" if key == "summaryFile" else key + "Sha256"
            verify.check(report[key], report[hash_key])
        assert len(report["looks"]) == 8 and len(report["artifacts"]) == 3
        for look in report["looks"]:
            case = case_map[look["id"]]
            assert case["group"] == group
            assert look["acceptanceReport"] == case["report"]
            assert look["acceptanceReportSha256"] == case["reportSha256"]
            assert look["preset"] == case["preset"] and look["appearance"] == case["appearance"]
        for artifact in report["artifacts"]:
            verify.artifact(artifact)
            artifacts.append(artifact)
        groups.append({"group": group, "file": path, "sha256": verify.digest(path),
                       "looks": 8, "frames": len(report["sequence"]), "width": report["width"], "height": report["height"]})
    for gender in ("male", "female"):
        path = f"{COLLECTION}/review/{gender}-overview.json"
        report = read(path)
        assert report["passed"] and report["character"] == gender
        assert report["currentReleaseInputsAndCodeRevalidated"]
        assert report["columns"] == report["rows"] == 4 and report["groupSize"] == 8
        assert report["displayScale"] == 1 and len(report["looks"]) == 16
        for key in ("producer", "engine"):
            verify.check(report[key], report[key + "Sha256"])
        verify.artifact(report)
        for look in report["looks"]:
            case = case_map[look["id"]]
            assert case["group"].startswith(gender)
            assert look["acceptanceReport"] == case["report"]
            assert look["acceptanceReportSha256"] == case["reportSha256"]
            verify.check(look["sourcePng"], look["sourcePngSha256"])
        overviews.append({"character": gender, "file": report["file"], "sha256": report["sha256"],
                          "metadata": path, "metadataSha256": verify.digest(path), "size": report["size"], "looks": 16})
    assert sum(row["file"].endswith(".gif") for row in artifacts) == 8
    result = {"format": "gathria-studio-collection-presentation", "version": 2, "passed": True,
              "producer": SELF, "producerSha256": verify.digest(SELF), "productionLooks": 32,
              "sourcePoseAcceptance": {"file": acceptance_path, "sha256": verify.digest(acceptance_path), "uniqueSourcePoses": 2944},
              "gifFiles": 8, "nativeOverviewFiles": 2, "fixedGridLooks": 8,
              "gifDisplayScale": .25, "nativeOverviewDisplayScale": 1,
              "timingAndMirrorsValidated": True, "currentReportsEnginesAndArtifactHashesValidated": True,
              "groupPresentations": groups, "artifacts": artifacts, "overviews": overviews,
              "scope": "Five original-view source actions, hard showcase cuts; each looping action plays twice and jump once. No new gameplay transition or universal visual perfection is claimed."}
    verify.stable()
    write(output, result)
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", choices=("acceptance", "all"), default="all")
    args = parser.parse_args()
    verifier = Rehash()
    accepted_path, accepted = accept(verifier)
    outputs = [accepted_path]
    if args.stage == "all":
        outputs.append(present(verifier, accepted_path, accepted))
    print(json.dumps({"passed": True, "looks": 32, "nativeSourcePoses": 2944, "outputs": outputs}))
