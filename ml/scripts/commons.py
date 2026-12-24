"""Restore reviewed additional images from pinned sources. No credentials required."""

import hashlib
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

root = Path(__file__).resolve().parents[1]
raw = root / "datasets/raw"


def fetch(job):
    url, dest, digest, algorithm = job
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.is_file():
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "NagarNexusResearch/1.0 (https://github.com/alfacodermbp/Nagar-Nexus-AI)"
            },
        )
        with urllib.request.urlopen(req, timeout=120) as response:
            data = response.read(180_000_000)
        if hashlib.new(algorithm, data).hexdigest() != digest:
            raise ValueError(dest)
        dest.write_bytes(data)
    with dest.open("rb") as fp:
        if hashlib.file_digest(fp, algorithm).hexdigest() != digest:
            raise ValueError(dest)


def jobs():
    for row in json.loads((root / "configs/commons_labels.json").read_text()):
        yield row["url"], raw / "commons" / f"{row['id']}.jpg", row["hash"], "sha256"
    prefix = "https://huggingface.co/datasets/Akhila-9849/Garbage_Bin_overflow_images/resolve/0be8799fa79764ded2e49df08aa52d2e22f3a19b/"
    for name, (digest, _) in json.loads(
        (root / "configs/extra_bins.json").read_text()
    ).items():
        yield prefix + name, raw / "bins" / name, digest, "sha256"
    zen = "https://zenodo.org/records/14833532/files/"
    yield (
        zen + "train.txt",
        raw / "roads.txt",
        "2a70d37e040276f10cc0118df48460a238ac3c8bcc7e132ee13abfb31d346759",
        "sha256",
    )
    yield (
        zen + "flooded_cars.zip",
        raw / "roads.zip",
        "d1e4de73145e807dd691718aea136508",
        "md5",
    )


if __name__ == "__main__":
    with ThreadPoolExecutor(3) as pool:
        print(len(list(pool.map(fetch, jobs()))), "files verified")
