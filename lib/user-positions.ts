import { type PublicClient, type Address } from "viem";
import { clmsrPositionAbi } from "./abi/clmsr-position";
import {
  CLMSR_POSITION_ADDRESS,
  DEPLOYMENT,
  SHARE_UNIT,
} from "./contracts";
import { subgraphQuery } from "./subgraph";

export type UserPosition = {
  tokenId: bigint;
  marketId: bigint;
  /** Trade symbol when known from deployment map */
  symbol: string | null;
  lowerTick: bigint;
  upperTick: bigint;
  quantity: bigint;
  /** USDG cost attributed to remaining shares (6 decimals), if known */
  cost: bigint | null;
  createdAt: number;
};

type OpenMeta = { openQty: bigint; cost: bigint };

function symbolForMarketId(marketId: bigint): string | null {
  for (const [symbol, row] of Object.entries(DEPLOYMENT.markets ?? {})) {
    try {
      if (BigInt(row.marketId) === marketId) return symbol.toUpperCase();
    } catch {
      /* skip */
    }
  }
  return null;
}

function deployedMarketIds(): bigint[] {
  const ids: bigint[] = [];
  for (const row of Object.values(DEPLOYMENT.markets ?? {})) {
    try {
      ids.push(BigInt(row.marketId));
    } catch {
      /* skip */
    }
  }
  return ids;
}

/** Inclusive dollar label for [lower, upper) ticks. */
export function formatPositionRange(lowerTick: bigint, upperTick: bigint) {
  const lo = Number(lowerTick);
  const hi = Number(upperTick) - 1;
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return "—";
  if (hi <= lo) return `$${lo}`;
  return `$${lo}–$${hi}`;
}

