# Expanded field evaluation

[Metrics and clip responses](expanded.json) · [Earlier benchmark](FIELD.md)

**Decision: keep all four candidates offline.** Across 291 sampled frames from 15 real clips, the new classifiers produced persistent false positives. No production thresholds or alerts were changed.

| Scene | Additional training inputs | Baseline F1 | New F1 | Test precision | Test recall |
|---|---:|---:|---:|---:|---:|
| Waste pile | 308 | 80.0% | 78.9% | 80.0% | 77.8% |
| Bin overflow | 243 | 76.2% | 75.0% | 69.2% | 81.8% |
| Waterlogging | 1,818 | 83.3% | 87.1% | 86.0% | 88.1% |
| Screen blockage | 3,290 | 58.5% | 63.9% | 77.6% | 54.3% |

Counts overlap across tasks. The pile and overflow heads fired on 19 and 18 of 24 samples respectively from a waste compactor operating within its container. The flood head recognized all 48 samples from Hereford Street and Zhengzhou but flagged 16 of 20 dry garbage truck frames. Blockage triggered for three consecutive samples in 13 clips, including the compactor. More local full-frame footage with normal collection operations, dry roads, open drains and confirmed incidents is needed before deployment.

Four separate scene classifiers share the frozen DINOv2 small encoder. The earlier training, validation and test assignments remain fixed. Added material enters training only. Added embeddings with cosine similarity above 0.94 to any validation or test embedding for that task are excluded. This cannot guarantee complete scene independence. Each source is capped in effective weight, with a lower cap for car crops. Training classes receive equal total weight. Logistic regression and RBF SVM candidates use validation F1 for model and threshold selection. The earlier test sets are reused for comparison, so these results are exploratory.

## Sources and limitations

- [Vandaele et al., University of Reading](https://researchdata.reading.ac.uk/498/), CC BY 4.0. Extra clear and blocked examples from 22 training cameras. The script checks ZIP member CRCs. These are fixed trash screens, a limited proxy for street drains.
- [Nicla Notarangelo, flooded cars](https://zenodo.org/records/14833532), CC BY 4.0. Only levels 2 through 4 on the author's training list contribute flood positives. Vehicle crops provide weak supervision for street flooding.
- [Wikimedia Commons credits, licenses, hashes and review labels](../configs/commons_labels.json). The 181 thumbnails include dumping, full and ordinary bins, dry roads and grates. [Additional review labels](../configs/extra_bins.json) cover 149 images from [Akhila-9849, credited to Mariswary Deepak](https://huggingface.co/datasets/Akhila-9849/Garbage_Bin_overflow_images), CC BY 4.0 per dataset card. Labels in order cover piles, overflow, waterlogging and blocked screens. Values 1, 0 and −1 mean present, absent and excluded. Review labels are provisional. Images are resized locally for feature extraction.
- [Earlier videos](footage.json) and [five new videos](extra_footage.json) were reserved for evaluation. The three clip values give positive frames, sampled frames and whether three consecutive samples fired at 2 fps. These are short excerpts, without dense frame labels. The East-West Road excerpt shows road damage and has ambiguous water coverage. No verified new positive video of a blocked trash screen or overflowing street bin was available.

## Reproduce locally

Follow [baseline setup](FIELD.md) with the ML environment, FFmpeg and updated field requirements. Save the five additional videos in ml/datasets/raw/fresh under the manifest filenames. Use a clean cache when changing any input or preprocessing. From the repository root run

```powershell
python ml/scripts/reading.py --expand
python ml/scripts/commons.py
foreach ($source in 'commons','bins','roads','screens','fresh') {
  python ml/scripts/expand.py $source --dino
}
python ml/scripts/improve.py
python ml/inference/field_check.py "ml/datasets/raw/Garbage.webm" --dino --expanded --samples 8
```

The reader returns thresholded decisions for offline review only. Raw imagery stays local. Do not infer locations or dispatch crews from these whole-frame outputs.
