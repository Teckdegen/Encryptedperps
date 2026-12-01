import type { WalletClient } from "viem";
import { CHAINS, publicClient, type ChainKey } from "./chains";

/**
 * Relay (relay.link): cross-chain swaps between Elysium and the venue chains, in one step
 * (e.g. HYPE on Elysium -> exactly N USDC on Monad, with a little MON for gas).
 */
const API = "https://api.relay.link";

type Step = {
  id: string;
  kind: "transaction" | "signature";
  items: { status: string; data: { to: `0x${string}`; data: `0x${string}`; value: string; chainId: number }; check?: { endpoint: string } }[];
};

export type RelayQuote = {
  steps: Step[];
  /** raw amounts (token units) */
  amountInRaw: bigint;
  amountOutRaw: bigint;
  amountIn: number;
  amountOut: number;
  amountInUsd: number;
  gasTopupUsd: number;
  feeUsd: number;
};

export async function relayQuote(args: {
  user: `0x${string}`;
  from: ChainKey;
  to: ChainKey;
  fromCurrency: `0x${string}`;
  toCurrency: `0x${string}`;
  /** raw units of the input (EXACT_INPUT) or output (EXACT_OUTPUT) token */
  amount: bigint;
  exact: "input" | "output";
  topupGas?: boolean;
}): Promise<RelayQuote> {
  const res = await fetch(`${API}/quote`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(process.env.RELAY_API_KEY ? { "x-api-key": process.env.RELAY_API_KEY } : {}) },
    body: JSON.stringify({
      user: args.user,
      recipient: args.user,
      originChainId: CHAINS[args.from].chain.id,
      destinationChainId: CHAINS[args.to].chain.id,
      originCurrency: args.fromCurrency,
      destinationCurrency: args.toCurrency,
      amount: args.amount.toString(),
      tradeType: args.exact === "input" ? "EXACT_INPUT" : "EXACT_OUTPUT",
      topupGas: Boolean(args.topupGas),
    }),
  });
  const d = await res.json();
  if (!res.ok || !d.steps) throw new Error(d?.message ?? "No route for this amount right now.");
  const fees = d.fees ?? {};
  return {
    steps: d.steps,
    amountInRaw: BigInt(d.details?.currencyIn?.amount ?? "0"),
    amountOutRaw: BigInt(d.details?.currencyOut?.amount ?? "0"),
    amountIn: Number(d.details?.currencyIn?.amountFormatted ?? 0),
    amountOut: Number(d.details?.currencyOut?.amountFormatted ?? 0),
    amountInUsd: Number(d.details?.currencyIn?.amountUsd ?? 0),
    gasTopupUsd: Number(d.details?.currencyGasTopup?.amountUsd ?? 0),
    feeUsd: Number(fees.relayerService?.amountUsd ?? 0) + Number(fees.gas?.amountUsd ?? 0) + Number(fees.app?.amountUsd ?? 0),
  };
}

/** Sends every Relay step from the origin chain and waits until the funds have landed. */
export async function relayExecute(args: { quote: RelayQuote; from: ChainKey; wc: WalletClient }) {
  const pc = publicClient(args.from);
  const account = args.wc.account!;
  for (const step of args.quote.steps) {
    if (step.kind !== "transaction") throw new Error("Unsupported route step.");
    for (const item of step.items) {
      if (item.status === "complete") continue;
      const hash = await args.wc.sendTransaction({
        to: item.data.to,
        data: item.data.data,
        value: BigInt(item.data.value ?? "0"),
        account,
        chain: CHAINS[args.from].chain,
      });
      const receipt = await pc.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("A transaction failed.");
      if (item.check) await waitForRelay(item.check.endpoint);
    }
  }
}

async function waitForRelay(endpoint: string) {
  const deadline = Date.now() + 4 * 60_000;
  while (Date.now() < deadline) {
    const res = await fetch(`${API}${endpoint}`);
    if (res.ok) {
      const d = (await res.json()) as { status?: string };
      if (d.status === "success") return;
      if (d.status === "failure" || d.status === "refund") throw new Error(d.status === "refund" ? "The order could not be funded; your balance was refunded." : "Funding failed.");
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("This is taking longer than usual. Your funds are safe; check again in a few minutes.");
}
