"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { erc20Abi, formatUnits } from "viem";
import { useReadContract, useReadContracts } from "wagmi";
import { clmsrMarketCoreAbi } from "../../lib/abi/clmsr-market-core";
import { stakingRewardsAbi } from "../../lib/abi/staking-rewards";
import {
  CLMSR_CORE_ADDRESS,
  marketIdFor,
  STAKING_ENABLED,
  STAKING_REWARDS_ADDRESS,
} from "../../lib/contracts";
import { USDG_ADDRESS, USDG_DECIMALS } from "../../lib/tokens";
import { Bone } from "../trade/skeletons";
import { useMarketPickerRows, type MarketRowData } from "../trade/market-picker";

const MON_DECIMALS = 18;

function price(value: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtCompactUsd(value: number | null | undefined) {
  const n = value != null && Number.isFinite(value) ? value : 0;
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    notation: n >= 1_000_000 ? "compact" : "standard",
  });
}

function CollateralUsdg({ value }: { value: number | null | undefined }) {
  return (
    <>
      <span>{fmtCompactUsd(value)}</span>
      <img src="/logos/usdg.png" alt="" className="markets-usdg-mark" />
      <span>USDG</span>
    </>
  );
}

function fmtVolume(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "—";
  return value.toLocaleString("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  });
}

function fmtMon(value: bigint | undefined) {
  if (value == null) return "—";
  const n = Number(formatUnits(value, MON_DECIMALS));
  if (!Number.isFinite(n)) return "—";
  return `${n.toLocaleString("en-US", { maximumFractionDigits: n >= 1000 ? 0 : 2 })} MON`;
}

function MonCoins() {
  return (
    <div className="markets-coins" aria-hidden>
      <span className="markets-coin markets-coin--a">
        <img src="/favicon.png" alt="" />
      </span>
      <span className="markets-coin markets-coin--b">
        <img src="/favicon.png" alt="" />
      </span>
    </div>
  );
}

function StakePromo({
  loading,
  totalStaked,
  aprLabel,
}: {
  loading: boolean;
  totalStaked?: bigint;
  aprLabel: string;
}) {
  if (loading) {
    return (
      <section className="markets-promo" aria-hidden>
        <div className="markets-promo__lead">
          <Bone className="h-14 w-[4.5rem] shrink-0 rounded-xl" />
          <div className="markets-promo__copy" style={{ display: "grid", gap: "0.45rem", flex: 1 }}>
            <Bone className="h-4 w-28" />
            <Bone className="h-3.5 w-56" />
          </div>
        </div>
        <div className="markets-promo__metrics">
          <div className="markets-promo__metric">
            <Bone className="h-2.5 w-16" />
            <Bone className="mt-2 h-7 w-24" />
          </div>
          <div className="markets-promo__metric">
            <Bone className="h-2.5 w-10" />
            <Bone className="mt-2 h-7 w-14" />
          </div>
          <Bone className="h-9 w-24 rounded-lg" />
        </div>
      </section>
    );
  }

  return (
    <section className="markets-promo" aria-label="Stake MON">
      <div className="markets-promo__lead">
        <MonCoins />
        <div className="markets-promo__copy">
          <h2 className="markets-promo__title">Stake MON</h2>
          <p className="markets-promo__sub">Earn USDG from trading fees. Unstake anytime.</p>
        </div>
      </div>

      <div className="markets-promo__metrics">
        <div className="markets-promo__metric">
          <p className="markets-promo__metric-label">Total staked</p>
          <p className="markets-promo__metric-value">{fmtMon(totalStaked)}</p>
        </div>
        <div className="markets-promo__metric">
          <p className="markets-promo__metric-label">APR</p>
          <p className="markets-promo__metric-value">{aprLabel}</p>
        </div>
        <Link href="/earn" className="markets-promo__cta">
          View details
        </Link>
      </div>
    </section>
  );
}

type ChainMarket = {
  isActive: boolean;
  settled: boolean;
  liquidityParameter: bigint;
};

const MARKET_SYMBOLS = ["NVDA", "AAPL", "TSLA", "MSFT", "AMZN"] as const;

function useMarketCollateral() {
  const { data: collateralRaw, isPending } = useReadContract({
    address: USDG_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: CLMSR_CORE_ADDRESS ? [CLMSR_CORE_ADDRESS] : undefined,
    query: {
      enabled: Boolean(CLMSR_CORE_ADDRESS),
      refetchInterval: 20_000,
    },
  });

  const configured = useMemo(
    () =>
      MARKET_SYMBOLS.map((id) => ({ id, mid: marketIdFor(id) })).filter(
        (m): m is { id: (typeof MARKET_SYMBOLS)[number]; mid: bigint } => m.mid != null,
      ),
    [],
  );

  const contracts = useMemo(
    () =>
      configured.map((m) => ({
        address: CLMSR_CORE_ADDRESS as `0x${string}`,
        abi: clmsrMarketCoreAbi,
        functionName: "getMarket" as const,
        args: [m.mid] as const,
      })),
    [configured],
  );

  const { data: marketStates } = useReadContracts({
    contracts,
    query: {
      enabled: Boolean(CLMSR_CORE_ADDRESS && contracts.length),
      refetchInterval: 30_000,
    },
  });

  const liveCount = useMemo(() => {
    if (!marketStates) return null;
    let n = 0;
    for (const row of marketStates) {
      if (row.status !== "success" || !row.result) continue;
      const market = row.result as ChainMarket;
      if (market.isActive && !market.settled) n += 1;
    }
    return n;
  }, [marketStates]);

  const metaBySymbol = useMemo(() => {
    const map = new Map<string, { status: "Live" | "Settled" | "Inactive"; liquidity: number | null }>();
    marketStates?.forEach((row, i) => {
      const symbol = configured[i]?.id;
      if (!symbol) return;
      if (row.status !== "success" || !row.result) {
        map.set(symbol, { status: "Inactive", liquidity: null });
        return;
      }
      const market = row.result as ChainMarket;
      const liquidity = Number(formatUnits(market.liquidityParameter, 18));
      const status = market.settled ? "Settled" : market.isActive ? "Live" : "Inactive";
      map.set(symbol, {
        status,
        liquidity: Number.isFinite(liquidity) ? liquidity : null,
      });
    });
    return map;
  }, [marketStates, configured]);

  const collateralUsd =
    collateralRaw != null ? Number(formatUnits(collateralRaw, USDG_DECIMALS)) : null;

  return { collateralUsd, liveCount, metaBySymbol, collateralPending: isPending };
}

function MarketsPageSkeleton() {
  return (
    <div className="markets-page" aria-busy="true" aria-label="Loading markets">
      <StakePromo loading totalStaked={undefined} aprLabel="—" />

      <div className="markets-stats">
        <div className="markets-stats__item">
          <Bone className="h-3 w-24" />
          <Bone className="h-3.5 w-28" />
        </div>
        <div className="markets-stats__item">
          <Bone className="h-3 w-20" />
          <Bone className="h-3.5 w-8" />
        </div>
      </div>

      <div className="markets-toolbar">
        <Bone className="markets-search-bone h-[2.15rem] flex-1 rounded-lg sm:h-11 sm:rounded-[0.65rem]" />
        <Bone className="h-[2.15rem] w-24 rounded-lg sm:h-11 sm:w-32 sm:rounded-[0.65rem]" />
      </div>

      <div className="markets-table-wrap">
        <div className="markets-table">
          <div className="markets-table__head">
            <span>Asset</span>
            <span>Mark</span>
            <span>24h</span>
            <span>Band</span>
            <span>Collateral</span>
            <span>Closes</span>
            <span />
          </div>
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="markets-table__row" style={{ cursor: "default" }}>
              <div className="markets-asset">
                <Bone className="h-8 w-8 shrink-0 rounded-full" />
                <div style={{ display: "grid", gap: "0.35rem" }}>
                  <Bone className="h-3.5 w-20" />
                  <Bone className="h-2.5 w-10" />
                </div>
              </div>
              <div>
                <Bone className="h-3.5 w-14" />
                <Bone className="mt-1.5 h-2.5 w-10" />
              </div>
              <Bone className="h-3.5 w-12" />
              <Bone className="h-3.5 w-20" />
              <Bone className="h-3.5 w-12" />
              <Bone className="h-3.5 w-14" />
              <Bone className="h-8 w-16 justify-self-end rounded-md" />
            </div>
          ))}
        </div>
        <div className="markets-cards markets-cards-skeleton">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="markets-card">
              <div className="markets-asset">
                <Bone className="h-8 w-8 shrink-0 rounded-full" />
                <div style={{ display: "grid", gap: "0.35rem" }}>
                  <Bone className="h-3.5 w-24" />
                  <Bone className="h-2.5 w-12" />
                </div>
              </div>
              <div className="markets-card__rows">
                {Array.from({ length: 4 }, (_, j) => (
                  <div key={j} className="markets-card__row">
                    <Bone className="h-3 w-16" />
                    <Bone className="h-3.5 w-20" />
                  </div>
                ))}
              </div>
              <Bone className="h-10 w-full rounded-[0.55rem]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function marketMetrics(row: MarketRowData) {
  const snap = row.snapshot;
  const up = (snap?.changePct ?? 0) >= 0;
  const changeAbs = snap ? Math.abs(snap.changePct).toFixed(2) : null;
  return { snap, up, changeAbs };
}

