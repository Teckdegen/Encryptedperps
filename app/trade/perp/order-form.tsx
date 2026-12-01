"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { callApi, streamApi, useAuth } from "../../../lib/auth";
import { fmtPx, fmtSz, fmtUsd, pxDecimals, type AssetCtx, type PerpMarket } from "../../../lib/hl";
import { liqThresholdP, type VenueTerms } from "../../../lib/venues";
import { useAccount } from "./account";
import { FlowModal } from "./wallet";

type Side = "long" | "short";
type Kind = "market" | "limit";
type Pay = "HYPE" | "USDC";
type Quote = { payAmount: number; payAsset: Pay; payUsd: number; feeUsd: number };

const PRESETS = [10, 25, 50, 100, 500, 1000];

export default function OrderForm({
  market,
  ctx,
  terms,
  hypeUsd = null,
  preview = false,
  initialSide = "long",
}: {
  market: PerpMarket;
  ctx: AssetCtx | null;
  terms: VenueTerms | null;
  hypeUsd?: number | null;
  preview?: boolean;
  initialSide?: Side;
}) {
  const { authenticated: isConnected, login, accessToken, tradingEnabled, enableTrading } = useAuth();
  const { balances, positions, refresh } = useAccount();
  const [side, setSide] = useState<Side>(initialSide);
  const [kind, setKind] = useState<Kind>("market");
  const [levPick, setLev] = useState(100);
  const [levOpen, setLevOpen] = useState(false);
  const [price, setPrice] = useState("");
  const [amount, setAmount] = useState("");
  const [inUsd, setInUsd] = useState(true);
  const [pay, setPay] = useState<Pay>("HYPE");
  const [tpsl, setTpsl] = useState(false);
  const [tp, setTp] = useState("");
  const [sl, setSl] = useState("");
  const [quote, setQuote] = useState<{ key: string; q: Quote | null; err: string | null } | null>(null);
  const [flow, setFlow] = useState<{ stage: string; error: string | null } | null>(null);

  const base = market.label.split("/")[0];
  const szDec = ctx?.szDecimals ?? 4;
  const mark = ctx?.markPx ?? 0;
  const mid = ctx?.midPx ?? mark;

  const entry = kind === "limit" && Number(price) > 0 ? Number(price) : mark;
  const amt = Number(amount) || 0;
  const notional = inUsd ? amt : amt * entry;
  const coinSize = entry ? notional / entry : 0;
  const minLev = terms?.minLev ?? 1;
  const maxLev = terms?.maxLev ?? 1000;
  const lev = Math.min(maxLev, Math.max(minLev, levPick));
  const margin = notional / lev;
  const thr = terms ? liqThresholdP(terms, lev) : 80;
  const move = thr / 100 / lev;
  const liq = entry && notional ? (side === "long" ? entry * (1 - move) : entry * (1 + move)) : 0;
  const openFeeP = terms?.openFeeP ?? 0;
  const closeFeeP = terms?.closeFeeP ?? 0;
  const fee = (notional * openFeeP) / 100;
  const belowMin = terms?.minPositionUsd != null && notional > 0 && notional < terms.minPositionUsd;

  const hype = balances?.elysium.gas ?? 0;
  const usdc = balances?.elysium.usdc ?? 0;
  const spendableUsd = pay === "HYPE" ? Math.max(0, hype - 0.003) * (hypeUsd ?? 0) : usdc;
  const marginUsed = positions.reduce((t, p) => t + p.margin, 0);

  // live quote: what this order takes from the Elysium balance
  const quoteKey = `${market.id}:${margin.toFixed(4)}:${pay}`;
  useEffect(() => {
    if (!isConnected || preview || !(margin > 0)) return;
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const q = await callApi<Quote>(await accessToken(), "/api/trade/quote", { market: market.id, marginUsd: margin, payAsset: pay });
        if (!cancelled) setQuote({ key: quoteKey, q, err: null });
      } catch (e) {
        if (!cancelled) setQuote({ key: quoteKey, q: null, err: (e as Error).message });
      }
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [quoteKey, isConnected, preview, margin, market.id, pay, accessToken]);
  const live = quote?.key === quoteKey ? quote : null;

  const sideColor = side === "long" ? "var(--long)" : "var(--short)";
  const clean = (v: string) => v.replace(/[^0-9.]/g, "");
  const flipUnit = () => {
    if (amt && entry) setAmount(inUsd ? (amt / entry).toFixed(szDec) : (amt * entry).toFixed(2));
    setInUsd((v) => !v);
  };

  async function submit() {
    if (preview) return;
    setFlow({ stage: "preparing", error: null });
    try {
      if (!tradingEnabled) await enableTrading();
      await streamApi(
        await accessToken(),
        "/api/trade/open",
        {
          market: market.id,
          side,
          marginUsd: margin,
          leverage: lev,
          payAsset: pay,
          takeProfit: tpsl && Number(tp) > 0 ? Number(tp) : undefined,
          stopLoss: tpsl && Number(sl) > 0 ? Number(sl) : undefined,
        },
        (l) => l.stage !== "error" && setFlow({ stage: l.stage, error: null }),
      );
      setFlow({ stage: "done", error: null });
      setAmount("");
      refresh();
      window.setTimeout(refresh, 6000);
    } catch (e) {
      setFlow((f) => ({ stage: f?.stage ?? "preparing", error: (e as Error).message }));
      refresh();
    }
  }

  const payLabel = live?.q
    ? live.q.payAmount === 0
      ? "Uses collateral already in your account"
      : `${live.q.payAmount.toLocaleString("en-US", { maximumFractionDigits: pay === "HYPE" ? 4 : 2 })} ${pay} (${fmtUsd(live.q.payUsd)})`
    : live?.err ?? null;
  const cantAfford = Boolean(live?.q && live.q.payAmount > 0 && live.q.payUsd > spendableUsd + 0.01);

  let cta: { label: string; disabled: boolean; onClick?: () => void; style: "paper" | "side" | "muted" };
  if (!isConnected) cta = { label: "Log in to trade", disabled: false, onClick: () => !preview && login(), style: "paper" };
  else if (terms && !terms.open) cta = { label: "Market closed", disabled: true, style: "muted" };
  else if (!amt) cta = { label: "Enter an amount", disabled: true, style: "muted" };
  else if (kind === "limit") cta = { label: "Limit orders coming soon", disabled: true, style: "muted" };
  else if (belowMin) cta = { label: `Min order ${fmtUsd(terms!.minPositionUsd!)}`, disabled: true, style: "muted" };
  else if (cantAfford) cta = { label: `Not enough ${pay}`, disabled: true, style: "muted" };
  else if (!mark || !live?.q) cta = { label: live?.err ? "Unavailable right now" : "Getting price…", disabled: true, style: "muted" };
  else cta = { label: `${side === "long" ? "Buy / Long" : "Sell / Short"} ${market.label}`, disabled: false, onClick: () => void submit(), style: "side" };

  return (
    <div className="flex flex-col text-[13px]">
      <div className="space-y-3 p-3">
        <div className="flex gap-2">
          <span className="grid h-10 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-[var(--raised)]/50 px-3 text-[13px] text-[var(--paper)]">Isolated</span>
          <button
            type="button"
            onClick={() => setLevOpen(true)}
            className="flex h-10 flex-1 items-center justify-between rounded-lg border border-[var(--line)] px-3 transition-colors hover:border-[var(--mist)]"
          >
            <span className="text-[var(--mist)]">Leverage</span>
            <span className="flex items-center gap-2 font-medium text-[var(--paper)]">
              {lev}x
              <Chevron />
            </span>
          </button>
        </div>

        <div className="flex border-b border-[var(--line)]">
          {(["market", "limit"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`relative h-9 flex-1 text-[13px] capitalize transition-colors ${kind === k ? "text-[var(--paper)]" : "text-[var(--mist)] hover:text-[var(--paper)]"}`}
            >
              {k}
              {kind === k ? <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[var(--paper)]" /> : null}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--raised)]/60 p-1">
          {(["long", "short"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSide(s)}
              className={`h-9 rounded-lg text-[13.5px] font-medium transition-colors ${side === s ? "text-[#0f0f0f]" : "text-[var(--mist)] hover:text-[var(--paper)]"}`}
              style={side === s ? { background: s === "long" ? "var(--long)" : "var(--short)" } : undefined}
            >
              {s === "long" ? "Buy / Long" : "Sell / Short"}
            </button>
          ))}
        </div>

        {kind === "limit" ? (
          <div className="rounded-lg border border-[var(--line)] px-3 py-2.5 focus-within:border-[var(--mist)]">
            <div className="flex items-center justify-between text-[12.5px] text-[var(--mist)]">
              <span>Limit price</span>
              <button type="button" onClick={() => setPrice(mid.toFixed(pxDecimals(mid || 1, szDec)))} className="rounded-md bg-[var(--raised)] px-2 py-0.5 font-medium text-[var(--paper)]">
                Mid
              </button>
            </div>
            <input
              inputMode="decimal"
              placeholder={fmtPx(mid, szDec)}
              value={price}
              onChange={(e) => setPrice(clean(e.target.value))}
              className="mt-1.5 w-full bg-transparent text-[17px] text-[var(--paper)] outline-none placeholder:text-[var(--dim)]"
              aria-label="Limit price"
            />
          </div>
        ) : null}

        <div className="rounded-lg border border-[var(--line)] px-3 py-2.5 focus-within:border-[var(--mist)]">
          <div className="flex items-center justify-between text-[12.5px] text-[var(--mist)]">
            <span>Size</span>
            <button type="button" onClick={flipUnit} className="rounded-md bg-[var(--raised)] px-2 py-0.5 font-medium text-[var(--paper)]" title="Switch unit">
              {inUsd ? "USD" : base} ⇄
            </button>
          </div>
          <input
            inputMode="decimal"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(clean(e.target.value))}
            className="mt-1.5 w-full bg-transparent text-[17px] text-[var(--paper)] outline-none placeholder:text-[var(--mist)]"
            aria-label="Position size"
          />
          <p className="mt-1 text-[12.5px] text-[var(--mist)]">≈ {inUsd ? `${fmtSz(coinSize, szDec)} ${base}` : fmtUsd(notional)}</p>
        </div>

        <div className="rounded-lg border border-[var(--line)] p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] text-[var(--mist)]">Pay with</span>
            <div className="flex gap-1 rounded-md bg-[var(--raised)]/60 p-0.5">
              {(["HYPE", "USDC"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPay(p)}
                  className={`flex items-center gap-1.5 rounded px-2 py-1 text-[12px] font-medium ${pay === p ? "bg-[var(--panel)] text-[var(--paper)]" : "text-[var(--mist)]"}`}
                >
                  <img src={p === "HYPE" ? "https://app.hyperliquid.xyz/coins/HYPE.svg" : "https://app.hyperliquid.xyz/coins/USDC.svg"} alt="" aria-hidden className="h-3.5 w-3.5 rounded-full" />
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-[12.5px]">
            <span className="shrink-0 text-[var(--mist)]">You pay</span>
            <span className="truncate text-right tabular-nums text-[var(--paper)]">{margin > 0 && isConnected ? payLabel ?? "…" : "—"}</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[12px]">
            <span className="text-[var(--dim)]">Balance</span>
            <span className="tabular-nums text-[var(--dim)]">
              {isConnected && balances ? (pay === "HYPE" ? `${hype.toLocaleString("en-US", { maximumFractionDigits: 4 })} HYPE` : `${usdc.toFixed(2)} USDC`) : "—"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {[25, 50, 75, 100].map((p) => (
            <button
              key={p}
              type="button"
              disabled={!spendableUsd}
              onClick={() => {
                // leave ~3% for conversion costs
                const usd = spendableUsd * 0.97 * lev * (p / 100);
                setAmount(inUsd ? usd.toFixed(2) : entry ? (usd / entry).toFixed(szDec) : "");
              }}
              className="h-8 rounded-md bg-[var(--raised)]/70 text-[12px] text-[var(--mist)] transition-colors enabled:hover:text-[var(--paper)] disabled:cursor-not-allowed"
            >
              {p}%
            </button>
          ))}
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 text-[var(--mist)] hover:text-[var(--paper)]">
          <input type="checkbox" checked={tpsl} onChange={(e) => setTpsl(e.target.checked)} className="h-4 w-4 accent-[var(--stone)]" />
          Take profit / Stop loss
        </label>

        {tpsl ? (
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: "Take profit", value: tp, set: setTp },
              { label: "Stop loss", value: sl, set: setSl },
            ].map((f) => (
              <label key={f.label} className="rounded-xl border border-[var(--line)] px-3 py-2 focus-within:border-[var(--mist)]">
                <span className="text-[12px] text-[var(--mist)]">{f.label}</span>
                <input
                  inputMode="decimal"
                  placeholder="Price"
                  value={f.value}
                  onChange={(e) => f.set(clean(e.target.value))}
                  className="mt-0.5 w-full bg-transparent text-[15px] text-[var(--paper)] outline-none placeholder:text-[var(--dim)]"
                />
              </label>
            ))}
          </div>
        ) : null}

        <button
          type="button"
          disabled={cta.disabled}
          onClick={cta.onClick}
          className={`h-11 w-full rounded-lg text-[14px] font-semibold transition-[filter] ${
            cta.style === "paper" ? "bg-[var(--paper)] text-[#161616] hover:brightness-95" : cta.style === "muted" ? "cursor-not-allowed" : "text-[#0f0f0f] hover:brightness-105"
          }`}
          style={
            cta.style === "muted"
              ? { background: side === "long" ? "rgba(62,207,142,0.16)" : "rgba(240,97,109,0.16)", color: sideColor }
              : cta.style === "side"
                ? { background: sideColor }
                : undefined
          }
        >
          {cta.label}
        </button>

        <div className="space-y-2">
          <Line label="Order value" value={fmtUsd(notional)} />
          <Line label="Margin" value={fmtUsd(margin)} />
          <Line label="Est. liquidation" value={liq ? fmtPx(liq, szDec) : "—"} />
          <Line label={`Open fee (${openFeeP.toFixed(3)}%)`} value={fmtUsd(fee)} />
          <Line label="Close fee" value={`${closeFeeP.toFixed(3)}%`} />
          {terms?.minPositionUsd != null ? <Line label="Min order" value={fmtUsd(terms.minPositionUsd)} /> : null}
          <Line label="Max leverage" value={`${maxLev}x`} />
        </div>
      </div>

      <div className="space-y-2 border-t border-[var(--line)] p-3">
        <p className="text-[14px] font-medium text-[var(--paper)]">Account</p>
        <Line label="HYPE" value={isConnected && balances ? `${hype.toLocaleString("en-US", { maximumFractionDigits: 4 })}${hypeUsd ? ` (${fmtUsd(hype * hypeUsd)})` : ""}` : "—"} />
        <Line label="USDC" value={isConnected && balances ? fmtUsd(usdc) : "—"} />
        <Line label="Margin in positions" value={isConnected ? fmtUsd(marginUsed) : "—"} />
        <p className="pt-1 text-[12px] leading-[1.5] text-[var(--dim)]">Chart and prices from Hyperliquid. Orders fill at the oracle price within 1% slippage.</p>
      </div>

      {flow ? <FlowModal title={`${side === "long" ? "Long" : "Short"} ${market.label} · ${lev}x`} stage={flow.stage} error={flow.error} onClose={() => setFlow(null)} /> : null}

      {levOpen ? (
        <LeverageModal
          market={market}
          value={lev}
          min={minLev}
          max={maxLev}
          liqAt={(l) => (terms ? liqThresholdP(terms, l) : 80)}
          onClose={() => setLevOpen(false)}
          onConfirm={(v) => {
            setLev(v);
            setLevOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function LeverageModal({
  market,
  value,
  min,
  max,
  liqAt,
  onClose,
  onConfirm,
}: {
  market: PerpMarket;
  value: number;
  min: number;
  max: number;
  liqAt: (lev: number) => number;
  onClose: () => void;
  onConfirm: (v: number) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [text, setText] = useState(String(value));
  const stops = [min, 10, 50, 100, 250, 500, max].filter((v, i, a) => v >= min && v <= max && a.indexOf(v) === i);
  const toSlider = (lev: number) => {
    for (let i = 0; i < stops.length - 1; i++) if (lev <= stops[i + 1]) return i + (lev - stops[i]) / (stops[i + 1] - stops[i]);
    return stops.length - 1;
  };
  const fromSlider = (v: number) => {
    const i = Math.min(stops.length - 2, Math.floor(v));
    return stops[i] + (v - i) * (stops[i + 1] - stops[i]);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const set = (v: number) => {
    const n = Math.max(min, Math.min(max, Math.round(v)));
    setDraft(n);
    setText(String(n));
  };
  const risk = draft >= 500 ? "Extreme" : draft >= 100 ? "Very high" : draft >= 25 ? "High" : "Moderate";
  const thr = liqAt(draft);
  const moveP = (thr / draft).toFixed(draft >= 100 ? 3 : 2);

  return createPortal(
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/60 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Adjust leverage" onMouseDown={(e) => e.stopPropagation()} className="w-full max-w-[420px] rounded-2xl border border-white/10 bg-[#1d1d1d] p-5 text-[#f5f2ee] shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[18px] font-medium">Adjust leverage</p>
            <p className="mt-0.5 text-[13px] text-[#b8b2ac]">
              {market.label} · {min}x to {max}x
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 grid h-8 w-8 place-items-center rounded-lg text-[#b8b2ac] hover:bg-white/5 hover:text-[#f5f2ee]">
            <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden>
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </button>
        </div>

        <div className="mt-5 flex items-center rounded-xl border border-white/10 px-4 focus-within:border-[#b8b2ac]">
          <button type="button" onClick={() => set(draft - 1)} className="h-12 w-8 text-[20px] text-[#b8b2ac] hover:text-[#f5f2ee]" aria-label="Decrease">
            −
          </button>
          <input
            inputMode="numeric"
            value={text}
            onChange={(e) => {
              const t = e.target.value.replace(/[^0-9]/g, "");
              setText(t);
              if (t && Number(t) >= min) set(Number(t));
            }}
            onBlur={() => setText(String(draft))}
            className="h-12 min-w-0 flex-1 bg-transparent pl-6 text-right text-[24px] font-medium outline-none"
            aria-label="Leverage"
          />
          <span className="mr-auto flex-1 pl-0.5 text-[20px] text-[#b8b2ac]">x</span>
          <button type="button" onClick={() => set(draft + 1)} className="h-12 w-8 text-[20px] text-[#b8b2ac] hover:text-[#f5f2ee]" aria-label="Increase">
            +
          </button>
        </div>

        <input type="range" min={0} max={stops.length - 1} step={0.005} value={toSlider(draft)} onChange={(e) => set(fromSlider(Number(e.target.value)))} className="mt-5 w-full accent-[#f5f2ee]" aria-label="Leverage slider" />
        <div className="mt-1 flex justify-between text-[11.5px] text-[#7d7771]">
          {stops.map((s) => (
            <span key={s}>{s}x</span>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-6 gap-1.5">
          {PRESETS.filter((p) => p >= min && p <= max).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => set(p)}
              className={`h-9 rounded-lg text-[12.5px] transition-colors ${draft === p ? "bg-[#f5f2ee] text-[#161616]" : "bg-white/[0.06] text-[#b8b2ac] hover:text-[#f5f2ee]"}`}
            >
              {p}x
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-xl bg-white/[0.04] px-4 py-3 text-[12.5px] leading-[1.5] text-[#b8b2ac]">
          <span className={draft >= 100 ? "text-[#f0616d]" : "text-[#f5f2ee]"}>{risk} risk.</span> At {draft}x the position is liquidated at a {thr.toFixed(0)}% loss of margin, about a {moveP}% move against you.
        </div>

        <button type="button" onClick={() => onConfirm(draft)} className="mt-5 h-12 w-full rounded-xl bg-[#f5f2ee] text-[15px] font-semibold text-[#161616] hover:brightness-95">
          Confirm {draft}x
        </button>
      </div>
    </div>,
    document.body,
  );
}

function Chevron() {
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3 text-[var(--mist)]" aria-hidden>
      <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[var(--mist)]">{label}</span>
      <span className="tabular-nums text-[var(--paper)]">{value}</span>
    </div>
  );
}
