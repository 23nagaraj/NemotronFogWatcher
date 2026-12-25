// Results kept in Upstash Redis under "fog:" keys (it can share a database with other projects).
// Without Redis env vars it falls back to memory, for local testing only.
import { Redis } from "@upstash/redis";
const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;
const mem = new Map();
export const persistent = !!redis;
const DAY = 86400;

export async function get(key) {
  if (!redis) return mem.get(key) ?? null;
  const v = await redis.get(key); return v ?? null;
}
export async function set(key, val, ttlDays = 45) {
  if (!redis) { mem.set(key, val); return; }
  await redis.set(key, val, { ex: ttlDays * DAY });
}
// counts AI calls per UTC day, so a busy day can't exhaust the free model's limit
export async function takeAiSlot(cap) {
  const k = "fog:aicalls:" + new Date().toISOString().slice(0, 10);
  if (!redis) { const n = (mem.get(k) || 0) + 1; mem.set(k, n); return n <= cap; }
  const n = await redis.incr(k); if (n === 1) await redis.expire(k, 2 * DAY);
  return n <= cap;
}
