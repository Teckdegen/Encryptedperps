"use client";

import { useAppKit, useAppKitAccount } from "@reown/appkit/react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { erc20Abi, formatUnits, parseUnits } from "viem";
import { usePublicClient, useReadContract, useWriteContract } from "wagmi";
import type { MarketSnapshot } from "../api/market/route";
import { clmsrMarketCoreAbi } from "../../lib/abi/clmsr-market-core";
import { ACTIVE_CHAIN_ID } from "../../lib/chains";
import {
  CLMSR_CORE_ADDRESS,
  CLMSR_POSITION_ADDRESS,
  marketIdFor,
  SHARE_UNIT,
} from "../../lib/contracts";
import {
  useTradeSettings,
  withBuyShareSlippage,
  withSellSlippage,
} from "../../lib/trade-settings";
import { humanizeTxError, isUserRejected, waitForSuccessfulTx } from "../../lib/tx-errors";
import { USDG_ADDRESS, USDG_DECIMALS } from "../../lib/tokens";
import {
  useInvalidateUserPositions,
  useUserPositions,
  type UserPosition,
} from "../../lib/use-user-positions";
import { projectId } from "../../lib/wagmi";
import { useTradeToast } from "./trade-toast";

const MIN_COST_USDG = 10;
const QUICK_ADDS = [1, 5, 10, 100] as const;

type TradeMode = "single" | "range";
type Side = "buy" | "sell";

