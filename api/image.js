// GET /api/image?t=2026-12-24T23:00:00Z -> the satellite fog image over the UAE (PNG), for the map overlay
import { getFrame } from "../lib/satellite.js";
import { recentDates, nightFrames, isAvailable } from "../lib/time.js";
import { send } from "../lib/http.js";

export default async function handler(req, res) {
  const t = new URL(req.url, "http://x").searchParams.get("t");
  if (!recentDates(10).some(d => nightFrames(d).includes(t)) || !isAvailable(t)) return send(res, 400, { error: "Unknown frame." });
  try {
    const { png } = await getFrame(t);
    res.statusCode = 200;
    res.setHeader("content-type", "image/png");
    res.setHeader("cache-control", "public, max-age=86400, s-maxage=604800, immutable");
    res.end(png);
  } catch (e) { send(res, 502, { error: String(e.message || e).slice(0, 200) }); }
}
