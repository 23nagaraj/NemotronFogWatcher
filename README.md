# UAE Fog Watch

Every night, NVIDIA's Nemotron vision model reads the Meteosat fog satellite image over the UAE, and code checks each answer against the image's own pixels.

- **Satellite:** EUMETSAT Meteosat IODC "Fog / Low Clouds RGB" (`msg_iodc:rgb_fog`), public map service, one image every 15 minutes.
- **AI:** `nvidia/nemotron-3.5-super-vl:free` through OpenRouter.
- **Trust check:** fog-coloured pixel share per area. Same level = confirmed; one level apart = flagged; clear vs dense = AI answer withheld.
- **Window:** 00:00–06:00 UAE time (the fog image only works in the dark).

## Environment variables (Vercel → Settings → Environment Variables)

| Name | Value |
|---|---|
| `OPENROUTER_API_KEY` | your OpenRouter key |
| `UPSTASH_REDIS_REST_URL` | copy from your chess project |
| `UPSTASH_REDIS_REST_TOKEN` | copy from your chess project |
| `CRON_SECRET` | optional: any long random text, protects the daily job |

Optional tuning: `AI_DAILY_CAP` (default 40), `FOG_MODEL`, `FOG_LAYER`, `FOG_G_OVER_R`, `FOG_B_OVER_R`, `FOG_MIN_G`.

## Local test (no network needed)

    npm install
    npm run dev      # simulated satellite and AI at http://localhost:3000
    npm test
