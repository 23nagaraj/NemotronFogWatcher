// POST /api/analyse {t: "2026-12-24T23:00:00Z"} -> Nemotron reads that frame, checked against the pixels.
// Cached per frame; a daily cap protects the free model's limit.
import { aiCheck } from "../lib/night.js";
import { nightFrames, recentDates, isAvailable } from "../lib/time.js";
import { send, readBody } from "../lib/http.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST" });
  const { t } = await readBody(req);
  const ok = recentDates(10).some(d => nightFrames(d).includes(t));
  if (!ok) return send(res, 400, { error: "That isn't one of the recent night frames." });
  if (!isAvailable(t)) return send(res, 400, { error: "The satellite hasn't published that frame yet." });
  const r = await aiCheck(t);
  send(res, r.ok ? 200 : 502, r);
}