export function formatShares(qty: bigint) {
  const n = Number(qty) / Number(SHARE_UNIT);
  return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

type SubgraphOpen = {
  positionId: string;
  trader: string;
  marketId: string;
  lowerTick: string;
  upperTick: string;
  quantity: string;
  cost: string;
  timestamp_: string;
};

type SubgraphDecrease = {
  positionId: string;
  newQuantity: string;
};

type SubgraphClose = {
  positionId: string;
};

/**
 * Load a wallet’s open positions.
 * Prefer Goldsky subgraph events; fill gaps / verify live qty via market token index + RPC.
 */
export async function fetchUserPositions(
  client: PublicClient,
  owner: Address,
  opts?: { marketId?: bigint | null },
): Promise<UserPosition[]> {
  if (!CLMSR_POSITION_ADDRESS) return [];

  const marketFilter = opts?.marketId ?? null;
  const byId = new Map<string, UserPosition>();

  try {
    for (const row of await fetchFromSubgraph(owner, marketFilter)) {
      byId.set(row.tokenId.toString(), row);
    }
  } catch {
    // subgraph unavailable — fall through to chain index
  }

  const markets =
    marketFilter != null ? [marketFilter] : deployedMarketIds();
  const indexed = await Promise.all(
    markets.map(async (marketId) => {
      try {
        return await fetchViaMarketIndex(client, owner, marketId);
      } catch {
        return [] as UserPosition[];
      }
    }),
  );
  for (const rows of indexed) {
    for (const row of rows) {
      const key = row.tokenId.toString();
      const existing = byId.get(key);
      if (!existing) {
        byId.set(key, row);
        continue;
      }
      // Prefer live quantity from chain; keep subgraph cost when present
      byId.set(key, {
        ...existing,
        quantity: row.quantity,
        lowerTick: row.lowerTick,
        upperTick: row.upperTick,
        createdAt: row.createdAt || existing.createdAt,
        cost: existing.cost ?? row.cost,
      });
    }
  }

  // Prefer live ownership/qty from RPC; keep subgraph rows if RPC verify fails.
  const tokenIds = [...byId.keys()].map((k) => BigInt(k));
  if (tokenIds.length > 0) {
    try {
      await hydrateLiveState(client, owner, byId, tokenIds);
    } catch {
      /* subgraph / index snapshot is still usable */
    }
  }

  return [...byId.values()]
    .filter((p) => p.quantity > BigInt(0))
    .sort((a, b) => b.createdAt - a.createdAt);
}

async function fetchFromSubgraph(
  owner: Address,
  marketId: bigint | null,
): Promise<UserPosition[]> {
  const trader = owner.toLowerCase();
  const data = await subgraphQuery<{
    positionOpeneds: SubgraphOpen[];
    positionDecreaseds: SubgraphDecrease[];
    positionCloseds: SubgraphClose[];
  }>(
    `
    query Positions($trader: String!) {
      positionOpeneds(
        where: { trader: $trader }
        first: 1000
        orderBy: block_number
        orderDirection: asc
      ) {
        positionId
        trader
        marketId
        lowerTick
        upperTick
        quantity
        cost
        timestamp_
      }
      positionDecreaseds(
        where: { trader: $trader }
        first: 1000
        orderBy: block_number
        orderDirection: asc
      ) {
        positionId
        newQuantity
      }
      positionCloseds(where: { trader: $trader }, first: 1000) {
        positionId
      }
    }
  `,
    { trader },
  );

  const closed = new Set(data.positionCloseds.map((c) => c.positionId));
  const latestQty = new Map<string, bigint>();
  for (const d of data.positionDecreaseds) {
    latestQty.set(d.positionId, BigInt(d.newQuantity));
  }

  const opens = new Map<string, OpenMeta & { row: SubgraphOpen }>();
  for (const open of data.positionOpeneds) {
    if (opens.has(open.positionId)) continue;
    opens.set(open.positionId, {
      openQty: BigInt(open.quantity || "0"),
      cost: BigInt(open.cost || "0"),
      row: open,
    });
  }

  const out: UserPosition[] = [];
  for (const [id, meta] of opens) {
    if (closed.has(id)) continue;
    const open = meta.row;
    const mid = BigInt(open.marketId);
    if (marketId != null && mid !== marketId) continue;

    let qty = latestQty.has(id) ? latestQty.get(id)! : meta.openQty;
    if (qty <= BigInt(0)) continue;

    const cost =
      meta.openQty > BigInt(0) ? (meta.cost * qty) / meta.openQty : null;

    out.push({
      tokenId: BigInt(id),
      marketId: mid,
      symbol: symbolForMarketId(mid),
      lowerTick: BigInt(open.lowerTick),
      upperTick: BigInt(open.upperTick),
      quantity: qty,
      cost,
      createdAt: Number(open.timestamp_),
    });
  }
  return out;
}

async function hydrateLiveState(
  client: PublicClient,
  owner: Address,
  byId: Map<string, UserPosition>,
  tokenIds: bigint[],
) {
  if (!CLMSR_POSITION_ADDRESS) return;

  const contracts = tokenIds.flatMap((tokenId) => [
    {
      address: CLMSR_POSITION_ADDRESS!,
      abi: clmsrPositionAbi,
      functionName: "getPosition" as const,
      args: [tokenId] as const,
    },
    {
      address: CLMSR_POSITION_ADDRESS!,
      abi: clmsrPositionAbi,
      functionName: "ownerOf" as const,
      args: [tokenId] as const,
    },
  ]);

  const results = await client.multicall({ contracts, allowFailure: true });

  for (let i = 0; i < tokenIds.length; i++) {
    const key = tokenIds[i].toString();
    const posRes = results[i * 2];
    const ownRes = results[i * 2 + 1];
    const prev = byId.get(key);
    if (!prev) continue;

    // RPC miss must NOT wipe a subgraph row — nodes lag behind Goldsky indexing.
    if (ownRes.status !== "success" || posRes.status !== "success") {
      continue;
    }
    const ownerAddr = ownRes.result as Address;
    if (ownerAddr.toLowerCase() !== owner.toLowerCase()) {
      byId.delete(key);
      continue;
    }
    const position = posRes.result as {
      marketId: bigint;
      lowerTick: bigint;
      upperTick: bigint;
      quantity: bigint | number;
      createdAt: bigint | number;
    };
    const qty = BigInt(position.quantity);
    if (qty <= BigInt(0)) {
      byId.delete(key);
      continue;
    }

    let cost = prev.cost;
    if (cost != null && prev.quantity > BigInt(0) && qty !== prev.quantity) {
      // Re-scale stored cost to live quantity
      cost = (cost * qty) / prev.quantity;
    }

    byId.set(key, {
      ...prev,
      marketId: position.marketId,
      symbol: symbolForMarketId(position.marketId),
      lowerTick: position.lowerTick,
      upperTick: position.upperTick,
      quantity: qty,
      cost,
      createdAt: Number(position.createdAt) || prev.createdAt,
    });
  }
}

async function fetchViaMarketIndex(
  client: PublicClient,
  owner: Address,
  marketId: bigint,
): Promise<UserPosition[]> {
  if (!CLMSR_POSITION_ADDRESS) return [];

  const length = await client.readContract({
    address: CLMSR_POSITION_ADDRESS,
    abi: clmsrPositionAbi,
    functionName: "getMarketTokenLength",
    args: [marketId],
  });

  if (length === BigInt(0)) return [];

  const tokenIds: bigint[] = [];
  for (let i = BigInt(0); i < length; i++) {
    const tokenId = await client.readContract({
      address: CLMSR_POSITION_ADDRESS,
      abi: clmsrPositionAbi,
      functionName: "getMarketTokenAt",
      args: [marketId, i],
    });
    if (tokenId !== BigInt(0)) tokenIds.push(tokenId);
  }
  if (tokenIds.length === 0) return [];

  const contracts = tokenIds.flatMap((tokenId) => [
    {
      address: CLMSR_POSITION_ADDRESS!,
      abi: clmsrPositionAbi,
      functionName: "getPosition" as const,
      args: [tokenId] as const,
    },
    {
      address: CLMSR_POSITION_ADDRESS!,
      abi: clmsrPositionAbi,
      functionName: "ownerOf" as const,
      args: [tokenId] as const,
    },
  ]);

  const results = await client.multicall({ contracts, allowFailure: true });
  const out: UserPosition[] = [];

  for (let i = 0; i < tokenIds.length; i++) {
    const posRes = results[i * 2];
    const ownRes = results[i * 2 + 1];
    if (posRes.status !== "success" || ownRes.status !== "success") continue;
    const ownerAddr = ownRes.result as Address;
    if (ownerAddr.toLowerCase() !== owner.toLowerCase()) continue;

    const position = posRes.result as {
      marketId: bigint;
      lowerTick: bigint;
      upperTick: bigint;
      quantity: bigint | number;
      createdAt: bigint | number;
    };
    const qty = BigInt(position.quantity);
    if (qty <= BigInt(0)) continue;

    out.push({
      tokenId: tokenIds[i],
      marketId: position.marketId,
      symbol: symbolForMarketId(position.marketId),
      lowerTick: position.lowerTick,
      upperTick: position.upperTick,
      quantity: qty,
      cost: null,
      createdAt: Number(position.createdAt),
    });
  }

  return out;
}
