"""Extract additional training-only features with the original preprocessing."""

import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path

from field import extract, raw, root, use_dino, verify
from PIL import Image


def screens():
    for p in sorted((raw / "reading/more/images").glob("*/*/*.jpg")):
        yield (
            Image.open(p),
            p.relative_to(raw).as_posix(),
            p.parent.parent.name,
            [-1, -1, -1, int(p.parent.name == "blocked")],
        )


def commons():
    for line in json.loads(
        (
            Path(__file__).resolve().parents[1] / "configs/commons_labels.json"
        ).read_text()
    ):
        p = raw / "commons" / f"{line['id']}.jpg"
        if hashlib.sha256(p.read_bytes()).hexdigest() != line["hash"]:
            raise ValueError(p)
        yield Image.open(p), p.name, line["author"], line["labels"]


def bins():
    for name, (digest, labels) in json.loads(
        (Path(__file__).resolve().parents[1] / "configs/extra_bins.json").read_text()
    ).items():
        p = raw / "bins" / name
        if hashlib.sha256(p.read_bytes()).hexdigest() != digest:
            raise ValueError(p)
        yield Image.open(p), name, name, labels


def roads():
    verify(
        raw / "roads.txt",
        "2a70d37e040276f10cc0118df48460a238ac3c8bcc7e132ee13abfb31d346759",
    )
    verify(raw / "roads.zip", "d1e4de73145e807dd691718aea136508", "md5")
    with zipfile.ZipFile(raw / "roads.zip") as z:
        for item in (raw / "roads.txt").read_text().splitlines():
            name = item.replace(chr(92), "/")
            level = int(name[5])
            if level < 2:
                continue
            b = z.read("upscaled_images/" + name)
            yield Image.open(io.BytesIO(b)), name, name, [-1, -1, int(level >= 2), -1]


def india():
    for a in json.loads((root / "configs/india.json").read_text()):
        p = raw / a["path"]
        verify(p, a["sha256"])
        files = (
            sorted(p.parent.glob(p.stem + "-*.jpg"))[a.get("skip", 0) :]
            if p.suffix == ".webm"
            else [p]
        )
        if not files:
            raise ValueError(p)
        for f in files:
            yield Image.open(f), a["split"] + "/" + f.name, a["title"], a["labels"]


def fresh():
    import hashlib
    import subprocess

    import numpy as np

    for clip in json.loads((root / "evaluation/extra_footage.json").read_text()):
        p = raw / "fresh" / clip["file"]
        if hashlib.sha256(p.read_bytes()).hexdigest() != clip["sha256"]:
            raise ValueError(p)
        frames = subprocess.check_output(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-threads",
                "2",
                "-i",
                str(p),
                "-t",
                "12",
                "-vf",
                "fps=2,scale=256:256",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgb24",
                "-",
            ]
        )
        for i, a in enumerate(np.frombuffer(frames, np.uint8).reshape(-1, 256, 256, 3)):
            yield Image.fromarray(a), p.name + str(i), p.stem, [-1] * 4


if __name__ == "__main__":
    key = sys.argv[1]
    fn = {
        "india": india,
        "bins": bins,
        "roads": roads,
        "fresh": fresh,
        "screens": screens,
        "commons": commons,
    }[key]
    result = extract("extra_" + key + ("_dino" if use_dino else ""), fn())
    print(key, result["x"].shape, flush=True)
