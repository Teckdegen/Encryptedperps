"use client";

import { useState } from "react";
import { useAuth } from "../../../lib/auth";
import { PERP_MARKETS, coinIcon, fmtPx } from "../../../lib/hl";
import { liquidationPrice, type HistoryItem } from "../../../lib/testnet/zk";
import { leverageOf, px8, usd6, useAccount } from "./account";
import type { ShareTrade } from "./pnl-card";
import SharePnl from "./share-pnl";

const fmt$ = (v: number) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signed$ = (v: number) => `${v > 0 ? "+" : ""}${fmt$(v)}`;
const tone = (v: number | null) => (v == null ? "text-[var(--dim)]" : v > 0 ? "text-[var(--long)]" : v < 0 ? "text-[var(--short)]" : "text-[var(--paper)]");

const COLS = "grid-cols-[0.6fr_1.4fr_0.6fr_1fr_1.4fr_0.9fr_0.9fr_1fr_0.8fr_0.7fr]";

type Row = {
  key: string;
  batch: number | null;
  market: number;
  isLong: boolean;
  action: string;
  bad: boolean;
  entry: bigint | null;
  price: bigint | null;
  size: bigint;
  /** margin the trader put up, before the opening fee came out of it */
  margin: bigint;
  /** realised PnL in USD, for trades that ended (close or liquidation): what came back minus the margin put up */
  pnl: number | null;
  tx: string | null;
  /** block times (ms) of the open and of this row's own batch */
  openedAt: number | null;
  at: number | null;
};

const fee = (size: bigint, feeBps: bigint) => (size * feeBps) / 10_000n;

function rowsOf(history: HistoryItem[], mmBps: bigint, feeBps: bigint): Row[] {
  // the open that a close or liquidation ended: same market, side, size and entry price
  const openOf = (market: bigint, isLong: bigint, size: bigint, entry: bigint) =>
    history.find((h) => h.kind === "open" && h.filled && h.order.market === market && h.order.isLong === isLong && h.order.size === size && h.price === entry);
  return history.map((h, i) => {
    if (h.kind === "liquidated") {
      const p = h.position;
      const margin = p.collateral + fee(p.size, feeBps);
      return {
        key: `l${i}`, batch: null, market: Number(p.market), isLong: p.isLong === 1n, action: "Liquidated", bad: true,
        entry: p.entry, price: liquidationPrice(p, mmBps), size: p.size, margin, pnl: -usd6(margin), tx: null,
        openedAt: openOf(p.market, p.isLong, p.size, p.entry)?.at ?? null, at: h.at,
      };
    }
    const o = h.order;
    const base = { key: `${h.kind}${o.commitment}`, batch: h.batch, market: Number(o.market), isLong: o.isLong === 1n, size: o.size, tx: h.tx, at: h.at };
    if (h.kind === "open") {
      return { ...base, margin: o.collateral, action: h.filled ? "Open" : "Open not filled", bad: !h.filled, entry: h.filled ? h.price : null, price: h.filled ? h.price : null, pnl: null, openedAt: h.at };
    }
    const margin = o.collateral + fee(o.size, feeBps);
    return {
      ...base, margin, action: h.filled ? "Close" : "Close not filled", bad: !h.filled, entry: o.entry, price: h.filled ? h.price : null,
      pnl: h.filled ? usd6(h.payout - margin) : null, openedAt: openOf(o.market, o.isLong, o.size, o.entry)?.at ?? null,
    };
  });
}

