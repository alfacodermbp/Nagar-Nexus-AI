export type Pending = {
  id: string;
  status: string;
  note: string;
  image: string;
};
const keyName = "nagar-field-v1";
async function storage() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(keyName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("work");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  return async (id: string, value?: unknown) => {
    try {
      return await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(
            "work",
            value === undefined ? "readonly" : "readwrite",
          ),
          s = tx.objectStore("work");
        const r =
          value === undefined
            ? s.get(id)
            : value === null
              ? s.delete(id)
              : s.put(value, id);
        tx.oncomplete = () => resolve(r.result);
        tx.onabort = () =>
          reject(Error("Offline storage full. Keep this tab open."));
      });
    } finally {
      db.close();
    }
  };
}
export async function outbox(
  owner: string,
  items?: Pending[],
): Promise<Pending[]> {
  const slot = keyName + "-slot";
  if (!sessionStorage.getItem(slot))
    sessionStorage.setItem(slot, crypto.randomUUID());
  const id = keyName + sessionStorage.getItem(slot) + owner;
  let raw = sessionStorage.getItem(id);
  if (!raw && !items) return [];
  if (!raw) {
    raw = JSON.stringify(
      Array.from(crypto.getRandomValues(new Uint8Array(32))),
    );
    sessionStorage.setItem(id, raw);
  }
  const key = await crypto.subtle.importKey(
    "raw",
    new Uint8Array(JSON.parse(raw)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const run = await storage();
  if (items) {
    if (!items.length) {
      await run(id, null);
      sessionStorage.removeItem(id);
      return [];
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(JSON.stringify(items)),
    );
    await run(id, { iv, body });
    return items;
  }
  const record = (await run(id)) as
    { iv: Uint8Array<ArrayBuffer>; body: ArrayBuffer } | undefined;
  if (!record) return [];
  const data = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: record.iv },
    key,
    record.body,
  );
  return JSON.parse(new TextDecoder().decode(data));
}
