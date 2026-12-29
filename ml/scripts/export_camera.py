"""Freeze the trained feature net and SSD so Python serving needs only CPU ONNX Runtime."""

import sys, shutil
from pathlib import Path
import torch

root = Path(__file__).resolve().parents[2]
out = root / "services/api/models"
out.mkdir(exist_ok=True)
sys.path.insert(0, str(out.parent))
from field_camera import models
from torchvision.models.detection.image_list import ImageList

det, mobile, *_ = models()


class Context(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.net = det
        x = torch.zeros(1, 3, 320, 320)
        with torch.no_grad():
            features = list(det.backbone(x).values())
            self.register_buffer(
                "anchors", det.anchor_generator(ImageList(x, [(320, 320)]), features)[0]
            )

    def forward(self, x):
        y = self.net.head(list(self.net.backbone(x).values()))
        boxes = self.net.box_coder.decode_single(y["bbox_regression"][0], self.anchors)
        return boxes.clamp(0, 320) / 320, y["cls_logits"][0].softmax(-1)[
            :, [1, 2, 3, 4, 6, 8, 44, 47]
        ]


with torch.no_grad():
    for name, net, size in [
        ("context", Context().eval(), 320),
        ("features", mobile.eval(), 224),
    ]:
        torch.onnx.export(
            net,
            torch.zeros(1, 3, size, size),
            out / (name + ".onnx"),
            input_names=["input"],
            dynamic_axes={"input": {0: "batch"}} if size == 224 else None,
            opset_version=17,
            dynamo=False,
        )
for f in ["materials.npz", "litter_gate.npz"]:
    shutil.copyfile(root / "ml/checkpoints" / f, out / f)
