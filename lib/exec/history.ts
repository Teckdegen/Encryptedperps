import { PERP_MARKETS } from "../hl";

/** One fill in the user's trade history, normalised across venues. */
export type HistoryRow = {
  key: string;
  time: number; // ms
  marketId: string;
  isLong: boolean;
  action: "Open" | "Close" | "Take profit" | "Stop loss" | "Liquidated" | "Auto-closed";
  price: number;
  margin: number;
  notional: number;
  /** realised PnL on closes, in USD */
  pnl: number | null;
};

const GAINS_HISTORY = "https://backend-global.gains.trade/api/personal-trading-history";
const LEVERUP_HISTORY = "https://service.leverup.xyz/v1/user";
const USDC_COLLATERAL_INDEX = 3;

const GTRADE_BY_PAIR = new Map(PERP_MARKETS.filter((m) => m.venue === "gtrade").map((m) => [m.label, m.id]));
const LEVERUP_BY_BASE = new Map(PERP_MARKETS.filter((m) => m.venue === "leverup").map((m) => [String(m.venueRef).toLowerCase(), m.id]));

const GTRADE_ACTIONS: Record<string, HistoryRow["action"]> = {
  TradeOpenedMarket: "Open",
  TradeOpenedLimit: "Open",
  TradeOpenedStop: "Open",
  TradeClosedMarket: "Close",
  TradeClosedTP: "Take profit",
  TradeClosedSL: "Stop loss",
  TradeClosedLIQ: "Liquidated",
};

async function gtradeHistory(owner: string): Promise<HistoryRow[]> {
  const res = await fetch(`${GAINS_HISTORY}/${owner}?chainId=42161&limit=100`, { cache: "no-store" });
  if (!res.ok) throw new Error("history");
  const { data } = (await res.json()) as {
    data: { id: number; date: string; pair: string; action: string; price: number; long: number; size: number; leverage: number; pnl_net: number; collateralIndex: number }[];
  };
  return data.flatMap((r): HistoryRow[] => {
    const marketId = GTRADE_BY_PAIR.get(r.pair);
    const action = GTRADE_ACTIONS[r.action];
    if (!marketId || !action || r.collateralIndex !== USDC_COLLATERAL_INDEX) return [];
    return [{
      key: `g:${r.id}`,
      time: Date.parse(r.date),
      marketId,
      isLong: r.long === 1,
      action,
      price: r.price,
      margin: r.size, // gTrade reports size as collateral
      notional: r.size * r.leverage,
      pnl: action === "Open" ? null : r.pnl_net,
    }];
  });
}

const LEVERUP_EXEC: Record<string, HistoryRow["action"]> = { TP: "Take profit", SL: "Stop loss", LIQ: "Liquidated", LIQUIDATION: "Liquidated" };

async function leverupHistory(owner: string): Promise<HistoryRow[]> {
  const res = await fetch(`${LEVERUP_HISTORY}/${owner}/trade/history?block_chain=MONAD&size=100`, { cache: "no-store" });
  if (!res.ok) throw new Error("history");
  const { content } = (await res.json()) as {
    content: {
      id: string;
      transactionHash: string;
      positionHash: string;
      pairBase: string;
      qty: string;
      margin: string;
      tokenInPrice?: string;
      isLong: boolean;
      tradeType: string;
      operationType: string;
      blockTime: string;
      detail?: { atPrice?: string; closePrice?: string; pnl?: string; executionType?: string };
    }[];
  };
  const seenOpen = new Set<string>();
  return content.flatMap((r): HistoryRow[] => {
    const marketId = LEVERUP_BY_BASE.get(r.pairBase.toLowerCase());
    if (!marketId || r.tradeType !== "POSITION") return [];
    const qty = Number(r.qty) / 1e10;
    // margin and PnL are in the margin token's units; convert to USD (1:1 for the USDC this app posts)
    const usd = Number(r.tokenInPrice ?? 1) || 1;
    const margin = (Number(r.margin) / 1e18) * usd;
    const base = { time: Date.parse(r.blockTime), marketId, isLong: r.isLong, margin };
    if (r.operationType === "OPEN_MARKET_TRADE" || r.operationType === "OPEN_POSITION") {
      if (seenOpen.has(r.positionHash)) return [];
      seenOpen.add(r.positionHash);
      const price = Number(r.detail?.atPrice ?? 0) / 1e18;
      return [{ ...base, key: `l:${r.id}`, action: "Open" as const, price, notional: qty * price, pnl: null }];
    }
    if (r.operationType === "CLOSE_TRADE_SUCCESSFUL" || r.operationType === "EXECUTE_CLOSE_SUCCESSFUL") {
      const price = Number(r.detail?.closePrice ?? 0) / 1e18;
      const exec = String(r.detail?.executionType ?? "").toUpperCase();
      const action: HistoryRow["action"] = r.operationType === "CLOSE_TRADE_SUCCESSFUL" ? "Close" : LEVERUP_EXEC[exec] ?? "Auto-closed";
      return [{ ...base, key: `l:${r.id}`, action, price, notional: qty * price, pnl: (Number(r.detail?.pnl ?? 0) / 1e18) * usd }];
    }
    return [];
  });
}

/** Both venues' fills for this wallet, newest first. A venue that fails to answer is skipped. */
export async function fetchHistory(owner: `0x${string}`): Promise<HistoryRow[]> {
  const parts = await Promise.allSettled([gtradeHistory(owner), leverupHistory(owner)]);
  return parts.flatMap((p) => (p.status === "fulfilled" ? p.value : [])).sort((a, b) => b.time - a.time);
}
