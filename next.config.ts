import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";
/** Private perps testnet node (Railway). */
const testnetNode = new URL(process.env.NEXT_PUBLIC_TESTNET_NODE_URL || "https://testnet-operators-production.up.railway.app").origin;

/**
 * Content Security Policy. Covers WalletConnect / Reown (wallet connection), Hyperliquid
 * market data, and the chain the private perps run on.
 */
const csp = [
  "default-src 'self'",
  // wasm-unsafe-eval: the private perps prover compiles WebAssembly in the browser
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com https://fonts.reown.com",
  "img-src 'self' data: blob: https:",
  [
    "connect-src 'self'",
    "https://explorer-api.walletconnect.com",
    "wss://relay.walletconnect.com wss://relay.walletconnect.org wss://www.walletlink.org https://cca-lite.coinbase.com",
    "https://*.walletconnect.com https://*.walletconnect.org wss://*.walletconnect.com wss://*.walletconnect.org",
    "https://*.reown.com https://*.web3modal.org",
    "https://api.hyperliquid.xyz wss://api.hyperliquid.xyz",
    "https://rpc.elysium.kinetiq.xyz https://rpc.mainnet.chain.robinhood.com",
    `https://testnet-rpc.elysium.kinetiq.xyz ${testnetNode}`,
    // local chain for development only
    dev ? "http://127.0.0.1:8545 http://localhost:8545" : "",
    dev ? "ws://localhost:* http://localhost:*" : "",
  ]
    .filter(Boolean)
    .join(" "),
  "frame-src https://verify.walletconnect.com https://verify.walletconnect.org https://challenges.cloudflare.com https://*.reown.com",
  "child-src https://verify.walletconnect.com https://verify.walletconnect.org",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
