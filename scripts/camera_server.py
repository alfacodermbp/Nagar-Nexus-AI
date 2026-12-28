"""Start a loopback API with the separate local PyTorch environment."""

import os, sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "services/api"))
lib = (
    root
    / "ml/.venv"
    / (
        "Lib/site-packages"
        if os.name == "nt"
        else f"lib/python{sys.version_info.major}.{sys.version_info.minor}/site-packages"
    )
)
sys.path.append(str(lib))
os.environ["NAGAR_LOCAL_CAMERA"] = "1"
import field_camera

if not field_camera.enabled():
    raise SystemExit(
        "Install the two verified weight files as described in ml/evaluation/CAMERA.md"
    )
field_camera.models()
if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=8000)
