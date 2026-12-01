"use client";

import { useAppKit, useAppKitAccount } from "@reown/appkit/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MAX_LEVERAGE, fmtPx, fmtSz, fmtUsd, pxDecimals, type AssetCtx, type PerpMarket } from "../../../lib/hl";

type Side = "long" | "short";
type Kind = "market" | "limit";
type Margin = "isolated" | "cross";

const LEV_STOPS = [1, 10, 50, 100, 250, 500, 1000];
const PRESETS = [10, 25, 50, 100, 500, 1000];
const FEE_RATE = 0.00045;

export default function OrderForm({
  market,
  ctx,
  preview = false,
  initialSide = "long",
}: {
  market: PerpMarket;
  ctx: AssetCtx | null;
  preview?: boolean;
  initialSide?: Side;
}) {
  const { open } = useAppKit();
  const { isConnected } = useAppKitAccount();
  const [side, setSide] = useState<Side>(initialSide);
  const [kind, setKind] = useState<Kind>("market");
  const [marginMode, setMarginMode] = useState<Margin>("isolated");
  const [lev, setLev] = useState(10);
  const [levOpen, setLevOpen] = useState(false);
  const [price, setPrice] = useState("");
  const [amount, setAmount] = useState("");
  const [inUsd, setInUsd] = useState(true);
  const [reduceOnly, setReduceOnly] = useState(false);
  const [tpsl, setTpsl] = useState(false);
  const [tp, setTp] = useState("");
  const [sl, setSl] = useState("");

  const szDec = ctx?.szDecimals ?? 4;
  const mark = ctx?.markPx ?? 0;
  const mid = ctx?.midPx ?? mark;
  const available = 0; // no balances until order routing is live

  const entry = kind === "limit" && Number(price) > 0 ? Number(price) : mark;
  const amt = Number(amount) || 0;
  const notional = inUsd ? amt : amt * entry;
  const coinSize = entry ? notional / entry : 0;
  const margin = notional / lev;
  const liq = entry && notional ? (side === "long" ? entry * (1 - 1 / lev) : entry * (1 + 1 / lev)) : 0;
  const fee = notional * FEE_RATE;

  const sideColor = side === "long" ? "var(--long)" : "var(--short)";
  const clean = (v: string) => v.replace(/[^0-9.]/g, "");

  const flipUnit = () => {
    if (amt && entry) setAmount(inUsd ? (amt / entry).toFixed(szDec) : (amt * entry).toFixed(2));
    setInUsd((v) => !v);
  };

  let cta: { label: string; disabled: boolean; onClick?: () => void; style: "paper" | "side" | "muted" };
  if (!isConnected) cta = { label: "Connect wallet", disabled: false, onClick: () => !preview && open(), style: "paper" };
  else if (!amt) cta = { label: "Enter an amount", disabled: true, style: "muted" };
  else cta = { label: `${side === "long" ? "Buy / Long" : "Sell / Short"} ${market.id}`, disabled: true, style: "side" };

  return (
    <div className="flex flex-col text-[13px]">
      <div className="space-y-3 p-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMarginMode((m) => (m === "isolated" ? "cross" : "isolated"))}
            className="h-10 shrink-0 rounded-lg border border-[var(--line)] bg-[var(--raised)]/50 px-3 text-[13px] capitalize text-[var(--paper)] transition-colors hover:border-[var(--mist)]"
            title="Switch margin mode"
          >
            {marginMode}
          </button>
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
              className={`h-9 rounded-lg text-[13.5px] font-medium transition-colors ${
                side === s ? "text-[#0f0f0f]" : "text-[var(--mist)] hover:text-[var(--paper)]"
              }`}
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
              <button
                type="button"
                onClick={() => setPrice(mid.toFixed(pxDecimals(mid || 1, szDec)))}
                className="rounded-md bg-[var(--raised)] px-2 py-0.5 font-medium text-[var(--paper)]"
              >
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
            <span>Amount</span>
            <button
              type="button"
              onClick={flipUnit}
              className="rounded-md bg-[var(--raised)] px-2 py-0.5 font-medium text-[var(--paper)]"
              title="Switch unit"
            >
              {inUsd ? "USD" : market.id} ⇄
            </button>
          </div>
          <input
            inputMode="decimal"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(clean(e.target.value))}
            className="mt-1.5 w-full bg-transparent text-[17px] text-[var(--paper)] outline-none placeholder:text-[var(--mist)]"
            aria-label="Amount"
          />
          <p className="mt-1 text-[12.5px] text-[var(--mist)]">
            ≈ {inUsd ? `${fmtSz(coinSize, szDec)} ${market.id}` : fmtUsd(notional)}
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {[25, 50, 75, 100].map((p) => (
            <button
              key={p}
              type="button"
              disabled={!available}
              onClick={() => {
                const usd = (available * lev * p) / 100;
                setAmount(inUsd ? usd.toFixed(2) : entry ? (usd / entry).toFixed(szDec) : "");
              }}
              className="h-8 rounded-md bg-[var(--raised)]/70 text-[12px] text-[var(--mist)] transition-colors enabled:hover:text-[var(--paper)] disabled:cursor-not-allowed"
            >
              {p}%
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          <Check label="Reduce only" checked={reduceOnly} onChange={setReduceOnly} />
          <Check label="Take profit / Stop loss" checked={tpsl} onChange={setTpsl} />
        </div>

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
          title={cta.style === "side" ? "Order routing opens soon" : undefined}
          className={`h-11 w-full rounded-lg text-[14px] font-semibold transition-[filter] ${
            cta.style === "paper"
              ? "bg-[var(--paper)] text-[#161616] hover:brightness-95"
              : cta.style === "muted"
                ? "cursor-not-allowed text-[var(--long)]"
                : "cursor-not-allowed text-[#0f0f0f] opacity-70"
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
        {cta.style === "side" ? (
          <p className="-mt-2 text-center text-[12px] text-[var(--dim)]">Order routing opens soon. Prices are live.</p>
        ) : null}

        <div className="space-y-2">
          <Line label="Order value" value={fmtUsd(notional)} />
          <Line label="Margin required" value={fmtUsd(margin)} />
          <Line label="Est. liquidation" value={liq ? fmtPx(liq, szDec) : "—"} />
          <Line label={`Fee (${(FEE_RATE * 100).toFixed(3)}%)`} value={`$${fee.toFixed(4)}`} />
          <Line label="Max leverage" value={`${MAX_LEVERAGE}x`} />
        </div>
      </div>

      <div className="space-y-2 border-t border-[var(--line)] p-3">
        <p className="text-[14px] font-medium text-[var(--paper)]">Account</p>
        <Line label="Equity" value={isConnected ? fmtUsd(0) : "—"} />
        <Line label="Available" value={isConnected ? fmtUsd(available) : "—"} />
        <Line label="Margin used" value={isConnected ? fmtUsd(0) : "—"} />
        <Line label="Unrealized PnL" value={isConnected ? fmtUsd(0) : "—"} tone={isConnected ? "long" : undefined} />
        <p className="pt-1 text-[12px] leading-[1.5] text-[var(--dim)]">
          Prices, order book and funding are live from Hyperliquid. Leverage settings apply once order routing opens.
        </p>
      </div>

      {levOpen ? (
        <LeverageModal
          market={market}
          value={lev}
          marginMode={marginMode}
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
  marginMode,
  onClose,
  onConfirm,
}: {
  market: PerpMarket;
  value: number;
  marginMode: Margin;
  onClose: () => void;
  onConfirm: (v: number) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [text, setText] = useState(String(value));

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
    const n = Math.max(1, Math.min(MAX_LEVERAGE, Math.round(v)));
    setDraft(n);
    setText(String(n));
  };

  const risk = draft >= 500 ? "Extreme" : draft >= 100 ? "Very high" : draft >= 25 ? "High" : "Moderate";
  const move = (100 / draft).toFixed(draft >= 100 ? 2 : 1);

  return createPortal(
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/60 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Adjust leverage"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] rounded-2xl border border-white/10 bg-[#1d1d1d] p-5 text-[#f5f2ee] shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[18px] font-medium">Adjust leverage</p>
            <p className="mt-0.5 text-[13px] text-[#b8b2ac]">
              {market.id}/USD · {marginMode === "isolated" ? "Isolated" : "Cross"} margin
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
              if (t) set(Number(t));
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

        <input
          type="range"
          min={0}
          max={LEV_STOPS.length - 1}
          step={0.005}
          value={levToSlider(draft)}
          onChange={(e) => set(sliderToLev(Number(e.target.value)))}
          className="mt-5 w-full accent-[#f5f2ee]"
          aria-label="Leverage slider"
        />
        <div className="mt-1 flex justify-between text-[11.5px] text-[#7d7771]">
          {LEV_STOPS.map((s) => (
            <span key={s}>{s}x</span>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-6 gap-1.5">
          {PRESETS.map((p) => (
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
          <span className={draft >= 100 ? "text-[#f0616d]" : "text-[#f5f2ee]"}>{risk} risk.</span> At {draft}x, a {move}% move against
          you wipes out the position&apos;s margin.
        </div>

        <button
          type="button"
          onClick={() => onConfirm(draft)}
          className="mt-5 h-12 w-full rounded-xl bg-[#f5f2ee] text-[15px] font-semibold text-[#161616] hover:brightness-95"
        >
          Confirm {draft}x
        </button>
      </div>
    </div>,
    document.body,
  );
}

/* piecewise-linear between stops so 1x–1000x stays usable on one slider */
function levToSlider(lev: number) {
  for (let i = 0; i < LEV_STOPS.length - 1; i++) {
    const a = LEV_STOPS[i];
    const b = LEV_STOPS[i + 1];
    if (lev <= b) return i + (lev - a) / (b - a);
  }
  return LEV_STOPS.length - 1;
}
function sliderToLev(v: number) {
  const i = Math.min(LEV_STOPS.length - 2, Math.floor(v));
  const a = LEV_STOPS[i];
  const b = LEV_STOPS[i + 1];
  return a + (v - i) * (b - a);
}

function Chevron() {
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3 text-[var(--mist)]" aria-hidden>
      <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function Line({ label, value, tone }: { label: string; value: string; tone?: "long" }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[var(--mist)]">{label}</span>
      <span className={`tabular-nums ${tone === "long" ? "text-[var(--long)]" : "text-[var(--paper)]"}`}>{value}</span>
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-[var(--mist)] hover:text-[var(--paper)]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--stone)]" />
      {label}
    </label>
  );
}
