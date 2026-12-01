"use client";

import { useEffect, useMemo, useState } from "react";
import { formatUnits } from "viem";
import { useAppKitAccount } from "@reown/appkit/react";
import { getMarket } from "../../lib/markets";
import { USDG_DECIMALS } from "../../lib/tokens";
import { useUserPositions, type UserPosition } from "../../lib/use-user-positions";
import { formatPositionRange, formatShares } from "../../lib/user-positions";
import type { MarketSnapshot } from "../api/market/route";
import PositionPnlModal from "./position-pnl-modal";

function fmtUsdg(value: bigint | null | undefined) {
  if (value == null) return "—";
  return Number(formatUnits(value, USDG_DECIMALS)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtMark(n: number | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/15 border-t-white/80 ${className}`}
      aria-hidden
    />
  );
}

function RefreshIcon({ spinning }: { spinning?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className={`h-3.5 w-3.5 ${spinning ? "animate-spin" : ""}`}
    >
      <path
        fill="currentColor"
        d="M13.5 8a5.5 5.5 0 0 1-9.3 4.03l.9-.9A4.25 4.25 0 1 0 4.4 5.1l.85.85H2.5V3.2l.82.82A5.5 5.5 0 0 1 13.5 8Zm-11 0a5.5 5.5 0 0 1 9.3-4.03l-.9.9A4.25 4.25 0 1 0 11.6 10.9l-.85-.85h2.75v2.75l-.82-.82A5.5 5.5 0 0 1 2.5 8Z"
      />
    </svg>
  );
}

function useMarks(symbols: string[]) {
  const key = symbols.slice().sort().join(",");
  const [marks, setMarks] = useState<Record<string, MarketSnapshot>>({});

  useEffect(() => {
    if (!symbols.length) {
      setMarks({});
      return;
    }
    let alive = true;
    const load = async () => {
      const entries = await Promise.all(
        symbols.map(async (symbol) => {
          try {
            const res = await fetch(`/api/market?symbol=${symbol}`, { cache: "no-store" });
            if (!res.ok) throw new Error("feed");
            const data = (await res.json()) as MarketSnapshot;
            return [symbol, data] as const;
          } catch {
            return null;
          }
        }),
      );
      if (!alive) return;
      const next: Record<string, MarketSnapshot> = {};
      for (const row of entries) {
        if (row) next[row[0]] = row[1];
      }
      setMarks(next);
    };
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [key]);

  return marks;
}

export function PositionsRefreshButton({
  marketId,
}: {
  marketId?: bigint | null;
}) {
  const { address, isConnected } = useAppKitAccount();
  const { refetch, isFetching, isLoading } = useUserPositions(isConnected ? address : undefined, {
    marketId: marketId ?? null,
    refetchInterval: 30_000,
  });
  if (!isConnected) return null;
  // isLoading = isPending && isFetching — avoid infinite spinner when the query is disabled
  const busy = isFetching || isLoading;
  return (
    <button
      type="button"
      onClick={() => void refetch()}
      disabled={busy}
      aria-label="Refresh positions"
      title="Refresh positions"
      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8b8b8b] transition-colors hover:bg-white/8 hover:text-white disabled:opacity-50"
    >
      <RefreshIcon spinning={busy} />
    </button>
  );
}

export function PositionsTable({
  marketId,
  compact = false,
  emptyLabel = "Your positions will appear here",
  showRefresh = false,
  preview = false,
}: {
  /** Limit to one on-chain market; omit for full portfolio */
  marketId?: bigint | null;
  compact?: boolean;
  emptyLabel?: string;
  /** When true, render a refresh control in the top-right of the table area */
  showRefresh?: boolean;
  /** Landing embed: no wallet — show empty positions shell */
  preview?: boolean;
}) {
  const { address, isConnected } = useAppKitAccount();
  const {
    data: livePositions = [],
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useUserPositions(preview ? undefined : isConnected ? address : undefined, {
    marketId: marketId ?? null,
    refetchInterval: 30_000,
  });

  // Never inject mock rows — landing preview stays empty until a real wallet loads.
  const positions = preview ? [] : livePositions;

  const symbols = useMemo(() => {
    const set = new Set<string>();
    for (const p of positions) {
      if (p.symbol) set.add(p.symbol);
    }
    return [...set];
  }, [positions]);

  const marks = useMarks(symbols);
  // isLoading (not isPending): disabled queries stay pending forever with no fetch
  const busy = isFetching || isLoading;
  const shell = compact ? "h-full min-h-[5.5rem]" : "min-h-[12rem]";
  const emptyClass = `absolute inset-0 flex items-center justify-center px-3 text-center ${
    compact ? "text-[12px]" : "text-[14px]"
  }`;
  const [selected, setSelected] = useState<UserPosition | null>(null);

  return (
    <div className={`relative ${shell}`}>
      {showRefresh && isConnected && !preview ? (
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={busy}
          aria-label="Refresh positions"
          title="Refresh positions"
          className="absolute top-1.5 right-2 z-10 inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8b8b8b] transition-colors hover:bg-white/8 hover:text-white disabled:opacity-50"
        >
          <RefreshIcon spinning={busy && positions.length > 0} />
        </button>
      ) : null}

      {!preview && !isConnected ? (
        <p className={`${emptyClass} text-[#8b8b8b]`}>Connect a wallet to see positions.</p>
      ) : !preview && isLoading && positions.length === 0 ? (
        <div className={emptyClass} role="status" aria-label="Loading positions">
          <Spinner />
        </div>
      ) : !preview && isError && positions.length === 0 ? (
        <p className={`${emptyClass} text-[#ff6b6b]`}>
          Couldn’t load positions. Try refresh — subgraph or RPC may be down.
        </p>
      ) : positions.length === 0 ? (
        <p className={`${emptyClass} text-[#8b8b8b]`}>{emptyLabel}</p>
      ) : (
        <table className="w-full min-w-[520px] border-collapse text-left text-[12px]">
          <thead>
            <tr className="text-[#8b8b8b]">
              {["Market", "Range", "Shares", "Cost", "Mark", "Est. payout"].map((col) => (
                <th key={col} className="px-3 py-2 font-normal whitespace-nowrap">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {positions.map((row) => (
              <PositionRow
                key={row.tokenId.toString()}
                row={row}
                mark={row.symbol ? marks[row.symbol] : undefined}
                onSelect={preview ? () => undefined : () => setSelected(row)}
              />
            ))}
          </tbody>
        </table>
      )}

      {!preview && selected ? (
        <PositionPnlModal
          position={selected}
          mark={selected.symbol ? marks[selected.symbol] : undefined}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </div>
  );
}

function PositionRow({
  row,
  mark,
  onSelect,
}: {
  row: UserPosition;
  mark?: MarketSnapshot;
  onSelect: () => void;
}) {
  const symbol = row.symbol ?? `#${row.marketId.toString()}`;
  const market = row.symbol ? getMarket(row.symbol) : null;
  const payout = row.quantity;

  return (
    <tr
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className="cursor-pointer border-t border-white/[0.06] text-[#e8e8e8] transition-colors hover:bg-white/[0.04]"
    >
      <td className="px-3 py-2.5 whitespace-nowrap">
        <span className="inline-flex items-center gap-1.5">
          {market ? (
            <img
              src={market.mark}
              alt=""
              className={`h-3.5 w-3.5 shrink-0 object-contain ${market.markInvert ? "invert" : ""}`}
            />
          ) : null}
          <span className="font-medium text-white">{symbol}</span>
        </span>
      </td>
      <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
        {formatPositionRange(row.lowerTick, row.upperTick)}
      </td>
      <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">{formatShares(row.quantity)}</td>
      <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">{fmtUsdg(row.cost)}</td>
      <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">{fmtMark(mark?.mark)}</td>
      <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
        {fmtUsdg(payout)}
        <span className="text-[#6e6e6e]"> USDG</span>
      </td>
    </tr>
  );
}
