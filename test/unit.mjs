// Quick checks: frame times, pixel classifier on the synthetic night, AI comparison, mosaic size.
import { nightFrames, hourlyFrames, localTime } from "../lib/time.js";
import { fogShares, mosaic, isFog } from "../lib/pixels.js";
import { compare } from "../lib/ai.js";
import { PNG } from "pngjs";
process.env.MOCK = "1";
const { getFrame } = await import("../lib/satellite.js");
let fail = 0; const ok = (c, m) => { console.log(c ? "pass" : "FAIL", m); if (!c) fail++; };
const f = nightFrames("2026-12-25");
ok(f.length === 25 && f[0] === "2026-12-24T20:00:00Z" && f.at(-1) === "2026-12-25T02:00:00Z", "25 frames, 00:00–06:00 UAE");
ok(hourlyFrames("2026-12-25").length === 7 && localTime(f[0]) === "00:00", "7 hourly frames, local labels");
ok(isFog(95, 200, 190) && !isFog(150, 92, 110) && !isFog(40, 55, 150), "classifier: aqua fog yes, desert no, sea no");
const early = fogShares((await getFrame("2026-12-24T20:00:00Z")).img), late = fogShares((await getFrame("2026-12-25T01:00:00Z")).img);
ok(early.abudhabi.level === "clear" && late.abudhabi.level !== "clear", `fog grows overnight (Abu Dhabi ${early.abudhabi.share}% -> ${late.abudhabi.share}%)`);
ok(late.dhafra.share > 10, `Al Dhafra fog at 5am: ${late.dhafra.share}%`);
const m = PNG.sync.read(mosaic((await getFrame("2026-12-25T01:00:00Z")).img));
ok(m.width === 1240 && m.height === 444, `mosaic ${m.width}x${m.height}`);
const v = compare({ regions: { abudhabi: { level: "dense" }, dubai: { level: "clear" }, alain: { level: "patchy" }, north: { level: "unclear" } } },
  { abudhabi: { level: "dense" }, dubai: { level: "dense" }, alain: { level: "clear" }, north: { level: "clear" }, corridor: { level: "clear" } });
ok(v.abudhabi.verdict === "confirmed" && v.dubai.verdict === "conflict" && v.alain.verdict === "close" && v.north.verdict === "unclear" && v.corridor.verdict === "code-only", "verdicts");
console.log(fail ? fail + " FAILED" : "ALL PASS");
