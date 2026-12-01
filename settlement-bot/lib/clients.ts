import {
  createPublicClient,
  createWalletClient,
  fallback,
  http,
  type Chain,
  type Hex,
  type PublicClient,
  type Transport,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { chainId, keeperPrivateKey, rpcUrls } from "./config";

/** Canonical Multicall3 — present on Robinhood mainnet + testnet. */
const MULTICALL3_ADDRESS = "0xcA11bde05977b3631167028862bE2a173976CA11" as const;

const robinhoodMainnet = {
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.mainnet.chain.robinhood.com"] },
  },
  contracts: {
    multicall3: {
      address: MULTICALL3_ADDRESS,
      blockCreated: 0,
    },
  },
} as const satisfies Chain;

const robinhoodTestnet = {
  id: 46630,
  name: "Robinhood Chain Testnet",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.testnet.chain.robinhood.com"] },
  },
  contracts: {
    multicall3: {
      address: MULTICALL3_ADDRESS,
      blockCreated: 0,
    },
  },
} as const satisfies Chain;

function chainForId(id: number): Chain {
  if (id === robinhoodMainnet.id) return robinhoodMainnet;
  if (id === robinhoodTestnet.id) return robinhoodTestnet;
  return {
    id,
    name: `chain-${id}`,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: rpcUrls() } },
  } as Chain;
}

/** Build a public client with primary + backup RPCs (viem fallback transport). */
export function createSettlerPublicClient(): PublicClient {
  const urls = rpcUrls();
  if (!urls.length) throw new Error("No RPC URLs configured");

  const transports: Transport[] = urls.map((url) =>
    http(url, {
      timeout: 20_000,
      retryCount: 2,
      retryDelay: 400,
    }),
  );

  return createPublicClient({
    chain: chainForId(chainId()),
    transport: transports.length === 1 ? transports[0]! : fallback(transports, { rank: false }),
  });
}

export function createSettlerWalletClient(): WalletClient | null {
  const key = keeperPrivateKey();
  if (!key) return null;
  const account = privateKeyToAccount(key);
  const urls = rpcUrls();
  const transports: Transport[] = urls.map((url) =>
    http(url, { timeout: 30_000, retryCount: 2 }),
  );
  return createWalletClient({
    account,
    chain: chainForId(chainId()),
    transport: transports.length === 1 ? transports[0]! : fallback(transports, { rank: false }),
  });
}

export type RpcProbe = { url: string; ok: boolean; blockNumber?: string; error?: string };

/** Probe each RPC independently (for status / debugging). */
export async function probeRpcs(): Promise<RpcProbe[]> {
  const out: RpcProbe[] = [];
  for (const url of rpcUrls()) {
    try {
      const client = createPublicClient({
        chain: chainForId(chainId()),
        transport: http(url, { timeout: 12_000 }),
      });
      const block = await client.getBlockNumber();
      out.push({ url, ok: true, blockNumber: block.toString() });
    } catch (err) {
      out.push({
        url,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return out;
}

export function walletAddress(key?: Hex | null): string | null {
  const pk = key ?? keeperPrivateKey();
  if (!pk) return null;
  return privateKeyToAccount(pk).address;
}
