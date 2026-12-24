"""Fetch the reviewed Wikimedia Commons subset and decode a frame every two seconds."""

from pathlib import Path
import json
import subprocess
from commons import fetch

root = Path(__file__).resolve().parents[1]
raw = root / "datasets/raw"


def main():
    for a in json.loads((root / "configs/india.json").read_text()):
        dest = raw / a["path"]
        fetch((a["url"], dest, a["sha256"], "sha256"))
        if dest.suffix == ".webm":
            subprocess.run(
                [
                    "ffmpeg",
                    "-loglevel",
                    "error",
                    "-threads",
                    "2",
                    "-i",
                    str(dest),
                    "-t",
                    "36",
                    "-vf",
                    "fps=1/2,scale=256:256",
                    "-q:v",
                    "2",
                    "-y",
                    str(dest.with_name(dest.stem + "-%02d.jpg")),
                ],
                check=True,
            )


if __name__ == "__main__":
    main()
