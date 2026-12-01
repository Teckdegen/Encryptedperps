/**
 * Shared Yahoo Finance chart client.
 *
 * The markets page, trade terminal, and landing quote all hit Yahoo in parallel.
 * Without dedupe + a short memory cache, Yahoo rate-limits and requests hang
 * (especially after the cash session closes when everyone refreshes at once).
 */

const DEFAULT_TIMEOUT_MS = 6_000;
/** Serve cached JSON this long before refetching. */
const FRESH_MS = 45_000;
/** After a failed upstream, keep serving last good payload this long. */
const STALE_MS = 15 * 60_000;

type CacheEntry = {
  body: unknown;
  fetchedAt: number;
};

type YahooQuoteBars = {
  open?: unknown[];
  high?: unknown[];
  low?: unknown[];
  close?: unknown[];
  volume?: unknown[];
};

export type YahooMeta = {
  regularMarketPrice?: number;
  chartPreviousClose?: number;
  previousClose?: number;
  regularMarketVolume?: number;
  marketState?: string;
};

export type YahooChartResult = {
  meta: YahooMeta;
  timestamp: number[];
  quote: YahooQuoteBars;
};

const memory = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

function chartUrl(symbol: string, interval: string, range: string) {
  return `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;
}

export async function fetchYahooChart(
  symbol: string,
  interval: string,
  range: string,
  opts?: { timeoutMs?: number },
): Promise<unknown> {
  const url = chartUrl(symbol, interval, range);
  const now = Date.now();
  const cached = memory.get(url);
  if (cached && now - cached.fetchedAt < FRESH_MS) {
    return cached.body;
  }

  const pending = inflight.get(url);
  if (pending) return pending;

  const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const run = (async () => {
    try {
      const upstream = await fetch(url, {
        headers: {
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          accept: "application/json",
        },
        // Next Data Cache — shared across route handlers in one process.
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!upstream.ok) throw new Error(`yahoo ${upstream.status}`);
      const body = (await upstream.json()) as unknown;
      memory.set(url, { body, fetchedAt: Date.now() });
      return body;
    } catch (err) {
      // After close / under rate limit: keep the last good quote instead of 502ing the UI.
      if (cached && Date.now() - cached.fetchedAt < STALE_MS) {
        return cached.body;
      }
      throw err;
    } finally {
      inflight.delete(url);
    }
  })();

  inflight.set(url, run);
  return run;
}

export function yahooResult(payload: unknown): YahooChartResult | null {
  const result = (payload as { chart?: { result?: unknown[] } })?.chart?.result?.[0] as
    | {
        meta?: YahooMeta;
        timestamp?: number[];
        indicators?: { quote?: YahooQuoteBars[] };
      }
    | undefined;
  if (!result?.meta) return null;
  return {
    meta: result.meta,
    timestamp: result.timestamp ?? [],
    quote: result.indicators?.quote?.[0] ?? {},
  };
}
