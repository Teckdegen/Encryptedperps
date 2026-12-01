"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTradeSettings } from "../../lib/trade-settings";

const PRESETS = [
  { label: "0.1%", bps: 10 },
  { label: "0.5%", bps: 50 },
  { label: "1%", bps: 100 },
  { label: "2%", bps: 200 },
] as const;

export default function SettingsDrawer() {
  const { settingsOpen, setSettingsOpen, slippageBps, setSlippageBps } = useTradeSettings();
  const [mounted, setMounted] = useState(false);
  const [custom, setCustom] = useState("");

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!settingsOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSettingsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [settingsOpen, setSettingsOpen]);

  useEffect(() => {
    if (settingsOpen) setCustom((slippageBps / 100).toString());
  }, [settingsOpen, slippageBps]);

  if (!mounted || !settingsOpen) return null;

  const applyCustom = () => {
    const pct = Number(custom);
    if (!Number.isFinite(pct) || pct < 0) return;
    setSlippageBps(Math.min(50, Math.round(pct * 100)));
  };

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-[1px]"
        aria-hidden
        onClick={() => setSettingsOpen(false)}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Trade settings"
        className="fixed top-0 right-0 z-[101] flex h-dvh w-[min(22rem,100vw)] animate-[sheet-right_0.24s_ease-out] flex-col border-l border-white/10 bg-[#141414] shadow-[-16px_0_48px_rgba(0,0,0,0.55)]"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
          <p className="text-[15px] font-medium text-white">Settings</p>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="text-[13px] text-[#8b8b8b] hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
          <div>
            <p className="text-[13px] text-[#8b8b8b]">Slippage tolerance</p>
            <p className="mt-1 text-[12px] leading-relaxed text-[#6e6e6e]">
              Buy: minimum shares you’ll accept for your spend. Sell: minimum USDG proceeds.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset.bps}
                  type="button"
                  onClick={() => setSlippageBps(preset.bps)}
                  className={`h-9 rounded-full px-3.5 text-[13px] transition-colors ${
                    slippageBps === preset.bps
                      ? "bg-white text-[#0b0b0b]"
                      : "bg-[#1c1c1c] text-[#cfcfcf] hover:bg-[#262626]"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <label className="mt-3 block">
              <span className="text-[12px] text-[#8b8b8b]">Custom %</span>
              <div className="mt-1.5 flex h-11 items-center gap-2 rounded-2xl bg-[#0a0a0a] px-3">
                <input
                  value={custom}
                  onChange={(event) => setCustom(event.target.value.replace(/[^\d.]/g, ""))}
                  onBlur={applyCustom}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      applyCustom();
                    }
                  }}
                  inputMode="decimal"
                  className="h-full w-full bg-transparent text-[15px] text-white tabular-nums outline-none"
                  aria-label="Custom slippage percent"
                />
                <span className="text-[13px] text-[#8b8b8b]">%</span>
              </div>
            </label>
            <p className="mt-2 text-[12px] text-[#8b8b8b]">
              Active: {(slippageBps / 100).toFixed(slippageBps % 100 === 0 ? 0 : 1)}%
            </p>
          </div>
        </div>
      </aside>
    </>,
    document.body,
  );
}
