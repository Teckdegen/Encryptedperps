"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import type { MarketSnapshot } from "../api/market/route";
import type { Market } from "../../lib/markets";
import { formatCloseCountdown, nextFridayClose } from "../../lib/session";
import AssetModal from "./asset-modal";

function price(value: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function Stat({
  label,
  tip,
  children,
  valueClassName = "text-white",
}: {
  label: string;
  tip: string;
  children: ReactNode;
  valueClassName?: string;
}) {
  return (
    <div className="shrink-0">
      <div className="group relative inline-flex">
        <button
          type="button"
          className="cursor-help border-b border-dotted border-[#8b8b8b] text-[11px] leading-none text-[#8b8b8b] outline-none"
        >
          {label}
        </button>
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-[calc(100%+10px)] left-1/2 z-50 w-max max-w-[16rem] -translate-x-1/2 rounded-md bg-[#1e1e22] px-3 py-2.5 text-left text-[12px] leading-[1.45] text-white opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-opacity duration-100 group-hover:opacity-100 group-focus-within:opacity-100"
        >
          {tip}
          <span
            aria-hidden
            className="absolute top-full left-1/2 -translate-x-1/2 border-x-[6px] border-t-[6px] border-x-transparent border-t-[#1e1e22]"
          />
        </span>
      </div>
      <p className={`mt-0.5 text-[12px] leading-none tabular-nums ${valueClassName}`}>{children}</p>
    </div>
  );
}

export default function MarketBar({
  market,
  snapshot,
  error,
}: {
  market: Market;
  snapshot: MarketSnapshot | null;
  error: string;
}) {
  const up = (snapshot?.change ?? 0) >= 0;
  const changeColor = up ? "text-[#30d158]" : "text-[#ff6b6b]";
  const wordmark = market.markKind === "wordmark";
  const selectorRef = useRef<HTMLButtonElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Start empty so SSR and first client paint match; fill after mount.
  const [closesIn, setClosesIn] = useState("—");

  useEffect(() => {
    const tick = () => setClosesIn(formatCloseCountdown(nextFridayClose().getTime() - Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="flex items-center gap-3 px-2.5 py-1.5 sm:gap-5 sm:px-3">
      <button
        ref={selectorRef}
        type="button"
        onClick={() => setPickerOpen((open) => !open)}
        className="inline-flex shrink-0 items-center gap-1.5"
        aria-haspopup="dialog"
        aria-expanded={pickerOpen}
      >
        <img
          src={market.mark}
          alt={market.name}
          className={`shrink-0 object-contain object-left ${
            wordmark ? "h-3.5 w-auto max-w-[5.5rem]" : "h-5 w-5"
          } ${market.markInvert ? "invert" : ""}`}
        />
        <span className="text-[13px] font-medium tracking-[-0.02em] text-white">{market.symbol}</span>
        <svg className="h-2.5 w-2.5 text-[#8b8b8b]" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
          <path d="M2.2 4.2 6 8l3.8-3.8-.9-.9L6 6.2 3.1 3.3l-.9.9Z" />
        </svg>
      </button>

      <AssetModal
        open={pickerOpen}
        currentId={market.id}
        onClose={() => setPickerOpen(false)}
        anchorRef={selectorRef}
      />

      <div className="no-scrollbar min-w-0 flex-1 overflow-x-auto">
        <div className="flex w-max items-center gap-x-4 sm:gap-x-5">
          <Stat label="Mark" tip="Live underlying price.">
            {snapshot ? price(snapshot.mark) : error ? "—" : "…"}
          </Stat>
          <Stat
            label="24h Change"
            tip="Move versus the previous close."
            valueClassName={snapshot ? changeColor : "text-white"}
          >
            {snapshot ? (
              <>
                {up ? "+" : "−"}
                {price(Math.abs(snapshot.change))} / {Math.abs(snapshot.changePct).toFixed(2)}%
              </>
            ) : (
              "—"
            )}
          </Stat>
          <Stat
            label="Opening price"
            tip="Whole-dollar the market was opened around onchain — the band center at create time."
          >
            {snapshot?.weekOpen != null ? price(snapshot.weekOpen) : "—"}
          </Stat>
          <Stat
            label="Band"
            tip="Whole-dollar ranges on this market. After Friday 4:00 ET, Chainlink’s close (rounded down) picks the winning dollar."
          >
            {snapshot ? `$${snapshot.bandLow}–$${snapshot.bandHigh}` : "—"}
          </Stat>
          <Stat
            label="Closes"
            tip="Time left until Friday 4:00 ET — trading ends, then Chainlink settles."
          >
            {closesIn}
          </Stat>
        </div>
      </div>
    </div>
  );
}
