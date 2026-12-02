"use client";

import { PrivyProvider, usePrivy, useWallets } from "@privy-io/react-auth";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { arbitrum, monad } from "viem/chains";
import { elysium } from "./exec/chains";

/**
 * Privy email login + one embedded wallet per user (same address on Elysium, Arbitrum, Monad).
 * The wallet is owned only by the user. The backend executes trades by forwarding the user's
 * own session token (no app-held signing key exists), so nothing can move without a live login.
 *
 * NEXT_PUBLIC_PRIVY_APP_ID   app id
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
  accessToken: () => Promise<string | null>;
};

const missing: Auth = {
  ready: true,
  authenticated: false,
  address: null,
  email: null,
  configured: false,
  login: () => window.alert("Privy is not set up yet: add NEXT_PUBLIC_PRIVY_APP_ID to .env.local and restart."),
  logout: () => {},
  accessToken: async () => null,
};

const AuthContext = createContext<Auth>(missing);
export const useAuth = () => useContext(AuthContext);

function Bridge({ children }: { children: ReactNode }) {
  const { ready, authenticated, user, login, logout, getAccessToken } = usePrivy();
  const { wallets } = useWallets();
  const embedded = wallets.find((w) => w.walletClientType === "privy") ?? null;
  const address = (embedded?.address ?? user?.wallet?.address ?? null) as `0x${string}` | null;
  const value = useMemo<Auth>(
    () => ({
      ready,
      authenticated,
      address,
      email: user?.email?.address ?? null,
      configured: true,
      login: () => login(),
      logout: () => void logout(),
      accessToken: () => getAccessToken(),
    }),
    [ready, authenticated, address, user, login, logout, getAccessToken],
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
        defaultChain: elysium,
        supportedChains: [elysium, arbitrum, monad],
      }}
    >
      <Bridge>{children}</Bridge>
    </PrivyProvider>
  );
}

/** Calls a backend route as the logged-in user. */
export async function callApi<T>(token: string | null, path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((d as { error?: string }).error ?? "Something went wrong.");
  return d as T;
}

/** Calls a streaming backend route; onLine gets each progress line. Resolves with the final line. */
export async function streamApi(token: string | null, path: string, body: unknown, onLine: (l: { stage: string; error?: string }) => void) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.body) throw new Error("No response.");
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let last: { stage: string; error?: string; hash?: string } = { stage: "error", error: "Connection lost. Check your positions before retrying." };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      last = JSON.parse(line);
      onLine(last);
    }
  }
  if (last.stage === "error") throw new Error(last.error ?? "Something went wrong.");
  return last;
}
