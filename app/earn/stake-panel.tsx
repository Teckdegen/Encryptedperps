"use client";

import { useAppKit, useAppKitAccount } from "@reown/appkit/react";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { erc20Abi, formatUnits, parseUnits } from "viem";
import { usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { stakingRewardsAbi } from "../../lib/abi/staking-rewards";
import { ACTIVE_CHAIN_ID } from "../../lib/chains";
import {
  MON_TOKEN_ADDRESS,
  STAKING_REWARDS_ADDRESS,
  TRADE_FEE_BPS,
} from "../../lib/contracts";
import { humanizeTxError, isUserRejected, waitForSuccessfulTx } from "../../lib/tx-errors";
import { USDG_DECIMALS } from "../../lib/tokens";
import { projectId } from "../../lib/wagmi";
import { Bone } from "../trade/skeletons";
import { useTradeToast } from "../trade/trade-toast";

const MON_DECIMALS = 18;

type Tab = "stake" | "unstake";
type TxPhase = "idle" | "approving" | "depositing" | "unstaking";

function StakeSkeleton() {
  return (
    <div className="earn-stake" aria-busy="true" aria-label="Loading staking">
      <div className="earn-stake__banner earn-stake__banner--skeleton">
        <Bone className="h-5 w-5 shrink-0 rounded-full" />
        <div className="earn-stake__banner-body" style={{ display: "grid", gap: "0.5rem" }}>
          <Bone className="h-3.5 w-44" />
          <Bone className="h-3 w-72" />
          <Bone className="h-3 w-56" />
        </div>
      </div>

      <div className="earn-stake__mobile-stats" aria-hidden>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="earn-stake__mobile-stat" style={{ display: "grid", gap: "0.4rem" }}>
            <Bone className="h-2.5 w-14" />
            <Bone className="h-4 w-16" />
          </div>
        ))}
      </div>

      <div className="earn-stake__grid">
        <section className="earn-stake__card earn-stake__card-pad" aria-hidden>
          <div className="earn-stake__tabs">
            <Bone className="h-[1.85rem] w-[4.5rem] rounded-[0.5rem]" />
            <Bone className="h-[1.85rem] w-[4.5rem] rounded-[0.5rem]" />
          </div>
          <div className="earn-stake__body">
            <Bone className="h-[3.25rem] w-full rounded-2xl" />
            <div className="earn-stake__stats">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="earn-stake__stat" style={{ display: "grid", gap: "0.5rem" }}>
                  <Bone className="h-2.5 w-24" />
                  <Bone className="h-5 w-20" />
                </div>
              ))}
            </div>
            <div className="earn-stake__actions">
              <Bone className="h-12 w-full rounded-2xl" />
            </div>
          </div>
        </section>

        <section className="earn-stake__card earn-stake__gauge-card earn-stake__gauge-card--desktop" aria-hidden>
          <div className="earn-stake__gauge-body">
            <div
              className="earn-stake__gauge-wrap"
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "1rem", padding: "1.5rem 0" }}
            >
              <Bone className="h-44 w-44 rounded-full" />
              <div style={{ display: "flex", gap: "1.5rem" }}>
                <Bone className="h-3 w-20" />
                <Bone className="h-3 w-24" />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function fmt(value: bigint | undefined, decimals: number, digits = 2) {
  if (value == null) return "—";
  return Number(formatUnits(value, decimals)).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function Spinner() {
  return <span className="earn-stake__spinner" aria-hidden />;
}

function InfoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 7.2v4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="8" cy="5" r="0.7" fill="currentColor" />
    </svg>
  );
}

function StatCell({ label, value, title }: { label: string; value: string; title: string }) {
  return (
    <div className="earn-stake__stat">
      <div className="earn-stake__stat-label">
        <span>{label}</span>
        <span className="earn-stake__stat-hint" title={title}>
          <InfoIcon />
        </span>
      </div>
      <p className="earn-stake__stat-value">{value}</p>
    </div>
  );
}

