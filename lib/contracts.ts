import { isAddress } from "viem";
import deployment from "./deployments/robinhood-mainnet.json";

export type DeploymentFile = {
  chainId: number;
  network: string;
  usdg: string;
  contracts: {
    clmsrMarketCore: string;
    clmsrPosition: string;
    chainlinkSettler: string;
    mockChainlinkFeed?: string;
    mockStockToken?: string;
    clmsrMarketManager: string;
    protocolFeeRouter?: string;
    stakingRewards?: string;
    monToken?: string;
    percentFeePolicy50bps?: string;
    cashSessionLens?: string;
  };
  fees?: {
    tradeFeeBps: number;
    stakerShareBps: number;
    settlementBountyUsdg: string;
    feeRecipient?: string;
  };
  markets: Record<
    string,
    {
      marketId: string;
      minTick: string;
      maxTick: string;
      markDollar: string;
      feed?: string;
      stockToken?: string;
    }
  >;
  session?: {
    startTimestamp: string;
    endTimestamp: string;
    settlementTimestamp: string;
  };
};

const file = deployment as DeploymentFile;

function addr(raw: string | undefined | null): `0x${string}` | null {
  if (!raw || !isAddress(raw)) return null;
  if (raw.toLowerCase() === "0x0000000000000000000000000000000000000000") return null;
  return raw as `0x${string}`;
}

/** Prefer env override, else lib/deployments/robinhood-mainnet.json */
export const CLMSR_CORE_ADDRESS = (() => {
  const fromEnv = process.env.NEXT_PUBLIC_CLMSR_CORE_ADDRESS?.trim();
  return addr(fromEnv) ?? addr(file.contracts?.clmsrMarketCore);
})();

export const CLMSR_POSITION_ADDRESS = addr(file.contracts?.clmsrPosition);
export const CHAINLINK_SETTLER_ADDRESS = addr(file.contracts?.chainlinkSettler);
export const MOCK_CHAINLINK_FEED_ADDRESS = addr(file.contracts?.mockChainlinkFeed);
export const PROTOCOL_FEE_ROUTER_ADDRESS = addr(file.contracts?.protocolFeeRouter);
/** Live on mainnet: stake MON, earn USDG fee share via ProtocolFeeRouter. */
export const STAKING_REWARDS_ADDRESS = addr(file.contracts?.stakingRewards);
export const MON_TOKEN_ADDRESS = addr(file.contracts?.monToken);
export const TRADE_FEE_BPS = file.fees?.tradeFeeBps ?? 0;
export const SETTLEMENT_BOUNTY_USDG = file.fees?.settlementBountyUsdg ?? "0";
/** Mainnet staking is live. Keep true while StakingRewards + MON are in the deployment file. */
export const STAKING_ENABLED = true;

export const DEPLOYMENT = file;

/** Deployment row for a listed symbol, if present. */
export function marketDeployment(symbol: string) {
  return file.markets?.[symbol.toUpperCase()] ?? null;
}

/**
 * Whole-dollar the market was opened around (band center at create time).
 * This is the UI “Opening price” — not Yahoo’s Monday cash open.
 */
export function marketOpenDollar(symbol: string): number | null {
  const row = marketDeployment(symbol);
  if (!row?.markDollar) return null;
  const n = Number(row.markDollar);
  return Number.isFinite(n) ? n : null;
}

/** Inclusive whole-dollar band from on-chain minTick‥maxTick−1. */
export function marketBandDollars(symbol: string): { low: number; high: number } | null {
  const row = marketDeployment(symbol);
  if (!row?.minTick || !row?.maxTick) return null;
  const low = Number(row.minTick);
  const high = Number(row.maxTick) - 1;
  if (!Number.isFinite(low) || !Number.isFinite(high) || high < low) return null;
  return { low, high };
}

/** On-chain market id for a trade symbol, or null if not configured. */
export function marketIdFor(symbol: string): bigint | null {
  const key = `NEXT_PUBLIC_MARKET_ID_${symbol.toUpperCase()}`;
  const fromEnv = process.env[key]?.trim() || process.env.NEXT_PUBLIC_CLMSR_MARKET_ID?.trim() || "";
  if (fromEnv) {
    try {
      const id = BigInt(fromEnv);
      return id >= BigInt(0) ? id : null;
    } catch {
      return null;
    }
  }
  const row = file.markets?.[symbol.toUpperCase()];
  if (!row?.marketId) return null;
  try {
    return BigInt(row.marketId);
  } catch {
    return null;
  }
}

/** Share quantity uses 6 decimals — 1e6 = 1 share that pays $1 USDG if it wins. */
export const SHARE_DECIMALS = 6;
export const SHARE_UNIT = BigInt(10) ** BigInt(SHARE_DECIMALS);
