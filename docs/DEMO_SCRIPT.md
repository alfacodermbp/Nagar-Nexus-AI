# Three minutes in Kanpur

[Open Nagar Nexus AI](https://nagar-nexus-ai.vercel.app/) · [Screenshot gallery](screenshots/README.md) · [Recording checklist](FINAL_SUBMISSION.md)

No login is required. Choose a portal to start a temporary workspace with sample data. Use the role buttons across the top to keep your case as you switch roles. Stay in the same tab. **Back to home** ends the session.

## 0:00–0:30 · Show the problem

On the homepage, choose **Explore the storm simulation** and then **Test an 85 mm storm**. Switch between **Before cleanup** and **After cleanup**. Point out how many roads close and whether the depot can still reach both hospitals.

[![85 mm storm comparison](screenshots/storm85.png)](screenshots/storm85.png)

The comparison changes the modeled blockage. No city sensors or hospital access checks are involved.

## 0:30–1:00 · Report a blocked drain

Choose **Report an issue**. Select **Blocked drain**, add a description such as “Bags are blocking the market drain”, check the pin and submit. Use only staged photos. Keep the case ID. To explore without submitting, choose **Citizen** and open **Track complaint** instead.

## 1:00–1:45 · Decide which job to send

Choose **Officer**. Find the case in **Cases**, review the location and move it through **Under Review** and **Verified**. Open **FutureLab** and choose **Compare plans**. Compare cost, jobs covered and deferred stops. Plans can tie. Return to **Cases**, select the worker and an available vehicle, then choose **Assigned**.

[![Comparing six simulated dispatch strategies](screenshots/compare.png)](screenshots/compare.png)

## 1:45–2:30 · Check the work

Choose **Worker**. Open **Route → Optimize route**, then open the assigned case in **Cases**. Select **In Progress**, attach a different staged cleanup photo and choose **Completed**. Switch to **Officer** to review the evidence and request **Citizen Verification**. Switch to **Citizen** to confirm or dispute the cleanup.

## 2:30–3:00 · Review the result

Choose **Administrator → Insights** to compare wards. Explain how a pilot could measure time to assignment, verified closure and repeat reports. End with **Back to home**.

## Optional paths

- **Camera replay** · From the homepage choose **Inspect with AI**. Select **Run simulation**, use **Demo replay** with **Red can test**, check **Review against** and select **Start analysis**. Wait for the candidate crop, then stop analysis and review it. Only link evidence if the case matches. This test uses synthetic footage.
- **Public transport** · Choose **Citizen → Bus timings** to explore sample arrivals. As **Officer**, open **Command Center → Smart Transit** to inspect simulated service.
- **Phone access** · Choose **Citizen → Try keypad**. Start a simulated call and select Hindi or English. Follow the prompts to report an issue. Save the reference and use a made-up PIN for follow-up.
- **Quick checks** · Use **Citizen → Track complaint** for KN-203, **Worker → Cases** for KN-201 or search for `schedule` on the homepage to view the ward pickup times.

[Technical assumptions](ALGORITHMS.md) · [Benchmark methodology](BENCHMARKS.md) · [Camera limitations](AUTH_CAMERA_RELEASE.md)
