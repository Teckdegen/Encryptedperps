/**
 * Market DATA comes only from Hyperliquid (public, no key): REST snapshots plus one shared
 * WebSocket for book / trades / candles / asset context / mids. FX pairs come from the
 * HIP-3 "xyz" dex ("xyz:EUR" = EUR/USD, "xyz:JPY" = USD/JPY, "xyz:GBP" = GBP/USD).
 * EXECUTION is routed per market to the venue that allows 1000x (see lib/venues.ts):
 * LeverUp on Monad for BTC/ETH, gTrade on Arbitrum for FX majors.
 */

export const HL_INFO = "https://api.hyperliquid.xyz/info";
export const HL_WS = "wss://api.hyperliquid.xyz/ws";

export type VenueId = "leverup" | "gtrade";

export type PerpMarket = {
  /** URL id, e.g. BTCUSD, EURUSD */
  id: string;
  /** pair as traders read it */
  label: string;
  /** Hyperliquid coin name used for all market data */
  coin: string;
  name: string;
  kind: "crypto" | "fx";
  /** Brand colour for the fallback badge */
  color: string;
  /** where orders execute */
  venue: VenueId;
  /** venue's own market reference: LeverUp pair base address, or gTrade pairIndex */
  venueRef: string | number;
};

export const PERP_MARKETS: PerpMarket[] = [
  { id: "BTCUSD", label: "BTC/USD", coin: "BTC", name: "Bitcoin", kind: "crypto", color: "#F7931A", venue: "leverup", venueRef: "0x0000000000000000000000000000000000000003" },
  { id: "ETHUSD", label: "ETH/USD", coin: "ETH", name: "Ethereum", kind: "crypto", color: "#627EEA", venue: "leverup", venueRef: "0x0000000000000000000000000000000000000004" },
  { id: "EURUSD", label: "EUR/USD", coin: "xyz:EUR", name: "Euro", kind: "fx", color: "#2F5BD3", venue: "gtrade", venueRef: 21 },
  { id: "GBPUSD", label: "GBP/USD", coin: "xyz:GBP", name: "British Pound", kind: "fx", color: "#7A3FC1", venue: "gtrade", venueRef: 23 },
  { id: "USDJPY", label: "USD/JPY", coin: "xyz:JPY", name: "Japanese Yen", kind: "fx", color: "#BC002D", venue: "gtrade", venueRef: 22 },
];

/** Official coin / FX icon served by Hyperliquid's app. */
export const coinIcon = (coin: string) => `https://app.hyperliquid.xyz/coins/${coin}.svg`;

export const DEFAULT_PERP_ID = "BTCUSD";
export const MAX_LEVERAGE = 1000;

const LEGACY: Record<string, string> = { BTC: "BTCUSD", ETH: "ETHUSD" };
export function findPerp(id: string) {
  const key = id.toUpperCase().replace("/", "").replace("-", "");
  return PERP_MARKETS.find((m) => m.id === (LEGACY[key] ?? key)) ?? null;
}
export function getPerp(id: string) {
  return findPerp(id) ?? PERP_MARKETS[0];
}

export type AssetCtx = {
  markPx: number;
  oraclePx: number;
  midPx: number | null;
  prevDayPx: number;
  dayNtlVlm: number;
  openInterest: number;
  funding: number;
  szDecimals: number;
};

export type Level = { px: number; sz: number; n: number };
export type Book = { bids: Level[]; asks: Level[]; time: number };
export type Trade = { px: number; sz: number; side: "B" | "A"; time: number; tid: number };
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Interval = "1m" | "5m" | "15m" | "30m" | "1h" | "4h" | "1d" | "1w";

export const INTERVAL_MS: Record<Interval, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "30m": 1_800_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000,
  "1w": 604_800_000,
};

const dexOf = (coin: string) => (coin.includes(":") ? coin.split(":")[0] : "");

