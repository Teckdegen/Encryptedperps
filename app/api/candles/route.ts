import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { getMarket } from "../../../lib/markets";
import { fetchYahooChart, yahooResult } from "../../../lib/yahoo-chart";

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type CandleInterval = "1m" | "5m" | "15m" | "1h" | "1d";

const INTERVALS: CandleInterval[] = ["1m", "5m", "15m", "1h", "1d"];

const YAHOO: Record<CandleInterval, { interval: string; range: string }> = {
  "1m": { interval: "1m", range: "1d" },
  "5m": { interval: "5m", range: "5d" },
  "15m": { interval: "15m", range: "5d" },
  "1h": { interval: "60m", range: "1mo" },
  "1d": { interval: "1d", range: "6mo" },
};

function parseInterval(raw: string | null): CandleInterval {
  if (raw && INTERVALS.includes(raw as CandleInterval)) return raw as CandleInterval;
  return "15m";
}

async function yahooCandles(symbol: string, interval: CandleInterval): Promise<Candle[]> {
  const { interval: yahooInterval, range } = YAHOO[interval];
  const payload = await fetchYahooChart(symbol, yahooInterval, range);
  const parsed = yahooResult(payload);
  if (!parsed?.timestamp.length) throw new Error("yahoo empty");

  const { timestamp: times, quote } = parsed;
  const candles: Candle[] = [];
  for (let i = 0; i < times.length; i++) {
    const open = Number(quote.open?.[i]);
    const high = Number(quote.high?.[i]);
    const low = Number(quote.low?.[i]);
    const close = Number(quote.close?.[i]);
    const volume = Number(quote.volume?.[i] ?? 0);
    if (![open, high, low, close].every(Number.isFinite)) continue;
    candles.push({ time: times[i], open, high, low, close, volume });
  }
  return candles;
}

export async function GET(request: NextRequest) {
  await connection();
  const id = (request.nextUrl.searchParams.get("symbol") ?? "NVDA").toUpperCase();
  const interval = parseInterval(request.nextUrl.searchParams.get("interval"));
  const market = getMarket(id);

  try {
    const candles = await yahooCandles(market.feed, interval);
    return Response.json({ symbol: market.symbol, source: market.source, interval, candles });
  } catch {
    return Response.json({ error: "Candle feed failed" }, { status: 502 });
  }
}
