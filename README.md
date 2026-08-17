# Bluffball.com

A retro, early-2000s-styled website that turns real BBC Sport football headlines into comically stereotypical "bluffing" phrases — so you can sound like you know football without watching a single match. A parody of the fictional Bluffball.co.uk from *The IT Crowd*.

Runs entirely on a single Cloudflare Worker: an hourly cron job polls the [BBC Sport football RSS feed](https://feeds.bbci.co.uk/sport/football/rss.xml), asks Claude Haiku to rewrite new headlines as pompous pundit one-liners, and caches the results in Workers KV. A [Hono](https://hono.dev) API serves the cached phrases; the retro frontend is plain HTML/CSS/vanilla JS, served as static assets by the same Worker.

## Prerequisites

- [Bun](https://bun.sh) 1.3+
- A Cloudflare account
- An [Anthropic API key](https://console.anthropic.com/)

## Local development

```bash
bun install
```

Create a `.dev.vars` file (git-ignored) with your Anthropic API key:

```
ANTHROPIC_API_KEY="sk-ant-..."
```

Run the tests:

```bash
bun run test
```

Start the dev server:

```bash
bun run dev
```

Visit `http://localhost:8787`. With an empty KV store, the phrase panel falls back to a handful of seed phrases (including the three classics from the show).

Scheduled Workers don't run automatically in local dev. To manually trigger the hourly ingestion job (fetch RSS → generate phrases → store in KV) while `bun run dev` is running:

```bash
curl "http://localhost:8787/cdn-cgi/handler/scheduled"
```

## Deploying to Cloudflare

1. **Log in to Wrangler** (if you haven't already):

   ```bash
   bunx wrangler login
   ```

2. **Create the KV namespace** and copy the returned ID into `kv_namespaces[0].id` in `wrangler.jsonc`:

   ```bash
   bunx wrangler kv namespace create BLUFFBALL_KV
   ```

3. **Set the Anthropic API key as a Worker secret** (this is separate from `.dev.vars`, which is local-only):

   ```bash
   bunx wrangler secret put ANTHROPIC_API_KEY
   ```

4. **Deploy:**

   ```bash
   bun run deploy
   ```

The hourly cron trigger (`0 * * * *`, configured in `wrangler.jsonc`) starts running automatically once deployed — no further setup needed. The first cron run populates KV; until then, the site serves the seed phrases.

### Custom domain (bluff-ball.com)

Once the `bluff-ball.com` domain's DNS is managed by Cloudflare:

1. In the Cloudflare dashboard, go to **Workers & Pages → bluff-ball-com → Settings → Domains & Routes**.
2. Add a custom domain and enter `bluff-ball.com` (and/or `www.bluff-ball.com`).
3. Cloudflare provisions the DNS record and TLS certificate automatically.

## Project structure

```
public/            retro frontend — index.html, styles.css, app.js
src/
  index.ts          Hono app + scheduled() cron handler (entry point)
  routes/phrases.ts  GET /api/phrases, GET /api/hits
  rss.ts             BBC RSS fetching and parsing
  ai.ts              Claude Haiku prompt building and phrase generation
  storage.ts         Workers KV read/write helpers (capped, deduplicated)
  seedPhrases.ts      fallback phrases shown before the first cron run
  types.ts
test/               vitest + @cloudflare/vitest-pool-workers unit tests
wrangler.jsonc      Worker config: static assets, KV binding, cron trigger
```

## Cost

The cron job batches all new headlines from a single hourly RSS poll into one Claude Haiku request (using structured JSON output), rather than one request per headline, and skips headlines it has already processed. At Claude Haiku 4.5 pricing, this comes to a trivial, well-under-$1/month workload.

## Disclaimer

A parody site inspired by *The IT Crowd*. Not affiliated with the BBC. Phrases are generated automatically and are not, in any sense, informed opinions about football.
