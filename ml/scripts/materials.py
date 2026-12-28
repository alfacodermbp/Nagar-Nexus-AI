"""Train a waste-only material head. This cannot establish whether litter is present."""

import hashlib, json, zipfile, io
from pathlib import Path
import numpy as np
import torch
from PIL import Image
from torchvision.models import mobilenet_v3_small, MobileNet_V3_Small_Weights
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix

base = Path(__file__).resolve().parents[1]
raw = base / "datasets/raw"
torch.set_num_threads(5)
net = mobilenet_v3_small()
net.load_state_dict(
    torch.load(raw / "mobile.pth", weights_only=True, map_location="cpu")
)
net.classifier = torch.nn.Identity()
net.eval()
prep = MobileNet_V3_Small_Weights.DEFAULT.transforms()


def features():
    with (raw / "realwaste.zip").open("rb") as stream:
        if (
            hashlib.file_digest(stream, "sha256").hexdigest()
            != "1ede08b32358ee62065bcc1c8cb47a2ece04e8dff5b1fb53342bb8750895b2f3"
        ):
            raise ValueError("Unexpected RealWaste archive")
    seen = set()
    batch = []
    names = []
    blocks = []
    with zipfile.ZipFile(raw / "realwaste.zip") as z, torch.inference_mode():
        for name in sorted(z.namelist()):
            if not name.endswith(".jpg"):
                continue
            data = z.read(name)
            key = hashlib.sha256(data).hexdigest()
            if key in seen:
                continue
            seen.add(key)
            im = Image.open(io.BytesIO(data)).convert("RGB")
            batch.append(prep(im))
            names.append((name.split("/")[-2], key))
            if len(batch) == 48:
                blocks.append(net(torch.stack(batch)).numpy())
                batch = []
                if len(blocks) % 10 == 0:
                    print(len(names), flush=True)
        if batch:
            blocks.append(net(torch.stack(batch)).numpy())
    np.savez(raw / "material_features.npz", x=np.concatenate(blocks), labels=names)


def medical():
    # Bruno, Martinelli and Moroni, Medical Waste 4.0, CC BY 4.0
    path = raw / "medical.zip"
    with path.open("rb") as stream:
        if (
            hashlib.file_digest(stream, "md5").hexdigest()
            != "ff63023bc30d77b63c2ebbc3b656fc69"
        ):
            raise ValueError("Unexpected Medical Waste 4.0 archive")
    blocks = []
    held = []
    batch = []
    with zipfile.ZipFile(path) as z, torch.inference_mode():
        for name in sorted(z.namelist()):
            if not name.endswith(".jpeg"):
                continue
            im = Image.open(io.BytesIO(z.read(name))).convert("RGB")
            held.append(
                name.split("/")[-2]
                in {"glove_single_surgery", "shoe_cover_single", "medical_cap"}
            )
            batch.append(prep(im))
            if len(batch) == 32:
                blocks.append(net(torch.stack(batch)).numpy())
                batch = []
        if batch:
            blocks.append(net(torch.stack(batch)).numpy())
    return np.concatenate(blocks), np.array(held)


if __name__ == "__main__":
    if not (raw / "material_features.npz").exists():
        features()
    a = np.load(raw / "material_features.npz")
    x = a["x"]
    y, hashes = a["labels"].T
    test = np.array([int(h[:8], 16) % 5 == 0 for h in hashes])
    mx, mt = medical()
    x = np.concatenate([x, mx])
    y = np.concatenate([y, np.full(len(mx), "Possible medical")])
    test = np.concatenate([test, mt])
    net2 = LogisticRegression(max_iter=600, C=0.1, class_weight="balanced").fit(
        x[~test], y[~test]
    )
    p = net2.predict(x[test])
    metrics = classification_report(y[test], p, output_dict=True)
    print(len(y), test.sum(), metrics["accuracy"])
    dest = base / "checkpoints/materials.npz"
    np.savez(dest, classes=net2.classes_, w=net2.coef_, b=net2.intercept_)
    (base / "evaluation/materials.json").write_text(
        json.dumps(
            dict(
                report=metrics,
                classes=net2.classes_.tolist(),
                confusion=confusion_matrix(y[test], p).tolist(),
                train=int((~test).sum()),
                test=int(test.sum()),
                sha256=hashlib.sha256(dest.read_bytes()).hexdigest(),
            ),
            indent=2,
        )
    )
