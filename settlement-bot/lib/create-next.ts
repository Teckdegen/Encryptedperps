import fs from "fs";
import path from "path";
import {
  decodeEventLog,
  parseEther,
  type Address,
  type PublicClient,
  type WalletClient,
} from "viem";
import { cashSessionLensAbi, chainlinkSettlerAbi } from "./abi";
import { DEPLOYMENT, settlerAddress, type DeploymentFile } from "./config";
import type { TrackedMarket } from "./markets";
import { cashWeekMonday, nextFridayClose } from "./session";

export const BAND_HALF = 8n;
/** CLMSR α = 250 (WAD) — sweet spot for ±$8 bands / typical ticket sizes. */
export const DEFAULT_LIQUIDITY = parseEther("250");

export type CreateNextResult = {
  status: "created" | "skipped" | "dry-run" | "error";
  marketId?: string;
  minTick?: string;
  maxTick?: string;
  startTimestamp?: string;
  endTimestamp?: string;
  settlementTimestamp?: string;
  txHash?: string;
  reason?: string;
};

type DeploymentExtras = DeploymentFile & {
  contracts?: DeploymentFile["contracts"] & {
    percentFeePolicy50bps?: string;
    cashSessionLens?: string;
  };
};

function feePolicyAddress(): Address | null {
  const raw =
    process.env.SETTLE_FEE_POLICY?.trim() ||
    (DEPLOYMENT as DeploymentExtras).contracts?.percentFeePolicy50bps;
  if (!raw || !raw.startsWith("0x")) return null;
  return raw as Address;
}

function lensAddress(): Address | null {
  const raw =
    process.env.SETTLE_CASH_SESSION_LENS?.trim() ||
    (DEPLOYMENT as DeploymentExtras).contracts?.cashSessionLens;
  if (!raw || !raw.startsWith("0x")) return null;
  return raw as Address;
}

/** Next Friday window; start = now so the book is live over the weekend (24/7). */
export async function nextMarketTiming(
  client: PublicClient,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<{ start: bigint; end: bigint; settlement: bigint }> {
  const lens = lensAddress();
  const monday = cashWeekMonday(new Date(nowSec * 1000));
  if (lens) {
    const [, end, settlement] = await client.readContract({
      address: lens,
      abi: cashSessionLensAbi,
      functionName: "window",
      args: [monday.year, monday.month, monday.day],
    });
    const start = BigInt(nowSec);
    if (start >= BigInt(end)) {
      throw new Error("next Friday close is not ahead of now — cannot open market");
    }
    return { start, end: BigInt(end), settlement: BigInt(settlement) };
  }

  const endDate = nextFridayClose(new Date(nowSec * 1000));
  const end = BigInt(Math.floor(endDate.getTime() / 1000));
  const start = BigInt(nowSec);
  if (start >= end) throw new Error("next Friday close is not ahead of now");
  return { start, end, settlement: end + 1n };
}

function bandFromSettlementValue(settlementValue: bigint): {
  minTick: bigint;
  maxTick: bigint;
  dollar: bigint;
} {
  const dollar = settlementValue / 1_000_000n;
  if (dollar <= BAND_HALF) throw new Error(`settlement dollar too low for band: ${dollar}`);
  return {
    dollar,
    minTick: dollar - BAND_HALF,
    maxTick: dollar + BAND_HALF + 1n, // exclusive
  };
}

function persistMarketRow(
  symbol: string,
  row: { marketId: string; minTick: string; maxTick: string; markDollar: string },
  session?: { startTimestamp: string; endTimestamp: string; settlementTimestamp: string },
) {
  const targets = [
    path.join(process.cwd(), "config", "robinhood-mainnet.json"),
    path.join(process.cwd(), "..", "lib", "deployments", "robinhood-mainnet.json"),
    path.join(process.cwd(), "..", "deployments", "robinhood-mainnet.json"),
  ];
  for (const file of targets) {
    try {
      if (!fs.existsSync(file)) continue;
      const json = JSON.parse(fs.readFileSync(file, "utf8")) as DeploymentExtras & {
        markets: Record<string, Record<string, string>>;
        session?: Record<string, unknown>;
      };
      json.markets = json.markets ?? {};
      json.markets[symbol] = {
        ...(json.markets[symbol] ?? {}),
        ...row,
      };
      if (session) {
        json.session = { ...(json.session ?? {}), ...session };
      }
      fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
    } catch (err) {
      console.warn("Could not update", file, err instanceof Error ? err.message : err);
    }
  }
}

/**
 * After a successful settle: open next week's Friday-close market centered on the
 * just-printed close, starting immediately (weekend-tradeable).
 */
export async function createNextMarketAfterSettle(
  client: PublicClient,
  wallet: WalletClient | null,
  market: TrackedMarket,
  settlementValue: bigint,
  isDry: boolean,
): Promise<CreateNextResult> {
  try {
    if (!market.symbol) {
      return { status: "skipped", reason: "no symbol mapping for rolled market" };
    }
    const feePolicy = feePolicyAddress();
    if (!feePolicy) {
      return { status: "error", reason: "missing percentFeePolicy50bps in deployment config" };
    }
    if (market.feed === "0x0000000000000000000000000000000000000000") {
      return { status: "error", reason: "settled market has no feed" };
    }

    const timing = await nextMarketTiming(client);
    const band = bandFromSettlementValue(settlementValue);

    if (isDry || !wallet?.account) {
      return {
        status: "dry-run",
        minTick: band.minTick.toString(),
        maxTick: band.maxTick.toString(),
        startTimestamp: timing.start.toString(),
        endTimestamp: timing.end.toString(),
        settlementTimestamp: timing.settlement.toString(),
        reason: wallet ? "SETTLE_DRY_RUN" : "missing SETTLE_PRIVATE_KEY",
      };
    }

    const args = [
      band.minTick,
      band.maxTick,
      1n,
      timing.start,
      timing.end,
      timing.settlement,
      DEFAULT_LIQUIDITY,
      feePolicy,
      market.feed,
      market.stockToken,
      0,
    ] as const;

    const { result, request } = await client.simulateContract({
      address: settlerAddress(),
      abi: chainlinkSettlerAbi,
      functionName: "createAndRegister",
      args,
      account: wallet.account,
    });

    const hash = await wallet.writeContract(request);
    const receipt = await client.waitForTransactionReceipt({ hash });

    let marketId = result;
    for (const log of receipt.logs) {
      try {
        const decoded = decodeEventLog({
          abi: chainlinkSettlerAbi,
          data: log.data,
          topics: log.topics,
        });
        if (decoded.eventName === "MarketCreatedAndRegistered") {
          marketId = decoded.args.marketId as bigint;
          break;
        }
      } catch {
        /* not our event */
      }
    }

    const session = {
      startTimestamp: timing.start.toString(),
      endTimestamp: timing.end.toString(),
      settlementTimestamp: timing.settlement.toString(),
    };
    persistMarketRow(
      market.symbol,
      {
        marketId: marketId.toString(),
        minTick: band.minTick.toString(),
        maxTick: band.maxTick.toString(),
        markDollar: band.dollar.toString(),
      },
      session,
    );

    return {
      status: "created",
      marketId: marketId.toString(),
      minTick: band.minTick.toString(),
      maxTick: band.maxTick.toString(),
      ...session,
      txHash: hash,
    };
  } catch (err) {
    return {
      status: "error",
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}
