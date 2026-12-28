"""Train a binary litter scene gate. Preserve Indian holdout by source."""

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import normalize
from sklearn.metrics import classification_report, confusion_matrix
from expand import commons, india, bins
from field import extract, raw, root
import json

train = []
for key, source in (("commons", commons), ("india", india), ("bins", bins)):
    a = extract("extra_" + key, source())
    y = a["y"][:, 0]
    keep = y >= 0
    if key == "india":
        held = keep & np.array([not n.startswith("train/") for n in a["name"]])
        xt, yt = a["x"][held], y[held]
        keep = keep & ~held
    train.append((a["x"][keep], y[keep], 1))
    print(key, keep.sum(), y[keep].sum(), flush=True)
a = np.load(raw / "material_features.npz")
keep = np.array([int(h[:8], 16) % 5 != 0 for h in a["labels"][:, 1]])
train.append((normalize(a["x"][keep]), np.ones(keep.sum()), 0.035))
a = np.load(raw / "reviewed.npz")
keep = a["y"][:, 2] >= 0
train.append((a["x"][keep], np.zeros(keep.sum()), 0.2))
x = np.vstack([t[0] for t in train])
y = np.concatenate([t[1] for t in train])
w = np.concatenate([np.full(len(t[0]), t[2]) for t in train])
for v in [0, 1]:
    w[y == v] /= w[y == v].sum() / 150
net = LogisticRegression(C=8, max_iter=500).fit(x, y, sample_weight=w)
p = net.predict_proba(xt)[:, 1] >= 0.8
print(confusion_matrix(yt, p))
np.savez(
    root / "checkpoints/litter_gate.npz",
    waste_pile_w=net.coef_,
    waste_pile_b=net.intercept_,
)
(root / "evaluation/litter_gate.json").write_text(
    json.dumps(
        dict(
            train=len(y),
            threshold=0.8,
            cm=confusion_matrix(yt, p).tolist(),
            metrics=classification_report(yt, p, output_dict=True, zero_division=0),
        ),
        indent=2,
    )
)
