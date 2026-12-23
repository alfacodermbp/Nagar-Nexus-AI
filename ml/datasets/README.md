# Data provenance and import

can-v1 was trained exclusively on purpose-made, reproducible procedural images from ml/scripts/train.py. No third-party photographs or real flights were used. The generator emits labelled pavement scenes, with an axis-aligned red beverage can as positive and red shapes as distractors. Seeds 0–799 train, 800–959 validate, 960–1159 test. Seed 8151 is reserved for the recorded demo and never enters training. Each seed identifies one scene. All footage in sky-demo.mp4 is synthetic. The eight decoded frames tested separately are a playback smoke check.

## Real-data gate

[TACO](https://github.com/pedropro/TACO) provides litter annotations. The metadata examined for this project had 715 missing license values, 319 generic CC values and 466 OpenLitterMap ODbL entries. Database permission alone does not establish individual photo rights. TACO's Drink can label also does not specify red cans. No images were imported automatically.

Place a local TACO annotations.json and authorized images under the ignored ml/datasets/raw folder. For each image, review all red drink cans and record a manifest JSON array. Each row requires image (COCO image ID), red_can_ids (list of annotation IDs, empty for reviewed negatives), scene (stable location or mission group), credit, rights (CC0-1.0, CC-BY-4.0 or Written permission), source and sha256. Keep permission records privately. Never commit raw media. Reuse scene labels across neighboring frames and repeated flights over the same site.

Run python ml/scripts/import_taco.py annotations.json manifest.json image_root and review the generated credits.json. The converter checks path containment, dimensions, duplicate files, class mapping, bounding boxes and balanced label presence. A deterministic hash assigns whole scenes to approximately 70/10/20 splits. Only a reviewed dataset with positives and negatives in all splits can be trained. Run python ml/scripts/train.py --transfer ml/checkpoints/can.pt --taco in a separate worktree, update model version, and publish relevant credits before distributing any new artifact. The test patch score excludes proposal misses. Evaluate end-to-end on independent flights before operational use.

[Road damage candidate RDD2022](https://figshare.com/articles/dataset/21431547) is separate from this detector. No road, smoke, fire, flooding, overflowing-bin or blockage classifier is enabled.
