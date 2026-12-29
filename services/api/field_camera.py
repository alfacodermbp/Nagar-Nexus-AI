"""CPU inference from exported TorchVision weights. Scene scores are experimental."""

from functools import lru_cache
import hashlib
from pathlib import Path
from threading import Lock
import numpy as np

root = Path(__file__).resolve().parents[2] / "ml"
raw = root / "datasets/raw"
ck = root / "checkpoints"
ssd = raw / "ssdlite320_mobilenet_v3_large_coco-a79551df.pth"
lock = Lock()


bundle = Path(__file__).with_name("models")


def enabled():
    return all(
        (bundle / f).is_file()
        for f in (
            "context.onnx",
            "features.onnx",
            "materials.npz",
            "groups.npz",
            "litter_gate.npz",
        )
    )


@lru_cache(1)
def models():
    import torch
    from torchvision.models import mobilenet_v3_small, MobileNet_V3_Small_Weights
    from torchvision.models.detection import ssdlite320_mobilenet_v3_large

    torch.set_num_threads(4)
    mobile = mobilenet_v3_small(weights=None)
    obj = ssdlite320_mobilenet_v3_large(weights=None, weights_backbone=None)
    for net, path, expected in [
        (
            mobile,
            raw / "mobile.pth",
            "047dcff4addef86ea5bc2eff13c9614dc11f47ab1160d0a71a25e7db994f4e1f",
        ),
        (obj, ssd, "a79551df90c79834bcd3bb3845ef9d966b5449a3a9b2833ae8404778ca5d65d2"),
    ]:
        if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError("Weight mismatch")
        net.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
        net.eval()
    mobile.classifier = torch.nn.Identity()

    def load(name):
        with np.load(ck / name, allow_pickle=False) as a:
            return dict(a)

    return (
        obj,
        mobile,
        MobileNet_V3_Small_Weights.DEFAULT.transforms(),
        load("materials.npz"),
        load("litter_gate.npz"),
    )


@lru_cache(1)
def groups():
    with np.load(bundle / "groups.npz", allow_pickle=False) as data:
        return dict(data)


def material(head, vec):
    logits = head["w"] @ vec + head["b"]
    probs = np.exp(logits - logits.max())
    probs /= probs.sum()
    idx = probs.argmax()
    label = str(head["classes"][idx])
    if probs[idx] >= 0.75 and label != "Possible medical":
        return label
    coarse = groups()
    z = coarse["w"] @ (vec / max(np.linalg.norm(vec), 1e-8)) + coarse["b"]
    q = np.exp(z - z.max())
    group = str(coarse["classes"][q.argmax()])
    if probs[idx] >= 0.75:
        return label if group == label else "Uncertain"
    if group != "Possible medical" and q.max() >= 0.85 * q.sum():
        return group
    return "Uncertain"


@lru_cache(1)
def runtime():
    import onnxruntime as ort

    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    options.enable_cpu_mem_arena = False

    def session(name):
        return ort.InferenceSession(
            str(bundle / name), sess_options=options, providers=["CPUExecutionProvider"]
        )

    def load(name):
        with np.load(bundle / name, allow_pickle=False) as data:
            return dict(data)

    return (
        session("context.onnx"),
        session("features.onnx"),
        load("materials.npz"),
        load("litter_gate.npz"),
    )


def run(net, images):
    return net.run(
        None, {"input": np.stack(images).transpose(0, 3, 1, 2).astype(np.float32)}
    )


def prep(im):
    from PIL import Image

    w, h = im.size
    size = (int(w * 256 / min(w, h)), int(h * 256 / min(w, h)))
    x, y = [round((n - 224) / 2) for n in size]
    a = np.asarray(
        im.resize(size, Image.Resampling.BILINEAR).crop((x, y, x + 224, y + 224)),
        dtype=np.float32,
    )
    return (a / 255 - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]


def context(net, im):
    import can_model
    from PIL import Image

    labels = ["Person", "Bicycle", "Car", "Motorcycle", "Bus", "Truck", "Bottle", "Cup"]
    a = np.asarray(im.resize((320, 320), Image.Resampling.BILINEAR), dtype=np.float32)
    boxes, scores = run(net, [a / 127.5 - 1])
    objects = []
    hits = np.argwhere(scores >= 0.6)
    for i, j in sorted(hits, key=lambda pair: -scores[tuple(pair)]):
        x, y, r, b = (
            (boxes[i] * [im.width, im.height, im.width, im.height]).astype(int).tolist()
        )
        box = [x, y, r - x, b - y]
        if min(box[2:]) < 1 or any(
            o["label"] == labels[j] and can_model.iou(o["box"], box) > 0.55
            for o in objects
        ):
            continue
        objects.append(
            dict(label=labels[j], box=box, score=round(float(scores[i, j]), 3))
        )
        if len(objects) == 12:
            break
    return objects


def infer(im):
    import can_model

    with lock:
        detector, mobile, head, field = runtime()
        objects = context(detector, im)
        # Evaluate coarse regions. A COCO label alone cannot establish discarded waste.
        w, h = im.size
        windows = [(0, 0, w, h)] + [
            (int(x * w), int(y * h), int((x + 0.6) * w), int((y + 0.6) * h))
            for y in (0, 0.4)
            for x in (0, 0.4)
        ]
        windows.append((w // 4, h // 4, 3 * w // 4, 3 * h // 4))
        views = [im.crop(box) for box in windows]
        vec = run(mobile, [prep(v.resize((256, 256))) for v in views])[0]
        vec /= np.maximum(np.linalg.norm(vec, axis=1, keepdims=True), 1e-10)
        logits = vec @ field["waste_pile_w"].T + field["waste_pile_b"]
        scores = (1 / (1 + np.exp(-np.clip(logits, -50, 50)))).flatten().tolist()

        def overlaps(area, obj):
            x, y, r, b = area
            a, c, d, e = obj["box"]
            return max(0, min(r, a + d) - max(x, a)) * max(
                0, min(b, c + e) - max(y, c)
            ) > 0.12 * (r - x) * (b - y)

        eligible = [
            i
            for i, p in enumerate(scores)
            if p >= (0.8 if i == 0 else 0.94)
            and not any(overlaps(windows[i], o) for o in objects)
        ]
        kind = "Uncertain"
        if eligible:
            idx = max(eligible, key=lambda i: scores[i])
            x, y, r, b = windows[idx]
            kind = material(head, run(mobile, [prep(views[idx])])[0][0])
            # A close-up label cannot characterize a scene spanning several regions.
            if len(eligible) >= 3 and kind != "Possible medical":
                kind = "Uncertain"
            objects.append(
                dict(
                    label="Waste", score=round(scores[idx], 3), box=[x, y, r - x, b - y]
                )
            )
        # Context only. The staged red-can classifier must never trigger a local waste report.
        objects.extend(can_model.detect(im, 0.95)[:2])
        return dict(
            issue="Garbage pile" if eligible else "Uncertain",
            material=kind,
            objects=objects,
            visible="Possible waste in highlighted region. Confirm on site."
            if eligible
            else "No confident pile. Keep waste centered.",
            local=True,
        )
