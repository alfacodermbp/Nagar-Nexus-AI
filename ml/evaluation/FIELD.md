# Real-image experiments · release withheld

See the [expanded training and footage comparison](EXPANDED.md) for the latest run.

Two frozen encoders were tested. Each feeds four separately trained binary logistic heads. These are offline scene classifiers. They do not localize individual objects. Neither version is connected to live alerts.

| DINOv2 small | Train / validation / test | Precision | Recall | False positives / misses |
|---|---:|---:|---:|---:|
| Waste piles in aerial tiles | 482 / 170 / 133 | 82.4% | 77.8% | 6 / 8 |
| Overflowing bin | 70 / 24 / 25 | 80.0% | 72.7% | 2 / 3 |
| Blocked trash screen | 616 / 280 / 140 | 86.1% | 44.3% | 5 / 39 |
| Waterlogged access | 125 / 79 / 81 | 83.3% | 83.3% | 7 / 7 |

[MobileNetV3 results](field.json) · [DINOv2 results](field_dino.json) · [Video attribution and checksums](footage.json)

The dataset contains 2,106 stills across tasks. Some bin negatives also serve as dry street examples. Site, source image or filename blocks keep related frames together. MobileNet cosine similarity above 0.94 merges additional near duplicates. Where real scene identifiers were unavailable, these groups can miss overlaps. Thresholds maximize validation F1 over six candidate values. Both encoders were compared using the same still splits. The held-out results inform selection and need fresh independent verification before any deployment.

## Video check

FFmpeg decoded up to ten seconds of each of ten real Wikimedia Commons clips at two samples per second, yielding 175 frames. In each report the three entries per clip give the number above threshold, total samples and whether three consecutive positives occurred. These are diagnostic outputs. No frame-level accuracy claim is possible without annotated video ground truth.

DINOv2 flagged all 20 samples in Garbage for piles, but also flagged seven samples of an overflowing water drain for piles. It flagged all 20 samples of water flowing into a functioning drain as waterlogged access. On stills it missed 39 of 70 blocked screens. No confirmed positive video of a bin overflowing or a blocked street grate was available. Collect footage with explicit labels for those conditions, adjacent dry or clear controls, night and monsoon scenes and consent for reuse. Require a new site-disjoint evaluation before enabling notifications. All current heads are research-only.

## Reproduction and rights

Install ml/requirements.txt and ml/field-requirements.txt in the isolated ML environment. Use the project root and FFmpeg. Store all downloads under the ignored ml/datasets/raw directory and use a fresh cache when inputs change.

- [Patrick Kalonde, Multi-Class Waste Mapping Dataset](https://zenodo.org/records/18301651), CC BY 4.0. Save tiled_data.zip as waste.zip. Binary mask coverage ≥7% defines a positive tile. Exclude ambiguous coverage and mostly transparent tiles. The scale is specific to that imagery.
- [Akhila-9849, Garbage Bin Overflow Images](https://huggingface.co/datasets/Akhila-9849/Garbage_Bin_overflow_images), credited to Mariswary Deepak, CC BY 4.0 per dataset card. Put the first 185 numbered JPEGs under binextra. The script uses only the review lists. Images were visually screened and weakly labeled for visible waste reaching beyond the rim. The publisher's title alone was unreliable.
- [Gautam Singha, FloodDET v3](https://doi.org/10.17632/px48m7vwvf.3), CC BY 4.0. Save FloodDET.zip as flood.zip. The downloaded archive contained 300 JPEGs and no COCO JSON. Manually reviewed positives show submerged access or road activity. Rivers and other open water provide challenging negatives. Review labels are provisional.
- [Vandaele et al., trash screen CCTV dataset](https://researchdata.reading.ac.uk/498/), CC BY 4.0. Run python ml/scripts/reading.py for the CRC-checked subset. It takes up to 14 frames per class per eligible camera with a bounded archive read. This run used 37 cameras. UK channel screens differ from street drains in Kanpur.
- Save the original video files listed in footage.json using the listed names. The sources are CC BY or CC BY-SA on Commons. They were decoded locally for evaluation only. No raw images or videos are included in the checkpoint release. Verify downstream redistribution permissions separately.
- Download [MobileNetV3 Small](https://download.pytorch.org/models/mobilenet_v3_small-047dcff4.pth) as mobile.pth and [DINOv2 small](https://huggingface.co/timm/vit_small_patch14_dinov2.lvd142m) model.safetensors as dino.safetensors. The script checks their hashes.

Run python ml/scripts/field.py and then python ml/scripts/field.py --dino. The exported NPZ files contain linear heads over normalized encoder embeddings, paired with thresholds from the corresponding JSON reports. Input preprocessing is identical for both encoders. Image-level screening is not sufficient evidence to attach a location or dispatch a crew.


## Local inference

Use an authorized clip with the offline heads. For example, run `python ml/inference/field_check.py "ml/datasets/raw/Garbage.webm" --dino --samples 8`. The tool decodes up to two frames per second and prints uncalibrated scene scores. It never creates complaints, stores frames or contacts a hosted API. Drop --dino to compare the smaller MobileNet model.
