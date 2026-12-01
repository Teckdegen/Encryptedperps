"use client";

import { AuthProvider } from "../../lib/auth";
import PerpTerminal from "./perp/terminal";

/** Fixed desktop frame used when the landing preview scales the real terminal. */
export const TRADE_PREVIEW_WIDTH = 1320;
export const TRADE_PREVIEW_HEIGHT = 820;

export default function TradeApp({ symbol, preview = false }: { symbol: string; preview?: boolean }) {
  if (preview) return <PerpTerminal symbol={symbol} preview />;
  return (
    <AuthProvider>
      <PerpTerminal symbol={symbol} />
    </AuthProvider>
  );
}
