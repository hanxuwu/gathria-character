#!/usr/bin/env python3
"""Make source-guided 1x diagnostic crops; never alter clothing assets."""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("group", choices=["female-day", "female-evening"])
parser.add_argument("version")
args = parser.parse_args()
folder = ROOT / "docs/kling-capsule-24" / args.group / args.version
assert folder.resolve().is_relative_to(ROOT / "docs/kling-capsule-24")
ids = sorted(p.name.removesuffix("-000-offline.png") for p in folder.glob("*-000-offline.png"))
assert len(ids) == 6
guides = {r["frameId"]: r["points"] for r in json.loads((ROOT / "docs/kling-wardrobe/registration/female.json").read_text())["frames"]}
canvas = Image.new("RGB", (1600, 330 * len(ids)), "#eee9df")
draw, records = ImageDraw.Draw(canvas), []
for row, item in enumerate(ids):
    for col, frame in enumerate([0, 55, 90, 109]):
        path = folder / f"{item}-{frame:03}-offline.png"
        points = guides[frame]
        xs = [points[k]["x"] for k in ["nearShoulder", "farShoulder", "waistLeft", "waistRight"]]
        ys = [points[k]["y"] for k in ["nearShoulder", "farShoulder", "neck"]]
        waist = (points["waistLeft"]["y"] + points["waistRight"]["y"]) / 2
        box = [max(0, int(min(xs) - 65)), max(0, int(min(ys) - 25)), min(704, int(max(xs) + 65)), min(1056, int(waist + 90))]
        crop = Image.open(path).convert("RGBA").crop(box)
        backdrop = Image.new("RGBA", crop.size, "#eee9df")
        backdrop.alpha_composite(crop)
        canvas.paste(backdrop.convert("RGB"), (col * 400 + 8, row * 330 + 32))
        draw.text((col * 400 + 8, row * 330 + 8), f"{item} / {frame} / {args.version}", fill="black")
        records.append({"file": str(path.relative_to(ROOT)), "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "id": item, "frameId": frame, "crop": box})
out = Path(__file__).parent / f"{args.group}-{args.version}"
assert not out.with_suffix(".png").exists() and not out.with_suffix(".json").exists()
canvas.save(out.with_suffix(".png"))
out.with_suffix(".json").write_text(json.dumps({"scope": "Static native 1x prototype crops, not final archive acceptance", "generatorSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(), "inputs": records}, indent=2) + "\n")
