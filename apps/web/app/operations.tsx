"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  Bus,
  Phone,
  Radio,
  Bell,
  Activity,
  MapPin,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react";
import { guidance } from "./tool-guide";
import { Camera } from "./sky-camera";
import Twin from "./twin";
import "./operations.css";

type Case = {
  id: string;
  category: string;
  ward: string;
  status: string;
  x: number;
  y: number;
  quality?: string;
  channel?: string;
};
type Props = {
  onTransitReport?: () => void;
  onReport?: (d: import("./waste-capture").Draft) => void;
  api: <T>(path: string, body?: unknown) => Promise<T>;
  role: string;
  demo: boolean;
  cases: Case[];
  open: (id: string) => void;
  refresh: () => Promise<void>;
  start: string;
  focus?: string;
  scoped?: boolean;
};
type Frame = {
  device: string;
  mission: string;
  origin: string;
  x: number;
  y: number;
  at: number;
  received: number;
  battery: number | null;
  speed: number;
  altitude: number;
  gps: number;
  status: string;
  heading: number;
  reference: string;
  flags: string[];
};
type Fleet = {
  simulation?: { state: string };
  devices: Frame[];
  history: Frame[];
  inspections: {
    id: string;
    cid: string;
    slot: string;
    state: string;
    observation: string;
    analysis: string;
    at: number;
  }[];
};
type Board = {
  importedAt?: number | null;
  at: number;
  origin: string;
  routes: Record<string, { name: string; shape: number[][]; stops: string[] }>;
  stops: {
    id: string;
    name: string;
    routes: string[];
    times: [string, number][];
    x: number;
    y: number;
  }[];
  journeys: { route: string; stops: [string, number][] }[];
  notices: string[];
  vehicles: Vehicle[];
};
type Vehicle = {
  id: string;
  x: number;
  y: number;
  route: string;
  at: number;
  delay: number;
  offset: number;
  headway: number | null;
  metres: number;
  age: number;
  stale: boolean;
  uncertainty: number;
  skipped: string[];
  arrivals: { stop: string; seconds: number }[];
};
type Impact = {
  rain: number;
  changes: Record<string, { line: number[][]; extra: number | null }>;
  risk: { Waterlogging: number };
};
type Alarm = {
  id: string;
  title: string;
  asset: string;
  state: string;
  origin: string;
  ward: string;
  severity: string;
  seen: number;
  total: number;
  next: string[];
  public: number;
};
type Inbox = {
  items: Alarm[];
  ward: string;
  attempts: { title: string; result: string; at: number }[];
};
type Stats = {
  total: number;
  backlog: number;
  first: number;
  median: number;
  p90: number;
  breached: number;
  completion: number;
  reopened: number;
  duplicates: number;
  confirmed: number;
  ivr: number;
  escalations: number;
  channels: Record<string, number>;
  wards: Record<string, number>;
  daily: Record<string, number>;
  clusters: { xy: number[]; count: number; ward: string }[];
};
type Call = {
  prompt: string;
  lang: string;
  digits: number;
  step: number;
  session: string;
  state: string;
  reference?: string;
};
type EventRow = {
  id: string;
  kind: string;
  at: number;
  origin: string;
  asset: string;
  source: string;
  ward: string;
};
const labels = [
  "Smart Transit",
  "Drone Intelligence",
  "Citizen Grievances",
  "Alert Center",
  "Phone Services",
];
const icons = [Bus, Radio, Activity, Bell, Phone];
const clock = (t: number) =>
  new Date(t / 1000).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour12: false,
  });
const minute = (s: number) => Math.ceil(s / 60);
function Metrics({
  items,
}: {
  items: [string, string | number | undefined | null][];
}) {
  return (
    <div className="opMetrics">
      {items.map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <b>{v ?? "—"}</b>
        </div>
      ))}
    </div>
  );
}
function Chart({
  title,
  unit,
  data,
}: {
  title: string;
  unit: string;
  data: (number | null)[];
}) {
  const v = data.filter((x): x is number => x !== null),
    min = Math.min(...v),
    max = Math.max(...v);
  return (
    <div className="opChart">
      <div className="between">
        <small>{title}</small>
        <b>{v.length ? v.at(-1)?.toFixed(1) + " " + unit : "Unknown"}</b>
      </div>
      <svg viewBox="0 0 240 45" aria-label={title + " history"}>
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          points={v
            .map((n, i) =>
              [
                (i * 238) / Math.max(v.length - 1, 1) + 1,
                41 - (37 * (n - min)) / (max - min || 1),
              ].join(","),
            )
            .join(" ")}
        />
      </svg>
    </div>
  );
}
function Bars({
  title,
  values,
}: {
  title: string;
  values: Record<string, number>;
}) {
  return (
    <section className="panel stack">
      <h3>{title}</h3>
      {Object.entries(values)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([k, n]) => (
          <div key={k}>
            <div className="between">
              <span>{k}</span>
              <b>{n}</b>
            </div>
            <meter value={n} max={Math.max(...Object.values(values))} />
          </div>
        ))}
      {!Object.keys(values).length && <small>No reports in this period.</small>}
    </section>
  );
}
function speak(call: Call) {
  if ("speechSynthesis" in window) {
    speechSynthesis.cancel();
    const msg = new SpeechSynthesisUtterance(call.prompt);
    msg.lang = call.lang;
    speechSynthesis.speak(msg);
  }
}

