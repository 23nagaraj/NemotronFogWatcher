// NVIDIA Nemotron (vision) looks at the region mosaic and rates the fog in each tile.
// It runs through OpenRouter (free model). MOCK=1 uses a simulated reader for local tests.
import { REGIONS } from "./regions.js";
import { LEVELS } from "./pixels.js";

export const MODEL = process.env.FOG_MODEL || "nvidia/nemotron-3.5-super-vl:free";
export const MODEL_LABEL = process.env.FOG_MODEL_LABEL || "NVIDIA Nemotron 3.5 Super VL";
const realFetch = globalThis.fetch;

const PROMPT = `You are a weather-satellite analyst. The picture shows ${REGIONS.length} tiles cut from a Meteosat "Night Microphysics" (fog / low cloud) RGB image over the UAE, taken at night.
Tiles are separated by white borders and ordered left to right, top row first:
${REGIONS.map((r, i) => `${i + 1}. ${r.name}`).join("\n")}
How to read the colours in these images: clear desert looks magenta or pink, the sea looks blue-purple. Fog and very low cloud show up as greener patches: greyish-green, olive, yellow-green or aqua, standing out from the magenta or purple around them. High, cold cloud looks dark red or black and can hide fog underneath.
For each tile, judge how much of it is covered by fog or very low cloud.
Reply with JSON only, no other text:
{"regions":[{"tile":1,"level":"clear|patchy|dense|unclear","fog_percent":0-100,"note":"a few words on what you see"}]}
Use "clear" under 10% fog, "patchy" 10–40%, "dense" over 40%, "unclear" if high cloud hides the ground.`;

function parse(text) {
  const s = String(text || ""), a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b < a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

// -> { ok, regions: {id: {level, percent, note}}, latency, raw? , error? }
export async function readFog(mosaicPng, codeShares) {
  const t0 = Date.now();
  if (process.env.MOCK === "1") return mock(codeShares, t0);
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return { ok: false, error: "Add OPENROUTER_API_KEY in Vercel to switch on the AI reader." };
  try {
    const r = await realFetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST", signal: AbortSignal.timeout(90000),
      headers: { "content-type": "application/json", authorization: `Bearer ${key}`, "x-title": "UAE Fog Watch" },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, temperature: 0.1, messages: [{ role: "user", content: [
        { type: "text", text: PROMPT },
        { type: "image_url", image_url: { url: "data:image/png;base64," + mosaicPng.toString("base64") } },
      ] }] }),
    });
    const text = await r.text();
    if (!r.ok) { let m = text.slice(0, 300); try { const j = JSON.parse(text); m = j.error?.metadata?.raw || j.error?.message || m; } catch {} return { ok: false, error: `${r.status}: ${m}`, latency: (Date.now() - t0) / 1000 }; }
    const j = JSON.parse(text), content = j.choices?.[0]?.message?.content || "";
    return shape(parse(content), content, t0);
  } catch (e) { return { ok: false, error: String(e.message || e).slice(0, 240), latency: (Date.now() - t0) / 1000 }; }
}

function shape(ans, raw, t0) {
  const latency = (Date.now() - t0) / 1000;
  if (!ans || !Array.isArray(ans.regions)) return { ok: false, error: "The model's answer wasn't readable JSON.", raw: String(raw).slice(0, 600), latency };
  const regions = {};
  for (const x of ans.regions) {
    const reg = REGIONS[(+x.tile || 0) - 1]; if (!reg) continue;
    const level = [...LEVELS, "unclear"].includes(String(x.level).toLowerCase()) ? String(x.level).toLowerCase() : "unclear";
    const percent = Math.max(0, Math.min(100, Math.round(+x.fog_percent || 0)));
    regions[reg.id] = { level, percent, note: String(x.note || "").slice(0, 140) };
  }
  const missing = REGIONS.filter(r => !regions[r.id]).map(r => r.id);
  return { ok: true, regions, missing, latency };
}

// simulated reader: usually agrees with the pixels, sometimes over- or under-calls, like a real model
function mock(codeShares, t0) {
  const regions = {};
  REGIONS.forEach((reg, i) => {
    const s = codeShares[reg.id]?.share ?? 0, h = (i * 7 + s) % 10;
    let p = s + (h < 2 ? 45 : h < 3 ? -30 : (h - 5) * 2);
    p = Math.max(0, Math.min(100, p));
    regions[reg.id] = { level: p >= 40 ? "dense" : p >= 10 ? "patchy" : "clear", percent: Math.round(p), note: p > 10 ? "aqua patches across the tile" : "pink desert, no aqua" };
  });
  return { ok: true, regions, missing: [], latency: (Date.now() - t0) / 1000 + 0.4 };
}

// the trust check: compare the AI's level with the pixel count for each region
//   confirmed = same level; close = one level apart (shown, flagged); conflict = clear vs dense -> withheld
export function compare(ai, code) {
  const out = {};
  for (const reg of REGIONS) {
    const a = ai?.regions?.[reg.id], c = code?.[reg.id];
    if (!c || c.level === "nodata") { out[reg.id] = { verdict: "nodata" }; continue; }
    if (!a) { out[reg.id] = { verdict: "code-only", level: c.level }; continue; }
    if (a.level === "unclear") { out[reg.id] = { verdict: "unclear", level: c.level }; continue; }
    const d = Math.abs(LEVELS.indexOf(a.level) - LEVELS.indexOf(c.level));
    out[reg.id] = d === 0 ? { verdict: "confirmed", level: a.level } : d === 1 ? { verdict: "close", level: a.level } : { verdict: "conflict", level: null };
  }
  return out;
}
