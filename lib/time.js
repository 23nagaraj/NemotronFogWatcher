// Times. The satellite works in UTC; the UAE is UTC+4 with no daylight saving.
// The fog image (Night Microphysics RGB) only works in the dark, so we watch 00:00–06:00 UAE time.
export const OFFSET_H = 4, START_H = 0, END_H = 6, STEP_MIN = 15;
const pad = n => String(n).padStart(2, "0");

// "2026-12-25" (the UAE morning) -> every 15-minute frame time in UTC ISO, oldest first
export function nightFrames(date) {
  const [y, m, d] = date.split("-").map(Number);
  const startUtc = Date.UTC(y, m - 1, d, START_H - OFFSET_H, 0); // 00:00 local = 20:00 UTC the day before
  const out = [];
  for (let t = startUtc; t <= startUtc + (END_H - START_H) * 3600e3; t += STEP_MIN * 60e3) out.push(new Date(t).toISOString().replace(".000", ""));
  return out;
}
export const hourlyFrames = date => nightFrames(date).filter(t => t.slice(14, 16) === "00");
export const localTime = iso => { const d = new Date(Date.parse(iso) + OFFSET_H * 3600e3); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
export const localDate = (ms = Date.now()) => new Date(ms + OFFSET_H * 3600e3).toISOString().slice(0, 10);
// the satellite publishes a frame roughly 15–20 minutes after it is taken
export const isAvailable = (iso, now = Date.now()) => Date.parse(iso) <= now - 20 * 60e3;
export const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !isNaN(Date.parse(s));
export function recentDates(n = 7, now = Date.now()) { const out = []; for (let i = 0; i < n; i++) out.push(localDate(now - i * 86400e3)); return out; }
export function isFrameOf(iso, date) { return nightFrames(date).includes(iso); }
