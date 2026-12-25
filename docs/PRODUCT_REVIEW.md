# Nagar Nexus AI · Local review

## Lead with a decision

**Can a cleanup keep a hospital accessible during rain?** Let a judge change a condition, inspect the result and choose an action before introducing the rest of the system.

On the local home page, choose **Test an 85 mm storm**, then toggle **Before cleanup** and **After cleanup**. The same demonstration grid and rainfall produce 53 versus 22 closed segments, with 0 versus 2 modeled hospitals reachable from the depot. Both numbers are computed through the existing preview API. The scenario assumes starting blockage falls from 55% to 15%. It does not measure a particular drain or guarantee a real road stays open. At zero rainfall, the illustrated difference disappears.

Use **Plan a cleanup** to open FutureLab and compare crew strategies. This opens a separate seeded case set. The landing page assumptions do not transfer to the dispatch model.

## Recommended next build · Check the same drain after rain

The valuable question after a crew closes a report is whether the problem comes back. [Seattle's Adopt a Storm Drain](https://www.seattle.gov/utilities/volunteer/storm-drain-care/adopt-a-storm-drain) gives residents an ongoing connection to a drain. [India's Swachhata manual](https://lsg.urban.rajasthan.gov.in/content/dam/raj/udh/lsgs/lsg-jaipur/pdf/order%20pdf/National%20Go%20Live%20of%20Swachhata%20App%20and%20Web%20Application%20Under%20Swatchh%20Bharat%20Mission.pdf#page=51) describes reopening an unsatisfactory resolution. Extend the existing case workflow with a follow-up after a rain event.

1. An officer links the case to a verified drain ID. Keep nearby drains separate. Store a before photo, cleanup photo and timestamp under existing private evidence controls.
2. When rainfall is recorded, queue one follow-up per drain and event. Keep rainfall observations separate from forecasts. Use a labeled test event in the demo.
3. A worker or consenting reporter checks from a safe position. Record clear, blocked again, or unable to verify. Avoid encouraging residents to enter floodwater or remove obstructions.
4. Show three dated views together. A repeat blockage goes to an officer for review and a possible maintenance investigation. A missing observation stays unknown.
5. Show the number still clear out of all rechecked drains, plus the overdue count. For a pilot, compare repeated blockages and time to reinspection by ward.

**Demo test** Two drains are cleaned. After one simulated storm one stays clear and one clogs again. The dashboard should show one of two clear. Replaying the same storm must create no additional tasks.

## Other candidates

| Priority | Proposed experience | Implementation and evaluation |
|---|---|---|
| 2 | One shared incident for many residents | Extend existing duplicate detection. Show similar open cases by category and location, allow a resident to follow or add new evidence, and offer a separate report when the match is wrong. Redact private details. Measure avoided repeat assignments and incorrect merges. Inspired by [FixMyStreet](https://fixmystreet.org/pro-manual/citizens-experience/). |
| 3 | Which single drain deserves the first crew? | Give the officer one crew and three verified drains. Simulate each intervention independently, show road access gained, cost and uncertainty, then open the winning case for approval. Begin with a clearly synthetic pilot. A real pilot needs surveyed drain connections, elevations, rainfall and observed closures. Evaluate against past flooding and compare with oldest-first dispatch. [EPA SWMM](https://www.epa.gov/water-research/storm-water-management-model-swmm) is a drainage modeling reference. |

These are proposals. No new background jobs, subscriptions or hydraulic model are running.
