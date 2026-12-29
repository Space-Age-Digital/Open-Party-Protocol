# Running a party server

Local:

```bash
npm install
```

```bash
npm run dev
```

Docker:

```bash
docker build -t open-party .
```

```bash
docker run -p 7000:7000 open-party
```

Cloudflare (needs an account; `npx wrangler login` once):

```bash
npm ci && npm run build
```

```bash
npx wrangler deploy --config packages/server/wrangler.jsonc
```

This is one SQLite-backed Durable Object that hibernates: no cost while idle, and testing traffic fits the free plan. Parties survive restarts. `npx wrangler delete --config packages/server/wrangler.jsonc` turns it off. Set `RATE_PER_MINUTE` as a variable to change the limit. It does not serve the scripts; load those from a CDN.

The script-tag builds default to the public server, so point pages at yours with `<party-bar server="…">` or `connect({ server })`, wherever you load the script from.

The Node server serves the protocol, `/party.js` and `/sdk.js` on one port. Put it behind a proxy that adds HTTPS and passes WebSockets; browsers only accept `http` on localhost.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 7000 | |
| `TRUST_PROXY` | off | `1` to rate limit by `X-Forwarded-For`. Only behind your own proxy. |
| `RATE_PER_MINUTE` | 30 | Create and join attempts per address. |

On Node, parties live in memory: run one instance, and expect a restart to end them. Defaults: 32 members, idle parties dropped after 2 hours, absent host replaced after 2 minutes, invites 24 hours, handoffs 1 minute, proofs 5 minutes. Change them with `startServer({ limits })`.

Don't log request bodies or `Authorization` headers. No accounts, emails or databases are involved.
