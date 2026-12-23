# PS 04 judge route

Open [Nagar Nexus AI](https://nagar-nexus-ai.vercel.app) and choose **Launch demo**. No login or setup is needed. Use sample data only. Keep this tab open for the 90-minute session. Switch roles using the guide bar.

For a quick check, review KN-203 as citizen, assign KN-205 as officer, start KN-201 as worker, then toggle vehicle 2 as admin before assigning it.

1. Move the rainfall slider from dry to heavy rain. Choose **Try keypad**. Turn on Read aloud if the browser supports it.
2. Start the simulated call. Press 2 for English or 1 for Hindi. Press 1 to report, 3 for a drain, 3 for Fazalganj and 1 for the market. Pick six private test digits. Press 1 to confirm. Save the eight-digit reference separately. This is a zone marker.
3. Switch to officer. Open **Command Center → Drone Intelligence**. Run simulation. Enable sound. For the camera demo select the case under Review against, click Start analysis, wait for three matches and stop analysis. Acknowledge the hazard and link the crop only after checking the match. For a manual inspection, choose the new case and enter a note about the drain. Add a staged photograph if desired. Submit for review, approve the observation and inspect mission replay. Pause before switching.
4. Open **Smart Transit**. Choose the market line, vary rainfall and check road access. Review the modeled diversion or disconnected result. Try **Use forecast** when online. Examine Alert Center, test sound, acknowledge an alert and assign it with a team name.
5. In Cases, open the phone report. Verify the landmark manually. Select Under Review then Verified. Use CityGraph and FutureLab, compare the equity and cost plans, then return to Cases and assign a worker. Make sure to use the worker account available in the guide.
6. Switch to worker, start the job and complete it with a different staged photo. The offline queue can be tested here. Return as officer, check the evidence and choose Citizen Verification.
7. Switch to citizen and call again. Choose a language, then 2. Enter the saved reference and PIN. Press 1 to confirm or 2 to dispute. In the officer Command Center, check Citizen Grievances for IVR adoption, confirmation and response time. End guide. A fresh launch creates a different trial.

## Short sanitation walkthrough


1. Change rainfall from 0 to 65 mm. Show how the modeled access changes. Select Launch demo. Use only staged photos.
2. Report a missed pickup. Note the case ID. Choose 2 / officer. Review and verify it.
3. Run CityGraph, trace the report to its drain and junction, then open FutureLab. Set rainfall and budget under Scenario inputs, compare plans and play through alternatives. Choose Equity and inspect deferred jobs. The solver only recommends work.
4. Assign the verified report through Cases. Switch to worker to progress the task and upload a different cleanup photo. Return as officer to review both images. Switch to citizen to confirm resolution. Use Replay as officer to inspect the event trail.
5. End guide. Launching again creates a new session with fresh data.

## Pitch

A missed collection can obstruct drainage and interrupt access. Nagar Nexus lets an officer see that dependency, compare responses within a budget and follow the work back to citizen verification.

**Can the map predict a flood?** It demonstrates dependencies using synthetic thresholds. A field pilot needs surveyed roads, drainage, rainfall and validation against actual closures.

**Why compare plans?** The shortest option can leave severe cases untouched. The table makes cost, travel and service tradeoffs inspectable.

**Who approves the work?** The officer. A model recommendation or photo mismatch never changes a case automatically.

## Spoken pitch with live actions

**0:00–0:30** Move the rain slider. “Imagine you manage sanitation in Kanpur. Waste is collecting beside a market drain. Rain is forecast. Two crews are available. Which job should you send them to first? Watch the coral links as the rainfall changes. These are modelled closures on a demonstration network. The question is how to use limited time before access gets worse.”

**0:30–1:00** Open a staged report. “The resident marks the location and can add a photograph. With permission, Gemini offers an assessment. The resident can still submit when that service is unavailable. An officer checks the report. The same case now becomes an input to city planning.”

**1:00–1:30** Select the case in CityGraph. “Follow this link to a nearby drain and its road junction. A single closure can affect access to several destinations. We compute which junctions split the network if lost and which sites remain reachable. We would need municipal asset records to verify these links in the field.”

**1:30–2:15** Run the benchmark settings in FutureLab. “Here are six options with identical starting conditions. First come, first served spends ₹2,716. Optimizing spends ₹2,532 and covers the same six jobs with the same residual waterlogging score. The nearest-first option costs slightly less but leaves a higher score. Which tradeoff is acceptable? The officer can set a minimum service level for each ward. If resources cannot meet it, the planner says so.”

**2:15–2:45** Open a prepared case with two photos. “The officer approves work. The worker records completion. Reused files are flagged for inspection. The citizen can challenge the result. Replay lets the team examine when the case changed hands.”

**2:45–3:00** “Our next test is a ward pilot with verified drains, road closures and collection logs. We would compare response time, actual travel and unresolved reports across wards before recommending wider use.”

**Why separate routing from selection?** Single-stop returns make each intervention cost independent. Joint routing might reduce travel, so these costs are conservative within the model.

**What happens when the solver times out?** The interface distinguishes an available feasible solution from unknown status. The greedy baselines remain available.

**Can a different photo prove cleanup?** No. Hashes detect exact file reuse only. An officer still checks the scene.