function MarketCard({
  row,
  closesIn,
  status,
  liquidity,
  collateralUsd,
  onPick,
}: {
  row: MarketRowData;
  closesIn: string;
  status: string;
  liquidity: number | null;
  collateralUsd: number | null;
  onPick: () => void;
}) {
  const { snap, up, changeAbs } = marketMetrics(row);
  const liquidityLabel =
    liquidity != null
      ? liquidity.toLocaleString("en-US", { maximumFractionDigits: 2 })
      : null;

  return (
    <article className="markets-card">
      <div className="markets-asset">
        <span className="markets-asset__mark">
          <img
            src={row.mark}
            alt=""
            className={row.markInvert ? "invert" : undefined}
          />
        </span>
        <span>
          <p className="markets-asset__name">{row.name}</p>
          <p className="markets-asset__symbol">{row.symbol}</p>
        </span>
      </div>

      <div className="markets-card__rows">
        <div className="markets-card__row">
          <p className="markets-card__label">Mark</p>
          <p className="markets-card__value">
            {snap ? `$${price(snap.mark)}` : row.failed ? "—" : "…"}
            <span className="markets-card__value-sub">{status}</span>
          </p>
        </div>
        <div className="markets-card__row">
          <p className="markets-card__label">24h</p>
          <p className={`markets-card__value ${snap ? (up ? "markets-up" : "markets-down") : "markets-muted"}`}>
            {changeAbs != null ? `${up ? "+" : "−"}${changeAbs}%` : "—"}
            {snap ? (
              <span className="markets-card__value-sub">
                {`${up ? "+" : "−"}$${price(Math.abs(snap.change))}`}
              </span>
            ) : null}
          </p>
        </div>
        <div className="markets-card__divider" />
        <div className="markets-card__row">
          <p className="markets-card__label">Band</p>
          <p className="markets-card__value">
            {snap ? `$${snap.bandLow}–$${snap.bandHigh}` : "—"}
            {snap ? (
              <span className="markets-card__value-sub">Vol {fmtVolume(snap.volume24h)}</span>
            ) : null}
          </p>
        </div>
        <div className="markets-card__row">
          <p className="markets-card__label">Collateral</p>
          <p className="markets-card__value markets-cell-usdg">
            <CollateralUsdg value={collateralUsd} />
          </p>
        </div>
        <div className="markets-card__row">
          <p className="markets-card__label">Closes</p>
          <p className="markets-card__value">
            {closesIn}
            {liquidityLabel != null ? (
              <span className="markets-card__value-sub">α {liquidityLabel}</span>
            ) : null}
          </p>
        </div>
      </div>

      <button type="button" className="markets-card__cta" onClick={onPick}>
        View details
      </button>
    </article>
  );
}

