import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/**
 * Content Security Policy. Covers Privy (auth iframe, embedded-wallet RPC, captcha),
 * WalletConnect / Reown, Hyperliquid market data, and the chains we execute on.
 * Privy production checklist: https://docs.privy.io/security/implementation-guide/content-security-policy
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com https://fonts.reown.com",
  "img-src 'self' data: blob: https:",
  [
    "connect-src 'self'",
    "https://auth.privy.io https://*.rpc.privy.systems https://explorer-api.walletconnect.com",
    "wss://relay.walletconnect.com wss://relay.walletconnect.org wss://www.walletlink.org",
    "https://*.walletconnect.com https://*.walletconnect.org wss://*.walletconnect.com wss://*.walletconnect.org",
    "https://*.reown.com https://*.web3modal.org",
    "https://api.hyperliquid.xyz wss://api.hyperliquid.xyz",
    "https://rpc.monad.xyz https://arb1.arbitrum.io https://rpc.elysium.kinetiq.xyz https://rpc.mainnet.chain.robinhood.com",
    "https://api.relay.link https://backend-arbitrum.gains.trade https://backend-global.gains.trade https://backend-pricing.eu.gains.trade https://service.leverup.xyz https://rpc1.monad.xyz",
    dev ? "ws://localhost:* http://localhost:*" : "",
  ]
    .filter(Boolean)
    .join(" "),
  "frame-src https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org https://challenges.cloudflare.com https://*.reown.com",
  "child-src https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org",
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
