"""Optional, local-only TorchVision inference. Scene scores are experimental."""

from functools import lru_cache
import hashlib, os
from pathlib import Path
from threading import Lock
import numpy as np

root = Path(__file__).resolve().parents[2] / "ml"
raw = root / "datasets/raw"
ck = root / "checkpoints"
ssd = raw / "ssdlite320_mobilenet_v3_large_coco-a79551df.pth"
lock = Lock()


def enabled():
    return os.environ.get("NAGAR_LOCAL_CAMERA") == "1" and all(
        p.is_file()
        for p in [
            ssd,
            raw / "mobile.pth",
            ck / "materials.npz",
            ck / "litter_gate.npz",
        ]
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


def material(head, vec):
    logits = head["w"] @ vec + head["b"]
    probs = np.exp(logits - logits.max())
    probs /= probs.sum()
    idx = probs.argmax()
    return str(head["classes"][idx]) if probs[idx] >= 0.75 else "Uncertain"


def infer(im):
    import torch
    import can_model
    from torchvision.transforms.functional import to_tensor

    labels = {
        1: "Person",
        2: "Bicycle",
        3: "Car",
        4: "Motorcycle",
        6: "Bus",
        8: "Truck",
        44: "Bottle",
        47: "Cup",
    }
    with lock, torch.inference_mode():
        detector, mobile, prep, head, field = models()
        pred = detector([to_tensor(im)])[0]
        objects = []
        for box, c, s in zip(pred["boxes"], pred["labels"], pred["scores"]):
            if s < 0.6 or int(c) not in labels:
                continue
            x, y, r, b = map(int, box.tolist())
            objects.append(
                dict(
                    label=labels[int(c)],
                    score=round(float(s), 3),
                    box=[x, y, r - x, b - y],
                )
            )
            if len(objects) >= 12:
                break
        # Evaluate coarse regions. A COCO label alone cannot establish discarded waste.
        w, h = im.size
        windows = [(0, 0, w, h)] + [
            (int(x * w), int(y * h), int((x + 0.6) * w), int((y + 0.6) * h))
            for y in (0, 0.4)
            for x in (0, 0.4)
        ]
        views = [im.crop(box) for box in windows]
        vec = torch.nn.functional.normalize(
            mobile(torch.stack([prep(v.resize((256, 256))) for v in views])), dim=1
        ).numpy()
        scores = (
            torch.sigmoid(
                torch.tensor(vec @ field["waste_pile_w"].T + field["waste_pile_b"])
            )
            .flatten()
            .tolist()
        )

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
            kind = material(head, mobile(prep(views[idx])[None])[0].numpy())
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
