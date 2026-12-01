"use client";

import { useEffect, useState } from "react";
import type { MarketSnapshot } from "../api/market/route";
import { MARKETS, type Market } from "../../lib/markets";
import { formatCloseCountdown, nextFridayClose } from "../../lib/session";

export type MarketRowData = Market & { snapshot: MarketSnapshot | null; failed?: boolean };

export const MARKET_TABLE_MIN = "min-w-[34rem]";
export const MARKET_TABLE_COLS =
  "grid-cols-[minmax(7rem,1.2fr)_minmax(4.5rem,0.9fr)_minmax(5rem,0.85fr)_minmax(6.5rem,1.2fr)_minmax(4.5rem,0.85fr)]";

function price(value: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function Bone({ className }: { className: string }) {
  return <span className={`silver-shimmer inline-block rounded-sm ${className}`} aria-hidden />;
}

/** Shared loading skeleton for asset modal + markets page */
export function MarketPickerSkeletonRow() {
  return (
    <div className={`grid ${MARKET_TABLE_COLS} items-center gap-3 border-t border-white/[0.06] px-3 py-2`}>
      <div className="flex items-center gap-2">
        <Bone className="h-4 w-4 shrink-0 rounded-[3px]" />
        <Bone className="h-2.5 w-12" />
      </div>
      <Bone className="h-2.5 w-14" />
      <Bone className="h-2.5 w-12" />
      <Bone className="h-2.5 w-20" />
      <Bone className="h-2.5 w-14" />
    </div>
  );
}

export function MarketPickerSkeleton({ count = MARKETS.length }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <MarketPickerSkeletonRow key={i} />
      ))}
    </>
  );
}

export function MarketPickerHeader({ sheet }: { sheet?: boolean }) {
  return (
    <div
      className={`grid ${MARKET_TABLE_COLS} gap-3 border-b border-white/[0.08] px-3 py-2.5 text-[11px] text-[#8b8b8b] ${
        sheet ? "bg-[#121212]" : "bg-[#18181c]"
      }`}
    >
      <span>Symbol</span>
      <span>Mark</span>
      <span>24h Change</span>
      <span>Band</span>
      <span>Closes</span>
    </div>
  );
}

export function MarketPickerRow({
  row,
  active,
  closesIn,
  onPick,
  sheet,
}: {
  row: MarketRowData;
  active: boolean;
  closesIn: string;
  onPick: () => void;
  sheet?: boolean;
}) {
  const snap = row.snapshot;
  const up = (snap?.changePct ?? 0) >= 0;

  return (
    <button
      type="button"
      onClick={onPick}
      className={`grid w-full ${MARKET_TABLE_COLS} items-center gap-3 border-t border-white/[0.06] px-3 text-left text-[12px] transition-colors ${
        sheet ? "py-3 active:bg-white/[0.06]" : "py-2 hover:bg-[#1c1c20] active:bg-white/[0.04]"
      } ${active ? "bg-white/[0.06]" : ""}`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <img
          src={row.mark}
          alt=""
          className={`h-4 w-4 shrink-0 object-contain ${row.markInvert ? "invert" : ""}`}
        />
        <span className="truncate font-medium text-white">{row.symbol}</span>
      </span>
      <span className="tabular-nums text-white">
        {snap ? price(snap.mark) : row.failed ? "—" : "…"}
      </span>
      <span
        className={`tabular-nums ${
          snap ? (up ? "text-[#30d158]" : "text-[#ff6b6b]") : "text-[#8b8b8b]"
        }`}
      >
        {snap ? `${up ? "+" : "−"}${Math.abs(snap.changePct).toFixed(2)}%` : "—"}
      </span>
      <span className="tabular-nums text-white">
        {snap ? `$${snap.bandLow}–$${snap.bandHigh}` : "—"}
      </span>
      <span className="tabular-nums text-[#cfcfcf]">{closesIn}</span>
    </button>
  );
}

export function useMarketPickerRows(enabled = true) {
  const [rows, setRows] = useState<MarketRowData[]>(() =>
    MARKETS.map((market) => ({ ...market, snapshot: null })),
  );
  const [loading, setLoading] = useState(true);
  const [closesIn, setClosesIn] = useState("—");

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setLoading(true);
    const load = async () => {
      try {
        const res = await fetch("/api/markets");
        if (!res.ok) throw new Error("fail");
        const payload = (await res.json()) as { markets?: MarketSnapshot[] };
        const byId = new Map((payload.markets ?? []).map((snap) => [snap.symbol.toUpperCase(), snap]));
        if (!alive) return;
        setRows(
          MARKETS.map((market) => {
            const snapshot = byId.get(market.id) ?? null;
            return snapshot
              ? ({ ...market, snapshot } satisfies MarketRowData)
              : ({ ...market, snapshot: null, failed: true } satisfies MarketRowData);
          }),
        );
      } catch {
        if (!alive) return;
        setRows(MARKETS.map((market) => ({ ...market, snapshot: null, failed: true })));
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const tick = () => setClosesIn(formatCloseCountdown(nextFridayClose().getTime() - Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [enabled]);

  const showSkeleton = loading && rows.every((row) => !row.snapshot && !row.failed);

  return { rows, loading, closesIn, showSkeleton };
}

/** Full market table body — same skeleton/rows as the asset modal */
export function MarketPickerTable({
  rows,
  showSkeleton,
  closesIn,
  currentId,
  onPick,
  sheet,
  query = "",
  dropdownScroll,
}: {
  rows: MarketRowData[];
  showSkeleton: boolean;
  closesIn: string;
  currentId?: string;
  onPick: (row: MarketRowData) => void;
  sheet?: boolean;
  query?: string;
  /** Desktop asset dropdown: sticky header, scrollable rows */
  dropdownScroll?: boolean;
}) {
  const filtered = rows.filter((row) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return row.symbol.toLowerCase().includes(q) || row.name.toLowerCase().includes(q);
  });

  const body = showSkeleton ? (
    <MarketPickerSkeleton />
  ) : (
    filtered.map((row) => (
      <MarketPickerRow
        key={row.id}
        row={row}
        active={row.id === currentId}
        closesIn={closesIn}
        onPick={() => onPick(row)}
        sheet={sheet}
      />
    ))
  );

  return (
    <>
      <MarketPickerHeader sheet={sheet} />
      {dropdownScroll ? (
        <div className="market-picker-scroll max-h-[min(17.5rem,42vh)] bg-[#1a1a1e]">{body}</div>
      ) : (
        body
      )}
    </>
  );
}
