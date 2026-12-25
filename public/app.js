// UAE Fog Watch front end: map, timeline, per-region readings, and the AI-vs-code verdicts.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const COLOR = { clear: "transparent", patchy: "#8ec3da", dense: "#f4f8fa", nodata: "#3a4a52" };
const LABEL = { clear: "Clear", patchy: "Patchy fog", dense: "Dense fog", nodata: "No data", unclear: "Hidden by cloud" };

let D = null, idx = 0, sel = null, date = null, timer = null;
const params = new URLSearchParams(location.search);

// ---- map
const map = L.map("map", { zoomControl: true, attributionControl: true, scrollWheelZoom: false, zoomSnap: 0.25 }).setView([24.4, 54.6], 7);
// OpenStreetMap's own tiles (free, no key), darkened with a CSS filter to suit the page
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 12, className: "basemap",
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · Imagery © EUMETSAT' }).addTo(map);
let overlay = null; const shapes = {};

function drawRegions() {
  for (const r of D.regions) {
    if (shapes[r.id]) continue;
    const [w, s, e, n] = r.box;
    shapes[r.id] = L.rectangle([[s, w], [n, e]], { weight: 1.5, color: "#8fa3ad", fillOpacity: 0 }).addTo(map)
      .bindTooltip(r.name, { sticky: true }).on("click", () => { sel = r.id; render(); });
  }
  // frame the watched areas (not the whole satellite picture)
  const bs = D.regions.map(r => r.box);
  map.fitBounds([[Math.min(...bs.map(b => b[1])), Math.min(...bs.map(b => b[0]))], [Math.max(...bs.map(b => b[3])), Math.max(...bs.map(b => b[2]))]], { padding: [10, 10] });
}

// what to show for a region at the current frame: the AI's checked answer if there is one, else the code check
function reading(f, id) {
  const code = f?.regions?.[id];
  const ai = D.ai[f?.t];
  if (ai?.ok && ai.verdicts?.[id]) {
    const v = ai.verdicts[id], a = ai.ai?.[id];
    if (v.verdict === "confirmed") return { level: v.level, tag: ["ok", "AI + code agree"], why: `Nemotron: ${LABEL[a.level]} (${a.percent}%) · pixels: ${code.share}% fog`, note: a.note };
    if (v.verdict === "close") return { level: v.level, tag: ["close", "a level apart"], why: `Nemotron: ${LABEL[a.level]} (${a.percent}%) · pixels: ${code.share}% (${LABEL[code.level]})`, note: a.note };
    if (v.verdict === "conflict") return { level: null, conflict: true, tag: ["bad", "withheld"], why: `Nemotron said ${LABEL[a.level]}, but only ${code.share}% of pixels are fog-coloured (${LABEL[code.level]})`, note: a.note };
    if (v.verdict === "unclear") return { level: code.level, tag: ["code", "AI: hidden by cloud"], why: `Pixels: ${code.share}% fog`, note: a?.note };
  }
  if (!code) return { level: "nodata", tag: ["code", "no image"], why: "" };
  return { level: code.level, tag: ["code", "code check only"], why: `${code.share}% of the area is fog-coloured` };
}

function render() {
  if (!D) return;
  const f = D.frames[idx];
  $("clock").textContent = f ? f.local : "--:--";
  $("clocksub").textContent = f ? `UAE time · ${new Date(D.date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}` : "";
  // satellite overlay
  if (f && !f.error) {
    const url = "/api/image?t=" + encodeURIComponent(f.t), b = [[D.frame.south, D.frame.west], [D.frame.north, D.frame.east]];
    if (!overlay) overlay = L.imageOverlay(url, b, { opacity: $("opac").value / 100 }).addTo(map); else overlay.setUrl(url);
  }
  // regions on the map and in the list
  const rows = [];
  for (const r of D.regions) {
    const x = f && !f.error ? reading(f, r.id) : { level: "nodata", tag: ["code", "no image"], why: f?.error || "" };
    const s = shapes[r.id];
    if (s) s.setStyle(x.conflict ? { color: "#ff4fa3", weight: 2.5, dashArray: "6 5", fillOpacity: 0.05, fillColor: "#ff4fa3" }
      : { color: sel === r.id ? "#76b900" : x.level === "clear" ? "#8fa3ad" : COLOR[x.level], weight: sel === r.id ? 3 : 1.5, dashArray: x.tag[0] === "code" ? "3 4" : null,
          fillColor: COLOR[x.level] || "transparent", fillOpacity: x.level === "dense" ? 0.55 : x.level === "patchy" ? 0.45 : 0 });
    rows.push(`<div class="reg${sel === r.id ? " sel" : ""}" data-id="${r.id}">
      <i class="sw" style="background:${x.conflict ? "transparent;border:2px dashed #ff4fa3" : COLOR[x.level]}"></i>
      <span class="nm">${esc(r.name)}</span>
      <span class="lv">${x.conflict ? "Uncertain" : esc(LABEL[x.level] || x.level)}<span class="tag ${x.tag[0]}">${esc(x.tag[1])}</span></span>
      <span class="why">${esc(x.why)}${x.note ? ` · <i>"${esc(x.note)}"</i>` : ""}</span></div>`);
  }
  $("rows").innerHTML = rows.join("");
  $("rows").querySelectorAll(".reg").forEach(el => el.onclick = () => { sel = el.dataset.id; const r = D.regions.find(x => x.id === sel); const [w, s, e, n] = r.box; map.flyToBounds([[s, w], [n, e]], { maxZoom: 8, duration: 0.6 }); render(); });
  const ai = D.ai[f?.t];
  $("ask").disabled = !f || f.error || !!ai?.ok;
  $("ask").textContent = ai?.ok ? "Nemotron has read this frame ✓" : "Ask Nemotron about this frame";
  $("modelnote").textContent = ai?.ok ? `${D.modelLabel} · answered in ${ai.latency?.toFixed?.(1) ?? "?"}s` : `AI: ${D.modelLabel}, through OpenRouter. Readings are saved, so each frame is read once.`;
  heatCursor();
}

