"""Clip smoke tests, not frame-level ground truth."""

from pathlib import Path
import cv2, sys, json, time
from collections import Counter
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "services/api"))
from field_camera import infer, raw, runtime

runtime()
results = []
for name in [
    "Garbage",
    "Illegal Dumping Stringer Reel",
    "Street traffic",
    "Water flowing down a drain",
    "Flood on the street",
    "Truck lifts trash bin",
]:
    cap = cv2.VideoCapture(str(raw / (name + ".webm")))
    rate = cap.get(cv2.CAP_PROP_FPS)
    assert rate > 0
    i = n = run = drafts = 0
    labels = Counter()
    materials = Counter()
    latency = 0
    while n < 60 and cap.grab():
        if i == round(n * rate):
            ok, frame = cap.retrieve()
            assert ok
            im = Image.fromarray(frame[:, :, ::-1])
            im.thumbnail((960, 540))
            t = time.perf_counter()
            result = infer(im)
            latency += time.perf_counter() - t
            labels.update(o["label"] for o in result["objects"])
            if result["issue"] == "Garbage pile":
                assert not any(o["label"] == "Waste" for o in result["objects"])
                labels["Waste scene"] += 1
                run += 1
                materials[result["material"]] += 1
            else:
                run = 0
            drafts += int(run == 2)
            n += 1
        i += 1
    cap.release()
    row = dict(
        clip=name,
        samples=n,
        objects=labels,
        materials=materials,
        episodes=drafts,
        mean_ms=round(latency * 1000 / n, 1),
    )
    results.append(row)
    print(row, flush=True)
(raw.parents[1] / "evaluation/camera_clips.json").write_text(
    json.dumps(results, indent=2)
)
