/**
 * Private perps testnet: talks to the testnet node (operators, matcher, relayer, faucet,
 * indexer; see zkperps/service/node.js) and to the chain. Proofs are made in this browser;
 * the node only ever receives finished proofs and ciphertexts.
 */
import { defineChain, erc20Abi, type Chain, type PublicClient, type WalletClient } from "viem";
import { elysiumTestnet } from "./chain";
export { elysiumTestnet };
import {
  closeAction, depositAction, initPoseidon, MerkleTree, openAction, prove, sealForSelf, withdrawAction,
  type CashNote, type Committee, type Keys, type PositionNote, type Relay, type Scan, type SolProof, type Tiers,
} from "./zk";

/** The testnet operators node (Railway). Override with NEXT_PUBLIC_TESTNET_NODE_URL, e.g. a local node. */
export const DEFAULT_NODE_URL = "https://testnet-operators-production.up.railway.app";
export const NODE_URL = (process.env.NEXT_PUBLIC_TESTNET_NODE_URL || DEFAULT_NODE_URL).replace(/\/$/, "");


export type NodeConfig = {
  network: string;
  chainId: number;
  rpc: string;
  explorer: string;
  perps: `0x${string}`;
  usdc: `0x${string}`;
  markets: string[];
  committee: Committee;
  relayer: `0x${string}`;
  relayFee: { open: string; withdraw: string };
  risk: Record<string, string>;
  maxDeposit: string;
  faucet: { usdc: string; enabled: boolean; address: `0x${string}` | null };
};

/** The chain the node runs on: the Elysium testnet, or a local chain while developing. */
const chains = new Map<number, Chain>();
export function chainOf(cfg: Pick<NodeConfig, "chainId" | "rpc">): Chain {
  if (cfg.chainId === elysiumTestnet.id) return elysiumTestnet;
  let c = chains.get(cfg.chainId);
  if (!c) {
    c = defineChain({ id: cfg.chainId, name: "Local chain", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [cfg.rpc] } }, testnet: true });
    chains.set(cfg.chainId, c);
  }
  return c;
}
export type NodePrices = {
  at: number;
  prices: string[];
  marks: string[];
  funding: string[];
  /** total open interest across all markets (USDC, 6 decimals), rounded up on chain to `step` */
  oi?: { total: string; step: string };
  /** traded notional in the last 24 hours across all markets (USDC, 6 decimals), rounded up to `step` */
  volume?: { total: string; step: string };
};
export type NodeStatus = { lastError: string | null; nextSettle: number; openBatch: number; lastSettleAt: number; vault: string };

async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${NODE_URL}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v)),
    cache: "no-store",
  }).catch(() => {
    throw new Error("Can't reach the testnet node right now. Nothing was sent; try again in a minute.");
  });
  const j = await r.json().catch(() => ({ error: `testnet node: ${r.status}` }));
  if (!r.ok) throw new Error(friendly(j.error ?? `testnet node: ${r.status}`));
  return j as T;
}

function friendly(e: string) {
  if (/one faucet drip|TooSoon/.test(e)) return "You already claimed USDC in the last 6 hours.";
  if (/UnknownRoot|BadRoot/i.test(e)) return "The chain moved on while your proof was being made. Try again.";
  if (/Spent|NullifierUsed/i.test(e)) return "That balance was already used. Wait a few seconds and try again.";
  return e;
}

/** Where users get the gas token for the Elysium testnet (run by the network, not by us). */
export const GAS_FAUCET_URL = "https://elysium.kinetiq.xyz/testnet-faucet";

export const api = {
  config: () => call<NodeConfig>("/config"),
  scan: () => call<Scan>("/scan"),
  prices: () => call<NodePrices>("/prices"),
  status: () => call<NodeStatus>("/status"),
  faucet: (address: string) => call<{ usdcTx: string }>("/faucet", { address }),
};

export const tiersOf = (c: NodeConfig): Tiers => ({
  tierSize1: BigInt(c.risk.tierSize1), tierSize2: BigInt(c.risk.tierSize2), lev0: BigInt(c.risk.lev0), lev1: BigInt(c.risk.lev1), lev2: BigInt(c.risk.lev2),
});

