"use client";

import { useState } from "react";
import { useAuth } from "../../../lib/auth";
import { PERP_MARKETS, coinIcon, fmtPx } from "../../../lib/hl";
import { closePrivate } from "../../../lib/testnet/client";
import { closeValue, liquidationPrice, type PositionNote } from "../../../lib/testnet/zk";
import { leverageOf, px8, usd6, useAccount } from "./account";
import type { ShareTrade } from "./pnl-card";
import SharePnl from "./share-pnl";
import { errText, FlowModal } from "./wallet";

const fmt$ = (v: number) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const COLS = "grid-cols-[1.3fr_0.7fr_1fr_0.9fr_1fr_1fr_1fr_1.2fr_1.3fr]";

/** Open private positions, valued at the oracle price the next batch settles at. Only this browser can see them. */
export default function Positions() {
  const { authenticated } = useAuth();
  const { acct, cfg, keys, scan, prices, refresh, explorerTx } = useAccount();
  const [flow, setFlow] = useState<{ title: string; stage: string; error: string | null; tx?: string | null } | null>(null);
  const [share, setShare] = useState<ShareTrade | null>(null);

  if (!authenticated) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">Connect a wallet to see your positions.</p>;
  if (!keys) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">Open your private account to see your positions.</p>;
  if (!acct) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">Loading…</p>;
  if (acct.positions.length === 0 && acct.pending.length === 0) return <p className="py-8 text-center text-[13px] text-[var(--mist)]">No open positions.</p>;

  const mm = cfg ? BigInt(cfg.risk.mmBps) : 0n;
  const feeBps = cfg ? BigInt(cfg.risk.feeBps) : 0n;
  const close = async (p: PositionNote) => {
    if (!cfg || !keys || !scan) return;
    const m = PERP_MARKETS[Number(p.market)];
    const title = `Close ${m?.label ?? ""} ${p.isLong === 1n ? "long" : "short"}`;
    setFlow({ title, stage: "Sealing your close", error: null });
    try {
      const r = await closePrivate(keys, cfg, scan, p, (stage) => setFlow({ title, stage, error: null }));
      setFlow({ title, stage: "done", error: null, tx: explorerTx(r.txHash) });
      refresh();
    } catch (e) {
      setFlow((f) => ({ title, stage: f?.stage ?? "Sealing your close", error: errText(e) }));
    }
  };

  return (
    <div className="min-w-[960px]">
      <div className={`grid ${COLS} px-4 py-2 text-[11px] text-[var(--dim)]`}>
        <span>Market</span>
        <span>Side</span>
        <span>Size</span>
        <span>Margin</span>
        <span>Entry</span>
        <span>Oracle</span>
        <span>Liq. price</span>
        <span>PnL</span>
        <span />
      </div>
      {acct.pending.map(({ order, batch }) => {
        const m = PERP_MARKETS[Number(order.market)];
        const opening = order.kind === 1n;
        return (
          <div key={order.commitment.toString()} className={`grid ${COLS} items-center border-t border-[var(--line)] px-4 py-2.5 text-[12.5px] tabular-nums text-[var(--mist)]`}>
            <span className="flex items-center gap-2 text-[var(--paper)]">
              {m ? <img src={coinIcon(m.coin)} alt="" aria-hidden className="h-4 w-4 rounded-full" /> : null}
              {m?.label}
              {order.collateral ? <span className="text-[11px] text-[var(--dim)]">{leverageOf(order.size, order.collateral, feeBps, !opening)}x</span> : null}
            </span>
            <span className={order.isLong === 1n ? "text-[var(--long)]" : "text-[var(--short)]"}>{order.isLong === 1n ? "Long" : "Short"}</span>
            <span>{fmt$(usd6(order.size))}</span>
            <span>{fmt$(usd6(order.collateral))}</span>
            <span className="col-span-5 flex items-center gap-2">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--stone)]" />
              {opening ? "Sealed, filling" : "Sealed close, settling"} in batch #{batch}
            </span>
          </div>
        );
      })}
      {acct.positions.map((p) => {
        const i = Number(p.market);
        const m = PERP_MARKETS[i];
        const price = prices ? BigInt(prices.prices[i]) : 0n;
        const funding = prices ? BigInt(prices.funding[i]) : 0n;
        const value = price ? closeValue(p, price, funding) : null;
        // margin put up includes the opening fee, which already came out of the note's collateral
        const posted = p.collateral + (p.size * feeBps) / 10_000n;
        const pnl = value == null ? null : usd6(value - posted);
        const margin = usd6(posted);
        const lev = leverageOf(p.size, p.collateral, feeBps, true);
        const opened = acct.history.find((h) => h.kind === "open" && h.filled && h.order.market === p.market && h.order.isLong === p.isLong && h.order.size === p.size && h.price === p.entry);
        const closing = acct.pending.some(({ order }) => order.kind !== 1n && order.market === p.market && order.isLong === p.isLong && order.size === p.size);
        const key = p.commitment.toString();
        return (
          <div key={key} className={`grid ${COLS} items-center border-t border-[var(--line)] px-4 py-2.5 text-[12.5px] tabular-nums`}>
            <span className="flex items-center gap-2">
              {m ? <img src={coinIcon(m.coin)} alt="" aria-hidden className="h-4 w-4 rounded-full" /> : null}
              {m?.label}
              <span className="text-[11px] text-[var(--dim)]">{Math.round(lev)}x</span>
            </span>
            <span className={p.isLong === 1n ? "text-[var(--long)]" : "text-[var(--short)]"}>{p.isLong === 1n ? "Long" : "Short"}</span>
            <span>{fmt$(usd6(p.size))}</span>
            <span>{fmt$(margin)}</span>
            <span>{fmtPx(px8(p.entry), 0)}</span>
            <span>{price ? fmtPx(px8(price), 0) : "—"}</span>
            <span className="text-[var(--stone)]">{fmtPx(px8(liquidationPrice(p, mm)), 0)}</span>
            <span className={pnl == null ? "" : pnl >= 0 ? "text-[var(--long)]" : "text-[var(--short)]"}>
              {pnl == null ? "—" : `${fmt$(pnl)} (${margin ? ((pnl / margin) * 100).toFixed(1) : "0"}%)`}
            </span>
            <span className="flex justify-end gap-1.5">
              <button
                type="button"
                disabled={pnl == null || !m}
                onClick={() => m && pnl != null && setShare({ marketId: m.id, isLong: p.isLong === 1n, leverage: lev, entry: px8(p.entry), exit: px8(price), pnl, margin, openedAt: opened?.at ?? undefined })}
                className="rounded-md border border-[var(--line)] px-2.5 py-1 text-[12px] hover:border-[var(--mist)] disabled:opacity-50"
              >
                Share
              </button>
              <button
                type="button"
                disabled={closing || Boolean(flow && !flow.error && flow.stage !== "done")}
                onClick={() => void close(p)}
                className="rounded-md border border-[var(--line)] px-2.5 py-1 text-[12px] hover:border-[var(--mist)] disabled:opacity-50"
              >
                {closing ? "Closing…" : "Close"}
              </button>
            </span>
          </div>
        );
      })}
      {flow ? (
        <FlowModal title={flow.title} stage={flow.stage} error={flow.error} tx={flow.tx} done="Sealed close sent. It settles in the next batch and the proceeds return to your private balance." onClose={() => setFlow(null)} />
      ) : null}
      {share ? <SharePnl trade={share} onClose={() => setShare(null)} /> : null}
    </div>
  );
}

