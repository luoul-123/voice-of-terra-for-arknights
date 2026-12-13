"""Index story illustrations using local checkouts of the CN game data and assets."""
import argparse
import json
import re
import subprocess
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
COMMAND = re.compile(r"^\s*\[(image|imagetween|imagerotate|imgeffect|background|backgroundtween)\s*\((.*?)\)\s*\]", re.I | re.M)
IMAGE = re.compile(r"""\bimage\s*=\s*(?:"([^"]*)"|'([^']*)'|([\w-]+))""", re.I)


def asset_names(repo, directory):
    folder = "assets/dyn/avg/" + directory
    paths = subprocess.check_output(
        ["git", "-C", str(repo), "ls-tree", "--name-only", "HEAD:" + folder],
        text=True, encoding="utf8"
    )
    return {Path(p).stem.lower(): Path(p).stem for p in paths.splitlines() if p.endswith(".png")}


def generate(data_repo, asset_repo):
    images = asset_names(asset_repo, "images")
    backgrounds = asset_names(asset_repo, "backgrounds")
    catalog = json.loads((WEB / "pages/catalog.json").read_text("utf8"))
    result = {}
    for group in catalog:
        if group["category"] not in ("main", "side"):
            continue
        illustrations = {}
        for chapter in group["chapters"]:
            path = data_repo / "cn/gamedata/story" / (chapter["id"] + ".txt")
            for cmd in COMMAND.finditer(path.read_text("utf-8-sig")):
                attr = IMAGE.search(cmd[2])
                if not attr:
                    continue
                key = next((v.lower() for v in attr.groups() if v), "")
                if key not in images:
                    continue
                if cmd[1].lower().startswith("background") and key in backgrounds:
                    continue
                illustrations.setdefault(images[key], None)
        result[group["id"]] = list(illustrations)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data_repo", type=Path)
    parser.add_argument("asset_repo", type=Path)
    args = parser.parse_args()
    index = generate(args.data_repo, args.asset_repo)
    (WEB / "pages/cg-index.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf8")
    print(f"{len(index)} stories, {sum(map(len, index.values()))} gallery entries")
