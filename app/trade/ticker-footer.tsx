"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatGwei } from "viem";
import { useGasPrice } from "wagmi";
import type { MarketSnapshot } from "../api/market/route";
import { ACTIVE_CHAIN_ID } from "../../lib/chains";
import { MARKETS } from "../../lib/markets";

type TickerRow = {
  symbol: string;
  mark: number;
  changePct: number;
};

function formatPrice(n: number) {
  if (!Number.isFinite(n)) return "—";
  if (n >= 1000) {
    return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
  if (n >= 100) return `$${n.toFixed(2)}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toPrecision(4)}`;
}

function formatPct(n: number) {
  if (!Number.isFinite(n)) return "—";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
}

function formatGas(gwei: number) {
  if (!Number.isFinite(gwei)) return "—";
  if (gwei >= 10) return gwei.toFixed(1);
  if (gwei >= 1) return gwei.toFixed(2);
  return gwei.toFixed(3);
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-3.5 w-3.5">
      <rect x="3.5" y="2.5" width="3" height="11" rx="0.5" fill="currentColor" />
      <rect x="9.5" y="2.5" width="3" height="11" rx="0.5" fill="currentColor" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-3.5 w-3.5">
      <path fill="currentColor" d="M5 2.8v10.4L13.2 8 5 2.8z" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5">
      <path
        fill="currentColor"
        d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117z"
      />
    </svg>
  );
}

function DiscordIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5">
      <path
        fill="currentColor"
        d="M20.317 4.37a19.8 19.8 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.6 12.6 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.7 19.7 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.292a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.8 19.8 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"
      />
    </svg>
  );
}

function TickerItem({ row }: { row: TickerRow }) {
  const up = row.changePct > 0;
  const flat = row.changePct === 0;
  return (
    <span className="inline-flex items-baseline gap-2 whitespace-nowrap text-[12px] tracking-[-0.01em]">
      <span className="font-semibold text-white">{row.symbol}</span>
      <span className="text-[#e8e8e8] tabular-nums">{formatPrice(row.mark)}</span>
      <span
        className={`tabular-nums ${
          flat ? "text-[#8b8b8b]" : up ? "text-[#3dd68c]" : "text-[#ff5c5c]"
        }`}
      >
        {formatPct(row.changePct)}
      </span>
    </span>
  );
}

function GaugeIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden className="h-3.5 w-3.5 shrink-0 text-white">
      <path
        d="M10 15.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M10 10.2 13.2 7.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="10" cy="10.2" r="1.1" fill="currentColor" />
    </svg>
  );
}

function GasStatus() {
  const { data: gasPrice } = useGasPrice({
    chainId: ACTIVE_CHAIN_ID,
    query: { refetchInterval: 15_000 },
  });
  const gwei = gasPrice != null ? Number(formatGwei(gasPrice)) : null;

  return (
    <div className="flex h-full min-w-0 flex-1 items-center gap-4 px-3 text-[12px] tracking-[-0.01em] sm:px-4">
      <div className="inline-flex items-center gap-1.5 text-white">
        <GaugeIcon />
        <span className="font-medium tabular-nums uppercase">
          {gwei != null ? `${formatGas(gwei)} GWEI` : "— GWEI"}
        </span>
      </div>
      <div className="inline-flex items-center gap-1.5">
        <span
          aria-hidden
          className="shrink-0 rounded-full"
          style={{
            width: 6,
            height: 6,
            background: "#3dd68c",
            boxShadow: "0 0 0 2px rgba(61, 214, 140, 0.22)",
          }}
        />
        <span className="font-semibold text-white">Live</span>
      </div>
    </div>
  );
}

export default function TickerFooter({
  showMarquee = true,
}: {
  /** When false, left side shows Robinhood gas instead of scrolling prices. */
  showMarquee?: boolean;
}) {
  const [rows, setRows] = useState<TickerRow[]>(() =>
    MARKETS.map((m) => ({ symbol: m.symbol, mark: NaN, changePct: NaN })),
  );
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!showMarquee) return;
    let cancelled = false;

    const load = async () => {
      const results = await Promise.all(
        MARKETS.map(async (market) => {
          try {
            const res = await fetch(`/api/market?symbol=${market.symbol}`, {
              cache: "no-store",
            });
            if (!res.ok) throw new Error("feed");
            const data = (await res.json()) as MarketSnapshot;
            return {
              symbol: market.symbol,
              mark: data.mark,
              changePct: data.changePct,
            } satisfies TickerRow;
          } catch {
            return {
              symbol: market.symbol,
              mark: NaN,
              changePct: NaN,
            } satisfies TickerRow;
          }
        }),
      );
      if (!cancelled) setRows(results);
    };

    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [showMarquee]);

  const loop = [...rows, ...rows];

  return (
    <footer className="relative z-30 shrink-0 border-t border-white/[0.08] bg-[#121212] pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-8 items-stretch">
        {showMarquee ? (
          <div className="relative min-w-0 flex-1 overflow-hidden mask-[linear-gradient(to_right,transparent,#000_2%,#000_98%,transparent)]">
            <div
              className={`footer-marquee flex w-max items-center gap-7 px-4 ${paused ? "footer-marquee-paused" : ""}`}
              aria-hidden
            >
              {loop.map((row, index) => (
                <TickerItem key={`${row.symbol}-${index}`} row={row} />
              ))}
            </div>
            <span className="sr-only">Live market prices</span>
          </div>
        ) : (
          <GasStatus />
        )}

        <div className="flex shrink-0 items-center gap-3 border-l border-white/[0.08] px-3 text-[12px] text-[#e8e8e8]">
          {showMarquee ? (
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              aria-label={paused ? "Resume ticker" : "Pause ticker"}
              className="inline-flex h-7 w-7 items-center justify-center text-[#cfcfcf] transition-colors hover:text-white"
            >
              {paused ? <PlayIcon /> : <PauseIcon />}
            </button>
          ) : null}
          <Link href="/whitepaper" className="text-[#e8e8e8] transition-colors hover:text-white">
            Docs
          </Link>
          <a
            href="https://x.com/EncryptedFi"
            aria-label="X"
            className="inline-flex text-[#cfcfcf] transition-colors hover:text-white"
          >
            <XIcon />
          </a>
          <a
            href="#discord"
            aria-label="Discord"
            className="inline-flex text-[#cfcfcf] transition-colors hover:text-white"
          >
            <DiscordIcon />
          </a>
        </div>
      </div>
    </footer>
  );
}
