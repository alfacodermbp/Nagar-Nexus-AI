"use client";
import { useState, useEffect } from "react";
import { Route, CloudRain, Trash2, ArrowRight, Radio } from "lucide-react";
import type { Api } from "./civic";
import type { Data } from "./page";
import type { Point } from "./twin";

type Bin = {
  id: string;
  label: string;
  ward: string;
  x: number;
  y: number;
  eta?: number | null;
  fill?: number;
  at?: number;
  source?: string;
  job?: { id: string; status: string };
};
type Run = {
  vehicle: number;
  km: number;
  minutes: number;
  line: Point[];
  stops: { id: string; gap: number }[];
};
type Trips = {
  km: number;
  baseline: number | null;
  deferred: number;
  depotGap: number;
  routes: Run[];
  unserved: string[];
};
type Risk = {
  surface?: { m: number; slope: number };
  id: string;
  label: string;
  score: number;
  ward: string;
  x: number;
  y: number;
  cases: string[];
  factors: Record<string, number>;
};
type Brief = {
  assets: Risk[];
  rain: number;
  routes: string[] | null;
  inspected: string[];
  inspection?: { id: string; reason: string; gap: number };
  first: { inspect?: boolean; id?: string; roads: number; cost: number };
};
type Props = {
  api: Api;
  data: Data;
  local: boolean;
  refresh: () => Promise<void>;
  open: (id: string, vehicle?: number) => void;
  go: (tab: string, value?: string) => void;
  paint: (p: Point[], pin?: Point) => void;
  tab: string;
};
const tabs = ["Storm desk", "Smart bins", "Street routes"];
export default function Dispatch({
  api,
  data,
  local,
  refresh,
  open,
  go,
  paint,
  tab,
}: Props) {
  const [error, say] = useState(""),
    [busy, wait] = useState(false),
    [bins, save] = useState<Bin[]>(),
    [trips, set] = useState<Trips>(),
    [brief, update] = useState<Brief>(),
    [rain, change] = useState(85),
    [source, from] = useState("Scenario"),
    [selected, choose] = useState(0);
  const [clock, tick] = useState(0);
  useEffect(() => {
    if (tab !== "Smart bins") return;
    let live = true;
    const timer = setInterval(() => tick(Date.now() / 1000), 10000);
    api<Bin[]>("/bins")
      .then((b) => {
        if (live) {
          save(b);
          tick(Date.now() / 1000);
        }
      })
      .catch((e) => {
        if (live) say(e.message);
      });
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [tab, api]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    say("");
    try {
      await fn();
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function read() {
    save(await api<Bin[]>("/bins"));
    tick(Date.now() / 1000);
    await refresh();
  }
  function locate(i: number, p: Trips) {
    choose(i);
    paint(p.routes[i]?.line || []);
  }
  const [efficiency, fuel] = useState(4),
    [factor, carbon] = useState(2.68);
  const saved =
    trips && trips.baseline !== null
      ? Math.max(0, trips.baseline - trips.km)
      : 0;
  const eligible = data.cases.filter(
    (c) =>
      c.status === "Verified" &&
      (!c.duplicate || c.separate) &&
      !["Road damage", "Public transit", "Other civic issue"].includes(
        c.category,
      ),
  );
  const route = trips?.routes[selected];
  const first = brief?.first.id || brief?.inspection?.id;
  const incident = data.cases.find((c) => c.id === first);
  return (
    <div className="dispatch stack">
      <div className="dispatchTabs">
        {tabs.map((t, i) => {
          const Icon = [CloudRain, Trash2, Route][i];
          return (
            <button
              key={t}
              disabled={busy}
              aria-pressed={tab === t}
              onClick={() => {
                if (tab !== t) go(t);
              }}
            >
              <Icon size={18} />
              {["Storm", "Bins", "Routes"][i]}
            </button>
          );
        })}
      </div>
      <h2>{tab}</h2>
      {tab === "Smart bins" && (
        <>
          <div className="between">
            <small>Pickup at 85% · stale after 15 min</small>
            <button
              className="outline"
              disabled={busy}
              onClick={() => run(read)}
            >
              Refresh bins
            </button>
          </div>
          {bins?.length === 0 && (
            <button onClick={() => go("Assets")}>
              Register a collection point
            </button>
          )}
          {bins?.map((b) => (
            <article className="glassRow stack" key={b.id}>
              <button className="between" onClick={() => paint([], [b.x, b.y])}>
                <span>
                  {b.label} · {b.id}
                </span>
                <strong>{b.fill == null ? "—" : b.fill + "%"}</strong>
              </button>
              <progress
                max={100}
                value={b.fill ?? 0}
                className={(b.fill ?? 0) >= 85 ? "full" : ""}
              />
              <small>
                {b.ward} ·{" "}
                {b.at
                  ? b.source +
                    " · " +
                    new Date(b.at * 1000).toLocaleTimeString() +
                    " " +
                    (clock - b.at > 900 ? "· Stale" : "")
                  : "Awaiting sensor"}
              </small>
              {b.eta != null && b.at && clock - b.at <= 900 && (
                <small>At this rate · 85% in about {b.eta} h</small>
              )}
              {b.job && (
                <button className="outline" onClick={() => open(b.job!.id)}>
                  {b.job.id} · {b.job.status}
                  <ArrowRight size={15} />
                </button>
              )}
              {local && !data.user.scope && (
                <div className="row">
                  <small>Simulate</small>
                  {[92, 15].map((fill) => (
                    <button
                      className="outline"
                      disabled={busy}
                      key={fill}
                      onClick={() =>
                        run(async () => {
                          await api("/bins/sample", {
                            asset: b.id,
                            fill,
                            at: Math.floor(Date.now() / 1000),
                          });
                          await read();
                        })
                      }
                    >
                      {fill}%
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </>
      )}
      {tab === "Street routes" && (
        <>
          <form
            className="stack"
            onChange={() => {
              set(undefined);
              paint([]);
            }}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              void run(async () => {
                const p = await api<Trips>("/streets/plan", {
                  ...Object.fromEntries(form),
                  ids: form.getAll("ids"),
                });
                set(p);
                locate(0, p);
              });
            }}
          >
            <details>
              <summary>Verified jobs · {eligible.length}</summary>
              <small>Pick up to 12 or leave blank for priority order.</small>
              {eligible.map((c) => (
                <label key={c.id} className="check">
                  <input type="checkbox" name="ids" value={c.id} />
                  {c.id} · {c.category}
                </label>
              ))}
            </details>
            <div className="filters">
              {[
                ["vehicles", "Trucks", 2, 1, 8],
                ["capacity", "Stops / truck", 4, 1, 15],
                ["minutes", "Shift · min", 120, 10, 480],
              ].map(([k, l, v, min, max]) => (
                <label key={k}>
                  {l}
                  <input
                    name={String(k)}
                    type="number"
                    required
                    min={min}
                    max={max}
                    defaultValue={v}
                  />
                </label>
              ))}
            </div>
            <details>
              <summary>Deadlines and ward coverage</summary>
              <small>
                Applies to the selected jobs, up to 12. Zero disables a
                constraint. Allow five minutes per stop.
              </small>
              <div className="filters">
                <label>
                  Urgent work due · min
                  <input
                    type="number"
                    name="urgent_by"
                    required
                    defaultValue={0}
                    min={0}
                    max={480}
                  />
                </label>
                <label>
                  Minimum stops per ward
                  <input
                    type="number"
                    name="ward_floor"
                    required
                    defaultValue={0}
                    min={0}
                    max={12}
                  />
                </label>
              </div>
            </details>
            <details>
              <summary>Depot · change sample coordinates</summary>
              <div className="filters">
                <label>
                  Longitude
                  <input
                    name="x"
                    required
                    type="number"
                    min="80.26"
                    max="80.40"
                    step="any"
                    defaultValue="80.32"
                  />
                </label>
                <label>
                  Latitude
                  <input
                    name="y"
                    required
                    type="number"
                    min="26.425"
                    max="26.535"
                    step="any"
                    defaultValue="26.48"
                  />
                </label>
              </div>
            </details>
            <button disabled={busy || !eligible.length} className="primary">
              Plan street routes
            </button>
          </form>
          {!eligible.length && (
            <button onClick={() => go("Cases")}>Review cases first →</button>
          )}
          {trips && (
            <>
              <div className="glassRow">
                <h3>
                  {trips.km} km · {trips.routes.length} trucks
                </h3>
                {trips.baseline !== null && (
                  <small>
                    {Math.max(0, trips.baseline - trips.km).toFixed(2)} km saved
                    vs separate return trips
                  </small>
                )}
                <p>Depot snap · {trips.depotGap} m</p>
                {trips.routes.length > 0 && (
                  <details>
                    <summary>Estimated savings</summary>
                    <div className="filters">
                      <label>
                        km / litre
                        <input
                          type="number"
                          min="0.1"
                          step="any"
                          value={efficiency}
                          onChange={(e) => fuel(+e.target.value)}
                        />
                      </label>
                      <label>
                        kg CO₂ / litre
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={factor}
                          onChange={(e) => carbon(+e.target.value)}
                        />
                      </label>
                    </div>
                    {efficiency > 0 && factor >= 0 && (
                      <p>
                        {(saved / efficiency).toFixed(1)} L ·{" "}
                        {((saved / efficiency) * factor).toFixed(1)} kg CO₂
                      </p>
                    )}
                    <small>
                      Illustrative inputs · replace with fleet values.
                    </small>
                  </details>
                )}
              </div>
              <div className="row">
                {trips.routes.map((r, i) => (
                  <button
                    className="outline"
                    aria-pressed={selected === i}
                    key={r.vehicle}
                    onClick={() => locate(i, trips)}
                  >
                    Truck {r.vehicle}
                  </button>
                ))}
              </div>
              {route && (
                <>
                  <b>
                    {route.km} km · {route.minutes} min · return included
                  </b>
                  {route.stops.map((s, i) => (
                    <button
                      className="glassRow between"
                      key={s.id}
                      onClick={() => open(s.id, route.vehicle)}
                    >
                      {i + 1}. {s.id} · {s.gap} m to road{" "}
                      <ArrowRight size={18} />
                    </button>
                  ))}
                </>
              )}
              {!!trips.unserved.length && (
                <p>Unserved · {trips.unserved.join(", ")}</p>
              )}
              {!!trips.deferred && (
                <p>{trips.deferred} deferred beyond first 12.</p>
              )}
              <small>
                OSM · 18 km/h, 5 min per stop. Check crew availability and road
                clearance before assigning.
              </small>
            </>
          )}
        </>
      )}
      {tab === "Storm desk" && (
        <>
          <div className="between">
            <label htmlFor="mm">
              {source} · {rain} mm
            </label>
            <button
              disabled={busy}
              className="outline"
              onClick={() =>
                run(async () => {
                  const w = await api<{ rain: number; date: string }>(
                    "/weather",
                  );
                  change(Math.round(w.rain));
                  from("Open-Meteo · " + w.date);
                  update(undefined);
                  paint([]);
                })
              }
            >
              Use forecast
            </button>
          </div>
          <input
            id="mm"
            type="range"
            min={0}
            max={300}
            value={rain}
            onChange={(e) => {
              change(+e.target.value);
              from("Scenario");
              update(undefined);
              paint([]);
            }}
          />
          <button
            disabled={busy}
            className="primary"
            onClick={() =>
              run(async () => {
                const r = await api<Brief>("/storm/brief", { rain });
                update(r);
                const a = r.assets[0];
                paint([], a ? [a.x, a.y] : undefined);
              })
            }
          >
            Assess risk
          </button>
          {brief && (
            <>
              <small>
                Screening score · rain + reports within 350 m + recurrence. Not
                a flood forecast.
              </small>
              {brief.assets.map((a) => (
                <details key={a.id} className="glassRow">
                  <summary>
                    {a.label} · {a.score}/100
                  </summary>
                  <p>{a.ward}</p>
                  {a.surface && (
                    <details>
                      <summary>
                        Surface {a.surface.m} m · {a.surface.slope}% slope
                      </summary>
                      <small>
                        Approximate 90 m cells include buildings and trees.
                        Context only. Drain flow is unknown. Surface derived
                        from Copernicus GLO-30, produced using Copernicus
                        WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence
                        and Space GmbH 2014-2018 provided under COPERNICUS by
                        the European Union and ESA, all rights reserved.
                      </small>
                    </details>
                  )}
                  {Object.entries(a.factors).map(([k, v]) => (
                    <small key={k}>
                      {k} +{v}{" "}
                    </small>
                  ))}
                  <button onClick={() => paint([], [a.x, a.y])}>
                    Locate drain
                  </button>
                  {a.cases.map((id) => (
                    <button key={id} onClick={() => open(id)}>
                      {id} →
                    </button>
                  ))}
                </details>
              ))}
              {!brief.assets.length && (
                <small>No registered drains in scope.</small>
              )}
              <h3>Response plan · modeled grid</h3>
              {first && incident ? (
                <article className="glassRow stack">
                  <b>
                    {first} · {incident.status}
                  </b>
                  <small>
                    {brief.inspection ? (
                      <>
                        Inspect first · {brief.inspection.reason}. Road gap{" "}
                        {brief.inspection.gap} m. Confirm access before planning
                        a visit.
                      </>
                    ) : (
                      <>
                        {brief.first.inspect && "Inspect first · "}
                        {brief.first.roads} modeled road links restored · ₹
                        {brief.first.cost} estimated
                      </>
                    )}
                  </small>
                  <button
                    className="outline"
                    onClick={() => go("Drone Intelligence", first)}
                  >
                    <Radio size={18} />
                    {brief.inspected.includes(first)
                      ? "Inspection approved"
                      : "Inspect this case"}
                  </button>
                  <button className="primary" onClick={() => open(first)}>
                    {brief.inspection || brief.first.inspect
                      ? "Review case →"
                      : "Review & dispatch →"}
                  </button>
                </article>
              ) : (
                <small>No feasible drain intervention.</small>
              )}
              {brief.routes && (
                <button
                  className="outline"
                  onClick={() => go("Smart Transit", brief.routes?.[0])}
                >
                  Bus routes affected · {brief.routes.length}
                </button>
              )}
              <button className="outline" onClick={() => go("Rain checks")}>
                Check completed work →
              </button>
            </>
          )}
        </>
      )}
      {busy && <output>Updating…</output>}
      {error && <output role="alert">{error}</output>}
    </div>
  );
}
