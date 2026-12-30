import { useState } from "react";
import { Camera } from "./sky-camera";
import { preparePhoto } from "./report";
import type { Draft } from "./waste-capture";
import { ArrowRight, ScanLine, Download } from "lucide-react";

export type Note = { text: string; category: string; images: string[] };
export function Guest({
  hi,
  api,
  categories,
  signIn,
  leave,
  initial,
}: {
  hi: boolean;
  api: <T>(path: string, body?: unknown) => Promise<T>;
  categories: string[];
  signIn: (note: Note) => void;
  leave: () => void;
  initial?: Note;
}) {
  const [camera, show] = useState(false),
    [text, edit] = useState(initial?.text || ""),
    [category, choose] = useState(initial?.category || "Road litter"),
    [images, set] = useState<string[]>(initial?.images || []),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  function attach(d: Draft) {
    const photos = [d.image, ...(d.extra || [])];
    if (images.length === 4) {
      warn("Remove a photo to add a new one.");
      show(false);
      return;
    }
    set([...images, ...photos].slice(0, 4));
    choose(d.issue === "Overflowing bin" ? d.issue : "Road litter");
    edit((v) =>
      [
        v,
        d.issue +
          " · " +
          d.material +
          " · " +
          d.source +
          " · " +
          new Date(d.captured / 1000).toISOString(),
      ]
        .filter(Boolean)
        .join("\n")
        .slice(0, 1000),
    );
    show(false);
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([text + "\n\n" + category], {
        type: "text/plain;charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "nagar-draft.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <section className="guestDesk stack">
      <div className="between">
        <div className="eyebrow">{hi ? "अतिथि" : "Guest workspace"}</div>
        <button className="outline" onClick={leave}>
          {hi ? "बाहर जाएँ" : "Exit guest"}
        </button>
      </div>
      {camera ? (
        <>
          <button className="outline" onClick={() => show(false)}>
            ← {hi ? "मसौदा" : "Back to draft"}
          </button>
          <Camera
            citizen
            webcam
            api={api}
            onReport={attach}
            demo={false}
            cid=""
            cases={[]}
            select={() => {}}
            open={() => {}}
            device={hi ? "कचरा जाँच" : "Waste inspection"}
            refresh={async () => {}}
            lite={false}
            busy={false}
            command={() => {}}
          />
        </>
      ) : (
        <div className="panel stack">
          <h1>{hi ? "शिकायत का मसौदा" : "Prepare a report"}</h1>
          <small>
            {hi
              ? "मसौदा इसी टैब में है। नगर निगम को भेजने के लिए साइन इन करें।"
              : "Your draft stays in this tab. Sign in to confirm the map pin and send it to the city."}
          </small>
          <button
            className="primary"
            onClick={() => show(true)}
            disabled={busy || images.length === 4}
          >
            <ScanLine />
            {hi ? "कैमरा खोलें" : "Inspect with camera"}
          </button>
          <label>
            {hi ? "श्रेणी" : "Category"}
            <select value={category} onChange={(e) => choose(e.target.value)}>
              {(categories.length ? categories : ["Road litter"]).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            {hi ? "विवरण" : "Description"}
            <textarea
              rows={4}
              maxLength={1000}
              value={text}
              onChange={(e) => edit(e.target.value)}
              placeholder={
                hi
                  ? "समस्या और स्थान लिखें"
                  : "What happened? Include a street or landmark."
              }
            />
          </label>
          <label>
            {hi ? "तस्वीरें" : "Photos"} · {images.length}/4
            <input
              type="file"
              accept="image/jpeg,image/webp,image/png"
              multiple
              disabled={busy || images.length === 4}
              onChange={async (e) => {
                const files = Array.from(e.target.files || []);
                e.target.value = "";
                warn("");
                wait(true);
                try {
                  if (files.length + images.length > 4)
                    throw Error("Choose up to four images.");
                  const added = await Promise.all(files.map(preparePhoto));
                  set((old) => [...old, ...added]);
                } catch (e) {
                  warn((e as Error).message);
                } finally {
                  wait(false);
                }
              }}
            />
          </label>
          <div className="photoStrip">
            {images.map((src, i) => (
              <button
                key={i}
                aria-label={"Remove photo " + (i + 1)}
                onClick={() => set(images.filter((_, n) => n !== i))}
              >
                <img src={src} alt="" />×
              </button>
            ))}
          </div>
          {error && <small role="alert">{error}</small>}
          <div className="between">
            <button
              disabled={!text.trim()}
              className="outline"
              onClick={download}
            >
              <Download />
              {hi ? "टेक्स्ट डाउनलोड" : "Save text"}
            </button>
            <button
              disabled={busy}
              onClick={() => signIn({ text, category, images })}
            >
              {hi ? "साइन इन करें" : "Sign in to submit"}
              <ArrowRight />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
