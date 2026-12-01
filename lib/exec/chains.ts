import { createPublicClient, defineChain, erc20Abi, http, type PublicClient } from "viem";
import { arbitrum, monad } from "viem/chains";

/**
 * Users hold funds only on Elysium (HYPE or USDC). Trades execute on Arbitrum (gTrade) and
 * Monad (LeverUp); the backend converts Elysium funds into collateral there when a position opens.
 * One Privy wallet = the same address on all three chains.
 */
export const elysium = defineChain({
  id: 99901,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: [process.env.ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz"] } },
  blockExplorers: { default: { name: "Elysium Explorer", url: "https://elysium.kinetiq.xyz/explorer" } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
});

export type ChainKey = "elysium" | "arbitrum" | "monad";
export type VenueChainKey = Exclude<ChainKey, "elysium">;

export const NATIVE = "0x0000000000000000000000000000000000000000" as const;

export const CHAINS = {
  elysium: {
    key: "elysium" as const,
    chain: elysium,
    name: "Elysium",
    gasSymbol: "HYPE",
    usdc: "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65" as const,
    explorer: "https://elysium.kinetiq.xyz/explorer",
    rpc: process.env.ELYSIUM_RPC_URL || undefined,
    minGas: 0.002,
  },
  arbitrum: {
    key: "arbitrum" as const,
    chain: arbitrum,
    name: "Arbitrum",
    gasSymbol: "ETH",
    usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831" as const,
    explorer: "https://arbiscan.io",
    rpc: process.env.ARBITRUM_RPC_URL || undefined,
    minGas: 0.0002,
  },
  monad: {
    key: "monad" as const,
    chain: monad,
    name: "Monad",
    gasSymbol: "MON",
    usdc: "0x754704Bc059F8C67012fEd69BC8A327a5aafb603" as const,
    explorer: "https://monadvision.com",
    rpc: process.env.MONAD_RPC_URL || undefined,
    minGas: 2,
  },
};

export const USDC_DECIMALS = 6;

const clients = new Map<ChainKey, PublicClient>();
export function publicClient(key: ChainKey): PublicClient {
  let c = clients.get(key);
  if (!c) {
    c = createPublicClient({ chain: CHAINS[key].chain, transport: http(CHAINS[key].rpc) }) as PublicClient;
    clients.set(key, c);
  }
  return c;
}

export type ChainBalance = { usdc: number; gas: number };
export type Balances = Record<ChainKey, ChainBalance>;

export async function readChainBalance(key: ChainKey, address: `0x${string}`): Promise<ChainBalance> {
  const c = publicClient(key);
  const [usdc, gas] = await Promise.all([
    c.readContract({ address: CHAINS[key].usdc, abi: erc20Abi, functionName: "balanceOf", args: [address] }),
    c.getBalance({ address }),
  ]);
  return { usdc: Number(usdc) / 10 ** USDC_DECIMALS, gas: Number(gas) / 1e18 };
}

export async function readBalances(address: `0x${string}`): Promise<Balances> {
  const [e, a, m] = await Promise.all([readChainBalance("elysium", address), readChainBalance("arbitrum", address), readChainBalance("monad", address)]);
  return { elysium: e, arbitrum: a, monad: m };
}
