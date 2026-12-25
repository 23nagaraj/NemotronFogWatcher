// GET /api/night?date=2026-12-25 -> the code check for every 15-minute frame of that UAE night,
// plus the AI readings made so far. Defaults to today's (UAE) morning.
import { night } from "../lib/night.js";
import { REGIONS, FRAME } from "../lib/regions.js";
import { localDate, validDate, recentDates } from "../lib/time.js";
import { MODEL_LABEL } from "../lib/ai.js";
import { persistent } from "../lib/store.js";
import { send } from "../lib/http.js";

export default async function handler(req, res) {
  const q = new URL(req.url, "http://x").searchParams;
  const date = q.get("date") || localDate();
  if (!validDate(date) || !recentDates(10).includes(date)) return send(res, 400, { error: "Choose one of the last 10 mornings." });
  const out = await night(date);
  send(res, 200, { ...out, regions: REGIONS, frame: FRAME, dates: recentDates(7), modelLabel: MODEL_LABEL, persistent });
}
