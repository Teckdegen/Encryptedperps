import { createPublicClient, http, type Abi } from "viem";
import leverupAbi from "../../../lib/abi/leverup-trading-abi.json";
import { PERP_MARKETS } from "../../../lib/hl";
import type { VenueTerms } from "../../../lib/venues";

/**
 * Execution terms per listed market, read live from each venue:
 *  - LeverUp: getPairByBaseV4 on the Monad Diamond (leverage tiers, fees, status)
 *  - gTrade: Arbitrum trading-variables (group/pair leverage, fees, min size, liquidation params)
 * Market data (prices, OI, funding, book) is NOT taken from here; it comes from Hyperliquid.
 */
const LEVERUP_DIAMOND = "0xea1b8E4aB7f14F7dCA68c5B214303B13078FC5ec";
const MONAD_RPC = process.env.MONAD_RPC_URL || "https://rpc.monad.xyz";
const GTRADE_VARS = "https://backend-arbitrum.gains.trade/trading-variables";

type LeverupPair = {
  status: number;
  leverageMargins: readonly { maxLeverage: number; liqLostP: number }[];
  feeConfig: { openFeeP: number; closeFeeP: number; minCloseFeeP: number };
};

type GtradeVars = {
  isForexOpen: boolean;
  tradingState?: number;
  pairs: { groupIndex: string; feeIndex: string }[];
  groups: { minLeverage: string; maxLeverage: string }[];
  fees: { totalPositionSizeFeeP: string; minPositionSizeUsd: string }[];
  pairInfos: { maxLeverages: (number | string)[] };
  liquidationParams: { pairs: { startLiqThresholdP: string; endLiqThresholdP: string; startLeverage: string; endLeverage: string }[] };
};

let cache: { at: number; body: VenueTerms[] } | null = null;

async function leverupTerms(): Promise<VenueTerms[]> {
  const client = createPublicClient({ transport: http(MONAD_RPC, { timeout: 10_000 }) });
  const markets = PERP_MARKETS.filter((m) => m.venue === "leverup");
  return Promise.all(
    markets.map(async (m) => {
      const p = (await client.readContract({
        address: LEVERUP_DIAMOND,
        abi: leverupAbi as Abi,
        functionName: "getPairByBaseV4",
        args: [m.venueRef as `0x${string}`],
      })) as LeverupPair;
      // on-chain tier says 1001x, but 1001x reverts on rounding in simulation; 1000x is accepted
      const maxLev = Math.min(1000, Math.max(...p.leverageMargins.map((t) => t.maxLeverage)));
      const liqP = (p.leverageMargins[0]?.liqLostP ?? 8000) / 100; // 1e4 precision -> percent
      return {
        marketId: m.id,
        venue: "leverup" as const,
        maxLev,
        // degen pairs enforce a minimum on-chain (BelowDegenModeMinLeverage) that PairView does not expose;
        // the pair is listed as "500BTC"/"500ETH", so require 500x to avoid on-chain rejections
        minLev: 500,
        openFeeP: p.feeConfig.openFeeP / 100,
        closeFeeP: Math.max(p.feeConfig.closeFeeP / 100, p.feeConfig.minCloseFeeP / 1000),
        minPositionUsd: null,
        liq: { startP: liqP, endP: liqP, startLev: 1, endLev: 1 },
        open: p.status === 0,
      };
    }),
  );
}

async function gtradeTerms(): Promise<VenueTerms[]> {
  const res = await fetch(GTRADE_VARS, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) throw new Error(`gtrade ${res.status}`);
  const d = (await res.json()) as GtradeVars;
  return PERP_MARKETS.filter((m) => m.venue === "gtrade").map((m) => {
    const i = m.venueRef as number;
    const pair = d.pairs[i];
    const group = d.groups[Number(pair.groupIndex)];
    const override = Number(d.pairInfos.maxLeverages[i] ?? 0);
    const maxLev = (override === 0 ? Number(group.maxLeverage) : override) / 1000;
    const minLev = Number(group.minLeverage) / 1000;
    const fee = d.fees[Number(pair.feeIndex)];
    const liq = d.liquidationParams.pairs[i];
    const feeP = Number(fee.totalPositionSizeFeeP) / 1e10;
    return {
      marketId: m.id,
      venue: "gtrade" as const,
      maxLev,
      minLev,
      openFeeP: feeP,
      closeFeeP: feeP,
      minPositionUsd: Number(fee.minPositionSizeUsd) / 1e3,
      liq: {
        startP: Number(liq.startLiqThresholdP) / 1e10,
        endP: Number(liq.endLiqThresholdP) / 1e10,
        startLev: Number(liq.startLeverage) / 1000,
        endLev: Number(liq.endLeverage) / 1000,
      },
      open: maxLev >= minLev && Boolean(d.isForexOpen) && (d.tradingState ?? 0) === 0,
    };
  });
}

export async function GET() {
  if (cache && Date.now() - cache.at < 30_000) return Response.json(cache.body);
  const [lu, gt] = await Promise.allSettled([leverupTerms(), gtradeTerms()]);
  const fresh = [...(lu.status === "fulfilled" ? lu.value : []), ...(gt.status === "fulfilled" ? gt.value : [])];
  // keep the last good value for a venue whose read failed this time
  const body = cache ? [...fresh, ...cache.body.filter((o) => !fresh.some((f) => f.marketId === o.marketId))] : fresh;
  if (body.length === 0) return Response.json({ error: "Venue terms did not load." }, { status: 502 });
  cache = { at: Date.now(), body };
  return Response.json(body);
}
