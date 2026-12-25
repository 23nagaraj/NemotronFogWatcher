// The code check: count fog-coloured pixels in each region of the satellite image.
// In the Night Microphysics (fog) RGB the green beam is the 10.8–3.9 µm difference, which rises over
// fog and low water cloud. Real UAE frames (Dec 2026): clear desert ~ (200,72,200) magenta with green
// 56–88, sea ~ (120,88,248) blue-purple, and fog/low-cloud patches lift green to 104+ (greyish-green).
// So a pixel counts as fog when its green is clearly above the frame's own typical green, which adapts
// to each night's brightness. Thresholds can be tuned with env vars.
import { PNG } from "pngjs";
import { REGIONS, pixelBox } from "./regions.js";

const T = { delta: +(process.env.FOG_G_DELTA || 28), minGR: +(process.env.FOG_G_TO_R || 0.5) };
export const LEVELS = ["clear", "patchy", "dense"];
export const levelOf = share => share >= 40 ? "dense" : share >= 10 ? "patchy" : "clear";

// base = the frame's median green (clear ground and sea dominate every frame)
export const isFog = (r, g, b, base = 80) => g >= base + T.delta && g >= r * T.minGR;
export function baseGreen(img) {
  const h = new Uint32Array(256); let n = 0;
  for (let i = 0; i < img.data.length; i += 16) if (img.data[i + 3] >= 10) { h[img.data[i + 1]]++; n++; }
  let c = 0; for (let v = 0; v < 256; v++) { c += h[v]; if (c >= n / 2) return v; } return 80;
}

// share of fog pixels (0–100) in each region, plus how much of the region had no data
export function fogShares(img) {
  const out = {}, base = baseGreen(img);
  for (const reg of REGIONS) {
    const { x0, y0, x1, y1 } = pixelBox(reg.box);
    let fog = 0, n = 0, empty = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * img.width + x) * 4, a = img.data[i + 3];
      if (a < 10) { empty++; continue; }
      n++; if (isFog(img.data[i], img.data[i + 1], img.data[i + 2], base)) fog++;
    }
    const share = n ? Math.round(fog / n * 100) : 0;
    out[reg.id] = { share, level: n ? levelOf(share) : "nodata" };
  }
  return out;
}

// a picture of the regions side by side, 4 across, white borders, in REGIONS order, for the vision model
export function mosaic(img, tw = 300, th = 210, cols = 4, border = 8) {
  const rows = Math.ceil(REGIONS.length / cols);
  const W = cols * tw + (cols + 1) * border, H = rows * th + (rows + 1) * border;
  const out = new PNG({ width: W, height: H });
  out.data.fill(255);
  REGIONS.forEach((reg, k) => {
    const { x0, y0, x1, y1 } = pixelBox(reg.box), cw = x1 - x0, ch = y1 - y0;
    const s = Math.min(tw / cw, th / ch), dw = Math.round(cw * s), dh = Math.round(ch * s);
    const ox = border + (k % cols) * (tw + border) + Math.floor((tw - dw) / 2), oy = border + Math.floor(k / cols) * (th + border) + Math.floor((th - dh) / 2);
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
      const sx = x0 + Math.min(cw - 1, Math.floor(x / s)), sy = y0 + Math.min(ch - 1, Math.floor(y / s));
      const si = (sy * img.width + sx) * 4, di = ((oy + y) * W + ox + x) * 4;
      out.data[di] = img.data[si]; out.data[di + 1] = img.data[si + 1]; out.data[di + 2] = img.data[si + 2]; out.data[di + 3] = 255;
    }
  });
  return PNG.sync.write(out);
}
