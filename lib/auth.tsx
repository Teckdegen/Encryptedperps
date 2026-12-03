"use client";

import { PrivyProvider, usePrivy, useWallets } from "@privy-io/react-auth";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { createWalletClient, custom, type WalletClient } from "viem";
import { arbitrum, monad } from "viem/chains";
import { CHAINS, elysium, type ChainKey } from "./exec/chains";

/**
 * Privy email login + one embedded wallet per user (same address on Elysium, Arbitrum, Monad).
 * The wallet is owned only by the user and signs in their browser, headless: no wallet popups
 * (showWalletUIs: false). No app secret or server key exists that could move funds.
 *
 * NEXT_PUBLIC_PRIVY_APP_ID   app id (the only Privy setting needed)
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
  /** silent signer for the user's embedded wallet on a chain */
  walletFor: (chain: ChainKey) => Promise<WalletClient>;
};

const missing: Auth = {
  ready: true,
  authenticated: false,
  address: null,
  email: null,
  configured: false,
  login: () => window.alert("Privy is not set up yet: add NEXT_PUBLIC_PRIVY_APP_ID to .env.local and restart."),
  logout: () => {},
  walletFor: () => Promise.reject(new Error("Log in first.")),
};

const AuthContext = createContext<Auth>(missing);
export const useAuth = () => useContext(AuthContext);

function Bridge({ children }: { children: ReactNode }) {
  const { ready, authenticated, user, login, logout } = usePrivy();
  const { wallets } = useWallets();
  const embedded = wallets.find((w) => w.walletClientType === "privy") ?? null;
  const address = (embedded?.address ?? user?.wallet?.address ?? null) as `0x${string}` | null;

  const walletFor = useCallback(
    async (key: ChainKey) => {
      if (!embedded) throw new Error("Your wallet is still being set up. Try again in a moment.");
      const chain = CHAINS[key].chain;
      await embedded.switchChain(chain.id);
      const provider = await embedded.getEthereumProvider();
      // switchChain can resolve before the provider reports the new chain; viem then refuses the
      // transaction ("current chain ... does not match target chain") after funds were already
      // bridged. Wait until the provider is really on the target chain, nudging it if needed.
      const onTarget = async () => Number(await provider.request({ method: "eth_chainId" })) === chain.id;
      for (let i = 0; !(await onTarget()); i++) {
        if (i >= 40) throw new Error(`Could not switch your wallet to ${CHAINS[key].name}. Your funds are safe; try again.`);
        if (i % 8 === 7) {
          await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: `0x${chain.id.toString(16)}` }] }).catch(() => embedded.switchChain(chain.id));
        }
        await new Promise((r) => setTimeout(r, 250));
      }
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
      walletFor,
    }),
    [ready, authenticated, address, user, login, logout, walletFor],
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
        embeddedWallets: { ethereum: { createOnLogin: "all-users" }, showWalletUIs: false },
        defaultChain: elysium,
        supportedChains: [elysium, arbitrum, monad],
      }}
    >
      <Bridge>{children}</Bridge>
    </PrivyProvider>
  );
}
