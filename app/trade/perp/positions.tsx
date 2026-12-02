"use client";

import { useState } from "react";
import { useAuth } from "../../../lib/auth";
import { closePosition } from "../../../lib/exec/flow";
import { PERP_MARKETS, coinIcon, fmtPx, type PerpMarket } from "../../../lib/hl";
import { fetchHistory } from "../../../lib/exec/history";
import { liqThresholdP, type VenueTerms } from "../../../lib/venues";
import { useAccount, type Position } from "./account";
import type { ShareTrade } from "./pnl-card";
import SharePnl from "./share-pnl";

const fmt$ = (v: number) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function marketFor(p: Position): PerpMarket | undefined {
  return p.venue === "leverup"
    ? PERP_MARKETS.find((m) => m.venue === "leverup" && String(m.venueRef).toLowerCase() === p.pairBase.toLowerCase())
    : PERP_MARKETS.find((m) => m.venue === "gtrade" && m.venueRef === p.pairIndex);
}

/** Estimated liquidation price: where the loss reaches the venue's liquidation share of margin (fees ignored). */
function liqPrice(entry: number, lev: number, isLong: boolean, t: VenueTerms | undefined) {
  if (!t || !entry || !lev) return undefined;
  const lossP = liqThresholdP(t, lev) / 100;
  return entry * (1 + (isLong ? -1 : 1) * (lossP / lev));
}

const COLS = "grid-cols-[1.3fr_0.7fr_1fr_0.9fr_1fr_1fr_1fr_1.1fr_1.1fr_1.3fr]";

