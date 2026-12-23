"""Offline smoke test of local video and invalid inputs. No actual camera required."""
import tempfile,threading,os,sys
from pathlib import Path
from unittest.mock import patch
from PIL import Image
from bridge import frames
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/"services/api"))
import can_model
stop=threading.Event()
with tempfile.TemporaryDirectory() as d:
    bad=Path(d)/"invalid.mp4"
    bad.write_bytes(b"not-a-video")
    for mode,file in [("file",bad),("file",bad.with_suffix(".txt")),("rtsp",None)]:
        with patch.dict(os.environ,SKY_APPROVED_RTSP=""):
            try:next(frames(mode,stop,file))
            except ValueError:pass
            else:raise AssertionError("Invalid input accepted")
with patch("bridge.cv2.VideoCapture") as capture,patch.object(stop,"wait",return_value=False):
    capture.return_value.isOpened.return_value=False
    try:next(frames("usb",stop))
    except RuntimeError:pass
    else:raise AssertionError("Disconnected source accepted")
    assert capture.call_count==capture.return_value.release.call_count==4
video=frames("file",stop,root/"apps/web/public/sky-demo.mp4")
hits=0
for frame in video:
    hits+=bool(can_model.detect(Image.fromarray(frame[:,:,::-1])))
    if hits==8:
        stop.set()
assert hits==8
print("Eight detected frames, corrupt media, missing RTSP, disconnected USB and cleanup passed")
