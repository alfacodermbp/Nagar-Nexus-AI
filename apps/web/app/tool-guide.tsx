"use client";
import { useRef, useState } from "react";
import { ArrowUpRight, LayoutGrid, Search, X } from "lucide-react";

export const guidance: Record<string, string> = {
  Cases:
    "Open a report on the map to check its status, evidence and next step.",
  Report:
    "Pin the location, describe the issue by voice or text, then review the photos and submit.",
  "Command Center":
    "Check transport, inspections, service delays and alerts. Pick a service below.",
  "Drone Intelligence":
    "Start a webcam or drone video scan for garbage, overflowing bins, blocked drains or flooding. Review suspected hazards before reporting them.",
  "Smart Transit":
    "Choose a route or stop to see arrivals. Change rainfall to test access on the simulated network.",
  "Phone Services":
    "Start a simulated call. Choose Hindi or English, then report a problem or check a reference and PIN.",
  "Citizen Grievances":
    "Compare wards and reporting channels to see where complaints wait longest.",
  "Alert Center":
    "Open an alert to acknowledge it, assign a team or record the outcome.",
  FutureLab:
    "Compare six dispatch plans under the same limits. Check cost and missed visits before choosing a crew.",
  CityGraph:
    "Build the graph, then select a node to see how a blockage affects nearby services.",
  Pulse:
    "Locate hotspots and inspect the reports behind each cluster before sending a crew.",
  "Field GPS":
    "Check the latest shared worker locations and timestamps during active jobs.",
  Replay:
    "Move through the case history to check when each action happened and who handled it.",
  Simulate:
    "Change rainfall and drainage, then run the simulation to compare access before and after cleanup.",
  Insights:
    "Compare wards to spot differences in response times and cleanup performance.",
  Route:
    "Optimize the visit order for assigned jobs. Check local road conditions before setting out.",
  Copilot:
    "Ask about your visible cases. Check the reports behind the answer before taking action.",
  Schedule:
    "Look up collection times for a ward and check whether a pickup is due.",
  Updates: "Check recent status changes and open a case to see what happened.",
  Admin:
    "Review staff access and vehicle availability before changing permissions or assigning resources.",
};
const groups = [
  [
    "Report & follow up",
    "Cases",
    "Report",
    "Phone Services",
    "Updates",
    "Schedule",
  ],
  [
    "Inspect & respond",
    "Command Center",
    "Drone Intelligence",
    "Alert Center",
    "Field GPS",
    "Route",
  ],
  ["Plan for rain", "FutureLab", "CityGraph", "Simulate", "Smart Transit"],
  [
    "Review performance",
    "Pulse",
    "Citizen Grievances",
    "Insights",
    "Replay",
    "Copilot",
    "Admin",
  ],
];
export function ToolGuide({
  role,
  local,
  tab,
  go,
}: {
  role: string;
  local: boolean;
  tab: string;
  go: (name: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, set] = useState("");
  const [opened, toggle] = useState(false);
  const staff = role === "admin" || role === "officer";
  const primary = staff
    ? [
        "Cases",
        "Command Center",
        "FutureLab",
        "Copilot",
        ...(role === "admin" ? ["Admin"] : []),
      ]
    : role === "worker"
      ? ["Cases", "Route", "Updates", "Copilot"]
      : ["Cases", "Report", "Smart Transit", "Copilot"];
  const available = new Set([
    ...primary,
    "Schedule",
    "Updates",
    ...(staff
      ? [
          "Field GPS",
          "Pulse",
          "CityGraph",
          "Simulate",
          "Insights",
          "Replay",
          "Drone Intelligence",
          "Smart Transit",
          "Alert Center",
          "Citizen Grievances",
        ]
      : []),
    ...(local && role === "citizen" ? ["Phone Services"] : []),
  ]);
  const filtered = groups
    .map(([title, ...items]) => ({
      title,
      items: items.filter(
        (t) =>
          available.has(t) &&
          (t + " " + guidance[t] + " " + title)
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    }))
    .filter((g) => g.items.length);
  const active =
    staff &&
    [
      "Drone Intelligence",
      "Smart Transit",
      "Alert Center",
      "Citizen Grievances",
    ].includes(tab)
      ? "Command Center"
      : tab;
  return (
    <>
      {primary.map((t) => (
        <button
          key={t}
          className={active === t ? "on" : ""}
          aria-current={active === t ? "page" : undefined}
          onClick={() => go(t)}
        >
          {t}
        </button>
      ))}
      <button
        className={"toolTrigger " + (!primary.includes(active) ? "on" : "")}
        aria-haspopup="dialog"
        onClick={() => {
          set("");
          toggle(true);
          dialog.current?.showModal();
          dialog.current?.scrollTo(0, 0);
        }}
      >
        <LayoutGrid />
        All tools
      </button>
      <dialog
        ref={dialog}
        onClose={() => toggle(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            dialog.current?.close();
          }
        }}
        className="toolDialog"
        aria-label="All tools"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="toolBody">
          <div className="between">
            <h2>All tools</h2>
            <button
              aria-label="Close tools"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <label className="toolSearch">
            <Search />
            <input
              type="search"
              aria-label="Search tools"
              placeholder="Search by task or tool"
              value={query}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <div className="toolGroups">
            {opened &&
              filtered.map((g) => (
                <section key={g.title}>
                  <h3>{g.title}</h3>
                  {g.items.map((t) => (
                    <button
                      key={t}
                      aria-label={t}
                      aria-current={tab === t ? "page" : undefined}
                      onClick={() => {
                        dialog.current?.close();
                        go(t);
                      }}
                    >
                      <span>
                        <strong>{t}</strong>
                        <small>{guidance[t]}</small>
                      </span>
                      <ArrowUpRight />
                    </button>
                  ))}
                </section>
              ))}
          </div>
          {!filtered.length && (
            <p>
              No matching tools.{" "}
              <button onClick={() => set("")}>Clear search</button>
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}
