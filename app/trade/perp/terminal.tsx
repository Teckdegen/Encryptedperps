"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  PERP_MARKETS,
  fetchCtxs,
  fmtPx,
  coinIcon,
  fmtUsd,
  getPerp,
  subscribeCtx,
  subscribeMids,
  type AssetCtx,
  type PerpMarket,
} from "../../../lib/hl";
import BookPanel from "./book";
import PerpChart from "./chart";
import { useAuth } from "../../../lib/auth";
import { fetchVenueTerms, type VenueTerms } from "../../../lib/venues";
import { AccountProvider, useAccount } from "./account";
import OrderForm from "./order-form";
import Positions from "./positions";
import History from "./history";
import { WalletModal } from "./wallet";
import { themeVars } from "./theme";

function useMarketData(market: PerpMarket) {
  const [ctxs, setCtxs] = useState<Record<string, AssetCtx>>({});
  const [mids, setMids] = useState<Record<string, number>>({});

  useEffect(() => {
    const ctrl = new AbortController();
    const load = () => fetchCtxs(ctrl.signal).then((c) => !ctrl.signal.aborted && setCtxs((p) => ({ ...p, ...c }))).catch(() => {});
    void load();
    const t = window.setInterval(load, 30_000);
    const offA = subscribeMids("", (m) => setMids((p) => ({ ...p, ...m })));
    const offB = subscribeMids("xyz", (m) => setMids((p) => ({ ...p, ...m })));
    return () => {
      ctrl.abort();
      window.clearInterval(t);
      offA();
      offB();
    };
  }, []);

  const szDecimals = ctxs[market.coin]?.szDecimals;
  useEffect(() => {
    if (szDecimals == null) return;
    return subscribeCtx(market.coin, szDecimals, (c) => setCtxs((p) => ({ ...p, [market.coin]: c })));
  }, [market.coin, szDecimals]);

  return { ctxs, mids };
}

function useVenueTerms() {
  const [terms, setTerms] = useState<Record<string, VenueTerms>>({});
  useEffect(() => {
    const ctrl = new AbortController();
    const load = () =>
      fetchVenueTerms(ctrl.signal)
        .then((rows) => !ctrl.signal.aborted && setTerms(Object.fromEntries(rows.map((r) => [r.marketId, r]))))
        .catch(() => {});
    void load();
    const t = window.setInterval(load, 30_000);
    return () => {
      ctrl.abort();
      window.clearInterval(t);
    };
  }, []);
  return terms;
}

export default function PerpTerminal({ symbol, preview = false }: { symbol: string; preview?: boolean }) {
  const [marketId, setMarketId] = useState(() => getPerp(symbol).id);
  const market = getPerp(marketId);
  const router = useRouter();
  const { ctxs, mids } = useMarketData(market);
  const ctx = ctxs[market.coin] ?? null;
  const szDecimals = ctx?.szDecimals ?? 4;
  const allTerms = useVenueTerms();
  const terms = allTerms[market.id] ?? null;

  useEffect(() => {
    if (preview) return;
    document.title = ctx ? `${fmtPx(ctx.markPx, szDecimals)} · ${market.label} · Encrypted Finance` : `${market.label} · Encrypted Finance`;
  }, [ctx, market.id, szDecimals, preview]);

  const pick = (id: string) => {
    setMarketId(id);
    if (!preview) router.replace(`/trade/${id}`, { scroll: false });
  };

  return (
    <AccountProvider>
    <div
      style={themeVars}
      className={`flex flex-col bg-[var(--bg)] text-[var(--paper)] ${preview ? "pointer-events-none h-full overflow-hidden rounded-2xl border border-white/10" : "min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0"}`}
    >
      <Header preview={preview} hypeUsd={mids.HYPE ?? null} />
      <div
        className={`flex min-h-0 flex-col ${preview ? "flex-1 flex-row" : "lg:h-[calc(100dvh-3.5rem-2.25rem)] lg:flex-row"}`}
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <MarketBar market={market} ctx={ctx} ctxs={ctxs} mids={mids} terms={allTerms} onPick={pick} />
          {preview ? (
            <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,7fr)_minmax(0,3fr)] gap-px bg-[var(--line)]">
              <Panel>
                <PerpChart market={market} szDecimals={szDecimals} />
              </Panel>
              <Panel>
                <BookPanel key={market.id} market={market} szDecimals={szDecimals} />
              </Panel>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col bg-[var(--line)] lg:flex-row">
              <Panel className="h-[480px] lg:h-auto lg:flex-1">
                <PerpChart market={market} szDecimals={szDecimals} />
              </Panel>
              <ResizableBook>
                <BookPanel key={market.id} market={market} szDecimals={szDecimals} />
              </ResizableBook>
            </div>
          )}
        </div>
        <aside
          className={`min-h-0 shrink-0 border-[var(--line)] bg-[var(--panel)] ${preview ? "w-[290px] overflow-hidden border-l" : "hidden lg:block lg:w-[248px] lg:overflow-y-auto lg:border-l"}`}
        >
          <OrderForm key={market.id} market={market} ctx={ctx} terms={terms} hypeUsd={mids.HYPE ?? null} preview={preview} />
        </aside>
      </div>
      {preview ? null : (
        <>
          <section className="hidden h-[230px] shrink-0 border-t border-[var(--line)] bg-[var(--panel)] lg:block">
            <BottomTabs mids={mids} terms={allTerms} />
          </section>
          <section className="h-[620px] shrink-0 border-t border-[var(--line)] bg-[var(--panel)] lg:hidden">
            <BottomTabs mobile market={market} szDecimals={szDecimals} mids={mids} terms={allTerms} />
          </section>
          <Ticker ctxs={ctxs} mids={mids} current={market.id} onPick={pick} />
          <MobileTrade market={market} ctx={ctx} terms={terms} hypeUsd={mids.HYPE ?? null} />
        </>
      )}
    </div>
    </AccountProvider>
  );
}

