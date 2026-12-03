import { erc20Abi, parseUnits, type Abi, type WalletClient } from "viem";
import leverupAbi from "../abi/leverup-trading-abi.json";
import { CHAINS, publicClient } from "./chains";

/** LeverUp on Monad mainnet. Docs: https://developer-docs.leverup.xyz */
export const LEVERUP_DIAMOND = "0xea1b8E4aB7f14F7dCA68c5B214303B13078FC5ec" as const;
export const LVUSD = "0xFD44B35139Ae53FFF7d8F2A9869c503D987f00d1" as const;
/** Proxied through our API: LeverUp's CORS blocks browsers on our domain. */
const API = "/api/leverup";
const USDC = CHAINS.monad.usdc;
const ABI = leverupAbi as Abi;
const CLOSE_ABI = [
  { type: "function", name: "closeTrade", stateMutability: "nonpayable", inputs: [{ name: "positionHash", type: "bytes32" }], outputs: [] },
] as const;

type Oracle = {
  updateData: { pythPriceUpdateData: `0x${string}`[]; pythProPriceUpdateData: `0x${string}`[] };
  value: bigint;
  price: number;
};

/** Short-lived Pyth payload + MON fee for one pair. Fetch right before sending. */
async function fetchOracle(pairBase: `0x${string}`): Promise<Oracle> {
  const res = await fetch(`${API}/updates-by-position`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      pairBase,
      collateral: USDC,
      blockChain: "MONAD",
      options: { includeEncodingData: true, includeFee: true, includePrice: true, includePublishTime: false, includeEncodingDataByOracleId: false, includePriceSafety: false, allowPartial: false },
    }),
  });
  if (!res.ok) throw new Error("LeverUp price update did not load. Try again.");
  const d = (await res.json()) as {
    pythPriceUpdateData?: `0x${string}`[];
    pythProPriceUpdateData?: `0x${string}`[];
    updateFee?: string;
    verifition_fee?: string;
    pythCorePrice?: Record<string, string>;
    failures?: unknown[];
  };
  if (d.failures?.length) throw new Error("LeverUp could not price this market right now.");
  // Degen pairs price from Pyth Pro, keyed by feed id (USDC's feed is in there too), so read the
  // pair's own price from the latest-price endpoint, keyed by pairBase.
  const latest = await fetch(`${API}/pairs-latest`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pairBases: [pairBase], blockChain: "MONAD" }),
  });
  const lp = latest.ok ? ((await latest.json()) as { prices?: Record<string, string> }) : null;
  const raw = lp?.prices?.[pairBase.toLowerCase()];
  if (!raw) throw new Error("LeverUp returned no price.");
  return {
    updateData: { pythPriceUpdateData: d.pythPriceUpdateData ?? [], pythProPriceUpdateData: d.pythProPriceUpdateData ?? [] },
    value: BigInt(d.updateFee ?? "0") + BigInt(d.verifition_fee ?? "0"),
    price: Number(BigInt(raw)) / 1e18,
  };
}

async function ensureAllowance(wc: WalletClient, owner: `0x${string}`, amount: bigint) {
  const pc = publicClient("monad");
  const allowance = await pc.readContract({ address: USDC, abi: erc20Abi, functionName: "allowance", args: [owner, LEVERUP_DIAMOND] });
  if (allowance >= amount) return null;
  const hash = await wc.writeContract({ address: USDC, abi: erc20Abi, functionName: "approve", args: [LEVERUP_DIAMOND, amount], account: wc.account!, chain: CHAINS.monad.chain });
  await pc.waitForTransactionReceipt({ hash });
  return hash;
}

export async function openLeverUp(args: {
  wc: WalletClient;
  owner: `0x${string}`;
  pairBase: `0x${string}`;
  isLong: boolean;
  marginUsd: number;
  leverage: number;
  slippagePct?: number;
  takeProfit?: number;
  stopLoss?: number;
  onStep?: (step: "approve" | "open", hash?: `0x${string}`) => void;
}) {
  const { wc, owner, pairBase, isLong, marginUsd, leverage, slippagePct = 1 } = args;
  const amountIn = parseUnits(marginUsd.toFixed(6), 6); // degen pairs: open fee is 0, so amountIn is all margin
  args.onStep?.("approve");
  await ensureAllowance(wc, owner, amountIn);

  args.onStep?.("open");
  const oracle = await fetchOracle(pairBase); // late: payloads are short-lived
  const notional = marginUsd * leverage;
  const qty = BigInt(Math.floor((notional / oracle.price) * 1e10));
  const worst = oracle.price * (isLong ? 1 + slippagePct / 100 : 1 - slippagePct / 100);
  const to18 = (v?: number) => (v && v > 0 ? parseUnits(v.toFixed(8), 18) : BigInt(0));
  const hash = await wc.writeContract({
    address: LEVERUP_DIAMOND,
    abi: ABI,
    functionName: "openMarketTradeV2",
    args: [
      {
        pairBase,
        isLong,
        tokenIn: USDC,
        lvToken: LVUSD,
        amountIn,
        qty,
        price: to18(worst),
        stopLoss: to18(args.stopLoss),
        takeProfit: to18(args.takeProfit),
        broker: 0,
      },
      oracle.updateData,
      BigInt(0),
    ],
    value: oracle.value,
    account: wc.account!,
    chain: CHAINS.monad.chain,
  });
  args.onStep?.("open", hash);
  const receipt = await publicClient("monad").waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("LeverUp rejected the order.");
  return hash;
}

export type LeverUpPosition = {
  venue: "leverup";
  id: `0x${string}`;
  pairBase: `0x${string}`;
  pair: string;
  isLong: boolean;
  margin: number;
  size: number;
  entry: number;
  takeProfit: number;
  stopLoss: number;
};

export async function readLeverUpPositions(owner: `0x${string}`, pairBases: `0x${string}`[]): Promise<LeverUpPosition[]> {
  const pc = publicClient("monad");
  const lists = await Promise.all(
    pairBases.map((pairBase) => pc.readContract({ address: LEVERUP_DIAMOND, abi: ABI, functionName: "getPositionsV4", args: [owner, pairBase] })),
  );
  return (lists.flat() as {
    positionHash: `0x${string}`;
    pair: string;
    pairBase: `0x${string}`;
    isLong: boolean;
    margin: bigint;
    qty: bigint;
    entryPrice: bigint;
    stopLoss: bigint;
    takeProfit: bigint;
  }[]).map((p) => ({
    venue: "leverup" as const,
    id: p.positionHash,
    pairBase: p.pairBase,
    pair: p.pair,
    isLong: p.isLong,
    margin: Number(p.margin) / 1e18, // margin is in LVUSD (18 decimals), 1:1 with USD
    size: Number(p.qty) / 1e10,
    entry: Number(p.entryPrice) / 1e18,
    takeProfit: Number(p.takeProfit) / 1e18,
    stopLoss: Number(p.stopLoss) / 1e18,
  }));
}

export async function closeLeverUp(wc: WalletClient, owner: `0x${string}`, positionHash: `0x${string}`) {
  const hash = await wc.writeContract({ address: LEVERUP_DIAMOND, abi: CLOSE_ABI, functionName: "closeTrade", args: [positionHash], account: wc.account!, chain: CHAINS.monad.chain });
  const receipt = await publicClient("monad").waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("LeverUp rejected the close.");
  return hash;
}
