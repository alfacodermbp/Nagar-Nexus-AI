"use client";
import { useRef, useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  UserRound,
  ShieldCheck,
  Truck,
  Landmark,
  ChevronRight,
  MapPinned,
  Bus,
  CalendarDays,
  Bell,
  Phone,
  QrCode,
  ScanLine,
  FilePlus2,
  Search,
} from "lucide-react";
import { preparePhoto } from "./report";
import type { Data, Case } from "./page";

export type Api = <T>(url: string, body?: unknown) => Promise<T>;
export type Asset = {
  id: string;
  label: string;
  kind: string;
  ward: string;
  x: number;
  y: number;
  source: string;
  reviews: { state: string; reviewed: number }[];
  records: { id: string; created: number; status: string }[];
  visits: number[];
  status?: string;
  inspection?: { reviewed: number; state: string };
};
export type Civic = {
  assets: Asset[];
  alerts: {
    title: string;
    ward: string;
    origin: string;
    state: string;
    at: number;
  }[];
  following: { cid: string; category: string; ward: string; status: string }[];
  pickups: { ward: string; service_day: string; at: number }[];
  source: string;
};
export type Watch = {
  id: string;
  asset?: string;
  state: string;
  cleaned: number;
  threshold_mm: number;
  rain_mm: number;
  proof?: string;
  note?: string;
  origin?: string;
};
const date = (t: number) =>
  new Date(t / 1000).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
const labels = [
  [
    "citizen",
    "Citizen",
    "Report a problem and check the fix.",
    "नागरिक",
    "शिकायत दर्ज करें और काम की जाँच करें।",
  ],
  [
    "officer",
    "Municipal Officer",
    "Review issues and send a crew.",
    "नगर अधिकारी",
    "समस्या जाँचें और टीम भेजें।",
  ],
  [
    "worker",
    "Field Worker",
    "View jobs and upload proof of work.",
    "क्षेत्र कर्मचारी",
    "काम देखें और फोटो जमा करें।",
  ],
  [
    "admin",
    "Government Administrator",
    "Compare wards and manage access.",
    "प्रशासक",
    "वार्ड की तुलना और अधिकार प्रबंधन।",
  ],
];
export function Gateway({ hi, go }: { hi: boolean; go: (r: string) => void }) {
  return (
    <div className="gateway">
      <h2>{hi ? "आप कौन हैं?" : "Choose your portal"}</h2>
      {labels.map(([r, label, help, hindi, tip], i) => {
        const Icon = [UserRound, ShieldCheck, Truck, Landmark][i];
        return (
          <button key={r} onClick={() => go(r)}>
            <Icon />
            <span>
              {hi ? hindi : label}
              <small>{hi ? tip : help}</small>
            </span>
            <ChevronRight />
          </button>
        );
      })}
      <small>
        {hi
          ? "बिना ईमेल या पासवर्ड के किसी भी भूमिका पर सीधे जाएँ।"
          : "Click any role for instant access — no email or password needed."}
      </small>
    </div>
  );
}
export function CitizenHome({
  go,
  hi,
  local,
  data,
}: {
  go: (s: string) => void;
  hi: boolean;
  local: boolean;
  data: Data;
}) {
  const choices = [
    [
      "Report",
      "Report an issue",
      "शिकायत दर्ज करें",
      "Voice, photo or text",
      "बोलें, फोटो या विवरण दें",
    ],
    [
      "Cases",
      "Track complaint",
      "शिकायत देखें",
      "View progress or confirm a fix",
      "स्थिति देखें या काम की पुष्टि करें",
    ],
    [
      "Schedule",
      "Garbage collection",
      "कचरा संग्रह",
      "Check pickup times",
      "समय देखें",
    ],
    [
      "Smart Transit",
      "Bus timings",
      "बस का समय",
      "Find stops and arrivals",
      "स्टॉप और बस खोजें",
    ],
    [
      "Phone Services",
      "Call / keypad",
      "फ़ोन सेवा",
      local ? "Try a sample call" : "Calling information",
      "फ़ोन से शिकायत",
    ],
    [
      "Civic alerts",
      "Civic alerts",
      "नगर सूचना",
      "Local notices and followed reports",
      "सूचना और अपडेट",
    ],
    [
      "Drone camera",
      "Drone & webcam",
      "ड्रोन कैमरा",
      "Scan waste and create a report",
      "कचरा देखें और रिपोर्ट करें",
    ],
    [
      "Assets",
      "Scan infrastructure QR",
      "क्यूआर स्कैन करें",
      "Look up a drain or collection point",
      "नाली या कचरा केंद्र खोजें",
    ],
  ];
  return (
    <section className="serviceHome">
      <div className="eyebrow">
        {hi ? "कानपुर" : "KANPUR"} ·{" "}
        {local ? "DEMO" : hi ? "नागरिक सेवा" : "CITIZEN SERVICES"}
      </div>
      <h1>{hi ? "आपको क्या करना है?" : "How can we help?"}</h1>
      <div className="serviceGrid">
        {choices.map(([key, en, h, detail, d], i) => {
          const Icon = [
            FilePlus2,
            Search,
            CalendarDays,
            Bus,
            Phone,
            Bell,
            ScanLine,
            QrCode,
          ][i];
          return (
            <button key={key} onClick={() => go(key)}>
              <Icon />
              <span>
                {hi ? h : en}
                <small>{hi ? d : detail}</small>
              </span>
              <ChevronRight />
            </button>
          );
        })}
      </div>
      {data.cases.length > 0 && (
        <button className="recentCase" onClick={() => go("Cases")}>
          <MapPinned />
          {hi ? "हाल की शिकायत" : "Recent report"} · {data.cases[0].id} ·{" "}
          {data.cases[0].status}
        </button>
      )}
    </section>
  );
}

