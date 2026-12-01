"use client";

import { type RefObject, useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  MARKET_TABLE_MIN,
  MarketPickerTable,
  useMarketPickerRows,
  type MarketRowData,
} from "./market-picker";

export default function AssetModal({
  open,
  currentId,
  onClose,
  anchorRef,
}: {
  open: boolean;
  currentId: string;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
}) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 420 });
  const [query, setQuery] = useState("");
  const { rows, closesIn, showSkeleton } = useMarketPickerRows(open);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    if (!open || isMobile) return;
    const place = () => {
      const el = anchorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const width = Math.min(460, Math.max(380, window.innerWidth - 24));
      let left = rect.left;
      if (left + width > window.innerWidth - 12) left = window.innerWidth - width - 12;
      if (left < 12) left = 12;
      setPos({ top: rect.bottom + 22, left, width });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchorRef, isMobile]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  if (!open || !mounted) return null;

  const pick = (row: MarketRowData) => {
    onClose();
    if (row.id !== currentId) router.push(`/trade/${row.id}`);
  };

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[95] bg-black/55 backdrop-blur-[1px]"
        aria-hidden
        onClick={onClose}
        onWheel={(event) => event.preventDefault()}
        onTouchMove={(event) => event.preventDefault()}
      />

      {isMobile ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Select market"
          className="fixed inset-x-0 bottom-0 z-[96] flex max-h-[72dvh] animate-[sheet-up_0.28s_ease-out] flex-col overflow-hidden rounded-t-2xl border border-white/15 bg-[#121212] shadow-[0_-16px_48px_rgba(0,0,0,0.7)]"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex shrink-0 items-center border-b border-white/[0.08] px-4 py-3">
            <p className="w-full text-[15px] font-medium text-white">Markets</p>
          </div>

          <div className="shrink-0 px-4 pt-3 pb-2">
            <label className="flex h-12 items-center gap-2.5 rounded-2xl bg-[#0a0a0a] px-3.5">
              <svg className="h-4 w-4 shrink-0 text-[#8b8b8b]" viewBox="0 0 16 16" fill="none" aria-hidden>
                <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search markets"
                className="h-full w-full bg-transparent text-[15px] text-white outline-none placeholder:text-[#8b8b8b]"
                aria-label="Search markets"
              />
            </label>
          </div>

          <div className="trade-sheet-scroll min-h-0 flex-1 overflow-x-auto pb-[env(safe-area-inset-bottom)]">
            <div className={`${MARKET_TABLE_MIN} bg-[#121212]`}>
              <MarketPickerTable
                rows={rows}
                showSkeleton={showSkeleton}
                closesIn={closesIn}
                currentId={currentId}
                onPick={pick}
                sheet
                query={query}
              />
            </div>
          </div>
        </div>
      ) : (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Select market"
          style={{ top: pos.top, left: pos.left, width: pos.width }}
          className="fixed z-[96] overflow-hidden rounded-md border border-white/15 bg-[#1a1a1e] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_1px_0_rgba(0,0,0,0.9),0_12px_24px_rgba(0,0,0,0.55),0_28px_64px_rgba(0,0,0,0.75)] ring-1 ring-black/60"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-center gap-2 border-b border-white/[0.1] bg-[#16161a] px-3 py-2.5">
            <svg className="h-3.5 w-3.5 shrink-0 text-[#8b8b8b]" viewBox="0 0 16 16" fill="none" aria-hidden>
              <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search"
              className="h-7 w-full bg-transparent text-[13px] text-white outline-none placeholder:text-[#8b8b8b]"
            />
            <kbd className="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 text-[10px] text-[#a0a0a0] shadow-[inset_0_-1px_0_rgba(255,255,255,0.06)]">
              Esc
            </kbd>
          </div>
          <MarketPickerTable
            rows={rows}
            showSkeleton={showSkeleton}
            closesIn={closesIn}
            currentId={currentId}
            onPick={pick}
            query={query}
            dropdownScroll
          />
        </div>
      )}
    </>,
    document.body,
  );
}
