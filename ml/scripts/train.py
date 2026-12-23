"""Generate original labelled scenes, train a patch network, evaluate complete detector."""

import sys, json, random, time, subprocess, argparse, hashlib
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance
import numpy as np
import torch
from torch import nn

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root.parent / "services/api"))
import can_model as model

cfg = json.loads((root / "configs/can.json").read_text())
random.seed(cfg["seed"])
torch.manual_seed(cfg["seed"])
torch.set_num_threads(4)
device = "cuda" if torch.cuda.is_available() else "cpu"


def scene(seed, positive, dx=0):
    rng = random.Random(seed)
    gray = rng.randint(75, 190)
    im = Image.new("RGB", (640, 360), (gray, gray + 9, gray + 4))
    d = ImageDraw.Draw(im)
    for i in range(0, 640, 130):
        d.line((i, 0, i - 70, 360), fill="#575e60", width=2)
    for i in range(0, 360, 100):
        d.line((0, i, 640, i), fill="#656a69", width=2)
    for i in range(180):
        x, y = rng.randrange(640), rng.randrange(360)
        d.ellipse(
            (x, y, x + 3, y + 2), fill=rng.choice(["#777976", "#969692", "#51574c"])
        )
    w = rng.randint(27, 72)
    h = int(w * rng.uniform(1.33, 1.94))
    x, y = rng.randint(55, 500) + dx, rng.randint(30, 190)
    color = (rng.randint(152, 244), rng.randint(8, 62), rng.randint(15, 63))
    d.ellipse((x - 5, y + h - 10, x + w + 20, y + h + 8), fill="#484c47")
    box = (x, y, x + w, y + h)
    if positive:
        d.rounded_rectangle(box, radius=w // 5, fill=color)
        for a in (y, y + h - 5):
            d.ellipse(
                (x + 3, a - 3, x + w - 3, a + 5), fill="#d7ded9", outline="#464846"
            )
        d.ellipse((x + w * 0.37, y - 2, x + w * 0.64, y + 2), fill="#424446")
        d.line((x + w * 0.14, y + 8, x + w * 0.14, y + h - 10), fill="#ff8273", width=2)
        d.ellipse(
            (x + w * 0.26, y + h * 0.35, x + w * 0.78, y + h * 0.64), fill="#f3e5cb"
        )
    else:
        rng.choice([d.rectangle, d.ellipse, d.rounded_rectangle])(box, fill=color)
        if seed % 3 == 0:
            d.rectangle((x + 3, y + h * 0.5, x + w - 4, y + h * 0.6), fill="white")
    return ImageEnhance.Brightness(im).enhance(rng.uniform(0.84, 1.1)), [x, y, w, h]


def samples(start, n):
    xs, ys = [], []
    for i in range(start, start + n):
        im, gt = scene(i, i % 2)
        assert min(gt) >= 0 and gt[0] + gt[2] <= 640 and gt[1] + gt[3] <= 360
        for box in model.proposals(im):
            xs.append(model.features(im, box))
            ys.append(float(i % 2 and model.iou(gt, box) >= 0.5))
    return torch.tensor(np.stack(xs), device=device), torch.tensor(ys, device=device)


parser = argparse.ArgumentParser()
parser.add_argument("--resume", action="store_true")
parser.add_argument("--transfer", type=Path)
parser.add_argument("--taco", action="store_true")
args = parser.parse_args()
checkpoint = root / "checkpoints/can.pt"
checkpoint.parent.mkdir(exist_ok=True)
net = nn.Sequential(nn.Linear(576, 48), nn.ReLU(), nn.Linear(48, 1)).to(device)
optimizer = torch.optim.Adam(net.parameters(), lr=0.003)
start = 0
if args.transfer or args.resume:
    state = torch.load(
        args.transfer or checkpoint, map_location=device, weights_only=True
    )
    net.load_state_dict(state["network"])
    if args.resume:
        optimizer.load_state_dict(state["optimizer"])
        start = state["epoch"]
        torch.set_rng_state(state["rng"].cpu())
    else:
        net[-1].reset_parameters()
a = cfg["train"]
b = a + cfg["validation"]
x, y = samples(0, a)
vx, vy = samples(a, cfg["validation"])
if args.taco:
    extra = np.load(root / "datasets/taco.npz", allow_pickle=False)

    def add(base, name):
        return torch.cat([base, torch.tensor(extra[name], device=device)])

    x, y = add(x, "train_x"), add(y, "train_y")
    vx, vy = add(vx, "validation_x"), add(vy, "validation_y")
for epoch in range(start, cfg["epochs"]):
    for idx in torch.randperm(len(x)).split(cfg["batch"]):
        optimizer.zero_grad()
        loss = nn.functional.binary_cross_entropy_with_logits(
            net(x[idx]).flatten(), y[idx]
        )
        loss.backward()
        optimizer.step()
    with torch.no_grad():
        val = float(((net(vx).flatten() > 0) == vy).float().mean())
    print(epoch + 1, round(val, 3), flush=True)
    torch.save(
        dict(
            network=net.state_dict(),
            optimizer=optimizer.state_dict(),
            epoch=epoch + 1,
            rng=torch.get_rng_state(),
        ),
        checkpoint,
    )
net.cpu()
np.savez_compressed(
    model.WEIGHTS,
    w=net[0].weight.detach().numpy().T,
    b=net[0].bias.detach().numpy(),
    v=net[2].weight.detach().numpy().flatten(),
    c=net[2].bias.detach().numpy(),
)
tp = fp = fn = 0
times = []
for i in range(b, b + cfg["test"]):
    im, gt = scene(i, i % 2)
    t = time.perf_counter()
    detections = model.detect(im, cfg["minScore"])
    times.append((time.perf_counter() - t) * 1000)
    hit = int(i % 2 and any(model.iou(d["box"], gt) >= 0.5 for d in detections))
    tp += hit
    fp += len(detections) - hit
    fn += i % 2 - hit
report = dict(
    dataset="Original synthetic pavement scenes only",
    version=cfg["version"],
    sha256=hashlib.sha256(model.WEIGHTS.read_bytes()).hexdigest(),
    device=device,
    tp=tp,
    fp=fp,
    fn=fn,
    precision=tp / max(1, tp + fp),
    recall=tp / max(1, tp + fn),
    p50_ms=float(np.median(times)),
    p95_ms=float(np.percentile(times, 95)),
)
if args.taco:
    with torch.no_grad():
        pred = net(torch.tensor(extra["test_x"])).flatten().sigmoid() >= cfg["minScore"]
    report["taco_patch_accuracy"] = float(
        (pred == torch.tensor(extra["test_y"])).float().mean()
    )
    report["dataset"] = (
        "Generated scenes + approved TACO proposals. Detection metrics use synthetic test scenes only."
    )
print(report)
(root / "evaluation").mkdir(exist_ok=True)
(root / "evaluation/report.json").write_text(json.dumps(report, indent=2))
file = root.parent / "apps/web/public/sky-demo.mp4"
with subprocess.Popen(
    [
        "ffmpeg",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        "640x360",
        "-r",
        "8",
        "-i",
        "-",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        str(file),
    ],
    stdin=subprocess.PIPE,
) as ff:
    for i in range(144):
        im, _ = scene(8151, True, int(22 * np.sin(i / 40)))
        ff.stdin.write(im.tobytes())
if ff.returncode:
    raise RuntimeError("Demo encoding failed")
