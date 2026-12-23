import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { Pause, Play, ArrowRight, Split, Maximize2 } from "lucide-react";
import type { Plan, Pin, Point } from "./twin";
const Twin = dynamic(() => import("./twin"), { ssr: false });
export const defaults = {
  rain: 55,
  blockage: 50,
  waste: 55,
  drainage: 100,
  closures: 0,
  budget: 3000,
  vehicles: 2,
  workers: 2,
  capacity: 4,
  deadline: 120,
  delay: 0,
  minimum: 25,
  risk_weight: 40,
  urgency_weight: 70,
  cleanup: 80,
  drains: 90,
};
const names = [
  "Rainfall · mm",
  "Obstruction %",
  "Waste %",
  "Drain capacity · mm",
  "Forced closures",
  "Budget · ₹",
  "Vehicles",
  "Workers",
  "Stops / truck",
  "Shift · min",
  "Start delay · min",
  "Min. per ward %",
  "Risk weight",
  "Urgency weight",
  "Cleanup efficacy %",
  "Drain clearing %",
];
type Job = {
  id: string;
  vehicle: number;
  cost: number;
  minutes: number;
  benefit: number;
  near: number;
  urgent: number;
};
type Outcome = Plan & {
  cost: number;
  balance: number;
  coverage: number | null;
  finish: number;
  used: number;
  available: number;
  delta: number;
  status: string;
  selected: Job[];
  wards: Record<string, number[]>;
  unmet: string[];
  utility: number;
};
type Node = {
  id: string;
  kind: string;
  xy: Point;
  meters: number | null;
  cut: boolean;
};
type Edge = { a: string; b: string; kind: string; weight: number };
type Group = {
  cell: number;
  count: number;
  xy: Point;
  times: number[];
  ids: string[];
  drains: number;
  dumping: number;
  missed: number;
};
export type LabResult = {
  transit?: { changes: Record<string, { extra: number | null }> };
  plans: Record<string, Outcome>;
  runtime: number;
  source: string;
  version: string;
  at: number;
  assumptions: string;
  unreachable: string[];
  overflow: number;
  graph: {
    components: number;
    bridges: number[][];
    assets: Node[];
    edges: Edge[];
    hotspots: Group[];
  };
};
export type EventCase = Pin & {
  created: number;
  ward: string;
  status: string;
  history: { at: number; status: string; note: string }[];
};
const money = (n: number) => "₹" + n.toLocaleString("en-IN");
const ist = (n: number) =>
  new Date(n / 1000).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "short",
    timeStyle: "short",
  });
