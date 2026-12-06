"""Vendor the stage geometry from the PRTS story player's character table."""
import json
import math
from pathlib import Path
from urllib.request import urlopen

SOURCE = "https://torappu.prts.wiki/assets/avg/character.json"
OUTPUT = Path(__file__).resolve().parents[1] / "backend/media-index/portrait-layouts.json"


def write_layouts(characters):
    rows = []
    for key, entry in sorted(characters.items()):
        size, pos = entry["size"], entry["pos"]
        frame = [size["x"], size["y"], pos["x"], pos["y"]]
        if not all(map(math.isfinite, frame)) or min(frame[:2]) <= 0:
            raise ValueError(f"Invalid portrait frame for {key}")
        values = [int(v) if int(v) == v else v for v in frame]
        rows.append(f"  {json.dumps(key.lower())}: {json.dumps(values)}")
    if not rows:
        raise ValueError("Empty character table")
    OUTPUT.write_text("{\n" + ",\n".join(rows) + "\n}\n", encoding="utf8")


if __name__ == "__main__":
    with urlopen(SOURCE, timeout=45) as response:
        write_layouts(json.load(response))