/** Chainlink-style 270° horseshoe — gap at bottom, pill caps, forest green. */
function PoolGauge({
  yourStake,
  totalStaked,
}: {
  yourStake: bigint | undefined;
  totalStaked: bigint | undefined;
}) {
  const yours = yourStake ?? BigInt(0);
  const total = totalStaked ?? BigInt(0);
  const pct = total > BigInt(0) ? Math.min(100, Number((yours * BigInt(10_000)) / total) / 100) : 0;

  const r = 90;
  const cx = 140;
  const cy = 118;
  const stroke = 18;
  const arcDeg = 270;
  // Angle from 12 o'clock, clockwise. 225°→135° = horseshoe open at bottom.
  const polar = (angleFromTop: number) => {
    const rad = ((angleFromTop - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const start = polar(225);
  const end = polar(135);
  const arcPath = `M ${start.x} ${start.y} A ${r} ${r} 0 1 1 ${end.x} ${end.y}`;
  const arcLen = (arcDeg / 360) * 2 * Math.PI * r;
  const filledLen = (pct / 100) * arcLen;
  // viewBox 280×230 → center sits at 50% / ~51.3%
  const centerTop = `${(cy / 230) * 100}%`;

  return (
    <div className="earn-stake__gauge-body">
      <div className="earn-stake__gauge-wrap">
        <svg viewBox="0 0 280 230" className="earn-stake__gauge-svg" aria-hidden>
          <path d={arcPath} fill="none" stroke="#2e2e2e" strokeWidth={stroke} strokeLinecap="round" />
          {pct > 0 ? (
            <path
              d={arcPath}
              fill="none"
              stroke="#8a837c"
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${filledLen} ${arcLen}`}
              style={{ transition: "stroke-dasharray 0.55s ease" }}
            />
          ) : null}
        </svg>
        <div className="earn-stake__gauge-center" style={{ top: centerTop }}>
          <p className="earn-stake__gauge-eyebrow">Fee Rewards Pool</p>
          <p className="earn-stake__gauge-value">{fmt(yourStake, MON_DECIMALS, 2)}</p>
          <p className="earn-stake__gauge-sub">/ {fmt(totalStaked, MON_DECIMALS, 2)} MON</p>
        </div>
      </div>

      <div className="earn-stake__legend">
        <span className="earn-stake__legend-item">
          <span className="earn-stake__dot" />
          Your stake
        </span>
        <span className="earn-stake__legend-item">
          <span className="earn-stake__dot earn-stake__dot--muted" />
          Rest of pool
        </span>
      </div>
    </div>
  );
}

export default function StakePanel() {
  const { open } = useAppKit();
  const { address, isConnected } = useAppKitAccount();
  const toast = useTradeToast();
  const queryClient = useQueryClient();
  const client = usePublicClient({ chainId: ACTIVE_CHAIN_ID });
  const { writeContractAsync, isPending } = useWriteContract();
  const [amount, setAmount] = useState("");
  const [tab, setTab] = useState<Tab>("stake");
  const [txPhase, setTxPhase] = useState<TxPhase>("idle");

  const stakingReady = Boolean(STAKING_REWARDS_ADDRESS && MON_TOKEN_ADDRESS);
  const busy = isPending || txPhase !== "idle";

  const { data: monBalance } = useReadContract({
    address: MON_TOKEN_ADDRESS ?? undefined,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address as `0x${string}`] : undefined,
    query: { enabled: Boolean(isConnected && address && MON_TOKEN_ADDRESS), refetchInterval: 15_000 },
  });

  const { data: allowance } = useReadContract({
    address: MON_TOKEN_ADDRESS ?? undefined,
    abi: erc20Abi,
    functionName: "allowance",
    args:
      address && STAKING_REWARDS_ADDRESS
        ? [address as `0x${string}`, STAKING_REWARDS_ADDRESS]
        : undefined,
    query: { enabled: Boolean(isConnected && address && stakingReady), refetchInterval: 15_000 },
  });

  const { data: staked } = useReadContract({
    address: STAKING_REWARDS_ADDRESS ?? undefined,
    abi: stakingRewardsAbi,
    functionName: "balanceOf",
    args: address ? [address as `0x${string}`] : undefined,
    query: { enabled: Boolean(isConnected && address && STAKING_REWARDS_ADDRESS), refetchInterval: 12_000 },
  });

  const { data: earned } = useReadContract({
    address: STAKING_REWARDS_ADDRESS ?? undefined,
    abi: stakingRewardsAbi,
    functionName: "earned",
    args: address ? [address as `0x${string}`] : undefined,
    query: { enabled: Boolean(isConnected && address && STAKING_REWARDS_ADDRESS), refetchInterval: 12_000 },
  });

  const { data: totalStaked, isPending: totalPending } = useReadContract({
    address: STAKING_REWARDS_ADDRESS ?? undefined,
    abi: stakingRewardsAbi,
    functionName: "totalSupply",
    query: { enabled: Boolean(STAKING_REWARDS_ADDRESS), refetchInterval: 20_000 },
  });

  const { data: rewardRate, isPending: ratePending } = useReadContract({
    address: STAKING_REWARDS_ADDRESS ?? undefined,
    abi: stakingRewardsAbi,
    functionName: "rewardRate",
    query: { enabled: Boolean(STAKING_REWARDS_ADDRESS), refetchInterval: 20_000 },
  });

  const { data: periodFinish, isPending: periodPending } = useReadContract({
    address: STAKING_REWARDS_ADDRESS ?? undefined,
    abi: stakingRewardsAbi,
    functionName: "periodFinish",
    query: { enabled: Boolean(STAKING_REWARDS_ADDRESS), refetchInterval: 30_000 },
  });

  const showSkeleton =
    stakingReady && (totalPending || ratePending || periodPending) && totalStaked == null;

  const rewardRateLabel = useMemo(() => {
    if (rewardRate == null || totalStaked == null || totalStaked === BigInt(0)) return "—";
    const active = periodFinish != null && Number(periodFinish) > Date.now() / 1000;
    if (!active || rewardRate === BigInt(0)) return "—";
    const yearlyUsdg = Number(formatUnits(rewardRate * BigInt(365 * 24 * 60 * 60), USDG_DECIMALS));
    const tvlMon = Number(formatUnits(totalStaked, MON_DECIMALS));
    if (!Number.isFinite(yearlyUsdg) || !Number.isFinite(tvlMon) || tvlMon <= 0) return "—";
    const apr = (yearlyUsdg / tvlMon) * 100;
    return `${apr.toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
  }, [rewardRate, totalStaked, periodFinish]);

  const parsed = (() => {
    try {
      if (!amount.trim()) return null;
      return parseUnits(amount.trim(), MON_DECIMALS);
    } catch {
      return null;
    }
  })();

  const refresh = () => {
    void queryClient.invalidateQueries();
  };

  const ensureWallet = () => {
    if (!projectId) {
      toast.error("Wallet connect not set up", "Add NEXT_PUBLIC_REOWN_PROJECT_ID to .env.");
      return false;
    }
    if (!isConnected) {
      open();
      return false;
    }
    return true;
  };

  const onDeposit = async () => {
    if (!ensureWallet() || !STAKING_REWARDS_ADDRESS || !MON_TOKEN_ADDRESS || parsed == null) return;
    if (parsed <= BigInt(0)) {
      toast.error("Enter an amount", "Set how much MON to deposit.");
      return;
    }
    if (!client) {
      toast.error("Wallet not ready", "Reconnect and try again.");
      return;
    }
    try {
      if ((allowance ?? BigInt(0)) < parsed) {
        setTxPhase("approving");
        const approveHash = await writeContractAsync({
          address: MON_TOKEN_ADDRESS,
          abi: erc20Abi,
          functionName: "approve",
          args: [STAKING_REWARDS_ADDRESS, parsed],
        });
        await waitForSuccessfulTx(client, approveHash);
      }
      setTxPhase("depositing");
      const stakeHash = await writeContractAsync({
        address: STAKING_REWARDS_ADDRESS,
        abi: stakingRewardsAbi,
        functionName: "stake",
        args: [parsed],
      });
      await waitForSuccessfulTx(client, stakeHash);
      toast.success("Deposit complete", `${fmt(parsed, MON_DECIMALS, 4)} MON staked for fee rewards.`);
      setAmount("");
      refresh();
    } catch (err) {
      if (isUserRejected(err)) {
        toast.info("Cancelled", "No transaction was sent.");
        return;
      }
      toast.error("Deposit failed", humanizeTxError(err));
    } finally {
      setTxPhase("idle");
    }
  };

  const onUnstake = async () => {
    if (!ensureWallet() || !STAKING_REWARDS_ADDRESS) return;
    const qty = parsed != null && parsed > BigInt(0) ? parsed : staked;
    if (qty == null || qty <= BigInt(0)) {
      toast.error("Enter an amount", "Set how much MON to withdraw.");
      return;
    }
    if (!client) {
      toast.error("Wallet not ready", "Reconnect and try again.");
      return;
    }
    try {
      setTxPhase("unstaking");
      const hash = await writeContractAsync({
        address: STAKING_REWARDS_ADDRESS,
        abi: stakingRewardsAbi,
        functionName: "withdraw",
        args: [qty],
      });
      await waitForSuccessfulTx(client, hash);
      toast.success("Unstake complete", `${fmt(qty, MON_DECIMALS, 4)} MON returned to your wallet.`);
      setAmount("");
      refresh();
    } catch (err) {
      if (isUserRejected(err)) {
        toast.info("Cancelled", "No transaction was sent.");
        return;
      }
      toast.error("Unstake failed", humanizeTxError(err));
    } finally {
      setTxPhase("idle");
    }
  };

  if (!stakingReady) {
    return (
      <div className="earn-stake__empty">
        Staking contracts are not configured for this deployment.
      </div>
    );
  }

  if (showSkeleton) {
    return <StakeSkeleton />;
  }

  const maxSource = tab === "stake" ? monBalance : staked;
  const canSubmit =
    isConnected &&
    !busy &&
    (tab === "stake"
      ? parsed != null && parsed > BigInt(0)
      : (parsed != null && parsed > BigInt(0)) || (staked != null && staked > BigInt(0)));

  const ctaLabel = (() => {
    if (!isConnected) return "Connect wallet";
    if (txPhase === "approving") return "Approving…";
    if (txPhase === "depositing") return "Depositing…";
    if (txPhase === "unstaking") return "Unstaking…";
    if (tab === "stake") return "Deposit";
    return "Unstake";
  })();

  return (
    <div className="earn-stake">
      <div className="earn-stake__banner">
        <span className="earn-stake__banner-icon">i</span>
        <div className="earn-stake__banner-body">
          <p className="earn-stake__banner-title">Welcome to Encrypted Finance staking</p>
          <p className="earn-stake__banner-text">
            Stake MON to earn USDG from trading fees. Half of the {TRADE_FEE_BPS / 100}% protocol fee is
            routed to stakers when the fee router distributes.
          </p>
        </div>
      </div>

      <div className="earn-stake__mobile-stats" aria-label="Pool stats">
        <div className="earn-stake__mobile-stat">
          <p className="earn-stake__mobile-stat-label">Your stake</p>
          <p className="earn-stake__mobile-stat-value">{fmt(staked, MON_DECIMALS)} MON</p>
        </div>
        <div className="earn-stake__mobile-stat">
          <p className="earn-stake__mobile-stat-label">Total pool</p>
          <p className="earn-stake__mobile-stat-value">{fmt(totalStaked, MON_DECIMALS)} MON</p>
        </div>
        <div className="earn-stake__mobile-stat">
          <p className="earn-stake__mobile-stat-label">Reward rate</p>
          <p className="earn-stake__mobile-stat-value">{rewardRateLabel}</p>
        </div>
        <div className="earn-stake__mobile-stat">
          <p className="earn-stake__mobile-stat-label">Claimable</p>
          <p className="earn-stake__mobile-stat-value">{fmt(earned, USDG_DECIMALS)} USDG</p>
        </div>
      </div>

      <div className="earn-stake__grid">
        <section className="earn-stake__card earn-stake__card-pad">
          <div className="earn-stake__tabs" role="tablist" aria-label="Stake mode">
            {(
              [
                ["stake", "Stake"],
                ["unstake", "Unstake"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                disabled={busy}
                className={`earn-stake__tab${tab === id ? " earn-stake__tab--active" : ""}`}
                onClick={() => {
                  setTab(id);
                  setAmount("");
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="earn-stake__body">
            <label className="earn-stake__amount">
              <img src="/favicon.png" alt="" className="earn-stake__token" width={24} height={24} />
              <input
                className="earn-stake__input"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
                placeholder="Amount"
                aria-label="MON amount"
                disabled={busy}
              />
              <button
                type="button"
                className="earn-stake__max"
                disabled={busy}
                onClick={() => setAmount(maxSource != null ? formatUnits(maxSource, MON_DECIMALS) : "")}
              >
                Max
              </button>
            </label>

            <div className="earn-stake__stats">
              <StatCell
                label="Variable reward rate"
                value={rewardRateLabel}
                title="Estimated annual USDG yield per MON while a reward epoch is active (face rate)."
              />
              <StatCell
                label="Wallet balance"
                value={`${fmt(monBalance, MON_DECIMALS)} MON`}
                title="MON available in your connected wallet."
              />
              <StatCell
                label="Your stake"
                value={`${fmt(staked, MON_DECIMALS)} MON`}
                title="MON currently locked in the rewards contract."
              />
              <StatCell
                label="Claimable rewards"
                value={`${fmt(earned, USDG_DECIMALS)} USDG`}
                title="USDG fee share accrued to your stake. Claim anytime."
              />
            </div>

            <div className="earn-stake__actions">
              <button
                type="button"
                className={`earn-stake__cta${tab === "unstake" ? " earn-stake__cta--unstake" : ""}${
                  busy && txPhase !== "idle" ? " earn-stake__cta--busy" : ""
                }`}
                disabled={(!canSubmit && isConnected) || busy}
                onClick={() => {
                  if (!isConnected) {
                    ensureWallet();
                    return;
                  }
                  if (busy) return;
                  void (tab === "stake" ? onDeposit() : onUnstake());
                }}
              >
                {busy && txPhase !== "idle" ? <Spinner /> : null}
                {ctaLabel}
              </button>
            </div>
          </div>
        </section>

        <section className="earn-stake__card earn-stake__gauge-card earn-stake__gauge-card--desktop">
          <PoolGauge yourStake={staked} totalStaked={totalStaked} />
        </section>
      </div>
    </div>
  );
}
