import type { WalletClient } from "viem";
import type { PerpMarket } from "../hl";
import { CHAINS, readBalances, type ChainKey } from "./chains";
import { openGtrade } from "./gtrade";
import { openLeverUp } from "./leverup";
import { executeBridge, quoteBridge } from "./relay";

export type FlowStepId = "bridge" | "approve" | "open";
export type FlowStep = { id: FlowStepId; label: string; status: "todo" | "active" | "done" | "error"; hash?: `0x${string}`; chain?: ChainKey };

export const venueChain = (m: PerpMarket): ChainKey => (m.venue === "leverup" ? "monad" : "arbitrum");
const other = (c: ChainKey): ChainKey => (c === "monad" ? "arbitrum" : "monad");

/** Gas top-up Relay adds on the destination chain (its default is about $2). */
const TOPUP_BUFFER_USD = 2.5;

export type OpenPlan = {
  chain: ChainKey;
  /** USDC to move from the other chain first, or 0 */
  bridgeUsd: number;
  bridgeFrom: ChainKey;
  /** reason the order cannot go ahead, if any */
  blocker: string | null;
};

/** Decide what has to happen before the order can be sent. */
export async function planOpen(market: PerpMarket, marginUsd: number, owner: `0x${string}`): Promise<OpenPlan> {
  const chain = venueChain(market);
  const from = other(chain);
  const b = await readBalances(owner);
  const here = b[chain];
  const there = b[from];
  const needGas = here.gas < CHAINS[chain].minGas;
  const shortfall = Math.max(0, marginUsd - here.usdc);

  if (shortfall === 0 && !needGas) return { chain, bridgeUsd: 0, bridgeFrom: from, blocker: null };

  // move what is missing (plus the gas top-up, which Relay pays out of the transfer) from the other chain
  // Relay takes its gas top-up (≈$2) and a small fee out of the amount, so send a little extra.
  const bridgeUsd = Math.ceil((shortfall + TOPUP_BUFFER_USD + 0.5) * 1.01 * 100) / 100;
  if (there.usdc >= bridgeUsd && there.gas >= CHAINS[from].minGas) return { chain, bridgeUsd, bridgeFrom: from, blocker: null };

  const name = CHAINS[chain].name;
  if (shortfall > 0)
    return {
      chain,
      bridgeUsd: 0,
      bridgeFrom: from,
      blocker: `Not enough USDC. You have $${(here.usdc + there.usdc).toFixed(2)} across Arbitrum and Monad; this order needs $${marginUsd.toFixed(2)} on ${name}. Deposit more first.`,
    };
  return { chain, bridgeUsd: 0, bridgeFrom: from, blocker: `You need a little ${CHAINS[chain].gasSymbol} on ${name} for gas. Deposit some, or deposit USDC on ${CHAINS[from].name} so the app can bridge it with gas included.` };
}

export async function openPosition(args: {
  market: PerpMarket;
  side: "long" | "short";
  marginUsd: number;
  leverage: number;
  takeProfit?: number;
  stopLoss?: number;
  owner: `0x${string}`;
  walletClient: (c: ChainKey) => Promise<WalletClient>;
  plan: OpenPlan;
  update: (id: FlowStepId, patch: Partial<FlowStep>) => void;
}) {
  const { market, plan, owner, update } = args;

  if (plan.bridgeUsd > 0) {
    update("bridge", { status: "active", chain: plan.bridgeFrom });
    const wc = await args.walletClient(plan.bridgeFrom);
    const quote = await quoteBridge({ from: plan.bridgeFrom, to: plan.chain, amountUsd: plan.bridgeUsd, address: owner, topupGas: true });
    await executeBridge({ quote, from: plan.bridgeFrom, wc, owner, onTx: (hash) => update("bridge", { hash }) });
    update("bridge", { status: "done" });
  }

  const wc = await args.walletClient(plan.chain);
  const onStep = (step: "approve" | "open", hash?: `0x${string}`) => {
    if (step === "approve" && !hash) update("approve", { status: "active", chain: plan.chain });
    if (step === "open" && !hash) {
      update("approve", { status: "done" });
      update("open", { status: "active", chain: plan.chain });
    }
    if (hash) update(step, { hash });
  };
  const common = {
    wc,
    owner,
    isLong: args.side === "long",
    marginUsd: args.marginUsd,
    leverage: args.leverage,
    takeProfit: args.takeProfit,
    stopLoss: args.stopLoss,
    onStep,
  };
  const hash =
    market.venue === "leverup"
      ? await openLeverUp({ ...common, pairBase: market.venueRef as `0x${string}` })
      : await openGtrade({ ...common, pairIndex: market.venueRef as number });
  update("open", { status: "done", hash });
  return hash;
}
