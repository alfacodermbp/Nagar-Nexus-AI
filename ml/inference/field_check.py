"""Run research heads locally on a video, with no alerts or saved imagery."""

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from decision import decide
from field import embed, root, use_dino


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("video", type=Path)
    parser.add_argument("--dino", action="store_true")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--expanded", action="store_true")
    group.add_argument("--india", action="store_true")
    parser.add_argument("--samples", type=int, default=20)
    args = parser.parse_args()
    if not args.video.is_file() or args.video.suffix.lower() not in {".webm", ".mp4"}:
        parser.error("Select an authorized local WebM or MP4")
    version = "field_dino" if use_dino else "field"
    if args.india:
        args.expanded = True
    if args.expanded:
        if not use_dino:
            parser.error("--expanded requires --dino")
        version = "india" if args.india else "expanded"
    metrics = json.loads((root / "evaluation" / (version + ".json")).read_text())
    heads = np.load(
        root
        / "checkpoints"
        / (
            version + ".npz"
            if args.expanded
            else "field_dino.npz"
            if use_dino
            else "field_candidate.npz"
        ),
        allow_pickle=False,
    )
    reader = cv2.VideoCapture(str(args.video))
    try:
        fps = reader.get(cv2.CAP_PROP_FPS)
        if not reader.isOpened() or fps <= 0:
            raise ValueError("Cannot decode footage")
        step = max(1, round(fps / 2))
        count = 0
        print("Research scores only. No location or alert.")
        for i in range(step * max(1, min(200, args.samples))):
            if not reader.grab():
                break
            if i % step:
                continue
            ok, im = reader.retrieve()
            if not ok:
                raise ValueError("Frame failed to decode")
            x = embed([Image.fromarray(im[:, :, ::-1])])[0]
            values = {}
            for label in metrics:
                if args.expanded:
                    values[label] = bool(decide(x, heads, label, metrics[label]))
                    continue
                logit = (heads[label + "_w"] @ x + heads[label + "_b"]).item()
                values[label] = round(
                    float(1 / (1 + np.exp(-np.clip(logit, -50, 50)))), 3
                )
            print(round(i / fps, 2), values)
            count += 1
        if not count:
            raise ValueError("No frames")
    finally:
        reader.release()


if __name__ == "__main__":
    main()