function MarketRow({
  row,
  closesIn,
  status,
  liquidity,
  collateralUsd,
  onPick,
}: {
  row: MarketRowData;
  closesIn: string;
  status: string;
  liquidity: number | null;
  collateralUsd: number | null;
  onPick: () => void;
}) {
  const { snap, up, changeAbs } = marketMetrics(row);
  const liquidityLabel =
    liquidity != null
      ? liquidity.toLocaleString("en-US", { maximumFractionDigits: 2 })
      : null;

  return (
    <button type="button" className="markets-table__row" onClick={onPick}>
      <span className="markets-asset">
        <span className="markets-asset__mark">
          <img
            src={row.mark}
            alt=""
            className={row.markInvert ? "invert" : undefined}
          />
        </span>
        <span>
          <p className="markets-asset__name">{row.name}</p>
          <p className="markets-asset__symbol">{row.symbol}</p>
        </span>
      </span>

      <span>
        <p className="markets-cell-primary">
          {snap ? `$${price(snap.mark)}` : row.failed ? "—" : "…"}
        </p>
        <p className="markets-cell-secondary">{status}</p>
      </span>

      <span>
        <p className={`markets-cell-primary ${snap ? (up ? "markets-up" : "markets-down") : "markets-muted"}`}>
          {changeAbs != null ? `${up ? "+" : "−"}${changeAbs}%` : "—"}
        </p>
        <p className="markets-cell-secondary">
          {snap ? `${up ? "+" : "−"}$${price(Math.abs(snap.change))}` : "—"}
        </p>
      </span>

      <span>
        <p className="markets-cell-primary">
          {snap ? `$${snap.bandLow}–$${snap.bandHigh}` : "—"}
        </p>
        <p className="markets-cell-secondary">
          {snap ? `Vol ${fmtVolume(snap.volume24h)}` : "Friday close"}
        </p>
      </span>

      <span>
        <p className="markets-cell-primary markets-cell-usdg">
          <CollateralUsdg value={collateralUsd} />
        </p>
        <p className="markets-cell-secondary">
          {liquidityLabel != null ? `α ${liquidityLabel}` : "In market core"}
        </p>
      </span>

      <span>
        <p className="markets-cell-primary">{closesIn}</p>
        <p className="markets-cell-secondary">Session</p>
      </span>

      <span className="markets-details">Details</span>
    </button>
  );
}