export function Assets({
  open,
  directory,
  role,
  selected,
  report,
  api,
  refresh,
  hi,
}: {
  open: (id: string) => void;
  directory?: Civic;
  role: string;
  selected: string;
  report: (a: Asset) => void;
  api: Api;
  refresh: () => Promise<void>;
  hi: boolean;
}) {
  const [code, set] = useState(selected),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const items = directory?.assets || [],
    a = items.find((x) => x.id === code.trim().toUpperCase());
  const [url, change] = useState("");
  useEffect(() => {
    queueMicrotask(() =>
      change(location.origin + "/?asset=" + encodeURIComponent(code)),
    );
  }, [code]);
  function download() {
    if (!svg.current || !a) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(svg.current)], {
        type: "image/svg+xml",
      }),
    );
    link.download = a.id + ".svg";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <div className="stack">
      <h2>{hi ? "संपत्ति खोजें" : "Asset register"}</h2>
      <p>
        {hi
          ? "फ़ोन के कैमरे से कोड स्कैन करें या नीचे नंबर भरें।"
          : "Use your phone camera to open a printed code or enter its ID below."}
      </p>
      <input
        aria-label="Asset ID"
        placeholder="DEMO-001"
        value={code}
        onChange={(e) => set(e.target.value.trim().toUpperCase())}
      />
      {a ? (
        <article className="stack assetCard">
          <b>
            {a.source} · {a.id}
          </b>
          <h3>{a.label}</h3>
          <span>
            {a.ward} · {a.status || "No report"}
          </span>
          <p>
            Last inspection ·{" "}
            {a.inspection
              ? date(a.inspection.reviewed) + " · " + a.inspection.state
              : "No inspection recorded"}
          </p>
          <strong>Asset health passport</strong>
          <details>
            <summary>Cleaning history · {a.visits.length} completed</summary>
            <p>
              Estimated labour ₹{250 * a.visits.length} at ₹250 per visit,
              excluding travel.
            </p>
            <p>
              {a.reviews.filter((r) => r.state === "Blocked").length} blocked
              reviews · {a.reviews.length} post-rain checks reviewed
            </p>
            {a.reviews.map((r, i) => (
              <small key={i}>
                {date(r.reviewed)} · {r.state}
              </small>
            ))}
            {a.records.map((r) => (
              <button key={r.id} className="outline" onClick={() => open(r.id)}>
                {r.id} · {r.status} · Evidence &amp; audit ↗
              </button>
            ))}
            <strong>Maintenance dates</strong>
            {a.visits.length ? (
              a.visits.map((t) => <small key={t}>{date(t)}</small>)
            ) : (
              <small>No cleanup recorded</small>
            )}
          </details>
          {role === "citizen" && (
            <button className="primary" onClick={() => report(a)}>
              {hi ? "शिकायत दर्ज करें" : "Report at this asset"}
            </button>
          )}
          {url && <QRCodeSVG value={url} ref={svg} marginSize={4} size={170} />}
          <div className="row">
            <button className="outline" onClick={download}>
              Download QR
            </button>
            <button onClick={() => window.print()}>Print</button>
            <button onClick={() => set("")}>All assets</button>
          </div>
        </article>
      ) : (
        <>
          {code && <small>Check the code or select a match.</small>}
          {items
            .filter((x) =>
              (x.id + " " + x.label + " " + x.ward)
                .toLowerCase()
                .includes(code.toLowerCase()),
            )
            .map((x) => (
              <button className="outline" key={x.id} onClick={() => set(x.id)}>
                {x.id} · {x.label} · {x.ward}
              </button>
            ))}
          {!items.length && <small>No verified assets available.</small>}
        </>
      )}
      {role === "admin" && (
        <details>
          <summary>Register a verified asset</summary>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              wait(true);
              try {
                const result = await api<{ id: string }>(
                  "/assets",
                  Object.fromEntries(f),
                );
                await refresh();
                set(result.id);
                say("Registered " + result.id);
              } catch (e) {
                say((e as Error).message);
              } finally {
                wait(false);
              }
            }}
          >
            <input
              name="label"
              placeholder="Asset name"
              required
              minLength={3}
            />
            <select name="kind">
              <option>Drain</option>
              <option>Collection</option>
              <option>Public</option>
            </select>
            <input
              name="x"
              type="number"
              step="any"
              placeholder="Longitude"
              required
            />
            <input
              name="y"
              type="number"
              step="any"
              placeholder="Latitude"
              required
            />
            <label>
              <input type="checkbox" required /> I verified this asset and
              location.
            </label>
            <button className="primary" disabled={busy}>
              Register asset
            </button>
          </form>
        </details>
      )}
      <output>{message}</output>
    </div>
  );
}
type PlanRow = {
  inspect?: boolean;
  efficiency?: number;
  metres?: number;
  gap?: number;
  id: string | null;
  cost: number;
  minutes: number;
  roads: number;
  coverage: number;
  hospitals: number;
  reason: string;
  risk: number;
  drain: string;
  ward: string;
};
type Plans = {
  base: PlanRow;
  nearest: PlanRow;
  priority: PlanRow;
  oldest: PlanRow;
  best: PlanRow;
  candidates: PlanRow[];
  total: number;
  teams: number;
  omitted: number;
};
export function Rescue({
  api,
  open,
}: {
  api: Api;
  open: (id: string) => void;
}) {
  const [data, set] = useState<Plans>(),
    [busy, wait] = useState(false),
    [msg, say] = useState("");
  return (
    <div className="stack">
      <h2>Which drain first?</h2>
      <small>
        SIMULATED · One visit before the storm. Road links use the CityGraph
        grid. This is not a hydraulic forecast.
      </small>
      <form
        className="stack"
        onChange={() => set(undefined)}
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          say("");
          try {
            set(
              await api<Plans>(
                "/rescue",
                Object.fromEntries(new FormData(e.currentTarget)),
              ),
            );
          } catch (e) {
            say((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <div className="filters">
          {[
            ["rain", "Rain (mm)", 85, 300],
            ["budget", "Budget (₹)", 3000, 1000000],
            ["deadline", "Shift (min)", 120, 480],
            ["workers", "Workers", 2, 3],
            ["vehicles", "Vehicles", 2, 3],
            ["drains", "Clearance (%)", 60, 100],
          ].map(([k, l, v, max]) => (
            <label key={k}>
              {l}
              <input
                name={String(k)}
                type="number"
                min={k === "deadline" ? 1 : 0}
                max={max}
                defaultValue={v}
                required
              />
            </label>
          ))}
        </div>
        <button disabled={busy} className="primary">
          {busy ? "Comparing…" : "Compare drains"}
        </button>
      </form>
      <output>{msg}</output>
      {data && (
        <>
          <strong>
            {data.best.id
              ? "First visit · " + data.best.id
              : "No feasible improvement"}
          </strong>
          <small>
            {data.teams} teams available. We favor hospital access, then
            reachable reports and reopened road segments, with a cost penalty.
            OSM round trip from the sample depot at 18 km/h. ₹250 plus ₹25/km.
            Access gains use a scenario grid.
            {data.best.inspect && (
              <b>
                {" "}
                Inspect first. Confirm the asset, report and road access before
                dispatch.
              </b>
            )}
          </small>
          {(
            [
              ["No action", data.base],
              ["Oldest feasible", data.oldest],
              ["Nearest round trip", data.nearest],
              ["Priority first", data.priority],
              ["Recommended", data.best],
            ] as const
          ).map(([name, x]) => (
            <div className="reportLine" key={name}>
              <b>
                {name} · {x.id || "No trip"}
              </b>
              <p>
                {x.roads} segments restored · {x.hospitals}/2 hospitals
                reachable · {x.coverage}/{data.total} reports reachable
              </p>
              <small>
                Access risk down {x.risk} pp · ₹{x.cost} · {x.minutes} min{" "}
                {x.id && (
                  <>
                    {" "}
                    · {(Number(x.metres) / 1000).toFixed(1)} km · {x.gap} m off
                    road · {x.efficiency} segments per ₹1,000
                  </>
                )}
              </small>
            </div>
          ))}
          {data.omitted > 0 && (
            <small>Showing oldest 80 drains. {data.omitted} omitted.</small>
          )}
          {data.candidates.map((x) => (
            <button
              key={x.id}
              onClick={() => x.id && open(x.id)}
              className="outline"
            >
              {x.id} · {x.drain} ·{" "}
              {x.reason || x.roads + " restored · ₹" + x.cost}
            </button>
          ))}
        </>
      )}
    </div>
  );
}

export function CaseWatch({
  c,
  role,
  api,
  refresh,
  local,
  scoped,
}: {
  c: Case;
  role: string;
  api: Api;
  refresh: () => Promise<void>;
  local: boolean;
  scoped?: boolean;
}) {
  const staff = role === "officer" || role === "admin",
    j = c.checks?.[0];
  const [msg, say] = useState(""),
    [image, photo] = useState(""),
    [note, write] = useState(""),
    [busy, wait] = useState(false),
    [seen, show] = useState("");
  async function post(url: string, body: unknown) {
    wait(true);
    try {
      await api(url, body);
      await refresh();
      say("Saved. Review the updated timeline.");
      photo("");
      write("");
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="stack">
      {c.asset && <b>Asset · {c.asset}</b>}
      {!!c.supporters && (
        <small>{c.supporters} other residents following</small>
      )}
      {staff && c.duplicate && !c.separate && (
        <>
          <label>
            Why is this a separate incident?
            <input value={note} onChange={(e) => write(e.target.value)} />
          </label>
          <button
            disabled={busy || note.trim().length < 5}
            onClick={() => post("/distinct/" + c.id, { note })}
          >
            Confirm separate incident
          </button>
        </>
      )}
      {j && (
        <div className="stack reportLine">
          <h3>Rain inspection · {j.state}</h3>
          <small>
            Cleaned {date(j.cleaned)} · {j.threshold_mm} mm threshold in 24 h
          </small>
          {j.origin && (
            <strong>
              {j.origin} · {j.rain_mm} mm
            </strong>
          )}
          {j.note && <p>{j.note}</p>}
          {staff && !scoped && j.state === "Watching" && (
            <div className="row">
              <button
                disabled={busy}
                className="outline"
                onClick={() => post("/rain/process", {})}
              >
                Check recorded rain
              </button>
              {local && (
                <button
                  disabled={busy}
                  onClick={() =>
                    post("/rain/process", { sample: j.threshold_mm })
                  }
                >
                  Simulate rain
                </button>
              )}
            </div>
          )}
          {role === "worker" && j.state === "Due" && (
            <>
              <label>
                New inspection photo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    photo("");
                    if (f)
                      try {
                        photo(await preparePhoto(f));
                      } catch (e) {
                        say((e as Error).message);
                      }
                  }}
                />
              </label>
              <button
                className="primary"
                disabled={busy || !image}
                onClick={() => post("/rain/" + j.id + "/proof", { image })}
              >
                Send inspection
              </button>
            </>
          )}
          {staff && j.state === "Review" && (
            <>
              <button
                onClick={async () => {
                  try {
                    const [a] = await api<{ url?: string; body?: string }[]>(
                      "/media/" + c.id + "/" + j.proof,
                    );
                    show(a.url || "data:image/jpeg;base64," + a.body);
                  } catch (e) {
                    say((e as Error).message);
                  }
                }}
              >
                Inspect rain evidence
              </button>
              {seen && (
                <>
                  <img alt="After rain" src={seen} />
                  <label>
                    Officer assessment
                    <input
                      value={note}
                      onChange={(e) => write(e.target.value)}
                    />
                  </label>
                  <div className="row">
                    {["Clear", "Blocked", "Retake"].map((verdict) => (
                      <button
                        className="outline"
                        key={verdict}
                        disabled={busy || note.trim().length < 3}
                        onClick={() =>
                          post("/rain/" + j.id + "/review", { verdict, note })
                        }
                      >
                        {verdict}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {c.checks?.slice(1).map((x) => (
            <small key={x.id}>
              {date(x.cleaned)} · {x.state} · {x.note}
            </small>
          ))}
        </div>
      )}
      {msg && <output>{msg}</output>}
    </div>
  );
}

export function Performance({
  data,
  open,
  directory,
}: {
  data: Data;
  open: (id: string) => void;
  directory?: Civic;
}) {
  const active = data.cases.filter(
    (c) => !["Resolved", "Rejected"].includes(c.status),
  );
  const blocked = data.cases.filter((c) =>
    c.checks?.some((t) => t.state === "Blocked"),
  );
  const tasks = data.cases.filter((c) =>
    ["Due", "Review"].includes(c.checks?.[0]?.state || ""),
  );
  const resolved = data.cases.filter(
    (c) => c.status === "Resolved" && c.deadline,
  );
  const onTime = resolved.filter(
    (c) =>
      c.history.filter((h) => h.status === "Resolved").at(-1)?.at! <=
      c.deadline!,
  );
  const wards = [...new Set(data.cases.map((c) => c.ward))];
  const services = [...new Set(data.cases.map((c) => c.category))];
  return (
    <div className="stack">
      <h2>Service performance</h2>
      <div className="metrics">
        <div>
          <strong>{active.length}</strong>Open
        </div>
        <div>
          <strong>{tasks.length}</strong>Rain checks
        </div>
        <div>
          <strong>{blocked.length}</strong>Repeat cases
        </div>
      </div>
      <p>
        Resolved within deadline · {onTime.length}/{resolved.length} with a
        recorded target
      </p>
      <p>
        {data.vehicles.filter((v) => v.available).length} vehicles available ·{" "}
        {data.workers.length} workers · {active.filter((c) => c.worker).length}{" "}
        active cases with a worker
      </p>
      <p>
        Collection coverage ·{" "}
        {
          new Set(
            directory?.pickups
              .filter(
                (p) =>
                  p.service_day ===
                  new Date().toLocaleDateString("sv-SE", {
                    timeZone: "Asia/Kolkata",
                  }),
              )
              .map((p) => p.ward),
          ).size
        }
        /{data.schedules.length} scheduled wards recorded today
      </p>
      <h3>Needs attention</h3>
      {Array.from(
        new Set([...tasks, ...blocked, ...active.filter((c) => !c.worker)]),
      )
        .slice(0, 12)
        .map((c) => (
          <button key={c.id} onClick={() => open(c.id)}>
            {c.id} · {c.category} · {c.checks?.[0]?.state || c.status}
          </button>
        ))}
      {[
        [wards, "Ward comparison"],
        [services, "Service performance"],
      ].map(([list, title], i) => (
        <details key={String(title)} open={!i}>
          <summary>{String(title)} · resolved / total</summary>
          {(list as string[]).map((k) => {
            const rows = data.cases.filter(
              (c) => (i ? c.category : c.ward) === k,
            );
            return (
              <div className="between reportLine" key={k}>
                <span>{k}</span>
                <b>
                  {rows.filter((c) => c.status === "Resolved").length}/
                  {rows.length}
                </b>
              </div>
            );
          })}
        </details>
      ))}
      <small>
        Categories are service groups. No official department roster is
        connected.
      </small>
      {data.user.role === "admin" && (
        <details>
          <summary>Audit history</summary>
          {data.audit.map((a, i) => (
            <p key={i}>
              {date(a.at)} · {a.event}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}

export function CitizenStart({
  directory,
  hi,
  focus,
}: {
  focus: string;
  directory?: Civic;
  hi: boolean;
}) {
  return (
    <div className="stack">
      <h2>{hi ? "नगर सूचना" : "Civic alerts"}</h2>
      {!directory ? (
        <small>Directory unavailable. Refresh to retry.</small>
      ) : (
        <>
          {directory.following
            .filter((c) => !focus || c.cid === focus)
            .map((c) => (
              <p key={c.cid}>
                {c.category} · {c.ward} · {c.status}
              </p>
            ))}
          {directory.alerts
            .filter((a) => !focus || a.title === focus)
            .map((a, i) => (
              <p key={i}>
                {a.origin} · {a.title} · {a.ward} · {a.state}
              </p>
            ))}
          {!directory.alerts.length && !directory.following.length && (
            <small>
              {hi
                ? "अभी कोई सार्वजनिक सूचना नहीं है।"
                : "No public alerts or followed cases. Refresh to check again."}
            </small>
          )}
        </>
      )}
    </div>
  );
}

export function RainQueue({
  data,
  open,
  api,
  local,
  refresh,
}: {
  data: Data;
  open: (id: string) => void;
  api: Api;
  local: boolean;
  refresh: () => Promise<void>;
}) {
  const [msg, say] = useState(""),
    [busy, wait] = useState(false);
  const checks = data.cases.filter((c) =>
    ["Watching", "Due", "Review"].includes(c.checks?.[0]?.state || ""),
  );
  async function check(sample?: number) {
    wait(true);
    try {
      await api("/rain/process", { sample });
      await refresh();
      say("Check complete. Open a case for inspection details.");
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="stack">
      <h2>Rain checks · {checks.length}</h2>
      <p>
        Completed drain jobs need fresh evidence after heavy rain. Open a case
        to review it.
      </p>
      {!data.user.scope && (
        <>
          <button disabled={busy} className="primary" onClick={() => check()}>
            Check recorded rain
          </button>
          {local && (
            <button disabled={busy} onClick={() => check(35)}>
              Simulate 35 mm
            </button>
          )}
        </>
      )}
      <output>{msg}</output>
      {checks.map((c) => (
        <button key={c.id} className="outline" onClick={() => open(c.id)}>
          {c.id} · {c.ward} · {c.checks?.[0].state}
        </button>
      ))}
    </div>
  );
}