async function info<T>(body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(HL_INFO, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(`hyperliquid ${res.status}`);
  return res.json() as Promise<T>;
}

type RawCtx = {
  markPx: string;
  oraclePx: string;
  midPx: string | null;
  prevDayPx: string;
  dayNtlVlm: string;
  openInterest: string;
  funding: string;
};

const toCtx = (c: RawCtx, szDecimals: number): AssetCtx => ({
  markPx: Number(c.markPx),
  oraclePx: Number(c.oraclePx),
  midPx: c.midPx == null ? null : Number(c.midPx),
  prevDayPx: Number(c.prevDayPx),
  dayNtlVlm: Number(c.dayNtlVlm),
  openInterest: Number(c.openInterest),
  funding: Number(c.funding),
  szDecimals,
});

/** Asset contexts for every listed market, keyed by coin. */
export async function fetchCtxs(signal?: AbortSignal): Promise<Record<string, AssetCtx>> {
  const dexes = [...new Set(PERP_MARKETS.map((m) => dexOf(m.coin)))];
  const out: Record<string, AssetCtx> = {};
  await Promise.all(
    dexes.map(async (dex) => {
      const [meta, ctxs] = await info<[{ universe: { name: string; szDecimals: number }[] }, RawCtx[]]>(
        dex ? { type: "metaAndAssetCtxs", dex } : { type: "metaAndAssetCtxs" },
        signal,
      );
      meta.universe.forEach((u, i) => {
        if (ctxs[i]) out[u.name] = toCtx(ctxs[i], u.szDecimals);
      });
    }),
  );
  return out;
}

type RawCandle = { t: number; o: string; h: string; l: string; c: string; v: string };
const toCandle = (c: RawCandle): Candle => ({
  time: c.t,
  open: Number(c.o),
  high: Number(c.h),
  low: Number(c.l),
  close: Number(c.c),
  volume: Number(c.v),
});

export async function fetchCandles(coin: string, interval: Interval, signal?: AbortSignal) {
  const endTime = Date.now();
  const startTime = endTime - INTERVAL_MS[interval] * 500;
  const raw = await info<RawCandle[]>({ type: "candleSnapshot", req: { coin, interval, startTime, endTime } }, signal);
  return raw.map(toCandle);
}

/** Candles between two times (Hyperliquid returns at most 5000 per call). */
export async function fetchCandlesRange(coin: string, interval: Interval, startTime: number, endTime: number, signal?: AbortSignal) {
  const raw = await info<RawCandle[]>({ type: "candleSnapshot", req: { coin, interval, startTime, endTime } }, signal);
  return raw.map(toCandle);
}

type RawLevel = { px: string; sz: string; n: number };
const toBook = (levels: [RawLevel[], RawLevel[]], time: number): Book => ({
  bids: levels[0].map((l) => ({ px: Number(l.px), sz: Number(l.sz), n: l.n })),
  asks: levels[1].map((l) => ({ px: Number(l.px), sz: Number(l.sz), n: l.n })),
  time,
});

export async function fetchBook(coin: string, signal?: AbortSignal) {
  const raw = await info<{ levels: [RawLevel[], RawLevel[]]; time: number }>({ type: "l2Book", coin }, signal);
  return toBook(raw.levels, raw.time);
}

type RawTrade = { px: string; sz: string; side: "B" | "A"; time: number; tid: number };
const toTrade = (t: RawTrade): Trade => ({ px: Number(t.px), sz: Number(t.sz), side: t.side, time: t.time, tid: t.tid });

export async function fetchTrades(coin: string, signal?: AbortSignal) {
  const raw = await info<RawTrade[]>({ type: "recentTrades", coin }, signal);
  return raw.map(toTrade);
}

/* ---------------- WebSocket ---------------- */

type Sub = Record<string, string>;
type Handler = (data: unknown) => void;

class HlSocket {
  private ws: WebSocket | null = null;
  private subs = new Map<string, { sub: Sub; handlers: Set<Handler> }>();
  private ping: number | undefined;
  private retry = 0;

  private key(sub: Sub) {
    return JSON.stringify(Object.keys(sub).sort().map((k) => [k, sub[k]]));
  }

  private connect() {
    if (this.ws || typeof window === "undefined") return;
    const ws = new WebSocket(HL_WS);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      for (const { sub } of this.subs.values()) ws.send(JSON.stringify({ method: "subscribe", subscription: sub }));
      this.ping = window.setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ method: "ping" })), 45_000);
    };
    ws.onmessage = (event) => {
      let msg: { channel?: string; data?: unknown };
      try {
        msg = JSON.parse(event.data as string);
      } catch {
        return;
      }
      if (!msg.channel || msg.channel === "pong" || msg.channel === "subscriptionResponse") return;
      for (const [, entry] of this.subs) {
        if (entry.sub.type !== msg.channel) continue;
        if (!this.matches(entry.sub, msg.data)) continue;
        entry.handlers.forEach((h) => h(msg.data));
      }
    };
    ws.onclose = () => {
      window.clearInterval(this.ping);
      this.ws = null;
      if (this.subs.size === 0) return;
      const wait = Math.min(10_000, 500 * 2 ** this.retry++);
      window.setTimeout(() => this.connect(), wait);
    };
    ws.onerror = () => ws.close();
  }

  /** Route a message to the subscription it belongs to (coin / interval / dex). */
  private matches(sub: Sub, data: unknown) {
    const d = data as Record<string, unknown> | unknown[];
    if (sub.type === "trades") return Array.isArray(d) && (d[0] as { coin?: string } | undefined)?.coin === sub.coin;
    if (sub.type === "candle") {
      const c = d as { s?: string; i?: string };
      return c.s === sub.coin && c.i === sub.interval;
    }
    if (sub.type === "allMids") return true;
    return (d as { coin?: string }).coin === sub.coin;
  }

  subscribe(sub: Sub, handler: Handler) {
    const key = this.key(sub);
    let entry = this.subs.get(key);
    if (!entry) {
      entry = { sub, handlers: new Set() };
      this.subs.set(key, entry);
      if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ method: "subscribe", subscription: sub }));
    }
    entry.handlers.add(handler);
    this.connect();
    return () => {
      const e = this.subs.get(key);
      if (!e) return;
      e.handlers.delete(handler);
      if (e.handlers.size > 0) return;
      this.subs.delete(key);
      if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ method: "unsubscribe", subscription: sub }));
    };
  }
}

