import { useEffect, useRef, useState } from "react";
import { Mic, LocateFixed, Camera, ArrowRight } from "lucide-react";
type Draft = { category: string; description: string; confident: boolean };
type Speech = {
  lang: string;
  start: () => void;
  abort: () => void;
  onend: () => void;
  onerror: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
};
type Props = {
  initial?: import("./guest").Note;
  cancelCapture?: (discard: boolean) => void;
  transit?: boolean;
  capture?: import("./waste-capture").Draft;
  hi?: boolean;
  asset?: import("./civic").Asset;
  refresh: () => Promise<void>;
  api: <T>(url: string, body: unknown) => Promise<T>;
  done: (id: string) => Promise<void>;
  pos: number[];
  pin: (p: number[]) => void;
  categories: string[];
  demo: boolean;
};
async function read(f: File) {
  if (f.size > 3100000 || !f.size)
    throw Error("Select a nonempty file under 3 MB.");
  return new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(Error("File could not be read."));
    r.readAsDataURL(f);
  });
}
// Budget the base64 JSON for all four photos below the function request limit.
export async function preparePhoto(file: File) {
  const source = await read(file);
  if (source.length < 980000) return source;
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Please select a smaller photo.");
    for (const edge of [1280, 1024, 768, 512]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL("image/jpeg", 0.82);
      if (encoded.length < 980000) return encoded;
    }
    throw Error("Please select a smaller photo.");
  } finally {
    bitmap.close();
  }
}
export default function Report({
  initial,
  cancelCapture,
  transit,
  capture,
  api,
  done,
  pos,
  pin,
  categories,
  demo,
  hi = false,
  asset,
  refresh,
}: Props) {
  type Match = { id: string; ward: string; status: string };
  const [share, setShare] = useState(false),
    [search, results] = useState<{ key: string; rows: Match[] }>();
  const [text, edit] = useState(
      initial?.text ??
        (capture
          ? [
              capture.issue,
              capture.material,
              capture.source,
              capture.model,
              capture.score
                ? "Scene score " +
                  Math.round(capture.score * 100) +
                  "% (unverified)"
                : "Needs review",
              "Extent unknown · Normal priority suggested",
              new Date(capture.captured / 1000).toISOString(),
            ].join(" · ")
          : ""),
    ),
    [category, choose] = useState(
      initial?.category ??
        (transit
          ? "Public transit"
          : capture
            ? capture.issue === "Overflowing bin"
              ? "Overflowing bin"
              : capture.issue === "Garbage pile"
                ? "Illegal dumping"
                : "Road litter"
            : asset?.kind === "Drain"
              ? "Blocked drain"
              : asset?.kind === "Collection"
                ? "Missed collection"
                : categories[0]),
    ),
    [consent, allow] = useState(false),
    [auto, toggle] = useState(false),
    [confirmed, confirm] = useState(""),
    [images, set] = useState<string[]>(
      capture
        ? [capture.image, ...(capture.extra || [])]
        : initial?.images || [],
    ),
    [message, say] = useState(""),
    [stage, wait] = useState(""),
    [language, lang] = useState("en-IN");
  const mounted = useRef(true),
    mic = useRef<Speech | null>(null),
    request = useRef(""),
    lock = useRef(false);
  const valid =
    pos[0] >= 80.26 && pos[0] <= 80.4 && pos[1] >= 26.425 && pos[1] <= 26.535;
  const locationOK = valid && confirmed === pos.join();
  const busy = !!stage;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      mic.current?.abort();
    };
  }, []);
  async function run(label: string, fn: () => Promise<void>) {
    if (lock.current || !mounted.current) return;
    lock.current = true;
    wait(label);
    say("");
    try {
      await fn();
    } catch (e) {
      say(e instanceof Error ? e.message : "Please try again.");
    } finally {
      lock.current = false;
      wait("");
    }
  }
  const key = category + pos.join();
  const hits = search?.key === key ? search.rows : undefined;
  const voice = useRef(false);
  const [scheduled, schedule] = useState(false);
  useEffect(() => {
    if (!scheduled || !locationOK || !capture || !images.length) return;
    const timer = setTimeout(() => {
      schedule(false);
      void run("Submitting…", () => submit(text, category));
    }, 8000);
    return () => clearTimeout(timer);
    // A new pin or any evidence change cancels the previous timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduled, locationOK, capture, images, text, category]);
  async function submit(description: string, kind: string) {
    if (!valid || (!demo && !locationOK))
      throw Error("Confirm the issue location first.");
    if (capture && !images.length)
      throw Error("Add a photo before submitting.");
    if (description.trim().length < 4)
      throw Error("Please describe the issue in a few words.");
    wait("Submitting report…");
    request.current ||= capture
      ? "camera-" + capture.captured
      : crypto.randomUUID();
    const { id } = await api<{ id: string }>("/complaints", {
      channel: capture ? "Camera" : voice.current ? "Voice" : "Web",
      language: language.startsWith("hi") ? "hi" : "en",
      x: pos[0],
      y: pos[1],
      category: kind,
      share,
      asset: asset?.id || "",
      description: description.trim(),
      images,
      consent,
      request: request.current,
    });
    if (mounted.current) {
      try {
        await done(id);
      } catch {
        say("Report " + id + " submitted. Refresh Cases to see it.");
      }
    }
  }
  async function assist(transcript: string, file?: File) {
    voice.current = true;
    if (!consent) {
      edit(transcript);
      return;
    }
    const result = await api<Draft>("/voice", {
      text: transcript,
      audio: file ? await read(file) : "",
      consent: true,
    });
    if (!mounted.current) return;
    if (!result.confident) {
      say(
        "Unclear issue. Check the description and choose a category before submitting.",
      );
      if (result.description) edit(result.description);
      return;
    }
    edit(result.description);
    choose(result.category);
    if (auto && locationOK) await submit(result.description, result.category);
    else
      say("AI draft ready. Check the category and location before submitting.");
  }
  function listen() {
    const w = window as unknown as {
      SpeechRecognition?: new () => Speech;
      webkitSpeechRecognition?: new () => Speech;
    };
    const S = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!S)
      return say(
        "Dictation is unavailable. Upload an MP3 or WAV with AI enabled, or type the issue.",
      );
    const recognizer = new S();
    mic.current = recognizer;
    recognizer.lang = language;
    say("");
    wait("Listening…");
    recognizer.onend = () => {
      if (!lock.current) wait("");
    };
    recognizer.onerror = () =>
      say(
        "No speech recognized. Check microphone access or upload a voice note.",
      );
    recognizer.onresult = (e) => {
      const words = e.results[0][0].transcript.trim().slice(0, 1000);
      if (!mounted.current) return;
      edit(words);
      void run("Analyzing speech…", () => assist(words));
    };
    try {
      recognizer.start();
    } catch {
      wait("");
      say("Microphone unavailable.");
    }
  }
  return (
    <form
      className="stack report"
      onSubmit={(e) => {
        e.preventDefault();
        void run("Submitting…", () => submit(text, category));
      }}
    >
      <h2>
        {hi ? "शिकायत दर्ज करें" : capture ? "Review report" : "Report an issue"}
      </h2>
      {capture && (
        <div className="row">
          <button
            type="button"
            disabled={busy}
            onClick={() => cancelCapture?.(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => cancelCapture?.(true)}
          >
            Retake evidence
          </button>
        </div>
      )}
      {scheduled && (
        <button type="button" onClick={() => schedule(false)}>
          Cancel automatic submission · 8 seconds
        </button>
      )}
      <fieldset disabled={busy || scheduled} className="stack">
        <label className="check">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => {
              allow(e.target.checked);
              toggle(false);
            }}
          />
          Allow Gemini to classify speech and analyze all photos on submission.
        </label>
        <small>
          Leave out faces and personal details. Voice files go to Gemini for
          transcription and are not stored with the report.
        </small>
        <section className="voiceBox stack">
          <strong>Voice report</strong>
          <div className="row">
            <select
              aria-label="Speech language"
              value={language}
              onChange={(e) => lang(e.target.value)}
            >
              <option value="en-IN">English</option>
              <option value="hi-IN">हिन्दी</option>
            </select>
            <button type="button" className="outline" onClick={listen}>
              <Mic />
              Speak
            </button>
          </div>
          <small>
            Dictation uses your browser’s speech service. Speak replaces the
            description.
          </small>
          {consent && (
            <label>
              Upload voice · MP3 or WAV
              <input
                type="file"
                accept="audio/mpeg,audio/wav,audio/x-wav"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void run("Analyzing recording…", () => assist("", f));
                }}
              />
            </label>
          )}
          {consent && (
            <label className="check">
              <input
                type="checkbox"
                checked={auto && locationOK}
                disabled={!locationOK}
                onChange={(e) => toggle(e.target.checked)}
              />
              Auto-submit a clear voice report at my confirmed pin
            </label>
          )}
          {consent && !locationOK && (
            <small>Confirm the location below to enable auto-submit.</small>
          )}
        </section>
        <label>
          {hi ? "श्रेणी" : "Category"}
          <select value={category} onChange={(e) => choose(e.target.value)}>
            {categories.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          {hi ? "विवरण" : "Description"}
          <textarea
            required
            minLength={4}
            maxLength={1000}
            value={text}
            onChange={(e) => edit(e.target.value)}
            placeholder={hi ? "समस्या क्या है?" : "What needs attention?"}
          />
        </label>
        <label>
          <span className="row">
            <Camera />
            Evidence · {images.length}/4 photos
          </span>
          <input
            aria-label="Evidence photos"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = "";
              void run("Preparing photos…", async () => {
                if (files.length + images.length > 4)
                  throw Error("Attach up to four photos.");
                if (
                  files.some(
                    (f) =>
                      !["image/jpeg", "image/png", "image/webp"].includes(
                        f.type,
                      ),
                  )
                )
                  throw Error("Use JPEG, PNG or WebP.");
                const extra = [];
                for (const file of files) extra.push(await preparePhoto(file));
                set([...images, ...extra]);
              });
            }}
          />
        </label>
        <small>
          JPEG, PNG or WebP · 3 MB each. You can add photos in multiple
          selections.
        </small>
        <div className="photoStrip">
          {images.map((src, i) => (
            <button
              type="button"
              key={i}
              aria-label={"Remove photo " + (i + 1)}
              onClick={() => set(images.filter((_, j) => i !== j))}
            >
              <img src={src} alt={"Photo " + (i + 1)} />×
            </button>
          ))}
        </div>
        <strong>Issue location</strong>
        <small>
          Tap the map or use GPS.{" "}
          {demo ? "The initial pin is a demo point." : ""}
        </small>
        <div className="coords">
          {["Longitude", "Latitude"].map((name, i) => (
            <label key={name}>
              {name}
              <input
                type="number"
                required
                step="any"
                value={+pos[i].toFixed(6)}
                onChange={(e) =>
                  pin(pos.map((v, j) => (j === i ? +e.target.value : v)))
                }
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          className="outline"
          onClick={() => {
            if (!navigator.geolocation) return say("GPS unavailable.");
            navigator.geolocation.getCurrentPosition(
              (p) => {
                if (mounted.current)
                  pin([p.coords.longitude, p.coords.latitude]);
              },
              () => say("GPS unavailable. Select a point on the map."),
            );
          }}
        >
          <LocateFixed />
          Use GPS
        </button>
        {!valid ? (
          <small>Choose a point within the Kanpur service area.</small>
        ) : (
          <label className="check">
            <input
              type="checkbox"
              checked={locationOK}
              onChange={(e) => {
                confirm(e.target.checked ? pos.join() : "");
                toggle(false);
              }}
            />
            {hi ? "मैंने स्थान की पुष्टि की है" : "I confirm the pin marks this issue"}
          </label>
        )}
        {asset && (
          <b>
            {asset.label} · {asset.id}
          </b>
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={share}
            onChange={(e) => setShare(e.target.checked)}
          />
          {hi
            ? "आसपास के लोगों को प्रकार, वार्ड, नंबर और स्थिति दिखाएँ"
            : "Let neighbours find this report by category, ward, ID and status"}
        </label>
        <button
          type="button"
          className="outline"
          disabled={!valid}
          onClick={() =>
            run("Searching…", async () =>
              results({
                key,
                rows: await api<Match[]>("/nearby", {
                  category,
                  x: pos[0],
                  y: pos[1],
                }),
              }),
            )
          }
        >
          {hi ? "आसपास की शिकायत खोजें" : "Check nearby reports"}
        </button>
        {hits?.length === 0 && (
          <small>No shared matches within 180 m this week.</small>
        )}
        {hits?.map((h) => (
          <button
            type="button"
            className="outline"
            key={h.id}
            onClick={() =>
              run("Saving…", async () => {
                await api(
                  "/community/" + h.id,
                  images.length ? { image: images[0], consent: true } : {},
                );
                results(undefined);
                say("Following " + h.id + ". Check Civic alerts for updates.");
                await refresh();
              })
            }
          >
            {h.id} · {h.ward} · {h.status} ·{" "}
            {images.length
              ? "Follow and send first photo to staff"
              : "Follow instead of submitting"}
          </button>
        ))}
        {capture && locationOK && images.length >= 3 && (
          <button
            type="button"
            className="outline"
            onClick={() => schedule(true)}
          >
            Auto-submit these photos at this pin in 8 seconds
          </button>
        )}
        <button className="primary" disabled={!valid || (!demo && !locationOK)}>
          {hi ? "शिकायत भेजें" : "Submit report"} <ArrowRight />
        </button>
      </fieldset>
      {stage === "Listening…" && (
        <button type="button" onClick={() => mic.current?.abort()}>
          Cancel listening
        </button>
      )}
      <output className="reportStatus" aria-live="polite">
        {stage || message}
      </output>
    </form>
  );
}