export default function Operations(props: Props) {
  const { api, role, demo, cases, open, refresh, scoped } = props;
  const staff = role === "admin" || role === "officer";
  const [tab, choose] = useState(Math.max(0, labels.indexOf(props.start))),
    [lite, light] = useState(false),
    [err, error] = useState(""),
    [busy, lock] = useState(false),
    [notice, say] = useState("");
  const [fleet, F] = useState<Fleet>(),
    [device, D] = useState(""),
    [frame, seek] = useState(-1),
    [ground, G] = useState(false);
  const [feedError, setFeedError] = useState(false);
  const [board, B] = useState<Board>(),
    [route, R] = useState(props.focus?.split("|")[0] || ""),
    [stop, S] = useState(props.focus?.split("|")[1] || ""),
    [query, Q] = useState(""),
    [location, locate] = useState<number[]>(),
    [include_sky, assess] = useState(false),
    [rain, rainfall] = useState(55),
    [impact, I] = useState<Impact>(),
    [trail, path] = useState<Vehicle[]>([]);
  const [stats, A] = useState<Stats>(),
    [days, period] = useState(30),
    [filter, filterWard] = useState(""),
    [events, E] = useState<EventRow[]>([]);
  const [inbox, N] = useState<Inbox>(),
    [notes, reason] = useState<Record<string, string>>({}),
    [notify, push] = useState(false);
  const [call, C] = useState<Call>(),
    [digits, press] = useState(""),
    [voice, V] = useState(false);
  const latest = useRef(api),
    seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    latest.current = api;
  }, [api]);
  const load = useCallback(
    async (cancel: () => boolean = () => false) => {
      const get = latest.current;
      if (tab === 0) {
        try {
          const b = await get<Board>("/transit/board");
          if (cancel()) return;
          if (!demo && role !== "visitor" && b.origin === "Simulated")
            throw Error("Sample data in live mode");
          setFeedError(false);
          B(b);
        } catch {
          if (!cancel()) {
            B(undefined);
            setFeedError(true);
          }
        }
      }
      if (tab === 1) {
        const f = await get<Fleet>(
          "/drones?device=" + encodeURIComponent(ground ? "Field" : device),
        );
        if (!cancel()) F(f);
      }
      if (tab === 2) {
        const a = await get<Stats>(
          "/grievances/analytics?days=" +
            days +
            "&ward=" +
            encodeURIComponent(filter),
        );
        if (!cancel()) A(a);
      }
      if (tab === 3) {
        const n = await get<Inbox>("/alerts");
        if (cancel()) return;
        N(n);
        const fresh = n.items.find(
          (x) => seen.current && !seen.current.has(x.id) && x.state === "Open",
        );
        seen.current = new Set(n.items.map((x) => x.id));
        if (fresh) {
          if (notify && Notification.permission === "granted")
            new Notification(fresh.origin + " · " + fresh.title, {
              body: fresh.ward,
            });
        }
      }
      if (!cancel() && staff && tab !== 0 && !lite) {
        const e = await get<EventRow[]>("/events");
        if (!cancel()) E(e);
      }
    },
    [tab, device, days, filter, notify, lite, staff, ground, demo, role],
  );
  useEffect(() => {
    let dead = false;
    let timer: ReturnType<typeof setTimeout>;
    async function cycle() {
      try {
        await load(() => dead);
      } catch (e) {
        if (!dead) error((e as Error).message);
      } finally {
        if (!dead && (!lite || tab === 0) && tab !== 4)
          timer = setTimeout(
            cycle,
            tab === 1 ? 3000 : tab === 0 ? (lite ? 30000 : 10000) : 15000,
          );
      }
    }
    void cycle();
    return () => {
      dead = true;
      clearTimeout(timer);
    };
  }, [load, lite, tab]);
  useEffect(
    () => () => {
      window.speechSynthesis?.cancel();
    },
    [],
  );
  async function action(fn: () => Promise<void>) {
    if (busy) return;
    lock(true);
    error("");
    say("");
    try {
      await fn();
    } catch (e) {
      error((e as Error).message);
    } finally {
      lock(false);
    }
  }
  async function dial(k: string) {
    const next = await api<Call>("/ivr/simulator", {
      session: k ? call?.session : crypto.randomUUID().replaceAll("-", ""),
      step: k ? call?.step : 0,
      key: k,
    });
    C(next);
    press("");
    if (voice) speak(next);
    if (next.reference || call?.state === "resolve") await refresh();
  }
  const [depart, setDepart] = useState(""),
    [arrive, setArrive] = useState("");
  const routeId =
      route && board?.routes[route]
        ? route
        : Object.keys(board?.routes || {})[0],
    line = board?.routes[routeId];
  const stops = board?.stops || [],
    bus = board?.vehicles.filter((v) => v.route === routeId) || [];
  const transitCases = cases.filter((row) => row.category === "Public transit");
  const fresh = board?.vehicles.filter((v) => !v.stale && v.offset < 300) || [];
  const station =
    stops.find((s) => s.id === stop && s.routes.includes(routeId)) ||
    stops.find((s) => s.id === line?.stops.at(-1));
  const nearby = stops
    .map((s) => ({
      ...s,
      d: location
        ? Math.hypot((s.x - location[0]) * 99600, (s.y - location[1]) * 110800)
        : 0,
    }))
    .filter((s) =>
      (
        s.name +
        " " +
        s.routes.map((r) => r + " " + board?.routes[r].name).join(" ")
      )
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .sort((a, b) => a.d - b.d);
  const change = impact?.changes[routeId];
  const frames = fleet?.history || [],
    p = frames[frame < 0 ? frames.length - 1 : frame],
    drone = fleet?.devices.find((d) => d.device === p?.device);
  const available = cases
    .filter((c) =>
      [
        "Submitted",
        "Under Review",
        "Verified",
        "Reopened",
        "Assigned",
        "In Progress",
      ].includes(c.status),
    )
    .sort((a, b) => Number(b.channel === "IVR") - Number(a.channel === "IVR"));
  const wards = [...new Set(cases.map((c) => c.ward))];
  const [cid, select] = useState(
    props.start === "Drone Intelligence" ? props.focus || "" : "",
  );
  const selected = available.find((c) => c.id === cid) || available[0];
  const origin =
    tab === 1
      ? frame >= 0
        ? "Replayed"
        : ground
          ? "Field"
          : p?.origin || "No data"
      : tab === 0
        ? board?.origin
        : tab === 4
          ? "Simulated call"
          : demo
            ? "Local demo"
            : "Hosted";
  const live = call && call.state !== "end";
  return (
    <section className="ops">
      <div className="between opTitle">
        <div>
          <div className="eyebrow">
            KANPUR / {["TRANSIT", "SKY", "SIGNAL", "ALERT", "SETU"][tab]} ·{" "}
            {origin}
          </div>
          <h2>{labels[tab]}</h2>
          {tab !== 0 && <p className="opPurpose">{guidance[labels[tab]]}</p>}
        </div>
        <div className="row">
          {tab === 0 && props.onTransitReport && (
            <button className="primary" onClick={props.onTransitReport}>
              Report transit issue
            </button>
          )}
          {tab !== 4 && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={lite}
                  onChange={(e) => {
                    light(e.target.checked);
                  }}
                />{" "}
                Low bandwidth
              </label>
              <button
                aria-label="Reload view"
                disabled={busy}
                onClick={() => action(load)}
              >
                <RefreshCw />
              </button>
            </>
          )}
        </div>
      </div>
      {err && (
        <p role="alert" className="opWarn">
          {err}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {tab === 0 && !line && (
        <section className="panel stack" role="status">
          <h3>
            {feedError
              ? "Transit unavailable"
              : board
                ? board.notices[0] || "No timetable connected"
                : "Checking service…"}
          </h3>
          {feedError && <small>Reload to check for updates.</small>}
          {board?.origin === "No feed" && staff && (
            <small>
              Connect an authorized Kanpur GTFS feed to show routes and
              arrivals.
            </small>
          )}
        </section>
      )}
      {tab === 0 && !!transitCases.length && (
        <details className="panel">
          <summary>Transit reports · {transitCases.length}</summary>
          <div className="stack">
            {transitCases.map((row) => (
              <button
                key={row.id}
                className="opItem"
                onClick={() => open(row.id)}
              >
                {row.id} · {row.ward}
                <small>{row.status}</small>
              </button>
            ))}
          </div>
        </details>
      )}
      {tab === 0 && board && line && (
        <>
          {staff && (
            <Metrics
              items={[
                ["Tracked buses", fresh.length],
                ["Stops served", stops.length],
                [
                  "On time (±5 min)",
                  fresh.filter((v) => Math.abs(v.delay) < 300).length,
                ],
                ["Delayed", fresh.filter((v) => v.delay >= 300).length],
              ]}
            />
          )}
          <div className="opGrid opBus">
            <div className="stack">
              <section className="panel stack">
                <div className="row">
                  <select
                    aria-label="Bus route"
                    value={routeId}
                    onChange={(e) => {
                      R(e.target.value);
                      S("");
                      path([]);
                    }}
                  >
                    {Object.entries(board.routes).map(([r, v]) => (
                      <option key={r} value={r}>
                        {r} · {v.name}
                      </option>
                    ))}
                  </select>
                </div>
                {!lite && (
                  <Twin
                    road={
                      trail.length
                        ? trail.map((v) => [v.x, v.y])
                        : change?.line.length
                          ? change.line
                          : line.shape
                    }
                    pins={[
                      ...bus
                        .filter((b) => !b.stale && !trail.length)
                        .map((b) => ({
                          ...b,
                          category: b.id,
                          priority: b.delay >= 300 ? "High" : "Normal",
                        })),
                      ...stops
                        .filter((s) => s.routes.includes(routeId))
                        .map((s) => ({
                          ...s,
                          category: s.name,
                          priority: "Normal",
                        })),
                    ]}
                    open={(id) => {
                      if (stops.some((s) => s.id === id)) S(id);
                      else if (staff && !scoped)
                        void action(async () =>
                          path(
                            await api<Vehicle[]>(
                              "/transit/history?vehicle=" +
                                encodeURIComponent(id),
                            ),
                          ),
                        );
                    }}
                  />
                )}
                <small>
                  {trail.length
                    ? "Replayed · " + trail[0].id
                    : change?.line.length
                      ? "Modeled diversion"
                      : "Route " + routeId}{" "}
                  · {clock(board.at * 1000000)} IST
                  {board.importedAt && !fresh.length ? " · Schedule only" : ""}
                  {board.notices.length > 0 &&
                    " · " + board.notices.join(" · ")}
                </small>
                {trail.length > 0 && (
                  <button onClick={() => path([])}>Return to route</button>
                )}
                {staff &&
                  bus.map((v) => (
                    <div className="opItem" key={v.id}>
                      <b>{v.id}</b>
                      <span>
                        {v.stale ? "Stale" : v.age + "s old"} ·{" "}
                        {v.delay >= 300 ? "Delayed " : ""}
                        {Math.round(v.delay / 60)} min ·{" "}
                        {(v.metres / 1000).toFixed(1)} km along route
                      </span>
                      {staff && (
                        <small>
                          {v.offset} m off line ·{" "}
                          {v.headway === null
                            ? "No leader"
                            : v.headway < 90
                              ? "Close spacing · under 90 s"
                              : minute(v.headway) + " min headway"}{" "}
                          · {v.skipped.length} skipped stops
                        </small>
                      )}
                    </div>
                  ))}
              </section>
              {staff && !scoped && (
                <section className="panel stack">
                  <div className="between">
                    <h3>Disruption model</h3>
                    <button
                      className="outline"
                      disabled={busy}
                      onClick={() =>
                        action(async () => {
                          const weather = await api<{
                            rain: number;
                            date: string;
                          }>("/weather");
                          rainfall(Math.round(weather.rain));
                          I(undefined);
                          say("Open-Meteo daily forecast · " + weather.date);
                        })
                      }
                    >
                      Use forecast
                    </button>
                  </div>
                  <label>
                    <input
                      type="checkbox"
                      checked={include_sky}
                      onChange={(e) => {
                        assess(e.target.checked);
                        I(undefined);
                      }}
                    />{" "}
                    Include approved Sky findings
                  </label>
                  <label>
                    Rainfall · {rain} mm
                    <input
                      type="range"
                      value={rain}
                      max={300}
                      onChange={(e) => {
                        rainfall(+e.target.value);
                        I(undefined);
                      }}
                    />
                  </label>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      action(async () => {
                        path([]);
                        I(
                          await api<Impact>("/transit/disruptions", {
                            rain,
                            include_sky,
                          }),
                        );
                      })
                    }
                  >
                    Check road access
                  </button>
                  {impact && (
                    <p>
                      Modeled waterlogging {impact.risk.Waterlogging}% ·{" "}
                      {!change
                        ? "No route break"
                        : change.extra === null
                          ? "Disconnected network"
                          : "Diversion adds " + change.extra + " min"}
                    </p>
                  )}
                  {!!change?.line.length && (
                    <button
                      className="outline"
                      disabled={busy}
                      onClick={() =>
                        action(async () => {
                          await api("/transit/proposals", {
                            route: routeId,
                            scenario: { rain, include_sky },
                          });
                          say("Proposal recorded. No service changed.");
                        })
                      }
                    >
                      Approve modeled proposal
                    </button>
                  )}
                </section>
              )}
            </div>
            <div className="stack">
              <section className="panel stack">
                <small>ARRIVALS AT</small>
                <h3>{station?.name}</h3>
                {[...fresh]
                  .sort(
                    (a, b) =>
                      (a.arrivals.find((r) => r.stop === station?.id)
                        ?.seconds ?? Infinity) -
                      (b.arrivals.find((r) => r.stop === station?.id)
                        ?.seconds ?? Infinity),
                  )
                  .flatMap((v) =>
                    v.arrivals
                      .filter((a) => a.stop === station?.id)
                      .map((a) => (
                        <div key={v.id} className="between">
                          <b>
                            {v.route} · {v.id}
                          </b>
                          <span>
                            {minute(a.seconds)} min ± {minute(v.uncertainty)}
                          </span>
                        </div>
                      )),
                  )}
                {!fresh.some((v) =>
                  v.arrivals.some((a) => a.stop === station?.id),
                ) && (
                  <small>
                    No current prediction.{" "}
                    {station?.times
                      .slice(0, 3)
                      .map(([r, t]) => r + " scheduled " + clock(t * 1000000))
                      .join(" · ")}
                  </small>
                )}
                <small>Routes here · {station?.routes.join(" / ")}</small>
              </section>
              <section className="panel stack">
                <h3>Plan a direct trip</h3>
                <div className="filters">
                  <select
                    aria-label="From stop"
                    value={depart}
                    onChange={(e) => setDepart(e.target.value)}
                  >
                    <option value="">From</option>
                    {stops.map((s) => (
                      <option value={s.id} key={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="To stop"
                    value={arrive}
                    onChange={(e) => setArrive(e.target.value)}
                  >
                    <option value="">To</option>
                    {stops
                      .filter((s) => s.id !== depart)
                      .map((s) => (
                        <option value={s.id} key={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </div>
                {depart &&
                  arrive &&
                  (() => {
                    const options = (board.journeys || [])
                      .flatMap((j) => {
                        const i = j.stops.findIndex(
                            (s) => s[0] === depart && s[1] >= board.at,
                          ),
                          k = j.stops.findIndex(
                            (s, x) => x > i && s[0] === arrive,
                          );
                        return i < 0 || k < 0
                          ? []
                          : [
                              {
                                id: j.route,
                                start: j.stops[i][1],
                                end: j.stops[k][1],
                              },
                            ];
                      })
                      .sort((a, b) => a.end - b.end);
                    return options.length ? (
                      options.slice(0, 3).map((o, i) => (
                        <button
                          key={i}
                          className="outline"
                          onClick={() => {
                            path([]);
                            R(o.id);
                            S(depart);
                          }}
                        >
                          {o.id} · {clock(o.start * 1000000)} →{" "}
                          {clock(o.end * 1000000)} IST
                        </button>
                      ))
                    ) : (
                      <small>No upcoming direct service.</small>
                    );
                  })()}
                <h3>Find a stop</h3>
                <input
                  aria-label="Search stops or routes"
                  placeholder="Stop, route or line"
                  value={query}
                  onChange={(e) => Q(e.target.value)}
                />
                <button
                  className="outline"
                  onClick={() =>
                    navigator.geolocation
                      ? navigator.geolocation.getCurrentPosition(
                          (r) =>
                            locate([r.coords.longitude, r.coords.latitude]),
                          () => error("Location unavailable. Search by name."),
                        )
                      : error("Location unavailable. Search by name.")
                  }
                >
                  <MapPin />
                  Nearest to me
                </button>
                {nearby.slice(0, 15).map((s) => (
                  <button
                    key={s.id}
                    className={station?.id === s.id ? "on" : "opItem"}
                    onClick={() => {
                      R(s.routes.includes(routeId) ? routeId : s.routes[0]);
                      S(s.id);
                      path([]);
                    }}
                  >
                    {s.name}
                    <small>
                      {s.routes.join(" / ")}{" "}
                      {location && " · " + Math.round(s.d) + " m"}
                    </small>
                  </button>
                ))}
                {!nearby.length && <small>No matching stops.</small>}
              </section>
            </div>
          </div>
        </>
      )}
      {tab === 1 && fleet && (
        <>
          <Camera
            onReport={props.onReport}
            webcam={false}
            api={api}
            demo={demo}
            device={ground ? "" : p?.device || ""}
            cid={selected?.id || ""}
            cases={available}
            select={select}
            refresh={refresh}
            open={open}
            lite={lite}
            simulation={demo && !scoped ? fleet.simulation?.state : undefined}
            busy={busy}
            command={(cmd) =>
              action(async () => {
                await api("/drones/control", { action: cmd });
                seek(-1);
                D("SIM-01");
                G(false);
                F(await api<Fleet>("/drones?device=SIM-01"));
              })
            }
          />
          <div className="opGrid">
            <div className="stack">
              <section className="panel stack">
                <div className="between">
                  <div className="row">
                    <h3>Inspection fleet</h3>
                    <a
                      className="bleLink"
                      href="/receiver/index.html"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Offline Bluetooth receiver ↗
                    </a>
                    <small>
                      {fleet.devices.length}{" "}
                      {fleet.devices.length === 1 ? "device" : "devices"}
                    </small>
                  </div>
                </div>
                <div className="row">
                  {fleet.devices.map((d) => (
                    <button
                      key={d.device}
                      className={p?.device === d.device ? "on" : "outline"}
                      onClick={() => {
                        G(false);
                        D(d.device);
                        seek(-1);
                      }}
                    >
                      {d.device} · {d.status}
                    </button>
                  ))}
                  <button
                    className={ground ? "on" : "outline"}
                    onClick={() => {
                      G(true);

                      seek(-1);
                    }}
                  >
                    Field inspection
                  </button>
                </div>
                {!lite && (
                  <Twin
                    pins={[
                      ...fleet.devices.map((d) => ({
                        ...d,
                        x: p && d.device === p.device ? p.x : d.x,
                        y: p && d.device === p.device ? p.y : d.y,
                        id: d.device,
                        category: d.device,
                        priority: "Normal",
                      })),
                      ...(selected ? [{ ...selected, priority: "High" }] : []),
                    ]}
                    road={frames
                      .slice(0, frame < 0 ? frames.length : frame + 1)
                      .map((d) => [d.x, d.y])}
                    open={(id) => {
                      if (selected?.id === id) open(id);
                      else {
                        G(false);
                        D(id);
                        seek(-1);
                      }
                    }}
                  />
                )}
                {p && !ground ? (
                  <>
                    <div className="between">
                      <b>
                        {p.mission} · {clock(p.at)} IST
                      </b>
                      <button onClick={() => seek(-1)}>Latest packet</button>
                    </div>
                    <label>
                      Mission replay
                      <input
                        aria-label="Mission replay"
                        type="range"
                        max={Math.max(0, frames.length - 1)}
                        value={frame < 0 ? frames.length - 1 : frame}
                        onChange={(e) => {
                          seek(+e.target.value);
                        }}
                      />
                    </label>
                    <small>
                      Received {clock(p.received)} IST · GPS fix {p.gps} ·{" "}
                      {p.heading ?? "—"}° · {drone?.status}
                    </small>
                    {p.flags.length > 0 && (
                      <div className="opWarn">{p.flags.join(" · ")}</div>
                    )}
                    <div className="opCharts">
                      <Chart
                        title="Battery"
                        data={frames.map((f) => f.battery)}
                        unit="%"
                      />
                      <Chart
                        title={"Altitude · " + p.reference}
                        data={frames.map((f) => f.altitude)}
                        unit="m"
                      />
                      <Chart
                        title="Ground speed"
                        data={frames.map((f) => f.speed)}
                        unit="m/s"
                      />
                    </div>
                  </>
                ) : (
                  <small>
                    {ground
                      ? "Ground observation · choose a case to attach evidence."
                      : "No packets yet. " +
                        (demo
                          ? "Start the simulator or select Field inspection."
                          : "Waiting for an authorized device.")}
                  </small>
                )}
              </section>
            </div>
            <div className="stack">
              {(ground || p) && selected && (
                <form
                  className="panel stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const fields = new FormData(form);
                    void action(async () => {
                      const file = fields.get("photo") as File;
                      if (file.size > 3100000)
                        throw Error("Choose a photo under 3 MB.");
                      const image = file.size
                        ? await new Promise<string>((ok, no) => {
                            const r = new FileReader();
                            r.onload = () => ok(String(r.result));
                            r.onerror = no;
                            r.readAsDataURL(file);
                          })
                        : null;
                      await api("/drones/inspections", {
                        device: ground ? "Field" : p.device,
                        source: ground ? "Field" : "Sky",
                        cid: selected.id,
                        note: fields.get("note"),
                        image,
                        consent: fields.has("consent"),
                      });
                      form.reset();
                      await refresh();
                      await load();
                      say("Observation linked. Officer review required.");
                    });
                  }}
                >
                  <h3>Link observation</h3>
                  <select
                    aria-label="Inspection case"
                    value={selected.id}
                    onChange={(e) => select(e.target.value)}
                  >
                    {available.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.id} · {c.category}
                      </option>
                    ))}
                  </select>
                  <small>
                    {selected.ward} · {selected.quality || "Report pin"}
                  </small>
                  <textarea
                    aria-label="Observation"
                    name="note"
                    placeholder="What did you observe?"
                    minLength={4}
                    maxLength={400}
                    required
                  />
                  <label>
                    Case photo · shared with case participants
                    <input
                      type="file"
                      name="photo"
                      accept="image/jpeg,image/png,image/webp"
                    />
                  </label>
                  <label>
                    <input type="checkbox" name="consent" /> Allow Gemini photo
                    analysis
                  </label>
                  <button
                    className="primary"
                    disabled={busy || (!ground && frame >= 0)}
                  >
                    Submit for review
                  </button>
                </form>
              )}
              <section className="panel stack">
                <h3>Inspection timeline</h3>
                {fleet.inspections.map((i) => (
                  <div key={i.id} className="opItem">
                    <small>
                      {clock(i.at)} · {i.state}
                    </small>
                    <p>{i.observation}</p>
                    {JSON.parse(i.analysis)?.summary && (
                      <small>AI · {JSON.parse(i.analysis).summary}</small>
                    )}
                    <div className="row">
                      <button onClick={() => open(i.cid)}>
                        {i.cid}
                        <ArrowUpRight />
                      </button>
                      {i.state === "Pending" && (
                        <button
                          className="outline"
                          disabled={busy}
                          onClick={() =>
                            action(async () => {
                              await api(
                                "/drones/inspections/" + i.id + "/approve",
                                {},
                              );
                              await load();
                            })
                          }
                        >
                          Approve observation
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {!fleet.inspections.length && (
                  <small>No linked observations yet.</small>
                )}
              </section>
            </div>
          </div>
        </>
      )}
      {tab === 2 && stats && (
        <>
          <div className="row">
            <select
              aria-label="Time period"
              value={days}
              onChange={(e) => period(+e.target.value)}
            >
              {[1, 7, 30, 90].map((n) => (
                <option key={n} value={n}>
                  Last {n} days
                </option>
              ))}
            </select>
            <select
              value={filter}
              aria-label="Ward filter"
              onChange={(e) => filterWard(e.target.value)}
            >
              <option value="">All authorized wards</option>
              {wards.map((w) => (
                <option key={w}>{w}</option>
              ))}
            </select>
          </div>
          <Metrics
            items={[
              ["Reports", stats.total],
              ["Backlog", stats.backlog],
              ["Median response · h", stats.first],
              ["Median resolution · h", stats.median],
              ["P90 resolution · h", stats.p90],
              ["SLA breaches · %", stats.breached],
              ["Reopened · %", stats.reopened],
              ["Duplicate · %", stats.duplicates],
              ["Jobs completed · %", stats.completion],
              ["Confirmed · %", stats.confirmed],
              ["IVR share · %", stats.ivr],
              ["Escalations", stats.escalations],
            ]}
          />
          <div className="opGrid">
            <div className="stack">
              {!lite && <Twin pins={[]} heat={stats.clusters} />}
              <Bars title="Reports by ward" values={stats.wards} />
            </div>
            <div className="stack">
              <Bars title="Channels" values={stats.channels} />
              <section className="panel stack">
                <h3>Recurring locations</h3>
                <small>Within 200 m · zone-only reports excluded</small>
                {stats.clusters.map((h, i) => (
                  <div className="between" key={i}>
                    {h.ward}
                    <b>{h.count} reports</b>
                  </div>
                ))}
              </section>
              <Bars title="Daily volume · UTC" values={stats.daily} />
            </div>
          </div>
        </>
      )}
      {tab === 3 && inbox && (
        <>
          <div className="row">
            <select
              aria-label="Ward subscription"
              value={inbox.ward}
              onChange={(e) => {
                const ward = e.target.value;
                void action(async () => {
                  await api("/notifications", { ward });
                  await load();
                });
              }}
            >
              {!scoped && <option value="">All wards</option>}
              {Array.from(
                new Set([
                  ...wards,
                  ...inbox.items.map((i) => i.ward),
                  inbox.ward,
                  "Network",
                ]),
              )
                .filter(Boolean)
                .map((w) => (
                  <option key={w}>{w}</option>
                ))}
            </select>
            {"Notification" in window && (
              <button
                className="outline"
                onClick={async () => {
                  if (notify) push(false);
                  else
                    push(
                      (await Notification.requestPermission()) === "granted",
                    );
                }}
              >
                {notify ? "Disable browser alerts" : "Enable browser alerts"}
              </button>
            )}
          </div>
          <div className="opGrid">
            <section className="stack">
              {inbox.items
                .slice()
                .sort(
                  (a, b) =>
                    Number(b.title === props.focus) -
                    Number(a.title === props.focus),
                )
                .map((x) => (
                  <article className="panel stack" key={x.id}>
                    <div className="between">
                      <small className="opSeverity" data-level={x.severity}>
                        {x.severity} · {x.origin}
                      </small>
                      <small>
                        {clock(x.seen)} IST · ×{x.total}
                      </small>
                    </div>
                    <h3>{x.title}</h3>
                    <span>
                      {x.state} · {x.ward} · {x.asset}
                    </span>
                    <div className="row">
                      <input
                        placeholder="Reason or assignee"
                        aria-label={"Reason or assignee for " + x.title}
                        value={notes[x.id] || ""}
                        onChange={(e) =>
                          reason({ ...notes, [x.id]: e.target.value })
                        }
                        maxLength={140}
                      />
                      {cases.some((c) => c.id === x.asset) && (
                        <button onClick={() => open(x.asset)}>
                          View case
                          <ArrowUpRight />
                        </button>
                      )}
                      {[
                        ...x.next,
                        ...(role === "admin" &&
                        !x.public &&
                        ["Reported", "Live"].includes(x.origin) &&
                        !["Dismissed", "Resolved"].includes(x.state)
                          ? ["Publish"]
                          : []),
                      ].map((state) => (
                        <button
                          key={state}
                          disabled={busy}
                          className={state === "Dismissed" ? "" : "outline"}
                          onClick={() =>
                            action(async () => {
                              if (
                                state === "Publish" &&
                                !confirm(
                                  "Publish this advisory to phone callers?",
                                )
                              )
                                return;
                              await api("/alerts/acknowledge", {
                                id: x.id,
                                state,
                                note: notes[x.id] || "",
                              });
                              reason({ ...notes, [x.id]: "" });
                              await load();
                            })
                          }
                        >
                          {(
                            {
                              Acknowledged: "Acknowledge",
                              Assigned: "Assign",
                              Investigated: "Mark investigated",
                              Resolved: "Resolve",
                              Reopened: "Reopen",
                              Dismissed: "Dismiss",
                            } as Record<string, string>
                          )[state] || state}
                        </button>
                      ))}
                    </div>
                  </article>
                ))}
              {!inbox.items.length && (
                <div className="panel">No alerts for this subscription.</div>
              )}
            </section>
            <section className="panel stack">
              <h3>Delivery history</h3>
              <small>
                Sound follows you across staff pages. Browser notifications
                require this view.
              </small>
              {inbox.attempts.map((a, i) => (
                <div className="opItem" key={i}>
                  <b>{a.title}</b>
                  <small>
                    {clock(a.at)} · {a.result}
                  </small>
                </div>
              ))}
            </section>
          </div>
        </>
      )}
      {tab === 4 && (
        <div className="phoneGrid">
          <section className="panel stack keypad">
            <div className="between">
              <span className="eyebrow">SETU / SIMULATOR</span>
              <label>
                <input
                  type="checkbox"
                  checked={voice}
                  onChange={(e) => {
                    V(e.target.checked);
                    if (!e.target.checked) window.speechSynthesis?.cancel();
                  }}
                />{" "}
                Read aloud
              </label>
            </div>
            <div role="status" className="phoneScreen">
              {call?.prompt || "Try a civic call without a phone number."}
              <div>
                {call?.state.includes("pin")
                  ? "•".repeat(digits.length)
                  : digits}
              </div>
            </div>
            {live ? (
              <>
                <div className="pad">
                  {[..."123456789*0"].map((k) => (
                    <button
                      key={k}
                      disabled={busy}
                      onClick={() => {
                        const next = digits + k;
                        if (k === "*" || next.length >= call.digits)
                          void action(() => dial(k === "*" ? "*" : next));
                        else press(next);
                      }}
                    >
                      {k}
                    </button>
                  ))}
                  <button
                    aria-label="Erase digit"
                    onClick={() => press(digits.slice(0, -1))}
                  >
                    ⌫
                  </button>
                </div>
                <button
                  disabled={busy}
                  className="outline"
                  onClick={() => {
                    C(undefined);
                    press("");
                    window.speechSynthesis?.cancel();
                  }}
                >
                  End call
                </button>
              </>
            ) : (
              <button
                className="primary"
                disabled={busy}
                onClick={() => action(() => dial(""))}
              >
                <Phone />
                {call ? "Call again" : "Start simulated call"}
              </button>
            )}
          </section>
          <section className="stack">
            <h2>One call, one case.</h2>
            <p>
              This simulator uses the same keypad flow as the telephone
              adapters. It creates a local case and makes no telephone call.
            </p>
            <ol>
              <li>Choose Hindi or English, then press 1 to report.</li>
              <li>
                Select an issue, a zone and a landmark. We use a zone marker,
                never caller GPS.
              </li>
              <li>
                Choose a six-digit test PIN, confirm and save the eight-digit
                reference.
              </li>
              <li>
                Call again and press 2 after language selection to track or
                verify cleanup.
              </li>
            </ol>
            <small>
              Use * to change language. Calls expire after two minutes of
              inactivity. No audio is recorded.
            </small>
            {call?.reference && <b>Save your reference · {call.reference}</b>}
          </section>
        </div>
      )}
      {staff && !lite && tab !== 0 && events.length > 0 && (
        <details className="panel">
          <summary>City event timeline · {events.length}</summary>
          {events.slice(0, 20).map((e) => (
            <div className="opItem" key={e.id}>
              <small>
                {clock(e.at)} · {e.source} / {e.origin}
              </small>
              <span>
                {e.kind} · {e.asset} · {e.ward}
              </span>
            </div>
          ))}
        </details>
      )}
      {!err &&
        ((tab === 0 && !board) ||
          (tab === 1 && !fleet) ||
          (tab === 2 && !stats) ||
          (tab === 3 && !inbox)) && <p role="status">Loading city data…</p>}
    </section>
  );
}
