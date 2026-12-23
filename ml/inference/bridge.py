"""Operator-local OpenCV RTSP/USB/MP4 reader to a virtual camera. No web listener."""

import argparse, os, queue, threading, time
from pathlib import Path
from urllib.parse import urlsplit

os.environ["OPENCV_LOG_LEVEL"] = "SILENT"
os.environ["OPENCV_FFMPEG_LOGLEVEL"] = "-8"
import cv2
import numpy as np


def frames(mode, stop, file=None):
    if mode == "rtsp":
        src = os.environ.get("SKY_APPROVED_RTSP", "")
        if urlsplit(src).scheme not in ("rtsp", "rtsps") or not urlsplit(src).hostname:
            raise ValueError("Configure the operator-approved RTSP feed")
    elif mode == "usb":
        src = int(os.environ.get("SKY_USB_INDEX", "0"))
    else:
        if (
            not file
            or file.suffix.lower() != ".mp4"
            or not file.is_file()
            or file.stat().st_size > 150000000
        ):
            raise ValueError("Select a local MP4 up to 150 MB")
        src = str(file)
    for attempt in range(4):
        cap = (
            cv2.VideoCapture(src)
            if mode == "usb"
            else cv2.VideoCapture(
                src,
                cv2.CAP_FFMPEG,
                [
                    cv2.CAP_PROP_OPEN_TIMEOUT_MSEC,
                    5000,
                    cv2.CAP_PROP_READ_TIMEOUT_MSEC,
                    5000,
                ],
            )
        )
        try:
            count = 0
            while not stop.is_set() and cap.isOpened():
                ok, im = cap.read()
                if not ok:
                    break
                if im.shape[0] * im.shape[1] > 8294400:
                    raise ValueError("Use footage up to 4K")
                count += 1
                yield cv2.resize(im, (640, 360))
                if mode == "file":
                    stop.wait(1 / max(1, cap.get(cv2.CAP_PROP_FPS)))
            if stop.is_set():
                return
            if mode == "file":
                if count < 1 or count + 1 < cap.get(cv2.CAP_PROP_FRAME_COUNT):
                    raise ValueError("Corrupt or truncated MP4")
                return
        finally:
            cap.release()
        if attempt < 3:
            print("Feed lost. Retrying approved source.", flush=True)
            if stop.wait(2**attempt):
                return
    raise RuntimeError("Camera disconnected after three retries")


def main():
    import pyvirtualcam

    args = argparse.ArgumentParser()
    args.add_argument("mode", choices=["usb", "rtsp", "file"])
    args.add_argument("--file", type=Path)
    opt = args.parse_args()
    q = queue.Queue(maxsize=1)
    stop = threading.Event()

    def put(item):
        try:
            q.get_nowait()
        except queue.Empty:
            pass
        q.put_nowait(item)

    def read():
        try:
            for frame in frames(opt.mode, stop, opt.file):
                put(frame)
            put(None)
        except Exception as exc:
            put(exc)

    thread = threading.Thread(target=read, daemon=True)
    thread.start()
    try:
        with pyvirtualcam.Camera(
            width=640, height=360, fps=12, fmt=pyvirtualcam.PixelFormat.BGR
        ) as out:
            while True:
                try:
                    im = q.get(timeout=10)
                except queue.Empty:
                    raise RuntimeError("Camera timed out") from None
                if im is None:
                    break
                if isinstance(im, Exception):
                    raise im
                out.send(np.ascontiguousarray(im))
                out.sleep_until_next_frame()
    finally:
        stop.set()
        thread.join(6)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        raise SystemExit(
            "Bridge stopped. Check permissions, source and virtual camera driver. "
            + type(exc).__name__
        )
