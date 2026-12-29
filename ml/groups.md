# Camera waste groups

Run materials.py, more_waste.py and groups.py from ml/scripts with the ML environment. Copy groups.npz from ml/checkpoints to services/api/models. Delete the ignored groups_cache.npz when changing sources. Run camera_check.py against local clips.

The new group weights are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Frozen MobileNetV3 features are transformed into normalized vectors and used to fit a balanced logistic classifier. No images are redistributed.

* [Sandeep Kumar, Waste Classification Data](https://www.kaggle.com/datasets/techsash/waste-classification-data), CC BY-SA 4.0. Sample organic photos using the source train/test split. Organic is a proxy for wet waste.
* [Gary Thung and Mindy Yang, TrashNet](https://github.com/garythung/trashnet), MIT, see TRASHNET-LICENSE.txt. Use the five recyclable classes as dry examples and reserve every fifth image after seeded shuffling.
* [RealWaste](https://archive.ics.uci.edu/dataset/908/realwaste), Single et al., CC BY 4.0. Keep the original hash split. Exclude miscellaneous from fitting.
* [Medical Waste 4.0](https://zenodo.org/records/7643417), Bruno, Martinelli and Moroni, CC BY 4.0. Reuse the existing medical images and object-category holdout. No independent clinical validation.

See evaluation/groups.json for image-level results including abstentions. These are waste-only crops, with potential source and background bias. Medical suggestions require agreement between both heads. Field detection is a separate stage. Large piles spanning three or more matching regions do not receive a definitive dry or wet label. Camera clips are development smoke tests, not an independent estimate of street accuracy. Only submit after reviewing the photo, category and pin.
