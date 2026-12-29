"use client";
import {
  CaptureReview,
  kind,
  overlay,
  save,
  snapshot,
  wasteIssues,
  type Draft,
  type Reading,
} from "./waste-capture";
import { CaptureInbox, changedScene } from "./capture-inbox";
import { useContext, useCallback, useEffect, useRef, useState } from "react";
import { Bell, Maximize, ScanLine, Volume2 } from "lucide-react";
type Api = <T>(path: string, body?: unknown) => Promise<T>;
const hazards = new Set([
  "Garbage pile",
  "Discarded litter",
  "Waterlogging",
  "Overflowing bin",
  "Blocked drain",
]);
const armEvent = "nagar:camera-arm";
const alarmEvent = "nagar:camera-alarm";
type Alert = {
  id: string;
  title: string;
  origin: string;
  ward: string;
  state: string;
};
export function GlobalAlerts({
  api,
  open,
  cameraOnly = false,
}: {
  api: Api;
  open: () => void;
  cameraOnly?: boolean;
}) {
  const [volume, setVolume] = useState(0.4),
    [enabled, enable] = useState(false),
    [audioError, setAudioError] = useState(""),
    [count, setCount] = useState(0),
    [toast, show] = useState<Alert>(),
    [issue, error] = useState("");
  const context = useRef<AudioContext | null>(null),
    current = useRef(api),
    explicitlyMuted = useRef(false),
    volumeRef = useRef(volume),
    sound = useRef(0);
  useEffect(() => {
    current.current = api;
    volumeRef.current = volume;
    sound.current = enabled ? volume : 0;
  }, [api, enabled, volume]);
  const unlock = useCallback(() => {
    try {
      const a = (context.current ??= new AudioContext());
      void a
        .resume()
        .then(() => {
          if (context.current === a)
            setAudioError(
              a.state === "running" ? "" : "Allow audio and press Test sound.",
            );
        })
        .catch(() => setAudioError("Allow audio and press Test sound."));
      return a;
    } catch {
      setAudioError("Browser audio unavailable. Watch the camera banner.");
    }
  }, []);
  const beep = useCallback(
    (level: number) => {
      if (!level) return;
      const a = unlock();
      if (!a) return;
      const o = a.createOscillator(),
        g = a.createGain();
      o.connect(g);
      g.connect(a.destination);
      o.frequency.value = 710;
      g.gain.value = level * 0.19;
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.45);
      o.start();
      o.stop(a.currentTime + 0.48);
    },
    [unlock],
  );
  useEffect(() => {
    let dead = false,
      started = false,
      timer: ReturnType<typeof setTimeout>,
      dismiss: ReturnType<typeof setTimeout>,
      delay = 4000;
    const seen = new Set<string>();
    async function listen() {
      try {
        const items = await current.current<Alert[]>("/alerts/stream");
        if (dead) return;
        error("");
        setCount(items.length);
        const unseen = items.filter((x) => !seen.has(x.id));
        const fresh =
          unseen.find((x) => x.title.includes("litter")) || unseen[0];
        for (const x of items) seen.add(x.id);
        if (started && fresh) {
          show(fresh);
          beep(sound.current);
          clearTimeout(dismiss);
          dismiss = setTimeout(() => show(undefined), 8500);
        }
        started = true;
        delay = 4000;
      } catch (e) {
        if (dead) return;
        if (/expired|sign in|authentication/i.test((e as Error).message)) {
          error("Session expired");
          return;
        }
        error("Reconnecting…");
        delay = Math.min(30000, delay * 2);
      }
      if (!dead) timer = setTimeout(listen, delay);
    }
    function arm() {
      if (explicitlyMuted.current || !volumeRef.current) return;
      unlock();
      sound.current = volumeRef.current;
      enable(true);
    }
    function notifyCamera() {
      beep(sound.current);
    }
    window.addEventListener(armEvent, arm);
    window.addEventListener(alarmEvent, notifyCamera);
    if (!cameraOnly) void listen();
    return () => {
      window.removeEventListener(armEvent, arm);
      window.removeEventListener(alarmEvent, notifyCamera);
      dead = true;
      clearTimeout(timer);
      clearTimeout(dismiss);
      void context.current?.close();
      context.current = null;
    };
  }, [beep, unlock, cameraOnly]);
  return (
    <div className="skyAlerts row">
      {!cameraOnly && (
        <button onClick={open}>
          <Bell />
          {count} open
        </button>
      )}
      <button
        aria-label={enabled ? "Mute alerts" : "Enable sound"}
        aria-pressed={enabled}
        onClick={() => {
          explicitlyMuted.current = enabled;
          sound.current = enabled ? 0 : volume;
          if (!enabled) beep(volume);
          enable(!enabled);
        }}
      >
        <Volume2 />
        <span>{enabled ? "Mute alerts" : "Enable sound"}</span>
      </button>
      <details className="audioSettings">
        <summary aria-label="Sound settings">•••</summary>
        <div>
          <button onClick={() => beep(volume)}>Test sound</button>
          <input
            aria-label="Alarm volume"
            type="range"
            min="0"
            max="1"
            step=".05"
            value={volume}
            onChange={(e) => setVolume(+e.target.value)}
          />
        </div>
      </details>
      {audioError && <small role="status">{audioError}</small>}
      {volume === 0 && <small>Volume off</small>}
      {issue && <small>{issue}</small>}
      {toast && (
        <button
          className="skyToast"
          role="status"
          onClick={() => {
            show(undefined);
            open();
          }}
        >
          {toast.origin} · {toast.title} · {toast.ward}
        </button>
      )}
    </div>
  );
}
type Detection = {
  id: string;
  label: string;
  score: number;
  box: number[];
  count: number;
};
type Frame = {
  at: number;
  objects: Detection[];
  latency: number;
  finding?: string;
};
type Finding = {
  id: string;
  cid: string;
  state: string;
  at: number;
  alert: string;
  alarm_state: string;
  detail: Detection & {
    source: string;
    mission: string;
    risk: string;
    area?: { x: number; y: number };
  };
};
type Status = {
  localCamera?: boolean;
  model: string | null;
  session?: { id: string; state: string; source: string };
  samples: { latency: number; objects: number; at: number }[];
  findings: Finding[];
};
const stamp = (at: number) =>
  new Date(at / 1000).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
  }) + " IST";