const MODE_OPTIONS: { id: TradeMode; label: string; detail: string }[] = [
  { id: "single", label: "Single dollar", detail: "One close" },
  { id: "range", label: "Dollar range", detail: "Min → max" },
];

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function fmtShares(qty: bigint | undefined) {
  if (qty == null) return "—";
  const n = Number(qty) / Number(SHARE_UNIT);
  return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

function fmtUsdg(value: bigint | undefined) {
  if (value == null) return "—";
  return Number(formatUnits(value, USDG_DECIMALS)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parseShareInput(raw: string): bigint {
  const trimmed = raw.trim();
  if (!trimmed) return BigInt(0);
  const [wholePart, fracPart = ""] = trimmed.split(".");
  const whole = wholePart.replace(/\D/g, "") || "0";
  const frac = (fracPart.replace(/\D/g, "") + "000000").slice(0, 6);
  return BigInt(whole) * SHARE_UNIT + BigInt(frac);
}

function sharesToInput(qty: bigint) {
  const whole = qty / SHARE_UNIT;
  const frac = qty % SHARE_UNIT;
  if (frac === BigInt(0)) return whole.toString();
  return `${whole}.${frac.toString().padStart(6, "0").replace(/0+$/, "")}`;
}

function planSell(positions: UserPosition[], sellQty: bigint) {
  let remaining = sellQty;
  const chunks: { tokenId: bigint; quantity: bigint; closeAll: boolean }[] = [];
  const ordered = [...positions].sort((a, b) => (a.quantity === b.quantity ? 0 : a.quantity > b.quantity ? -1 : 1));
  for (const pos of ordered) {
    if (remaining <= BigInt(0)) break;
    const take = pos.quantity < remaining ? pos.quantity : remaining;
    if (take <= BigInt(0)) continue;
    chunks.push({
      tokenId: pos.tokenId,
      quantity: take,
      closeAll: take === pos.quantity,
    });
    remaining -= take;
  }
  return { chunks, leftover: remaining };
}

function ModeDropdown({
  value,
  onChange,
}: {
  value: TradeMode;
  onChange: (next: TradeMode) => void;
}) {
  const [openMenu, setOpenMenu] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = MODE_OPTIONS.find((o) => o.id === value) ?? MODE_OPTIONS[0];

  useEffect(() => {
    if (!openMenu) return;
    const onDoc = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpenMenu(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpenMenu((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={openMenu}
        className="flex h-12 w-full items-center justify-between rounded-2xl px-4 text-left text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_0_#14532d,0_8px_20px_rgba(0,0,0,0.4)] transition-[filter,transform] hover:brightness-105 active:translate-y-px"
        style={{
          background: "linear-gradient(180deg, #4ade80 0%, #22c55e 48%, #16a34a 100%)",
        }}
      >
        <span className="text-[16px] font-semibold tracking-[-0.02em]">{selected.label}</span>
        <span className="inline-flex items-center gap-2 text-[13px] font-medium">
          {selected.detail}
          <svg
            className={`h-3.5 w-3.5 transition-transform ${openMenu ? "rotate-180" : ""}`}
            viewBox="0 0 12 12"
            fill="currentColor"
            aria-hidden
          >
            <path d="M2.2 4.2 6 8l3.8-3.8-.9-.9L6 6.2 3.1 3.3l-.9.9Z" />
          </svg>
        </span>
      </button>

      {openMenu ? (
        <ul
          role="listbox"
          className="absolute top-[calc(100%+6px)] right-0 left-0 z-40 overflow-hidden rounded-2xl border border-white/10 bg-[#1c1c1c] py-1 shadow-[0_16px_40px_rgba(0,0,0,0.55)]"
        >
          {MODE_OPTIONS.map((option) => {
            const active = option.id === value;
            return (
              <li key={option.id} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(option.id);
                    setOpenMenu(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-[14px] transition-colors ${
                    active ? "bg-white/10 text-white" : "text-[#e8e8e8] hover:bg-white/[0.06]"
                  }`}
                >
                  <span className="font-medium">{option.label}</span>
                  <span className="text-[12px] text-[#8b8b8b]">{option.detail}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function DollarField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: string;
  min: number;
  max: number;
  onChange: (next: string) => void;
}) {
  return (
    <label className="block min-w-0 flex-1">
      <span className="mb-1.5 block text-[12px] text-[#8b8b8b]">{label}</span>
      <div className="flex h-12 items-center rounded-2xl bg-[#0a0a0a] px-3">
        <span className="mr-1 text-[15px] text-[#8b8b8b]">$</span>
        <input
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/[^\d]/g, ""))}
          onBlur={() => {
            const n = Number(value);
            if (!Number.isFinite(n)) {
              onChange(String(min));
              return;
            }
            onChange(String(clamp(Math.round(n), min, max)));
          }}
          inputMode="numeric"
          className="h-full w-full bg-transparent text-[18px] font-medium text-white tabular-nums outline-none"
          aria-label={label}
        />
      </div>
    </label>
  );
}

export default function TradeSidebar({
  symbol,
  snapshot,
  flushScroll = false,
}: {
  symbol: string;
  snapshot: MarketSnapshot | null;
  /** When true, grow with content so a parent (e.g. mobile sheet) owns scrolling. */
  flushScroll?: boolean;
}) {
  const { open } = useAppKit();
  const { isConnected, address } = useAppKitAccount();
  const { writeContractAsync, isPending } = useWriteContract();
  const client = usePublicClient({ chainId: ACTIVE_CHAIN_ID });
  const { slippageBps } = useTradeSettings();
  const toast = useTradeToast();

  const marketId = marketIdFor(symbol);
  const coreReady = Boolean(CLMSR_CORE_ADDRESS && marketId != null);
  const positionReady = Boolean(CLMSR_POSITION_ADDRESS && marketId != null);

  const bandLow = snapshot?.bandLow ?? 0;
  const bandHigh = snapshot?.bandHigh ?? 0;
  const markDollar = snapshot?.dollar ?? bandLow;

  const [side, setSide] = useState<Side>("buy");
  const [mode, setMode] = useState<TradeMode>("single");
  const [singleInput, setSingleInput] = useState("");
  const [minInput, setMinInput] = useState("");
  const [maxInput, setMaxInput] = useState("");
  const [costInput, setCostInput] = useState("10.0");
  const [sellInput, setSellInput] = useState("");
  const [txPhase, setTxPhase] = useState<"idle" | "approving" | "buying" | "selling">("idle");

  const { data: onChainMarket } = useReadContract({
    address: CLMSR_CORE_ADDRESS ?? undefined,
    abi: clmsrMarketCoreAbi,
    functionName: "getMarket",
    args: marketId != null ? [marketId] : undefined,
    query: {
      enabled: coreReady,
      refetchInterval: 30_000,
      placeholderData: undefined,
    },
  });

  const { data: balance } = useReadContract({
    address: USDG_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address as `0x${string}`] : undefined,
    query: { enabled: Boolean(isConnected && address), refetchInterval: 15_000 },
  });

  const {
    data: positions = [],
    isFetching: loadingPositions,
  } = useUserPositions(isConnected ? address : undefined, {
    marketId,
    refetchInterval: 15_000,
  });
  const invalidatePositions = useInvalidateUserPositions();

  const refreshPositions = async (txHash?: `0x${string}`) => {
    if (client && txHash) {
      try {
        await client.waitForTransactionReceipt({ hash: txHash });
      } catch {
        /* still try to refresh */
      }
    }
    await invalidatePositions();
    // RPC / market index can lag one tick behind the receipt
    window.setTimeout(() => {
      void invalidatePositions();
    }, 1_500);
  };

  const shareBalance = useMemo(
    () => positions.reduce((sum, row) => sum + row.quantity, BigInt(0)),
    [positions],
  );

  const caps = useMemo(() => {
    if (onChainMarket) {
      const minTick = Number(onChainMarket.minTick);
      const maxTick = Number(onChainMarket.maxTick);
      return { lowMin: minTick, highMax: maxTick - 1 };
    }
    return { lowMin: bandLow, highMax: bandHigh };
  }, [onChainMarket, bandLow, bandHigh]);

  // Seed dollar defaults only when the market symbol changes — not on every
  // 20s snapshot poll (that was wiping the form and felt like a full refresh).
  const seededForSymbol = useRef<string | null>(null);

  useEffect(() => {
    seededForSymbol.current = null;
    setMode("single");
    setSellInput("");
    setSingleInput("");
    setMinInput("");
    setMaxInput("");
  }, [symbol]);

  useEffect(() => {
    if (!snapshot || snapshot.symbol !== symbol) return;
    if (seededForSymbol.current === symbol) return;
    seededForSymbol.current = symbol;
    const d = clamp(markDollar, caps.lowMin, caps.highMax);
    setSingleInput(String(d));
    setMinInput(String(d));
    setMaxInput(String(clamp(d + 1, caps.lowMin, caps.highMax)));
  }, [symbol, snapshot, caps.lowMin, caps.highMax, markDollar]);

  const setMinDollar = (raw: string) => {
    setMinInput(raw);
    if (!raw.trim()) return;
    const next = Number(raw);
    if (!Number.isFinite(next)) return;
    const lo = clamp(Math.round(next), caps.lowMin, caps.highMax);
    const hi = Number(maxInput);
    if (Number.isFinite(hi) && hi < lo) setMaxInput(String(lo));
  };

  const setMaxDollar = (raw: string) => {
    setMaxInput(raw);
    if (!raw.trim()) return;
    const next = Number(raw);
    if (!Number.isFinite(next)) return;
    const hi = clamp(Math.round(next), caps.lowMin, caps.highMax);
    const lo = Number(minInput);
    if (Number.isFinite(lo) && hi < lo) setMinInput(String(hi));
  };

  const singleDollar = Number(singleInput);
  const minDollar = Number(minInput);
  const maxDollar = Number(maxInput);

  const rangeLow =
    mode === "single"
      ? clamp(Number.isFinite(singleDollar) ? singleDollar : caps.lowMin, caps.lowMin, caps.highMax)
      : clamp(Number.isFinite(minDollar) ? minDollar : caps.lowMin, caps.lowMin, caps.highMax);

  const rangeHigh =
    mode === "single"
      ? rangeLow
      : Math.max(
          rangeLow,
          clamp(Number.isFinite(maxDollar) ? maxDollar : rangeLow, caps.lowMin, caps.highMax),
        );

  const upperTick = rangeHigh + 1;
  const rangeValid =
    caps.highMax >= caps.lowMin &&
    rangeLow >= caps.lowMin &&
    rangeHigh <= caps.highMax &&
    rangeLow <= rangeHigh;

  const outcomeLabel =
    mode === "single" || rangeLow === rangeHigh ? `$${rangeLow}` : `$${rangeLow}–$${rangeHigh}`;

  const minCostRaw = parseUnits(String(MIN_COST_USDG), USDG_DECIMALS);
  let costRaw = BigInt(0);
  try {
    costRaw = costInput.trim() ? parseUnits(costInput.trim(), USDG_DECIMALS) : BigInt(0);
  } catch {
    costRaw = BigInt(0);
  }

  const marketSettled = Boolean(onChainMarket?.settled);
  // Until getMarket resolves, keep quoting; only lock the UI once we know it's dead.
  const marketLive =
    onChainMarket == null ? true : Boolean(onChainMarket.isActive) && !marketSettled;
  const quoteEnabled =
    side === "buy" && coreReady && marketLive && rangeValid && costRaw >= minCostRaw;

  const {
    data: quantity,
    isFetching: quoting,
    isPending: quotePending,
    isError: quoteFailed,
    error: quoteError,
  } = useReadContract({
    address: CLMSR_CORE_ADDRESS ?? undefined,
    abi: clmsrMarketCoreAbi,
    functionName: "calculateQuantityFromCost",
    args: marketId != null ? [marketId, BigInt(rangeLow), BigInt(upperTick), costRaw] : undefined,
    query: {
      enabled: quoteEnabled,
      refetchInterval: 8_000,
      retry: 1,
    },
  });

  const quoteBusy = quoteEnabled && (quotePending || (quoting && quantity == null)) && !quoteFailed;
  const quoteOverflow =
    quoteFailed &&
    (String(quoteError?.message ?? "").includes("0x63a05778") ||
      String(quoteError?.message ?? "").toLowerCase().includes("muldiv") ||
      String(quoteError?.message ?? "").toLowerCase().includes("overflow"));

  const {
    data: openCost,
    isPending: openCostPending,
    isFetching: openCostFetching,
  } = useReadContract({
    address: CLMSR_CORE_ADDRESS ?? undefined,
    abi: clmsrMarketCoreAbi,
    functionName: "calculateOpenCost",
    args:
      marketId != null && quantity != null && quantity > BigInt(0)
        ? [marketId, BigInt(rangeLow), BigInt(upperTick), quantity]
        : undefined,
    query: {
      enabled: quoteEnabled && quantity != null && quantity > BigInt(0),
      retry: 1,
    },
  });

  const { data: fee } = useReadContract({
    address: CLMSR_CORE_ADDRESS ?? undefined,
    abi: clmsrMarketCoreAbi,
    functionName: "previewOpenFee",
    args:
      marketId != null && quantity != null && openCost != null
        ? [marketId, BigInt(rangeLow), BigInt(upperTick), quantity, openCost]
        : undefined,
    query: { enabled: quoteEnabled && quantity != null && openCost != null },
  });

  const { data: allowance } = useReadContract({
    address: USDG_ADDRESS,
    abi: erc20Abi,
    functionName: "allowance",
    args:
      address && CLMSR_CORE_ADDRESS
        ? [address as `0x${string}`, CLMSR_CORE_ADDRESS]
        : undefined,
    query: { enabled: Boolean(isConnected && address && CLMSR_CORE_ADDRESS) },
  });

  // Max cost = quoted USDG spend (not inflated by slippage). Slippage floors shares.
  const totalCost =
    !quoteFailed && quantity != null && quantity > BigInt(0)
      ? (openCost ?? costRaw) + (fee ?? BigInt(0))
      : undefined;
  const maxCost = totalCost;
  const maxCostBusy =
    quoteBusy ||
    (quoteEnabled &&
      quantity != null &&
      quantity > BigInt(0) &&
      openCost == null &&
      (openCostPending || openCostFetching) &&
      !quoteFailed);

  const sellQty = parseShareInput(sellInput);
  const sellPlan = useMemo(() => planSell(positions, sellQty), [positions, sellQty]);

  const { data: sellQuote, isFetching: quotingSell } = useQuery({
    queryKey: [
      "sell-quote",
      CLMSR_CORE_ADDRESS,
      marketId?.toString(),
      sellQty.toString(),
      slippageBps,
      positions.map((p) => `${p.tokenId}:${p.quantity}`).join("|"),
    ],
    enabled:
      side === "sell" &&
      marketLive &&
      Boolean(client && CLMSR_CORE_ADDRESS && sellQty > BigInt(0) && sellPlan.leftover === BigInt(0) && sellPlan.chunks.length > 0),
    refetchInterval: 8_000,
    queryFn: async () => {
      if (!client || !CLMSR_CORE_ADDRESS) {
        return { proceeds: BigInt(0), fee: BigInt(0), floors: [] as { tokenId: bigint; quantity: bigint; closeAll: boolean; minProceeds: bigint }[] };
      }
      let proceeds = BigInt(0);
      let sellFee = BigInt(0);
      const floors: { tokenId: bigint; quantity: bigint; closeAll: boolean; minProceeds: bigint }[] = [];
      for (const chunk of sellPlan.chunks) {
        const chunkProceeds = await client.readContract({
          address: CLMSR_CORE_ADDRESS,
          abi: clmsrMarketCoreAbi,
          functionName: "calculateDecreaseProceeds",
          args: [chunk.tokenId, chunk.quantity],
        });
        const chunkFee = await client.readContract({
          address: CLMSR_CORE_ADDRESS,
          abi: clmsrMarketCoreAbi,
          functionName: "previewSellFee",
          args: [chunk.tokenId, chunk.quantity, chunkProceeds],
        });
        const net = chunkProceeds > chunkFee ? chunkProceeds - chunkFee : BigInt(0);
        floors.push({
          tokenId: chunk.tokenId,
          quantity: chunk.quantity,
          closeAll: chunk.closeAll,
          minProceeds: withSellSlippage(net, slippageBps),
        });
        proceeds += chunkProceeds;
        sellFee += chunkFee;
      }
      return { proceeds, fee: sellFee, floors };
    },
  });

  const estimatedProceeds = sellQuote?.proceeds;
  const sellFee = sellQuote?.fee ?? BigInt(0);
  const netProceeds =
    estimatedProceeds != null
      ? estimatedProceeds > sellFee
        ? estimatedProceeds - sellFee
        : BigInt(0)
      : undefined;

  const normalizeCost = () => {
    let n = Number(costInput);
    if (!Number.isFinite(n) || n < MIN_COST_USDG) n = MIN_COST_USDG;
    setCostInput(n.toFixed(1));
  };

  const addCost = (delta: number) => {
    const current = Number(costInput);
    const base = Number.isFinite(current) ? current : 0;
    setCostInput(Math.max(MIN_COST_USDG, base + delta).toFixed(1));
  };

  const submitBuy = async () => {
    if (!CLMSR_CORE_ADDRESS || marketId == null) {
      toast.error("Market not configured", "Deploy this symbol on Robinhood testnet first.");
      return;
    }
    if (!rangeValid) {
      toast.error("Dollar out of range", `Pick a close inside $${caps.lowMin}–$${caps.highMax}.`);
      return;
    }
    if (mode === "range" && rangeHigh < rangeLow) {
      toast.error("Invalid range", "Max dollar must be at least the min.");
      return;
    }
    if (costRaw < minCostRaw) {
      toast.error("Below minimum", `Spend at least ${MIN_COST_USDG}.0 USDG.`);
      setCostInput("10.0");
      return;
    }
    if (!quantity || quantity === BigInt(0) || maxCost == null) {
      toast.error(
        quoteFailed ? "Can’t quote this size" : "Waiting on quote",
        quoteFailed
          ? "Try a smaller amount or a wider dollar range."
          : "Enter a cost so we can calculate shares.",
      );
      return;
    }
    if (!client) {
      toast.error("Wallet not ready", "Reconnect and try again.");
      return;
    }

    // Fixed spend: re-quote shares, enforce slippage on quantity (not extra USDG).
    const minQty = withBuyShareSlippage(quantity, slippageBps);
    const fillQty = await client.readContract({
      address: CLMSR_CORE_ADDRESS,
      abi: clmsrMarketCoreAbi,
      functionName: "calculateQuantityFromCost",
      args: [marketId, BigInt(rangeLow), BigInt(upperTick), costRaw],
    });
    if (fillQty < minQty) {
      toast.error(
        "Slippage exceeded",
        `Would receive ${fmtShares(fillQty)} shares; minimum is ${fmtShares(minQty)}. Try again or raise slippage.`,
      );
      return;
    }

    if ((allowance ?? BigInt(0)) < maxCost) {
      setTxPhase("approving");
      const approveHash = await writeContractAsync({
        address: USDG_ADDRESS,
        abi: erc20Abi,
        functionName: "approve",
        args: [CLMSR_CORE_ADDRESS, maxCost],
      });
      await waitForSuccessfulTx(client, approveHash);
    }
    setTxPhase("buying");
    const buyHash = await writeContractAsync({
      address: CLMSR_CORE_ADDRESS,
      abi: clmsrMarketCoreAbi,
      functionName: "openPosition",
      args: [marketId, BigInt(rangeLow), BigInt(upperTick), fillQty, maxCost],
    });
    await waitForSuccessfulTx(client, buyHash);
    toast.success(
      "Buy filled",
      `${symbol} ${outcomeLabel} · ${fmtShares(fillQty)} shares · ${fmtUsdg(maxCost)} USDG`,
    );
    await refreshPositions(buyHash);
  };

  const submitSell = async () => {
    if (!CLMSR_CORE_ADDRESS) {
      toast.error("Market not configured", "Position contract isn’t set for this deployment.");
      return;
    }
    if (sellQty <= BigInt(0)) {
      toast.error("Enter shares", "Choose how many shares to sell.");
      return;
    }
    if (sellPlan.leftover > BigInt(0) || sellPlan.chunks.length === 0) {
      toast.error("Not enough shares", `You only have ${fmtShares(shareBalance)} shares in this market.`);
      return;
    }
    if (!sellQuote?.floors?.length) {
      toast.error("Quote not ready", "Wait a moment for the sell quote, then try again.");
      return;
    }
    if (!client) {
      toast.error("Wallet not ready", "Reconnect and try again.");
      return;
    }

    setTxPhase("selling");
    let lastHash: `0x${string}` | undefined;
    for (const chunk of sellQuote.floors) {
      if (chunk.closeAll) {
        lastHash = await writeContractAsync({
          address: CLMSR_CORE_ADDRESS,
          abi: clmsrMarketCoreAbi,
          functionName: "closePosition",
          args: [chunk.tokenId, chunk.minProceeds],
        });
      } else {
        lastHash = await writeContractAsync({
          address: CLMSR_CORE_ADDRESS,
          abi: clmsrMarketCoreAbi,
          functionName: "decreasePosition",
          args: [chunk.tokenId, chunk.quantity, chunk.minProceeds],
        });
      }
      await waitForSuccessfulTx(client, lastHash);
    }
    toast.success(
      "Sell filled",
      netProceeds != null
        ? `${symbol} · ${fmtShares(sellQty)} shares · ~${fmtUsdg(netProceeds)} USDG`
        : `${symbol} · ${fmtShares(sellQty)} shares sold`,
    );
    setSellInput("");
    await refreshPositions(lastHash);
  };

  const submit = async () => {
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
    try {
      if (side === "buy") await submitBuy();
      else await submitSell();
    } catch (err) {
      if (isUserRejected(err)) {
        toast.info("Cancelled", "No transaction was sent.");
        return;
      }
      toast.error("Trade failed", humanizeTxError(err));
    } finally {
      setTxPhase("idle");
    }
  };

  const canBuy =
    coreReady &&
    marketLive &&
    rangeValid &&
    !quoteFailed &&
    !quoteBusy &&
    quantity != null &&
    quantity > BigInt(0) &&
    maxCost != null;
  const canSell =
    marketLive &&
    sellQty > BigInt(0) &&
    sellPlan.leftover === BigInt(0) &&
    sellPlan.chunks.length > 0 &&
    Boolean(sellQuote?.floors?.length) &&
    !quotingSell;
  const txBusy = isPending || txPhase !== "idle";
  const ctaDisabled =
    txBusy || marketSettled || (isConnected && !(side === "buy" ? canBuy : canSell));

  const ctaLabel = marketSettled
    ? "Market settled"
    : !isConnected
      ? "Connect wallet"
      : txPhase === "approving"
        ? "Approving…"
        : txPhase === "buying"
          ? "Buying…"
          : txPhase === "selling"
            ? "Selling…"
            : side === "buy"
              ? canBuy
                ? `Buy ${outcomeLabel}`
                : quoteBusy
                  ? "Getting quote…"
                  : quoteFailed
                    ? "Can’t quote — adjust size"
                    : "Enter a valid buy"
              : canSell
                ? "Sell shares"
                : quotingSell
                  ? "Getting quote…"
                  : "Enter shares to sell";

  const ctaClass = ctaDisabled
    ? "bg-[#1c1c1c] text-[#6e6e6e] shadow-none"
    : "bg-white text-[#111] shadow-[0_8px_20px_rgba(0,0,0,0.35)] hover:bg-[#f2f2f2] active:translate-y-px";

  const spendLabel =
    totalCost != null ? fmtUsdg(totalCost) : quoteBusy ? "…" : costInput || "0.00";
  const slippageLabel = `${(slippageBps / 100).toFixed(slippageBps % 100 === 0 ? 0 : 1)}%`;
  const minShares =
    quantity != null && quantity > BigInt(0)
      ? withBuyShareSlippage(quantity, slippageBps)
      : undefined;
  /** Winning shares pay 1 USDG each (6-decimal share units). */
  const winPayoutUsdg = quantity != null && quantity > BigInt(0) ? quantity : undefined;
  const sharesLabel = quoteBusy ? "…" : quoteFailed ? "—" : fmtShares(quantity);
  const minSharesLabel = quoteBusy ? "…" : quoteFailed ? "—" : fmtShares(minShares);
  const payoutLabel = quoteBusy
    ? "…"
    : quoteFailed
      ? "—"
      : winPayoutUsdg != null
        ? `${fmtUsdg(winPayoutUsdg)} USDG`
        : "—";
  const maxCostLabel = maxCostBusy
    ? "…"
    : maxCost != null
      ? `${fmtUsdg(maxCost)} USDG`
      : "—";

  return (
    <aside className={`flex flex-col bg-[#121212] ${flushScroll ? "h-auto" : "h-full min-h-0"}`}>
      <form
        className={`flex flex-col px-4 pt-3 pb-3 ${flushScroll ? "" : "min-h-0 flex-1"}`}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="mb-4 flex items-end gap-5">
          {([
            ["buy", "Buy"],
            ["sell", "Sell"],
          ] as const).map(([id, label]) => {
            const active = side === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSide(id)}
                className={`border-b-2 pb-1.5 text-[15px] font-medium transition-colors ${
                  active
                    ? "border-white text-white"
                    : "border-transparent text-[#8b8b8b] hover:text-[#cfcfcf]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className={`space-y-5 ${flushScroll ? "" : "trade-scroll min-h-0 flex-1 overflow-y-auto"}`}>
          {side === "buy" ? (
            <>
              <div>
                <p className="mb-2 text-[13px] text-[#8b8b8b]">Outcome</p>
                <ModeDropdown value={mode} onChange={setMode} />
              </div>

              {mode === "single" ? (
                <DollarField
                  label="Predicted dollar"
                  value={singleInput}
                  min={caps.lowMin}
                  max={caps.highMax}
                  onChange={setSingleInput}
                />
              ) : (
                <div className="flex gap-2">
                  <DollarField
                    label="Min dollar"
                    value={minInput}
                    min={caps.lowMin}
                    max={caps.highMax}
                    onChange={setMinDollar}
                  />
                  <DollarField
                    label="Max dollar"
                    value={maxInput}
                    min={Math.max(caps.lowMin, Number.isFinite(minDollar) ? minDollar : caps.lowMin)}
                    max={caps.highMax}
                    onChange={setMaxDollar}
                  />
                </div>
              )}

              <div>
                <p className="mb-2 text-[13px] text-[#8b8b8b]">Amount</p>
                <div className="flex h-14 items-center rounded-2xl bg-[#0a0a0a] px-2">
                  <div className="inline-flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-2">
                    <img src="/logos/usdg.png" alt="" className="h-6 w-6 rounded-full object-cover" />
                    <span className="text-[15px] font-medium text-white">USDG</span>
                  </div>
                  <input
                    value={costInput}
                    onChange={(event) => setCostInput(event.target.value.replace(/[^\d.]/g, ""))}
                    onBlur={normalizeCost}
                    inputMode="decimal"
                    placeholder="0"
                    className="h-full w-full bg-transparent pr-3 text-right text-[28px] font-medium tracking-[-0.03em] text-white tabular-nums outline-none placeholder:text-[#3a3a3a]"
                    aria-label="Amount in USDG"
                  />
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[12px] text-[#8b8b8b]">
                  <span>You spend</span>
                  <span className="tabular-nums">
                    {spendLabel} USDG
                    {isConnected && balance != null ? (
                      <span className="text-[#6e6e6e]"> · bal {fmtUsdg(balance)}</span>
                    ) : null}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {QUICK_ADDS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => addCost(n)}
                      className="h-8 rounded-full bg-[#1c1c1c] px-3.5 text-[12px] text-[#cfcfcf] transition-colors hover:bg-[#262626] hover:text-white"
                    >
                      +{n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 border-t border-white/[0.06] pt-4 text-[13px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8b8b8b]">Target close price</span>
                  <span className="text-white tabular-nums">{rangeValid ? outcomeLabel : "—"}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8b8b8b]">You get</span>
                  <span className="text-white tabular-nums">{sharesLabel} shares</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8b8b8b]">Min shares received</span>
                  <span className="text-white tabular-nums">
                    {minSharesLabel === "…" || minSharesLabel === "—"
                      ? minSharesLabel
                      : `${minSharesLabel} shares`}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8b8b8b]">Est. payout if win</span>
                  <span className="text-white tabular-nums">{payoutLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8b8b8b]">Max cost</span>
                  <span className="text-[#cfcfcf] tabular-nums">{maxCostLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8b8b8b]">Slippage</span>
                  <span className="text-[#8b8b8b] tabular-nums">{slippageLabel}</span>
                </div>
                {fee != null && fee > BigInt(0) ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#8b8b8b]">Fee</span>
                    <span className="text-[#8b8b8b] tabular-nums">{fmtUsdg(fee)} USDG</span>
                  </div>
                ) : null}
                {quoteOverflow ? (
                  <p className="text-[11px] leading-relaxed text-[#ff6b6b]">
                    Amount is too large for this outcome’s liquidity. Try about 100 USDG or less on a
                    single dollar (or widen the range).
                  </p>
                ) : quoteFailed ? (
                  <p className="text-[11px] leading-relaxed text-[#ff6b6b]">
                    Couldn’t quote this size. Try a smaller amount or a wider dollar range.
                  </p>
                ) : null}
                {!coreReady ? (
                  <p className="text-[11px] leading-relaxed text-[#6e6e6e]">
                    No deployment for {symbol}. Run the Robinhood testnet deploy script.
                  </p>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[13px] text-[#8b8b8b]">Sell amount</p>
                  {shareBalance > BigInt(0) ? (
                    <button
                      type="button"
                      onClick={() => setSellInput(sharesToInput(shareBalance))}
                      className="text-[12px] text-[#8b8b8b] hover:text-white"
                    >
                      Max
                    </button>
                  ) : null}
                </div>
                <div className="flex h-14 items-center rounded-2xl bg-[#0a0a0a] px-3">
                  <input
                    value={sellInput}
                    onChange={(event) => setSellInput(event.target.value.replace(/[^\d.]/g, ""))}
                    inputMode="decimal"
                    placeholder="0"
                    className="h-full w-full bg-transparent text-[28px] font-medium tracking-[-0.03em] text-white tabular-nums outline-none placeholder:text-[#3a3a3a]"
                    aria-label="Shares to sell"
                  />
                  <span className="shrink-0 text-[13px] text-[#8b8b8b]">shares</span>
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[12px] text-[#8b8b8b]">
                  <span>Your shares</span>
                  <span className="tabular-nums text-white">
                    {!isConnected
                      ? "—"
                      : loadingPositions && positions.length === 0
                        ? "…"
                        : fmtShares(shareBalance)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 border-t border-white/[0.06] pt-4">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[#8b8b8b]">Estimated to get</span>
                  <span className="text-white tabular-nums">
                    {quotingSell && netProceeds == null
                      ? "…"
                      : netProceeds != null
                        ? `${fmtUsdg(netProceeds)} USDG`
                        : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#8b8b8b]">Slippage</span>
                  <span className="text-[#8b8b8b] tabular-nums">{slippageLabel}</span>
                </div>
                {sellFee > BigInt(0) ? (
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[#8b8b8b]">Fee</span>
                    <span className="text-[#8b8b8b] tabular-nums">{fmtUsdg(sellFee)} USDG</span>
                  </div>
                ) : null}
                {!isConnected ? (
                  <p className="text-[11px] leading-relaxed text-[#6e6e6e]">Connect to load your position balance.</p>
                ) : !positionReady ? (
                  <p className="text-[11px] leading-relaxed text-[#6e6e6e]">
                    Position contract not configured for this deployment.
                  </p>
                ) : shareBalance === BigInt(0) && !loadingPositions ? (
                  <p className="text-[11px] leading-relaxed text-[#6e6e6e]">
                    No open shares for {symbol} on this market.
                  </p>
                ) : null}
              </div>
            </>
          )}
        </div>

        <div className="mt-4 shrink-0 space-y-3">
          <button
            type="submit"
            disabled={ctaDisabled}
            className={`inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold tracking-[-0.02em] transition-[filter,transform,background-color,box-shadow] disabled:cursor-not-allowed ${
              txBusy && isConnected ? `${ctaClass} opacity-90` : ctaClass
            }`}
          >
            {txBusy && isConnected ? (
              <span
                className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-black/20 border-t-black/70"
                aria-hidden
              />
            ) : null}
            {ctaLabel}
          </button>
          <p className="text-center text-[11px] text-[#6e6e6e]">
            By interacting, you agree to the{" "}
            <Link href="/terms" className="underline underline-offset-2 hover:text-[#8b8b8b]">
              Terms and Conditions
            </Link>
            .
          </p>
        </div>
      </form>
    </aside>
  );
}
