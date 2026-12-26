"use client";
import type { Api, Civic } from "./civic";
import type { Data } from "./page";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Search, X } from "lucide-react";

export const guidance: Record<string, string> = {
  Home: "Choose a citizen service.",
  Assets: "Scan a QR or enter an asset ID to check maintenance history.",
  Performance: "Compare wards, delays and repeat blockages.",
  Rescue: "Compare drain visits before heavy rain.",
  "Rain checks": "Verify drain cleanup after rainfall.",
  "Civic alerts": "Check notices and reports you follow.",
  "Phone help": "Check local call availability.",
  "Street routes":
    "Plan verified jobs on mapped streets. Open each stop to assign its truck.",
  "Smart bins": "Track fill levels and verify collection after cleanup.",
  "Storm desk": "Rank drains, check transit disruption and send a crew.",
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
  ["Overview", "Home", "Cases", "Command Center", "Copilot", "Updates"],
  [
    "Sanitation",
    "Smart bins",
    "Street routes",
    "Report",
    "Schedule",
    "Route",
    "FutureLab",
    "Field GPS",
  ],
  [
    "Infrastructure",
    "Storm desk",
    "Assets",
    "Rescue",
    "Rain checks",
    "CityGraph",
    "Simulate",
  ],
  ["Mobility", "Smart Transit"],
  ["Drone Intelligence", "Drone Intelligence"],
  ["Grievances", "Citizen Grievances", "Phone Services", "Phone help"],
  ["Alerts", "Civic alerts", "Alert Center"],
  ["Reports", "Pulse", "Performance", "Replay", "Insights"],
  ["Administration", "Admin"],
];
const aliases: Record<string, string> = {
  Home: "घर",
  Report: "शिकायत कचरा नाली दर्ज करें garbage",
  Cases: "स्थिति शिकायत ट्रैक track complaint",
  Assets: "क्यूआर संपत्ति qr drain",
  Schedule: "कचरा सफाई संग्रह garbage pickup",
  "Smart Transit": "बस समय bus",
  "Civic alerts": "सूचना",
  "Phone Services": "फोन कॉल",
  Rescue: "बचाव नाली",
  "Rain checks": "बारिश",
  "Drone Intelligence": "camera कैमरा",
};
function closeWord(a: string, b: string) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) [a, b] = [b, a];
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return (
    a.slice(i + Number(a.length === b.length)) === b.slice(i + 1) ||
    (a.slice(i + 2) === b.slice(i + 2) &&
      a[i] === b[i + 1] &&
      a[i + 1] === b[i])
  );
}
type Board = {
  routes: Record<string, { name: string }>;
  stops: { id: string; name: string; routes: string[] }[];
};
export function ToolGuide({
  role,
  local,
  tab,
  go,
  api,
  data,
  directory,
  hi,
}: {
  role: string;
  local: boolean;
  tab: string;
  api: Api;
  data: Data;
  directory?: Civic;
  hi: boolean;
  go: (name: string, value?: string) => void;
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
      : ["Home", "Cases", "Report", "Smart Transit", "Copilot"];
  const available = new Set([
    ...primary,
    "Assets",
    ...(staff
      ? [
          "Performance",
          "Rescue",
          "Rain checks",
          "Storm desk",
          "Smart bins",
          "Street routes",
        ]
      : role === "citizen"
        ? ["Civic alerts", ...(!local ? ["Phone help"] : [])]
        : []),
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
  const [board, save] = useState<Board>();
  const canBus = available.has("Smart Transit");
  const fetchBoard = useRef(api);
  useEffect(() => {
    fetchBoard.current = api;
  }, [api]);
  useEffect(() => {
    let valid = true;
    if (opened && canBus)
      void fetchBoard
        .current<Board>("/transit/board")
        .then((b) => {
          if (valid) save(b);
        })
        .catch(() => {});
    return () => {
      valid = false;
    };
  }, [opened, canBus]);
  const term = query.trim().toLowerCase();
  function matches(t: string) {
    const x = t.toLowerCase();
    return term
      .split(/\s+/)
      .every(
        (k) => x.includes(k) || x.split(/\s+/).some((w) => closeWord(k, w)),
      );
  }
  const records: { group: string; label: string; t: string; value: string }[] =
    [];
  function add(group: string, label: string, t: string, value: string) {
    if (
      term &&
      available.has(t) &&
      matches(label + " " + group + " " + (aliases[t] || ""))
    )
      records.push({ group, label, t, value });
  }
  if (term) {
    for (const c of data.cases)
      add(
        "Complaints",
        [c.id, c.category, c.ward, c.status].join(" · "),
        "Cases",
        c.id,
      );
    for (const w of new Set(data.cases.map((c) => c.ward)))
      add("Wards", w, "Cases", w);
    for (const a of directory?.assets || [])
      add("Assets", [a.id, a.label, a.ward].join(" · "), "Assets", a.id);
    for (const a of directory?.alerts || [])
      add(
        "Alerts",
        a.title + " · " + a.ward,
        staff ? "Alert Center" : "Civic alerts",
        a.title,
      );
    for (const a of directory?.following || [])
      add("Following", a.cid + " · " + a.category, "Civic alerts", a.cid);
    for (const a of data.schedules)
      add("Collection", a.ward + " · " + a.slot, "Schedule", a.ward);
    for (const [id, r] of Object.entries(board?.routes || {}))
      add("Routes", id + " · " + r.name, "Smart Transit", id);
    for (const a of board?.stops || [])
      add(
        "Stops",
        a.id + " · " + a.name,
        "Smart Transit",
        a.routes[0] + "|" + a.id,
      );
  }
  const filtered = groups
    .map(([title, ...items]) => ({
      title,
      items: items.filter(
        (t) =>
          available.has(t) &&
          matches([t, guidance[t], title, aliases[t]].join(" ")),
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
          {hi
            ? (
                {
                  Home: "घर",
                  Cases: "शिकायतें",
                  Report: "रिपोर्ट",
                  "Smart Transit": "बस",
                  Copilot: "सहायक",
                } as Record<string, string>
              )[t] || t
            : t}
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
        <Search />
        {hi ? "खोजें" : "All tools"}
      </button>
      <dialog
        ref={dialog}
        onClose={() => toggle(false)}
        onKeyDown={(e) => {
          const buttons = Array.from(
            e.currentTarget.querySelectorAll<HTMLButtonElement>(
              ".toolGroups button",
            ),
          );
          if (buttons.length) {
            const i = buttons.indexOf(e.target as HTMLButtonElement);
            if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
              e.preventDefault();
              buttons[0].click();
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              buttons[
                i < 0
                  ? e.key === "ArrowUp"
                    ? buttons.length - 1
                    : 0
                  : (i + (e.key === "ArrowUp" ? -1 : 1) + buttons.length) %
                    buttons.length
              ].focus();
            }
          }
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
              placeholder={
                hi
                  ? "शिकायत, वार्ड, बस या सेवा"
                  : "Search tasks, cases, wards, assets or buses"
              }
              value={query}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <div className="toolGroups">
            {opened &&
              Array.from(new Set(records.map((r) => r.group))).map((g) => (
                <section key={g}>
                  <h3>{g}</h3>
                  {records
                    .filter((r) => r.group === g)
                    .map((r, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          dialog.current?.close();
                          go(r.t, r.value);
                        }}
                      >
                        {r.label}
                        <ArrowUpRight />
                      </button>
                    ))}
                </section>
              ))}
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
          {!filtered.length && !records.length && (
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
