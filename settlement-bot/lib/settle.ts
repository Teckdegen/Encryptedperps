import { type Address, type Hash, type PublicClient, type WalletClient } from "viem";
import { chainlinkSettlerAbi, mockChainlinkFeedAbi } from "./abi";
import { chainId, DEPLOYMENT, dryRun, networkName, settlerAddress } from "./config";
import { createSettlerPublicClient, createSettlerWalletClient, walletAddress } from "./clients";
import { createNextMarketAfterSettle, type CreateNextResult } from "./create-next";
import { dueMarkets, loadTrackedMarkets, type TrackedMarket } from "./markets";
import { findClosingRound } from "./rounds";

export type MarketSettleResult = {
  marketId: string;
  symbol: string | null;
  status: "settled" | "skipped" | "dry-run" | "error";
  roundId?: string;
  settlementValue?: string;
  txHash?: string;
  reason?: string;
  nextMarket?: CreateNextResult;
};

export type SettleRunReport = {
  at: string;
  network: string;
  chainId: number;
  dryRun: boolean;
  keeper: string | null;
  discoverySource: "rpc" | "subgraph";
  discoveryWarning?: string;
  tracked: number;
  due: number;
  results: MarketSettleResult[];
};

function markDollarFor(symbol: string | null): bigint | null {
  if (!symbol) return null;
  const row = DEPLOYMENT.markets?.[symbol];
  if (!row || !("markDollar" in row)) return null;
  try {
    return BigInt((row as { markDollar: string }).markDollar);
  } catch {
    return null;
  }
}

function isSharedMockFeed(feed: Address): boolean {
  const mock = (DEPLOYMENT as { contracts?: { mockChainlinkFeed?: string } }).contracts
    ?.mockChainlinkFeed;
  return Boolean(mock && mock.toLowerCase() === feed.toLowerCase());
}

/**
 * Testnet helper: all markets share one MockChainlinkFeed. Push a fresh closing
 * round at this market's mark dollar so settle stays inside the tick band.
 */
async function prepareMockClosingRound(
  client: PublicClient,
  wallet: WalletClient,
  market: TrackedMarket,
): Promise<bigint | null> {
  if (!isSharedMockFeed(market.feed)) return null;
  const dollar = markDollarFor(market.symbol);
  if (dollar == null || dollar <= BigInt(0)) return null;

  const end = market.endTimestamp > BigInt(0) ? market.endTimestamp : market.coreEndTimestamp;
  const latestId = await client.readContract({
    address: market.feed,
    abi: mockChainlinkFeedAbi,
    functionName: "latestRoundId",
  });
  const roundId = latestId + BigInt(1);
  const answer = dollar * BigInt(100_000_000); // 8 decimals

  const hash = await wallet.writeContract({
    address: market.feed,
    abi: mockChainlinkFeedAbi,
    functionName: "setRound",
    args: [roundId, answer, end],
    chain: wallet.chain,
    account: wallet.account!,
  });
  await client.waitForTransactionReceipt({ hash });
  return roundId;
}

export async function runSettlementPass(opts?: {
  client?: PublicClient;
  wallet?: WalletClient | null;
  nowSec?: number;
}): Promise<SettleRunReport> {
  const client = opts?.client ?? createSettlerPublicClient();
  const wallet = opts?.wallet === undefined ? createSettlerWalletClient() : opts.wallet;
  const nowSec = opts?.nowSec ?? Math.floor(Date.now() / 1000);
  const isDry = dryRun() || !wallet;

  const { markets, source, error } = await loadTrackedMarkets(client);
  const due = dueMarkets(markets, nowSec);
  const results: MarketSettleResult[] = [];

  for (const market of due) {
    results.push(await settleOne(client, wallet, market, isDry));
  }

  return {
    at: new Date().toISOString(),
    network: networkName(),
    chainId: chainId(),
    dryRun: isDry,
    keeper: walletAddress(),
    discoverySource: source,
    discoveryWarning: error,
    tracked: markets.length,
    due: due.length,
    results,
  };
}

async function settleOne(
  client: PublicClient,
  wallet: WalletClient | null,
  market: TrackedMarket,
  isDry: boolean,
): Promise<MarketSettleResult> {
  const base = {
    marketId: market.marketId.toString(),
    symbol: market.symbol,
  };

  try {
    if (market.settled) {
      return { ...base, status: "skipped", reason: "already settled" };
    }

    let roundId: bigint | null = null;
    if (!isDry && wallet?.account && isSharedMockFeed(market.feed)) {
      roundId = await prepareMockClosingRound(client, wallet, market);
    }

    const closing =
      roundId != null
        ? await (async () => {
            const [settlementValue, updatedAt] = await client.readContract({
              address: settlerAddress(),
              abi: chainlinkSettlerAbi,
              functionName: "quote",
              args: [market.marketId, roundId],
            });
            return { roundId, updatedAt, settlementValue };
          })()
        : await findClosingRound(client, market);

    if (isDry || !wallet?.account) {
      const nextMarket = await createNextMarketAfterSettle(
        client,
        wallet,
        market,
        closing.settlementValue,
        true,
      );
      return {
        ...base,
        status: "dry-run",
        roundId: closing.roundId.toString(),
        settlementValue: closing.settlementValue.toString(),
        reason: wallet ? "SETTLE_DRY_RUN" : "missing SETTLE_PRIVATE_KEY",
        nextMarket,
      };
    }

    const hash = (await wallet.writeContract({
      address: settlerAddress(),
      abi: chainlinkSettlerAbi,
      functionName: "settle",
      args: [market.marketId, closing.roundId],
      chain: wallet.chain,
      account: wallet.account,
    })) as Hash;

    await client.waitForTransactionReceipt({ hash });

    const nextMarket = await createNextMarketAfterSettle(
      client,
      wallet,
      market,
      closing.settlementValue,
      false,
    );

    return {
      ...base,
      status: "settled",
      roundId: closing.roundId.toString(),
      settlementValue: closing.settlementValue.toString(),
      txHash: hash,
      nextMarket,
    };
  } catch (err) {
    return {
      ...base,
      status: "error",
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}
