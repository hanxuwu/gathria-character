#!/usr/bin/env python3
"""Check the six new male evening banks and their approved pose reconstructions.

No catalog, runtime, old asset or reviewed ownership is modified. Only this
batch's verification report is written after all checks pass.
"""
from pathlib import Path
import hashlib
import io
import json
import zipfile

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs/kling-atelier-24/male-evening"
PREP = Path("/tmp/atelier24-male-evening/prepared")
BASE = ROOT / "docs/kling-wardrobe/garments/male/teal-camp-shirt-v5.zip"
KEYS = (0, 51, 55, 59, 78, 86, 96, 104)
APPROVED = {
    "emerald-jacquard": ("prototype-emerald-v3", "a"),
    "ivory-rose-boutonniere": ("prototype-a-v2", "a"),
    "burgundy-brocade": ("prototype-a-v2", "a"),
    "midnight-mandarin": ("prototype-b-v2", "b"),
    "champagne-double-breast": ("prototype-b-v2", "b"),
    "silver-stage": ("prototype-b-v2", "b"),
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read_bank(path):
    with zipfile.ZipFile(path) as archive:
        assert archive.testzip() is None
        files = {name: archive.read(name) for name in archive.namelist()}
    return json.loads(files["manifest.json"]), files


def main():
    release_path = DOCS / "release.json"
    release = json.loads(release_path.read_text())
    assert release["group"] == "male-evening"
    assert release["character"] == "male"
    assert len(release["items"]) == 6
    base, base_files = read_bank(BASE)
    base_sha = sha(BASE.read_bytes())
    rows = []
    for item in release["items"]:
        slug = item["id"].removeprefix("atelier24-").removesuffix("-v1")
        approved, board = APPROVED[slug]
        path = ROOT / item["file"]
        assert sha(path.read_bytes()) == item["sha256"]
        assert item["baseSha256"] == base_sha
        manifest, files = read_bank(path)
        assert manifest["id"] == item["id"] and manifest["name"] == item["name"]
        for key in base:
            if key not in ("id", "name", "provenance"):
                assert manifest[key] == base[key], (item["id"], key)
        page_checks = []
        for spec in manifest["pages"]:
            assert files[spec["maskFile"]] == base_files[spec["maskFile"]]
            before = np.asarray(Image.open(io.BytesIO(base_files[spec["file"]])).convert("RGBA"))
            after = np.asarray(Image.open(io.BytesIO(files[spec["file"]])).convert("RGBA"))
            assert before.shape == after.shape
            assert np.array_equal(before[:, :, 3], after[:, :, 3])
            page_checks.append({"file": spec["file"], "ownershipPngBytesExact": True,
                                "alphaExact": True, "size": list(after.shape[1::-1])})
        assert item["nativeFrames"] == len(item["frames"]) == 88
        assert all(frame["ownershipExact"] and frame["alphaExact"] and frame["protectedExact"]
                   for frame in item["frames"])
        assert item["preset"]["id"] == "atelier24-" + slug
        assert item["preset"]["name"] == "新衣橱 · " + item["cnName"]
        assert sha((ROOT / item["donor"]["file"]).read_bytes()) == item["donor"]["sha256"]
        assert sha((ROOT / item["donorDefinitions"]["file"]).read_bytes()) == item["donorDefinitions"]["sha256"]
        previews = []
        for frame in KEYS:
            previous = PREP / approved / item["id"] / f"native-{frame}.png"
            current = PREP / f"full-{board}-final" / item["id"] / f"native-{frame}.png"
            assert previous.read_bytes() == current.read_bytes(), (item["id"], frame, "approved preview changed")
            previews.append({"frameId": frame, "sha256": sha(current.read_bytes()),
                             "approvedRun": approved, "fullRun": f"full-{board}-final",
                             "approvedAndFullPngByteExact": True})
        rows.append({"id": item["id"], "sha256": item["sha256"], "nativeFrames": 88,
                     "metadataExceptIdentityAndProvenanceExact": True,
                     "existingHandReviewsExact": True, "pages": page_checks,
                     "approvedPreviewChecks": previews})
    assert {row["id"] for row in rows} == {"atelier24-" + key + "-v1" for key in APPROVED}
    report = {"version": 1, "group": "male-evening", "character": "male", "passed": True,
              "releaseSha256": sha(release_path.read_bytes()), "baselineSha256": base_sha,
              "nativeFrames": 528, "approvedVsFullPreviewPngs": 48, "items": rows,
              "scope": "Authoring and immutable-bank validation only. Production renderer, save/reopen, GIFs and independent CharacterPack export have separate acceptance reports."}
    (DOCS / "verification.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"items": 6, "nativeFrames": 528, "approvedPreviewPngs": 48, "passed": True}))


if __name__ == "__main__":
    main()
