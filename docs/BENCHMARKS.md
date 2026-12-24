# Measured comparison

Run `python -m pytest tests/test_api.py -k lab_scope -s` with a new temporary database. Seeded Kanpur grid, rain 55 mm, obstruction 45%, waste 60%, ₹3,000, two crews and trucks, 120 minutes. Cost and risk are model outputs.

|Strategy|Jobs|₹|km|Waterlogging /100|Utility|
|---|---:|---:|---:|---:|---:|
|No action|0|0|0|54|0|
|FIFO|6|2716|48.52|45|1195|
|Nearest|6|2516|40.56|47|1077|
|Priority|6|2799|51.86|46|1155|
|Optimized|6|2532|41.20|45|1285|
|Equity|6|2532|41.20|45|1285|

Optimized saved ₹184 and 7.32 km against FIFO for equal modeled risk. Nearest was ₹16 cheaper with higher residual risk. Ward floors did not change this solution. One synthetic run does not estimate real savings.

Chrome local navigation measured 213.9 ms before and 152 ms after the redesign in individual runs. Cache and machine load varied. These are observations, not a performance guarantee.

Final local run: nine API tests passed in 7.23 seconds, one Chrome workflow passed in 28.2 seconds. Four backend dependency deprecation warnings. Visual checks covered 390, 768, 1280 and 1440 px layouts.

## Local concurrent smoke check

`python scripts/loadcheck.py` ran 120 mixed dashboard, scenario and street routing requests through eight concurrent threads using a fresh local SQLite dataset. Zero failures, 57.3 requests/s, median 134.7 ms, p95 591.6 ms. No network, TLS, Supabase traffic or external provider latency in this check. Perform separate authorized staging load tests before choosing production capacity.


## PS 04 local calculation sample

On the development Windows machine, 100 one-call timeit runs at synthetic timestamp 1740000000 measured the four-bus board at 0.73 ms median and 1.37 ms p95. One match on the first trip took 0.086 ms median and 0.159 ms p95. These exclude HTTP, authentication, rendering and database time. Reproduce with transit.board(None, 1740000000) and transit.match on the first trip and bus returned by transit.synthetic for that timestamp. With rain 0 and closed edge 21–22 on route 04, the fallback via grid row 14–20 adds 11.1 modeled minutes. There is no calibration against observed Kanpur bus speeds.


## Sky can-v1 evaluation

[Machine-readable run](../ml/evaluation/report.json) and [training procedure](../ml/README.md). Twenty-two CPU training epochs used 800 generated scenes, 160 validation scenes and 200 held-out generated scenes. At score 0.85 and IoU 0.5 the synthetic test recorded 100 true positives, zero false positives and zero missed targets. Median detector runtime was 2.40 ms and p95 was 3.43 ms on the development laptop. These are warm, local 640 × 360 detector measurements. They exclude upload and database latency.

All examples share a procedural generator with a narrow color and shape distribution. The perfect synthetic result does not estimate real-world performance or hazard prevalence. No physical flight, emergency detection or real-world accuracy claim is made. OpenCV decoded the first eight frames of the generated recording with a detection in each. The automated browser scenario checks Web Audio oscillator starts, not physical speaker output.


## Webcam latency isolation

The native browser video plays independently of the HTTP analysis loop. A transparent canvas overlays recent sampled detections. There is at most one inference request in progress and no accumulating frame queue. On a 30 fps virtual webcam fed by the licensed Flood on the street clip, Chrome recorded 30.3 preview fps during a 3.6-second test with 1.6 seconds of artificial latency per API request. Two requests finished during that interval. These are separate measurements. Camera hardware, bandwidth and server load can change both. Set SKY_TEST_CAMERA to an absolute path to a 30 fps Y4M file to repeat the Playwright test.

The [field report](../ml/evaluation/FIELD.md) documents real-data training and failure cases. These scene classifiers remain offline.
