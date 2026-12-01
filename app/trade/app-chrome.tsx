"use client";

import type { ReactNode } from "react";
import { TradeSettingsProvider } from "../../lib/trade-settings";
import SettingsDrawer from "./settings-drawer";
import TickerFooter from "./ticker-footer";
import TradeHeader from "./header";
import { TradeToastProvider } from "./trade-toast";

/** Shared chrome for trade / markets / portfolio / earn — header, settings, slippage context */
export default function AppChrome({
  children,
  className = "",
  preview = false,
  hideTicker = false,
}: {
  children: ReactNode;
  className?: string;
  /** Landing embed: skip drawers that portal outside the scaled frame. */
  preview?: boolean;
  /** Earn: same footer bar, Robinhood gas instead of scrolling prices. */
  hideTicker?: boolean;
}) {
  return (
    <TradeSettingsProvider>
      <TradeToastProvider>
        <div className={`flex min-h-dvh flex-col bg-[#121212] text-[#f5f5f5] ${className}`}>
          <TradeHeader preview={preview} />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#121212]">{children}</div>
          {preview ? null : <TickerFooter showMarquee={!hideTicker} />}
          {preview ? null : <SettingsDrawer />}
        </div>
      </TradeToastProvider>
    </TradeSettingsProvider>
  );
}