/** Private trade history and realised PnL, rebuilt in this browser from sealed orders and batch results. */
export default function History() {
  const { authenticated } = useAuth();
  const { acct, keys, cfg, explorerTx } = useAccount();
  const [share, setShare] = useState<ShareTrade | null>(null);

  if (!authenticated) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">Connect a wallet to see your trade history.</p>;
  if (!keys) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">Open your private account to see your history.</p>;
  if (!acct) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">Loading…</p>;
  if (acct.history.length === 0) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">No trades yet.</p>;

  const mm = cfg ? BigInt(cfg.risk.mmBps) : 0n;
  const feeBps = cfg ? BigInt(cfg.risk.feeBps) : 0n;
  const levOf = (r: Row) => leverageOf(r.size, r.margin, feeBps, false);
  const rows = rowsOf(acct.history, mm, feeBps);
  const ended = rows.filter((r) => r.pnl != null);
  const realised = ended.reduce((t, r) => t + (r.pnl ?? 0), 0);
  const wins = ended.filter((r) => (r.pnl ?? 0) > 0).length;
  const best = ended.reduce<number | null>((b, r) => (b == null || (r.pnl ?? 0) > b ? r.pnl : b), null);
  const volume = rows.filter((r) => r.price != null && r.action !== "Liquidated").reduce((t, r) => t + usd6(r.size), 0);

  const toShare = (r: Row): ShareTrade | null => {
    const m = PERP_MARKETS[r.market];
    if (!m || r.pnl == null || !r.entry || !r.price) return null;
    return { marketId: m.id, isLong: r.isLong, leverage: levOf(r), entry: px8(r.entry), exit: px8(r.price), pnl: r.pnl, margin: usd6(r.margin), outcome: r.action, openedAt: r.openedAt ?? undefined, closedAt: r.at ?? undefined };
  };

  return (
    <div className="min-w-[900px]">
      <div className="grid grid-cols-4 gap-px border-b border-[var(--line)] bg-[var(--line)]">
        <Stat label="Realised PnL" value={signed$(realised)} cls={tone(realised)} />
        <Stat label="Closed trades" value={`${ended.length}${ended.length ? ` (${wins} won)` : ""}`} />
        <Stat label="Best trade" value={best == null ? "—" : signed$(best)} cls={tone(best)} />
        <Stat label="Volume" value={fmt$(volume)} />
      </div>
      <div className={`grid ${COLS} px-4 py-2 text-[11px] text-[var(--dim)]`}>
        <span>Batch</span>
        <span>Market</span>
        <span>Side</span>
        <span>Action</span>
        <span>PnL</span>
        <span>Entry</span>
        <span>Exit</span>
        <span>Size</span>
        <span>Margin</span>
        <span />
      </div>
      {rows.map((r) => {
        const m = PERP_MARKETS[r.market];
        const link = r.tx ? explorerTx(r.tx) : null;
        const ended = r.action === "Close" || r.action === "Liquidated";
        const card = ended ? toShare(r) : null;
        return (
          <div key={r.key} className={`grid ${COLS} items-center border-t border-[var(--line)] px-4 py-2 text-[12.5px] tabular-nums ${ended ? "" : "text-[var(--mist)]"}`}>
            <span className="text-[var(--mist)]">
              {r.batch == null ? "—" : link ? <a href={link} target="_blank" rel="noreferrer" className="underline decoration-[var(--dim)]">#{r.batch}</a> : `#${r.batch}`}
            </span>
            <span className="flex items-center gap-2 text-[var(--paper)]">
              {m ? <img src={coinIcon(m.coin)} alt="" aria-hidden className="h-4 w-4 rounded-full" /> : null}
              {m?.label}
              {r.margin ? <span className="text-[11px] text-[var(--dim)]">{levOf(r)}x</span> : null}
            </span>
            <span className={r.isLong ? "text-[var(--long)]" : "text-[var(--short)]"}>{r.isLong ? "Long" : "Short"}</span>
            <span className={r.bad ? "text-[var(--short)]" : ""}>{r.action}</span>
            <span className={`font-medium ${tone(r.pnl)}`}>
              {r.pnl == null ? "—" : `${signed$(r.pnl)} (${r.margin ? ((r.pnl / usd6(r.margin)) * 100).toFixed(1) : "0"}%)`}
            </span>
            <span>{r.entry ? fmtPx(px8(r.entry), 0) : "—"}</span>
            <span>{ended && r.price ? fmtPx(px8(r.price), 0) : "—"}</span>
            <span>{fmt$(usd6(r.size))}</span>
            <span>{fmt$(usd6(r.margin))}</span>
            <span className="text-right">
              {card ? (
                <button type="button" onClick={() => setShare(card)} className="rounded-md border border-[var(--line)] px-2.5 py-1 text-[12px] text-[var(--paper)] hover:border-[var(--mist)]">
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

function Stat({ label, value, cls = "text-[var(--paper)]" }: { label: string; value: string; cls?: string }) {
  return (
    <div className="bg-[var(--panel)] px-4 py-2.5">
      <p className="text-[11px] text-[var(--dim)]">{label}</p>
      <p className={`mt-0.5 text-[15px] font-medium tabular-nums ${cls}`}>{value}</p>
    </div>
  );
}
