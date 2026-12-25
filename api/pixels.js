// GET /api/pixels?t=2026-12-25T00:00:00Z -> colour statistics per area, for tuning the fog colour rule.
// Lists the most common colours (rounded to steps of 16) and how often the current rule calls them fog.
import { getFrame } from "../lib/satellite.js";
import { REGIONS, pixelBox, FRAME } from "../lib/regions.js";
import { isFog, baseGreen } from "../lib/pixels.js";
import { recentDates, nightFrames } from "../lib/time.js";
import { send } from "../lib/http.js";

export default async function handler(req, res) {
  const t = new URL(req.url, "http://x").searchParams.get("t");
  if (!recentDates(10).some(d => nightFrames(d).includes(t))) return send(res, 400, { error: "Unknown frame." });
  let img; try { ({ img } = await getFrame(t)); } catch (e) { return send(res, 502, { error: String(e.message) }); }
  const base = baseGreen(img);
  const stats = box => {
    const { x0, y0, x1, y1 } = pixelBox(box), counts = new Map(); let n = 0, fog = 0, sr = 0, sg = 0, sb = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * img.width + x) * 4, r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
      if (img.data[i + 3] < 10) continue;
      n++; sr += r; sg += g; sb += b; if (isFog(r, g, b, base)) fog++;
      const k = [r, g, b].map(v => Math.floor(v / 16) * 16 + 8).join(",");
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const greenest = [...counts].filter(([k]) => +k.split(",")[1] >= base + 16).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, c]) => ({ rgb: k, pct: +(c / n * 100).toFixed(2) }));
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, c]) => ({ rgb: k, pct: +(c / n * 100).toFixed(1) }));
    return { pixels: n, mean: n ? [sr / n, sg / n, sb / n].map(Math.round) : null, fogPct: n ? +(fog / n * 100).toFixed(1) : 0, top, greenest };
  };
  const out = { t, baseGreen: base, image: { width: img.width, height: img.height }, whole: stats([FRAME.west, FRAME.south, FRAME.east, FRAME.north]) };
  for (const r of REGIONS) out[r.id] = stats(r.box);
  send(res, 200, out);
}
