// Daily job (Vercel cron, 07:00 UAE): code-check the whole night and let Nemotron read each hour.
// Vercel sends "Authorization: Bearer <CRON_SECRET>" when CRON_SECRET is set.
import { night, aiCheck } from "../lib/night.js";
import { hourlyFrames, localDate, isAvailable } from "../lib/time.js";
import { send } from "../lib/http.js";

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return send(res, 401, { error: "Not allowed." });
  const date = localDate();
  const n = await night(date);
  const done = [];
  for (const t of hourlyFrames(date).filter(t => isAvailable(t))) { const r = await aiCheck(t); done.push({ t, ok: r?.ok, error: r?.error }); }
  send(res, 200, { date, frames: n.frames.length, failed: n.frames.filter(f => f.error).length, ai: done });
}
