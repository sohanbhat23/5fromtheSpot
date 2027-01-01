"""Download the pinned public annotated images and prepare local RGBA frames.

Only benchmark metadata/predictions belong in version control. Raw media stays
under the requested cache directory. Run from the repository root.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen
import argparse
import hashlib
import json
import math
import random

from PIL import Image

REPO = "skaczylo/Football-Image-Dataset"
REV = "264212872f1bfa6a9a3413f298793474da741aec"
BASE = f"https://raw.githubusercontent.com/{REPO}/{REV}/"
TREE = f"https://api.github.com/repos/{REPO}/git/trees/{REV}?recursive=1"

def fetch(url, limit):
    with urlopen(Request(url, headers={"User-Agent": "FiveFromTheSpotResearch/1.0"}), timeout=30) as response:
        content = response.read(limit + 1)
    if len(content) > limit:
        raise ValueError("Download exceeds size limit")
    return content

def blob_sha(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()

def prepare(root):
    root.mkdir(parents=True, exist_ok=True)
    tree = json.loads(fetch(TREE, 4_000_000))
    if tree.get("sha") != REV or tree.get("truncated"):
        raise ValueError("Unexpected dataset revision or incomplete listing")
    blobs = {entry["path"]: entry["sha"] for entry in tree["tree"] if entry["type"] == "blob"}
    def images(split):
        return sorted(p for p in blobs if p.startswith(f"images/{split}/") and p.endswith(".jpg"))
    train = images("train")
    random.Random(961).shuffle(train)
    splits = {"train": train[:40], "val": [p for p in images("val") if "PES_21" not in p]}
    assert len(splits["train"]) == 40 and len(splits["val"]) == 57
    def download(path):
        local = root / path
        local.parent.mkdir(parents=True, exist_ok=True)
        if local.exists() and blob_sha(local.read_bytes()) == blobs[path]:
            return
        data = fetch(BASE + quote(path, safe="/"), 3_000_000)
        if blob_sha(data) != blobs[path]:
            raise ValueError(f"Invalid Git blob checksum: {path}")
        local.write_bytes(data)
    paths = [p for split in splits.values() for p in split]
    label = lambda p: p.replace("images/", "labels/").replace(".jpg", ".txt")
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(download, paths + [label(p) for p in paths]))
    benchmark = root / "benchmark"
    benchmark.mkdir(exist_ok=True)
    for split, paths in splits.items():
        rows = []
        for path in sorted(paths):
            p = root / label(path)
            with Image.open(root / path) as source:
                frame = source.convert("RGBA")
            w, h = frame.size
            ratio = min(1, 1280 / max(w, h), math.sqrt(1e6 / (w * h)))
            w, h = round(w * ratio), round(h * ratio)
            frame = frame.resize((w, h), Image.Resampling.BILINEAR)
            boxes = []
            for line in p.read_text().splitlines():
                c, x, y, bw, bh = map(float, line.split())
                if c not in (0, 1, 2) or not all(0 <= v <= 1 for v in (x, y, bw, bh)):
                    raise ValueError(f"Invalid annotation: {p.name}")
                boxes.append(dict(c=int(c), x=x*w, y=y*h, w=bw*w, h=bh*h))
            balls = [b for b in boxes if b["c"] == 0]
            people = [b for b in boxes if b["c"] == 1]
            rng = random.Random(int(hashlib.sha256(p.name.encode()).hexdigest()[:8], 16))
            # The app has manual first/end position anchors. Single stills
            # have no temporal guidance, so evaluate with a fixed, perturbed
            # approximation of that information, not unconstrained detection.
            if balls:
                b = balls[0]
                radius = max(1.5, math.sqrt(b["w"] * b["h"]) / 2)
                angle, gap = rng.uniform(0, 2*math.pi), rng.uniform(9, 26)
                gx, gy = b["x"] + math.cos(angle)*gap, b["y"] + math.sin(angle)*gap
                size = max(1.5, radius*rng.uniform(.8, 1.2))
            elif people:
                b = rng.choice(people)
                gx, gy, size = b["x"], b["y"] + .4*b["h"], 4
            else:
                gx, gy, size = w/2, h/2, 4
            gx, gy = min(max(0, gx), w-1), min(max(0, gy), h-1)
            pred = {"x": gx+rng.uniform(-8, 8), "y": gy+rng.uniform(-8, 8)}
            file = f"{split}-{p.stem}.rgba"
            (benchmark / file).write_bytes(frame.tobytes())
            rows.append(dict(id=p.stem, frame=file, width=w, height=h, balls=balls,
                             guide={"x":gx, "y":gy, "size":size}, pred=pred))
        (benchmark / f"{split}.json").write_text(json.dumps(rows))
        print(split, len(rows), sum(bool(r["balls"]) for r in rows), "positive")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path(".cache/vision-public"))
    prepare(parser.parse_args().cache)
