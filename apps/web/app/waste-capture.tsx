import { useState, useEffect } from "react";
export type Region = { label: string; box: number[]; score?: number };
export type Reading = {
  issue: string;
  visible: string;
  material?: string;
  objects?: Region[];
  local?: boolean;
  sceneScore?: number;
};
export type Draft = {
  image: string;
  extra?: string[];
  score?: number;
  model?: string;
  captured: number;
  issue: string;
  source: string;
  material: string;
};
export const wasteIssues = new Set([
  "Garbage pile",
  "Overflowing bin",
  "Discarded litter",
]);
export function kind(material: string) {
  if (["Food Organics", "Vegetation"].includes(material))
    return "Wet · " + material;
  if (
    [
      "Plastic",
      "Metal",
      "Glass",
      "Paper",
      "Cardboard",
      "Textile Trash",
    ].includes(material)
  )
    return "Dry · " + material;
  return material;
}
export function overlay(
  canvas: HTMLCanvasElement,
  frame: HTMLCanvasElement,
  objects: Region[],
) {
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext("2d")!;
  ctx.lineWidth = 3;
  ctx.font = "bold 16px system-ui";
  for (const {
    box: [x, y, w, h],
    label,
  } of objects) {
    ctx.strokeStyle = ctx.fillStyle = label === "Waste" ? "#ffb990" : "#77edd8";
    ctx.strokeRect(x, y, w, h);
    const width = ctx.measureText(label).width + 14,
      left = Math.max(0, Math.min(x, canvas.width - width)),
      top = Math.max(0, y - 25);
    ctx.fillRect(left, top, width, 25);
    ctx.fillStyle = "#10292b";
    ctx.fillText(label, left + 7, top + 18);
  }
}
export function snapshot(
  frame: HTMLCanvasElement,
  r: Reading,
  source: string,
  captured: number,
): Draft | null {
  if (!wasteIssues.has(r.issue)) return null;
  const areas = (r.objects || [])
    .filter((o) => o.label === "Waste")
    .map((o) => o.box);
  if (!areas.length && !r.local) return null;
  const x = areas.length ? Math.min(...areas.map((b) => b[0])) : 0,
    y = areas.length ? Math.min(...areas.map((b) => b[1])) : 0;
  const right = areas.length
    ? Math.max(...areas.map((b) => b[0] + b[2]))
    : frame.width;
  const bottom = areas.length
    ? Math.max(...areas.map((b) => b[1] + b[3]))
    : frame.height;
  const cut = document.createElement("canvas");
  cut.width = right - x;
  cut.height = bottom - y;
  const ctx = cut.getContext("2d")!;
  ctx.drawImage(frame, -x, -y);
  for (const o of r.objects || []) {
    if (["Person", "Car", "Bus", "Truck", "Motorcycle"].includes(o.label)) {
      const [a, b, w, h] = o.box;
      ctx.fillStyle = "#10292b";
      ctx.fillRect(a - x, b - y, w, h);
    }
  }
  const scale = Math.min(1, 560 / cut.width, 360 / cut.height);
  const thumb = document.createElement("canvas");
  thumb.width = Math.max(64, Math.round(cut.width * scale));
  thumb.height = Math.max(48, Math.round(cut.height * scale));
  thumb.getContext("2d")!.drawImage(cut, 0, 0, thumb.width, thumb.height);
  return {
    score: r.sceneScore,
    model: r.local ? "Nexus scene v1" : "Gemini review",
    image: thumb.toDataURL("image/jpeg", 0.85),
    source,
    captured,
    issue: r.issue,
    material: r.material || "Uncertain",
  };
}
export function save(d: Draft) {
  const a = document.createElement("a");
  a.download =
    "Nagar-" +
    d.source +
    "-" +
    d.material +
    "-" +
    Math.floor(d.captured / 1000) +
    ".jpg";
  a.href = d.image;
  a.click();
}
export function CaptureReview({
  draft,
  citizen,
  onReport,
  discard,
  cases,
  submit,
}: {
  draft: Draft;
  citizen?: boolean;
  onReport?: (d: Draft) => void;
  discard: () => void;
  cases: { id: string; category: string }[];
  submit: (id: string, material: string) => Promise<void>;
}) {
  const [expired, expire] = useState(
    () => Date.now() - draft.captured / 1000 > 1800000,
  );
  useEffect(() => {
    const timer = setTimeout(
      () => expire(true),
      Math.max(0, draft.captured / 1000 + 1800000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [draft.captured]);
  const [material, correct] = useState(draft.material),
    [id, set] = useState(""),
    [busy, wait] = useState(false),
    [problem, error] = useState("");
  return (
    <article className="stack captureReview">
      <div className="eyebrow">Local draft · {draft.source}</div>
      <img
        className="skyCrop"
        src={draft.image}
        alt="Waste capture for review"
      />
      {draft.extra?.length ? (
        <div className="photoStrip">
          {draft.extra.map((src, i) => (
            <img key={i} alt={"Evidence " + (i + 2)} width={84} src={src} />
          ))}
        </div>
      ) : null}
      <strong>
        {draft.issue} · {kind(draft.material)}
      </strong>
      <small>
        {new Date(draft.captured / 1000).toLocaleTimeString()} · Check the crop
        for bystanders and confirm the case location.
      </small>
      <details>
        <summary>Check material</summary>
        <label>
          Review classification
          <select
            disabled={busy}
            value={material}
            onChange={(e) => correct(e.target.value)}
          >
            {[
              "Dry waste",
              "Wet waste",
              "Uncertain",
              "Mixed",
              "Plastic",
              "Metal",
              "Glass",
              "Paper",
              "Cardboard",
              "Textile Trash",
              "Miscellaneous Trash",
              "Food Organics",
              "Vegetation",
              "Possible medical",
            ].map((m) => (
              <option key={m} value={m}>
                {kind(m)}
              </option>
            ))}
          </select>
        </label>
      </details>
      {onReport && (
        <button
          className="primary"
          disabled={busy}
          onClick={() => onReport({ ...draft, material })}
        >
          New report
        </button>
      )}
      {!citizen && expired && (
        <small>
          Older than 30 minutes. Use New report to keep the original time.
        </small>
      )}
      {!citizen && !expired && (
        <>
          <label>
            Case for review
            <select
              disabled={busy}
              value={id}
              onChange={(e) => set(e.target.value)}
            >
              <option value="">Choose a case</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} · {c.category}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            disabled={busy || !id}
            onClick={async () => {
              wait(true);
              try {
                await submit(id, material);
              } catch (e) {
                error((e as Error).message);
              } finally {
                wait(false);
              }
            }}
          >
            {busy ? "Sending…" : "Send for officer review"}
          </button>
        </>
      )}
      <div className="between">
        <button
          className="outline"
          onClick={() => save({ ...draft, material })}
        >
          Save JPEG
        </button>
        <button disabled={busy} onClick={discard}>
          Discard
        </button>
      </div>
      {problem && <small role="alert">{problem}</small>}
    </article>
  );
}