/* ------------------------------------------------------------------ one time setup in the browser */

type Snark = Parameters<typeof prove>[0];
let snarkPromise: Promise<Snark> | null = null;
function loadSnark(): Promise<Snark> {
  return (snarkPromise ??= new Promise((resolve, reject) => {
    const w = window as unknown as { snarkjs?: Snark };
    if (w.snarkjs) return resolve(w.snarkjs);
    const s = document.createElement("script");
    s.src = "/zk/snarkjs.min.js";
    s.async = true;
    s.onload = () => (w.snarkjs ? resolve(w.snarkjs) : reject(new Error("prover did not load")));
    s.onerror = () => {
      snarkPromise = null;
      reject(new Error("Could not load the prover. Check your connection and try again."));
    };
    document.head.appendChild(s);
  }));
}

export async function ready() {
  await Promise.all([initPoseidon(`${NODE_URL}/zk/poseidon.json`), loadSnark()]);
}

type Circuit = "deposit" | "open_order" | "close_order" | "withdraw";

// Proving files, fetched once per page and kept in memory. snarkjs given a URL would fetch both
// files again inside every proof; open and close are ~10 MB each, which was most of the wait.
const files = new Map<Circuit, Promise<{ wasm: Uint8Array; zkey: Uint8Array }>>();
const bytes = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error("Could not load the prover. Check your connection and try again.");
  return new Uint8Array(await r.arrayBuffer());
};
function filesOf(c: Circuit) {
  let p = files.get(c);
  if (!p) {
    p = Promise.all([bytes(`${NODE_URL}/zk/${c}.wasm`), bytes(`${NODE_URL}/zk/${c}.zkey`)]).then(([wasm, zkey]) => ({ wasm, zkey }));
    p.catch(() => files.delete(c)); // retry on the next use
    files.set(c, p);
  }
  return p;
}

/** Starts downloading the trading provers in the background, so the first trade does not wait on them. */
export function preloadProvers() {
  for (const c of ["open_order", "close_order"] as const) void filesOf(c).catch(() => {});
}

const proveWith = async (circuit: Circuit, input: unknown): Promise<SolProof> => prove(await loadSnark(), await filesOf(circuit), input);

export const treeOf = (scan: Scan) => new MerkleTree(scan.notes.map((n) => BigInt(n.c)));

/* ------------------------------------------------------------------ actions */

const PERPS_ABI = [
  {
    type: "function", name: "deposit", stateMutability: "nonpayable", outputs: [],
    inputs: [
      { name: "amount", type: "uint256" },
      { name: "commitment", type: "uint256" },
      { name: "p", type: "tuple", components: [{ name: "a", type: "uint256[2]" }, { name: "b", type: "uint256[2][2]" }, { name: "c", type: "uint256[2]" }, { name: "pq", type: "bytes" }] },
      { name: "ciphertext", type: "bytes" },
    ],
  },
] as const;

const toProof = (p: SolProof) => ({
  a: [BigInt(p.a[0]), BigInt(p.a[1])] as const,
  b: [[BigInt(p.b[0][0]), BigInt(p.b[0][1])], [BigInt(p.b[1][0]), BigInt(p.b[1][1])]] as const,
  c: [BigInt(p.c[0]), BigInt(p.c[1])] as const,
  pq: "0x" as const, // fast mode: the Groth16 proof alone
});

export type Step = (label: string) => void;

/** Moves USDC from the wallet into a private balance. The only action the wallet signs. */
export async function shield(wc: WalletClient, k: Keys, cfg: NodeConfig, amount: bigint, step: Step, waitTx: (h: `0x${string}`) => Promise<void>) {
  const account = wc.account!;
  step("Making your private note");
  const d = depositAction(k, amount);
  const proof = await proveWith("deposit", d.input);
  const ciphertext = await sealForSelf(k, d.note);
  step("Approving USDC");
  const approve = await wc.writeContract({ address: cfg.usdc, abi: erc20Abi, functionName: "approve", args: [cfg.perps, amount], account, chain: chainOf(cfg) });
  await waitTx(approve);
  step("Shielding");
  const hash = await wc.writeContract({
    address: cfg.perps,
    abi: PERPS_ABI,
    functionName: "deposit",
    args: [amount, d.note.commitment, toProof(proof), ciphertext],
    account,
    chain: chainOf(cfg),
  });
  await waitTx(hash);
  return hash;
}

