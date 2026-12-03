#!/usr/bin/env python3
"""Layout accepted, native styled PNGs without resampling character artwork."""
from pathlib import Path
import argparse
import hashlib
import json

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_json(path):
    return json.loads(path.read_text())


def local(path):
    result = (ROOT / path.removeprefix("/")).resolve()
    assert result.is_relative_to(ROOT), path
    return result


def run_overviews(collection, format_prefix, producer, title_prefix="Kling", *, group_size=8, columns=4):
    assert isinstance(group_size, int) and 1 <= group_size <= 16
    look_count = group_size * 2
    assert isinstance(columns, int) and 1 <= columns <= look_count
    row_count = (look_count + columns - 1) // columns
    assert collection.startswith("kling-") and "/" not in collection
    output_folder = ROOT / "docs" / collection / "review"
    producer_file = local(producer)
    producer_sha, engine_sha = sha(producer_file), sha(Path(__file__))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--character", choices=["male", "female", "both"], default="both")
    parser.add_argument("--font", type=Path,
                        default=Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"))
    args = parser.parse_args()
    assert args.font.is_file(), "Provide an installed Chinese-capable font with --font"
    title_font = ImageFont.truetype(str(args.font), 44)
    label_font = ImageFont.truetype(str(args.font), 32)
    note_font = ImageFont.truetype(str(args.font), 22)
    output_folder.mkdir(parents=True, exist_ok=True)
    characters = ["male", "female"] if args.character == "both" else [args.character]
    results = []
    verified_inputs = {}

    def verify_current(path, expected):
        filename = local(path)
        if filename not in verified_inputs:
            verified_inputs[filename] = sha(filename)
        assert verified_inputs[filename] == expected, f"Stale acceptance input/code: {path}"

    for character in characters:
        metadata_path = output_folder / f"{character}-overview.json"
        metadata_path.write_text(json.dumps({
            "format": f"{format_prefix}-native-overview", "version": 2,
            "character": character, "passed": False,
            "currentReleaseInputsAndCodeRevalidated": False,
        }, indent=2) + "\n")
        rows = []
        for group in [f"{character}-day", f"{character}-evening"]:
            folder = ROOT / f"docs/{collection}/acceptance/{group}"
            summary = read_json(folder / "summary.json")
            assert summary["completeGroup"] and summary["allTechnicalChecksPassed"]
            assert summary["cases"] == group_size and summary["group"] == group
            verify_current(summary["releasePath"], summary["releaseSha256"])
            release = read_json(local(summary["releasePath"]))
            assert release["group"] == group and release["character"] == character
            assert [r["id"] for r in summary["records"]] == [r["id"] for r in release["items"]]
            for index, record in enumerate(summary["records"]):
                report_path = folder / record["report"]
                report = read_json(report_path)
                assert report["passed"] and report["character"] == character
                item = release["items"][index]
                assert report["id"] == record["id"] == item["id"]
                assert report["inputSignature"] == record["inputSignature"]
                assert report["sourceTemplate"] == item["sourceTemplate"]
                assert report["preset"] == item["preset"]
                assert report["codeSha256"] == summary["codeSha256"]
                for path, expected in {**report["codeSha256"], **report["inputsSha256"]}.items():
                    verify_current(path, expected)
                frame_id = report["actions"]["idle"]["frames"][0]
                frame = next(p for p in report["nativePreviews"]
                             if p["stage"] == "styled" and p["frameId"] == frame_id)
                image_path = local(frame["file"])
                assert sha(image_path) == frame["sha256"]
                image = Image.open(image_path).convert("RGBA")
                assert list(image.size) == [report["styledFrameSize"]["width"], report["styledFrameSize"]["height"]]
                rows.append({"report": report, "reportPath": report_path,
                             "frame": frame, "image": image, "imagePath": image_path})
        assert len(rows) == look_count and len({row["report"]["id"] for row in rows}) == look_count
        left = max(row["report"]["anchor"]["x"] for row in rows)
        above = max(row["report"]["anchor"]["y"] for row in rows)
        right = max(row["image"].width - row["report"]["anchor"]["x"] for row in rows)
        below = max(row["image"].height - row["report"]["anchor"]["y"] for row in rows)
        cell_width, art_height = int(left + right), int(above + below)
        margin, gap, label_height, header = 30, 18, 88, 124
        cell_height = art_height + label_height
        size = (margin * 2 + columns * cell_width + (columns - 1) * gap,
                header + margin + row_count * cell_height + (row_count - 1) * gap)
        board = Image.new("RGBA", size, "#eee9df")
        draw = ImageDraw.Draw(board)
        title = f"{title_prefix} 男版 · {look_count} 套搭配" if character == "male" else f"{title_prefix} 女版 · {look_count} 套搭配"
        draw.text((margin, 20), title, font=title_font, fill="#283d38")
        draw.text((margin, 78), "实际合成器站姿 · 原生 1× · 同一人物与动作源 · 发型／表情为展示搭配",
                  font=note_font, fill="#5b655f")
        records = []
        for index, row in enumerate(rows):
            report, image = row["report"], row["image"]
            cell_x = margin + index % columns * (cell_width + gap)
            cell_y = header + index // columns * (cell_height + gap)
            x = cell_x + int(left - report["anchor"]["x"])
            y = cell_y + label_height + int(above - report["anchor"]["y"])
            assert x >= cell_x and y >= cell_y + label_height
            assert x + image.width <= cell_x + cell_width
            assert y + image.height <= cell_y + cell_height
            draw.rounded_rectangle((cell_x, cell_y, cell_x + cell_width - 1, cell_y + label_height - 8),
                                   radius=10, fill="#e2ded3")
            name = report.get("cnName") or report["name"]
            draw.text((cell_x + 14, cell_y + 8), f"{index + 1:02d}  {name}", font=label_font, fill="#283d38")
            draw.text((cell_x + 16, cell_y + 49), report["name"], font=note_font, fill="#5b655f")
            board.alpha_composite(image, (x, y))
            records.append({
                "number": index + 1, "id": report["id"], "name": report["name"],
                "cnName": report.get("cnName"), "preset": report["preset"],
                "appearance": report["appearance"], "nativeAnchor": report["anchor"],
                "sourcePng": row["frame"]["file"], "sourcePngSha256": row["frame"]["sha256"],
                "sourceSize": list(image.size), "destination": {"x": x, "y": y},
                "acceptanceReport": str(row["reportPath"].relative_to(ROOT)),
                "acceptanceReportSha256": sha(row["reportPath"]),
            })
        output = output_folder / f"{character}-{look_count}-looks.png"
        board.convert("RGB").save(output)
        # Saving a smaller optional browser-friendly derivative is unnecessary;
        # the full native layout remains directly zoomable/downloadable.
        result = {"character": character, "file": str(output.relative_to(ROOT)),
                  "sha256": sha(output), "size": list(size), "looks": records}
        assert sha(producer_file) == producer_sha and sha(Path(__file__)) == engine_sha
        for filename, expected in verified_inputs.items():
            assert sha(filename) == expected, f"Input changed during overview: {filename}"
        metadata_path.write_text(json.dumps({
            "format": f"{format_prefix}-native-overview", "version": 2, "passed": True,
            "producer": producer, "producerSha256": producer_sha,
            "engine": str(Path(__file__).relative_to(ROOT)), "engineSha256": engine_sha,
            "fontFile": str(args.font), "fontSha256": sha(args.font),
            "displayScale": 1, "columns": columns, "rows": row_count, "groupSize": group_size,
            "currentReleaseInputsAndCodeRevalidated": True,
            "method": "Untouched actual production-compositor styled idle PNGs alpha-composited onto one matte at native 1x. Only fixed integer source-anchor placement and captions outside art. No resampling, bounding-box normalization, generated artwork or source edits.",
            **result,
        }, indent=2, ensure_ascii=False) + "\n")
        results.append({"character": character, "file": result["file"], "size": result["size"], "looks": len(rows)})
        for row in rows:
            assert sha(row["imagePath"]) == row["frame"]["sha256"], "Input PNG changed during presentation"
    print(json.dumps(results, ensure_ascii=False))