export default function MarketsPanel() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const { rows, closesIn, showSkeleton } = useMarketPickerRows(true);
  const { collateralUsd, liveCount, metaBySymbol, collateralPending } = useMarketCollateral();

  const { data: totalStaked, isPending: stakePending } = useReadContract({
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

  const aprLabel = useMemo(() => {
    if (rewardRate == null || totalStaked == null || totalStaked === BigInt(0)) return "—";
    const active = periodFinish != null && Number(periodFinish) > Date.now() / 1000;
    if (!active || rewardRate === BigInt(0)) return "—";
    const yearlyUsdg = Number(formatUnits(rewardRate * BigInt(365 * 24 * 60 * 60), USDG_DECIMALS));
    const tvlMon = Number(formatUnits(totalStaked, MON_DECIMALS));
    if (!Number.isFinite(yearlyUsdg) || !Number.isFinite(tvlMon) || tvlMon <= 0) return "—";
    return `${((yearlyUsdg / tvlMon) * 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
  }, [rewardRate, totalStaked, periodFinish]);

  const pageLoading =
    showSkeleton ||
    (Boolean(STAKING_REWARDS_ADDRESS) &&
      (stakePending || ratePending || periodPending) &&
      totalStaked == null) ||
    (collateralPending && collateralUsd == null);

  const filtered = rows.filter((row) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      row.symbol.toLowerCase().includes(q) ||
      row.name.toLowerCase().includes(q) ||
      row.id.toLowerCase().includes(q)
    );
  });

  if (pageLoading) {
    return <MarketsPageSkeleton />;
  }

  return (
    <div className="markets-page">
      {STAKING_ENABLED ? (
        <StakePromo loading={false} totalStaked={totalStaked} aprLabel={aprLabel} />
      ) : null}

      <div className="markets-stats">
        <div className="markets-stats__item">
          <span className="markets-stats__label">Total collateral</span>
          <span className="markets-stats__value markets-stats__value--usdg">
            <CollateralUsdg value={collateralUsd} />
          </span>
        </div>
        <div className="markets-stats__item">
          <span className="markets-stats__label">Live markets</span>
          <span className="markets-stats__value">
            {liveCount != null ? liveCount : rows.length}
          </span>
        </div>
      </div>

      <div className="markets-toolbar">
        <label className="markets-search">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search asset name, symbol, or address"
            aria-label="Search markets"
          />
        </label>
        <span className="markets-chip">
          All markets
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
            <path d="M3 4.5 6 2l3 2.5M3 7.5 6 10l3-2.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>

      <div className="markets-table-wrap">
        {filtered.length === 0 ? (
          <p className="markets-empty">No markets match your search.</p>
        ) : (
          <>
            <div className="markets-table">
              <div className="markets-table__head">
                <span>Asset</span>
                <span>Mark</span>
                <span>24h</span>
                <span>Band</span>
                <span>Collateral</span>
                <span>Closes</span>
                <span />
              </div>
              {filtered.map((row) => {
                const meta = metaBySymbol.get(row.id);
                return (
                  <MarketRow
                    key={row.id}
                    row={row}
                    closesIn={closesIn}
                    status={meta?.status ?? "Live"}
                    liquidity={meta?.liquidity ?? null}
                    collateralUsd={collateralUsd}
                    onPick={() => router.push(`/trade/${row.id}`)}
                  />
                );
              })}
            </div>
            <div className="markets-cards">
              {filtered.map((row) => {
                const meta = metaBySymbol.get(row.id);
                return (
                  <MarketCard
                    key={row.id}
                    row={row}
                    closesIn={closesIn}
                    status={meta?.status ?? "Live"}
                    liquidity={meta?.liquidity ?? null}
                    collateralUsd={collateralUsd}
                    onPick={() => router.push(`/trade/${row.id}`)}
                  />
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
