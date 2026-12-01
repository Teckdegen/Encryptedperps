import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { cookieStorage, createStorage, http } from "wagmi";
import { ACTIVE_CHAIN, robinhood } from "./chains";

export const projectId = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID ?? "";

export const networks = [robinhood] as [typeof robinhood, ...typeof robinhood[]];

export const wagmiAdapter = new WagmiAdapter({
  storage: createStorage({ storage: cookieStorage }),
  ssr: true,
  projectId: projectId || "mondaze-placeholder",
  networks,
  transports: {
    [robinhood.id]: http("https://rpc.mainnet.chain.robinhood.com"),
  },
});

export const wagmiConfig = wagmiAdapter.wagmiConfig;

export { ACTIVE_CHAIN };
