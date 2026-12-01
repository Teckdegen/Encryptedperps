"use client";

import { useState } from "react";
import { useAuth } from "../../../lib/auth";
import { closeGtrade } from "../../../lib/exec/gtrade";
import { closeLeverUp } from "../../../lib/exec/leverup";
import { PERP_MARKETS, fmtPx, type PerpMarket } from "../../../lib/hl";
import { VENUES } from "../../../lib/venues";
import { useAccount, type Position } from "./account";

const fmt$ = (v: number) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function marketFor(p: Position): PerpMarket | undefined {
  return p.venue === "leverup"
    ? PERP_MARKETS.find((m) => m.venue === "leverup" && String(m.venueRef).toLowerCase() === p.pairBase.toLowerCase())
    : PERP_MARKETS.find((m) => m.venue === "gtrade" && m.venueRef === p.pairIndex);
}

/** Open positions on both venues, valued at Hyperliquid's mark (an estimate: each venue settles at its own oracle). */
export default function Positions({ mids }: { mids: Record<string, number> }) {
  const { authenticated, address, walletClient } = useAuth();
  const { positions, refresh } = useAccount();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!authenticated) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">Log in to see your positions.</p>;
  if (positions.length === 0) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">No open positions.</p>;

  const close = async (p: Position) => {
    if (!address) return;
    const key = `${p.venue}:${p.id}`;
    setBusy(key);
    setError(null);
    try {
      if (p.venue === "leverup") await closeLeverUp(await walletClient("monad"), address, p.id);
      else await closeGtrade(await walletClient("arbitrum"), address, p.id, p.pairIndex);
      refresh();
      window.setTimeout(refresh, 6000);
    } catch (e) {
      const msg = (e as { shortMessage?: string }).shortMessage ?? (e as Error).message ?? "Close failed.";
      setError(/reject|denied|cancel/i.test(msg) ? "Close cancelled." : msg.split("\n")[0]);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-w-[760px]">
      <div className="grid grid-cols-[1.3fr_0.8fr_1fr_1fr_1fr_1fr_1.1fr_0.9fr] px-4 py-2 text-[11px] text-[var(--dim)]">
        <span>Market</span>
        <span>Side</span>
        <span>Size</span>
        <span>Margin</span>
        <span>Entry</span>
        <span>Mark</span>
        <span>PnL (est.)</span>
        <span />
      </div>
      {positions.map((p) => {
        const m = marketFor(p);
        const mark = m ? mids[m.coin] : undefined;
        const lev = p.venue === "gtrade" ? p.leverage : p.entry && p.margin ? (p.size * p.entry) / p.margin : 0;
        const notional = p.venue === "gtrade" ? p.margin * p.leverage : p.size * p.entry;
        const move = mark && p.entry ? (mark - p.entry) / p.entry : 0;
        const pnl = notional * move * (p.isLong ? 1 : -1);
        const key = `${p.venue}:${p.id}`;
        return (
          <div key={key} className="grid grid-cols-[1.3fr_0.8fr_1fr_1fr_1fr_1fr_1.1fr_0.9fr] items-center border-t border-[var(--line)] px-4 py-2.5 text-[12.5px] tabular-nums">
            <span className="flex items-center gap-2">
              <img src={VENUES[p.venue].logo} alt="" aria-hidden className="h-4 w-4 rounded-[4px]" />
              {m?.label ?? (p.venue === "leverup" ? p.pair : `#${p.pairIndex}`)}
              <span className="text-[11px] text-[var(--dim)]">{lev ? `${Math.round(lev)}x` : ""}</span>
            </span>
            <span className={p.isLong ? "text-[var(--long)]" : "text-[var(--short)]"}>{p.isLong ? "Long" : "Short"}</span>
            <span>{fmt$(notional)}</span>
            <span>{fmt$(p.margin)}</span>
            <span>{fmtPx(p.entry, 0)}</span>
            <span>{fmtPx(mark, 0)}</span>
            <span className={pnl >= 0 ? "text-[var(--long)]" : "text-[var(--short)]"}>
              {mark ? `${fmt$(pnl)} (${p.margin ? ((pnl / p.margin) * 100).toFixed(1) : "0"}%)` : "—"}
            </span>
            <span className="text-right">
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
    </div>
  );
}