// ---- night heat map
function heat() {
  const fr = D.frames;
  let h = `<table><tr class="hrs"><th></th>${fr.map(f => `<td>${f.local.endsWith(":00") ? f.local.slice(0, 2) : ""}</td>`).join("")}</tr>`;
  for (const r of D.regions) h += `<tr><th>${esc(r.name)}</th>${fr.map((f, i) => { const c = f.regions?.[r.id]; return `<td data-i="${i}" class="${D.ai[f.t]?.ok ? "ai" : ""}" title="${f.local} · ${c ? c.share + "% fog" : "no image"}" style="background:${c ? (c.level === "clear" ? "#1d2a31" : COLOR[c.level]) : "#3a1d2a"}"></td>`; }).join("")}</tr>`;
  $("heat").innerHTML = h + "</table>";
  $("heat").querySelectorAll("td[data-i]").forEach(td => td.onclick = () => { stop(); idx = +td.dataset.i; $("slider").value = idx; render(); });
}
function heatCursor() { document.querySelectorAll("#heat td[data-i]").forEach(td => td.classList.toggle("cur", +td.dataset.i === idx)); }

// ---- loading
async function load(d) {
  stop(); $("status").textContent = "Reading the night's satellite images… (the first load of a night can take a minute)";
  try {
    const r = await fetch("/api/night" + (d ? "?date=" + d : "")).then(x => x.json());
    if (r.error) throw new Error(r.error);
    D = r; date = r.date;
    $("dates").innerHTML = r.dates.map(x => `<button class="chip${x === date ? " on" : ""}" data-d="${x}">${new Date(x + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric" })}</button>`).join("");
    $("dates").querySelectorAll(".chip").forEach(b => b.onclick = () => load(b.dataset.d));
    drawRegions();
    if (!r.frames.length) { $("status").textContent = "No satellite images for this night yet. The watch runs from midnight to 6am UAE time."; $("rows").innerHTML = ""; $("heat").innerHTML = ""; return; }
    $("slider").max = r.frames.length - 1;
    // start at the foggiest frame
    let best = 0, bestScore = -1;
    r.frames.forEach((f, i) => { const sc = Object.values(f.regions || {}).reduce((a, c) => a + (c.share || 0), 0); if (sc > bestScore) { bestScore = sc; best = i; } });
    idx = params.has("t") ? Math.max(0, r.frames.findIndex(f => f.local === params.get("t"))) : best; $("slider").value = idx;
    const failed = r.frames.filter(f => f.error).length, nai = Object.values(r.ai).filter(a => a.ok).length;
    $("status").innerHTML = `${r.frames.length} satellite images · ${nai} read by Nemotron${failed ? ` · <span class="err">${failed} images unavailable</span>` : ""}`;
    heat(); render();
  } catch (e) { $("status").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
}

async function ask(t) {
  const r = await fetch("/api/analyse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t }) }).then(x => x.json());
  if (r.ok) D.ai[t] = r;
  return r;
}
$("ask").onclick = async () => {
  const f = D.frames[idx]; $("ask").disabled = true; $("status").textContent = `Nemotron is reading the ${f.local} image…`;
  const r = await ask(f.t);
  $("status").innerHTML = r.ok ? `Nemotron read the ${f.local} image in ${r.latency.toFixed(1)}s.` : `<span class="err">${esc(r.error)}</span>`;
  heat(); render();
};
$("askall").onclick = async () => {
  const hours = D.frames.filter(f => f.local.endsWith(":00") && !f.error && !D.ai[f.t]?.ok);
  if (!hours.length) { $("status").textContent = "Every hour of this night has been read."; return; }
  $("askall").disabled = true;
  for (const f of hours) {
    idx = D.frames.indexOf(f); $("slider").value = idx; render();
    $("status").textContent = `Nemotron is reading the ${f.local} image… (${hours.indexOf(f) + 1} of ${hours.length})`;
    const r = await ask(f.t);
    if (!r.ok) { $("status").innerHTML = `<span class="err">${esc(r.error)}</span>`; break; }
    heat(); render();
  }
  $("askall").disabled = false;
  if (!$("status").querySelector(".err")) $("status").textContent = "Done: every hour of this night has been read.";
};

// ---- timeline
$("slider").oninput = () => { stop(); idx = +$("slider").value; render(); };
$("opac").oninput = () => overlay?.setOpacity($("opac").value / 100);
function stop() { if (timer) { clearInterval(timer); timer = null; $("play").textContent = "▶"; } }
$("play").onclick = () => {
  if (timer) return stop();
  if (idx >= D.frames.length - 1) idx = 0;
  $("play").textContent = "❚❚";
  timer = setInterval(() => { idx++; if (idx >= D.frames.length) { idx = D.frames.length - 1; stop(); } $("slider").value = idx; render(); }, 700);
};
// preload the night's images so playback is smooth
function preload() { D?.frames.forEach(f => { if (!f.error) { const i = new Image(); i.src = "/api/image?t=" + encodeURIComponent(f.t); } }); }

load(params.get("date")).then(preload);
