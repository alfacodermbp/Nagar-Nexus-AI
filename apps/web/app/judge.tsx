import { useRef, useState } from "react";
import bench from "./bench.json";
import kochi from "./kochi.json";
import styles from "./judge.module.css";

const tour = [
  [
    "0:00",
    "citizen",
    "Assets",
    "Report a blocked drain",
    "Scan an asset or choose a QR record. Track the case.",
  ],
  [
    "0:25",
    "officer",
    "Drone Intelligence",
    "Check aerial evidence",
    "Start replay and review a detection before linking it.",
  ],
  [
    "0:50",
    "officer",
    "Storm desk",
    "Locate GIS risk",
    "Assess rain exposure near reports and mapped assets.",
  ],
  [
    "1:10",
    "officer",
    "Smart Transit",
    "Check transit impacts",
    "Compare sample bus delays and detours.",
  ],
  [
    "1:30",
    "officer",
    "Rescue",
    "Choose an intervention",
    "Compare five options for a single pre-storm visit.",
  ],
  [
    "1:55",
    "officer",
    "Street routes",
    "Route waste trucks",
    "Plan collection on directed streets, including return.",
  ],
  [
    "2:20",
    "worker",
    "Cases",
    "Verify field work",
    "Open an assigned case and capture proof.",
  ],
  [
    "2:40",
    "admin",
    "Performance",
    "Review service gaps",
    "Compare wards and unresolved work.",
  ],
];
export default function Judge({
  go,
}: {
  go: (role: string, target: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, set] = useState("");
  return (
    <>
      <button onClick={() => ref.current?.showModal()}>Judge evidence</button>
      <dialog
        className={styles.sheet}
        ref={ref}
        aria-labelledby="evidenceTitle"
      >
        <header>
          <strong id="evidenceTitle">PS 04 · Judge evidence</strong>
          <button onClick={() => ref.current?.close()}>Close</button>
        </header>
        <section>
          <h2>Three minutes in Kanpur</h2>
          <p>
            Follow a storm response across four roles. Reopen this guide after
            each step. Sample cases share a session. Decisions require review.
          </p>
          {tour.map(([time, role, target, title, hint]) => (
            <button
              key={time}
              onClick={() => {
                ref.current?.close();
                go(role, target);
              }}
            >
              <span>{time}</span>
              <span>
                <b>{title} ↗</b>
                {hint}
              </span>
            </button>
          ))}
          <h3>What the evidence supports</h3>
          <details>
            <summary>Waste routing · 30 simulated shifts</summary>
            <p>
              Mean distance, modeled cost and coverage on a scenario grid.
              Street routes use a separate OSM graph.
            </p>
            {Object.entries(bench).map(([name, r]) => (
              <p key={name}>
                <b>{name}</b>
                {r.km} km · ₹{r.cost} · {r.coverage}% served
              </p>
            ))}
            <p>
              Nearest cost less in 11 runs. Optimization values urgency and
              access. Ward floors were infeasible in 26 runs, counted as no
              service for Equity.
            </p>
          </details>
          <details>
            <summary>Vision · research only</summary>
            <p>
              Real aerial waste masks, 630 training tiles and 180 spatial test
              tiles. Pixel precision 56.7%, recall 38.0%, IoU 29.4%. Same
              survey. No reliable independent video rate. No automatic dispatch.
            </p>
            <p>
              Replay demonstrates a synthetic red-can detector. Bins, drains and
              flooding lack validated local detectors. Camera access requires
              permission.
            </p>
          </details>
          <details>
            <summary>Kochi Metro · archived GTFS</summary>
            <p>
              Separate historical import from Kochi Metro Rail Ltd. 195 Sunday
              trips and 255 Monday trips, 5–6 January 2025. Kanpur buses are
              simulated.
            </p>
            <input
              aria-label="Find Kochi station"
              placeholder="Find Kochi station"
              value={query}
              onChange={(e) => set(e.target.value)}
            />
            <p>
              {kochi.stations
                .filter((s) =>
                  s.toLowerCase().includes(query.toLowerCase().trim()),
                )
                .join(" · ") || "No station found"}
            </p>
          </details>
          <details>
            <summary>Sources, permissions and tests</summary>
            <p>
              © OpenStreetMap contributors · ODbL. Historical DataMeet wards.
              Copernicus GLO-30 surface. Sample bins, drains and fleet. Flood
              impacts are scenarios.
            </p>
            <p>
              Temporary demo sessions are separate from resident records.
              Regression checks cover role denials, rain reviews and route
              constraints. Physical drones, calls and real emergency dispatch
              require field validation.
            </p>
          </details>
        </section>
      </dialog>
    </>
  );
}
