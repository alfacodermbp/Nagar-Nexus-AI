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
