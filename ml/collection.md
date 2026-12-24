# Nagar Nexus field collection

Start with 50 distinct scenes per issue and 200 normal scenes. A useful later target is 500 or more varied examples per issue and roughly as many normal scenes as positive scenes combined. These are collection targets, not guaranteed accuracy. Prioritize drains and bins. Include the difficult scenes where the current camera is wrong.

| Folder | Include | Collect similar controls under normal |
|---|---|---|
| garbage_pile | Visible clusters of discarded rubbish outside a container | Rubble used for construction, stacked materials, collection trucks |
| overflowing_bin | Waste protruding above or spilling over the rim | Empty, closed and partly filled bins |
| blocked_drain | Visible obstruction across a drain inlet, grate or channel | Open drains with free flow, clear grates, litter beside a drain |
| waterlogging | Standing water visibly covering a street, lane or footpath | Wet roads after rain, reflections, rivers, canals |
| normal | None of these issues visible | Capture the same locations after cleanup if possible |
| uncertain | Unclear evidence or a disputed label | Keep these out of training until reviewed |

Use JPG or PNG photos and short MP4 clips (10–30 seconds, preferably 720p or better). Include Kanpur or similar Indian streets, ground and authorized drone views, varied distance, light, traffic and weather. For webcam testing, include photos displayed on a phone or monitor with realistic glare. Avoid near-duplicate bursts. Keep a separate test set of new locations and capture days, about 20% of the collection. Keep all frames from one clip, nearby shots and before/after pairs together.

Use your own footage or sources with permission for ML training and evaluation. Include author, source URL when applicable and license or consent records. Blur faces and number plates and remove GPS metadata before sharing. Avoid filming people in distress. Do not enter floodwater or approach drains for a close-up.

Record one row per file in manifest.csv. Use a non-identifying site code and a shared group ID for related files. List multiple labels with a vertical bar. Store each file once. For multi-issue video, add timestamps in notes. Optional COCO JSON with bounding boxes or polygons helps with localization. Existing YOLO datasets are fine with their class map and label files. No annotation software is required for folder labels.

Zip the folders, manifest and permissions together. Keep raw data outside Git. Training the offline models does not change the hosted Gemini scanner automatically.
