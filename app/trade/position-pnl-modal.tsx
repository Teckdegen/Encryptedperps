"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAppKit, useAppKitAccount } from "@reown/appkit/react";
import { formatUnits } from "viem";
import { useQueryClient } from "@tanstack/react-query";
import { usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { clmsrMarketCoreAbi } from "../../lib/abi/clmsr-market-core";
import { ACTIVE_CHAIN_ID } from "../../lib/chains";
import { CLMSR_CORE_ADDRESS } from "../../lib/contracts";
import { getMarket } from "../../lib/markets";
import { useTradeSettings, withSellSlippage } from "../../lib/trade-settings";
import { humanizeTxError, isUserRejected, waitForSuccessfulTx } from "../../lib/tx-errors";
import { USDG_DECIMALS } from "../../lib/tokens";
import type { UserPosition } from "../../lib/use-user-positions";
import { formatPositionRange, formatShares } from "../../lib/user-positions";
import { projectId } from "../../lib/wagmi";
import type { MarketSnapshot } from "../api/market/route";
import { useTradeToast } from "./trade-toast";

function fmtUsdg(value: bigint | null | undefined, digits = 2) {
  if (value == null) return "—";
  return Number(formatUnits(value, USDG_DECIMALS)).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** Both cost and qty use 6 decimals — ratio is USDG per share. */
function fmtPerShare(usdg: bigint | null | undefined, qty: bigint) {
  if (usdg == null || qty <= BigInt(0)) return "—";
  const per = Number(usdg) / Number(qty);
  return per.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

function Line({
  label,
  tip,
  children,
  valueClass = "text-white",
}: {
  label: string;
  tip?: string;
  children: ReactNode;
  valueClass?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 text-[13px]">
      <span className="text-[#8b8b8b]" title={tip}>
        {label}
      </span>
      <span className={`tabular-nums tracking-[-0.02em] ${valueClass}`}>{children}</span>
    </div>
  );
}

export default function PositionPnlModal({
  position,
  mark,
  onClose,
}: {
  position: UserPosition;
  mark?: MarketSnapshot;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const { open } = useAppKit();
  const { isConnected } = useAppKitAccount();
  const { slippageBps } = useTradeSettings();
  const toast = useTradeToast();
  const queryClient = useQueryClient();
  const client = usePublicClient({ chainId: ACTIVE_CHAIN_ID });
  const { writeContractAsync, isPending } = useWriteContract();

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const { data: grossProceeds, isFetching: quoting } = useReadContract({
    address: CLMSR_CORE_ADDRESS ?? undefined,
    abi: clmsrMarketCoreAbi,
    functionName: "calculateCloseProceeds",
    args: [position.tokenId],
    query: {
      enabled: Boolean(CLMSR_CORE_ADDRESS && position.tokenId),
      refetchInterval: 8_000,
    },
  });

  const { data: sellFee } = useReadContract({
    address: CLMSR_CORE_ADDRESS ?? undefined,
    abi: clmsrMarketCoreAbi,
    functionName: "previewSellFee",
    args:
      grossProceeds != null
        ? [position.tokenId, position.quantity, grossProceeds]
        : undefined,
    query: { enabled: Boolean(CLMSR_CORE_ADDRESS && grossProceeds != null) },
  });

  const netExit = useMemo(() => {
    if (grossProceeds == null) return null;
    const fee = sellFee ?? BigInt(0);
    return grossProceeds > fee ? grossProceeds - fee : BigInt(0);
  }, [grossProceeds, sellFee]);

  const minProceeds = netExit != null ? withSellSlippage(netExit, slippageBps) : null;
  const entry = position.cost;
  const unrealized = netExit != null && entry != null ? netExit - entry : null;
  const flat =
    unrealized != null &&
    (unrealized === BigInt(0) ||
      (unrealized < BigInt(0) ? -unrealized : unrealized) < BigInt(5_000));
  const pnlUp = unrealized != null && unrealized > BigInt(0) && !flat;
  const pnlDown = unrealized != null && unrealized < BigInt(0) && !flat;
  const pnlTone = pnlUp ? "text-[#30d158]" : pnlDown ? "text-[#ff5c5c]" : "text-white";

  const symbol = position.symbol ?? `#${position.marketId.toString()}`;
  const market = position.symbol ? getMarket(position.symbol) : null;
  const range = formatPositionRange(position.lowerTick, position.upperTick);
  const slippageLabel = `${(slippageBps / 100).toFixed(slippageBps % 100 === 0 ? 0 : 1)}%`;

  const closePosition = async () => {
    if (!projectId) {
      toast.error(
        "Wallet connect not set up",
        "Add NEXT_PUBLIC_REOWN_PROJECT_ID from cloud.reown.com to .env.",
      );
      return;
    }
    if (!isConnected) {
      open();
      return;
    }
    if (!CLMSR_CORE_ADDRESS || minProceeds == null) {
      toast.error("Quote not ready", "Wait for the exit quote, then try again.");
      return;
    }
    if (!client) {
      toast.error("Wallet not ready", "Reconnect and try again.");
      return;
    }
    try {
      const hash = await writeContractAsync({
        address: CLMSR_CORE_ADDRESS,
        abi: clmsrMarketCoreAbi,
        functionName: "closePosition",
        args: [position.tokenId, minProceeds],
      });
      await waitForSuccessfulTx(client, hash);
      toast.success(
        "Position closed",
        `${symbol} ${range} · ${formatShares(position.quantity)} shares · ≥${fmtUsdg(minProceeds)} USDG`,
      );
      void queryClient.invalidateQueries({ queryKey: ["clmsr-user-positions"] });
      onClose();
    } catch (err) {
      if (isUserRejected(err)) {
        toast.info("Cancelled", "No transaction was sent.");
        return;
      }
      toast.error("Close failed", humanizeTxError(err));
    }
  };

  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" aria-hidden onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${symbol} position`}
        className="relative z-[111] flex w-full max-h-[85dvh] flex-col overflow-hidden rounded-t-2xl border border-white/[0.1] bg-[#141414] shadow-[0_-16px_48px_rgba(0,0,0,0.65)] animate-[sheet-up_0.28s_ease-out] sm:max-w-[26rem] sm:rounded-2xl sm:shadow-[0_24px_64px_rgba(0,0,0,0.65)] sm:animate-[toast-in_0.18s_ease-out]"
      >
        <div className="flex shrink-0 items-center gap-2.5 px-5 pt-4 pb-1">
          {market ? (
            <img
              src={market.mark}
              alt=""
              className={`h-5 w-5 shrink-0 object-contain ${market.markInvert ? "invert" : ""}`}
            />
          ) : null}
          <p className="min-w-0 flex-1 truncate text-[16px] font-semibold tracking-[-0.03em] text-white">
            {symbol}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8b8b8b] transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            ×
          </button>
        </div>

        <div className="trade-sheet-scroll min-h-0 flex-1 overflow-y-auto">
          <div className="flex items-end justify-between gap-3 px-5 pt-3 pb-1">
            <div>
              <p className="text-[11px] font-medium tracking-[0.04em] text-[#6e6e6e] uppercase">
                Unrealized
              </p>
              <p className={`mt-1 text-[2rem] leading-none font-semibold tracking-[-0.04em] tabular-nums ${pnlTone}`}>
                {unrealized == null
                  ? "—"
                  : flat
                    ? "0.00"
                    : `${pnlUp ? "+" : ""}${fmtUsdg(unrealized)}`}
                <span className="ml-1.5 text-[13px] font-medium text-[#6e6e6e]">USDG</span>
              </p>
            </div>
            <p className="pb-1 text-right text-[12px] tabular-nums text-[#8b8b8b]">
              {range}
              <span className="text-[#4a4a4a]"> · </span>
              {formatShares(position.quantity)} sh
            </p>
          </div>

          <div className="px-5 pt-3 pb-1">
            <Line label="Entry" tip="USDG paid for remaining shares">
              {fmtUsdg(entry)} <span className="text-[#6e6e6e]">USDG</span>
            </Line>
            <Line label="Exit now" tip="Net USDG if you close at the current quote">
              {quoting && netExit == null ? "…" : (
                <>
                  {fmtUsdg(netExit)} <span className="text-[#6e6e6e]">USDG</span>
                </>
              )}
            </Line>
            <Line label="Entry / share">{fmtPerShare(entry, position.quantity)}</Line>
            <Line label="Exit / share">{fmtPerShare(netExit, position.quantity)}</Line>
            <Line label="If win" tip="1 USDG per share if Friday close lands in range">
              {fmtUsdg(position.quantity)} <span className="text-[#6e6e6e]">USDG</span>
            </Line>
            <Line label="Min proceeds" tip={`Close floor after ${slippageLabel} slippage`}>
              {minProceeds != null ? (
                <>
                  {fmtUsdg(minProceeds)} <span className="text-[#6e6e6e]">USDG</span>
                </>
              ) : (
                "—"
              )}
            </Line>
            {mark?.mark != null ? (
              <Line label="Underlying">
                $
                {mark.mark.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </Line>
            ) : null}
          </div>
        </div>

        <div className="shrink-0 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={isPending || minProceeds == null || !CLMSR_CORE_ADDRESS}
            onClick={() => void closePosition()}
            className="h-11 w-full rounded-xl bg-white text-[14px] font-semibold tracking-[-0.02em] text-[#111] transition-[filter,transform] hover:brightness-105 active:translate-y-px disabled:cursor-not-allowed disabled:bg-[#242424] disabled:text-[#6e6e6e]"
          >
            {!isConnected
              ? "Connect wallet"
              : isPending
                ? "Confirm in wallet…"
                : minProceeds == null
                  ? "Getting quote…"
                  : "Close position"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
