import { erc20Abi, parseUnits, zeroAddress, type WalletClient } from "viem";
import { CHAINS, publicClient } from "./chains";

/** gTrade (Gains Network) on Arbitrum. Docs: https://docs.gains.trade */
export const GTRADE_DIAMOND = "0xFF162c694eAA571f685030649814282eA457f169" as const;
const USDC = CHAINS.arbitrum.usdc;
const USDC_COLLATERAL_INDEX = 3;
const BACKEND = "https://backend-arbitrum.gains.trade";
const PRICES = "https://backend-pricing.eu.gains.trade/charts";

const TRADE_TUPLE = {
  name: "_trade",
  type: "tuple",
  components: [
    { name: "user", type: "address" },
    { name: "index", type: "uint32" },
    { name: "pairIndex", type: "uint16" },
    { name: "leverage", type: "uint24" },
    { name: "long", type: "bool" },
    { name: "isOpen", type: "bool" },
    { name: "collateralIndex", type: "uint8" },
    { name: "tradeType", type: "uint8" },
    { name: "collateralAmount", type: "uint120" },
    { name: "openPrice", type: "uint64" },
    { name: "tp", type: "uint64" },
    { name: "sl", type: "uint64" },
    { name: "isCounterTrade", type: "bool" },
    { name: "positionSizeToken", type: "uint160" },
    { name: "__placeholder", type: "uint24" },
  ],
} as const;

export const GTRADE_ABI = [
  {
    type: "function",
    name: "openTrade",
    stateMutability: "nonpayable",
    inputs: [TRADE_TUPLE, { name: "_maxSlippageP", type: "uint16" }, { name: "_referrer", type: "address" }],
    outputs: [],
  },
  {
    type: "function",
    name: "closeTradeMarket",
    stateMutability: "nonpayable",
    inputs: [
      { name: "_index", type: "uint32" },
      { name: "_expectedPrice", type: "uint64" },
    ],
    outputs: [],
  },
] as const;

/** gTrade's own oracle price for a pair: the price the order is checked against. */
export async function gtradePrice(pairIndex: number): Promise<number> {
  const res = await fetch(PRICES, { cache: "no-store" });
  if (!res.ok) throw new Error("gTrade price did not load. Try again.");
  const d = (await res.json()) as { closes: (number | null)[] };
  const p = d.closes?.[pairIndex];
  if (p == null || !Number.isFinite(p)) throw new Error("gTrade has no price for this pair right now.");
  return p;
}

const to1e10 = (v: number) => BigInt(Math.round(v * 1e10));

export async function openGtrade(args: {
  wc: WalletClient;
  owner: `0x${string}`;
  pairIndex: number;
  isLong: boolean;
  marginUsd: number;
  leverage: number;
  slippagePct?: number;
  takeProfit?: number;
  stopLoss?: number;
  onStep?: (step: "approve" | "open", hash?: `0x${string}`) => void;
}) {
  const { wc, owner, pairIndex, isLong, marginUsd, leverage, slippagePct = 1 } = args;
  const pc = publicClient("arbitrum");
  const collateral = parseUnits(marginUsd.toFixed(6), 6);

  args.onStep?.("approve");
  const allowance = await pc.readContract({ address: USDC, abi: erc20Abi, functionName: "allowance", args: [owner, GTRADE_DIAMOND] });
  if (allowance < collateral) {
    const h = await wc.writeContract({ address: USDC, abi: erc20Abi, functionName: "approve", args: [GTRADE_DIAMOND, collateral], account: wc.account!, chain: CHAINS.arbitrum.chain });
    await pc.waitForTransactionReceipt({ hash: h });
  }

  args.onStep?.("open");
  const price = await gtradePrice(pairIndex);
  const hash = await wc.writeContract({
    address: GTRADE_DIAMOND,
    abi: GTRADE_ABI,
    functionName: "openTrade",
    args: [
      {
        user: owner,
        index: 0,
        pairIndex,
        leverage: Math.round(leverage * 1000),
        long: isLong,
        isOpen: true,
        collateralIndex: USDC_COLLATERAL_INDEX,
        tradeType: 0, // market
        collateralAmount: collateral,
        openPrice: to1e10(price),
        tp: args.takeProfit ? to1e10(args.takeProfit) : BigInt(0),
        sl: args.stopLoss ? to1e10(args.stopLoss) : BigInt(0),
        isCounterTrade: false,
        positionSizeToken: BigInt(0),
        __placeholder: 0,
      },
      Math.round(slippagePct * 1000), // 1e3 precision: 1000 = 1%
      zeroAddress,
    ],
    account: wc.account!,
    chain: CHAINS.arbitrum.chain,
  });
  args.onStep?.("open", hash);
  const receipt = await pc.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("gTrade rejected the order.");
  // gTrade fills in a second step once its oracle answers (usually a few seconds).
  return hash;
}

export type GtradePosition = {
  venue: "gtrade";
  id: number;
  pairIndex: number;
  isLong: boolean;
  margin: number;
  leverage: number;
  entry: number;
  takeProfit: number;
  stopLoss: number;
};

export async function fetchGtradePositions(owner: `0x${string}`): Promise<GtradePosition[]> {
  const res = await fetch(`${BACKEND}/open-trades/${owner}`, { cache: "no-store" });
  if (!res.ok) throw new Error("gTrade positions did not load.");
  const rows = (await res.json()) as {
    trade: { index: string; pairIndex: string; leverage: string; long: boolean; isOpen: boolean; collateralIndex: string; tradeType: string; collateralAmount: string; openPrice: string; tp: string; sl: string };
  }[];
  return rows
    .filter((r) => r.trade.isOpen && r.trade.tradeType === "0" && Number(r.trade.collateralIndex) === USDC_COLLATERAL_INDEX)
    .map((r) => ({
      venue: "gtrade" as const,
      id: Number(r.trade.index),
      pairIndex: Number(r.trade.pairIndex),
      isLong: r.trade.long,
      margin: Number(r.trade.collateralAmount) / 1e6,
      leverage: Number(r.trade.leverage) / 1000,
      entry: Number(r.trade.openPrice) / 1e10,
      takeProfit: Number(r.trade.tp) / 1e10,
      stopLoss: Number(r.trade.sl) / 1e10,
    }));
}

export async function closeGtrade(wc: WalletClient, owner: `0x${string}`, index: number, pairIndex: number) {
  const price = await gtradePrice(pairIndex);
  const pc = publicClient("arbitrum");
  const hash = await wc.writeContract({ address: GTRADE_DIAMOND, abi: GTRADE_ABI, functionName: "closeTradeMarket", args: [index, to1e10(price)], account: wc.account!, chain: CHAINS.arbitrum.chain });
  const receipt = await pc.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("gTrade rejected the close.");
  return hash;
}
