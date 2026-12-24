import collections
import hashlib
import io
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

folder = Path("ml/datasets/raw/reading")
folder.mkdir(exist_ok=True, parents=True)
url = "https://researchdata.reading.ac.uk/498/2/blockagedetection_dataset.zip"


def readrange(i, end):
    path = folder / f"{i}-{end}.part"
    if path.exists() and path.stat().st_size == end - i:
        return path.read_bytes()
    for attempt in range(3):
        try:
            with urllib.request.urlopen(
                urllib.request.Request(
                    url,
                    headers={
                        "Range": f"bytes={i}-{end - 1}",
                        "User-Agent": "NagarNexusResearch/1.0 (https://github.com/alfacodermbp/Nagar-Nexus-AI)",
                    },
                ),
                timeout=50,
            ) as r:
                if r.status != 206 or not r.headers.get("Content-Range", "").startswith(
                    "bytes " + str(i) + "-"
                ):
                    raise ValueError("Range unavailable")
                content = r.read()
                if len(content) != end - i:
                    raise ValueError("Incomplete")
                path.write_bytes(content)
                return content
        except Exception:
            if attempt == 2:
                raise
            time.sleep(1 + attempt)


class Reader(io.RawIOBase):
    size = 12421930372

    def tell(self):
        return self.pos

    def seek(self, off, whence=0):
        self.pos = ([0, getattr(self, "pos", 0), self.size][whence]) + off
        return self.pos

    def read(self, n=-1):
        end = min(self.size, self.pos + n) if n >= 0 else self.size
        p = self.pos
        self.pos = end
        if p >= end:
            return b""
        if (
            hasattr(self, "data")
            and p >= self.base
            and end <= self.base + len(self.data)
        ):
            return self.data[p - self.base : end - self.base]
        return b"".join(
            readrange(i, min(end, i + 4000000)) for i in range(p, end, 4000000)
        )


reader = Reader()
z = zipfile.ZipFile(reader)
import concurrent.futures

groups = collections.defaultdict(list)
for item in z.infolist():
    parts = item.filename.split("/")
    if (
        len(parts) == 4
        and parts[0] == "images"
        and parts[2] in ("blocked", "clear")
        and parts[3].endswith(".jpg")
    ):
        groups[(parts[1], parts[2])].append(item)


extra = "--expand" in sys.argv


def fetch(job):
    group, offset = job
    items = groups[group][offset : offset + 14]
    if not items:
        return 0
    start = items[0].header_offset
    end = items[-1].header_offset + items[-1].compress_size + 256
    if end - start > 5000000:
        return 0
    data = readrange(start, end)
    for item in items:
        loc = item.header_offset - start
        header = data[loc : loc + 30]
        skip = (
            30
            + int.from_bytes(header[26:28], "little")
            + int.from_bytes(header[28:30], "little")
        )
        content = data[loc + skip : loc + skip + item.compress_size]
        import zlib

        if item.compress_type == 8:
            content = zlib.decompress(content, -15)
        if zlib.crc32(content) != item.CRC:
            raise ValueError("CRC mismatch")
        dest = folder / "more" if extra else folder
        path = (dest / item.filename).resolve()
        if not path.is_relative_to(dest.resolve()):
            raise ValueError("Invalid archive member")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
    return len(items)


jobs = [
    ((camera, state), offset)
    for camera, label in list(groups)
    if label == "blocked"
    and min(len(groups[(camera, "clear")]), len(groups[(camera, "blocked")])) >= 14
    if not extra or int(hashlib.sha256(camera.encode()).hexdigest(), 16) % 10 < 6
    for offset in (range(14, 112, 14) if extra else [0])
    if offset < min(len(groups[(camera, "clear")]), len(groups[(camera, "blocked")]))
    for state in ["blocked", "clear"]
]
with concurrent.futures.ThreadPoolExecutor(4) as pool:
    print(
        "Downloaded",
        sum(pool.map(fetch, jobs)),
        "images from",
        len(list(((folder / "more" if extra else folder) / "images").iterdir())),
        "locations",
    )
