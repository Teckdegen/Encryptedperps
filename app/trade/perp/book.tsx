"use client";

import { useEffect, useMemo, useState } from "react";
import {
  fetchBook,
  fetchTrades,
  fmtPx,
  fmtSz,
  subscribeBook,
  subscribeTrades,
  type Book,
  type Level,
  type PerpMarket,
  type Trade,
} from "../../../lib/hl";

const ROWS = 16;

function useBook(coin: string) {
  const [book, setBook] = useState<Book | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetchBook(coin, ctrl.signal).then((b) => !ctrl.signal.aborted && setBook(b)).catch(() => {});
    const off = subscribeBook(coin, setBook);
    return () => {
      ctrl.abort();
      off();
    };
  }, [coin]);
  return book;
}

function useTrades(coin: string) {
  const [trades, setTrades] = useState<Trade[]>([]);
  useEffect(() => {
    const ctrl = new AbortController();
    fetchTrades(coin, ctrl.signal).then((t) => !ctrl.signal.aborted && setTrades(t)).catch(() => {});
    const off = subscribeTrades(coin, (incoming) =>
      setTrades((prev) => {
        const seen = new Set(prev.map((t) => t.tid));
        return [...incoming.filter((t) => !seen.has(t.tid)).reverse(), ...prev].slice(0, 60);
      }),
    );
    return () => {
      ctrl.abort();
      off();
    };
  }, [coin]);
  return trades;
}

function withTotals(levels: Level[]) {
  let run = 0;
  return levels.slice(0, ROWS).map((l) => ({ ...l, total: (run += l.sz) }));
}

export default function BookPanel({
  market,
  szDecimals,
  fixedTab,
}: {
  market: PerpMarket;
  szDecimals: number;
  /** Mobile: parent tab bar picks the view, so hide our own header. */
  fixedTab?: "book" | "trades";
}) {
  const [ownTab, setTab] = useState<"book" | "trades">("book");
  const tab = fixedTab ?? ownTab;
  const [usd, setUsd] = useState(false);
  const book = useBook(market.coin);
  const trades = useTrades(market.coin);

  const { asks, bids, max, spread, spreadPct } = useMemo(() => {
    const a = withTotals(book?.asks ?? []);
    const b = withTotals(book?.bids ?? []);
    const max = Math.max(a.at(-1)?.total ?? 0, b.at(-1)?.total ?? 0) || 1;
    const bestAsk = a[0]?.px;
    const bestBid = b[0]?.px;
    const spread = bestAsk && bestBid ? bestAsk - bestBid : 0;
    const mid = bestAsk && bestBid ? (bestAsk + bestBid) / 2 : 0;
    return { asks: a.reverse(), bids: b, max, spread, spreadPct: mid ? (spread / mid) * 100 : 0 };
  }, [book]);

  const unit = usd ? "USD" : market.label.split("/")[0];
  const sz = (s: number, px: number) =>
    usd ? Math.round(s * px).toLocaleString("en-US") : fmtSz(s, szDecimals);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={`h-10 shrink-0 items-center border-b border-[var(--line)] text-[13px] ${fixedTab ? "hidden" : "flex"}`}>
        {(["book", "trades"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`relative h-full flex-1 transition-colors ${tab === t ? "text-[var(--paper)]" : "text-[var(--mist)] hover:text-[var(--paper)]"}`}
          >
            {t === "book" ? "Order Book" : "Recent Trades"}
            {tab === t ? <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--paper)]" /> : null}
          </button>
        ))}
      </div>

      {tab === "book" ? (
        <>
          <div className="grid shrink-0 grid-cols-3 px-3 pt-2 pb-1.5 text-[11px] text-[var(--mist)]">
            <span>Price</span>
            <button type="button" onClick={() => setUsd((v) => !v)} className="text-right hover:text-[var(--paper)]" title="Switch size unit">
              Size ({unit})
            </button>
            <span className="text-right">Total</span>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden text-[12px] tabular-nums">
            <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
              {asks.map((l) => (
                <Row key={`a${l.px}`} level={l} max={max} side="ask" sz={sz} szDecimals={szDecimals} />
              ))}
            </div>
            <div className="grid shrink-0 grid-cols-3 border-y border-[var(--line)] px-3 py-1.5 text-[11.5px] text-[var(--mist)]">
              <span>Spread</span>
              <span className="text-center">{fmtPx(spread, szDecimals)}</span>
              <span className="text-right">{spreadPct.toFixed(3)}%</span>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {bids.map((l) => (
                <Row key={`b${l.px}`} level={l} max={max} side="bid" sz={sz} szDecimals={szDecimals} />
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid shrink-0 grid-cols-3 px-3 pt-2 pb-1.5 text-[11px] text-[var(--mist)]">
            <span>Price</span>
            <span className="text-right">Size ({market.label.split("/")[0]})</span>
            <span className="text-right">Time</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto text-[12px] tabular-nums">
            {trades.map((t) => (
              <div key={t.tid} className="grid grid-cols-3 px-3 py-[3px] hover:bg-[var(--raised)]/50">
                <span className={t.side === "B" ? "text-[var(--long)]" : "text-[var(--short)]"}>{fmtPx(t.px, szDecimals)}</span>
                <span className="text-right text-[var(--paper)]">{fmtSz(t.sz, szDecimals)}</span>
                <span className="text-right text-[var(--mist)]">
                  {new Date(t.time).toLocaleTimeString("en-GB", { hour12: false })}
                </span>
              </div>
            ))}
            {trades.length === 0 ? <p className="px-3 py-6 text-center text-[var(--mist)]">Loading trades…</p> : null}
          </div>
        </>
      )}
    </div>
  );
}

function Row({
  level,
  max,
  side,
  sz,
  szDecimals,
}: {
  level: Level & { total: number };
  max: number;
  side: "ask" | "bid";
  sz: (s: number, px: number) => string;
  szDecimals: number;
}) {
  const color = side === "ask" ? "var(--short)" : "var(--long)";
  return (
    <div className="relative grid grid-cols-3 px-3 py-[3px]">
      <span
        className="absolute inset-y-0 right-0 opacity-[0.16]"
        style={{ width: `${(level.total / max) * 100}%`, background: color }}
        aria-hidden
      />
      <span className="relative" style={{ color }}>
        {fmtPx(level.px, szDecimals)}
      </span>
      <span className="relative text-right text-[var(--paper)]">{sz(level.sz, level.px)}</span>
      <span className="relative text-right text-[var(--mist)]">{sz(level.total, level.px)}</span>
    </div>
  );
}
