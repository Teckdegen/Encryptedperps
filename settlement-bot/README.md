# Mondaze settlement bot

Keeper for Friday-close CLMSR markets on **Robinhood Chain mainnet** (4663).

Config: `config/robinhood-mainnet.json`.

## Recommended: long-running poller (Railway)

```bash
cd settlement-bot
cp .env.example .env
# SETTLE_PRIVATE_KEY, SETTLE_RPC_URLS, SETTLE_CHAIN_ID=4663
npm install
npm start
```

What it does:

1. Every `SETTLE_POLL_MS` (default 5 minutes) probe RPCs and load markets
2. If a market is past Friday close and unsettled → find Chainlink closing round → `settle`
3. After settle → `createAndRegister` next week’s market (α=250, ±$8, start=now)
4. On RPC failure → try backup URLs in `SETTLE_RPC_URLS`, then subgraph backup
5. On repeated errors → exponential backoff (up to 15 minutes)
6. Serves `GET /health` on `PORT` for Railway healthchecks

### Railway

1. New project → deploy from this `settlement-bot` directory (Root Directory = `settlement-bot`)  
2. Build skips Next.js (`npm ci` only) — needs **Node 20+** (`.node-version`)  
3. Start command: `npm start`  
4. Set env vars from `.env.example` (especially `SETTLE_PRIVATE_KEY`, RPC, chain id)  
5. Railway injects `PORT` — health is at `/health`

`SETTLE_PRIVATE_KEY` must be the **settler owner** (deployer).

## One-shot pass (local / cron)

```bash
npm run once       # scripts/settle-once.ts
```

## Optional Next.js HTTP app (Vercel)

```bash
npm run dev        # :3001
npm run build && npm run serve
```

| Route | Purpose |
| --- | --- |
| `GET /api/health` | RPC probes + tracked markets |
| `GET\|POST /api/cron/settle` | One settlement pass (Bearer `CRON_SECRET`) |

Hobby Vercel only allows **daily** crons — prefer Railway poller for every-minute checks.

## Discovery / resilience

1. Market ids from `SETTLE_MARKET_IDS` or deployment JSON  
2. Multicall `getMarket` + settler `markets`  
3. `SETTLE_RPC_URLS` comma-list → viem `fallback` transport  
4. `SETTLE_SUBGRAPH_URL` only if every RPC path throws  

## Sync deployment

```bash
cp ../lib/deployments/robinhood-mainnet.json ./config/robinhood-mainnet.json
```
