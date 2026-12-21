import { useEffect, useState, useRef } from "react";
import type { Position, Point } from "./twin";

type Client = <T>(path: string, body?: unknown) => Promise<T>;
export type Road = {
  line: Point[];
  km: number;
  startGap: number;
  endGap: number;
};
export function Street({
  id,
  worker,
  active,
  api,
  draw,
  origin,
}: {
  id: string;
  worker: boolean;
  active: boolean;
  api: Client;
  draw: (r?: Road) => void;
  origin?: Point;
}) {
  const [sharing, toggle] = useState(false),
    [message, note] = useState(""),
    [progress, wait] = useState(false);
  const client = useRef(api);
  useEffect(() => {
    client.current = api;
  }, [api]);
  const path = "/complaints/" + id;
  useEffect(() => {
    if (!sharing || !active || !worker || !navigator.geolocation) return;
    let last = 0,
      alive = true;
    let pending: Promise<unknown> = Promise.resolve();
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (!alive || Date.now() - last < 15000) return;
        last = Date.now();
        pending = client
          .current(path + "/position", {
            x: coords.longitude,
            y: coords.latitude,
            accuracy: coords.accuracy,
          })
          .then(() => {
            if (alive) note("GPS shared at " + new Date().toLocaleTimeString());
          })
          .catch(() => {
            if (alive) {
              note(
                "GPS unavailable. Check signal, service area and connection.",
              );
              toggle(false);
            }
          });
      },
      () => {
        if (alive) {
          toggle(false);
          note("Location permission or signal unavailable.");
        }
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 },
    );
    return () => {
      alive = false;
      navigator.geolocation.clearWatch(watch);
      void pending
        .then(() => client.current(path + "/stop", {}))
        .catch(() => {});
    };
  }, [sharing, worker, active, path]);
  async function route(gps: boolean) {
    wait(true);
    note("");
    draw();
    try {
      const pos = gps
        ? await new Promise<Point>((ok, fail) =>
            navigator.geolocation.getCurrentPosition(
              (p) => ok([p.coords.longitude, p.coords.latitude]),
              () => fail(Error("GPS unavailable. Tap the map to set a start.")),
              { timeout: 12000 },
            ),
          )
        : origin;
      if (!pos) return;
      const result = await api<Road>(path + "/road", { x: pos[0], y: pos[1] });
      draw(result);
    } catch (e) {
      note(e instanceof Error ? e.message : "Route unavailable");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="field stack">
      <strong>Street directions</strong>
      <small>Tap the map for a start or use your current GPS location.</small>
      <div className="row">
        <button
          className="outline"
          disabled={!origin || progress}
          onClick={() => route(false)}
        >
          Route from pin
        </button>
        <button disabled={progress} onClick={() => route(true)}>
          Route from GPS
        </button>
      </div>
      {worker && active && (
        <>
          <button
            className={sharing ? "primary" : "outline"}
            onClick={() => {
              note("");
              toggle(!sharing);
            }}
          >
            {sharing ? "Stop sharing" : "Share work GPS"}
          </button>
          <small>
            Shares device location with officers for this assignment while this
            view is open. Fixes disappear after five minutes. Use test locations
            in demo mode.
          </small>
        </>
      )}
      <small role="status">{progress ? "Finding street path…" : message}</small>
    </div>
  );
}
export function Fleet({
  api,
  show,
  positions,
  select,
}: {
  api: Client;
  show: (rows: Position[]) => void;
  positions: Position[];
  select: (id: string) => void;
}) {
  const client = useRef(api);
  const [status, set] = useState("Checking positions…");
  useEffect(() => {
    client.current = api;
  }, [api]);
  useEffect(() => {
    let active = true,
      timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const rows = await client.current<Position[]>("/positions");
        if (active) {
          show(rows);
          set("Updated " + new Date().toLocaleTimeString());
        }
      } catch {
        if (active) {
          show([]);
          set("GPS feed unavailable");
        }
      }
      if (active) timer = setTimeout(load, 30000);
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
      show([]);
    };
  }, [show]);
  return (
    <>
      <h2>Field GPS</h2>
      <small>
        {status} · Updates every 30 seconds. Worker devices with active
        assignments only.
      </small>
      {!positions.length && <p>No recent positions shared.</p>}
      {positions.map((f) => (
        <button key={f.id} className="case" onClick={() => select(f.id)}>
          V{f.vehicle} · {f.id}
          <small>
            ±{Math.round(f.accuracy)} m ·{" "}
            {new Date(f.at / 1000).toLocaleTimeString()}
          </small>
        </button>
      ))}
    </>
  );
}
type Flow = { dates: string[]; flow: number[]; lat: number; lon: number };
export function River({ api }: { api: Client }) {
  const [r, save] = useState<Flow>(),
    [state, set] = useState("");
  return (
    <div className="field stack">
      <button
        onClick={async () => {
          set("Loading…");
          try {
            save(await api<Flow>("/river"));
            set("");
          } catch {
            set("Forecast unavailable");
          }
        }}
        disabled={state === "Loading…"}
      >
        Ganga discharge outlook ↗
      </button>
      {state}
      {r && (
        <>
          <small>
            Open-Meteo / GloFAS · Model cell {r.lat.toFixed(3)},{" "}
            {r.lon.toFixed(3)}. Daily river flow. This does not predict street
            flooding or issue a safety alert.
          </small>
          {r.dates.map((d, i) => (
            <div className="between" key={d}>
              {d}
              <b>{r.flow[i].toFixed(1)} m³/s</b>
            </div>
          ))}
          <a
            href="https://open-meteo.com/en/docs/flood-api"
            target="_blank"
            rel="noreferrer"
          >
            Forecast methodology ↗
          </a>
        </>
      )}
    </div>
  );
}
export function Share({ id, status }: { id: string; status: string }) {
  const text = encodeURIComponent("Nagar Nexus · " + id + " · " + status);
  return (
    <details className="field">
      <summary>Share status or contact the city</summary>
      <p>
        Review the case ID and status in your messaging app before sending. No
        photographs or address included.
      </p>
      <div className="row">
        <a href={"sms:?body=" + text}>SMS ↗</a>
        <a
          href={"https://wa.me/?text=" + text}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp ↗
        </a>
      </div>
      <p>Official complaints require a separate submission.</p>
      <div className="row">
        <a
          href="https://www.jansunwai.up.nic.in/onlineComplaint"
          target="_blank"
          rel="noreferrer"
        >
          UP Jansunwai ↗
        </a>
        <a href="tel:1533">Kanpur helpline 1533</a>
      </div>
    </details>
  );
}
