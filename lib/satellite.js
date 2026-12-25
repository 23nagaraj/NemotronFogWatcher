// Fetches the Meteosat "Fog / Low Clouds RGB" image over the UAE from EUMETSAT's public map service.
// Indian Ocean Meteosat (IODC) sits over 45.5°E and sees the Gulf well; a new image every 15 minutes.
// MOCK=1 draws a synthetic night instead, for local testing without network access.
import { PNG } from "pngjs";
import { FRAME } from "./regions.js";

export const LAYER = process.env.FOG_LAYER || "msg_iodc:rgb_fog";
export const WMS = process.env.FOG_WMS || "https://view.eumetsat.int/geoserver/ows";
const realFetch = globalThis.fetch;

export function imageUrl(iso) {
  const p = new URLSearchParams({ service: "WMS", version: "1.3.0", request: "GetMap", layers: LAYER, styles: "", format: "image/png", transparent: "false",
    crs: "EPSG:4326", bbox: `${FRAME.south},${FRAME.west},${FRAME.north},${FRAME.east}`, width: FRAME.width, height: FRAME.height, time: iso });
  return `${WMS}?${p}`;
}

// -> { png: Buffer, img: {width, height, data} }
export async function getFrame(iso) {
  if (process.env.MOCK === "1") { const img = mockNight(iso); return { img, png: PNG.sync.write(img) }; }
  const r = await realFetch(imageUrl(iso), { signal: AbortSignal.timeout(25000), headers: { "user-agent": "uae-fog-watch (demo)" } });
  const type = r.headers.get("content-type") || "";
  if (!r.ok || !type.includes("png")) {
    const text = (await r.text()).slice(0, 300).replace(/\s+/g, " ");
    throw new Error(`Satellite image not available for ${iso} (${r.status}): ${text}`);
  }
  const png = Buffer.from(await r.arrayBuffer());
  return { png, img: PNG.sync.read(png) };
}

// ---- a synthetic night: pink-brown desert, blue sea, aqua fog that forms after 2am and thickens by 5am
function mockNight(iso) {
  const { width: W, height: H } = FRAME, img = new PNG({ width: W, height: H });
  const t = new Date(iso), localH = (t.getUTCHours() + 4) % 24 + t.getUTCMinutes() / 60;
  const grow = Math.max(0, Math.min(1, (localH - 1.5) / 3.5));
  const seed = Number(iso.slice(8, 10));
  const blobs = [[54.5, 24.4, 0.35], [54.95, 24.75, 0.25], [53.2, 23.7, 0.6], [55.25, 25.05, 0.2 * (seed % 2)], [55.7, 24.2, 0.15]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const lon = FRAME.west + x / FRAME.pxPerDeg, lat = FRAME.north - y / FRAME.pxPerDeg;
    const sea = lat > 24.2 + (lon - 51) * 0.19 + Math.sin(lon * 3) * 0.05 && !(lon > 56.0 && lat < 25.6);
    let r = sea ? 40 : 150, g = sea ? 55 : 92, b = sea ? 150 : 110;
    let fog = 0;
    for (const [bx, by, rad] of blobs) { const d = Math.hypot(lon - bx, (lat - by) * 1.2); fog = Math.max(fog, 1 - d / (rad * grow + 1e-6)); }
    if (fog > 0) { const k = Math.min(1, fog * 2); r = r * (1 - k) + 95 * k; g = g * (1 - k) + 200 * k; b = b * (1 - k) + 190 * k; }
    const i = (y * W + x) * 4; img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  return img;
}
