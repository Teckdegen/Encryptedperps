"use client";

import PerpTerminal from "./perp/terminal";

/** Fixed desktop frame used when the landing preview scales the real terminal. */
export const TRADE_PREVIEW_WIDTH = 1320;
export const TRADE_PREVIEW_HEIGHT = 820;

export default function TradeApp({ symbol, preview = false }: { symbol: string; preview?: boolean }) {
  return <PerpTerminal symbol={symbol} preview={preview} />;
}
