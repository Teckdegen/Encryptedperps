"use client";

import { useAppKit } from "@reown/appkit/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createWalletClient, http, type Chain, type WalletClient } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { useAccount, useConfig, useConnect, useDisconnect } from "wagmi";
import { getAccount, getWalletClient, switchChain } from "wagmi/actions";
import { projectId } from "./wagmi";

/**
 * The user's own wallet, connected with WalletConnect (Reown AppKit, see app/providers.tsx):
 * a browser extension or a mobile wallet. It signs in the user's wallet only; no app secret or
 * server key exists that could move funds.
 *
 * NEXT_PUBLIC_REOWN_PROJECT_ID   WalletConnect project id (needed for mobile wallets and QR)
 * NEXT_PUBLIC_DEV_WALLET=1       local development only: a throwaway wallet kept in this browser,
 *                                for testing against a local chain. Ignored off localhost.
 */
const DEV_WALLET = process.env.NEXT_PUBLIC_DEV_WALLET === "1";
const HAS_PROJECT_ID = Boolean(projectId);

/** The private account key is kept per browser tab (see app/trade/perp/account.tsx); forget it on disconnect. */
function forgetPrivateAccounts() {
  for (const k of Object.keys(window.sessionStorage)) if (k.startsWith("ef:acct:")) window.sessionStorage.removeItem(k);
}

type Auth = {
  ready: boolean;
  authenticated: boolean;
  address: `0x${string}` | null;
  /** a short label for the connected wallet */
  email: string | null;
  configured: boolean;
  /** true when signing needs no prompt (dev wallet); external wallets ask the user each time */
  silentSign: boolean;
  login: () => void;
  logout: () => void;
  /** signer for the user's wallet on a chain (switches the wallet to it first) */
  walletOn: (chain: Chain) => Promise<WalletClient>;
};

const missing: Auth = {
  ready: true,
  authenticated: false,
  address: null,
  email: null,
  configured: false,
  silentSign: false,
  login: () => {},
  logout: () => {},
  walletOn: () => Promise.reject(new Error("Connect a wallet first.")),
};

const AuthContext = createContext<Auth>(missing);
export const useAuth = () => useContext(AuthContext);

function WalletBridge({ children }: { children: ReactNode }) {
  const config = useConfig();
  const { address, status, connector } = useAccount();
  const { open } = useAppKit();
  const { disconnect } = useDisconnect();
  const { connectors, connect } = useConnect();
  // Without a WalletConnect project id the wallet list cannot load, so connect the browser's own
  // wallet (MetaMask, Rabby, ...) directly when there is one.
  const login = useCallback(() => {
    const injected = connectors.find((c) => c.type === "injected");
    if (!HAS_PROJECT_ID && injected && typeof window !== "undefined" && "ethereum" in window) connect({ connector: injected });
    else void open({ view: "Connect" });
  }, [connectors, connect, open]);

  const walletOn = useCallback(
    async (chain: Chain) => {
      if (!getAccount(config).address) throw new Error("Connect a wallet first.");
      if (getAccount(config).chainId !== chain.id) {
        await switchChain(config, { chainId: chain.id }).catch((e: Error) => {
          throw new Error(/rejected|denied/i.test(e.message) ? `Switch your wallet to ${chain.name} to continue.` : `Could not switch your wallet to ${chain.name}. Add it in your wallet and try again.`);
        });
      }
      return (await getWalletClient(config, { chainId: chain.id })) as WalletClient;
    },
    [config],
  );

  const value = useMemo<Auth>(
    () => ({
      ready: status !== "reconnecting" && status !== "connecting",
      authenticated: status === "connected" && Boolean(address),
      address: address ?? null,
      email: connector?.name ?? null,
      configured: true,
      silentSign: false,
      login,
      logout: () => (forgetPrivateAccounts(), disconnect()),
      walletOn,
    }),
    [status, address, connector, login, disconnect, walletOn],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const DEV_KEY = "ef:devWallet";
const isLocal = () => typeof window !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);

/** Local development only: a throwaway key in localStorage instead of a real wallet. */
function DevBridge({ children }: { children: ReactNode }) {
  const [key, setKey] = useState<`0x${string}` | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      if (isLocal()) setKey((window.localStorage.getItem(DEV_KEY) as `0x${string}` | null) || null);
      setReady(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, []);
  const account = useMemo(() => (key ? privateKeyToAccount(key) : null), [key]);
  const value = useMemo<Auth>(
    () => ({
      ready,
      authenticated: Boolean(account),
      address: account?.address ?? null,
      email: account ? "Local dev wallet" : null,
      configured: true,
      silentSign: true,
      login: () => {
        if (!isLocal()) return window.alert("The dev wallet only works on localhost.");
        const k = (window.localStorage.getItem(DEV_KEY) as `0x${string}` | null) || generatePrivateKey();
        window.localStorage.setItem(DEV_KEY, k);
        setKey(k);
      },
      logout: () => (forgetPrivateAccounts(), setKey(null)),
      walletOn: async (chain: Chain) => {
        if (!account) throw new Error("Connect a wallet first.");
        return createWalletClient({ account, chain, transport: http(chain.rpcUrls.default.http[0]) });
      },
    }),
    [ready, account],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Must sit inside app/providers.tsx (wagmi + AppKit). */
export function AuthProvider({ children }: { children: ReactNode }) {
  if (DEV_WALLET) return <DevBridge>{children}</DevBridge>;
  return <WalletBridge>{children}</WalletBridge>;
}
