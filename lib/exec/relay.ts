import { parseUnits, type WalletClient } from "viem";
import { CHAINS, publicClient, type ChainKey } from "./chains";

/** Relay (relay.link) bridge: USDC → USDC between Arbitrum and Monad, with destination gas top-up. */
const API = "https://api.relay.link";

type Step = {
  id: string;
  kind: "transaction" | "signature";
  items: { status: string; data: { to: `0x${string}`; data: `0x${string}`; value: string; chainId: number }; check?: { endpoint: string } }[];
};
export type BridgeQuote = {
  steps: Step[];
  amountIn: number;
  amountOut: number;
  gasTopupUsd: number;
  feeUsd: number;
  seconds: number;
};

export async function quoteBridge(args: { from: ChainKey; to: ChainKey; amountUsd: number; address: `0x${string}`; topupGas: boolean }): Promise<BridgeQuote> {
  const res = await fetch(`${API}/quote`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      user: args.address,
      recipient: args.address,
      originChainId: CHAINS[args.from].chain.id,
      destinationChainId: CHAINS[args.to].chain.id,
      originCurrency: CHAINS[args.from].usdc,
      destinationCurrency: CHAINS[args.to].usdc,
      amount: parseUnits(args.amountUsd.toFixed(6), 6).toString(),
      tradeType: "EXACT_INPUT",
      topupGas: args.topupGas,
    }),
  });
  const d = await res.json();
  if (!res.ok || !d.steps) throw new Error(d?.message ?? "Relay could not quote this transfer.");
  const fees = d.fees ?? {};
  return {
    steps: d.steps,
    amountIn: Number(d.details?.currencyIn?.amountFormatted ?? args.amountUsd),
    amountOut: Number(d.details?.currencyOut?.amountFormatted ?? 0),
    gasTopupUsd: Number(d.details?.currencyGasTopup?.amountUsd ?? 0),
    feeUsd: Number(fees.relayerService?.amountUsd ?? 0) + Number(fees.gas?.amountUsd ?? 0) + Number(fees.app?.amountUsd ?? 0),
    seconds: Number(d.details?.timeEstimate ?? 0),
  };
}

/** Sends each Relay step from the origin chain and waits until the funds land. */
export async function executeBridge(args: { quote: BridgeQuote; from: ChainKey; wc: WalletClient; owner: `0x${string}`; onTx?: (hash: `0x${string}`) => void }) {
  const pc = publicClient(args.from);
  for (const step of args.quote.steps) {
    if (step.kind !== "transaction") throw new Error("This transfer needs a signature step the app does not support yet.");
    for (const item of step.items) {
      if (item.status === "complete") continue;
      const hash = await args.wc.sendTransaction({
        to: item.data.to,
        data: item.data.data,
        value: BigInt(item.data.value ?? "0"),
        account: args.owner,
        chain: CHAINS[args.from].chain,
      });
      args.onTx?.(hash);
      const receipt = await pc.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The bridge transaction failed.");
      if (item.check) await waitForRelay(item.check.endpoint);
    }
  }
}

async function waitForRelay(endpoint: string) {
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    const res = await fetch(`${API}${endpoint}`);
    if (res.ok) {
      const d = (await res.json()) as { status?: string };
      if (d.status === "success") return;
      if (d.status === "failure" || d.status === "refund") throw new Error(`Relay transfer ${d.status === "refund" ? "was refunded" : "failed"}.`);
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw new Error("The bridge is taking longer than usual. Your funds are safe; check again in a few minutes.");
}
