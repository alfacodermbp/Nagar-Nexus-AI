"""Offline scene classifiers. Run from repo root with ml/.venv. Never auto-promote."""

import sys, hashlib, json, io, zipfile, subprocess
from pathlib import Path
from PIL import Image
import numpy as np
import torch
from torchvision.models import mobilenet_v3_small, MobileNet_V3_Small_Weights

root = Path(__file__).resolve().parents[1]
raw = root / "datasets/raw"
torch.set_num_threads(4)
torch.manual_seed(33)
device = "cuda" if torch.cuda.is_available() else "cpu"
net = mobilenet_v3_small()


def verify(path, digest, algorithm="sha256"):
    with path.open("rb") as file:
        assert hashlib.file_digest(file, algorithm).hexdigest() == digest, path.name


verify(
    raw / "mobile.pth",
    "047dcff4addef86ea5bc2eff13c9614dc11f47ab1160d0a71a25e7db994f4e1f",
)
net.load_state_dict(
    torch.load(raw / "mobile.pth", map_location="cpu", weights_only=True)
)
net.classifier = torch.nn.Identity()
net.to(device).eval()
pre = MobileNet_V3_Small_Weights.DEFAULT.transforms()


use_dino = "--dino" in sys.argv
if use_dino:
    import timm
    from safetensors.torch import load_file

    verify(
        raw / "dino.safetensors",
        "04d27f3400d059fc0cfd7d17dd1909a75bf3ea8fb3eeb48b97cb99e57ee20081",
    )
    net = timm.create_model(
        "vit_small_patch14_dinov2.lvd142m",
        pretrained=False,
        num_classes=0,
        dynamic_img_size=True,
    )
    net.load_state_dict(load_file(str(raw / "dino.safetensors")))
    net.to(device).eval()


def embed(images):
    with torch.inference_mode():
        vectors = net(
            torch.stack(
                [pre(im.convert("RGB").resize((256, 256))) for im in images]
            ).to(device)
        )
        return torch.nn.functional.normalize(vectors, dim=1).cpu().numpy()


def batches(rows):
    buff = []
    for image, name, group, target in rows:
        buff.append((image, name, group, target))
        if len(buff) == 24:
            yield buff
            buff = []
    if buff:
        yield buff


def stills():
    labels = json.loads((root / "configs/field_labels.json").read_text())
    verify(raw / "waste.zip", "837bf862e457a76c4c05c5baa28776d8", "md5")
    with zipfile.ZipFile(raw / "waste.zip") as z:
        for name in z.namelist():
            if not name.endswith(".tif") or "/images/" not in name:
                continue
            mask = np.array(
                Image.open(io.BytesIO(z.read(name.replace("/images/", "/masks_bin/"))))
            )
            ratio = np.mean(mask > 0)
            if 0 < ratio < 0.07:
                continue
            im = Image.open(io.BytesIO(z.read(name)))
            if np.mean(np.asarray(im)[:, :, 3] > 0) < 0.85:
                continue
            yield im, name, name.split("_tile")[0], [int(ratio >= 0.07), -1, -1]
    # Manual review, one-based image identifiers. Ambiguous, stock and unrelated items excluded.
    overflowing = labels["overflowing"]
    other = labels["other"]
    for n in overflowing + other:
        f = raw / "binextra" / f"Garbage_Bin_overflow_{n:05d}.jpg"
        yield Image.open(f), f.name, "bins" + str(n), [-1, int(n in overflowing), 0]
    verify(
        raw / "flood.zip",
        "d89a546bab640c7c79ead31491029397670d8d761db59d326d8a3ed0e08c39cc",
    )
    # Human-reviewed flooded access versus rivers, open water and dry street scenes.
    pos = labels["pos"]
    neg = labels["neg"]
    with zipfile.ZipFile(raw / "flood.zip") as z:
        names = [n for n in z.namelist() if n.endswith(".jpg")]
        for k in range(2):
            for i in pos[k] + neg[k]:
                name = names[i * 3 + k]
                yield (
                    Image.open(io.BytesIO(z.read(name))),
                    name,
                    "flood" + str(names.index(name) // 6),
                    [-1, -1, int(i in pos[k])],
                )


def clips():
    for name in [
        "Flood on the street",
        "Garbage",
        "Roadside flooding",
        "Street traffic",
        "Truck lifts trash bin",
        "Water flowing down a drain",
        "Rainwater-Filled Potholes on a Community Road",
        "Overflowing water drain Werrington March 2022",
        "Shiashie Drainage System 23",
        "Illegal Dumping Stringer Reel",
    ]:
        src = raw / (name + ".webm")
        verify(
            src,
            next(
                f["sha256"]
                for f in json.loads((root / "evaluation/footage.json").read_text())
                if f["file"] == src.name
            ),
        )
        out = subprocess.check_output(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-threads",
                "2",
                "-i",
                str(src),
                "-t",
                "10",
                "-vf",
                "fps=2,scale=256:256",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgb24",
                "-",
            ]
        )
        for i, img in enumerate(np.frombuffer(out, np.uint8).reshape(-1, 256, 256, 3)):
            yield Image.fromarray(img), name + str(i), name, [-1] * 3