function Plot({ name, values }: { name: string; values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <div>
      <small>{name}</small>
      <strong>{values.length ? +values.at(-1)!.toFixed(2) : "—"}</strong>
      <svg viewBox="0 0 200 32" aria-label={name}>
        <polyline
          stroke="currentColor"
          fill="none"
          strokeWidth="2"
          points={values
            .map((n, i) =>
              [
                (i * 198) / Math.max(1, values.length - 1),
                30 - (n * 28) / max,
              ].join(","),
            )
            .join(" ")}
        />
      </svg>
    </div>
  );
}
function sharpEnough(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const a = ctx.getImageData(0, 0, w, h).data;
  let total = 0,
    n = 0;
  for (let y = 1; y < h - 1; y += 5)
    for (let x = 1; x < w - 1; x += 5) {
      const i = (y * w + x) * 4 + 1;
      total +=
        (4 * a[i] - a[i - 4] - a[i + 4] - a[i - w * 4] - a[i + w * 4]) ** 2;
      n++;
    }
  return n > 0 && total / n > 65;
}
export function Camera({
  webcam = false,
  citizen = false,
  onReport,
  api,
  demo,
  cid,
  cases,
  select,
  open,
  device,
  refresh,
  lite,
  simulation,
  busy,
  command,
}: {
  api: Api;
  webcam?: boolean;
  citizen?: boolean;
  onReport?: (d: Draft) => void;
  demo: boolean;
  cid: string;
  cases: { id: string; category: string }[];
  select: (s: string) => void;
  open: (s: string) => void;
  device: string;
  refresh: () => Promise<void>;
  lite: boolean;
  simulation?: string;
  busy: boolean;
  command: (s: string) => void;
}) {
  const [source, sourceSet] = useState(demo && !webcam ? "Replay" : "Webcam"),
    [inputs, list] = useState<MediaDeviceInfo[]>([]),
    [camera, pickCamera] = useState(""),
    [state, set] = useState<Status>(),
    [file, upload] = useState<File>(),
    [live, start] = useState(false),
    [civic, setCivic] = useState(!demo || webcam),
    [reading, setReading] = useState<Reading>(),
    [localVision, localSet] = useState(!demo || webcam),
    [downloads, auto] = useState(false),
    [selectedTime, chooseTime] = useState(0),
    [notice, message] = useState(""),
    [checks, setChecks] = useState<{ issue: string; time: string }[]>([]),
    [scanning, setScanning] = useState(false),
    [problem, error] = useState(""),
    [frame, draw] = useState<Frame>(),
    [fps, rate] = useState(0),
    [score, threshold] = useState(0.85),
    [hold, persist] = useState(3),
    [proof, view] = useState(""),
    [picked, pick] = useState(""),
    [waiting, wait] = useState(false);
  const { drafts, update, notice: storageNote } = useContext(CaptureInbox)!;
  const discarded = useRef(new Set<number>());
  const currentDraft =
    drafts.find((d) => d.captured === selectedTime) ?? drafts[0];
  const [consent, allow] = useState(process.env.NAGAR_FIXTURES === "yes");
  const scanNow = useRef<() => void>(() => {});
  const candidate = reading && hazards.has(reading.issue);
  const preview = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    latest = useRef(api),
    shutdown = useRef<() => void>(() => {});
  useEffect(() => {
    latest.current = api;
  }, [api]);
  useEffect(() => {
    let dead = false,
      timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const status = await latest.current<Status>("/sky/status");
        if (!dead) set(status);
      } catch (e) {
        if (!dead) error((e as Error).message);
      }
      if (!dead) timer = setTimeout(poll, lite ? 25000 : 5500);
    }
    if (!citizen) void poll();
    return () => {
      dead = true;
      clearTimeout(timer);
    };
  }, [lite, citizen]);
  useEffect(() => () => shutdown.current(), []);
  const finding =
    state?.findings.find((f) => f.id === picked) || state?.findings[0];
  const fid =
    finding?.state === "Expired" || finding?.state === "Dismissed"
      ? undefined
      : finding?.id;
  useEffect(() => {
    let dead = false;
    if (fid)
      void latest
        .current<{ url: string }>("/sky/evidence/" + fid)
        .then((v) => {
          if (!dead) view(v.url);
        })
        .catch(() => {
          if (!dead) error("Cannot load evidence");
        });
    return () => {
      dead = true;
    };
  }, [fid]);
  async function run() {
    if (live || (civic && !consent)) return;
    error("");
    if (civic) window.dispatchEvent(new Event(armEvent));
    start(true);
    setChecks([]);
    setReading(undefined);
    draw(undefined);
    const video = preview.current!,
      screen = canvas.current!,
      ctx = screen.getContext("2d")!,
      request = api;
    screen.width = 640;
    screen.height = 360;
    video.muted = true;
    video.playsInline = true;
    let callback = 0,
      done = false,
      key = "",
      url = "",
      stream: MediaStream | undefined,
      erase: ReturnType<typeof setTimeout>,
      timer: ReturnType<typeof setTimeout>,
      timeout: ReturnType<typeof setTimeout>;
    function close() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(erase);
      clearTimeout(timeout);
      if (callback) video.cancelVideoFrameCallback(callback);
      rate(0);
      scanNow.current = () => {};
      setScanning(false);
      setReading(undefined);
      video.onerror = null;
      video.onended = null;
      ctx.clearRect(0, 0, screen.width, screen.height);
      draw(undefined);
      stream?.getTracks().forEach((t) => t.stop());
      video.pause();
      video.srcObject = null;
      video.removeAttribute("src");
      video.load();
      if (url) URL.revokeObjectURL(url);
      if (key) void request("/sky/" + key + "/stop", {}).catch(() => {});
      start(false);
    }
    shutdown.current = close;
    function fail(e: unknown) {
      if (!done) {
        error((e as Error).message || "Camera disconnected");
        close();
      }
    }
    try {
      timeout = setTimeout(
        () =>
          fail(
            Error(
              "Camera timed out. Check permission, connection or MP4 encoding.",
            ),
          ),
        15000,
      );
      video.onerror = () =>
        fail(
          Error("Video unavailable or corrupt. Choose a playable H.264 MP4."),
        );
      video.onended = close;
      if (source === "Webcam" || source === "Bridge") {
        if (source === "Bridge" && !camera)
          throw Error("Choose an authorized virtual camera first.");
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30, max: 60 },
            ...(camera
              ? { deviceId: { exact: camera } }
              : { facingMode: "environment" }),
          },
          audio: false,
        });
        if (done) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.getVideoTracks()[0].onended = () =>
          fail(Error("Camera disconnected. Reconnect and restart."));
        video.srcObject = stream;
      } else if (source === "MP4") {
        if (!file || file.type !== "video/mp4" || file.size > 150000000)
          throw Error("Select an MP4 under 150 MB.");
        url = URL.createObjectURL(file);
        video.src = url;
      } else {
        video.src = "/sky-demo.mp4";
        video.loop = true;
      }
      await video.play();
      clearTimeout(timeout);
      if (done) return;
      if (typeof video.requestVideoFrameCallback === "function") {
        let t = performance.now(),
          n = 0;
        function rendered(at: number) {
          if (done) return;
          n++;
          if (at - t >= 1500) {
            rate(Math.round((1000 * n) / (at - t)));
            t = at;
            n = 0;
          }
          callback = video.requestVideoFrameCallback(rendered);
        }
        callback = video.requestVideoFrameCallback(rendered);
      }
      if (video.videoWidth * video.videoHeight > 8294400)
        throw Error("Use footage up to 4K.");
      if (civic) {
        const sample = document.createElement("canvas");
        const factor = Math.min(
          960 / video.videoWidth,
          540 / video.videoHeight,
          1,
        );
        sample.width = Math.round(video.videoWidth * factor);
        sample.height = Math.round(video.videoHeight * factor);
        const paint = sample.getContext("2d")!;
        const tiny = document.createElement("canvas");
        tiny.width = 16;
        tiny.height = 12;
        const thumb = tiny.getContext("2d", { willReadFrequently: true })!;
        let lastHazard = "",
          lastAlarm = 0;
        let matches = 0,
          lastIssue = "",
          lastCapture = 0,
          lastPhoto: Uint8ClampedArray | undefined;
        let group: Draft | undefined,
          prints: Uint8ClampedArray[] = [];
        let previous: Uint8ClampedArray | undefined,
          pending = false,
          count = 0;
        async function inspect(force = false) {
          if (done || pending) return;
          const started = performance.now();
          clearTimeout(timer);
          try {
            thumb.drawImage(video, 0, 0, 16, 12);
            const pixels = thumb.getImageData(0, 0, 16, 12).data;
            const prior = previous;
            if (
              !force &&
              !localVision &&
              prior &&
              pixels.reduce((sum, v, i) => sum + Math.abs(v - prior[i]), 0) /
                pixels.length <
                19
            ) {
              timer = setTimeout(() => void inspect(), 1000);
              return;
            }
            pending = true;
            setScanning(true);
            if (!localVision) setReading(undefined);
            error("");
            previous = pixels;
            count++;
            paint.drawImage(video, 0, 0, sample.width, sample.height);
            const captured = Date.now() * 1000;
            const result = await request<Reading>("/sky/scan", {
              captured,
              local: localVision,
              consent: true,
              image: sample.toDataURL("image/jpeg", 0.83),
            });
            if (done) return;
            setReading(result);
            overlay(screen, sample, result.objects || []);
            clearTimeout(erase);
            erase = setTimeout(
              () => ctx.clearRect(0, 0, screen.width, screen.height),
              1800,
            );
            matches =
              result.issue === lastIssue &&
              prior &&
              !changedScene(prior, pixels)
                ? matches + 1
                : 1;
            lastIssue = result.issue;
            const stable = !localVision || matches >= 2;
            if (
              stable &&
              wasteIssues.has(result.issue) &&
              (!lastPhoto ||
                (Date.now() - lastCapture > 1800 &&
                  changedScene(pixels, lastPhoto)))
            ) {
              const d = snapshot(sample, result, source, captured);
              if (d) {
                lastCapture = Date.now();
                lastPhoto = pixels;
                group = d;
                prints = [pixels];
                update(d);
                message("");
                if (downloads) save(d);
              }
            } else if (
              stable &&
              group &&
              lastPhoto &&
              result.issue === group.issue &&
              prints.length < 4 &&
              !changedScene(pixels, lastPhoto)
            ) {
              const different = prints.every(
                (p) =>
                  pixels.reduce((v, c, i) => v + Math.abs(c - p[i]), 0) /
                    pixels.length >
                  4,
              );
              if (
                different &&
                sharpEnough(paint, sample.width, sample.height)
              ) {
                const extra = snapshot(sample, result, source, captured);
                if (extra) {
                  group = {
                    ...group,
                    extra: [...(group.extra || []), extra.image],
                  };
                  prints.push(pixels);
                  if (!discarded.current.has(group.captured)) update(group);
                }
              }
            }
            if (result.issue === "Clear") lastHazard = "";
            if (!wasteIssues.has(result.issue) && matches >= 2)
              lastPhoto = undefined;
            if (
              stable &&
              hazards.has(result.issue) &&
              (force ||
                result.issue !== lastHazard ||
                Date.now() - lastAlarm >= 30000)
            ) {
              lastHazard = result.issue;
              lastAlarm = Date.now();
              window.dispatchEvent(new Event(alarmEvent));
            }
            setChecks((old) =>
              [
                {
                  issue: result.issue,
                  time: new Date().toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  }),
                },
                ...old,
              ].slice(0, 4),
            );
            if ((localVision || count < 4) && result.issue !== "Unavailable")
              timer = setTimeout(
                () => void inspect(),
                localVision
                  ? Math.max(100, 750 - (performance.now() - started))
                  : 8000,
              );
          } catch (e) {
            if (!done) {
              matches = 0;
              error((e as Error).message + " Try Scan now.");
            }
          } finally {
            pending = false;
            if (!done) setScanning(false);
          }
        }
        scanNow.current = () => void inspect(true);
        timer = setTimeout(() => void inspect(), localVision ? 180 : 950);
        return;
      }
      key = (
        await request<{ id: string }>("/sky/start", {
          source,
          cid,
          device: source === "Replay" || source === "Bridge" ? device : "",
          threshold: score,
          persistence: hold,
        })
      ).id;
      if (done) {
        void request("/sky/" + key + "/stop", {}).catch(() => {});
        return;
      }
      const sample = document.createElement("canvas");
      sample.width = 640;
      sample.height = 360;
      const paint = sample.getContext("2d")!;
      let last = -1,
        stalls = 0;
      async function next() {
        if (done) return;
        try {
          if (video.currentTime === last || video.readyState < 2) {
            if (++stalls > 10)
              throw Error("No new frames. Check the source and reconnect.");
            timer = setTimeout(next, 500);
            return;
          }
          stalls = 0;
          last = video.currentTime;
          const sampledAt = performance.now(),
            captured = Date.now() * 1000;
          const scale = Math.min(
              640 / video.videoWidth,
              360 / video.videoHeight,
            ),
            w = scale * video.videoWidth,
            h = scale * video.videoHeight;
          paint.fillStyle = "#081c26";
          paint.fillRect(0, 0, 640, 360);
          paint.drawImage(video, (640 - w) / 2, (360 - h) / 2, w, h);
          const result = await request<Frame>("/sky/" + key + "/frame", {
            captured,
            image: sample.toDataURL("image/jpeg", 0.78),
          });
          if (done) return;
          ctx.clearRect(0, 0, 640, 360);
          clearTimeout(erase);
          erase = setTimeout(() => ctx.clearRect(0, 0, 640, 360), 1300);
          ctx.font = "bold 15px sans-serif";
          ctx.lineWidth = 3;
          for (const obj of result.objects) {
            const [x, y, width, height] = obj.box;
            ctx.strokeStyle = "#69ffce";
            ctx.strokeRect(x, y, width, height);
            const label =
              obj.label + " " + (obj.score * 100).toFixed(2) + "% · " + obj.id;
            const size = ctx.measureText(label).width + 12,
              left = Math.min(x, 640 - size),
              top = Math.max(0, y - 25);
            ctx.fillStyle = "#69ffce";
            ctx.fillRect(left, top, size, 23);
            ctx.fillStyle = "#0b252c";
            ctx.fillText(label, left + 6, top + 17);
          }
          ctx.fillStyle = "#06212cd9";
          ctx.fillRect(0, 330, 320, 30);
          ctx.fillStyle = "white";
          ctx.fillText(source + " / " + stamp(result.at), 12, 351);
          draw(result);
          if (result.finding) {
            if (downloads) {
              const can = result.objects.find((o) => o.count >= hold);
              if (can) {
                const draft = snapshot(
                  sample,
                  {
                    issue: "Discarded litter",
                    material: "Metal",
                    visible: "Replay",
                    objects: [{ label: "Waste", box: can.box }],
                  },
                  source,
                  captured,
                );
                if (draft) save(draft);
              }
            }
            const fresh = await request<Status>("/sky/status");
            if (!done) {
              set(fresh);
              view("");
              pick(result.finding);
            }
          }
          if (!done)
            timer = setTimeout(
              next,
              Math.max(15, 680 - (performance.now() - sampledAt)),
            );
        } catch (e) {
          fail(e);
        }
      }
      void next();
    } catch (e) {
      fail(e);
    }
  }
  async function review(decision: string) {
    if (!finding) return;
    wait(true);
    try {
      await api("/sky/review/" + finding.id + "/" + decision, {});
      set(await api<Status>("/sky/status"));
      await refresh();
    } catch (e) {
      error((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const samples = state?.samples || [];
  return (
    <section
      className={
        webcam && source === "Webcam" ? "skyDesk quickCamera" : "skyDesk"
      }
    >
      <div className="panel stack">
        <div className="eyebrow">Source</div>
        <h3>{device || "Field camera"}</h3>
        {citizen && <GlobalAlerts cameraOnly api={api} open={() => {}} />}
        {civic && (
          <label className="check">
            <input
              type="checkbox"
              checked={consent}
              disabled={live}
              onChange={(e) => allow(e.target.checked)}
            />
            I authorize sampled analysis and local evidence capture.
          </label>
        )}
        {localVision && !live && (
          <label>
            Inspect a photo
            <input
              type="file"
              disabled={!consent}
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f || !consent) return;
                try {
                  if (
                    f.size > 3000000 ||
                    !["image/png", "image/jpeg", "image/webp"].includes(f.type)
                  )
                    throw Error("Use a JPEG, PNG or WebP up to 3 MB.");
                  const bitmap = await createImageBitmap(f);
                  const img = document.createElement("canvas");
                  const scale = Math.min(
                    960 / bitmap.width,
                    540 / bitmap.height,
                    1,
                  );
                  img.width = bitmap.width * scale;
                  img.height = bitmap.height * scale;
                  img
                    .getContext("2d")!
                    .drawImage(bitmap, 0, 0, img.width, img.height);
                  bitmap.close();
                  const captured = Date.now() * 1000;
                  const result = await api<Reading>("/sky/scan", {
                    local: true,
                    captured,
                    consent: true,
                    image: img.toDataURL("image/jpeg", 0.85),
                  });
                  setReading(result);
                  const d = snapshot(img, result, "Photo", captured);
                  if (d) update(d);
                  error("");
                } catch (e) {
                  error((e as Error).message);
                }
              }}
            />
          </label>
        )}
        {simulation && (
          <>
            <small>Simulator · {simulation}</small>
            <div className="row">
              {(simulation === "Running"
                ? ["pause", "stop", "reset"]
                : simulation === "Paused"
                  ? ["resume", "stop", "reset"]
                  : ["start", "reset"]
              ).map((cmd) => (
                <button
                  key={cmd}
                  className={
                    ["start", "resume", "pause"].includes(cmd)
                      ? "primary"
                      : "outline"
                  }
                  disabled={busy || lite}
                  onClick={() => command(cmd)}
                >
                  {cmd === "start"
                    ? "Run simulation"
                    : cmd[0].toUpperCase() + cmd.slice(1) + " simulation"}
                </button>
              ))}
            </div>
          </>
        )}
        <label>
          Inspection source
          <select
            disabled={live}
            value={source}
            onChange={(e) => {
              setChecks([]);
              sourceSet(e.target.value);
              localSet(e.target.value !== "Replay");
              setCivic(e.target.value !== "Replay");
              error("");
              pickCamera("");
              list([]);
              draw(undefined);
              canvas.current?.getContext("2d")?.clearRect(0, 0, 640, 360);
            }}
          >
            {demo && !citizen && (
              <option value="Replay">Demo replay · synthetic</option>
            )}
            <option>Webcam</option>
            <option value="MP4">Local MP4</option>
            <option value="Bridge">Drone · virtual camera</option>
          </select>
        </label>
        {(source === "Bridge" || source === "Webcam") && (
          <>
            <button
              disabled={live}
              onClick={async () => {
                try {
                  const all = await navigator.mediaDevices.enumerateDevices();
                  const devices = all.filter(
                    (x) => x.kind === "videoinput" && x.deviceId,
                  );
                  list(devices);
                  if (!devices.length)
                    error(
                      "Grant camera permission in browser settings, then refresh inputs.",
                    );
                } catch {
                  error("Camera access unavailable");
                }
              }}
            >
              Refresh inputs
            </button>
            <select
              aria-label="Authorized camera"
              value={camera}
              disabled={live}
              onChange={(e) => pickCamera(e.target.value)}
            >
              <option value="">
                {source === "Bridge"
                  ? "Select virtual camera"
                  : "Default camera"}
              </option>
              {inputs.map((x, i) => (
                <option key={x.deviceId} value={x.deviceId}>
                  {x.label || "Input " + (i + 1)}
                </option>
              ))}
            </select>
          </>
        )}
        {source === "MP4" && (
          <input
            disabled={live}
            type="file"
            accept="video/mp4"
            onChange={(e) => upload(e.target.files?.[0])}
          />
        )}
        {!citizen && (
          <label>
            Analysis mode
            <select
              disabled={live}
              value={localVision ? "local" : civic ? "scene" : "can"}
              onChange={(e) => {
                localSet(e.target.value === "local");
                setCivic(e.target.value !== "can");
                setReading(undefined);
              }}
            >
              <option value="local" disabled={state?.localCamera === false}>
                Python · Waste detection
              </option>
              <option value="scene">Civic issues · Gemini</option>
              <option value="can">Red can test</option>
            </select>
          </label>
        )}
        {
          <label className="check captureOpt">
            <input
              type="checkbox"
              disabled={live}
              checked={downloads}
              onChange={(e) => auto(e.target.checked)}
            />
            Auto-download waste crops
          </label>
        }
        {!civic && (
          <>
            <label>
              Review against
              <select
                aria-label="Camera case"
                value={cid}
                disabled={live}
                onChange={(e) => select(e.target.value)}
              >
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} · {c.category}
                  </option>
                ))}
              </select>
            </label>
            <details>
              <summary>Detection settings</summary>
              <label>
                Score ≥ {score}
                <input
                  disabled={live}
                  type="range"
                  min=".5"
                  max=".99"
                  step=".01"
                  value={score}
                  onChange={(e) => threshold(+e.target.value)}
                />
              </label>
              <label>
                Matches · {hold}
                <input
                  disabled={live}
                  type="range"
                  min="2"
                  max="10"
                  value={hold}
                  onChange={(e) => persist(+e.target.value)}
                />
              </label>
            </details>
          </>
        )}
      </div>
      <div className="panel stack skyMonitor">
        <div className="between">
          <strong>
            <ScanLine />{" "}
            {live
              ? civic
                ? scanning
                  ? "Checking scene"
                  : "Camera live"
                : frame
                  ? "Analyzing"
                  : "Connecting…"
              : "Camera idle"}
          </strong>
          {live && fps > 0 && <small>Preview · {fps} fps</small>}
          <button
            aria-label="Fullscreen frame"
            onClick={() =>
              void canvas.current?.parentElement?.requestFullscreen()
            }
          >
            <Maximize />
          </button>
        </div>
        <div className="skyScreen">
          <video
            ref={preview}
            muted
            playsInline
            aria-label="Live inspection preview"
          />
          <canvas width={640} height={360} ref={canvas} />
          {civic && candidate && (
            <strong className="cameraAlarm">
              <Bell aria-hidden="true" />
              Review {reading.issue.toLowerCase()}
            </strong>
          )}
          {!live && !frame && (
            <span>
              {source === "Replay"
                ? "Ready for inspection replay"
                : "Waiting for authorized video"}
            </span>
          )}
        </div>
        <div className="between">
          <button
            className="primary"
            disabled={
              !live &&
              ((civic && !consent) ||
                (localVision
                  ? !citizen && !state?.localCamera
                  : !civic && (!cid || !state?.model)))
            }
            onClick={() => (live ? shutdown.current() : void run())}
          >
            {live ? "Stop analysis" : "Start analysis"}
          </button>
          {civic ? (
            live && (
              <button
                className="outline"
                disabled={scanning}
                onClick={() => scanNow.current()}
              >
                {scanning ? "Scanning..." : "Scan now"}
              </button>
            )
          ) : (
            <small>
              {state?.model || "Checking model"} ·{" "}
              {frame ? frame.latency + " ms" : "Red cans only"}
            </small>
          )}
        </div>
        {civic ? (
          <>
            {reading && (
              <div
                className={"scanResult" + (candidate ? " attention" : "")}
                role={candidate ? "alert" : "status"}
              >
                <strong>
                  {candidate ? "Review · " : ""}
                  {reading.issue}
                  {reading.sceneScore
                    ? " · " +
                      Math.round(reading.sceneScore * 100) +
                      "% scene score"
                    : ""}
                </strong>
                <span>{reading.visible}</span>
                {reading.material && wasteIssues.has(reading.issue) && (
                  <b>{kind(reading.material)}</b>
                )}
                {!!reading.objects?.length && (
                  <small>
                    In view · {reading.objects.map((o) => o.label).join(" · ")}
                  </small>
                )}
              </div>
            )}
            <small>
              {localVision
                ? "Starting sends sampled frames to Nagar’s Python server. Two consecutive matches create a draft for review. No Gemini calls."
                : live
                  ? "Last sample only. Use Scan now for a fresh check. No automatic dispatch."
                  : "Starting enables sound unless muted and sends up to four scene samples to Gemini. Scan now sends one more frame. Use authorized footage only."}
            </small>
            <small>{storageNote}</small>
          </>
        ) : (
          <small>
            Red can test only. Sampled frames go to the API. Findings retain a
            crop for review.
          </small>
        )}
        {!civic && state?.model === null && (
          <strong>Model missing · contact operator</strong>
        )}
        {problem && (
          <div className="opWarn" role="alert">
            {problem}
          </div>
        )}
      </div>
      {civic ? (
        <div className="panel stack scanHistory">
          <div className="eyebrow">Session checks</div>
          {localVision && state?.localCamera === false && (
            <small role="alert">
              Python model unavailable. Choose another mode or retry later.
            </small>
          )}
          {notice && <output>{notice}</output>}
          {!live && state?.findings.some((f) => f.state === "Pending") && (
            <button
              className="outline"
              onClick={() => {
                localSet(false);
                setCivic(false);
              }}
            >
              Open pending reviews
            </button>
          )}
          {drafts.length > 0 && (
            <label>
              Captures · {drafts.length}
              <select
                aria-label="Saved captures"
                value={currentDraft.captured}
                onChange={(e) => chooseTime(Number(e.target.value))}
              >
                {drafts.map((d, i) => (
                  <option key={d.captured} value={d.captured}>
                    {i + 1} · {kind(d.material)} ·{" "}
                    {new Date(d.captured / 1000).toLocaleTimeString()}
                  </option>
                ))}
              </select>
            </label>
          )}
          {[currentDraft].filter(Boolean).map((d) => (
            <CaptureReview
              key={d.captured}
              draft={d}
              citizen={citizen}
              onReport={onReport}
              cases={cases}
              discard={() => {
                discarded.current.add(d.captured);
                update(d.captured);
              }}
              submit={async (id, material) => {
                const sent = await api<{ id: string }>("/sky/candidate", {
                  source:d.source,captured:d.captured,image:d.image,issue:d.issue,
                  material,
                  cid: id,
                });
                discarded.current.add(d.captured);
                update(d.captured);
                message("Sent for review · " + id);
                pick(sent.id);
                if (!live && drafts.length === 1) {
                  localSet(false);
                  setCivic(false);
                }
                set(await api<Status>("/sky/status"));
              }}
            />
          ))}
          <h3>{checks.length ? "Recent samples" : "Ready to scan"}</h3>
          {checks.length ? (
            checks.map((item, i) => (
              <div className="between checkLine" key={i}>
                <strong>{item.issue}</strong>
                <small>{item.time}</small>
              </div>
            ))
          ) : (
            <small>
              Fill the frame with one scene and hold the camera steady. For a
              photo, avoid glare.
            </small>
          )}
          <small>Review the location before submitting.</small>
          {demo && !localVision && (
            <small>Demo limit · 10 shared AI requests per guide.</small>
          )}
        </div>
      ) : (
        <>
          <div className="panel stack">
            <div className="eyebrow">Evidence review</div>
            <h3>
              {state?.findings.filter((f) => f.state === "Pending").length || 0}{" "}
              pending
            </h3>
            {finding ? (
              <>
                <select
                  aria-label="Finding history"
                  value={finding.id}
                  onChange={(e) => {
                    view("");
                    pick(e.target.value);
                    const target = state?.findings.find(
                      (f) => f.id === e.target.value,
                    );
                    if (target && !live) select(target.cid);
                  }}
                >
                  {state?.findings.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.cid} · {stamp(f.at)}
                    </option>
                  ))}
                </select>
                {proof && fid && (
                  <img
                    className="skyCrop"
                    src={proof}
                    alt="Cropped candidate for litter review"
                  />
                )}
                <strong>
                  {finding.detail.label} ·{" "}
                  {finding.detail.score == null
                    ? "Manual review"
                    : (finding.detail.score * 100).toFixed(2) + "%"}
                </strong>
                <small>
                  {finding.detail.source} · {finding.detail.risk} ·{" "}
                  {finding.detail.count} matches · {finding.state}
                </small>
                <small>
                  {finding.detail.area
                    ? "Approximate camera area · " +
                      finding.detail.area.y.toFixed(4) +
                      ", " +
                      finding.detail.area.x.toFixed(4)
                    : "Case pin only · no object coordinates"}
                </small>
                {finding.state === "Approved" && (
                  <small>
                    Check for repeat litter in this area. Include approved
                    evidence in FutureLab or a transit scenario.
                  </small>
                )}
                {["Open", "Reopened"].includes(finding.alarm_state) && (
                  <button
                    disabled={waiting}
                    className="outline"
                    onClick={async () => {
                      wait(true);
                      try {
                        await api("/alerts/acknowledge", {
                          id: finding.alert,
                          state: "Acknowledged",
                          note: "Camera review",
                        });
                        set(await api<Status>("/sky/status"));
                      } catch (e) {
                        error((e as Error).message);
                      } finally {
                        wait(false);
                      }
                    }}
                  >
                    Acknowledge hazard
                  </button>
                )}
                {finding.state === "Pending" && (
                  <div className="row">
                    <button
                      className="primary"
                      disabled={waiting}
                      onClick={() => void review("Approved")}
                    >
                      Link evidence
                    </button>
                    <button
                      disabled={waiting}
                      onClick={() => void review("Dismissed")}
                    >
                      Dismiss
                    </button>
                  </div>
                )}
                <button className="outline" onClick={() => open(finding.cid)}>
                  Review case {finding.cid}
                </button>
              </>
            ) : (
              <>
                <p>Start analysis to check for litter.</p>
                <small>
                  After {hold} matching samples, review the crop here. A case
                  needs human approval before evidence is linked.
                </small>
              </>
            )}
          </div>
          <div className="skyPlots panel">
            <Plot
              name="Objects / frame"
              values={samples.map((s) => s.objects)}
            />
            <Plot
              name="Inference · ms"
              values={samples.map((s) => s.latency)}
            />
            <Plot
              name="Sampled FPS"
              values={samples
                .slice(1)
                .map((s, i) => 1000000 / (s.at - samples[i].at))}
            />
          </div>
        </>
      )}
    </section>
  );
}
