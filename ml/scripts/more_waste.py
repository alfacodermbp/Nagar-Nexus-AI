"""Fetch only public reviewed training sets. Keep assets out of Git."""

from pathlib import Path
import httpx, hashlib, concurrent.futures

raw = Path(__file__).resolve().parents[1] / "datasets/raw"


def get(name, url, digest=None):
    p = raw / name
    if not p.exists():
        with httpx.stream("GET", url, follow_redirects=True, timeout=70) as r:
            print(name, r.status_code, flush=True)
            if r.status_code != 200:
                return
            with p.with_suffix(".part").open("wb") as f:
                for data in r.iter_bytes():
                    f.write(data)
            p.with_suffix(".part").replace(p)
    sha = hashlib.sha256(p.read_bytes()).hexdigest()
    if digest and sha != digest:
        raise ValueError(name)
    print(name, p.stat().st_size, sha, flush=True)


def hf(repo, path, license):
    info = httpx.get(
        "https://huggingface.co/api/datasets/" + repo + "?blobs=true", timeout=25
    ).json()
    assert info["cardData"]["license"] == license
    meta = next(v for v in info["siblings"] if v["rfilename"] == path)
    get(
        Path(path).name,
        "https://huggingface.co/datasets/"
        + repo
        + "/resolve/"
        + info["sha"]
        + "/"
        + path,
        meta["lfs"]["sha256"],
    )


if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        jobs = [
            pool.submit(hf, "garythung/trashnet", "dataset-resized.zip", "mit"),
            pool.submit(
                get,
                "organic.zip",
                "https://www.kaggle.com/api/v1/datasets/download/techsash/waste-classification-data",
                "e2916687984e1f88e69fb3c1402d555e0d56b6829fbf397a08616f66eb2fad3c",
            ),
        ]

        for j in jobs:
            try:
                j.result()
            except Exception as exc:
                print(type(exc).__name__)