def extract(key, rows):
    path = raw / (key + ".npz")
    if not path.exists():
        vs = []
        names = []
        groups = []
        labels = []
        for batch in batches(rows):
            ims, ns, gs, ys = zip(*batch)
            vs.append(embed(ims))
            names.extend(ns)
            groups.extend(gs)
            labels.extend(ys)
        np.savez_compressed(
            path, x=np.concatenate(vs), name=names, group=groups, y=labels
        )
    return np.load(path, allow_pickle=False)


def split(x, group):
    # Merge duplicate scenes before any split.
    group = group.astype(object)
    for i, j in zip(*np.where(np.triu(x @ x.T > 0.94, 1))):
        if group[i] != group[j]:
            group[group == group[j]] = group[i]
    return np.array(
        [int(hashlib.sha256(g.encode()).hexdigest(), 16) % 10 for g in group]
    )


def metrics(pred, y):
    tp = int(np.sum(pred & (y == 1)))
    fp = int(np.sum(pred & (y == 0)))
    fn = int(np.sum(~pred & (y == 1)))
    return dict(
        n=len(y),
        tp=tp,
        fp=fp,
        fn=fn,
        tn=len(y) - tp - fp - fn,
        precision=round(tp / max(1, tp + fp), 3),
        recall=round(tp / max(1, tp + fn), 3),
    )


def drains():
    for f in sorted((raw / "reading/images").glob("*/*/*.jpg")):
        yield (
            Image.open(f),
            str(f.relative_to(raw)),
            f.parent.parent.name,
            [int(f.parent.name == "blocked")],
        )


def run():
    a = extract("reviewed", stills())
    v = extract("footage", clips())
    reference = a
    if use_dino:
        a = extract("reviewed_dino", stills())
        v = extract("footage_dino", clips())
        assert np.array_equal(a["name"], reference["name"])
    scores = {}
    heads = {}
    for k, name in enumerate(
        ["waste_pile", "bin_overflow", "waterlogging", "screen_blockage"]
    ):
        if name == "screen_blockage":
            if not (raw / "reading/images").is_dir():
                continue
            d = extract("screen_dino" if use_dino else "screen", drains())
            x = d["x"]
            y = d["y"][:, 0]
            fold = np.array(
                [
                    int(hashlib.sha256(g.encode()).hexdigest(), 16) % 10
                    for g in d["group"]
                ]
            )
        else:
            keep = a["y"][:, k] >= 0
            x = a["x"][keep]
            y = a["y"][keep, k]
            fold = split(reference["x"][keep], a["group"][keep])
        train = fold < 6
        val = (fold >= 6) & (fold < 8)
        test = fold >= 8
        # Regularized linear probe over frozen encoder features.
        center = x[train].mean(0)
        scale = x[train].std(0) + 0.02
        X = torch.tensor((x - center) / scale)
        Y = torch.tensor(y, dtype=torch.float32)
        layer = torch.nn.Linear(X.shape[1], 1)
        opt = torch.optim.AdamW(layer.parameters(), lr=0.008, weight_decay=0.08)
        for epoch in range(55):
            loss = torch.nn.functional.binary_cross_entropy_with_logits(
                layer(X[train]).flatten(),
                Y[train],
                pos_weight=torch.tensor(float((1 - y[train]).sum() / y[train].sum())),
            )
            opt.zero_grad()
            loss.backward()
            opt.step()

        def probability(matrix):
            with torch.no_grad():
                return layer(matrix).flatten().sigmoid().numpy()

        pred = probability(X)

        def quality(t):
            m = metrics(pred[val] >= t, y[val])
            p, r = m["precision"], m["recall"]
            return 2 * p * r / (p + r + 0.00001)

        threshold = float(max([0.5, 0.6, 0.7, 0.8, 0.9, 0.95], key=quality))
        vp = probability(torch.tensor((v["x"] - center) / scale))
        results = {}
        for g in np.unique(v["group"]):
            px = vp[v["group"] == g] >= threshold
            results[str(g)] = [
                int(px.sum()),
                len(px),
                bool(
                    len(px) >= 3
                    and np.convolve(px.astype(int), np.ones(3), "valid").max() >= 3
                ),
            ]
        scores[name] = dict(
            train=int(train.sum()),
            threshold=threshold,
            validation=metrics(pred[val] >= threshold, y[val]),
            test=metrics(pred[test] >= threshold, y[test]),
            clips=results,
        )
        heads[name + "_w"] = layer.weight.detach().numpy() / scale
        heads[name + "_b"] = layer.bias.detach().numpy() - heads[name + "_w"] @ center
        print(name, scores[name]["test"], flush=True)
    np.savez_compressed(
        root
        / (
            "checkpoints/field_dino.npz"
            if use_dino
            else "checkpoints/field_candidate.npz"
        ),
        **heads,
    )
    (
        root / ("evaluation/field_dino.json" if use_dino else "evaluation/field.json")
    ).write_text(json.dumps(scores, indent=2))


if __name__ == "__main__":
    run()
