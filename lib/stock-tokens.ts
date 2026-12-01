import type { Address } from "viem";
import { ROBINHOOD_MAINNET_ID, ROBINHOOD_TESTNET_ID } from "./chains";
import { MARKETS } from "./markets";

export { ROBINHOOD_MAINNET_ID };

/** Stock tokens are ERC-20 with 18 decimals (Robinhood docs). */
export const STOCK_TOKEN_DECIMALS = 18;

/**
 * Canonical Robinhood Stock Token addresses from the live asset registry
 * (`GET https://api.robinhood.com/rhj/assets`, chainId 4663).
 *
 * Verified 2026-10-16:
 * - Registry has deployments only on chain 4663 (no 46630 entries).
 * - The mainnet addresses below have no bytecode on Robinhood Chain Testnet.
 * - Explorer lookalikes (ticker/name match) are not canonical — do not use them.
 */
export const STOCK_TOKEN_ADDRESSES: Record<
  string,
  Partial<Record<number, Address>>
> = {
  NVDA: {
    [ROBINHOOD_MAINNET_ID]: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC",
  },
  AAPL: {
    [ROBINHOOD_MAINNET_ID]: "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9",
  },
  TSLA: {
    [ROBINHOOD_MAINNET_ID]: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d",
  },
  MSFT: {
    [ROBINHOOD_MAINNET_ID]: "0xe93237C50D904957Cf27E7B1133b510C669c2e74",
  },
  AMZN: {
    [ROBINHOOD_MAINNET_ID]: "0x12f190a9F9d7D37a250758b26824B97CE941bF54",
  },
};

export type PortfolioAssetKind = "usdg" | "stock";

export type PortfolioAsset = {
  id: string;
  kind: PortfolioAssetKind;
  symbol: string;
  name: string;
  decimals: number;
  /** ERC-20 to read on the active chain; undefined when not deployed there */
  address: Address | undefined;
  mark: string;
  markInvert?: boolean;
};

export function stockTokenAddress(
  symbol: string,
  chainId: number,
): Address | undefined {
  return STOCK_TOKEN_ADDRESSES[symbol.toUpperCase()]?.[chainId];
}

/** Supported Mondaze markets that have (or will have) a stock-token balance row. */
export function supportedStockSymbols(): string[] {
  return MARKETS.map((m) => m.symbol);
}

export function portfolioStockAssets(chainId: number): PortfolioAsset[] {
  return MARKETS.map((m) => ({
    id: m.symbol,
    kind: "stock" as const,
    symbol: m.symbol,
    name: m.name,
    decimals: STOCK_TOKEN_DECIMALS,
    address: stockTokenAddress(m.symbol, chainId),
    mark: m.mark,
    markInvert: m.markInvert,
  }));
}

/** True when Robinhood has published a canonical stock token on this chain. */
export function stockTokensLiveOnChain(chainId: number): boolean {
  return supportedStockSymbols().some((s) => stockTokenAddress(s, chainId) != null);
}

export function isRobinhoodTestnet(chainId: number): boolean {
  return chainId === ROBINHOOD_TESTNET_ID;
}
