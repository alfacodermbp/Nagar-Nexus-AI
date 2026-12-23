# NEXUS SKY · experimental red can detector

The compact model and detector run on sampled JPEGs in FastAPI. The browser decodes authorized media and draws the returned boxes, IDs, scores and capture time. Heavy development packages stay outside Vercel. The checkpoint is intended for the demonstration. It is unsuitable for unsupervised routing, enforcement, emergencies or measuring street cleanliness.

## Repeat training

From the project root with Python 3.12 and FFmpeg on PATH, create an isolated environment and run these commands.

~~~powershell
python -m venv ml/.venv
ml/.venv/Scripts/python -m pip install -r ml/requirements.txt
ml/.venv/Scripts/python ml/scripts/train.py
ml/.venv/Scripts/python ml/inference/check.py
~~~

Use a compatible CUDA build of PyTorch when available. Training chooses cuda if torch.cuda.is_available() succeeds and CPU otherwise. The recorded run used torch 2.16.0+cpu on a laptop reporting an RTX 4050 with 6141 MiB VRAM. The small network fits CPU memory easily. No CUDA performance is claimed. Settings are in configs/can.json. The generator augments geometry, illumination, background texture, contrast and distractors. The classifier uses 12 × 16 RGB patches, 48 ReLU hidden units and a logistic output. Confidence is an uncalibrated model score. The exported detector includes a red-region proposal heuristic, so objects with a different color or orientation may be missed.

See [provenance](datasets/README.md), [checkpoint handling](checkpoints/README.md) and [measured evaluation](evaluation/report.json). Evaluate independently collected, licensed flight footage before extending the model. No public aerial training set was supplied with sufficient source permissions, annotations and camera metadata for this task.
