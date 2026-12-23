"""Convert reviewed TACO drink-can annotations to scene-grouped training proposals.
No downloads, automatic rights assumptions or colour labels inferred from TACO.
"""

import argparse, hashlib, json, sys
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root.parent / "services/api"))
import can_model as model


def convert(coco, manifest, folder):
    categories = {c["id"] for c in coco["categories"] if c["name"] == "Drink can"}
    ids = {i["id"]: i for i in coco["images"]}
    seen = set()
    out = {s: [] for s in ("train", "validation", "test")}
    attribution = []
    for row in manifest:
        if not all(
            row.get(k) for k in ("rights", "credit", "scene", "source", "sha256")
        ):
            raise ValueError("Missing rights or scene")
        if row["rights"] not in ("CC0-1.0", "CC-BY-4.0", "Written permission"):
            raise ValueError("Review rights")
        image = ids[row["image"]]
        path = (folder / image["file_name"]).resolve()
        if not path.is_relative_to(folder.resolve()):
            raise ValueError("Invalid image path")
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        if digest in seen or digest != row["sha256"]:
            raise ValueError("Duplicate or changed image")
        seen.add(digest)
        with Image.open(path) as im:
            if im.size != (image["width"], image["height"]):
                raise ValueError("Wrong dimensions")
            im = im.convert("RGB")
        boxes = []
        for key in row["red_can_ids"]:
            ann = next(a for a in coco["annotations"] if a["id"] == key)
            x, y, w, h = ann["bbox"]
            if (
                ann["image_id"] != image["id"]
                or ann["category_id"] not in categories
                or not (0 <= x < x + w <= im.width and 0 <= y < y + h <= im.height)
            ):
                raise ValueError("Invalid can annotation")
            boxes.append(ann["bbox"])
        group = int(hashlib.sha256(row["scene"].encode()).hexdigest(), 16) % 10
        split = "train" if group < 7 else "validation" if group == 7 else "test"
        for box in model.proposals(im):
            score = max((model.iou(box, gt) for gt in boxes), default=0)
            if score >= 0.5 or score < 0.1:
                out[split].append((model.features(im, box), int(score >= 0.5)))
        attribution.append(dict(**row, split=split))
    data = {}
    for split, items in out.items():
        if len({y for x, y in items}) != 2:
            raise ValueError("Need positive and negative proposals in " + split)
        data[split + "_x"] = np.stack([x for x, y in items])
        data[split + "_y"] = np.array([y for x, y in items], dtype=np.float32)
    return data, attribution


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("annotations", type=Path)
    ap.add_argument("manifest", type=Path)
    ap.add_argument("images", type=Path)
    args = ap.parse_args()
    d, credits = convert(
        json.loads(args.annotations.read_text()),
        json.loads(args.manifest.read_text()),
        args.images,
    )
    np.savez_compressed(root / "datasets/taco.npz", **d)
    (root / "datasets/credits.json").write_text(json.dumps(credits, indent=2))
