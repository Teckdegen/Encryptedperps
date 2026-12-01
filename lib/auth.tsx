"use client";

import { PrivyProvider, usePrivy, useWallets } from "@privy-io/react-auth";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { createWalletClient, custom, type WalletClient } from "viem";
import { arbitrum, monad } from "viem/chains";
import { CHAINS, type ChainKey } from "./exec/chains";

/**
 * Privy email login + one embedded wallet per user (same address on Arbitrum and Monad).
 * The user signs every transaction in Privy's confirm screen; nothing is signed server-side.
 * Needs NEXT_PUBLIC_PRIVY_APP_ID (dashboard.privy.io).
 */
export const PRIVY_APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "";

type Auth = {
  ready: boolean;
  authenticated: boolean;
  address: `0x${string}` | null;
  email: string | null;
  configured: boolean;
  login: () => void;
  logout: () => void;
  /** viem wallet client for the embedded wallet, switched to the given chain */
  walletClient: (chain: ChainKey) => Promise<WalletClient>;
};

const missing: Auth = {
  ready: true,
  authenticated: false,
  address: null,
  email: null,
  configured: false,
  login: () => window.alert("Privy is not set up yet: add NEXT_PUBLIC_PRIVY_APP_ID to .env.local and restart."),
  logout: () => {},
  walletClient: () => Promise.reject(new Error("Log in first.")),
};

const AuthContext = createContext<Auth>(missing);
export const useAuth = () => useContext(AuthContext);

function Bridge({ children }: { children: ReactNode }) {
  const { ready, authenticated, user, login, logout } = usePrivy();
  const { wallets } = useWallets();
  const embedded = wallets.find((w) => w.walletClientType === "privy") ?? null;
  const address = (embedded?.address ?? user?.wallet?.address ?? null) as `0x${string}` | null;

  const walletClient = useCallback(
    async (key: ChainKey) => {
      if (!embedded) throw new Error("Your wallet is still being created. Try again in a moment.");
      const chain = CHAINS[key].chain;
      await embedded.switchChain(chain.id);
      const provider = await embedded.getEthereumProvider();
      return createWalletClient({ account: embedded.address as `0x${string}`, chain, transport: custom(provider) });
    },
    [embedded],
  );

  const value = useMemo<Auth>(
    () => ({
      ready,
      authenticated,
      address,
      email: user?.email?.address ?? null,
      configured: true,
      login: () => login(),
      logout: () => void logout(),
      walletClient,
    }),
    [ready, authenticated, address, user, login, logout, walletClient],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  if (!PRIVY_APP_ID) return <>{children}</>;
  return (
    <PrivyProvider
      appId={PRIVY_APP_ID}
      config={{
        loginMethods: ["email"],
        appearance: { theme: "dark", accentColor: "#f5f2ee", logo: "/logo.png", walletChainType: "ethereum-only" },
        embeddedWallets: { ethereum: { createOnLogin: "all-users" } },
        defaultChain: arbitrum,
        supportedChains: [arbitrum, monad],
      }}
    >
      <Bridge>{children}</Bridge>
    </PrivyProvider>
  );
}
