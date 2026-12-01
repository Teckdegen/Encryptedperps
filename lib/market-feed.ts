import { marketBandDollars, marketOpenDollar } from "./contracts";
import { MARKETS, type Market } from "./markets";

/** Whole-dollar bins offered around the current mark (matches trade sidebar / create band). */
export const BAND_HALF_WIDTH = 8;

export type FeedSource = "finnhub" | "yahoo-spark" | "yahoo";

export type MarketSnapshot = {
  symbol: string;
  name: string;
  source: FeedSource;
  mark: number;
  previous: number;
  change: number;
  changePct: number;
  volume24h: number;
  dollar: number;
  weekOpen: number | null;
  bandLow: number;
  bandHigh: number;
  marketState?: string;
};

type QuoteBits = {
  mark: number;
  previous: number;
  volume24h: number;
  marketState?: string;
  source: FeedSource;
};

const FRESH_MS = 45_000;
const STALE_MS = 15 * 60_000;

type CacheEntry<T> = { value: T; fetchedAt: number };

let sparkCache: CacheEntry<Map<string, QuoteBits>> | null = null;
let sparkInflight: Promise<Map<string, QuoteBits>> | null = null;

function finnhubKey() {
  return process.env.FINNHUB_API_KEY?.trim() || "";
}

function snapshotFromQuote(market: Market, q: QuoteBits): MarketSnapshot {
  const change = q.mark - q.previous;
  const dollar = Math.floor(q.mark);
  const band = marketBandDollars(market.symbol);
  return {
    symbol: market.symbol,
    name: market.name,
    source: q.source,
    mark: q.mark,
    previous: q.previous,
    change,
    changePct: q.previous ? (change / q.previous) * 100 : 0,
    volume24h: q.volume24h,
    dollar,
    // On-chain create-time center (markDollar), not a Yahoo Monday open.
    weekOpen: marketOpenDollar(market.symbol),
    bandLow: band?.low ?? dollar - BAND_HALF_WIDTH,
    bandHigh: band?.high ?? dollar + BAND_HALF_WIDTH,
    marketState: q.marketState,
  };
}

async function fetchFinnhubQuote(symbol: string): Promise<QuoteBits | null> {
  const token = finnhubKey();
  if (!token) return null;
  const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(token)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(5_000), next: { revalidate: 60 } });
  if (!res.ok) throw new Error(`finnhub ${res.status}`);
  const body = (await res.json()) as { c?: number; pc?: number; t?: number };
  const mark = Number(body.c);
  const previous = Number(body.pc);
  if (!Number.isFinite(mark) || mark <= 0 || !body.t) return null;
  return {
    mark,
    previous: Number.isFinite(previous) && previous > 0 ? previous : mark,
    volume24h: 0,
    source: "finnhub",
  };
}

async function fetchYahooSparkQuotes(symbols: string[]): Promise<Map<string, QuoteBits>> {
  const now = Date.now();
  if (sparkCache && now - sparkCache.fetchedAt < FRESH_MS) {
    return sparkCache.value;
  }
  if (sparkInflight) return sparkInflight;

  const uniq = [...new Set(symbols.map((s) => s.toUpperCase()))];
  const url = `https://query1.finance.yahoo.com/v7/finance/spark?symbols=${uniq.join(",")}&range=5d&interval=1d`;

  sparkInflight = (async () => {
    try {
      const res = await fetch(url, {
        headers: {
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          accept: "application/json",
        },
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(6_000),
      });
      if (!res.ok) throw new Error(`spark ${res.status}`);
      const payload = (await res.json()) as {
        spark?: { result?: Array<{ symbol?: string; response?: unknown[] }> };
      };
      const next = new Map<string, QuoteBits>();
      for (const row of payload.spark?.result ?? []) {
        const symbol = String(row.symbol ?? "").toUpperCase();
        const meta = (row.response?.[0] as { meta?: Record<string, unknown> } | undefined)?.meta;
        if (!symbol || !meta) continue;
        const mark = Number(meta.regularMarketPrice);
        const previous = Number(meta.chartPreviousClose ?? meta.previousClose);
        const volume24h = Number(meta.regularMarketVolume ?? 0);
        if (!Number.isFinite(mark) || mark <= 0) continue;
        next.set(symbol, {
          mark,
          previous: Number.isFinite(previous) && previous > 0 ? previous : mark,
          volume24h: Number.isFinite(volume24h) ? volume24h : 0,
          marketState: typeof meta.marketState === "string" ? meta.marketState : undefined,
          source: "yahoo-spark",
        });
      }
      if (next.size === 0) throw new Error("spark empty");
      sparkCache = { value: next, fetchedAt: Date.now() };
      return next;
    } catch (err) {
      if (sparkCache && Date.now() - sparkCache.fetchedAt < STALE_MS) {
        return sparkCache.value;
      }
      throw err;
    } finally {
      sparkInflight = null;
    }
  })();

  return sparkInflight;
}

/** One quote — Finnhub when keyed, else Yahoo spark (batched under the hood). */
export async function getMarketSnapshot(market: Market): Promise<MarketSnapshot> {
  let quote: QuoteBits | null = null;
  try {
    quote = await fetchFinnhubQuote(market.feed);
  } catch {
    quote = null;
  }
  if (!quote) {
    const spark = await fetchYahooSparkQuotes([market.feed]);
    quote = spark.get(market.feed.toUpperCase()) ?? null;
  }
  if (!quote) throw new Error("quote missing");
  return snapshotFromQuote(market, quote);
}

/** All listed markets in one upstream round-trip (spark) or N Finnhub quotes. */
export async function getAllMarketSnapshots(): Promise<MarketSnapshot[]> {
  const key = finnhubKey();
  if (key) {
    return Promise.all(MARKETS.map((m) => getMarketSnapshot(m)));
  }

  const spark = await fetchYahooSparkQuotes(MARKETS.map((m) => m.feed));
  return MARKETS.map((market) => {
    const q = spark.get(market.feed.toUpperCase());
    if (!q) throw new Error(`quote missing ${market.symbol}`);
    return snapshotFromQuote(market, q);
  });
}