const relayOf = (cfg: NodeConfig, kind: "open" | "withdraw"): Relay => ({ relayer: cfg.relayer, fee: BigInt(cfg.relayFee[kind]) });

export async function openPrivate(
  k: Keys, cfg: NodeConfig, scan: Scan, note: CashNote,
  o: { market: bigint; isLong: bigint; size: bigint; collateral: bigint; limit: bigint }, step: Step,
) {
  step("Sealing your order");
  const r = await openAction(k, treeOf(scan), note, o, tiersOf(cfg), cfg.committee, relayOf(cfg, "open"));
  step("Making the proof");
  const proof = await proveWith("open_order", r.input);
  step("Sending through the relayer");
  return call<{ txHash: string }>("/relay/open", {
    proof, root: r.root, nullifier: r.nullifier, orderCommitment: r.order.commitment, changeCommitment: r.change.commitment,
    forCommittee: r.forCommittee, forOwner: r.forOwner, changeCiphertext: r.changeCiphertext, fee: relayOf(cfg, "open").fee,
  });
}

export async function closePrivate(k: Keys, cfg: NodeConfig, scan: Scan, pos: PositionNote, step: Step) {
  step("Sealing your close");
  const c = await closeAction(k, treeOf(scan), pos, cfg.committee);
  step("Making the proof");
  const proof = await proveWith("close_order", c.input);
  step("Sending through the relayer");
  return call<{ txHash: string }>("/relay/close", { proof, root: c.root, nullifier: c.nullifier, orderCommitment: c.order.commitment, forCommittee: c.forCommittee, forOwner: c.forOwner });
}

export async function unshield(k: Keys, cfg: NodeConfig, scan: Scan, note: CashNote, amount: bigint, recipient: `0x${string}`, step: Step) {
  step("Preparing");
  const relay = relayOf(cfg, "withdraw");
  const x = withdrawAction(k, treeOf(scan), note, amount, recipient, relay);
  const changeCiphertext = await sealForSelf(k, x.change);
  step("Making the proof");
  const proof = await proveWith("withdraw", x.input);
  step("Sending through the relayer");
  return call<{ txHash: string }>("/relay/withdraw", { proof, root: x.root, nullifier: x.nullifier, amount, recipient, changeCommitment: x.change.commitment, changeCiphertext, fee: relay.fee });
}

const FAUCET_ABI = [
  { type: "function", name: "claim", stateMutability: "nonpayable", inputs: [], outputs: [] },
  { type: "function", name: "nextClaimAt", stateMutability: "view", inputs: [{ name: "user", type: "address" }], outputs: [{ type: "uint256" }] },
] as const;

/**
 * USDC from the faucet contract. A wallet with gas claims it itself; a wallet without gas asks
 * the node, which claims it for the wallet. Gas (HYPE) is never sent: users get it from the
 * network's own faucet (GAS_FAUCET_URL). Returns the transaction hash.
 */
export async function claimFaucet(wc: WalletClient, pc: PublicClient, cfg: NodeConfig, address: `0x${string}`): Promise<string> {
  const f = cfg.faucet.address;
  if (f) {
    const next = Number(await pc.readContract({ address: f, abi: FAUCET_ABI, functionName: "nextClaimAt", args: [address] }));
    if (next * 1000 > Date.now()) throw new Error(`You already claimed USDC. Next claim ${new Date(next * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`);
    const [gas, price] = await Promise.all([pc.getBalance({ address }), pc.getGasPrice()]);
    if (gas > 150_000n * price * 2n) {
      const hash = await wc.writeContract({ address: f, abi: FAUCET_ABI, functionName: "claim", account: wc.account!, chain: chainOf(cfg) });
      const r = await pc.waitForTransactionReceipt({ hash });
      if (r.status !== "success") throw new Error("The claim failed.");
      return hash;
    }
  }
  const r = await api.faucet(address);
  await pc.waitForTransactionReceipt({ hash: r.usdcTx as `0x${string}` }).catch(() => {});
  return r.usdcTx;
}
