// The two readings of each satellite frame, cached:
//   code check (every 15 minutes): fog-pixel share per region
//   AI reading (on the hour, or on request): Nemotron's levels, compared with the code check
import { getFrame } from "./satellite.js";
import { fogShares, mosaic } from "./pixels.js";
import { readFog, compare, MODEL, MODEL_LABEL } from "./ai.js";
import { get, set, takeAiSlot } from "./store.js";
import { nightFrames, isAvailable, localTime } from "./time.js";

const CAP = +(process.env.AI_DAILY_CAP || 40);

export async function codeCheck(iso) {
  const key = "fog:code:v2:" + iso, hit = await get(key);
  if (hit) return hit;
  try {
    const { img } = await getFrame(iso);
    const out = { t: iso, local: localTime(iso), regions: fogShares(img) };
    await set(key, out);
    return out;
  } catch (e) { return { t: iso, local: localTime(iso), error: String(e.message || e).slice(0, 200) }; }
}

export async function aiCheck(iso, { cachedOnly = false } = {}) {
  const key = "fog:ai:v2:" + iso, hit = await get(key);
  if (hit || cachedOnly) return hit;
  if (!(await takeAiSlot(CAP))) return { t: iso, ok: false, error: `Daily limit of ${CAP} AI readings reached; try again tomorrow.` };
  let frame;
  try { frame = await getFrame(iso); } catch (e) { return { t: iso, ok: false, error: String(e.message || e).slice(0, 200) }; }
  const code = fogShares(frame.img);
  const ai = await readFog(mosaic(frame.img), code);
  const out = { t: iso, local: localTime(iso), model: MODEL, modelLabel: MODEL_LABEL, ok: ai.ok, error: ai.error, latency: ai.latency,
    ai: ai.ok ? ai.regions : null, missing: ai.missing, code, verdicts: ai.ok ? compare(ai, code) : null, at: new Date().toISOString() };
  if (ai.ok) await set(key, out);
  if (!(await get("fog:code:v2:" + iso))) await set("fog:code:v2:" + iso, { t: iso, local: localTime(iso), regions: code });
  return out;
}

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

// everything for one UAE morning: code check for each available frame, plus any AI readings already made
export async function night(date, now = Date.now()) {
  const frames = nightFrames(date).filter(t => isAvailable(t, now));
  const code = await pool(frames, 5, codeCheck);
  const ai = (await Promise.all(frames.map(t => aiCheck(t, { cachedOnly: true })))).filter(Boolean);
  return { date, frames: code, ai: Object.fromEntries(ai.map(a => [a.t, a])) };
}
