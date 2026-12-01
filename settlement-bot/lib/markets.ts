import { type Address, type PublicClient, zeroAddress } from "viem";
import { chainlinkSettlerAbi, clmsrMarketCoreAbi } from "./abi";
import {
  configuredMarketIds,
  coreAddress,
  DEPLOYMENT,
  scanMaxMarketId,
  settlerAddress,
  subgraphBackupUrl,
} from "./config";

export type TrackedMarket = {
  marketId: bigint;
  symbol: string | null;
  feed: Address;
  stockToken: Address;
  endTimestamp: bigint;
  maxStaleness: number;
  isActive: boolean;
  settled: boolean;
  coreEndTimestamp: bigint;
  source: "rpc" | "subgraph";
};

function symbolForId(marketId: bigint): string | null {
  for (const [symbol, row] of Object.entries(DEPLOYMENT.markets ?? {})) {
    try {
      if (BigInt(row.marketId) === marketId) return symbol.toUpperCase();
    } catch {
      /* skip */
    }
  }
  return null;
}

function candidateIds(): bigint[] {
  const set = new Set<string>();
  for (const id of configuredMarketIds()) set.add(id.toString());
  const max = scanMaxMarketId();
  for (let i = 1; i <= max; i++) set.add(String(i));
  return [...set].map((s) => BigInt(s)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Discover settleable markets via multicall (core.getMarket + settler.markets).
 * No subgraph required. Subgraph is only a backup if RPC/multicall throws.
 */
export async function loadTrackedMarkets(client: PublicClient): Promise<{
  markets: TrackedMarket[];
  source: "rpc" | "subgraph";
  error?: string;
}> {
  try {
    const markets = await loadViaMulticall(client);
    return { markets, source: "rpc" };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const backup = await loadViaSubgraphBackup();
    if (backup) {
      return { markets: backup, source: "subgraph", error: `RPC failed: ${message}` };
    }
    throw err;
  }
}

async function loadViaMulticall(client: PublicClient): Promise<TrackedMarket[]> {
  const ids = candidateIds();
  if (!ids.length) return [];

  const core = coreAddress();
  const settler = settlerAddress();

  const contracts = ids.flatMap((marketId) => [
    {
      address: core,
      abi: clmsrMarketCoreAbi,
      functionName: "getMarket" as const,
      args: [marketId] as const,
    },
    {
      address: settler,
      abi: chainlinkSettlerAbi,
      functionName: "markets" as const,
      args: [marketId] as const,
    },
  ]);

  const results = await client.multicall({
    contracts,
    allowFailure: true,
    multicallAddress: "0xcA11bde05977b3631167028862bE2a173976CA11",
  });
  const out: TrackedMarket[] = [];

  for (let i = 0; i < ids.length; i++) {
    const marketId = ids[i]!;
    const coreRes = results[i * 2];
    const settlerRes = results[i * 2 + 1];
    if (coreRes?.status !== "success" || settlerRes?.status !== "success") continue;

    const coreMarket = coreRes.result as {
      isActive: boolean;
      settled: boolean;
      endTimestamp: bigint | number;
    };
    const [feed, stockToken, endTimestamp, maxStaleness] = settlerRes.result as [
      Address,
      Address,
      bigint | number,
      number,
    ];

    if (!feed || feed === zeroAddress) continue;

    out.push({
      marketId,
      symbol: symbolForId(marketId),
      feed,
      stockToken,
      endTimestamp: BigInt(endTimestamp),
      maxStaleness: Number(maxStaleness),
      isActive: Boolean(coreMarket.isActive),
      settled: Boolean(coreMarket.settled),
      coreEndTimestamp: BigInt(coreMarket.endTimestamp),
      source: "rpc",
    });
  }

  return out;
}

/** Last-resort: MarketFeedSet events from Goldsky if every RPC path failed. */
async function loadViaSubgraphBackup(): Promise<TrackedMarket[] | null> {
  const url = subgraphBackupUrl();
  if (!url) return null;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        query: `{
          marketFeedSets(first: 200, orderBy: block_number, orderDirection: asc) {
            marketId
            feed
            stockToken
            endTimestamp
            maxStaleness
          }
        }`,
      }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      data?: {
        marketFeedSets?: {
          marketId: string;
          feed: string;
          stockToken: string;
          endTimestamp: string;
          maxStaleness: string;
        }[];
      };
    };
    const rows = payload.data?.marketFeedSets;
    if (!rows?.length) return null;

    return rows.map((row) => {
      const marketId = BigInt(row.marketId);
      return {
        marketId,
        symbol: symbolForId(marketId),
        feed: row.feed as Address,
        stockToken: row.stockToken as Address,
        endTimestamp: BigInt(row.endTimestamp),
        maxStaleness: Number(row.maxStaleness),
        isActive: true,
        settled: false,
        coreEndTimestamp: BigInt(row.endTimestamp),
        source: "subgraph" as const,
      };
    });
  } catch {
    return null;
  }
}

export function dueMarkets(markets: TrackedMarket[], nowSec = Math.floor(Date.now() / 1000)) {
  return markets.filter((m) => {
    if (m.settled) return false;
    const end = m.endTimestamp > BigInt(0) ? m.endTimestamp : m.coreEndTimestamp;
    return BigInt(nowSec) > end;
  });
}
