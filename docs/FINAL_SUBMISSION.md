# Nagar Nexus AI · Hack Uttar Pradesh PS 04

[Watch the three-minute film](https://nagar-nexus-ai.vercel.app/ps04-tour.mp4) · [Download MP4](https://raw.githubusercontent.com/alfacodermbp/Nagar-Nexus-AI/main/apps/web/public/ps04-tour.mp4) · [Try the live demo](https://nagar-nexus-ai.vercel.app/) · [Guided steps](DEMO_SCRIPT.md)

[![Nagar Nexus AI demo video](screenshots/tour-cover.jpg)](https://nagar-nexus-ai.vercel.app/ps04-tour.mp4)

**Which drain should we clear first?** The film follows a Kanpur storm scenario from road access to field work and resident verification. It uses several sample cases to show different stages. The public site does not dispatch municipal crews.

The video has English on-screen explanations and instrumental music. The closing QR code opens the website. Playback is 3:00 at 1920 × 1080, 25 fps, H.264 with AAC stereo.

## Chapter guide

| Start | On screen | What to look for |
| --- | --- | --- |
| 00:06 | Four roles. One city. | Pick a portal and explore a private sample session. No login required. |
| 00:12 | Find a tool. | Search by task to open the right workspace, from a camera check to a bus route. |
| 00:17 | Start with rain. | Kanpur’s street map anchors a simulated storm. Coral lines mark roads the model closes. |
| 00:23 | 85 mm of rain. | The model closes 53 road segments. Neither sample hospital is reachable from the depot. |
| 00:29 | 31 fewer closures. | Lower drain blockage reduces closures to 22. Both hospitals are reachable in this scenario. |
| 00:35 | Start a report. | Residents can report a problem, scan an asset QR code or check an existing case. |
| 00:40 | When is pickup? | Check the ward schedule and see whether a collection has been recorded. |
| 00:45 | A phone option. | The keypad simulator offers Hindi and English for residents without a smartphone. |
| 00:50 | Mark the drain. | Describe the blockage by voice or text. Add up to four photos and check the map pin. |
| 00:56 | Keep the ID. | A receipt connects the issue, location and priority to a case the resident can track. |
| 01:01 | Choose a feed. | Use a webcam, a local MP4 or an authorized drone camera. This scan uses a recorded clip. |
| 01:07 | Spot the waste. | The Python model flags a possible garbage pile. A scene score is a prompt to inspect. |
| 01:14 | Check the crop. | A second match saves a draft. The material is uncertain, so a person checks it. |
| 01:20 | Review first. | Open the draft as a report. Check the location and evidence before submission. |
| 01:24 | Triage by place. | Filter cases by ward, urgency and status. Select a map pin to inspect a report. |
| 01:30 | Trace the impact. | CityGraph links reports to nearby drains, junctions and services on the modeled network. |
| 01:36 | Compare six plans. | FutureLab shows cost, coverage and deferred jobs under the same crew and budget limits. |
| 01:42 | Route the truck. | The street planner includes the return to the depot. This sample trip covers 8.97 km. |
| 01:48 | A bin hits 92%. | A simulated reading crosses the 85% threshold and opens a pickup case. |
| 01:54 | Follow the alert. | The same case appears in Alert Center. An officer can acknowledge it or open the report. |
| 01:59 | Flag the gap. | Storm desk ranks drains, then flags a 553 m gap to the road. Inspect access before dispatch. |
| 02:06 | Check the buses. | Sample bus locations, headways and arrival times show how the route is running. |
| 02:12 | Test road access. | Compare modeled waterlogging with the diversion before approving a proposal. |
| 02:17 | Assign a crew. | After verification, an officer chooses a worker and an available vehicle for a sample job. |
| 02:23 | Take work offline. | Workers can save an encrypted pack before leaving coverage and sync updates on return. |
| 02:29 | Visit both stops. | The field route shows visit order, distance and time. A cleanup photo is required to complete a job. |
| 02:35 | Did it get fixed? | On case KN-203, the resident reviews the evidence and confirms the cleanup or disputes it. |
| 02:42 | Measure delays. | Compare backlog, response times and service deadlines across wards. |
| 02:47 | Compare wards. | Ward scores summarize reported cases and completed work. They are a pilot measure. |
| 02:52 | Try the portals | Scan the QR code or open the live site. |

## Footage and limits

- Screen recordings come from the deployed site with isolated sample records. The edit shortens waits, highlights the pointer and reframes parts of the screen. The map, bus arrivals, bin readings and outcomes illustrate planning scenarios. [Map data and coverage](DATA_PROVENANCE.md).
- The camera analyzes a silent, resized excerpt of [Illegal Dumping Stringer Reel](https://commons.wikimedia.org/wiki/File:Illegal_Dumping_Stringer_Reel.webm) by the [Bureau of Land Management Oregon and Washington](https://www.flickr.com/photos/blmoregon/), licensed under [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). The recording shows a file upload with real waste footage. It does not depict a drone flight in Kanpur. The model flags possible waste and leaves uncertain material for review.
- This demonstration includes an AI-generated instrumental score. The on-screen explanations carry the full story when muted.
- Use only footage you have permission to share. Check for faces, addresses and registration plates before attaching evidence. For live capture, use a webcam or an authorized virtual camera. The app does not control aircraft.
