"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "../../../lib/auth";
import { readBalances, type Balances } from "../../../lib/exec/chains";
import { flowRunning, sweepToElysium } from "../../../lib/exec/flow";
import { fetchGtradePositions, type GtradePosition } from "../../../lib/exec/gtrade";
import { readLeverUpPositions, type LeverUpPosition } from "../../../lib/exec/leverup";
import { PERP_MARKETS } from "../../../lib/hl";

export type Position = LeverUpPosition | GtradePosition;

/** An order sent but not yet visible as a position (gTrade fills after its oracle answers). */
export type PendingOrder = { key: string; marketId: string; isLong: boolean; margin: number; leverage: number; at: number; baseline: number };
const PENDING_TTL = 120_000;

const countFor = (positions: Position[], marketId: string) => {
  const m = PERP_MARKETS.find((x) => x.id === marketId);
  if (!m) return 0;
  return positions.filter((p) =>
    p.venue === "leverup" ? m.venue === "leverup" && p.pairBase.toLowerCase() === String(m.venueRef).toLowerCase() : m.venue === "gtrade" && p.pairIndex === m.venueRef,
  ).length;
};

type Account = {
  balances: Balances | null;
  positions: Position[];
  pending: PendingOrder[];
  loading: boolean;
  refresh: () => void;
  /** show an order as "Filling" until it appears in positions */
  addPending: (o: Omit<PendingOrder, "key" | "at" | "baseline">) => void;
};

const Ctx = createContext<Account>({ balances: null, positions: [], pending: [], loading: false, refresh: () => {}, addPending: () => {} });
export const useAccount = () => useContext(Ctx);

const LEVERUP_BASES = PERP_MARKETS.filter((m) => m.venue === "leverup").map((m) => m.venueRef as `0x${string}`);

export function AccountProvider({ children }: { children: ReactNode }) {
  const { address, walletFor } = useAuth();
  const [balances, setBalances] = useState<Balances | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [pending, setPending] = useState<PendingOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const positionsRef = useRef<Position[]>([]);
  useEffect(() => {
    positionsRef.current = positions;
  }, [positions]);
  const addPending = useCallback((o: Omit<PendingOrder, "key" | "at" | "baseline">) => {
    const at = Date.now();
    setPending((list) => [...list, { ...o, key: `${o.marketId}:${at}`, at, baseline: countFor(positionsRef.current, o.marketId) }]);
  }, []);
  const hasPending = pending.length > 0;


  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const [b, lu, gt] = await Promise.allSettled([
        readBalances(address),
        readLeverUpPositions(address, LEVERUP_BASES),
        fetchGtradePositions(address),
      ]);
      if (cancelled) return;
      if (b.status === "fulfilled") setBalances(b.value);
      const next = [...(lu.status === "fulfilled" ? lu.value : []), ...(gt.status === "fulfilled" ? gt.value : [])];
      setPositions(next);
      // a pending order clears once its market shows one more position than when it was sent, or after a timeout
      setPending((list) => {
        const kept = list.filter((o) => Date.now() - o.at < PENDING_TTL && countFor(next, o.marketId) <= o.baseline);
        return kept.length === list.length ? list : kept;
      });
      setLoading(false);
    };
    void load();
    const t = window.setInterval(load, hasPending ? 3_000 : 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [address, tick, hasPending]);

  // Resume: an order interrupted after funding (tab closed, network drop) can leave USDC on a
  // venue chain. Once per visit, if no order is running, quietly return it to Elysium.
  useEffect(() => {
    if (!address || !balances) return;
    const key = `ef:resumed:${address}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {}
    if (flowRunning(address)) return;
    void (async () => {
      for (const chain of ["monad", "arbitrum"] as const) {
        if (balances[chain].usdc >= 1) {
          // never swallow this silently: a failed sweep leaves the user's USDC on the venue chain
          await sweepToElysium(address, walletFor, chain).catch((e) => console.error(`Returning USDC from ${chain} failed:`, e));
        }
      }
      refresh();
    })();
  }, [address, balances, walletFor, refresh]);

  const value = useMemo(
    () =>
      address
        ? { balances, positions, pending, loading, refresh, addPending }
        : { balances: null, positions: [], pending: [], loading: false, refresh, addPending },
    [address, balances, positions, pending, loading, refresh, addPending],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
