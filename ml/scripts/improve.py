"""Fit offline DINO heads. Select on validation only, then score untouched scenes."""

import hashlib
import json
from pathlib import Path

import numpy as np
from decision import decide
from sklearn.linear_model import LogisticRegression
from sklearn.svm import SVC
from threadpoolctl import threadpool_limits

root = Path(__file__).resolve().parents[1]
raw = root / "datasets/raw"


def read(name):
    with np.load(raw / (name + ".npz"), allow_pickle=False) as f:
        return dict(f)


def fold(groups):
    return np.array(
        [int(hashlib.sha256(g.encode()).hexdigest(), 16) % 10 for g in groups]
    )


def split(x, groups):
    g = groups.astype(object)
    for i, j in zip(*np.where(np.triu(x @ x.T > 0.94, 1))):
        if g[i] != g[j]:
            g[g == g[j]] = g[i]
    return fold(g)


def metrics(p, y):
    tp = int(sum(p & (y == 1)))
    fp = int(sum(p & (y == 0)))
    fn = int(sum(~p & (y == 1)))
    tn = len(y) - tp - fp - fn
    return dict(
        n=len(y),
        tp=tp,
        fp=fp,
        fn=fn,
        tn=tn,
        precision=round(tp / max(tp + fp, 1), 3),
        recall=round(tp / max(tp + fn, 1), 3),
        f1=round(2 * tp / max(2 * tp + fp + fn, 1), 3),
    )


def choose(x, y, w, v, t, conservative=False):
    best = None
    for gamma in [0, 1, 4]:
        if gamma:
            gram = np.exp(2 * gamma * (x @ x.T - 1))
            cross = np.exp(2 * gamma * (v @ x.T - 1))
        for c in [0.5, 5, 50]:
            if gamma:
                model = SVC(kernel="precomputed", C=c).fit(gram, y, sample_weight=w)
                pred = model.decision_function(cross)
            else:
                model = LogisticRegression(alpha=1 / c, max_iter=500, tol=1e-6).fit(
                    x, y, sample_weight=w
                )
                pred = model.decision_function(v)
            for threshold in (np.unique(pred)[1:] + np.unique(pred)[:-1]) / 2:
                a = metrics(pred >= threshold, t)
                score = (
                    5 * a["tp"] / max(1, 5 * a["tp"] + 4 * a["fp"] + a["fn"])
                    if conservative
                    else a["f1"]
                )
                quality = (score, min(a["precision"], a["recall"]), a["precision"])
                if best is None or quality > best[0]:
                    best = (
                        quality,
                        model,
                        dict(
                            gamma=gamma, C=c, threshold=float(threshold), validation=a
                        ),
                    )
    _, model, details = best
    params = dict(
        b=model.intercept_[0],
        w=model.dual_coef_[0] if details["gamma"] else model.coef_[0],
        support=x[model.support_] if details["gamma"] else np.empty((0, x.shape[1])),
    )
    return details, params


def run(india=False):
    version = "india" if india else "expanded"
    if india:
        data = read("extra_india_dino")
        train_in = np.char.startswith(data["name"], "train/")
        assert not set(data["group"][train_in]) & set(data["group"][~train_in])

    a = read("reviewed_dino")
    ref = read("reviewed")
    assert np.array_equal(a["name"], ref["name"])
    results = {}
    heads = {}
    for k, label in enumerate(
        ["waste_pile", "bin_overflow", "waterlogging", "screen_blockage"]
    ):
        if k == 3:
            d = read("screen_dino")
            x = d["x"]
            y = d["y"][:, 0]
            f = fold(d["group"])
        else:
            keep = a["y"][:, k] >= 0
            x = a["x"][keep]
            y = a["y"][keep, k]
            f = split(ref["x"][keep], a["group"][keep])
        tr = f < 6
        val = (f >= 6) & (f < 8)
        test = f >= 8
        xs = [x[tr]]
        ys = [y[tr]]
        ws = [np.ones(sum(tr))]
        sources = {}
        for key in (
            ["screens"]
            if k == 3
            else ["commons", "bins"] + (["roads"] if k == 2 else [])
        ) + (["india"] if india else []):
            e = read("extra_" + key + "_dino")
            mask = e["y"][:, k] >= 0
            if key == "india":
                mask &= train_in
                mask &= (e["x"] @ e["x"][~train_in].T).max(1) <= 0.94
            if key == "screens":
                assert set(e["group"]) <= set(d["group"][tr])
            if key == "roads":
                mask &= e["y"][:, k] == 1
            mask &= (e["x"] @ x[~tr].T).max(1) <= 0.94
            # Drop identical added images, retaining stable input order.
            idx = np.flatnonzero(mask)
            idx = idx[np.sort(np.unique(e["x"][idx], axis=0, return_index=True)[1])]
            if not len(idx):
                continue
            xs.append(e["x"][idx])
            ys.append(e["y"][idx, k])
            sources[key] = len(idx)
            ws.append(
                np.full(
                    len(idx), min(1.0, (40 if key == "roads" else sum(tr)) / len(idx))
                )
            )
        if india:
            ws[-1] *= 1.5
        X = np.vstack(xs)
        Y = np.concatenate(ys)
        W = np.concatenate(ws)
        W *= W.sum() / (2 * np.bincount(Y, weights=W)[Y])
        info, params = choose(X, Y, W, x[val], y[val], india)
        heads.update({label + "_" + key: item for key, item in params.items()})
        info.update(train=len(Y), added=sources)
        info["test"] = metrics(decide(x[test], heads, label, info), y[test])
        if india:
            prediction = decide(data["x"], heads, label, info)
            truth = data["y"][:, k]
            held = (~train_in) & (truth >= 0)
            info["india_test"] = metrics(prediction[held], truth[held])
            for title in np.unique(data["group"][~train_in]):
                select = data["group"] == title
                if title.endswith(".webm"):
                    z = prediction[select]
                    info.setdefault("india_clips", {})[title] = [
                        int(sum(z)),
                        len(z),
                        bool(np.any(z[:-2] & z[1:-1] & z[2:])),
                    ]
        print(label, info["test"], flush=True)
        results[label] = info
    np.savez_compressed(root / "checkpoints" / (version + ".npz"), **heads)
    for key in ["footage_dino", "extra_fresh_dino"]:
        video = read(key)
        for label, info in results.items():
            clips = info.setdefault("clips", {})
            p = decide(video["x"], heads, label, info)
            for group in np.unique(video["group"]):
                z = p[video["group"] == group]
                clips[group] = [
                    int(sum(z)),
                    len(z),
                    bool(np.any(z[:-2] & z[1:-1] & z[2:])),
                ]
    (root / "evaluation" / (version + ".json")).write_text(
        json.dumps(results, indent=2) + "\n"
    )


if __name__ == "__main__":
    with threadpool_limits(3):
        import sys

        run("--india" in sys.argv)
