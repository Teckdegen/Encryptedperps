"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

const DEFAULT_SLIPPAGE_BPS = 100; // 1%

type TradeSettings = {
  slippageBps: number;
  setSlippageBps: (bps: number) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
};

const Ctx = createContext<TradeSettings | null>(null);

export function TradeSettingsProvider({ children }: { children: ReactNode }) {
  const [slippageBps, setSlippageBps] = useState(DEFAULT_SLIPPAGE_BPS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const value = useMemo(
    () => ({ slippageBps, setSlippageBps, settingsOpen, setSettingsOpen }),
    [slippageBps, settingsOpen],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTradeSettings() {
  const ctx = useContext(Ctx);
  if (!ctx) {
    throw new Error("useTradeSettings must be used within TradeSettingsProvider");
  }
  return ctx;
}

/**
 * Buy slippage: floor on shares received for a fixed spend.
 * (USDG pulled stays at the quoted cost — not inflated by slippage.)
 */
export function withBuyShareSlippage(quantity: bigint, slippageBps: number) {
  const bps = Math.min(9_999, Math.max(0, slippageBps));
  return (quantity * BigInt(10_000 - bps)) / BigInt(10_000);
}

/** Sell slippage: floor on USDG proceeds. */
export function withSellSlippage(proceeds: bigint, slippageBps: number) {
  return withBuyShareSlippage(proceeds, slippageBps);
}
