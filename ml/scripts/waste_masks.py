"""Research only. Independent spatial blocks, no automatic dispatch."""

import hashlib
import io
import json
import sys
import time
import zipfile
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from sklearn.metrics import average_precision_score
from torch import nn

base = Path(__file__).resolve().parents[1]
path = base / "datasets/raw/waste.zip"
ck = base / "checkpoints/aerial-seg-v1.pt"
report = base / "evaluation/aerial.json"
torch.set_num_threads(4)


def conv(i, o, stride=1):
    return nn.Sequential(
        nn.Conv2d(i, o, 3, stride, 1, bias=False), nn.BatchNorm2d(o), nn.ReLU()
    )


class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.a = nn.Sequential(conv(3, 12, 2), conv(12, 12))
        self.b = nn.Sequential(conv(12, 24, 2), conv(24, 24))
        self.c = nn.Sequential(conv(24, 32, 2), conv(32, 32), conv(32, 32))
        self.d = nn.Sequential(conv(56, 16), nn.Conv2d(16, 1, 1))

    def forward(self, x):
        b = self.b(self.a(x))
        c = nn.functional.interpolate(self.c(b), scale_factor=2, mode="nearest")
        return nn.functional.interpolate(
            self.d(torch.cat([b, c], 1)),
            scale_factor=4,
            mode="bilinear",
            align_corners=False,
        )


def encode(im):
    return (
        torch.tensor(
            np.asarray(im.convert("RGB").resize((96, 96))), dtype=torch.float32
        ).permute(2, 0, 1)
        / 127.5
        - 1
    )


def dataset(size=96, axis=1):
    assert (
        hashlib.md5(path.read_bytes()).hexdigest() == "837bf862e457a76c4c05c5baa28776d8"
    )
    xs = []
    ys = []
    groups = []
    seen = set()
    coords = {}
    with zipfile.ZipFile(path) as z:
        for name in sorted(z.namelist()):
            if not name.endswith(".tif") or "/images/" not in name:
                continue
            group = name.split("_tile")[0]
            im = Image.open(io.BytesIO(z.read(name)))
            xy = im.tag_v2[33922][3:5]
            mask = Image.open(
                io.BytesIO(z.read(name.replace("/images/", "/masks_bin/")))
            )
            if np.mean(np.asarray(im)[:, :, 3] > 0) < 0.98:
                continue
            fingerprint = hashlib.sha256(im.tobytes()).digest()
            if fingerprint in seen:
                continue
            seen.add(fingerprint)
            coords.setdefault(group, []).append(xy)
            groups.append(group)
            xs.append(
                encode(im)
                if size == 96
                else torch.tensor(
                    np.asarray(im.convert("RGB").resize((size, size))),
                    dtype=torch.float32,
                ).permute(2, 0, 1)
                / 127.5
                - 1
            )
            ys.append(
                torch.tensor(
                    np.array(mask.resize((size, size), Image.Resampling.NEAREST)) > 0
                ).float()[None]
            )
    # Keep all tiles from a source together. Spatially neighboring areas within 60m are excluded across splits.
    ordered = sorted(coords, key=lambda g: np.mean(coords[g], axis=0)[axis])
    ids = {}
    used = []
    for i, g in enumerate(ordered):
        split = 2 if i < len(ordered) * 0.17 else 1 if i < len(ordered) * 0.35 else 0
        if any(
            k != split
            and np.min(
                np.linalg.norm(
                    np.array(coords[g])[:, None, :] - np.array(coords[h])[None, :, :],
                    axis=2,
                )
            )
            < 60
            for h, k in used
        ):
            continue
        ids[g] = split
        used.append((g, split))
    x, y = torch.stack(xs), torch.stack(ys)
    out = []
    for s in range(3):
        keep = [i for i, g in enumerate(groups) if ids.get(g) == s]
        print(s, len(keep), float(y[keep].mean()), flush=True)
        out.append((x[keep], y[keep]))
    return out, {str(s): [g for g, k in used if k == s] for s in range(3)}


@torch.inference_mode()
def predict(net, x):
    net.eval()
    return torch.cat([net(t).sigmoid() for t in x.split(16)])


def metrics(p, y, t):
    a = p >= t
    b = y > 0
    tp = int((a & b).sum())
    fp = int((a & ~b).sum())
    fn = int((~a & b).sum())
    tn = int((~a & ~b).sum())
    return dict(
        pixel_cm=[[tn, fp], [fn, tp]],
        precision=tp / max(tp + fp, 1),
        recall=tp / max(tp + fn, 1),
        f1=2 * tp / max(2 * tp + fp + fn, 1),
        iou=tp / max(tp + fp + fn, 1),
        threshold=t,
    )


def train():
    torch.manual_seed(404)
    ((x, y), (v, w), (a, b)), groups = dataset()
    net = Net()
    opt = torch.optim.AdamW(net.parameters(), lr=0.003)
    best = -1
    for epoch in range(14):
        net.train()
        for ids in torch.randperm(len(x)).split(24):
            u, z = x[ids], y[ids]
            if torch.rand(1) < 0.5:
                u, z = u.flip(-1), z.flip(-1)
            r = int(torch.randint(4, (1,)))
            u, z = u.rot90(r, (-2, -1)), z.rot90(r, (-2, -1))
            logits = net(
                u * (0.7 + 0.4 * torch.rand(len(ids), 1, 1, 1))
                + 0.15 * torch.randn(len(ids), 1, 1, 1)
            )
            p = logits.sigmoid()
            loss = (
                nn.functional.binary_cross_entropy_with_logits(
                    logits, z, pos_weight=torch.tensor(2.0)
                )
                + 1
                - (2 * (p * z).sum() + 1) / (p.sum() + z.sum() + 1)
            )
            opt.zero_grad()
            loss.backward()
            opt.step()
        pred = predict(net, v)
        m = max((metrics(pred, w, i / 10) for i in range(2, 9)), key=lambda d: d["f1"])
        print(epoch, round(m["f1"], 3), flush=True)
        if m["f1"] > best:
            best = m["f1"]
            torch.save(
                dict(weights=net.state_dict(), threshold=m["threshold"], epoch=epoch),
                ck,
            )
    state = load(net)
    p = predict(net, a)
    result = metrics(p, b, state["threshold"])
    result["pixel_ap"] = float(
        average_precision_score(b.flatten().numpy(), p.flatten().numpy())
    )
    t = time.perf_counter()
    for i in range(100):
        predict(net, a[i % len(a) : i % len(a) + 1])
    latency = (time.perf_counter() - t) * 10
    report.write_text(
        json.dumps(
            dict(
                test=result,
                validation_f1=best,
                samples=[len(x), len(v), len(a)],
                cpu_ms=latency,
                fps=1000 / latency,
                epoch=state["epoch"],
                sha256=hashlib.sha256(ck.read_bytes()).hexdigest(),
                groups=groups,
            ),
            indent=2,
        )
    )
    print(result, latency)


def load(net):
    state = torch.load(ck, map_location="cpu", weights_only=True)
    net.load_state_dict(state["weights"])
    return state


if __name__ == "__main__":
    if len(sys.argv) == 1:
        train()
    else:
        net = Net()
        state = load(net)
        im = Image.open(sys.argv[1])
        mask = predict(net, encode(im)[None])[0, 0] >= state["threshold"]
        Image.fromarray(mask.numpy()).resize(im.size, Image.Resampling.NEAREST).save(
            sys.argv[2]
        )
