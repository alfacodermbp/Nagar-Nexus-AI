"use strict";
const el = (k) => document.getElementById(k),
  tell = (s) => (el("status").textContent = s);
const service = "6e400001-b5a3-f393-e0a9-e50e24dcca9e",
  tx = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
let track = [],
  device,
  channel,
  buffer = "",
  last = 0;
const decoder = new TextDecoder();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("./sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      el("offline").textContent = "Ready offline · bookmark this page";
    })
    .catch(() => (el("offline").textContent = "Offline caching unavailable"));
} else el("offline").textContent = "Offline caching unavailable";
function validate(p, prev) {
  const ok = (k, min, max) =>
    Number.isFinite(p[k]) && p[k] >= min && p[k] <= max;
  if (
    !ok("x", -180, 180) ||
    !ok("y", -90, 90) ||
    !ok("altitude", -500, 10000) ||
    !ok("speed", 0, 150) ||
    !ok("battery", 0, 100) ||
    !Number.isSafeInteger(p.at) ||
    p.at <= 0 ||
    p.at <= (prev?.at || 0)
  )
    throw Error();
  return {
    x: p.x,
    y: p.y,
    altitude: p.altitude,
    speed: p.speed,
    battery: p.battery,
    at: p.at,
  };
}
function draw() {
  const p = track.at(-1);
  el("count").textContent = track.length;
  el("download").disabled = !p;
  el("alt").textContent = p ? p.altitude.toFixed(1) + " m" : "—";
  el("speed").textContent = p ? p.speed.toFixed(1) + " m/s" : "—";
  el("battery").textContent = p ? p.battery + "%" : "—";
  el("fix").textContent = p
    ? p.y.toFixed(5) + ", " + p.x.toFixed(5) + " · GPS trail"
    : "No GPS fix";
  const ctx = document.querySelector("canvas").getContext("2d");
  ctx.clearRect(0, 0, 640, 180);
  if (!p) return;
  const xs = track.map((s) => (s.x - p.x) * Math.cos((p.y * Math.PI) / 180)),
    ys = track.map((s) => p.y - s.y);
  const scale = Math.min(
    300 / Math.max(0.0001, ...xs.map(Math.abs)),
    78 / Math.max(0.0001, ...ys.map(Math.abs)),
  );
  ctx.beginPath();
  track.forEach((_, i) => ctx.lineTo(320 + scale * xs[i], 90 + scale * ys[i]));
  ctx.strokeStyle = "#7af1cf";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#ffbd96";
  ctx.fillRect(315, 85, 10, 10);
}
function receive(e) {
  buffer += decoder.decode(e.target.value, { stream: true });
  const lines = buffer.split("\n");
  buffer = lines.pop();
  if (buffer.length > 4096) buffer = "";
  for (const line of lines) {
    try {
      const p = validate(JSON.parse(line), track.at(-1));
      track.push(p);
      if (track.length > 1000) track.shift();
      last = Date.now();
      tell(
        p.battery <= 20
          ? "Low battery · " + p.battery + "%"
          : "BLE · receiving",
      );
      draw();
    } catch {
      tell("Ignored invalid or out-of-order packet");
    }
  }
}
function detach() {
  channel?.removeEventListener("characteristicvaluechanged", receive);
  device?.removeEventListener("gattserverdisconnected", detach);
  device?.gatt?.disconnect();
  channel = device = undefined;
  last = 0;
  buffer = "";
  el("connect").disabled = false;
  el("stop").disabled = true;
  el("file").disabled = false;
  tell("Disconnected");
}
el("connect").onclick = async () => {
  if (!navigator.bluetooth)
    return tell(
      "Bluetooth unavailable. Try Chrome or Edge on a supported device.",
    );
  if (track.length) return tell("Save or clear the current track first.");
  el("connect").disabled = el("file").disabled = true;
  try {
    device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [service] }],
    });
    device.addEventListener("gattserverdisconnected", detach);
    const server = await device.gatt.connect();
    channel = await (
      await server.getPrimaryService(service)
    ).getCharacteristic(tx);
    channel.addEventListener("characteristicvaluechanged", receive);
    await channel.startNotifications();
    el("stop").disabled = false;
    tell("Connected · waiting for telemetry");
  } catch {
    detach();
    tell("No connection. Check bridge and pairing.");
  }
};
setInterval(() => {
  if (last && Date.now() - last > 10000)
    tell("Stale · no new sample for 10 seconds");
}, 2000);
el("stop").onclick = detach;
el("download").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(track)], { type: "application/json" }),
  );
  a.download = "nexus-track.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
el("clear").onclick = () => {
  track = [];
  last = 0;
  draw();
  tell(channel ? "Connected · waiting" : "Track cleared");
};
el("file").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    if (file.size > 1000000 || track.length) throw Error();
    const values = JSON.parse(await file.text());
    if (!Array.isArray(values) || !values.length || values.length > 1000)
      throw Error();
    const rows = [];
    for (const v of values) rows.push(validate(v, rows.at(-1)));
    track = rows;
    draw();
    tell("Replay · saved track");
  } catch {
    tell("Clear the track or select a valid JSON file");
  }
};