/** Open positions on both venues, valued at Hyperliquid's mark (an estimate: each venue settles at its own oracle). */
export default function Positions({ mids, terms }: { mids: Record<string, number>; terms: Record<string, VenueTerms> }) {
  const { authenticated, address, walletFor } = useAuth();
  const { positions, pending, refresh } = useAccount();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [share, setShare] = useState<{ trade: ShareTrade; prepare: () => Promise<Partial<ShareTrade>> } | null>(null);

  if (!authenticated) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">Log in to see your positions.</p>;
  if (positions.length === 0 && pending.length === 0) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">No open positions.</p>;

  // closing returns the proceeds to the Elysium balance (as HYPE)
  const close = async (p: Position) => {
    const m = marketFor(p);
    if (!m || !address) return;
    const key = `${p.venue}:${p.id}`;
    setBusy(key);
    setError(null);
    try {
      await closePosition(address, walletFor, { marketId: m.id, id: p.id, receive: "HYPE" });
      refresh();
      window.setTimeout(refresh, 6000);
    } catch (e) {
      const msg = (e as { shortMessage?: string }).shortMessage ?? (e as Error).message ?? "Close failed.";
      setError(msg.split("\n")[0]);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-w-[1000px]">
      <div className={`grid ${COLS} px-4 py-2 text-[11px] text-[var(--dim)]`}>
        <span>Market</span>
        <span>Side</span>
        <span>Size</span>
        <span>Margin</span>
        <span>Entry</span>
        <span>Mark</span>
        <span>Liq. (est.)</span>
        <span>TP / SL</span>
        <span>PnL (est.)</span>
        <span />
      </div>
      {pending.map((o) => {
        const m = PERP_MARKETS.find((x) => x.id === o.marketId);
        return (
          <div key={o.key} className={`grid ${COLS} items-center border-t border-[var(--line)] px-4 py-2.5 text-[12.5px] tabular-nums text-[var(--mist)]`}>
            <span className="flex items-center gap-2 text-[var(--paper)]">
              {m ? <img src={coinIcon(m.coin)} alt="" aria-hidden className="h-4 w-4 rounded-full" /> : null}
              {m?.label}
              <span className="text-[11px] text-[var(--dim)]">{Math.round(o.leverage)}x</span>
            </span>
            <span className={o.isLong ? "text-[var(--long)]" : "text-[var(--short)]"}>{o.isLong ? "Long" : "Short"}</span>
            <span>{fmt$(o.margin * o.leverage)}</span>
            <span>{fmt$(o.margin)}</span>
            <span className="col-span-6 flex items-center gap-2">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--stone)]" />
              Filling…
            </span>
          </div>
        );
      })}
      {positions.map((p) => {
        const m = marketFor(p);
        const mark = m ? mids[m.coin] : undefined;
        const lev = p.venue === "gtrade" ? p.leverage : p.entry && p.margin ? (p.size * p.entry) / p.margin : 0;
        const notional = p.venue === "gtrade" ? p.margin * p.leverage : p.size * p.entry;
        const move = mark && p.entry ? (mark - p.entry) / p.entry : 0;
        const pnl = notional * move * (p.isLong ? 1 : -1);
        const key = `${p.venue}:${p.id}`;
        const liq = liqPrice(p.entry, lev, p.isLong, m ? terms[m.id] : undefined);
        return (
          <div key={key} className={`grid ${COLS} items-center border-t border-[var(--line)] px-4 py-2.5 text-[12.5px] tabular-nums`}>
            <span className="flex items-center gap-2">
              {m ? <img src={coinIcon(m.coin)} alt="" aria-hidden className="h-4 w-4 rounded-full" /> : null}
              {m?.label ?? (p.venue === "leverup" ? p.pair : `#${p.pairIndex}`)}
              <span className="text-[11px] text-[var(--dim)]">{lev ? `${Math.round(lev)}x` : ""}</span>
            </span>
            <span className={p.isLong ? "text-[var(--long)]" : "text-[var(--short)]"}>{p.isLong ? "Long" : "Short"}</span>
            <span>{fmt$(notional)}</span>
            <span>{fmt$(p.margin)}</span>
            <span>{fmtPx(p.entry, 0)}</span>
            <span>{fmtPx(mark, 0)}</span>
            <span className="text-[var(--stone)]">{fmtPx(liq, 0)}</span>
            <span className="text-[var(--mist)]">
              {p.takeProfit > 0 ? fmtPx(p.takeProfit, 0) : "—"} / {p.stopLoss > 0 ? fmtPx(p.stopLoss, 0) : "—"}
            </span>
            <span className={pnl >= 0 ? "text-[var(--long)]" : "text-[var(--short)]"}>
              {mark ? `${fmt$(pnl)} (${p.margin ? ((pnl / p.margin) * 100).toFixed(1) : "0"}%)` : "—"}
            </span>
            <span className="flex justify-end gap-1.5">
              <button
                type="button"
                disabled={!mark || !m}
                onClick={() => {
                  if (!m || !mark || !address) return;
                  const trade: ShareTrade = { marketId: m.id, isLong: p.isLong, leverage: lev, entry: p.entry, exit: mark, pnl, margin: p.margin };
                  // the open time comes from trade history: the latest open on this market and side near this entry
                  const prepare = async () => {
                    const rows = await fetchHistory(address);
                    const opens = rows.filter((r) => r.action === "Open" && r.marketId === m.id && r.isLong === p.isLong);
                    const near = opens.find((r) => p.entry && Math.abs(r.price - p.entry) / p.entry < 0.005) ?? opens[0];
                    return near ? { openedAt: near.time } : {};
                  };
                  setShare({ trade, prepare });
                }}
                className="rounded-md border border-[var(--line)] px-2.5 py-1 text-[12px] hover:border-[var(--mist)] disabled:opacity-50"
              >
                Share
              </button>
              <button
                type="button"
                disabled={busy === key}
                onClick={() => void close(p)}
                className="rounded-md border border-[var(--line)] px-2.5 py-1 text-[12px] hover:border-[var(--mist)] disabled:opacity-50"
              >
                {busy === key ? "Closing…" : "Close"}
              </button>
            </span>
          </div>
        );
      })}
      {error ? <p className="px-4 py-2 text-[12px] text-[var(--short)]">{error}</p> : null}
      {share ? <SharePnl trade={share.trade} prepare={share.prepare} onClose={() => setShare(null)} /> : null}
    </div>
  );
}