const keys = Object.keys(defaults) as (keyof typeof defaults)[];
export function Lab({
  rows,
  run,
  open,
  busy,
  view,
}: {
  rows: EventCase[];
  run: (
    s: typeof defaults & { closed_edges: number[][]; include_sky: boolean },
  ) => Promise<LabResult>;
  open: (id: string, v?: number) => void;
  busy: boolean;
  view: string;
}) {
  const [include_sky, toggleSky] = useState(false),
    [inputs, set] = useState(defaults),
    [result, save] = useState<LabResult>(),
    [strategy, pick] = useState("Optimized"),
    [split, compare] = useState(false),
    [asset, focus] = useState(""),
    [stage, seek] = useState(2),
    [playing, play] = useState(false),
    [edges, block] = useState<number[][]>([]),
    [compact, collapse] = useState(false),
    [search, find] = useState("");
  const graph = result?.graph,
    lab = view === "FutureLab",
    pulse = view === "Pulse";
  const active = rows.filter(
    (r) =>
      !["Rejected", "Resolved", "Completed", "Citizen Verification"].includes(
        r.status,
      ),
  );
  const node =
    graph?.assets.find((n) => n.id === asset) ||
    graph?.assets.find((n) => n.kind === "Collection") ||
    graph?.assets[0];
  const links =
    graph?.edges.filter((l) => l.a === node?.id || l.b === node?.id) || [];
  const chosen = result?.plans[strategy],
    first = result?.plans["No action"];
  const sequence = ["No action", "FIFO", strategy];
  const shown = result?.plans[lab ? sequence[stage] : "No action"];
  const neighbor = links
    .map((e) =>
      graph?.assets.find((n) => n.id === (e.a === node?.id ? e.b : e.a)),
    )
    .filter((n): n is Node => !!n);
  const group =
    graph?.hotspots.find((g) => String(g.cell) === asset) || graph?.hotspots[0];
  const nodes =
    graph?.assets.filter((n) =>
      (n.id + " " + n.kind).toLowerCase().includes(search.toLowerCase()),
    ) || [];
  const preview = async () => {
    const out = await run({ ...inputs, include_sky, closed_edges: edges });
    save(out);
    seek(2);
    play(false);
    focus("");
  };
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => seek((i) => (i + 1) % 3), 2400);
    return () => clearInterval(t);
  }, [playing]);
  const title = lab
    ? "Compare interventions"
    : pulse
      ? "Hotspot watch"
      : "Trace dependencies";
  return (
    <section className="workspace lab">
      <div className="canvasArea">
        <div className="mapBar">
          <strong>
            {result
              ? lab
                ? sequence[stage]
                : view
              : "Kanpur · active reports"}
          </strong>
          <small>{result ? "SIMULATED" : "DEMO NETWORK"}</small>
          {lab && result && (
            <button
              onClick={() => compare(!split)}
              className={split ? "on" : ""}
            >
              <Split />
              Compare
            </button>
          )}
          <button
            aria-label="Toggle inspector"
            onClick={() => collapse(!compact)}
          >
            <Maximize2 />
          </button>
        </div>
        <div className={"maps " + (split && lab ? "double" : "")}>
          {split && lab && first && (
            <div>
              <span>No action · {first.closed.length} closures</span>
              <Twin pins={active} plan={first} open={open} />
            </div>
          )}
          <div>
            {shown && (
              <span>
                {shown.closed.length} closed · {shown.hospitals}/2 hospitals
                reachable
              </span>
            )}
            <Twin
              pins={active}
              open={(id) =>
                lab
                  ? open(id)
                  : focus(
                      pulse
                        ? String(
                            graph?.hotspots.find((g) => g.ids.includes(id))
                              ?.cell,
                          )
                        : id,
                    )
              }
              plan={shown}
              marker={lab ? undefined : pulse ? group?.xy : node?.xy}
              links={
                node && !lab && !pulse
                  ? neighbor.map((n) => [node.xy, n.xy])
                  : []
              }
              heat={pulse ? graph?.hotspots : undefined}
            />
          </div>
        </div>
        {result && lab && (
          <div className="sequencer">
            <button
              aria-label={playing ? "Pause comparison" : "Play comparison"}
              onClick={() => play(!playing)}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            {sequence.map((label, i) => (
              <button
                key={i}
                className={stage === i ? "on" : ""}
                onClick={() => {
                  seek(i);
                  play(false);
                }}
              >
                {i + 1} · {label}
              </button>
            ))}
            <small>Alternatives · same starting state</small>
          </div>
        )}
      </div>
      {!compact && (
        <aside className="stack">
          <div className="eyebrow">{view} / KANPUR</div>
          <h2>{title}</h2>
          <small>
            {lab
              ? "Compare single-stop return trips from one depot. Each run is saved."
              : "Build from all active reports. Links and facilities use the demo grid."}
          </small>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void preview().catch(() => {});
            }}
          >
            <details>
              <summary>Scenario inputs</summary>
              <label>
                <input
                  type="checkbox"
                  checked={include_sky}
                  onChange={(e) => {
                    toggleSky(e.target.checked);
                    save(undefined);
                  }}
                />{" "}
                Prioritize cases with approved Sky evidence in this scenario
              </label>
              <div className="filters">
                {keys.map((k, i) => (
                  <label key={k}>
                    {names[i]}
                    <input
                      type="number"
                      required
                      min={
                        k === "drainage"
                          ? 10
                          : ["capacity", "deadline"].includes(k)
                            ? 1
                            : 0
                      }
                      max={
                        [
                          300, 100, 100, 300, 12, 1000000, 3, 3, 20, 480, 480,
                          100, 500, 500, 100, 100,
                        ][i]
                      }
                      value={inputs[k]}
                      onChange={(e) => {
                        set({ ...inputs, [k]: +e.target.value });
                        save(undefined);
                        play(false);
                      }}
                    />
                  </label>
                ))}
              </div>
              <label>
                Close specific road
                <select
                  value=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    block([...edges, JSON.parse(e.target.value)]);
                    save(undefined);
                  }}
                >
                  <option value="">Choose junctions</option>
                  {Array.from({ length: 49 }, (_, i) =>
                    [i + 1, i + 7]
                      .filter((j) => j < 49 && (j !== i + 1 || j % 7 !== 0))
                      .map((j) => [i, j]),
                  )
                    .flat()
                    .filter((e) => !edges.some((x) => String(x) === String(e)))
                    .map((e) => (
                      <option key={String(e)} value={JSON.stringify(e)}>
                        J{e[0]} – J{e[1]}
                      </option>
                    ))}
                </select>
              </label>
              {edges.map((e, i) => (
                <button
                  type="button"
                  key={String(e)}
                  onClick={() => {
                    block(edges.filter((_, j) => i !== j));
                    save(undefined);
                  }}
                >
                  Reopen J{e[0]} – J{e[1]}
                </button>
              ))}
            </details>
            <button className="primary" disabled={busy}>
              {busy
                ? "Calculating…"
                : lab
                  ? "Compare plans"
                  : pulse
                    ? "Find hotspots"
                    : "Build CityGraph"}
              <ArrowRight />
            </button>
          </form>
          {result && graph && (
            <>
              <small>
                {result.source} · {ist(result.at)} IST · {result.runtime} ms
              </small>
              {result.transit && (
                <p>
                  Modeled bus impacts ·{" "}
                  {Object.entries(result.transit.changes)
                    .map(
                      ([id, r]) =>
                        id +
                        (r.extra === null
                          ? " disconnected"
                          : " +" + r.extra + " min"),
                    )
                    .join(" / ") || "No interruptions"}
                </p>
              )}
              {result.overflow > 0 && (
                <strong>
                  {result.overflow} older cases beyond the 80-stop limit
                </strong>
              )}
              {lab && chosen && first && (
                <>
                  <label>
                    Decision rule
                    <select
                      value={strategy}
                      onChange={(e) => {
                        pick(e.target.value);
                        seek(2);
                        play(false);
                      }}
                    >
                      {["Optimized", "Equity", "Nearest", "Priority"].map(
                        (s) => (
                          <option key={s}>{s}</option>
                        ),
                      )}
                    </select>
                  </label>
                  {chosen.status === "INFEASIBLE" && (
                    <p role="alert">
                      Ward minimum cannot be met. Increase the budget or shift
                      length, reopen roads or lower the minimum.
                    </p>
                  )}
                  {chosen.status === "UNKNOWN" && (
                    <p>No solution within the solver time limit.</p>
                  )}
                  <div className="metrics">
                    {[
                      [money(chosen.cost), "Cost"],
                      [
                        chosen.coverage === null ? "—" : chosen.coverage + "%",
                        "Covered",
                      ],
                      [chosen.unserved.length, "Deferred"],
                    ].map(([v, l]) => (
                      <div key={l}>
                        {v}
                        <small>{l}</small>
                      </div>
                    ))}
                  </div>
                  <div className="tableWrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Plan</th>
                          <th>Jobs</th>
                          <th>Cost</th>
                          <th>km</th>
                          <th>Risk¹</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(result.plans).map(([name, p]) => (
                          <tr
                            key={name}
                            className={name === strategy ? "on" : ""}
                          >
                            <td>{name}</td>
                            <td>
                              {p.status === "INFEASIBLE"
                                ? "—"
                                : p.selected.length}
                            </td>
                            <td>{p.cost}</td>
                            <td>{p.km}</td>
                            <td>{p.risk.Waterlogging}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <small>
                    ¹ Waterlogging index /100 · FIFO is oldest first. No action
                    leaves all tasks open.
                  </small>
                  {(["Waterlogging", "Sanitation", "Access"] as const).map(
                    (k) => (
                      <div className="between" key={k}>
                        {k} risk
                        <b>
                          {first.risk[k]} → {chosen.risk[k]}
                        </b>
                      </div>
                    ),
                  )}
                  <p>
                    {money(chosen.balance)} left · {chosen.used}/
                    {chosen.available} teams deployed · last return{" "}
                    {chosen.finish} min
                  </p>
                  <small>
                    {result.unreachable.length} unreachable · {chosen.status} ·{" "}
                    {chosen.unmet.length
                      ? "Below minimum in " + chosen.unmet.join(", ")
                      : "All ward minimums met"}
                  </small>
                  {Object.entries(chosen.wards).map(([name, w]) => (
                    <div key={name} className="between">
                      {name}
                      <b>
                        {w[0]} / {w[1]} · minimum {w[2]}
                      </b>
                    </div>
                  ))}
                  <h3>Review proposed visits</h3>
                  <small>
                    Open a case for human verification and assignment. Existing
                    assignments stay in force.
                  </small>
                  {chosen.selected.map((j) => (
                    <button
                      className="case"
                      key={j.id}
                      onClick={() => open(j.id, j.vehicle)}
                    >
                      <span>
                        {j.id} · V{j.vehicle} · {money(j.cost)}
                        <small>
                          {j.minutes} min · impact {j.benefit}/3{" "}
                          {j.urgent ? "· high priority" : ""}{" "}
                          {j.near ? "· facility nearby" : ""}
                        </small>
                      </span>
                      <ArrowRight />
                    </button>
                  ))}
                  {chosen.unserved.length > 0 && (
                    <details>
                      <summary>Deferred tasks</summary>
                      {chosen.unserved.map((id) => (
                        <button key={id} onClick={() => open(id)}>
                          {id} ·{" "}
                          {result.unreachable.includes(id)
                            ? "Disconnected"
                            : "Resource or selection limit"}
                        </button>
                      ))}
                    </details>
                  )}
                  <small>
                    {result.assumptions} {result.version} · No emergency
                    guidance.
                  </small>
                </>
              )}
              {!lab && !pulse && node && (
                <>
                  <p>
                    {graph.assets.length} assets · {graph.components} components
                    · {graph.bridges.length} road bridges in graph theory
                  </p>
                  <input
                    aria-label="Search infrastructure"
                    placeholder="Find a road, ward, case or facility"
                    value={search}
                    onChange={(e) => find(e.target.value)}
                  />
                  <select
                    aria-label="Asset"
                    value={node.id}
                    onChange={(e) => focus(e.target.value)}
                  >
                    <option value={node.id}>{node.id}</option>
                    {nodes
                      .filter((n) => n.id !== node.id)
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.id} · {n.kind}
                        </option>
                      ))}
                  </select>
                  <h3>
                    {node.kind} · {node.id}
                  </h3>
                  <p>
                    {node.meters === null
                      ? "Disconnected"
                      : node.meters + " m from depot"}{" "}
                    {node.cut ? "· articulation point" : ""}
                  </p>
                  <small>
                    Follow any link. Road weights are km. Other weights are
                    assumed influence, not verified pipes.
                  </small>
                  {links.map((e) => (
                    <button
                      className="case"
                      key={e.a + ":" + e.b}
                      onClick={() => {
                        focus(e.a === node.id ? e.b : e.a);
                        find("");
                      }}
                    >
                      <span>
                        {e.a} → {e.b}
                        <small>
                          {e.kind} · {e.weight}
                        </small>
                      </span>
                    </button>
                  ))}
                  <details>
                    <summary>Vulnerable links</summary>
                    {graph.bridges.map(([a, b]) => (
                      <button key={a + "-" + b} onClick={() => focus("J" + a)}>
                        J{a} – J{b}
                      </button>
                    ))}
                  </details>
                </>
              )}
              {pulse && (
                <>
                  <small>
                    Active reports per nearest grid junction. Small samples and
                    reporting bias limit inference.
                  </small>
                  {graph.hotspots.length === 0 && <p>No active reports.</p>}
                  {graph.hotspots.map((g) => (
                    <button
                      key={g.cell}
                      className={"case " + (group === g ? "on" : "")}
                      onClick={() => focus(String(g.cell))}
                    >
                      J{g.cell} · {g.count} reports · {g.missed} missed
                    </button>
                  ))}
                  {group && (
                    <>
                      <p>
                        {group.drains} drainage · {group.dumping} dumping ·{" "}
                        {group.count > 1
                          ? "Repeated reports"
                          : "Single observation"}
                      </p>
                      <small>
                        {
                          group.times.filter((t) => result.at - t < 86400000000)
                            .length
                        }{" "}
                        in the last 24h ·{" "}
                        {
                          group.times.filter(
                            (t) =>
                              result.at - t >= 86400000000 &&
                              result.at - t < 172800000000,
                          ).length
                        }{" "}
                        previous 24h
                      </small>
                      {group.ids.map((id) => (
                        <button key={id} onClick={() => open(id)}>
                          {id} · {ist(active.find((r) => r.id === id)!.created)}
                        </button>
                      ))}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </aside>
      )}
    </section>
  );
}
export function Replay({
  rows,
  open,
}: {
  rows: EventCase[];
  open: (id: string) => void;
}) {
  const [step, seek] = useState(0),
    [play, start] = useState(false),
    [speed, rate] = useState(1),
    [filter, select] = useState("");
  const history = rows
    .flatMap((c) => c.history.map((h) => ({ ...h, id: c.id })))
    .sort((a, b) => a.at - b.at);
  const events = history.filter((e) => !filter || e.status === filter);
  const current = events[Math.min(step, events.length - 1)];
  useEffect(() => {
    if (!play) return;
    const t = setInterval(
      () => seek((i) => (i + 1) % Math.max(1, events.length)),
      1600 / speed,
    );
    return () => clearInterval(t);
  }, [play, speed, events.length]);
  const pins = rows.filter((c) => {
    const s = c.history.filter((h) => h.at <= current?.at).at(-1)?.status;
    return s && !["Resolved", "Rejected"].includes(s);
  });
  return (
    <section className="workspace">
      <Twin pins={pins} open={open} />
      <aside className="stack">
        <h2>City replay</h2>
        <small>Stored case events · IST</small>
        <select
          aria-label="Event filter"
          value={filter}
          onChange={(e) => {
            select(e.target.value);
            seek(0);
          }}
        >
          <option value="">All events</option>
          {Array.from(new Set(history.map((h) => h.status))).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {current ? (
          <>
            <b>{ist(current.at)}</b>
            <input
              type="range"
              aria-label="Event"
              min={0}
              max={events.length - 1}
              value={step}
              onChange={(e) => seek(+e.target.value)}
            />
            <div className="row">
              <button onClick={() => start(!play)}>
                {play ? "Pause" : "Play"}
              </button>
              <button onClick={() => rate(speed === 4 ? 1 : speed * 2)}>
                {speed}×
              </button>
            </div>
            <p>{pins.length} open at this event</p>
            <button className="case" onClick={() => open(current.id)}>
              {current.id} · {current.status}
            </button>
          </>
        ) : (
          <p>No recorded events.</p>
        )}
      </aside>
    </section>
  );
}