function Panel({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <section className={`min-h-0 min-w-0 overflow-hidden bg-[var(--panel)] ${className}`}>{children}</section>;
}

/* Order book with a drag handle on its left edge (desktop). Width is remembered per browser. */
const BOOK_W = { min: 220, max: 560, def: 330, key: "ef:bookWidth" };
function ResizableBook({ children }: { children: React.ReactNode }) {
  const [width, setWidth] = useState(BOOK_W.def);
  const [dragging, setDragging] = useState(false);

  // restore the saved width after mount (keeps server and client markup identical)
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      try {
        const saved = Number(window.localStorage.getItem(BOOK_W.key));
        if (saved >= BOOK_W.min && saved <= BOOK_W.max) setWidth(saved);
      } catch {}
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const save = (w: number) => {
    try {
      window.localStorage.setItem(BOOK_W.key, String(Math.round(w)));
    } catch {}
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX, startW = width;
    let last = startW;
    setDragging(true);
    const move = (ev: PointerEvent) => {
      // book sits on the right: dragging the handle left makes it wider
      last = Math.max(BOOK_W.min, Math.min(BOOK_W.max, startW - (ev.clientX - startX)));
      setWidth(last);
    };
    const up = () => {
      setDragging(false);
      save(last);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize order book"
        aria-valuemin={BOOK_W.min}
        aria-valuemax={BOOK_W.max}
        aria-valuenow={Math.round(width)}
        tabIndex={0}
        title="Drag to resize. Double-click to reset."
        onPointerDown={onPointerDown}
        onDoubleClick={() => (setWidth(BOOK_W.def), save(BOOK_W.def))}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          const w = Math.max(BOOK_W.min, Math.min(BOOK_W.max, width + (e.key === "ArrowLeft" ? 20 : -20)));
          setWidth(w);
          save(w);
        }}
        className={`group relative hidden w-[7px] shrink-0 cursor-col-resize items-center justify-center bg-[var(--bg)] outline-none transition-colors hover:bg-[var(--raised)] focus-visible:bg-[var(--raised)] lg:flex ${dragging ? "bg-[var(--raised)]" : ""}`}
      >
        <span className={`h-10 w-[3px] rounded-full transition-colors ${dragging ? "bg-[var(--paper)]" : "bg-white/15 group-hover:bg-[var(--mist)]"}`} aria-hidden />
      </div>
      <section className="hidden min-h-0 shrink-0 overflow-hidden bg-[var(--panel)] lg:block" style={{ width }}>
        {children}
      </section>
    </>
  );
}