let socket: HlSocket | null = null;
const getSocket = () => (socket ??= new HlSocket());

export function subscribeBook(coin: string, cb: (b: Book) => void) {
  return getSocket().subscribe({ type: "l2Book", coin }, (d) => {
    const raw = d as { levels: [RawLevel[], RawLevel[]]; time: number };
    cb(toBook(raw.levels, raw.time));
  });
}

export function subscribeTrades(coin: string, cb: (t: Trade[]) => void) {
  return getSocket().subscribe({ type: "trades", coin }, (d) => cb((d as RawTrade[]).map(toTrade)));
}

export function subscribeCandle(coin: string, interval: Interval, cb: (c: Candle) => void) {
  return getSocket().subscribe({ type: "candle", coin, interval }, (d) => cb(toCandle(d as RawCandle)));
}

export function subscribeCtx(coin: string, szDecimals: number, cb: (c: AssetCtx) => void) {
  return getSocket().subscribe({ type: "activeAssetCtx", coin }, (d) =>
    cb(toCtx((d as { ctx: RawCtx }).ctx, szDecimals)),
  );
}

export function subscribeMids(dex: string, cb: (mids: Record<string, number>) => void) {
  const sub: Sub = dex ? { type: "allMids", dex } : { type: "allMids" };
  return getSocket().subscribe(sub, (d) => {
    const mids = (d as { mids: Record<string, string>; dex?: string }).mids;
    const out: Record<string, number> = {};
    for (const k in mids) out[k] = Number(mids[k]);
    cb(out);
  });
}

/* ---------------- formatting ---------------- */

/** Price decimals the way Hyperliquid quotes: 5 significant figures, max 6 - szDecimals. */
export function pxDecimals(px: number, szDecimals: number) {
  if (!px) return 2;
  const intDigits = Math.max(1, Math.floor(Math.log10(Math.abs(px))) + 1);
  return Math.max(0, Math.min(6 - szDecimals, 5 - intDigits));
}

export function fmtPx(px: number | null | undefined, szDecimals = 2) {
  if (px == null || !Number.isFinite(px)) return "—";
  const d = pxDecimals(px, szDecimals);
  return px.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function fmtUsd(v: number, compact = false) {
  if (!Number.isFinite(v)) return "—";
  return compact
    ? `$${Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(v)}`
    : `$${v.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
}

export function fmtSz(v: number, szDecimals: number) {
  return v.toLocaleString("en-US", { minimumFractionDigits: szDecimals, maximumFractionDigits: szDecimals });
}
