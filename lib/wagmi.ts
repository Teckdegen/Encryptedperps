import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { defineChain, type AppKitNetwork } from "@reown/appkit/networks";
import { cookieStorage, createStorage, http } from "wagmi";
import { ACTIVE_CHAIN, robinhood } from "./chains";
import { elysiumTestnet as testnetChain } from "./testnet/chain";

/** Reown (WalletConnect) project id. Public by design: it ships in the browser bundle. */
export const projectId = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID || "fec710779a1c53881cac4c08c19bd33d";

/** Elysium testnet, where the private perps run. Users connect their own wallet with WalletConnect. */
export const elysiumTestnet = defineChain({ ...testnetChain, caipNetworkId: "eip155:99801", chainNamespace: "eip155" });

/** Local chain (hardhat, testnet-operators/run-local.sh), development builds only. */
export const localChain = defineChain({
  id: 31337,
  caipNetworkId: "eip155:31337",
  chainNamespace: "eip155",
  name: "Local chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } },
  testnet: true,
});

const dev = process.env.NODE_ENV !== "production";

export const networks: [AppKitNetwork, ...AppKitNetwork[]] = dev ? [elysiumTestnet, localChain, robinhood] : [elysiumTestnet, robinhood];

export const wagmiAdapter = new WagmiAdapter({
  storage: createStorage({ storage: cookieStorage }),
  ssr: true,
  projectId: projectId || "mondaze-placeholder",
  networks,
  transports: {
    [elysiumTestnet.id]: http(testnetChain.rpcUrls.default.http[0]),
    [localChain.id]: http("http://127.0.0.1:8545"),
    [robinhood.id]: http("https://rpc.mainnet.chain.robinhood.com"),
  },
});

export const wagmiConfig = wagmiAdapter.wagmiConfig;

export { ACTIVE_CHAIN };
