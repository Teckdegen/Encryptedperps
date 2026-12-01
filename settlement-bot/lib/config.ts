import { isAddress, type Address, type Hex } from "viem";
import { loadLocalEnv } from "./load-env";
import deployment from "../config/robinhood-mainnet.json";

loadLocalEnv();

export type DeploymentFile = {
  chainId: number;
  network?: string;
  usdg: string;
  contracts: {
    clmsrMarketCore: string;
    chainlinkSettler: string;
    mockChainlinkFeed?: string;
    percentFeePolicy50bps?: string;
    cashSessionLens?: string;
  };
  markets: Record<
    string,
    {
      marketId: string;
      markDollar?: string;
      minTick?: string;
      maxTick?: string;
    }
  >;
  session?: {
    startTimestamp?: string;
    endTimestamp: string;
    settlementTimestamp: string;
  };
};

const file = deployment as DeploymentFile;

function addr(raw: string | undefined | null): Address | null {
  if (!raw || !isAddress(raw)) return null;
  if (raw.toLowerCase() === "0x0000000000000000000000000000000000000000") return null;
  return raw as Address;
}

function splitList(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(/[,|\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Primary + backup HTTP RPCs (first healthy wins). */
export function rpcUrls(): string[] {
  const fromEnv = splitList(process.env.SETTLE_RPC_URLS || process.env.RPC_URL);
  const defaults = ["https://rpc.mainnet.chain.robinhood.com"];
  return [...new Set([...fromEnv, ...defaults])];
}

export function chainId(): number {
  const n = Number(process.env.SETTLE_CHAIN_ID || file.chainId || 4663);
  return Number.isFinite(n) ? n : 4663;
}

/** Human-readable network label for health / logs. */
export function networkName(): string {
  const id = chainId();
  if (id === 4663) return "robinhood-mainnet";
  if (id === 46630) return "robinhood-testnet";
  return file.network || `chain-${id}`;
}

export function isMainnet(): boolean {
  return chainId() === 4663;
}

export function coreAddress(): Address {
  const fromEnv = addr(process.env.SETTLE_CORE_ADDRESS);
  const fromFile = addr(file.contracts?.clmsrMarketCore);
  const value = fromEnv ?? fromFile;
  if (!value) throw new Error("Missing CLMSR core address (SETTLE_CORE_ADDRESS)");
  return value;
}

export function settlerAddress(): Address {
  const fromEnv = addr(process.env.SETTLE_SETTLER_ADDRESS);
  const fromFile = addr(file.contracts?.chainlinkSettler);
  const value = fromEnv ?? fromFile;
  if (!value) throw new Error("Missing ChainlinkSettler address (SETTLE_SETTLER_ADDRESS)");
  return value;
}

/** Market ids from env, else deployment JSON. */
export function configuredMarketIds(): bigint[] {
  const fromEnv = splitList(process.env.SETTLE_MARKET_IDS).flatMap((raw) => {
    try {
      return [BigInt(raw)];
    } catch {
      return [];
    }
  });
  if (fromEnv.length) return fromEnv;

  const ids: bigint[] = [];
  for (const row of Object.values(file.markets ?? {})) {
    try {
      ids.push(BigInt(row.marketId));
    } catch {
      /* skip */
    }
  }
  return ids;
}

/** When set, also probe marketId 1..N for feeds (catches unlisted markets). */
export function scanMaxMarketId(): number {
  const n = Number(process.env.SETTLE_SCAN_MAX || "0");
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 500) : 0;
}

export function keeperPrivateKey(): Hex | null {
  const raw = process.env.SETTLE_PRIVATE_KEY?.trim() || process.env.PRIVATE_KEY?.trim();
  if (!raw) return null;
  const key = raw.startsWith("0x") ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error("SETTLE_PRIVATE_KEY must be a 32-byte hex key");
  }
  return key as Hex;
}

export function dryRun(): boolean {
  return process.env.SETTLE_DRY_RUN === "1" || process.env.SETTLE_DRY_RUN === "true";
}

/** Idle poll interval for the Railway long-running poller (default 5 minutes). */
export function pollIntervalMs(): number {
  const n = Number(process.env.SETTLE_POLL_MS || "300000");
  if (!Number.isFinite(n) || n < 5_000) return 300_000;
  return Math.min(Math.floor(n), 30 * 60_000);
}

/** Base backoff after RPC / pass errors; doubles up to 15m (default 15s). */
export function pollErrorBackoffMs(): number {
  const n = Number(process.env.SETTLE_ERROR_BACKOFF_MS || "15000");
  if (!Number.isFinite(n) || n < 2_000) return 15_000;
  return Math.min(Math.floor(n), 5 * 60_000);
}

/** Optional subgraph backup if every RPC fails. */
export function subgraphBackupUrl(): string | null {
  const url = process.env.SETTLE_SUBGRAPH_URL?.trim() || process.env.NEXT_PUBLIC_GOLDSKY_SUBGRAPH_URL?.trim();
  return url || null;
}

export function cronSecret(): string | null {
  return process.env.CRON_SECRET?.trim() || null;
}

export const DEPLOYMENT = file;
