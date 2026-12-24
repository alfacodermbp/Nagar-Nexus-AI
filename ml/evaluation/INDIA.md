# Indian street and drone evaluation

[Media licenses and labels](../configs/india.json) · [Full results](india.json) · [Earlier experiment](EXPANDED.md)

94 reviewed photographs and nine videos from Wikimedia Commons supplied 235 images and sampled frames. Each source lists its author, license, link and hash. Video samples were resized and JPEG encoded at two-second intervals for up to 36 seconds. Training used five clips including Mumbai streets and drone footage from Mawlangren. Four entire videos and eleven photographs were reserved for evaluation. The Nohkalikai and Mawlangren drone clips show landscapes. They test false alerts and cannot validate detection of small urban objects from altitude.

The four offline DINOv2 classifiers use the prior benchmark split, add Indian training examples at 1.5× weight and select validation F0.5 to favor precision. The previous results informed this choice. The reused test sets are exploratory. Counts below cover the original still benchmark, with the earlier expanded run for comparison.

| Scene | False positives before → after | Misses before → after | Precision | Recall |
|---|---:|---:|---:|---:|
| Garbage pile | 7 → 1 | 8 → 11 | 96.2% | 69.4% |
| Overflowing bin | 4 → 2 | 2 → 3 | 80.0% | 72.7% |
| Waterlogging | 6 → 2 | 5 → 13 | 93.5% | 69.0% |
| Trash screen blockage | 11 → 1 | 32 → 49 | 95.5% | 30.0% |

**Release decision** Keep these classifiers offline. Among the 19 evaluation clips the flood classifier fired on 16 of 18 Trichy flood samples and 6 of 13 Mumbai taxi samples. Heavy rain in Bengaluru was excluded from flood scoring because the street condition was ambiguous. The pile classifier missed two of three held-out Indian pile photos. No confirmed positive Indian bin overflow or blocked drain video was available. Training added normal Indian bins and hard negatives to the existing positive examples. Trash screens are a limited proxy for street drains.

The separate webcam feature sends authorized scene samples to Gemini for human review. Nine live provider checks returned waterlogging for Trichy and a flooded road, garbage for a dump and a littered crossing, blocked drain for a debris-filled channel, overflowing bin for a Commons bin photo, and clear for a closed bin, taxi and cliffs. These are smoke tests, not accuracy estimates. No automatic dispatch is connected.

## Reproduce

Run the [earlier data setup](EXPANDED.md) first. In the ML environment with FFmpeg available, run from the repository root

```sh
python ml/scripts/india.py
python ml/scripts/expand.py india --dino
python ml/scripts/improve.py --india
python ml/inference/field_check.py ml/datasets/raw/india/17.webm --dino --india --samples 6
```

The manifest uses the earlier label order. A value of −1 excludes a sample from that task. Frames and original footage stay local. Clear the feature cache when changing inputs.
