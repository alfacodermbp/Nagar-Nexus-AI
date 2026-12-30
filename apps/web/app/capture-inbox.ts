import { createContext, useState, useEffect, useRef } from "react";
import type { Draft } from "./waste-capture";

async function store(owner: string, item?: Draft | number) {
  const db = await new Promise<IDBDatabase>((ok, fail) => {
    const open = indexedDB.open("nagar-captures", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("photos");
    open.onsuccess = () => ok(open.result);
    open.onerror = () => fail(open.error);
  });
  try {
    return await new Promise<Draft[]>((ok, fail) => {
      const tx = db.transaction(
        "photos",
        item === undefined ? "readonly" : "readwrite",
      );
      const table = tx.objectStore("photos");
      const read =
        item === undefined
          ? table.getAll(
              IDBKeyRange.bound([owner, 0], [owner, Number.MAX_SAFE_INTEGER]),
            )
          : undefined;
      if (typeof item === "number") table.delete([owner, item]);
      else if (item) table.put(item, [owner, item.captured]);
      tx.oncomplete = () => ok(read?.result ?? []);
      tx.onabort = () => fail(tx.error);
    });
  } finally {
    db.close();
  }
}
export function useInbox(owner: string) {
  const [items, set] = useState<Record<string, Draft[]>>({});
  const [failed, warn] = useState("");
  const pending = useRef(Promise.resolve());
  const persist = owner.startsWith("live:");
  useEffect(() => {
    if (!owner) return;
    if (!owner.startsWith("live:")) return;
    let active = true;
    pending.current = pending.current
      .then(async () => {
        const saved = await store(owner);
        if (active)
          set((old) => ({
            ...old,
            [owner]: Array.from(
              new Map(
                [...saved, ...(old[owner] || [])].map((d) => [d.captured, d]),
              ).values(),
            ),
          }));
      })
      .catch(() => warn(owner));
    return () => {
      active = false;
    };
  }, [owner]);
  function update(value: Draft | number) {
    if (!owner) return;
    set((old) => {
      const current = old[owner] || [];
      return {
        ...old,
        [owner]:
          typeof value === "number"
            ? current.filter((d) => d.captured !== value)
            : current.some(d=>d.captured===value.captured)?current.map(d=>d.captured===value.captured?value:d):[...current, value],
      };
    });
    if (persist)
      pending.current = pending.current
        .then(async () => {
          await store(owner, value);
        })
        .catch(() => warn(owner));
  }
  return {
    reset: () => {
      set({});
      warn("");
    },
    drafts: items[owner] || [],
    update,
    notice:
      failed === owner
        ? "Storage unavailable. Save photos before leaving."
        : owner==="guest"?"Guest photos stay in this tab.":persist
          ? "Saved on this device until submitted or discarded."
          : "Demo photos clear when you sign out.",
  };
}
export const CaptureInbox = createContext<ReturnType<typeof useInbox> | null>(
  null,
);
export function changedScene(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let changed = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (
      Math.abs(a[i] - b[i]) +
        Math.abs(a[i + 1] - b[i + 1]) +
        Math.abs(a[i + 2] - b[i + 2]) >
      105
    )
      changed++;
  }
  return changed > (a.length / 4) * 0.32;
}
