"use client";
import {CaptureInbox,useInbox} from "./capture-inbox";
import Judge from "./judge";
import Dispatch from "./dispatch";
import { ToolGuide, guidance } from "./tool-guide";
import {
  Gateway,
  RainQueue,
  CitizenHome,
  Assets,
  Rescue,
  CaseWatch,
  CitizenStart,
  Performance,
  type Asset,
  type Civic,
  type Watch,
} from "./civic";
import type { Draft as CameraDraft } from "./waste-capture";
import { Camera, GlobalAlerts } from "./sky-camera";
import { useState, useEffect, useRef } from "react";
import { Fleet, Street, Share, River, type Road } from "./field";
import type { Position } from "./twin";
import FieldPack from "./pack";
import {Guest,type Note} from "./guest";
import Report from "./report";
import Copilot, { type Reply } from "./assistant";
import { outbox, type Pending } from "./outbox";
import dynamic from "next/dynamic";
import {
  ArrowUpRight,
  ArrowRight,
  MapPin,
  Sun,
  Moon,
  CloudRain,
  LogOut,
  RefreshCw,
  Mic,
  Network,
  Truck,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Menu,
  PanelLeft,
  SlidersHorizontal,
  Download,
  Printer,
  Briefcase,
  Compass,
  GitBranch,
  Activity,
  History,
  Sliders,
  BarChart3,
  Bot,
  Calendar,
  Bell,
  Shield,
  FilePlus2,
  Bus,
  Phone,
  Route,
  ClipboardList,
  Clock,
} from "lucide-react";
import type { LabResult } from "./lab";
const Lab = dynamic(() => import("./lab").then((m) => m.Lab));
const Replay = dynamic(() => import("./lab").then((m) => m.Replay));
const fixtures = process.env.NAGAR_FIXTURES==="yes";
const loginKey="nagar-auth-v2";
async function hostedAuth(){
 const {createClient}=await import("@supabase/supabase-js");
 return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{
 auth:{persistSession:true,storage:window.sessionStorage,storageKey:loginKey,autoRefreshToken:true,detectSessionInUrl:false}
 }).auth;
}
function Landing({
  hi,
  go,
  demo,
  busy,
}: {
  busy: boolean;
  hi: boolean;
  go: (role: string) => void;
  demo: (role?: string, target?: string) => void;
}) {
  const [explore, showTransit] = useState(false);
  const [rain, set] = useState(65),
    [result, save] = useState<{ rain: number; before: Plan; after: Plan }>(),
    [cleared, switchMap] = useState(false),
    [failed, fail] = useState(false),
    [retry, reload] = useState(0);
  const pair = result?.rain === rain ? result : undefined;
  const plan = pair?.[cleared ? "after" : "before"];
  useEffect(() => {
    const c = new AbortController();
    const timer = setTimeout(async () => {
      async function preview(blockage: number) {
        const r = await fetch(base + "/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rain, blockage }),
          signal: c.signal,
        });
        if (!r.ok) throw Error();
        return { ...(await r.json()), routes: [] };
      }
      try {
        const [before, after] = await Promise.all([preview(55), preview(15)]);
        if (!c.signal.aborted) {
          save({ rain, before, after });
          fail(false);
        }
      } catch {
        if (!c.signal.aborted) fail(true);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [rain, retry]);
  return (
    <>
      <section className="entry">
        <div className="entryIntro">
          <div className="eyebrow">
            {hi ? "कानपुर नगर सेवाएँ" : "KANPUR · CIVIC SERVICES"}
          </div>
          <h1>
            {hi ? "अपने शहर की" : "Your city,"}
            <br />
            <em>{hi ? "देखभाल करें।" : "one task at a time."}</em>
          </h1>
          <p>
            {hi
              ? "फ़ोटो या आवाज़ से शिकायत करें, सफ़ाई की प्रगति देखें और बस का समय जानें।"
              : "Report a problem, follow the cleanup or check your next bus. Choose your role to sign in."}
          </p>
          <button className="primary" disabled={busy} onClick={() => demo()}>
            {hi ? "डेमो देखें" : "Launch demo"} <ArrowRight />
          </button>
          <small>
            {hi
              ? "बिना खाते के चारों भूमिकाएँ आज़माएँ।"
              : "No sign-in · Four roles · Sample data only"}
          </small>
          <a href="#storm">
            {hi ? "बारिश का असर देखें" : "Explore the storm simulation"} ↓
          </a>
        </div>
        <Gateway hi={hi} go={go} />
      </section>
      <section className="storm" id="storm">
        <article>
          <div className="eyebrow">
            <CloudRain /> KANPUR · STORM PLANNING
          </div>
          <h1>
            Clear the drains.
            <br />
            <em>Keep roads open.</em>
          </h1>
          <p>
            See how a blocked drain affects travel in Kanpur. Change the
            rainfall, compare two cleanup scenarios, then try dispatching a
            crew.
          </p>
          <div className="quickStart">
            <strong>
              Try a task <small>No login required</small>
            </strong>
            {[
              [
                "Report an issue",
                "Speak or upload photos",
                "citizen",
                "Report",
              ],
              [
                "Inspect with AI",
                "Check a camera or video",
                "officer",
                "Drone Intelligence",
              ],
              [
                "Plan a cleanup",
                "Compare six crew plans",
                "officer",
                "FutureLab",
              ],
            ].map(([title, hint, role, target]) => (
              <button
                key={target}
                disabled={busy}
                onClick={() => demo(role, target)}
              >
                <span>{title}</span>
                <small>{hint}</small>
                <ArrowUpRight />
              </button>
            ))}
          </div>
          <a
            className="tourLink"
            href="/ps04-tour.mp4"
            target="_blank"
            rel="noreferrer"
          >
            Watch the 2:24 walkthrough <ArrowUpRight size={15} />
          </a>
        </article>
        <div className="atlas">
          <div className="between">
            Kanpur simulation{" "}
            <button
              className="stormPreset"
              onClick={() => {
                fail(false);
                set(rain === 85 ? 65 : 85);
                switchMap(false);
              }}
            >
              <CloudRain />
              {rain === 85 ? "Reset to 65 mm" : "Test an 85 mm storm"}
            </button>
          </div>
          <div
            className="stormChoice"
            role="group"
            aria-label="Compare drain blockage"
          >
            {[false, true].map((v) => (
              <button
                key={String(v)}
                aria-pressed={cleared === v}
                onClick={() => switchMap(v)}
              >
                <span>{v ? "After cleanup" : "Before cleanup"}</span>
                <strong>
                  {pair ? pair[v ? "after" : "before"].closed.length : "..."}{" "}
                  <small>closures</small>
                </strong>
                <span className="hospitalCount">
                  {pair ? pair[v ? "after" : "before"].hospitals : "..."} of 2
                  hospitals reachable
                </span>
              </button>
            ))}
          </div>
          <div className="scene">
            <Twin hero plan={plan} />
          </div>
          <label>
            Rainfall {rain} mm{" "}
            <strong>
              {plan
                ? plan.closed.length + " road closures"
                : failed
                  ? "Unavailable"
                  : "Updating..."}
            </strong>
            <input
              aria-label="Rainfall"
              type="range"
              max="150"
              value={rain}
              onChange={(e) => {
                fail(false);
                set(+e.target.value);
              }}
            />
          </label>
          <div className="stormReadout" aria-live="polite">
            {failed ? (
              <button
                onClick={() => {
                  fail(false);
                  reload((n) => n + 1);
                }}
              >
                Retry comparison
              </button>
            ) : pair ? (
              <strong>
                {pair.before.closed.length === pair.after.closed.length
                  ? "Same number of closures in both scenarios"
                  : pair.before.closed.length -
                    pair.after.closed.length +
                    " fewer closed road segments after cleanup"}
              </strong>
            ) : (
              <strong>Comparing road access...</strong>
            )}
            <small>
              Simulation only. Coral roads close in the model. Compare hospital
              access from the depot at 55% and 15% starting blockage.
            </small>
          </div>
        </div>
      </section>
      <section id="workflow" className="workflow">
        <div className="eyebrow">HOW IT WORKS</div>
        <h2>Follow one report to resolution.</h2>
        <div className="steps">
          {[
            {
              icon: Mic,
              label: "Report",
              title: "Citizen",
              text: "Speak in Hindi or English, confirm the pin and add photos. AI suggests a category.",
            },
            {
              icon: Network,
              label: "Prioritize",
              title: "Officer",
              text: "Verify the issue. Compare cost, coverage and road access in FutureLab before assigning a crew.",
            },
            {
              icon: Truck,
              label: "Clean up",
              title: "Worker",
              text: "Find a street route, record progress offline and attach a cleanup photo.",
            },
            {
              icon: CheckCircle2,
              label: "Verify",
              title: "Officer + citizen",
              text: "Review both sets of photos. The citizen confirms the fix or asks for another look.",
            },
          ].map(({ icon: Icon, label, title, text }, i) => (
            <article key={label}>
              <div className="between">
                <Icon />
                <small>
                  {i + 1}. {title}
                </small>
              </div>
              <h3>{label}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <div className="tour">
          <div>
            <strong>Try the full workflow</strong>
            <small>
              Switch roles in the guide bar. Try keypad as a citizen, then open
              Command Center as an officer. Only use sample photos.
            </small>
          </div>
          <button className="primary" disabled={busy} onClick={() => demo()}>
            Start guided tour <ArrowRight />
          </button>
        </div>
        <div id="city-preview" className="tour">
          <div>
            <strong>From blocked drain to bus delay</strong>
            <p>
              Residents can report by phone. Officers can link inspection
              photos, test diversions and track cleanup. Explore two simulated
              bus routes without signing in.
            </p>
          </div>
          <button
            aria-expanded={explore}
            className="outline"
            onClick={() => showTransit(!explore)}
          >
            {explore ? "Close transit" : "Preview transit"}
          </button>
        </div>
        {explore && (
          <Operations
            api={async <T,>() => {
              const r = await fetch(base + "/preview/transit");
              if (!r.ok) throw Error("Simulation unavailable");
              return r.json() as Promise<T>;
            }}
            role="visitor"
            demo={false}
            cases={[]}
            open={() => {}}
            refresh={async () => {}}
            start="Smart Transit"
          />
        )}
        <div id="sources">
          <h3>What the map shows</h3>
          <p>
            Street routes use OpenStreetMap. Historical DataMeet wards cover
            part of Kanpur. The rainfall slider changes a simulated grid. Its
            red lines are hypothetical closures. They do not indicate current
            road conditions.
          </p>
          <div className="row">
            <a href="https://www.openstreetmap.org/copyright">
              OpenStreetMap ↗
            </a>
            <a href="https://github.com/datameet/Municipal_Spatial_Data/tree/master/Kanpur">
              DataMeet ↗
            </a>
            <a href="https://open-meteo.com/en/docs/flood-api">Open-Meteo ↗</a>
          </div>
        </div>
      </section>
    </>
  );
}

import type { Pin, Point, Plan } from "./twin";
const Twin = dynamic(() => import("./twin"), {
  ssr: false,
  loading: () => <div className="animate-pulse">Loading Kanpur…</div>,
});
const Operations = dynamic(() => import("./operations"), { ssr: false });
const Trends = dynamic(() => import("./trend"), { ssr: false });
const base =
  (process.env.NAGAR_SAME_ORIGIN === "yes"
    ? ""
    : process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000") +
  "/api/v1";
export type Case = Pin & {
  asset?: string;
  checks?: Watch[];
  supporters?: number;
  separate?: boolean;
  quality?: string;
  channel?: string;
  deadline?: number;
  ward: string;
  status: string;
  created: number;
  description: string;
  history: { status: string; note: string; at: number }[];
  photos: string[];
  assessment: string;
  duplicate?: string;
  worker: string;
  vehicle: number;
};
type Person = { id: string; role: string; scope?: string };
export type Data = {
  asOf: number;
  user: Person;
  cases: Case[];
  schedules: { ward: string; slot: string }[];
  workers: Person[];
  vehicles: { id: number; available: number }[];
  scores: { ward: string; score: number | null; metrics: number[] }[];
  trend: { ward: string; score: number; at: number }[];
  audit: { actor: string; event: string; at: number }[];
  people: Person[];
};
const stamp = (n: number) =>
  new Date(n / 1000).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
const parameters = {
  rain: 90,
  blockage: 55,
  waste: 60,
  closures: 0,
  vehicles: 2,
  workers: 2,
  cleanup: 40,
  drains: 60,
  capacity: 5,
  deadline: 120,
};
const labels = [
  "Rainfall (mm)",
  "Drain blockage %",
  "Accumulation %",
  "Forced closures",
  "Vehicles",
  "Workers",
  "Waste removed %",
  "Drains cleared %",
  "Stops per truck",
  "Time limit (min)",
];
const steps: Record<string, string[]> = {
  Submitted: ["Under Review", "Escalated"],
  "Under Review": ["Verified", "Rejected", "Escalated"],
  Verified: ["Assigned"],
  Completed: ["Citizen Verification", "Reopened"],
  Disputed: ["Reopened"],
  Reopened: ["Under Review"],
  Escalated: ["Under Review"],
};
const roles = ["citizen", "officer", "worker", "admin"];
export default function Page() {
  const [queue, queued] = useState<Pending[]>([]),
    [offline, disconnect] = useState(false);
  const owner = useRef(""),
    syncButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const online = () => {
      disconnect(false);
      syncButton.current?.click();
    };
    const lost = () => disconnect(true);
    if (!navigator.onLine) lost();
    window.addEventListener("online", online);
    window.addEventListener("offline", lost);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", lost);
    };
  }, []);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    if (queue.length) window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [queue.length]);
  async function flush() {
    let pending = queue;
    const server = await api<Data>("/complaints");
    for (const item of queue) {
      const row = server.cases.find((c) => c.id === item.id);
      if (!row)
        throw Error(
          "Assignment changed. Review the queue before discarding it.",
        );
      if (row.status !== item.status) {
        if (
          row.status !==
          (item.status === "Completed" ? "In Progress" : "Assigned")
        )
          throw Error("Case changed. Refresh and review before discarding.");
        await api("/complaints/" + item.id + "/status", item);
        row.status = item.status;
      }
      pending = pending.slice(1);
      queued(await outbox(owner.current, pending));
    }
    await refresh();
  }
  const [overlay, paint] = useState<{ line: Point[]; pin?: Point }>({
    line: [],
  });
  const [road, draw] = useState<Road>(),
    [origin, start] = useState<Point>(),
    [positions, showPositions] = useState<Position[]>([]);
  const [comparison, checkPhoto] = useState("");
  const guideRequests = useRef<AbortController | null>(null),
    demoOwner = useRef(""),
    trial = useRef(""),
    [judge, guide] = useState(false);
  const [light, theme] = useState(true),
    [health, config] = useState<{
      demo: boolean;
      supabase: boolean;
      hosted: boolean;
      categories: string[];
      vision: boolean;
    }>(),
    [portal, P] = useState(""),
    [name, N] = useState(""),
    [password, W] = useState(""),
    [register, Reg] = useState(false),
    [data, D] = useState<Data>(),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [tab, T] = useState("Cases"),
    [id, I] = useState(""),
    [pos, X] = useState<Point>([80.32, 26.48]),
    [image, F] = useState(""),
    [photos, J] = useState<Record<string, string>>({}),
    [note, O] = useState(""),
    [filters, Q] = useState<Record<string, string>>({}),
    [side, H] = useState(true),
    [menu, openMenu] = useState(false),
    [sidebarOpen, setSidebarOpen] = useState(true),
    [showAllCases, setShowAllCases] = useState(false),
    menuRef = useRef<HTMLDivElement>(null),
    [params, S] = useState(parameters),
    [sim, M] = useState<{ before: Plan; after: Plan }>(),
    [after, A] = useState(true),
    [worker, U] = useState(""),
    [vehicle, V] = useState(1),
    [priority, Y] = useState("Normal");
  const [hi, setHi] = useState(false),
    [directory, setDirectory] = useState<Civic>(),
    [target, setTarget] = useState(""),
    [linked, link] = useState<Asset>(),
    [qr, setQR] = useState(""),
    [banner, setBanner] = useState("");
  useEffect(() => {
    queueMicrotask(() => {
      const code = new URLSearchParams(location.search).get("asset") || "";
      if (/^(DEMO|KN)-[A-F0-9]{3,16}$/.test(code)) setQR(code);
      try {
        setHi(localStorage.getItem("nagar-lang") === "hi");
      } catch {}
    });
  }, []);
  const token = useRef("");
  const sessionAuth = useRef<
    import("@supabase/supabase-js").SupabaseClient["auth"] | null
  >(null);
  async function api<T>(path: string, body?: unknown): Promise<T> {
    if (judge && !trial.current)
      throw new DOMException("Guide closed", "AbortError");
    const auth = sessionAuth.current;
    if (auth && token.current) {
      const { data, error } = await auth.getSession();
      if((error || !data.session) && auth===sessionAuth.current && !fixtures){
        sessionStorage.removeItem(loginKey+":role");sessionStorage.removeItem(loginKey);window.location.reload();
      }
      if (error || !data.session || auth !== sessionAuth.current)
        throw Error("Session expired. Please sign in again.");
      token.current = data.session.access_token;
    }
    const r = await fetch(base + path, {
      signal:
        trial.current && path !== "/guide/end"
          ? guideRequests.current?.signal
          : undefined,
      headers: {
        "Content-Type": "application/json",
        ...(trial.current ? { "X-Nagar-Trial": trial.current } : {}),
        Authorization: "Bearer " + token.current,
      },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
    if(r.status===401 && auth && auth===sessionAuth.current && !fixtures){
       sessionStorage.removeItem(loginKey);sessionStorage.removeItem(loginKey+":role");window.location.reload();
    }
    if (!r.ok) {
      const body = await r.json().catch(() => null);
      throw Error(
        body?.detail ||
          (r.status === 413
            ? "Upload too large. Try smaller photos."
            : "Request failed. Please retry."),
      );
    }
    if (path === "/alerts/stream") {
      const row = (await r.text())
        .split("\n")
        .find((x) => x.startsWith("data: "));
      if (!row) throw Error("Alert feed unavailable");
      return JSON.parse(row.slice(6));
    }
    return r.json();
  }
  async function act(fn: () => Promise<void>) {
    B(true);
    E("");
    try {
      await fn();
    } catch (e) {
      E(e instanceof Error ? e.message : "Try again");
    } finally {
      B(false);
    }
  }
  const asOf = data?.asOf ?? 0;
  async function refresh(expectedRole?: string) {
    const session = sessionAuth.current,
      current = token.current;
    const next = await api<Data>("/complaints");
    if (current!==token.current && !session) return;
    if(session && session!==sessionAuth.current)return;
    if(session && !expectedRole && data && next.user.role!==data.user.role){
      sessionStorage.removeItem(loginKey+":role");window.location.reload();throw Error("Access changed. Sign in again.");
    }
    if (expectedRole && next.user.role !== expectedRole) {
      token.current = "";
      sessionAuth.current = null;
      if (session) void session.signOut({ scope: "local" }).catch(() => {});
      throw Error(
        "Account role does not match this portal. Choose the correct role.",
      );
    }
    const directoryData = await api<Civic>("/civic").catch(() => undefined);
    if (
      session === sessionAuth.current &&
      token.current &&
      (session || current === token.current)
    ) {
      if (next.user.role === "worker") {
        owner.current =
          (sessionAuth.current ? "hosted" : demoOwner.current || "demo") +
          ":" +
          next.user.id;
        const unsent = await outbox(owner.current);
        if(session!==sessionAuth.current || (!session && current!==token.current))return;
        queued(unsent);
        if ("serviceWorker" in navigator)
          void navigator.serviceWorker
            .register("/worker-sw.js")
            .catch(() => {});
      }
      setDirectory(directoryData);
      D(next);
      M(undefined);
    }
  }
  useEffect(() => {
    fetch(base + "/health")
      .then((r) => r.json())
      .then(config)
      .catch(() => E("Service unavailable. Please reload and try again."));
  }, []);
  const [useHosted, hosted] = useState(false);
  const local = fixtures && (judge || (health?.demo && !useHosted));
  function portalFor(r: string) {
    const real=!!health?.hosted && !!health?.supabase && !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    hosted(real);
    P(r);
    N(fixtures && health?.demo && !real ? r : "");
    W(fixtures && health?.demo && !real ? "Kanpur!2026" : "");
    Reg(false);
    E("");
  }
  const [transitReport,startTransit]=useState(false);
  const [guest,visit]=useState(false),[guestNote,setNote]=useState<Note>();
  function openGuest(){
    P("");N("");W("");E("");Reg(false);visit(true);
  }
  const inbox=useInbox(guest?"guest":data?(local?"demo:":"live:")+data.user.role+":"+data.user.id:"");
  const [capture,setCapture]=useState<CameraDraft>();
  function newReport(d:CameraDraft){
    select(""); Q({}); setCapture(d); T("Report");
  }
  function select(s: string) {
    startTransit(false);setNote(undefined);
    setCapture(undefined);
    paint({ line: [] });
    setBanner("");
    link(undefined);
    setTarget("");
    draw(undefined);
    start(undefined);
    U("");
    I(s);
    J({});
    checkPhoto("");
    O("");
    F("");
    Y(data?.cases.find((c) => c.id === s)?.priority || "Normal");
    T("Cases");
    H(true);
  }
  const [forecast, setForecast] = useState<{
    temperature: number;
    low: number;
    high: number;
    at: number;
    rain: number;
    date: string;
  }>();
  const [switching, switchRole] = useState(false);
  function demoRole(r: string, target = "Cases") {
    if (!fixtures || busy || switching) return;
    setCapture(undefined);
    switchRole(true);
    void act(async () => {
      const previous = token.current;
      if (!trial.current) {
        sessionAuth.current = null;
        token.current = "";
        demoOwner.current = crypto.randomUUID();
        trial.current = (await api<{ session: string }>("/guide", {})).session;
      }
      guideRequests.current?.abort();
      guideRequests.current = new AbortController();
      token.current = "guide-" + r;
      try {
        await refresh(r);
      } catch (err) {
        token.current = previous;
        if (!judge) {
          trial.current = "";
          demoOwner.current = "";
        }
        throw err;
      }
      hosted(false);
      guide(true);
      N("");
      W("");
      openMenu(false);
      P("");
      Q({});
      select("");
      if (qr && r === "citizen" && target === "Cases") {
        setTarget(qr);
        T("Assets");
        setQR("");
      } else T(r === "citizen" && target === "Cases" ? "Home" : target);
      window.scrollTo(0, 0);
      setForecast(undefined);
      if (r !== "worker") {
        owner.current = "";
        queued([]);
      }
    }).finally(() => switchRole(false));
  }
  function exit() {
    if (busy || switching) return;
    if(!fixtures && sessionAuth.current){
      sessionStorage.removeItem(loginKey+":role");
      if(token.current)void fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+"/auth/v1/logout?scope=local",{method:"POST",keepalive:true,headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,Authorization:"Bearer "+token.current}}).catch(()=>{});
      sessionStorage.removeItem(loginKey);
    }
    inbox.reset();setNote(undefined);visit(false);
    setCapture(undefined);
    queued([]);
    owner.current = "";
    if (sessionAuth.current) {
      void sessionAuth.current.signOut({ scope: "local" }).catch(() => {});
      sessionAuth.current = null;
    } else if (trial.current) {
      guideRequests.current?.abort();
      guideRequests.current = null;
      void api("/guide/end", {}).catch(() => {});
      void outbox(demoOwner.current + ":worker", []).catch(() => {});
      demoOwner.current = "";
      guide(false);
      trial.current = "";
    } else if (token.current) void api("/logout", {}).catch(() => {});
    setForecast(undefined);
    openMenu(false);
    X([80.32, 26.48]);
    token.current = "";
    setDirectory(undefined);
    D(undefined);
    P("");
    select("");
    M(undefined);
    Q({});

    E("");
    U("");
  }
  const restored=useRef(false);
  useEffect(()=>{
    if(fixtures||!health?.hosted||restored.current)return;
    restored.current=true;
    const expected=sessionStorage.getItem(loginKey+":role");
    if(!expected||!roles.includes(expected)||!sessionStorage.getItem(loginKey))return;
    void act(async()=>{
      const auth=await hostedAuth();
      const {data:session}=await auth.getSession();
      if(!session.session)return;
      token.current=session.session.access_token;sessionAuth.current=auth;
      await refresh(expected);select("");if(expected==="citizen")T("Home");
    });
    // Restore once after server capability discovery.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[health?.hosted]);
  const role = data?.user.role,
    staff = role === "officer" || role === "admin";
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") openMenu(false);
    };
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) && !(e.target as Element).closest?.("[aria-label=\"Toggle sidebar\"]"))
        openMenu(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [menu]);
  const filtered =
    data?.cases.filter((c) =>
      Object.entries(filters).every(
        ([k, v]) =>
          !v ||
          (k === "date"
            ? new Date(c.created / 1000 + 19800000).toISOString().startsWith(v)
            : k === "search"
              ? (c.id + c.description + c.ward)
                  .toLowerCase()
                  .includes(v.toLowerCase())
              : c[k as keyof Case] === v),
      ),
    ) || [];
  const record = data?.cases.find((x) => x.id === id);
  const pending = queue.filter((x) => x.id === id).at(-1);
  const c = record && pending ? { ...record, status: pending.status } : record;
  const active = filtered.filter(
    (x) => !["Resolved", "Rejected"].includes(x.status),
  );
  const overdue = (x: Case) =>
    asOf > (x.deadline ?? x.created + 86400000000) / 1000 &&
    !["Resolved", "Rejected"].includes(x.status);
  const plan = after ? sim?.after : sim?.before;
  function file() {
    return (
      <label>
        Photograph · JPEG, PNG, WebP up to 3 MB
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            F("");
            const f = e.target.files?.[0];
            if (!f) return;
            if (f.size > 3100000) return E("Choose a photo below 3 MB");
            const r = new FileReader();
            r.onload = () => F(String(r.result));
            r.readAsDataURL(f);
          }}
        />
      </label>
    );
  }
  function csv() {
    const rows = [
      ["ID", "Ward", "Category", "Priority", "Status", "IST"],
      ...filtered.map((x) => [
        x.id,
        x.ward,
        x.category,
        x.priority,
        x.status,
        stamp(x.created),
      ]),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          rows
            .map((row) => row.map((v) => JSON.stringify(v)).join(","))
            .join("\n"),
        ],
        { type: "text/csv" },
      ),
    );
    a.download = "kanpur.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <CaptureInbox.Provider value={inbox}><main lang={hi ? "hi" : "en"} className={light ? "light citizenTheme" : ""}>
      <header className={data ? "dashHeader" : ""}>
        <div className="row headerLeft">
          {data && (
            <button
              className="iconBtn"
              aria-label="Toggle sidebar"
              aria-expanded={sidebarOpen}
              title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              onClick={() => {
                if (window.matchMedia("(max-width:960px)").matches) openMenu(!menu);
                else setSidebarOpen(!sidebarOpen);
              }}
            >
              <Menu />
            </button>
          )}
          <button
            className="brand"
            onClick={() => {
              if (!data) {
                P("");
                window.scrollTo(0, 0);
              } else {
                select("");
                if (role === "citizen") T("Home");
              }
            }}
          >
            <img alt="" src="/mark.svg" />
            NAGAR NEXUS <b>AI</b>
          </button>
          {data && <span className="rolePill">{role}</span>}
        </div>
        {!data && fixtures && (
          <div className="overviewLinks">
            <a href="#workflow">How it works</a>
            <a href="#sources">Map data</a>
          </div>
        )}
        <div className="row headerRight" inert={switching}>
          {data && staff && (
            <GlobalAlerts key={role} api={api} open={() => T("Alert Center")} />
          )}
          {data && (
            <div className="toolGuideHost">
              <ToolGuide
                key={data.user.id}
                api={api}
                data={data}
                directory={directory}
                hi={hi}
                role={data.user.role}
                local={!!local}
                tab={tab}
                go={(t, value) => {
                  if (
                    t === "Cases" &&
                    value &&
                    data.cases.some((c) => c.id === value)
                  ) {
                    select(value);
                    return;
                  }
                  select("");
                  Q(t === "Cases" && value ? { ward: value } : {});
                  setTarget(value || "");
                  T(t);
                }}
              />
            </div>
          )}
          {data && (
            <button
              className="iconBtn"
              aria-label="Refresh"
              disabled={busy}
              onClick={() => act(refresh)}
            >
              <RefreshCw />
            </button>
          )}
          <span className="city">
            <MapPin size={16} /> Kanpur, UP
          </span>
          <button
            className="language"
            onClick={() => {
              setHi(!hi);
              try {
                localStorage.setItem("nagar-lang", !hi ? "hi" : "en");
              } catch {}
            }}
          >
            {hi ? "English" : "हिन्दी"}
          </button>
          <button
            className="iconBtn"
            aria-label="Toggle theme"
            onClick={() => theme(!light)}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          {data ? (
            <>
              {fixtures && <select className="dataMode" aria-label="Data source" disabled={busy||switching} value={local?"demo":"actual"} onChange={e=>{
                if(!role)return;
                if(e.target.value==="actual"){
                  exit();portalFor(role);
                  hosted(true);N("");W("");
                }else if(window.confirm("Sign out and open demo data for this role?")){
                  exit();demoRole(role);
                }
              }}>
                <option value="actual" disabled={!health?.hosted || !health?.supabase}>Actual data</option>
                <option value="demo">Demo data</option>
              </select>}
              {!judge && <button className="iconBtn" aria-label="Sign out" onClick={exit}>
                <LogOut />
              </button>}
            </>
          ) : (
            guest?<span className="rolePill">{hi?"अतिथि":"Guest"}</span>:<select className="dataMode" aria-label="Sign in by role" value="" disabled={busy} onChange={e=>portalFor(e.target.value)}>
              <option value="" disabled>{hi?"साइन इन":"Sign in"}</option>
              <option value="citizen">Citizen</option>
              <option value="officer">Municipal Officer</option>
              <option value="worker">Field Worker</option>
              <option value="admin">Government Administrator</option>
            </select>
          )}
        </div>
      </header>
      {fixtures && judge && (
        <div className="roleBar">
          <div className="roleTabs" role="group" aria-label="Demo roles">
            {roles.map((r) => (
              <button
                key={r}
                disabled={busy||switching}
                aria-pressed={role === r}
                onClick={() => demoRole(r)}
              >
                {r === "admin"
                  ? "Administrator"
                  : r[0].toUpperCase() + r.slice(1)}
              </button>
            ))}
          </div>
          <div className="roleHint">
            {role === "citizen" && (
              <button onClick={() => T("Phone Services")}>Try keypad</button>
            )}
          </div>
          <div className="roleEnd" inert={switching}>
            <Judge go={demoRole} />
            <button aria-label="End guide" disabled={busy} onClick={exit}>
              End guide
            </button>
          </div>
        </div>
      )}
      {error && (!portal || data) && (
        <button role="alert" className="error" onClick={() => E("")}>
          {error} ×
        </button>
      )}
      {!data ? (
        <>
          {guest?<Guest hi={hi} categories={health?.categories||[]} initial={guestNote}
          api={async <T,>(path:string,body?:unknown)=>{if(path!=="/sky/scan")throw Error("Sign in required");return api<T>("/guest/scan",body)}}
          leave={()=>{if(confirm(hi?"मसौदा हटाएँ?":"Discard guest drafts and return to sign-in?")){visit(false);setNote(undefined);inbox.reset();}}}
          signIn={v=>{setNote(v);portalFor("citizen")}}/>:!fixtures ? <section className="accessGate" aria-label="Nagar Nexus">
          <div className="accessLead">
          <div className="eyebrow"><MapPin size={16}/> {hi?"कानपुर · नगर सेवाएँ":"KANPUR · MUNICIPAL SERVICES"}</div>
          <h1>{hi?"अपने शहर की":"Your city,"}<br/><em>{hi?"देखभाल करें।":"in your hands."}</em></h1>
          <p>{hi?"समस्या की फ़ोटो भेजें, नक्शे पर स्थान चुनें और समाधान देखें।":"Report a problem, mark its location and follow the cleanup from your first photo to the final inspection."}</p>
          </div>
          <div className="portalChoices"><Gateway hi={hi} go={portalFor}/>
          <button className="guestEntry" disabled={busy} onClick={openGuest}>{hi?"अतिथि के रूप में जारी रखें":"Continue as guest"} <ArrowRight/></button>
          <small>{hi?"बिना खाते के कैमरा इस्तेमाल करें और मसौदा बनाएँ।":"Use the camera and draft a report without an account."}</small></div></section> : <Landing
            hi={hi}
            go={portalFor}
            busy={busy}
            demo={(r = "citizen", target) => demoRole(r, target)}
          />}
          {portal && (
            <div className="veil">
              <form
                className="panel login stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (busy || !health) return;
                  act(async () => {
                    sessionAuth.current = null;
                    token.current = "";
                    if (local)
                      token.current = (
                        await api<{ token: string }>(
                          "/auth/" + (register ? "register" : "login"),
                          { name, password },
                        )
                      ).token;
                    else {
                      const auth=await hostedAuth();
                      const res = register
                        ? await auth.signUp({
                            email: name.trim(),
                            password,
                            options: {
                              emailRedirectTo: window.location.origin + "/",
                            },
                          })
                        : await auth.signInWithPassword({
                            email: name.trim(),
                            password,
                          });
                      if(res.error?.code==="invalid_credentials"||res.error?.message==="Invalid login credentials")throw Error(portal==="citizen"?(hi?"ईमेल या पासवर्ड जाँचें। नया खाता बनाएँ या अतिथि के रूप में जारी रखें।":"Check your email and password. New here? Register below and confirm your email, or continue as a guest."):"Check your email and password. Staff accounts must be assigned by an administrator.");
                      if (res.error) throw res.error;
                      if (!res.data.session)
                        throw Error("Confirm your email then sign in");
                      sessionAuth.current = auth;
                      token.current = res.data.session.access_token;
                    }
                    await refresh(register ? "citizen" : portal);
                    if(!local)sessionStorage.setItem(loginKey+":role",register?"citizen":portal);
                    W("");N("");
                    select("");
                    if(guest){visit(false);inbox.reset();if(guestNote){setNote(guestNote);T("Report")}else T("Home");}
                    else if (qr) {
                      setTarget(qr);
                      T("Assets");
                      setQR("");
                    } else if (portal === "citizen" || register) T("Home");
                  });
                }}
              >
                <div className="between loginHead">
                  <span className="eyebrow">
                    {
                      (
                        {
                          citizen: hi ? "नागरिक" : "Citizen",
                          officer: hi ? "नगर अधिकारी" : "Municipal Officer",
                          worker: hi ? "क्षेत्र कर्मचारी" : "Field Worker",
                          admin: hi ? "प्रशासक" : "Government Administrator",
                        } as Record<string, string>
                      )[portal]
                    }
                  </span>
                  <button
                    type="button"
                    className="closeBtn"
                    aria-label="Close"
                    disabled={busy}
                    onClick={() => {
                      P("");
                      E("");
                      N("");
                      W("");
                    }}
                  >
                    ×
                  </button>
                </div>
                {fixtures && !register && (
                  <div className="demoEntry">
                    <button
                      type="button"
                      className="outline"
                      disabled={busy}
                      onClick={() => demoRole(portal)}
                    >
                      {hi ? "बिना लॉगिन डेमो देखें" : "Try demo without signing in"}{" "}
                      <ArrowRight />
                    </button>
                  </div>
                )}
                {error && <output role="alert">{error}</output>}
                <h2>
                  {register
                    ? hi
                      ? "नागरिक पंजीकरण"
                      : "Citizen registration"
                    : hi
                      ? "साइन इन"
                      : "Sign in"}
                </h2>
                {fixtures && health?.demo && health.hosted &&
                  !judge &&
                  health.supabase &&
                  process.env.NEXT_PUBLIC_SUPABASE_URL &&
                  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && (
                    <div className="stack">
                      <button
                        type="button"
                        className="outline"
                        disabled={busy}
                        onClick={() => {
                          if (useHosted) {hosted(false);N(portal);W("Kanpur!2026");}
                          else {
                            hosted(true);
                            N("");
                            W("");
                            Reg(false);
                            E("");
                          }
                        }}
                      >
                        {useHosted ? "Return to demo" : "Use Supabase email"}
                      </button>
                      {useHosted && (
                        <small>
                          {health.hosted
                            ? "Supabase · Hosted cases and private evidence. New accounts start as citizens."
                            : "Citizen preview · Separate local data. Use test data only."}
                        </small>
                      )}
                    </div>
                  )}
                <label>
                  {local ? "Username" : hi ? "ईमेल" : "Email"}
                  <input
                    type={local ? "text" : "email"}
                    required
                    value={name}
                    onChange={(e) => N(e.target.value)}
                  />
                </label>
                <label>
                  {hi ? "पासवर्ड" : "Password"}
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={password}
                    onChange={(e) => W(e.target.value)}
                  />
                </label>
                <button
                  className={register ? "primary" : "outline"}
                  disabled={busy || !health}
                >
                  {register
                    ? hi
                      ? "पंजीकरण"
                      : "Register"
                    : busy
                      ? "…"
                      : hi
                        ? "आगे बढ़ें"
                        : "Continue"}{" "}
                  <ArrowRight />
                </button>
                {!fixtures&&!guest&&<button className="guestEntry" type="button" disabled={busy} onClick={openGuest}>{hi?"अतिथि के रूप में जारी रखें":"Continue as guest"} <ArrowRight/></button>}
                {!judge && portal === "citizen" && (
                  <button
                    type="button"
                    className="linkBtn"
                    onClick={() => {
                      E("");Reg(!register);
                      N("");
                      W("");
                    }}
                  >
                    {register ? "Back to login" : "Register as a citizen"}
                  </button>
                )}
              </form>
            </div>
          )}
        </>
      ) : (
        <>
          {role === "worker" && (
            <div className="row guide" role="status">
              {offline ? "Offline · Keep this tab open" : "Field mode"} ·{" "}
              {queue.length} pending
              <FieldPack
                jobs={data.cases}
                owner={
                  judge
                    ? "guide:worker"
                    : (local ? "demo" : "hosted") + ":" + data.user.id
                }
                queue={queue}
                restore={async (items) =>
                  queued(await outbox(owner.current, items))
                }
              />
              {queue.length > 0 && (
                <>
                  <button
                    disabled={busy}
                    ref={syncButton}
                    onClick={() => act(flush)}
                  >
                    Sync updates
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (confirm("Discard all unsent updates and photos?"))
                        void act(async () => {
                          queued(await outbox(owner.current, []));
                          if (navigator.onLine) await refresh();
                        });
                    }}
                  >
                    Discard queue
                  </button>
                  <small>
                    Keep this tab open until synced. Sign back in here if
                    needed.
                  </small>
                </>
              )}
            </div>
          )}
          <div className="appShell" inert={switching} aria-busy={switching}>
            <div
              className={
                "appSidebar " + (sidebarOpen ? "expanded" : "collapsed")
              }
              ref={menuRef}
            >
              <button
                type="button"
                className="mobileMenuTrigger"
                aria-expanded={menu}
                aria-haspopup="menu"
                onClick={() => openMenu(!menu)}
              >
                <Menu />
                <span>{tab}</span>
                <ChevronDown />
              </button>
              <nav className={"sideNav " + (menu ? "open" : "")} aria-label="Workspace">
                {(
                  [
                    ["Cases", Briefcase],
                    ...(role === "citizen"
                      ? [
                          ["Home", Briefcase],
                          ["Report", FilePlus2],
                          ["Smart Transit", Bus],
                          ...(local ? [["Phone Services", Phone]] : []),
                        ]
                      : []),
                    ...(staff
                      ? [
                          ["Command Center", Compass],
                          ["FutureLab", Sliders],
                          ["CityGraph", GitBranch],
                          ["Pulse", Activity],
                          ["Field GPS", MapPin],
                          ["Replay", History],
                          ["Simulate", CloudRain],
                          ["Insights", BarChart3],
                        ]
                      : role === "worker"
                        ? [["Route", Route]]
                        : []),
                    ["Copilot", Bot],
                    ["Schedule", Calendar],
                    ["Updates", Bell],
                    ...(role === "admin" ? [["Admin", Shield]] : []),
                  ] as [string, typeof Briefcase][]
                ).map(([t, Icon]) =>
                  t === "Command Center" ? (
                    <div className="subWrap" key={t}>
                      <button
                        aria-haspopup="menu"
                        title={t}
                        className={
                          [
                            "Command Center",
                            "Smart Transit",
                            "Drone Intelligence",
                            "Citizen Grievances",
                            "Alert Center",
                          ].includes(tab)
                            ? "on between"
                            : "between"
                        }
                        onClick={() => {
                          select("");
                          T("Smart Transit");
                          openMenu(false);
                        }}
                      >
                        <span className="sideItem">
                          <Icon />
                          <span className="sideLabel">{t}</span>
                        </span>
                        <ChevronRight className="sideChevron" />
                      </button>
                      <div className="subMenu panel">
                        {[
                          "Smart Transit",
                          "Drone Intelligence",
                          "Citizen Grievances",
                          "Alert Center",
                        ].map((sub) => (
                          <button
                            className={sub === tab ? "on" : ""}
                            key={sub}
                            onClick={() => {
                              select("");
                              T(sub);
                              openMenu(false);
                            }}
                          >
                            {sub}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <button
                      title={t}
                      className={t === tab ? "on between" : "between"}
                      key={t}
                      onClick={() => {
                        select("");
                        T(t);
                        openMenu(false);
                      }}
                    >
                      <span className="sideItem">
                        <Icon />
                        <span className="sideLabel">{t}</span>
                      </span>
                      {t === tab && <ChevronRight className="sideChevron" />}
                    </button>
                  ),
                )}
              </nav>
            </div>
            <div className="appMain">
          {banner && (
            <div className="taskHint" role="status">
              {banner}
            </div>
          )}
          {tab !== "Home" && (
            <button
              className="backLink"
              onClick={() => {
                select("");
                Q({});
                if (role === "citizen" && !id) T("Home");
              }}
            >
              ←{" "}
              {id
                ? "All cases"
                : role === "citizen"
                  ? hi
                    ? "मुख्य पृष्ठ"
                    : "Home"
                  : "Overview"}
            </button>
          )}
          {![
            "Home",
            "Street routes",
            "Smart bins",
            "Storm desk",
            "Alert Center",
            "Command Center",
            "Drone Intelligence",
            "Citizen Grievances",
            "Smart Transit",
            "Drone Intelligence",
            "Citizen Grievances",
            "Phone Services",
            "Alert Center",
          ].includes(tab) && (
            <div className="taskHint">
              <strong>{tab}</strong>
              <span>
                {tab === "Cases" && role === "worker"
                  ? "Choose an assignment, start the job and attach a cleanup photo. Keep this tab open until updates sync."
                  : tab === "Cases" && staff
                    ? "Open a case to verify the issue, assign a worker or review cleanup evidence."
                    : guidance[tab]}
              </span>
            </div>
          )}
          {tab === "Home" && role === "citizen" ? (
            <CitizenHome
              hi={hi}
              local={!!local}
              data={data}
              go={(t) => {
                select("");
                Q({});
                T(t === "Phone Services" && !local ? "Phone help" : t);
              }}
            />
          ) : tab==="Drone camera" && role==="citizen" ? (
            <Camera webcam citizen onReport={newReport} api={api} demo={!!local} cid="" cases={[]} select={select} open={select} device="Drone & webcam" refresh={refresh} lite={false} busy={busy} command={()=>{}} />
          ) : [
              "Alert Center",
              "Drone Intelligence",
              "Citizen Grievances",
              "Command Center",
              "Smart Transit",
              "Phone Services",
            ].includes(tab) ? (
            <Operations
              onTransitReport={role==="citizen"?()=>{select("");startTransit(true);T("Report")}:undefined} onReport={newReport} key={tab + role + target}
              focus={target}
              api={api}
              role={data.user.role}
              demo={!!local}
              cases={data.cases}
              open={select}
              refresh={refresh}
              start={tab}
              scoped={!!data.user.scope}
            />
          ) : staff && ["FutureLab", "CityGraph", "Pulse"].includes(tab) ? (
            <Lab
              key={tab + asOf}
              view={tab}
              rows={data.cases}
              busy={busy}
              open={(id, v) => {
                select(id);
                if (v) V(v);
              }}
              run={async (s) => {
                B(true);
                E("");
                try {
                  return await api<LabResult>("/futurelab", s);
                } catch (e) {
                  E("Unable to run scenario. Check inputs and connection.");
                  throw e;
                } finally {
                  B(false);
                }
              }}
            />
          ) : staff && tab === "Replay" ? (
            <Replay rows={data.cases} open={select} />
          ) : (
            <section className="workspace">
              <Twin
                lightMap={light}
                road={
                  tab === "Street routes"
                    ? overlay.line
                    : tab === "Cases" && c
                      ? road?.line
                      : undefined
                }
                positions={tab === "Field GPS" ? positions : []}
                pins={["Report", "Field GPS"].includes(tab) ? [] : active}
                open={select}
                marker={
                  tab === "Report"
                    ? pos
                    : overlay.pin || origin || (c ? [c.x, c.y] : undefined)
                }
                pick={
                  tab === "Report"
                    ? X
                    : c && (staff || role === "worker")
                      ? (p) => {
                          start(p);
                          draw(undefined);
                        }
                      : undefined
                }
                plan={["Simulate", "Route"].includes(tab) ? plan : undefined}
              />
              {side && (
                <aside className="stack" key={tab + id + target}>
                  {staff &&
                    ["Smart bins", "Street routes", "Storm desk"].includes(
                      tab,
                    ) && (
                      <Dispatch
                        tab={tab}
                        api={api}
                        data={data}
                        local={!!local}
                        refresh={refresh}
                        open={(id, v) => {
                          select(id);
                          if (v) V(v);
                        }}
                        go={(t, v) => {
                          select("");
                          setTarget(v || "");
                          T(t);
                        }}
                        paint={(line, pin) => paint({ line, pin })}
                      />
                    )}
                  {tab === "Assets" && (
                    <Assets
                      open={(id) => {
                        T("Cases");
                        select(id);
                      }}
                      hi={hi}
                      api={api}
                      role={data.user.role}
                      directory={directory}
                      selected={target}
                      refresh={refresh}
                      report={(a) => {
                        select("");
                        link(a);
                        X([a.x, a.y]);
                        T("Report");
                      }}
                    />
                  )}
                  {tab === "Phone help" && (
                    <div className="stack">
                      <h2>Phone reporting</h2>
                      <p>
                        Use the local government number if your city has enabled
                        the service. No verified number has been published here.
                      </p>
                      <button className="primary" onClick={() => T("Report")}>
                        Report online
                      </button>
                    </div>
                  )}
                  {tab === "Civic alerts" && (
                    <CitizenStart
                      focus={target}
                      directory={directory}
                      hi={hi}
                    />
                  )}
                  {tab === "Rain checks" && staff && (
                    <RainQueue
                      data={data}
                      open={select}
                      local={!!local}
                      api={api}
                      refresh={refresh}
                    />
                  )}
                  {tab === "Rescue" && staff && (
                    <Rescue api={api} open={select} />
                  )}
                  {tab === "Performance" && staff && (
                    <Performance
                      data={data}
                      open={select}
                      directory={directory}
                    />
                  )}
                  {staff && tab === "Field GPS" && (
                    <Fleet
                      api={api}
                      positions={positions}
                      show={showPositions}
                      select={select}
                    />
                  )}
                  {tab === "Copilot" && (
                    <Copilot
                      staff={staff}
                      open={select}
                      ask={(body) => api<Reply>("/copilot", body)}
                    />
                  )}
                  {tab === "Updates" && (
                    <>
                      <h2>Case updates</h2>
                      <small>
                        As of {stamp(asOf * 1000)} IST · refresh to sync
                      </small>
                      {data.cases.length === 0 && <p>No updates yet.</p>}
                      {data.cases
                        .flatMap((x) =>
                          x.history.map((h) => ({ ...h, id: x.id })),
                        )
                        .sort((a, b) => b.at - a.at)
                        .slice(0, 50)
                        .map((h) => (
                          <button
                            key={h.id + h.at}
                            className="case"
                            onClick={() => select(h.id)}
                          >
                            <span>
                              {h.id} · {h.status}
                              <small>
                                {stamp(h.at)} IST · {h.note}
                              </small>
                            </span>
                          </button>
                        ))}
                    </>
                  )}
                  {tab === "Report" && (role === "citizen" || (staff && capture)) && (
                    <Report initial={guestNote} cancelCapture={(discard)=>{
                      if(discard && capture)inbox.update(capture.captured);
                      select("");T(role==="citizen"?"Drone camera":"Drone Intelligence");
                    }} transit={transitReport} capture={capture}
                      refresh={refresh}
                      hi={hi}
                      asset={linked}
                      api={api}
                      done={async (id) => {
                        if(capture)inbox.update(capture.captured);
                        await refresh();
                        select(id);
                        setBanner(
                          (hi ? "शिकायत दर्ज हुई · " : "Report received · ") + id + (hi?" · समीक्षा लंबित":" · Awaiting review"),
                        );
                      }}
                      pos={pos}
                      pin={X}
                      categories={capture ? ["Road litter","Illegal dumping","Overflowing bin"] : health?.categories || []}
                      demo={!!local}
                    />
                  )}
                  {tab === "Cases" &&
                    (c ? (
                      <>
                        <button className="outline" onClick={() => select("")}>← All cases</button>
                        <section className="panel stack">
                          <b className="statusBadge" data-status={c.status}>
                            {c.id} · {c.status}
                          </b>
                          <h2>{c.category}</h2>
                          <small>
                            {c.ward} · {c.priority} priority{" "}
                            {c.worker && " · " + c.worker + " / V" + c.vehicle}
                          </small>
                          <p>{c.description}</p>
                          {staff &&
                            c.channel === "Sensor" &&
                            c.status === "Completed" && (
                              <button
                                className="primary"
                                disabled={busy}
                                onClick={() =>
                                  act(async () => {
                                    await api("/bins/" + c.id + "/verify", {});
                                    await refresh();
                                  })
                                }
                              >
                                Verify empty bin
                              </button>
                            )}
                          {staff && c.status === "Verified" && (
                            <button
                              className="outline"
                              onClick={() => {
                                select("");
                                T("Street routes");
                              }}
                            >
                              Plan street routes
                            </button>
                          )}
                          <CaseWatch
                            key={c.id + (c.checks?.[0]?.state || "")}
                            c={c}
                            role={data.user.role}
                            scoped={!!data.user.scope}
                            api={api}
                            local={!!local}
                            refresh={refresh}
                          />
                          {c.channel && (
                            <small>
                              {c.channel} · {c.quality}{" "}
                              {c.deadline ? " · SLA " + stamp(c.deadline) : ""}
                            </small>
                          )}
                          {c.duplicate && (
                            <strong>
                              Possible duplicate of {c.duplicate} · review
                              together
                            </strong>
                          )}
                        </section>
                        <Share id={c.id} status={record?.status || c.status} />
                        {(staff || role === "worker") && (
                          <>
                            <Street
                              id={c.id}
                              worker={role === "worker"}
                              active={["Assigned", "In Progress"].includes(
                                c.status,
                              )}
                              api={api}
                              draw={draw}
                              origin={origin}
                            />
                            {road && (
                              <div className="field">
                                <b>{road.km} km · mapped streets</b>
                                <small>
                                  To first junction {road.startGap} m · from
                                  last junction {road.endGap} m. OSM snapshot,
                                  no live traffic or turn restrictions. Check
                                  access locally.
                                </small>
                              </div>
                            )}
                          </>
                        )}
                        {c.assessment ? (
                          <div className="panel">
                            <b>Gemini · advisory</b>
                            {Object.entries(JSON.parse(c.assessment)).map(
                              ([k, v]) => (
                                <p key={k}>
                                  {k} · {String(v)}
                                </p>
                              ),
                            )}
                          </div>
                        ) : (
                          <small>
                            Manual classification · no AI assessment
                          </small>
                        )}
                        {c.photos.length > 0 && (
                          <button
                            className="outline"
                            onClick={() =>
                              act(async () => {
                                const imgs: Record<string, string> = {};
                                for (const k of [...c.photos].sort((a, b) =>
                                  b.startsWith("before") ===
                                  a.startsWith("before")
                                    ? a.localeCompare(b)
                                    : a === "after"
                                      ? 1
                                      : -1,
                                )) {
                                  const record = (
                                    await api<
                                      { body?: string; url?: string }[]
                                    >("/media/" + id + "/" + k)
                                  )[0];
                                  if (record.body)
                                    imgs[k] =
                                      "data:image/jpeg;base64," + record.body;
                                  else if (
                                    record.url?.startsWith(
                                      process.env.NEXT_PUBLIC_SUPABASE_URL +
                                        "/storage/v1/object/sign/nagar-evidence/",
                                    )
                                  )
                                    imgs[k] = record.url;
                                  else throw Error("Invalid evidence response");
                                }
                                J(imgs);
                                if (imgs.before && imgs.after) {
                                  try {
                                    const digest = async (url: string) => {
                                      if (
                                        url.startsWith(
                                          "data:image/jpeg;base64,",
                                        )
                                      ) {
                                        const bytes = Uint8Array.from(
                                          atob(url.split(",")[1]),
                                          (c) => c.charCodeAt(0),
                                        );
                                        return new Uint8Array(
                                          await crypto.subtle.digest(
                                            "SHA-256",
                                            bytes,
                                          ),
                                        ).join(",");
                                      }
                                      const res = await fetch(url, {
                                        cache: "no-store",
                                        referrerPolicy: "no-referrer",
                                      });
                                      if (!res.ok) throw Error();
                                      return new Uint8Array(
                                        await crypto.subtle.digest(
                                          "SHA-256",
                                          await res.arrayBuffer(),
                                        ),
                                      ).join(",");
                                    };
                                    const [a, b] = await Promise.all([
                                      digest(imgs.before),
                                      digest(imgs.after),
                                    ]);
                                    checkPhoto(
                                      a === b
                                        ? "Identical images. Request fresh evidence before approval."
                                        : "Different image files. Confirm the location and cleanup visually.",
                                    );
                                  } catch {
                                    checkPhoto(
                                      "Comparison unavailable. Review both photos manually.",
                                    );
                                  }
                                }
                              })
                            }
                          >
                            Review photographs
                          </button>
                        )}
                        {comparison && (
                          <small role="status">{comparison}</small>
                        )}
                        {Object.entries(photos).map(([k, v]) => (
                          <div className="panel" key={k}>
                            <small>{k}</small>
                            <img className="casePhoto" alt={k} src={v} referrerPolicy="no-referrer" />
                          </div>
                        ))}
                        <section className="panel stack">
                          {c.history.map((h) => (
                            <div className="event" key={h.at}>
                              {h.status}
                              <small>
                                {stamp(h.at)} IST · {h.note}
                              </small>
                            </div>
                          ))}
                        </section>
                        {staff && c.status === "Verified" && (
                          <>
                            <label>
                              Worker
                              <select
                                value={worker || data.workers[0]?.id}
                                onChange={(e) => U(e.target.value)}
                              >
                                {data.workers.map((w) => (
                                  <option key={w.id}>{w.id}</option>
                                ))}
                              </select>
                            </label>
                            <label>
                              Vehicle
                              <select
                                value={vehicle}
                                onChange={(e) => V(+e.target.value)}
                              >
                                {data.vehicles
                                  .filter((v) => v.available)
                                  .map((v) => (
                                    <option key={v.id}>{v.id}</option>
                                  ))}
                              </select>
                            </label>
                          </>
                        )}
                        {staff && c.status === "Under Review" && (
                          <label>
                            Inspection priority
                            <select
                              value={priority}
                              onChange={(e) => Y(e.target.value)}
                            >
                              <option>Normal</option>
                              <option>High</option>
                            </select>
                          </label>
                        )}
                        {role === "worker" &&
                          c.status === "In Progress" &&
                          file()}
                        {(staff
                          ? c.channel === "Sensor" && c.status === "Completed"
                            ? ["Reopened"]
                            : steps[c.status]
                          : role === "worker"
                            ? (
                                {
                                  Assigned: ["In Progress"],
                                  "In Progress": ["Completed"],
                                } as Record<string, string[]>
                              )[c.status]
                            : c.status === "Citizen Verification"
                              ? ["Resolved", "Disputed"]
                              : undefined
                        )?.map((status, i) => (
                          <div key={status}>
                            {!i && (
                              <textarea
                                placeholder="Review note or reason"
                                value={note}
                                onChange={(e) => O(e.target.value)}
                              />
                            )}
                            <button
                              className={i ? "outline" : "primary"}
                              disabled={busy}
                              onClick={() =>
                                act(async () => {
                                  if (role === "worker") {
                                    if (status === "Completed" && !image)
                                      throw Error("Add cleanup evidence");
                                    const item = { id, status, note, image };
                                    if (navigator.onLine && !queue.length) {
                                      try {
                                        await api(
                                          "/complaints/" + id + "/status",
                                          item,
                                        );
                                        select(id);
                                        await refresh();
                                        return;
                                      } catch (err) {
                                        if (!(err instanceof TypeError))
                                          throw err;
                                      }
                                    }
                                    queued(
                                      await outbox(owner.current, [
                                        ...queue,
                                        item,
                                      ]),
                                    );
                                    select(id);
                                    return;
                                  }
                                  await api("/complaints/" + id + "/status", {
                                    status,
                                    note,
                                    worker: worker || data.workers[0]?.id || "",
                                    vehicle,
                                    image,
                                    priority,
                                  });
                                  await refresh();
                                  select(id);
                                  M(undefined);
                                })
                              }
                            >
                              {status}
                            </button>
                          </div>
                        ))}
                        <button className="outline" onClick={() => window.print()}>
                          <Printer />
                          Print case / PDF
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="between cmdHead">
                          <h2>
                            {staff
                              ? "Command center"
                              : role === "worker"
                                ? "My tasks"
                                : "My reports"}
                          </h2>
                          {busy && <small role="status">Updating…</small>}
                        </div>
                        <div className="metrics">
                          {[
                            [active.length, "Open", ClipboardList],
                            [filtered.filter(overdue).length, "Over 24h", Clock],
                            [
                              filtered.filter((x) => x.status === "Resolved")
                                .length,
                              "Resolved",
                              CheckCircle2,
                            ],
                          ].map(([n, l, Icon]) => {
                            const KpiIcon = Icon as typeof ClipboardList;
                            return (
                              <div className="kpiCard" key={String(l)}>
                                <span className="kpiIcon">
                                  <KpiIcon />
                                </span>
                                <div>
                                  <strong>{n as number}</strong>
                                  <small>{String(l)}</small>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div className="filterPanel stack">
                          <details open>
                            <summary>
                              <span className="row">
                                <SlidersHorizontal />
                                <span>
                                  {
                                    Object.entries(filters).filter(
                                      ([k, v]) => k !== "search" && v,
                                    ).length
                                  }{" "}
                                  active
                                </span>
                              </span>
                              <ChevronDown />
                            </summary>
                            <div className="filterBody stack">
                              <input
                                placeholder="Find ward, text or ID"
                                value={filters.search || ""}
                                onChange={(e) =>
                                  Q({ ...filters, search: e.target.value })
                                }
                              />
                              <div className="filters">
                                {(
                                  ["ward", "category", "priority", "status"] as const
                                ).map((k) => (
                                  <select
                                    aria-label={k}
                                    key={k}
                                    value={filters[k] || ""}
                                    onChange={(e) =>
                                      Q({ ...filters, [k]: e.target.value })
                                    }
                                  >
                                    <option value="">All · {k}</option>
                                    {Array.from(
                                      new Set(data.cases.map((x) => x[k])),
                                    ).map((s) => (
                                      <option key={s}>{s}</option>
                                    ))}
                                  </select>
                                ))}
                              </div>
                              <div className="row">
                                <input
                                  type="date"
                                  aria-label="Date"
                                  value={filters.date || ""}
                                  onChange={(e) =>
                                    Q({ ...filters, date: e.target.value })
                                  }
                                />
                                <button className="outline" onClick={() => Q({})}>Reset</button>
                                <button className="csvBtn" onClick={csv}>
                                  <Download />
                                  CSV
                                </button>
                              </div>
                            </div>
                          </details>
                        </div>
                        {staff && (
                          <div className="row">
                            {[
                              "Storm desk",
                              "Smart bins",
                              "Street routes",
                              "Rescue",
                              "Rain checks",
                              "Performance",
                            ].map((t) => (
                              <button
                                key={t}
                                className="outline"
                                onClick={() => {
                                  select("");
                                  T(t);
                                }}
                              >
                                {t}
                              </button>
                            ))}
                          </div>
                        )}
                        {!filtered.length && (
                          <p>No matching cases. Refresh for updates.</p>
                        )}
                        <div className="caseList panel">
                          {(showAllCases ? filtered : filtered.slice(0, 3)).map((x) => (
                            <button
                              className={"case" + (x.id === id ? " selected" : "")}
                              key={x.id}
                              onClick={() => select(x.id)}
                            >
                              <i
                                className={x.priority === "High" ? "amber" : ""}
                              />
                              <span>
                                {x.category}
                                <small>
                                  {x.ward} · {x.id} · {stamp(x.created)}
                                </small>
                              </span>
                              <b data-status={x.status}>
                                {["Due", "Review"].includes(
                                  x.checks?.[0]?.state || "",
                                )
                                  ? "Rain · " + x.checks?.[0]?.state
                                  : x.status}
                              </b>
                              <ChevronRight className="caseArrow" />
                            </button>
                          ))}
                          {filtered.length > 3 && (
                            <button
                              type="button"
                              className="viewMoreBtn"
                              onClick={() => setShowAllCases(!showAllCases)}
                            >
                              {showAllCases ? (
                                <>
                                  Show less <ChevronUp />
                                </>
                              ) : (
                                <>
                                  View more ({filtered.length - 3}) <ChevronDown />
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </>
                    ))}
                  {["Simulate", "Route"].includes(tab) && (
                    <>
                      <b>
                        SIMULATED · All active {staff ? "cases" : "assignments"}
                      </b>
                      <h2>{staff ? "Cascading risk" : "Collection route"}</h2>
                      {staff && (
                        <>
                          <button
                            className="outline"
                            disabled={busy}
                            onClick={() =>
                              act(async () => {
                                const f = await api<{
                                  temperature: number;
                                  low: number;
                                  high: number;
                                  rain: number;
                                  date: string;
                                  at: number;
                                }>("/weather");
                                setForecast(f);
                                S({ ...params, rain: Math.round(f.rain) });
                                M(undefined);
                              })
                            }
                          >
                            Use today’s forecast
                          </button>
                          {forecast && (
                            <div className="weather">
                              <b>Kanpur · {forecast.temperature}°C</b>
                              <small>
                                Low {forecast.low}° · High {forecast.high}° ·{" "}
                                {forecast.rain} mm precipitation
                              </small>
                              <small>
                                LIVE ·{" "}
                                <a
                                  href="https://open-meteo.com/"
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Open-Meteo
                                </a>{" "}
                                · {forecast.date} · fetched {stamp(forecast.at)}{" "}
                                IST
                              </small>
                            </div>
                          )}
                        </>
                      )}
                      {staff && (
                        <div className="filters">
                          {(Object.keys(params) as (keyof typeof params)[]).map(
                            (k, i) => (
                              <label key={k}>
                                {labels[i]}
                                <input
                                  type="number"
                                  value={params[k]}
                                  onChange={(e) => {
                                    S({ ...params, [k]: +e.target.value });
                                    M(undefined);
                                  }}
                                />
                              </label>
                            ),
                          )}
                        </div>
                      )}
                      <button
                        disabled={busy}
                        className="primary"
                        onClick={() =>
                          act(async () => {
                            M(
                              await api(
                                "/simulation/run",
                                staff ? params : { rain: 0, closures: 0 },
                              ),
                            );
                            A(true);
                          })
                        }
                      >
                        {staff ? "Run simulation" : "Optimize route"}
                      </button>
                      {sim && plan && (
                        <>
                          {staff && (
                            <>
                              <div className="row">
                                {["Before", "After"].map((s, i) => (
                                  <button
                                    key={s}
                                    className={after === !!i ? "on" : ""}
                                    onClick={() => A(!!i)}
                                  >
                                    {s}
                                  </button>
                                ))}
                              </div>
                              {[
                                ...Object.keys(plan.risk),
                                "Closed roads",
                                "Hospitals reachable / 2",
                                "Exposure km²",
                                "Travel km",
                              ].map((k, i) => (
                                <div className="between" key={k}>
                                  {k}
                                  <b>
                                    {[sim.before, sim.after]
                                      .map(
                                        (p) =>
                                          [
                                            ...Object.values(p.risk),
                                            p.closed.length,
                                            p.hospitals,
                                            p.area,
                                            p.km,
                                          ][i],
                                      )
                                      .join(" → ")}
                                  </b>
                                </div>
                              ))}
                              <p>{plan.action} · officer review required</p>
                            </>
                          )}
                          <p>
                            Baseline {plan.baseline ?? "unreachable"} km · Plan{" "}
                            {plan.km} km · {plan.minutes} vehicle-min ·{" "}
                            {(plan.km / 6).toFixed(1)} L at 6 km/L
                          </p>
                          {plan.routes.map((r) => (
                            <div key={r.vehicle} className="panel">
                              V{r.vehicle} · {r.minutes} min
                              {r.stops.map((s) => (
                                <button
                                  onClick={() => {
                                    V(r.vehicle);
                                    select(s);
                                  }}
                                  key={s}
                                >
                                  {s} <ChevronRight />
                                </button>
                              ))}
                            </div>
                          ))}
                          <p>Unserved · {plan.unserved.join(", ") || "None"}</p>
                        </>
                      )}
                      <small>
                        Heuristic scores /100 · synthetic roads and hospital
                        nodes. No emergency guidance. Baseline visits all stops
                        in submission order without constraints.
                      </small>
                    </>
                  )}
                  {tab === "Schedule" && (
                    <>
                      <h2>Collection schedule</h2>
                      {local ? (
                        <small>Sample times for training.</small>
                      ) : (
                        <small>
                          {data.schedules.length
                            ? "Imported service schedule"
                            : "No verified collection schedule supplied."}
                        </small>
                      )}
                      <section className="panel stack">
                        {data.schedules
                          .filter((s) => !target || s.ward === target)
                          .map((s) => (
                            <div key={s.ward} className="between">
                              {s.ward}
                              <b>{s.slot}</b>
                              <small>
                                {directory?.pickups.find((v) => v.ward === s.ward)
                                  ?.service_day || "No pickup recorded"}
                              </small>
                              {staff && (
                                <button
                                  disabled={busy}
                                  onClick={() =>
                                    act(async () => {
                                      await api("/pickup", s);
                                      await refresh();
                                    })
                                  }
                                >
                                  Record pickup
                                </button>
                              )}
                            </div>
                          ))}
                      </section>
                      <small>
                        Fleet ·{" "}
                        {data.vehicles.filter((v) => v.available).length}{" "}
                        vehicles available
                      </small>
                    </>
                  )}
                  {tab === "Insights" && (
                    <>
                      <h2>Ward cleanliness</h2>
                      <River api={api} />
                      <small>
                        DataMeet historical coverage is partial. Unmatched
                        reports remain unverified. Seed cases use demo wards.
                      </small>
                      <small>
                        NAGAR prototype · task completion 30%, resolution 25%,
                        clear of waste 20%, unique 15%, free of dumping 10%.
                        Case proxies only.
                      </small>
                      {[...data.scores]
                        .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
                        .map((s) => (
                          <div className="panel" key={s.ward}>
                            <div className="between">
                              {s.ward}
                              <b>{s.score ?? "Insufficient data"}</b>
                            </div>
                            <small>
                              {s.metrics
                                .map((x) => Math.round(x * 100) + "%")
                                .join(" / ")}
                            </small>
                            <Trends
                              rows={data.trend
                                .filter((t) => t.ward === s.ward)
                                .reverse()}
                            />
                          </div>
                        ))}
                      <button className="outline" onClick={() => window.print()}>
                        <Printer />
                        Print PDF
                      </button>
                    </>
                  )}
                  {tab === "Admin" && (
                    <>
                      <section className="panel stack">
                        <h2>Access control</h2>
                        {data.people.map((p) => (
                          <label key={p.id}>
                            {p.id}
                            <select
                              disabled={
                                p.id === data.user.id ||
                                (judge && roles.includes(p.id))
                              }
                              value={p.role}
                              onChange={(e) => {
                                const r = e.target.value;
                                if (confirm("Change access for " + p.id + "?"))
                                  act(async () => {
                                    await api("/roles/" + p.id + "/" + r, {});
                                    await refresh();
                                  });
                              }}
                            >
                              {roles.map((r) => (
                                <option key={r}>{r}</option>
                              ))}
                            </select>
                          </label>
                        ))}
                      </section>
                      <section className="panel stack">
                        <h2>Fleet availability</h2>
                        {data.vehicles.map((v) => (
                          <button
                            key={v.id}
                            className="outline"
                            disabled={busy}
                            onClick={() =>
                              act(async () => {
                                await api(
                                  "/vehicles/" + v.id + "/" + !v.available,
                                  {},
                                );
                                await refresh();
                              })
                            }
                          >
                            V{v.id} ·{" "}
                            {v.available ? "Take offline" : "Return to service"}
                          </button>
                        ))}
                      </section>
                      <section className="panel stack">
                        <h2>Audit log</h2>
                        {data.audit.map((a) => (
                          <small className="auditRow" key={a.at}>
                            {stamp(a.at)} · {a.actor} · {a.event}
                          </small>
                        ))}
                      </section>
                    </>
                  )}
                </aside>
              )}
            </section>
          )}
            </div>
          </div>
        </>
      )}
    </main></CaptureInbox.Provider>
  );
}