function Header({ preview, hypeUsd }: { preview: boolean; hypeUsd: number | null }) {
  const { authenticated, address, login } = useAuth();
  const { balances } = useAccount();
  const [walletOpen, setWalletOpen] = useState(false);
  const total = balances && hypeUsd ? balances.elysium.gas * hypeUsd : balances ? 0 : null;
  return (
    <header className="flex h-14 shrink-0 items-center gap-6 border-b border-[var(--line)] px-4">
      <Link href="/" aria-label="Encrypted Finance home" className="shrink-0">
        <img src="/logo.png" alt="Encrypted Finance" className="h-8 w-8" />
      </Link>
      <nav className="hidden items-center gap-5 text-[13.5px] sm:flex" aria-label="App">
        <span className="text-[var(--paper)]">Trade</span>
      </nav>
      {authenticated ? (
        <button
          type="button"
          onClick={() => !preview && setWalletOpen(true)}
          className="ml-auto flex h-9 items-center gap-2.5 rounded-lg border border-[var(--line)] px-3 text-[13px] transition-colors hover:border-[var(--mist)]"
        >
          <span className="tabular-nums text-[var(--paper)]">{total == null ? "…" : `$${total.toFixed(2)}`}</span>
          <span className="text-[var(--mist)]">{address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "Wallet"}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => !preview && login()}
          className="ml-auto h-9 rounded-lg bg-[var(--paper)] px-4 text-[13px] font-semibold text-[#161616] transition-[filter] hover:brightness-95"
        >
          Log in
        </button>
      )}
      {walletOpen ? <WalletModal hypeUsd={hypeUsd} onClose={() => setWalletOpen(false)} /> : null}
    </header>
  );
}

function Badge({ market, size = 22 }: { market: PerpMarket; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (!failed)
    return (
      <img
        src={coinIcon(market.coin)}
        alt=""
        aria-hidden
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className="shrink-0 rounded-full object-contain"
        style={{ width: size, height: size }}
      />
    );
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: market.color, fontSize: size * 0.42 }}
      aria-hidden
    >
      {market.id.slice(0, 1)}
    </span>
  );
}

