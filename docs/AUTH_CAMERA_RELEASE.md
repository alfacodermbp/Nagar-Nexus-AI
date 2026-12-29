# PS04 release candidate

The public gateway offers four account types. Citizen registration uses Supabase. A privileged role requires an administrator assignment in PostgreSQL. Browser session storage is tab-scoped. The server validates the bearer and reads the current role for access checks. Hosted servers refuse guide scopes and demo sessions. No changes to production data or permissions are required.

## Evidence workflow

1. Choose the citizen camera or open Drone Intelligence as authorized staff. Confirm permission to inspect the source and capture evidence. Python runs on the application server. Sampled frames leave the browser. Gemini scene analysis is optional.
2. The first persistent waste scene creates a draft. A change in scene can create a separate draft. Additional views of the same scene must differ from earlier thumbnails and meet a sharpness threshold. A static scene may produce just one image. The app does not clone images to fill a quota.
3. Check crops for bystanders. Detected people and vehicles are masked where recognized. This cannot guarantee anonymization. Live drafts remain in the browser until submitted, discarded or cleared. Opening a report stops the stream. Remove photos, attach replacements, edit the text and confirm the pin.
4. Submit manually or choose the eight-second timed submission after confirming a pin and at least three photos. Cancel before the timer fires to stop submission. The capture timestamp supplies a stable retry key scoped to the reporter. Existing-case attachment sends the primary reviewed photo. New reports accept up to four photos.
5. The server handles ward lookup, duplicate checks, private storage, event history and case assignment. Nonduplicate camera reports generate an officer alert. Sound depends on browser permission and enabled controls. Review before dispatch.

## Model evaluation

[Patrick Kalonde’s aerial survey](https://zenodo.org/records/18301651), CC BY 4.0, provided the imagery and masks. Run ml/scripts/region_trial.py after preparing waste.zip. The RTX 4050 was visible to the driver but CUDA was unavailable to PyTorch. A new CPU segmentation trial used 12 epochs, class weighting, rotation, flipping, brightness/noise augmentation and multiple resolutions. It used an east-west source split with a 60 m spatial guard, 630 training, 180 validation and 180 test tiles. The same survey was used in prior research. A new split is not an independent external test.

| Binary waste metric | Result |
| --- | ---: |
| Pixel precision / recall / F1 | 50.2% / 75.1% / 60.2% |
| Pixel AP | 69.7% |
| Region precision / recall / F1 | 21.5% / 32.4% / 25.9% |
| Single-class component AP at IoU 0.50 | 22.8% |
| False positive empty tiles | 36 / 114 (31.6%) |
| CPU forward pass | 3.32 ms |

Region scoring uses connected components of at least 16 pixels, bounding rectangle IoU and one-to-one matching. This is not COCO mAP. A proposed release gate requires at least 85% precision, 65% recall and at most 5% false positive empty scenes per class, followed by external testing. The candidate failed and is excluded. [Raw trial results](../ml/evaluation/region_trial.json).

The existing camera scene classifier flags possible garbage accumulations for review. [Six development clips](../ml/evaluation/camera_clips.json) yielded 18/18 flagged samples from Garbage, 36/60 from the dumping reel, and 0/32 from four controls. CPU inference averaged about 105–107 ms on the waste clips. These sparse observations are not object detection recall. Scene scores are not calibrated probabilities. Context boxes for people, vehicles, bottles or cups do not establish litter. The staged red-can detector cannot establish disposal either.

No newly validated individual-litter classes. [TACO](https://github.com/pedropro/TACO) metadata examined here lacked per-image license assignments. The [bin collection](https://huggingface.co/datasets/Akhila-9849/Garbage_Bin_overflow_images) carries CC BY 4.0 but supplies no localization annotations in the inspected file list. No invented boxes or unverified training rights. External street and drone validation, physical-device testing and real staging identities are outstanding.

## Verification

Use the local fixture build only for isolated browser regressions. The gateway suite requires a separate normal build without NAGAR_E2E, a loopback API and placeholder Supabase settings. Set NAGAR_GATE=1 and run Playwright on gateway.spec.ts. It intercepts identity calls with fixtures. The PostgreSQL adapter uses disposable PostGIS, real migrations and simulated Auth and Storage HTTP. Run node adapter.mjs and npm test from tests/postgres. Never run these tests against city records. Keep production promotion manual.
