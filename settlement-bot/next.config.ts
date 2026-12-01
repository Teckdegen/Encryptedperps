import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Keeper API app — always hit live RPC; no PPR/cache shell needed.
  turbopack: {
    root: path.join(__dirname),
  },
};

export default nextConfig;
