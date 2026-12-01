"use client";

import { createAppKit } from "@reown/appkit/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { type Config, WagmiProvider, cookieToInitialState } from "wagmi";
import { ACTIVE_CHAIN } from "../lib/chains";
import { networks, projectId, wagmiAdapter } from "../lib/wagmi";
import TermsModal from "./trade/terms-modal";

const metadata = {
  name: "Encrypted Finance",
  description: "Friday closing price markets on Robinhood Chain",
  url: typeof window !== "undefined" ? window.location.origin : "https://mondaze.xyz",
  icons: ["/favicon.png"],
};

let appKitReady = false;

function ensureAppKit() {
  if (appKitReady) return;
  // AppKit requires a Reown Cloud project id for WalletConnect relay.
  createAppKit({
    adapters: [wagmiAdapter],
    projectId: projectId || "00000000000000000000000000000000",
    networks,
    defaultNetwork: ACTIVE_CHAIN,
    metadata,
    features: {
      analytics: false,
      email: false,
      socials: false,
    },
    themeMode: "dark",
    themeVariables: {
      "--w3m-accent": "#f5f5f5",
      "--w3m-border-radius-master": "2px",
    },
  });
  appKitReady = true;
}

ensureAppKit();

export default function Providers({
  children,
  cookies,
  preview = false,
}: {
  children: ReactNode;
  cookies?: string | null;
  /** Landing embed: skip terms modal that portals over the page. */
  preview?: boolean;
}) {
  const [queryClient] = useState(() => new QueryClient());
  const initialState = cookieToInitialState(wagmiAdapter.wagmiConfig as Config, cookies);

  return (
    <WagmiProvider config={wagmiAdapter.wagmiConfig as Config} initialState={initialState}>
      <QueryClientProvider client={queryClient}>
        {children}
        {preview ? null : <TermsModal />}
      </QueryClientProvider>
    </WagmiProvider>
  );
}
