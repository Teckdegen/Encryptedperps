"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "../../../lib/auth";
import { readBalances, type Balances } from "../../../lib/exec/chains";
import { fetchGtradePositions, type GtradePosition } from "../../../lib/exec/gtrade";
import { readLeverUpPositions, type LeverUpPosition } from "../../../lib/exec/leverup";
import { PERP_MARKETS } from "../../../lib/hl";

export type Position = LeverUpPosition | GtradePosition;

type Account = {
  balances: Balances | null;
  positions: Position[];
  loading: boolean;
  refresh: () => void;
};

const Ctx = createContext<Account>({ balances: null, positions: [], loading: false, refresh: () => {} });
export const useAccount = () => useContext(Ctx);

const LEVERUP_BASES = PERP_MARKETS.filter((m) => m.venue === "leverup").map((m) => m.venueRef as `0x${string}`);

export function AccountProvider({ children }: { children: ReactNode }) {
  const { address } = useAuth();
  const [balances, setBalances] = useState<Balances | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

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
      setPositions([...(lu.status === "fulfilled" ? lu.value : []), ...(gt.status === "fulfilled" ? gt.value : [])]);
      setLoading(false);
    };
    void load();
    const t = window.setInterval(load, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [address, tick]);

  const value = useMemo(
    () => (address ? { balances, positions, loading, refresh } : { balances: null, positions: [], loading: false, refresh }),
    [address, balances, positions, loading, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
