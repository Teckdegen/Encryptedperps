"use client";

import { useEffect, useState } from "react";
import { useAuth } from "../../../lib/auth";
import { fetchHistory, type HistoryRow } from "../../../lib/exec/history";
import { coinIcon, findPerp, fmtPx } from "../../../lib/hl";
import { useAccount } from "./account";
import type { ShareTrade } from "./pnl-card";
import SharePnl from "./share-pnl";

const fmt$ = (v: number) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtTime = (ms: number) =>
  new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

const COLS = "grid-cols-[1.1fr_1.2fr_0.7fr_1fr_1fr_1fr_1fr_1fr_0.7fr]";

/** The wallet's fills on the listed markets, newest first. Reloads when positions change. */
export default function History() {
  const { authenticated, address } = useAuth();
  const { positions } = useAccount();
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [share, setShare] = useState<ShareTrade | null>(null);
  const openCount = positions.length;

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    const load = () =>
      fetchHistory(address)
        .then((r) => !cancelled && (setRows(r), setFailed(false)))
        .catch(() => !cancelled && setFailed(true));
    void load();
    const t = window.setInterval(load, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [address, openCount]);

  if (!authenticated) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">Log in to see your trade history.</p>;
  if (rows == null) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">{failed ? "History did not load. Retrying…" : "Loading…"}</p>;
  if (rows.length === 0) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">No trades yet.</p>;

  return (
    <div className="min-w-[840px]">
      <div className={`grid ${COLS} px-4 py-2 text-[11px] text-[var(--dim)]`}>
        <span>Time</span>
        <span>Market</span>
        <span>Side</span>
        <span>Action</span>
        <span>Price</span>
        <span>Size</span>
        <span>Margin</span>
        <span>PnL</span>
        <span />
      </div>
      {rows.map((r, i) => {
        const m = findPerp(r.marketId);
        return (
          <div key={r.key} className={`grid ${COLS} items-center border-t border-[var(--line)] px-4 py-2 text-[12.5px] tabular-nums`}>
            <span className="text-[var(--mist)]">{fmtTime(r.time)}</span>
            <span className="flex items-center gap-2">
              {m ? <img src={coinIcon(m.coin)} alt="" aria-hidden className="h-4 w-4 rounded-full" /> : null}
              {m?.label ?? r.marketId}
            </span>
            <span className={r.isLong ? "text-[var(--long)]" : "text-[var(--short)]"}>{r.isLong ? "Long" : "Short"}</span>
            <span className={r.action === "Liquidated" ? "text-[var(--short)]" : ""}>{r.action}</span>
            <span>{fmtPx(r.price, 0)}</span>
            <span>{fmt$(r.notional)}</span>
            <span>{fmt$(r.margin)}</span>
            <span className={r.pnl == null ? "text-[var(--dim)]" : r.pnl >= 0 ? "text-[var(--long)]" : "text-[var(--short)]"}>
              {r.pnl == null ? "—" : fmt$(r.pnl)}
            </span>
            <span className="text-right">
              {r.pnl != null && r.margin > 0 ? (
                <button
                  type="button"
                  onClick={() => setShare(toShare(rows, i))}
                  className="rounded-md border border-[var(--line)] px-2.5 py-1 text-[12px] hover:border-[var(--mist)]"
                >
                  Share
                </button>
              ) : null}
            </span>
          </div>
        );
      })}
      {share ? <SharePnl trade={share} onClose={() => setShare(null)} /> : null}
    </div>
  );
}

/** A closed trade as a card: entry and open time from the latest earlier open on the same market and side. */
function toShare(rows: HistoryRow[], i: number): ShareTrade {
  const r = rows[i];
  const open = rows.slice(i + 1).find((o) => o.action === "Open" && o.marketId === r.marketId && o.isLong === r.isLong);
  const leverage = r.margin ? r.notional / r.margin : 0;
  // without a matching open, back the entry out of the realised PnL
  const move = r.notional ? (r.pnl ?? 0) / r.notional : 0;
  const entry = open?.price ?? r.price / (1 + (r.isLong ? move : -move));
  return { marketId: r.marketId, isLong: r.isLong, leverage, entry, exit: r.price, pnl: r.pnl ?? 0, margin: r.margin, openedAt: open?.time, closedAt: r.time, outcome: r.action };
}
