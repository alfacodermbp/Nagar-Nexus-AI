"""Narrow staged litter detector. The serving runtime needs only Pillow and NumPy."""

from pathlib import Path
from functools import lru_cache
import numpy as np
from PIL import Image

WEIGHTS = Path(__file__).with_name("can_v1.npz")


@lru_cache(maxsize=1)
def weights():
    with np.load(WEIGHTS, allow_pickle=False) as model:
        return dict(model)


def features(im, box):
    x, y, w, h = box
    tile = im.crop((x - w * 0.12, y - h * 0.12, x + w * 1.12, y + h * 1.12)).resize(
        (12, 16), Image.Resampling.BILINEAR
    )
    return np.asarray(tile, dtype=np.float32).reshape(-1) / 255


def iou(a, b):
    x, y, w, h = a
    X, Y, W, H = b
    overlap = max(0, min(x + w, X + W) - max(x, X)) * max(
        0, min(y + h, Y + H) - max(y, Y)
    )
    return overlap / (w * h + W * H - overlap or 1)


def proposals(im):
    r, g, b = np.asarray(im.resize((160, 90)), dtype=np.int16).transpose(2, 0, 1)
    mask = (r > 85) & (r - g > 48) & (r - b > 35)
    for y, x in zip(*np.nonzero(mask)):
        if not mask[y, x]:
            continue
        stack = [(int(y), int(x))]
        mask[y, x] = False
        top = bottom = int(y)
        left = right = int(x)
        count = 0
        while stack:
            j, i = stack.pop()
            count += 1
            top, bottom, left, right = (
                min(top, j),
                max(bottom, j),
                min(left, i),
                max(right, i),
            )
            for Y, X in ((j + 1, i), (j - 1, i), (j, i - 1), (j, i + 1)):
                if 0 <= Y < 90 and 0 <= X < 160 and mask[Y, X]:
                    mask[Y, X] = False
                    stack.append((Y, X))
        w, h = right - left + 1, bottom - top + 1
        if count >= 32 and 0.25 < w / h < 2.4 and w * h < 5400:
            yield [
                round(left * im.width / 160),
                round(top * im.height / 90),
                round(w * im.width / 160),
                round(h * im.height / 90),
            ]


def detect(im, threshold=0.85):
    model = weights()
    boxes = list(proposals(im))[:32]
    if not boxes:
        return []
    x = np.stack([features(im, b) for b in boxes])
    hidden = np.maximum(0, x @ model["w"] + model["b"])
    scores = 1 / (1 + np.exp(-np.clip(hidden @ model["v"] + model["c"], -40, 40)))
    result = []
    for i in scores.argsort()[::-1]:
        if scores[i] >= threshold and all(
            iou(boxes[i], a["box"]) < 0.45 for a in result
        ):
            result.append(
                dict(
                    box=boxes[i],
                    score=round(float(scores[i]), 4),
                    label="Suspected red can",
                )
            )
    return result[:8]
