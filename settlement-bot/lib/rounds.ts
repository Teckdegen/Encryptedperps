import { type Address, type PublicClient } from "viem";
import { aggregatorV3Abi, chainlinkSettlerAbi } from "./abi";
import { settlerAddress } from "./config";
import type { TrackedMarket } from "./markets";

export type ClosingRound = {
  roundId: bigint;
  updatedAt: bigint;
  settlementValue: bigint;
};

const MAX_WALK = 2_000;

/**
 * Find the last Chainlink round with updatedAt <= market end (Friday close).
 * Validates via settler.quote before returning.
 */
export async function findClosingRound(
  client: PublicClient,
  market: TrackedMarket,
): Promise<ClosingRound> {
  const end = market.endTimestamp > BigInt(0) ? market.endTimestamp : market.coreEndTimestamp;
  const roundId = await walkToClose(client, market.feed, end);

  const [settlementValue, updatedAt] = await client.readContract({
    address: settlerAddress(),
    abi: chainlinkSettlerAbi,
    functionName: "quote",
    args: [market.marketId, roundId],
  });

  return {
    roundId,
    updatedAt,
    settlementValue,
  };
}

async function walkToClose(
  client: PublicClient,
  feed: Address,
  endTimestamp: bigint,
): Promise<bigint> {
  const latest = await client.readContract({
    address: feed,
    abi: aggregatorV3Abi,
    functionName: "latestRoundData",
  });
  let roundId = latest[0];
  let updatedAt = latest[3];

  // If latest is already after close, walk backward.
  let steps = 0;
  while (updatedAt > endTimestamp && steps < MAX_WALK) {
    if (roundId === BigInt(0)) break;
    roundId -= BigInt(1);
    try {
      const row = await client.readContract({
        address: feed,
        abi: aggregatorV3Abi,
        functionName: "getRoundData",
        args: [roundId],
      });
      updatedAt = row[3];
      if (row[1] <= BigInt(0) || updatedAt === BigInt(0)) {
        steps += 1;
        continue;
      }
    } catch {
      // sparse round ids — keep walking a bit
    }
    steps += 1;
  }

  if (updatedAt > endTimestamp || updatedAt === BigInt(0)) {
    throw new Error(
      `No Chainlink round at or before endTimestamp=${endTimestamp} (stopped at round ${roundId})`,
    );
  }

  // Prefer the newest round still <= end (we may have overshot on sparse ids).
  // Walk forward while next stays <= end.
  let best = roundId;
  for (let i = 0; i < 64; i++) {
    const nextId = best + BigInt(1);
    try {
      const next = await client.readContract({
        address: feed,
        abi: aggregatorV3Abi,
        functionName: "getRoundData",
        args: [nextId],
      });
      if (next[3] === BigInt(0) || next[1] <= BigInt(0)) break;
      if (next[3] > endTimestamp) break;
      best = nextId;
    } catch {
      break;
    }
  }

  return best;
}
