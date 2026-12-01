import type { Address } from "viem";
import { isAddress } from "viem";
import { ROBINHOOD_MAINNET_ID, ROBINHOOD_TESTNET_ID } from "./chains";
import deployment from "./deployments/robinhood-mainnet.json";

export const USDG_DECIMALS = 6;

/** Mock USDG on Robinhood Chain Testnet (legacy). */
export const MOCK_USDG_TESTNET =
  "0xFB6B1E73f8A4f34082a1c83d812C441569186348" as const;

/** Official Paxos USDG on Robinhood Chain Testnet. */
export const PAXOS_USDG_TESTNET =
  "0x7E955252E15c84f5768B83c41a71F9eba181802F" as const;

/** Canonical USDG on Robinhood Chain mainnet. */
export const USDG_MAINNET =
  "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168" as const;

const DEPLOYMENT_USDG = (() => {
  const raw = (deployment as { usdg?: string }).usdg?.trim();
  return raw && isAddress(raw) ? (raw as Address) : USDG_MAINNET;
})();

export const USDG_BY_CHAIN: Record<number, Address> = {
  [ROBINHOOD_MAINNET_ID]: DEPLOYMENT_USDG,
  [ROBINHOOD_TESTNET_ID]: PAXOS_USDG_TESTNET,
};

/** Prefer env override, else mainnet deployment payment token. */
export const USDG_ADDRESS = (process.env.NEXT_PUBLIC_USDG_ADDRESS?.trim() ||
  DEPLOYMENT_USDG) as Address;

export function usdgAddress(chainId: number): Address {
  if (process.env.NEXT_PUBLIC_USDG_ADDRESS?.trim()) {
    return process.env.NEXT_PUBLIC_USDG_ADDRESS.trim() as Address;
  }
  return USDG_BY_CHAIN[chainId] ?? USDG_ADDRESS;
}
