import { useState } from "react";
export type Reply = {
  summary: string;
  provider: string;
  ward: string;
  topic: string;
  refs: string[];
  at: number;
};
export default function Copilot({
  ask,
  open,
  staff,
}: {
  ask: (b: unknown) => Promise<Reply>;
  open: (id: string) => void;
  staff: boolean;
}) {
  const [q, set] = useState(""),
    [history, save] = useState<(Reply & { q: string })[]>([]),
    [cloud, toggle] = useState(false),
    [rain, R] = useState(55),
    [budget, B] = useState(3000),
    [busy, wait] = useState(false),
    [error, E] = useState("");
  return (
    <>
      <h2>Operations copilot</h2>
      <small>
        Read-only · Uses your visible cases. Ask a follow-up to keep the current
        ward, or say “all wards”.
      </small>
      <div className="row">
        {[
          "Which cases are overdue?",
          "High priority cases",
          "Compare wards",
          ...(staff ? ["Plan dispatch"] : []),
        ].map((x) => (
          <button key={x} className="outline" onClick={() => set(x)}>
            {x}
          </button>
        ))}
      </div>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          E("");
          try {
            const a = await ask({
              question: q,
              cloud,
              ward: history[0]?.ward || "",
              rain,
              budget,
            });
            save([{ ...a, q }, ...history].slice(0, 6));
            set("");
          } catch {
            E("Could not load cases. Check your connection.");
          } finally {
            wait(false);
          }
        }}
      >
        <textarea
          aria-label="Ask copilot"
          value={q}
          minLength={2}
          required
          maxLength={350}
          placeholder="Which ward needs attention?"
          onChange={(e) => set(e.target.value)}
        />
        {staff && (
          <div className="row">
            <label>
              Plan budget (₹)
              <input
                type="number"
                min={0}
                max={1000000}
                value={budget}
                onChange={(e) => B(+e.target.value)}
              />
            </label>
            <label>
              Rain (mm)
              <input
                type="number"
                min={0}
                max={300}
                value={rain}
                onChange={(e) => R(+e.target.value)}
              />
            </label>
          </div>
        )}
        <label>
          <input
            type="checkbox"
            checked={cloud}
            onChange={(e) => toggle(e.target.checked)}
          />{" "}
          Use Gemini for this question. Omit private details.
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Checking…" : "Ask"}
        </button>
      </form>
      {error}
      {history.map((a) => (
        <article className="panel" key={a.at}>
          <b>{a.q}</b>
          <p>{a.summary}</p>
          <small>
            {a.provider} · {a.ward} · {a.topic} ·{" "}
            {new Date(a.at / 1000).toLocaleTimeString()}
          </small>
          <div className="row">
            {a.refs.map((id) => (
              <button key={id} onClick={() => open(id)}>
                {id}
              </button>
            ))}
          </div>
        </article>
      ))}
    </>
  );
}
