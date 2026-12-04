import type { Metadata } from "next";
import TestnetApp from "./testnet-app";

export const metadata: Metadata = {
  title: "Private perps testnet",
  description: "Trade with hidden size, side, leverage and liquidation on the Encrypted Finance private perps testnet.",
};

export default function TestnetPage() {
  return <TestnetApp />;
}
