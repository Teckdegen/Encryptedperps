"use client";

import { useAppKit, useAppKitAccount } from "@reown/appkit/react";
import { erc20Abi, formatUnits } from "viem";
import { useReadContract } from "wagmi";
import { USDG_ADDRESS, USDG_DECIMALS } from "../../lib/tokens";
import { projectId } from "../../lib/wagmi";

function fmtUsdg(value: bigint | undefined, connected: boolean) {
  if (!connected) return "--.--";
  if (value == null) return "…";
  return Number(formatUnits(value, USDG_DECIMALS)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[12px] text-[#8b8b8b]">{label}</span>
      <span className="text-[12px] text-white tabular-nums">{value}</span>
    </div>
  );
}

export default function AccountPanel({ preview = false }: { preview?: boolean }) {
  const { open } = useAppKit();
  const { isConnected, address } = useAppKitAccount();
  const { data: balance } = useReadContract({
    address: USDG_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address as `0x${string}`] : undefined,
    query: { enabled: Boolean(!preview && isConnected && address), refetchInterval: 15_000 },
  });

  const openWallet = () => {
    if (!projectId) {
      window.alert("Set NEXT_PUBLIC_REOWN_PROJECT_ID in .env from https://cloud.reown.com");
      return;
    }
    open(isConnected ? { view: "Account" } : undefined);
  };

  const bal = preview ? "99,926.00" : fmtUsdg(balance, isConnected);

  return (
    <div className="flex h-full min-h-0 flex-col px-3 py-3">
      {preview || isConnected ? (
        <p className="mb-4 text-center text-[13px] text-[#8b8b8b]">Account</p>
      ) : (
        <button
          type="button"
          onClick={openWallet}
          className="mb-4 text-center text-[13px] text-white transition-opacity hover:opacity-80"
        >
          Deposit to start trading
        </button>
      )}

      <div className="flex flex-col gap-3.5">
        <Row label="Account Value" value={bal} />
        <Row label="Available Balance" value={bal} />
        <Row label="Unrealized PNL" value={preview || isConnected ? "0.00" : "--.--"} />
      </div>

      {!preview && !isConnected ? (
        <button
          type="button"
          onClick={openWallet}
          className="mt-auto h-9 w-full rounded-md border border-white/15 text-[12px] text-white transition-colors hover:border-white/30"
        >
          Connect wallet
        </button>
      ) : null}
    </div>
  );
}
