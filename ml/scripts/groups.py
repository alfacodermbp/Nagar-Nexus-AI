"""Waste-only coarse head. Run materials.py first."""

from materials import (
    raw,
    base,
    net,
    prep,
    medical,
    torch,
    np,
    zipfile,
    Image,
    io,
    hashlib,
    json,
    LogisticRegression,
)
from sklearn.metrics import classification_report
from sklearn.preprocessing import normalize
import random


def group(y):
    return {
        "Food Organics": "Wet waste",
        "Vegetation": "Wet waste",
        "Possible medical": "Possible medical",
        "Miscellaneous Trash": "Uncertain",
        "Uncertain": "Uncertain",
    }.get(y, "Dry waste")


def extra():
    batch = []
    blocks = []
    labels = []
    seen = set()

    def flush():
        if batch:
            blocks.append(net(torch.stack(batch)).numpy())
            batch.clear()

    with torch.inference_mode():
        for file, prefix, label in [
            ("dataset-resized.zip", "dataset-resized/", "Dry waste"),
            ("organic.zip", "DATASET/", "Wet waste"),
        ]:
            with zipfile.ZipFile(raw / file) as z:
                names = sorted(
                    n
                    for n in z.namelist()
                    if n.startswith(prefix)
                    and n.lower().endswith(".jpg")
                    and (("/O/" in n) if file == "organic.zip" else "/trash/" not in n)
                )
                random.Random(42).shuffle(names)
                for i, n in enumerate(names[:3200]):
                    data = z.read(n)
                    key = hashlib.sha256(data).digest()
                    if key in seen:
                        continue
                    seen.add(key)
                    batch.append(prep(Image.open(io.BytesIO(data)).convert("RGB")))
                    labels.append(
                        (
                            label,
                            int("/TEST/" in n if file == "organic.zip" else i % 5 == 0),
                        )
                    )
                    if len(batch) == 48:
                        flush()
                print(file, len(labels), flush=True)
        flush()
    m, t = medical()
    np.savez(
        raw / "groups_cache.npz", m=m, t=t, x=np.concatenate(blocks), labels=labels
    )


if __name__ == "__main__":
    if not (raw / "groups_cache.npz").exists():
        extra()
    a = np.load(raw / "material_features.npz")
    b = np.load(raw / "groups_cache.npz")
    y, h = a["labels"].T
    x = np.concatenate([a["x"], b["m"], b["x"]])
    labels = np.array(
        [group(v) for v in y]
        + ["Possible medical"] * len(b["m"])
        + list(b["labels"][:, 0])
    )
    test = np.concatenate(
        [
            [int(k[:8], 16) % 5 == 0 for k in h],
            b["t"],
            b["labels"][:, 1].astype(int).astype(bool),
        ]
    )
    train = ~test & (labels != "Uncertain")
    model = LogisticRegression(C=12, max_iter=500, class_weight="balanced").fit(
        normalize(x[train]), labels[train]
    )
    old = np.load(base / "checkpoints/materials.npz")
    logits = x[test] @ old["w"].T + old["b"]
    p = np.exp(logits - logits.max(1, keepdims=True))
    p /= p.sum(1, keepdims=True)
    prev = np.array([group(v) for v in old["classes"][p.argmax(1)]])
    prev[p.max(1) < 0.75] = "Uncertain"
    q = model.predict_proba(normalize(x[test]))
    pred = prev.copy()
    pred[
        (prev == "Possible medical")
        & (model.predict(normalize(x[test])) != "Possible medical")
    ] = "Uncertain"
    use = (
        (p.max(1) < 0.75)
        & (q.max(1) >= 0.85)
        & (model.predict(normalize(x[test])) != "Possible medical")
    )
    pred[use] = model.classes_[q[use].argmax(1)]
    report = dict(
        train=int(train.sum()),
        test=int(test.sum()),
        additional_train=int((b["labels"][:, 1] == "0").sum()),
    )
    for key, v in [("previous", prev), ("candidate", pred)]:
        report[key] = classification_report(
            labels[test], v, output_dict=True, zero_division=0
        )
        print(key, report[key]["accuracy"], sum(v == "Uncertain"))
    np.savez(
        base / "checkpoints/groups.npz",
        classes=model.classes_,
        w=model.coef_,
        b=model.intercept_,
    )
    (base / "evaluation/groups.json").write_text(json.dumps(report, indent=2))