function useCountdown() {
  // null on the server and first client render so hydration matches
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const t = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
    };
  }, []);
  if (now == null) return "—";
  const left = 3_600_000 - (now % 3_600_000);
  const m = Math.floor(left / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function MarketBar({
  market,
  ctx,
  ctxs,
  mids,
  terms,
  onPick,
}: {
  terms: Record<string, VenueTerms>;
  market: PerpMarket;
  ctx: AssetCtx | null;
  ctxs: Record<string, AssetCtx>;
  mids: Record<string, number>;
  onPick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const countdown = useCountdown();
  const sz = ctx?.szDecimals ?? 4;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);

  const change = ctx ? ctx.markPx - ctx.prevDayPx : 0;
  const pct = ctx && ctx.prevDayPx ? (change / ctx.prevDayPx) * 100 : 0;
  const up = change >= 0;

  return (
    <div className="flex shrink-0 items-center gap-7 overflow-x-auto border-b border-[var(--line)] bg-[var(--bg)] px-4 py-3.5 [scrollbar-width:none]">
      <div ref={ref} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-[var(--raised)]"
        >
          <Badge key={market.id} market={market} size={30} />
          <span className="text-[20px] font-semibold tracking-[-0.02em]">{market.label}</span>
          <span className="rounded-md bg-[var(--raised)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--paper)]">{terms[market.id]?.maxLev ?? 1000}x</span>
          <svg viewBox="0 0 12 12" className="h-3 w-3 text-[var(--mist)]" aria-hidden>
            <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
        {open ? (
          <div className="fixed top-[8rem] left-4 z-50 w-[340px] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--raised)] shadow-2xl">
            <div className="grid grid-cols-[1fr_auto_auto] gap-3 border-b border-[var(--line)] px-3 py-2 text-[11px] text-[var(--dim)]">
              <span>Market</span>
              <span className="w-24 text-right">Price</span>
              <span className="w-16 text-right">24h</span>
            </div>
            {PERP_MARKETS.map((m) => {
              const c = ctxs[m.coin];
              const p = mids[m.coin] ?? c?.markPx;
              const ch = c && c.prevDayPx ? ((c.markPx - c.prevDayPx) / c.prevDayPx) * 100 : 0;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onPick(m.id);
                    setOpen(false);
                  }}
                  className={`grid w-full grid-cols-[1fr_auto_auto] items-center gap-3 px-3 py-2 text-left text-[13px] hover:bg-white/5 ${m.id === market.id ? "bg-white/5" : ""}`}
                >
                  <span className="flex items-center gap-2">
                    <Badge market={m} size={22} />
                    <span>{m.label}</span>
                  </span>
                  <span className="w-24 text-right tabular-nums">{fmtPx(p, c?.szDecimals)}</span>
                  <span className={`w-16 text-right tabular-nums ${ch >= 0 ? "text-[var(--long)]" : "text-[var(--short)]"}`}>
                    {ch >= 0 ? "+" : ""}
                    {ch.toFixed(2)}%
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
      <Stat label="Mark" value={fmtPx(ctx?.markPx, sz)} />
      <Stat
        label="24h Change"
        value={ctx ? `${up ? "+" : ""}${fmtPx(change, sz)} / ${up ? "+" : ""}${pct.toFixed(2)}%` : "—"}
        tone={ctx ? (up ? "long" : "short") : undefined}
      />
      <Stat label="24h Volume" value={ctx ? fmtUsd(ctx.dayNtlVlm, true) : "—"} />
      <Stat label="Open Interest" value={ctx ? fmtUsd(ctx.openInterest * ctx.markPx, true) : "—"} />
      <Stat label="Oracle" value={fmtPx(ctx?.oraclePx, sz)} />
      <Stat
        label="Funding / 1h"
        value={ctx ? `${(ctx.funding * 100).toFixed(4)}%` : "—"}
        tone={ctx ? (ctx.funding >= 0 ? "long" : "short") : undefined}
      />
      <Stat label="Next funding" value={countdown} />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "long" | "short" }) {
  return (
    <div className="shrink-0">
      <p className="text-[12px] text-[var(--mist)]">{label}</p>
      <p
        className={`mt-1 text-[14.5px] tabular-nums ${tone === "long" ? "text-[var(--long)]" : tone === "short" ? "text-[var(--short)]" : "text-[var(--paper)]"}`}
      >
        {value}
      </p>
    </div>
  );
}

const TABS = ["Positions", "History"] as const;
const BOOK_TABS = ["Order Book", "Recent Trades"] as const;
type BottomTab = (typeof TABS)[number] | (typeof BOOK_TABS)[number];

function BottomTabs({
  mobile = false,
  market,
  szDecimals = 4,
  mids,
  terms,
}: {
  mobile?: boolean;
  market?: PerpMarket;
  szDecimals?: number;
  mids: Record<string, number>;
  terms: Record<string, VenueTerms>;
}) {
  const tabs: readonly BottomTab[] = mobile ? [...TABS, ...BOOK_TABS] : TABS;
  const [tab, setTab] = useState<BottomTab>("Positions");
  const { positions, pending } = useAccount();
  const open = positions.length + pending.length;
  const bookView = tab === "Order Book" ? "book" : tab === "Recent Trades" ? "trades" : null;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--line)] px-2 text-[12.5px] [scrollbar-width:none]">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`relative h-full shrink-0 px-2.5 transition-colors ${tab === t ? "text-[var(--paper)]" : "text-[var(--mist)] hover:text-[var(--paper)]"}`}
          >
            {t}
            {t === "Positions" && open ? <span className="ml-1 text-[var(--dim)]">({open})</span> : null}
            {tab === t ? <span className="absolute inset-x-2 bottom-0 h-px bg-[var(--stone)]" /> : null}
          </button>
        ))}
      </div>
      {bookView && market ? (
        <div className="min-h-0 flex-1">
          <BookPanel key={market.id} market={market} szDecimals={szDecimals} fixedTab={bookView} />
        </div>
      ) : (
      <div className="min-h-0 flex-1 overflow-auto">
        {tab === "History" ? <History /> : <Positions mids={mids} terms={terms} />}
      </div>
      )}
    </div>
  );
}

