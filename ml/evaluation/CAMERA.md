# Camera evidence

From the website, launch the demo, open Judge evidence and choose Check aerial evidence. Select Webcam, Local MP4 or the virtual drone camera. Python · Waste detection runs on the server using CPU ONNX Runtime and the bundled weights. No local installation or Gemini key is required. Camera access requires HTTPS or localhost. Only use authorized footage. Sampled frames leave the browser for inference. Detection runs while this view is open.

For local development run the normal API or scripts/start_camera.ps1 with the frontend built for localhost. The separate PyTorch environment is required only for training or re-export. From repo root run ml/scripts/export_camera.py with the ML Python and ONNX installed after changing checkpoints. Commit the four files in services/api/models together. The context export selects eight COCO labels. NMS, crop selection, the litter gate and material abstention run in Python.

Launch demo → Officer → Command Center → Drone Intelligence. Select Webcam, Local MP4, Drone virtual camera or demo replay. Choose Python · Waste detection and start. One request at a time, 850 ms between completed requests, plus network and inference time. A three-sample waste candidate creates a temporary draft. Up to five recent crops remain until leaving the camera. Enable auto-download before starting to request JPEG downloads, subject to browser settings. Allow 30 seconds between captures. Inspect for private information even after masking. Correct material if needed, choose the matching active case, send for officer review and link or dismiss. A draft is usable for 30 minutes. No person recognition, attribution of dumping, flight control or automatic dispatch.

Cloud scene mode sends authorized samples to Gemini. It requests object regions and material labels. It uses four automatic samples plus manual scans subject to quota. Its responses were mocked in browser regression tests. The red-can demo retains the original narrow model and case review. Treat local object boxes as context and local waste regions as coarse crops.

## Training inputs

Place these files in ml/datasets/raw. The exporter verifies TorchVision weight hashes. Use the ML environment with PyTorch, TorchVision, NumPy, Pillow, scikit-learn and OpenCV.

- [RealWaste](https://archive.ics.uci.edu/dataset/908/realwaste), DOI 10.24432/C5SS4G, CC BY 4.0. Save realwaste.zip. 4,752 unique images from 4,753. SHA-256 split by file content, not independent landfill sites.
- Bruno, Martinelli and Moroni, [Medical Waste 4.0](https://zenodo.org/records/7643417), CC BY 4.0. Save as medical.zip. 1,415 RGB images. Exclude stereo pairs. Hold out single surgery gloves, single shoe covers and caps. All medical examples come from one controlled dataset. Background and device differences may dominate. A possible medical label cannot confirm contamination or identify sharps reliably.
- [MobileNetV3 Small](https://download.pytorch.org/models/mobilenet_v3_small-047dcff4.pth) as mobile.pth and [COCO SSDLite](https://download.pytorch.org/models/ssdlite320_mobilenet_v3_large_coco-a79551df.pth) under its original name. Review pretrained model and training data terms before redistribution.
- Existing [India](../configs/india.json), [Commons](../configs/commons_labels.json), bin and [field](FIELD.md) training inputs. Run ml/scripts/field.py to create reviewed.npz before training the gate. Reuse the same source caches. Run ml/scripts/materials.py, litter_gate.py and camera_check.py in that order from the repository. Remove stale derived feature caches before changing data.

## Evidence

[Material classification](materials.json) uses a frozen MobileNetV3 and a fitted logistic head. 88.2% top-one on 1,265 curated samples with no abstention. At runtime a score below 0.75 returns Uncertain. [Pile gate](litter_gate.json) found one of three positive Indian holdout frames and rejected 72 negatives in the single-view test. The camera checks five overlapping regions and suppresses regions dominated by recognized objects. The small evaluation cannot establish field readiness.

[Clip checks](camera_clips.json) use one sample per second, up to 60 per clip, with three consecutive hits counted as an episode. See [Garbage](https://commons.wikimedia.org/wiki/File:Garbage.webm) and [Illegal Dumping Stringer Reel](https://commons.wikimedia.org/wiki/File:Illegal_Dumping_Stringer_Reel.webm). Clip names are not frame annotations. The clips informed development. 49 of 52 waste-positive samples had uncertain material. No independent incident-level accuracy estimate. Run scripts/check_local_camera.py with the API Python after building the frontend for an isolated Chrome virtual camera and review test.
