"""Aerial region trial. Never used to make dispatch decisions."""

import cv2, json, time, torch, numpy as np
from torch import nn
from sklearn.metrics import average_precision_score
from waste_masks import dataset, Net, predict, metrics, base


def regions(m, s):
    n, labels, stats, _ = cv2.connectedComponentsWithStats(m.astype("uint8"))
    return [
        (s[labels == i].mean(), (x, y, x + w, y + h))
        for i, (x, y, w, h, area) in enumerate(stats[1:], 1)
        if area >= 16
    ]


def iou(a, b):
    x, y, r, d = a
    u, v, t, e = b
    area = max(0, min(r, t) - max(x, u)) * max(0, min(d, e) - max(y, v))
    return area / ((r - x) * (d - y) + (t - u) * (e - v) - area)


def evaluate(p, y, threshold):
    hits = []
    gt = fp = neg = 0
    for s, b in zip(p[:, 0].numpy(), y[:, 0].numpy()):
        actual = regions(b, b)
        pred = regions(s >= threshold, s)
        gt += len(actual)
        neg += int(not b.any())
        fp += int(not b.any() and bool(pred))
        for score, box in sorted(pred, reverse=True):
            best = max(
                ((iou(box, a), i) for i, (_, a) in enumerate(actual)), default=(0, -1)
            )
            if best[0] >= 0.5:
                actual.pop(best[1])
            hits.append((float(score), best[0] >= 0.5))
    h = np.asarray([h for _, h in sorted(hits, key=lambda z: -z[0])])
    tp = h.sum()
    precision = tp / max(1, len(h))
    recall = tp / max(1, gt)
    return dict(
        truth=gt,
        detections=len(h),
        precision=float(precision),
        recall=float(recall),
        f1=float(2 * tp / max(1, len(h) + gt)),
        component_AP50=float(
            ((np.cumsum(h) / np.arange(1, len(h) + 1)) * h).sum() / max(1, gt)
        ),
        false_tiles=fp,
        negative_tiles=neg,
    )


torch.manual_seed(517)
((x, y), (v, w), (a, b)), groups = dataset(128, 0)
device = "cuda" if torch.cuda.is_available() else "cpu"
net = Net().to(device)
opt = torch.optim.AdamW(net.parameters(), lr=0.002)
best = -1
for epoch in range(12):
    net.train()
    for ids in torch.randperm(len(x)).split(24):
        u, z = x[ids].to(device), y[ids].to(device)
        size = [96, 128, 144][int(torch.randint(3, (1,)))]
        u = nn.functional.interpolate(u, size, mode="bilinear")
        z = nn.functional.interpolate(z, size)
        if torch.rand(1) < 0.5:
            u, z = u.flip(-1), z.flip(-1)
        r = int(torch.randint(4, (1,)))
        u, z = u.rot90(r, (-2, -1)), z.rot90(r, (-2, -1))
        logits = net(
            u * (0.75 + 0.45 * torch.rand(len(ids), 1, 1, 1, device=device))
            + 0.08 * torch.randn_like(u)
        )
        p = logits.sigmoid()
        loss = (
            nn.functional.binary_cross_entropy_with_logits(
                logits, z, pos_weight=torch.tensor(3.0, device=device)
            )
            + 1
            - (2 * (p * z).sum() + 1) / (p.sum() + z.sum() + 1)
        )
        opt.zero_grad()
        loss.backward()
        opt.step()
    pred = predict(net, v.to(device)).cpu()
    m = max((metrics(pred, w, i / 10) for i in range(2, 9)), key=lambda d: d["f1"])
    print(epoch, m["f1"], flush=True)
    if m["f1"] > best:
        best = m["f1"]
        threshold = m["threshold"]
        weights = {k: t.detach().cpu().clone() for k, t in net.state_dict().items()}
net.cpu().load_state_dict(weights)
torch.save(
    dict(weights=weights, threshold=threshold), base / "datasets/raw/region_trial.pt"
)
p = predict(net, a)
t = time.perf_counter()
for i in range(50):
    predict(net, a[i % len(a) : i % len(a) + 1])
out = dict(
    device=device,
    cpu_ms=(time.perf_counter() - t) * 20,
    validation_f1=best,
    pixels=metrics(p, b, threshold),
    regions=evaluate(p, b, threshold),
    pixel_ap=float(average_precision_score(b.flatten(), p.flatten())),
    samples=[len(x), len(v), len(a)],
    groups=groups,
)
(base / "evaluation/region_trial.json").write_text(json.dumps(out, indent=2))
print(out["regions"])
