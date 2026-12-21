"use strict";
const $ = (id) => document.getElementById(id),
  all = (q) => document.querySelectorAll(q);
const samples = [
  {
    name: "Fern & Field",
    type: "Website",
    headline: "Gardens for slow mornings.",
    description:
      "A landscape studio in Bengaluru. Explore three of our favorite small spaces.",
    color: "#c8dab4",
    entries:
      "Courtyard garden | A shaded retreat with native ferns.\nTerrace orchard | Citrus trees and herbs above the city.\nRain garden | A low-water planting plan for a family home.",
  },
  {
    name: "Launch List",
    type: "Checklist app",
    headline: "Ready for launch?",
    description: "Check off each task before the Friday release.",
    color: "#c4b8fa",
    entries:
      "Check the mobile layout\nReview the homepage copy\nTest the sign-up flow\nPublish the release notes",
  },
  {
    name: "Pocket Ledger",
    type: "Budget app",
    headline: "Studio expenses",
    description: "Track this month’s project spending in USD.",
    color: "#f9b446",
    entries:
      "Illustrations | 420\nHosting | 32\nType licenses | 150\nPrinting | 87",
  },
];
const editor = $("editor"),
  modal = $("create"),
  frame = document.querySelector("iframe");
let initial, project, controller;
const key = "orvo-studio-project-v1";
function demos(filter = "All") {
  $("cards").replaceChildren();
  all("#filters button").forEach(
    (b) => (b.ariaPressed = String(b.textContent === filter)),
  );
  samples.forEach((s, i) => {
    if (filter !== "All" && (filter === "Websites") !== (i === 0)) return;
    const b = document.createElement("button");
    b.className = "sample";
    b.innerHTML =
      '<div class="art art' +
      i +
      '"><span>' +
      s.name +
      "</span></div><strong>" +
      s.name +
      " ↗</strong>" +
      s.type +
      " · Open demo";
    b.onclick = () => openProject(s, "Demo data");
    $("cards").append(b);
  });
}
demos();
all("#filters button").forEach((b) => (b.onclick = () => demos(b.textContent)));
all("[data-filter]").forEach(
  (a) => (a.onclick = () => demos(a.dataset.filter + "s")),
);
document.querySelector(".underline").onclick = () => demos();
function menu(on) {
  $("links").classList.toggle("open", on);
  $("menu").ariaExpanded = String(on);
  $("menu").textContent = on ? "×" : "☰";
}
$("menu").onclick = () => menu(!$("links").classList.contains("open"));
$("links").addEventListener("click", () => menu(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") menu(false);
});
all(".close").forEach((b) => (b.onclick = () => b.closest("dialog").close()));
all("[data-start]").forEach(
  (b) =>
    (b.onclick = () => {
      modal.showModal();
      $("title").focus();
    }),
);
all("[data-help]").forEach((b) => (b.onclick = () => $("help").showModal()));
function download(name, body, type) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([body], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
$("download").onclick = () =>
  download(
    "orvo-review.txt",
    [
      $("focus").value,
      $("notes").value,
      ...(editor.open
        ? [
            project.name,
            project.type,
            project.headline,
            project.description,
            project.entries,
          ]
        : []),
    ].join("\n\n"),
    "text/plain",
  );
function draft() {
  const sample = samples[$("type").selectedIndex];
  return {
    ...sample,
    name: $("title").value.trim(),
    headline: $("title").value.trim(),
    description: $("prompt").value.trim(),
  };
}
$("local").onclick = () => {
  if ($("brief").reportValidity())
    openProject(draft(), "Local template · sample entries");
};
modal.onclose = () => {
  controller?.abort();
  $("notice").textContent = "";
};
$("brief").onsubmit = async (e) => {
  e.preventDefault();
  const d = draft();
  controller = new AbortController();
  const signal = controller.signal;
  const timer = setTimeout(() => controller.abort(), 22000);
  $("generate").disabled = true;
  $("notice").textContent = "Drafting your project…";
  try {
    const r = await fetch("/orvo/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: d.name,
        kind: d.type,
        brief: d.description,
      }),
      signal,
    });
    if (!r.ok) throw Error();
    const content = await r.json();
    if (modal.open && !signal.aborted)
      openProject(
        {
          ...d,
          headline: content.headline,
          description: content.description,
          entries: content.entries.join("\n"),
        },
        "Gemini draft",
      );
  } catch {
    if (modal.open)
      $("notice").textContent =
        "AI is unavailable. Retry or build from a local template.";
  } finally {
    clearTimeout(timer);
    $("generate").disabled = false;
  }
};
const fields = ["name", "headline", "description", "color", "entries"];
function fill() {
  project = { ...initial };
  fields.forEach((k) => ($(k).value = project[k]));
  $("entryLabel").textContent =
    project.type === "Website"
      ? "Projects · Title | Description per line"
      : project.type === "Budget app"
        ? "Expenses · Label | USD amount per line"
        : "Tasks · One per line";
  $("saved").textContent = "";
  update();
}
function openProject(d, label) {
  if (modal.open) modal.close();
  initial = { ...d };
  $("source").textContent = label + " / " + d.type;
  $("reset").textContent = label === "Demo data" ? "Reset demo" : "Reset edits";
  editor.showModal();
  fill();
  editor.scrollTop = 0;
}
$("reset").onclick = fill;
$("fields").oninput = () => {
  fields.forEach((k) => (project[k] = $(k).value));
  $("saved").textContent = "Unsaved edits";
  update();
};
$("fields").onsubmit = (e) => {
  e.preventDefault();
  try {
    localStorage.setItem(key, JSON.stringify(project));
    $("saved").textContent = "Saved on this device · one project slot";
    $("resume").hidden = false;
  } catch {
    $("saved").textContent = "Device storage unavailable. Export instead.";
  }
};
try {
  $("resume").hidden = !localStorage.getItem(key);
} catch {}
$("resume").onclick = () => {
  try {
    const d = JSON.parse(localStorage.getItem(key));
    if (
      !d ||
      !fields.every((k) => typeof d[k] === "string") ||
      !samples.some((s) => s.type === d.type)
    )
      throw Error();
    openProject(d, "Saved project");
  } catch {
    $("resume").textContent = "Saved project unavailable";
  }
};
function width(phone) {
  frame.classList.toggle("phone", phone);
  $("phone").ariaPressed = String(phone);
  $("wide").ariaPressed = String(!phone);
}
$("phone").onclick = () => width(true);
$("wide").onclick = () => width(false);
function escapeText(x) {
  const el = document.createElement("span");
  el.textContent = x;
  return el.innerHTML;
}
function page() {
  const p = project,
    site = p.type === "Website",
    money = p.type === "Budget app";
  const color = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#ff9977";
  const light =
    [1, 3, 5].reduce(
      (v, n, i) =>
        v + parseInt(color.slice(n, n + 2), 16) * [0.299, 0.587, 0.114][i],
      0,
    ) > 146;
  const list = p.entries
    .split("\n")
    .filter((x) => x.trim())
    .map((x) => {
      const [title, ...details] = x.split("|");
      return (
        "<article>" +
        (site
          ? "<details><summary>" +
            escapeText(title) +
            "</summary><p>" +
            escapeText(details.join("|")) +
            "</p></details>"
          : money
            ? "<label>" +
              escapeText(title) +
              ' <input type="number" min="0" step="0.01" value="' +
              Math.max(0, Number(details[0]) || 0) +
              '"></label>'
            : '<label><input type="checkbox"> ' + escapeText(x) + "</label>") +
        "</article>"
      );
    })
    .join("");
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    escapeText(p.name) +
    "</title><style>*{box-sizing:border-box}body{margin:0;font:17px/1.55 system-ui;color:#221e1c;overflow-wrap:anywhere}header{background:" +
    color +
    ";color:" +
    (light ? "#171311" : "white") +
    ";padding:6%}h1{font:italic clamp(36px,8vw,78px)/1 Georgia;letter-spacing:-.05em;margin:36px 0 16px}main{padding:5% 6%}article{padding:16px 0;border-bottom:1px solid #ddd}summary,label{cursor:pointer;font-weight:600}input{font:inherit;max-width:120px;padding:5px}input[type=checkbox]{width:19px;height:19px;vertical-align:middle}output{font-size:24px;font-weight:600}</style><header><b>" +
    escapeText(p.name) +
    "</b><h1>" +
    escapeText(p.headline) +
    "</h1>" +
    escapeText(p.description) +
    '</header><main><output aria-live="polite"></output>' +
    list +
    "</main>" +
    (site
      ? ""
      : '<script>function total(){const a=Array.from(document.querySelectorAll("input"));document.querySelector("output").textContent=' +
        (money
          ? 'a.reduce((v,i)=>v+Math.max(0,Number(i.value)||0),0).toLocaleString("en-US",{style:"currency",currency:"USD"})'
          : 'a.filter(i=>i.checked).length+" / "+a.length+" complete"') +
        "}document.oninput=total;total()<\/script>") +
    "</html>"
  );
}
function update() {
  frame.srcdoc = page();
}
$("export").onclick = () => {
  if ($("fields").reportValidity())
    download("orvo-project.html", page(), "text/html");
};
