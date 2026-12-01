import { createPublicClient, erc20Abi, http, type PublicClient } from "viem";
import { arbitrum, monad } from "viem/chains";

/** The two chains orders execute on. One Privy wallet = the same address on both. */
export type ChainKey = "arbitrum" | "monad";

export const CHAINS = {
  arbitrum: {
    key: "arbitrum" as const,
    chain: arbitrum,
    name: "Arbitrum",
    gasSymbol: "ETH",
    usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831" as const,
    explorer: "https://arbiscan.io",
    /** keep at least this much native gas before opening a trade */
    minGas: 0.0002,
  },
  monad: {
    key: "monad" as const,
    chain: monad,
    name: "Monad",
    gasSymbol: "MON",
    usdc: "0x754704Bc059F8C67012fEd69BC8A327a5aafb603" as const,
    explorer: "https://monadvision.com",
    minGas: 2,
  },
};

export const chainKeyForId = (id: number): ChainKey => (id === monad.id ? "monad" : "arbitrum");
export const USDC_DECIMALS = 6;

const clients = new Map<ChainKey, PublicClient>();
export function publicClient(key: ChainKey): PublicClient {
  let c = clients.get(key);
  if (!c) {
    c = createPublicClient({ chain: CHAINS[key].chain, transport: http() }) as PublicClient;
    clients.set(key, c);
  }
  return c;
}

export type Balances = Record<ChainKey, { usdc: number; gas: number }>;

export async function readBalances(address: `0x${string}`): Promise<Balances> {
  const read = async (key: ChainKey) => {
    const c = publicClient(key);
    const [usdc, gas] = await Promise.all([
      c.readContract({ address: CHAINS[key].usdc, abi: erc20Abi, functionName: "balanceOf", args: [address] }),
      c.getBalance({ address }),
    ]);
    return { usdc: Number(usdc) / 10 ** USDC_DECIMALS, gas: Number(gas) / 1e18 };
  };
  const [arbitrumBal, monadBal] = await Promise.all([read("arbitrum"), read("monad")]);
  return { arbitrum: arbitrumBal, monad: monadBal };
}