function Ticker({
  ctxs,
  mids,
  current,
  onPick,
}: {
  ctxs: Record<string, AssetCtx>;
  mids: Record<string, number>;
  current: string;
  onPick: (id: string) => void;
}) {
  return (
    <footer className="sticky bottom-0 z-30 hidden h-9 lg:flex shrink-0 items-center gap-4 border-t border-[var(--line)] bg-[var(--panel)] px-4 text-[12px]">
      <span className="flex shrink-0 items-center gap-1.5 text-[var(--long)]">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--long)]" aria-hidden />
        Live
      </span>
      <div className="flex min-w-0 flex-1 gap-5 overflow-x-auto [scrollbar-width:none]">
        {PERP_MARKETS.map((m) => {
          const c = ctxs[m.coin];
          const p = mids[m.coin] ?? c?.markPx;
          const ch = c && c.prevDayPx ? ((c.markPx - c.prevDayPx) / c.prevDayPx) * 100 : 0;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onPick(m.id)}
              className={`shrink-0 tabular-nums ${m.id === current ? "text-[var(--paper)]" : "text-[var(--mist)] hover:text-[var(--paper)]"}`}
            >
              <span className="font-medium">{m.label}</span> {fmtPx(p, c?.szDecimals)}{" "}
              <span className={ch >= 0 ? "text-[var(--long)]" : "text-[var(--short)]"}>
                {ch >= 0 ? "+" : ""}
                {ch.toFixed(2)}%
              </span>
            </button>
          );
        })}
      </div>
      <a
        href="https://x.com/EncryptedFi"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="X"
        className="shrink-0 text-[var(--mist)] hover:text-[var(--paper)]"
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden>
          <path fill="currentColor" d="M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.8-6.3L6.4 22H3.3l7.3-8.3L1 2h6.3l4.4 5.8L18.9 2Zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20Z" />
        </svg>
      </a>
    </footer>
  );
}

/** Phones: Buy / Sell bar pinned to the bottom; either button opens the order form as a sheet. */
function MobileTrade({ market, ctx, terms, hypeUsd }: { market: PerpMarket; ctx: AssetCtx | null; terms: VenueTerms | null; hypeUsd: number | null }) {
  const [side, setSide] = useState<"long" | "short" | null>(null);

  useEffect(() => {
    if (!side) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSide(null);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [side]);

  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 gap-2 border-t border-[var(--line)] bg-[var(--bg)]/95 px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        <button
          type="button"
          onClick={() => setSide("long")}
          className="h-12 rounded-xl bg-[var(--long)] text-[15px] font-semibold text-[#0f0f0f]"
        >
          Buy / Long
        </button>
        <button
          type="button"
          onClick={() => setSide("short")}
          className="h-12 rounded-xl bg-[var(--short)] text-[15px] font-semibold text-[#0f0f0f]"
        >
          Sell / Short
        </button>
      </div>
      {side
        ? createPortal(
            <div style={themeVars} className="lg:hidden">
              <div className="fixed inset-0 z-[90] bg-black/60" aria-hidden onClick={() => setSide(null)} />
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Trade ${market.label}`}
                className="fixed inset-x-0 bottom-0 z-[91] flex max-h-[88dvh] animate-[sheet-up_0.25s_ease-out] flex-col overflow-hidden rounded-t-2xl border-t border-[var(--line)] bg-[var(--panel)] text-[var(--paper)] shadow-[0_-16px_48px_rgba(0,0,0,0.6)]"
              >
                <div className="flex shrink-0 items-center justify-between px-4 pt-3">
                  <span className="mx-auto h-1 w-10 rounded-full bg-white/15" aria-hidden />
                </div>
                <div className="flex shrink-0 items-center justify-between px-4 pt-2">
                  <p className="text-[15px] font-medium">
                    {market.label} <span className="text-[var(--mist)]">{fmtPx(ctx?.markPx, ctx?.szDecimals)}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setSide(null)}
                    aria-label="Close"
                    className="grid h-8 w-8 place-items-center rounded-lg text-[var(--mist)] hover:bg-white/5"
                  >
                    <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden>
                      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" />
                    </svg>
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
                  <OrderForm key={`${market.id}-${side}`} market={market} ctx={ctx} terms={terms} hypeUsd={hypeUsd} initialSide={side} />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
