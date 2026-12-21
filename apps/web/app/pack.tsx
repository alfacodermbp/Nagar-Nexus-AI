import { useState } from "react";
import { pack } from "../public/field-store.mjs";
import type { Pending } from "./outbox";
type Job = {
  id: string;
  ward: string;
  status: string;
  category: string;
  x: number;
  y: number;
};
export default function FieldPack({
  jobs,
  owner,
  queue,
  restore,
}: {
  jobs: Job[];
  owner: string;
  queue: Pending[];
  restore: (items: Pending[]) => Promise<void>;
}) {
  const [pass, input] = useState(""),
    [feedback, say] = useState(""),
    [busy, wait] = useState(false);
  async function run(mode: string) {
    wait(true);
    try {
      if (mode === "save") {
        if (!navigator.serviceWorker)
          throw Error("Offline mode needs HTTPS or localhost.");
        await navigator.serviceWorker.ready;
        const cache = await caches.match("/field-offline.html");
        if (!cache || !(await caches.match("/field-store.mjs")))
          throw Error("Waiting for offline installation. Retry shortly.");
        await pack(pass, {
          owner,
          queue,
          jobs: jobs
            .filter((j) => ["Assigned", "In Progress"].includes(j.status))
            .map(({ id, ward, status, category, x, y }) => ({
              id,
              ward,
              status,
              category,
              x,
              y,
            })),
          at: new Date().getTime(),
        });
        say("Pack ready. Open Offline desk for persistent updates.");
      } else {
        const saved = await pack(pass, undefined);
        if (saved.data.owner !== owner)
          throw Error("Sign in with the original worker account.");
        if (mode === "clear") {
          if (confirm("Erase this device pack including any unsynced work?")) {
            await saved.clear();
            say("Pack removed.");
          }
        } else {
          const items: Pending[] = saved.data.queue;
          if (queue.length) throw Error("Sync the current tab first.");
          const pending = items.filter((item) => {
            const job = jobs.find((j) => j.id === item.id);
            if (!job) throw Error("Assignment changed. Review before syncing.");
            return (
              job.status === "Assigned" ||
              (job.status === "In Progress" && item.status === "Completed")
            );
          });
          await restore(pending);
          say(
            pending.length
              ? "Restored. Select Sync updates, then clear the pack."
              : "No pending changes. Clear the pack when finished.",
          );
        }
      }
      input("");
    } catch (e) {
      say(e instanceof Error ? e.message : "Device storage unavailable.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="field">
      <summary>Offline pack</summary>
      <small>
        Save jobs before leaving coverage. Use Offline desk for changes that
        survive closing the browser. Return here with the same account to
        restore. Keep the passphrase separate from your login.
      </small>
      <input
        type="password"
        value={pass}
        placeholder="Pack passphrase · 12+ characters"
        aria-label="Pack passphrase"
        autoComplete="off"
        onChange={(e) => input(e.target.value)}
      />
      <div className="row">
        {["Save", "Restore", "Clear"].map((m) => (
          <button key={m} disabled={busy} onClick={() => run(m.toLowerCase())}>
            {m} pack
          </button>
        ))}
        <a href="/field-offline.html" target="_blank" rel="noreferrer">
          Offline desk ↗
        </a>
      </div>
      <small role="status">{feedback}</small>
    </details>
  );
}
