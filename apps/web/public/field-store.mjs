// One encrypted field pack per browser profile, independent of any auth token.
async function record(value, expected) {
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open("nagar-shift", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("pack");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "pack",
        value === undefined ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("pack"),
        read = store.get(1);
      read.onsuccess = () => {
        if (value === undefined) return;
        if (read.result?.version !== expected) {
          tx.abort();
          return;
        }
        if (value === null) store.delete(1);
        else store.put(value, 1);
      };
      tx.oncomplete = () => resolve(read.result);
      tx.onabort = () =>
        reject(
          Error("Storage full or pack changed. Unlock again before editing."),
        );
    });
  } finally {
    db.close();
  }
}
async function derive(pass, salt) {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function pack(pass, data) {
  const old = await record(undefined, undefined);
  if (old && data)
    throw Error("A pack already exists. Restore and clear it first.");
  if (!old && !data) throw Error("No saved pack on this device.");
  if (pass.length < 12) throw Error("Use at least 12 characters.");
  const salt = old?.salt || crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(pass, salt);
  let version = old?.version;
  if (old) {
    try {
      data = JSON.parse(
        new TextDecoder().decode(
          await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: old.iv },
            key,
            old.body,
          ),
        ),
      );
    } catch {
      throw Error("Incorrect passphrase or damaged pack.");
    }
  }
  async function save(next) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(JSON.stringify(next)),
    );
    const fresh = crypto.randomUUID();
    await record({ salt, body, iv, version: fresh }, version);
    version = fresh;
  }
  if (!old) await save(data);
  return { data, save, clear: () => record(null, version) };
}
