"""Out-of-domain stress test. One sample/second, three consecutive hits per episode."""

import hashlib
import json

import cv2
from waste_masks import Image, Net, base, encode, load, predict

net = Net()
threshold = load(net)["threshold"]
out = []
for name in ("Street traffic", "Water flowing down a drain"):
    p = base / "datasets/raw" / (name + ".webm")
    video = cv2.VideoCapture(str(p))
    fps = video.get(cv2.CAP_PROP_FPS)
    assert fps > 0
    frames = samples = run = alerts = 0
    while video.grab():
        if frames == round(samples * fps):
            ok, img = video.retrieve()
            assert ok
            x = encode(Image.fromarray(img[:, :, ::-1]))
            hit = float((predict(net, x[None]) >= threshold).float().mean()) >= 0.07
            run = run + 1 if hit else 0
            alerts += int(run == 3)
            samples += 1
        frames += 1
    video.release()
    out.append(
        dict(
            file=p.name,
            sha256=hashlib.sha256(p.read_bytes()).hexdigest(),
            seconds=frames / fps,
            samples=samples,
            episodes=alerts,
            per_minute=alerts * 60 * fps / frames,
        )
    )
print(out)
(base / "evaluation/negatives.json").write_text(json.dumps(out, indent=2))
