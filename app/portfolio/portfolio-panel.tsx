"use client";

import { useAppKit, useAppKitAccount } from "@reown/appkit/react";
import { useEffect, useMemo, useState } from "react";
import { erc20Abi, formatUnits, type Address } from "viem";
import { useChainId, useReadContracts } from "wagmi";
import { portfolioStockAssets, type PortfolioAsset } from "../../lib/stock-tokens";
import { USDG_DECIMALS, usdgAddress } from "../../lib/tokens";
import { projectId } from "../../lib/wagmi";
import type { MarketSnapshot } from "../api/market/route";
import { PositionsRefreshButton, PositionsTable } from "../trade/positions-table";
import { useTradeToast } from "../trade/trade-toast";

type Tab = "assets" | "positions";

function amountNumber(value: bigint | undefined, decimals: number) {
  if (value == null) return 0;
  const n = Number(formatUnits(value, decimals));
  return Number.isFinite(n) ? n : 0;
}

function fmtAmount(value: bigint | undefined, decimals: number, maxFrac: number) {
  return amountNumber(value, decimals).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxFrac,
  });
}

function fmtUsd(value: number) {
  if (!Number.isFinite(value)) return "$0.00";
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function useMarks(symbols: string[]) {
  const key = symbols.slice().sort().join(",");
  const [marks, setMarks] = useState<Record<string, MarketSnapshot>>({});

  useEffect(() => {
    if (!symbols.length) {
      setMarks({});
      return;
    }
    let alive = true;
    const load = async () => {
      const entries = await Promise.all(
        symbols.map(async (symbol) => {
          try {
            const res = await fetch(`/api/market?symbol=${symbol}`, { cache: "no-store" });
            if (!res.ok) throw new Error("feed");
            const data = (await res.json()) as MarketSnapshot;
            return [symbol, data] as const;
          } catch {
            return null;
          }
        }),
      );
      if (!alive) return;
      const next: Record<string, MarketSnapshot> = {};
      for (const row of entries) {
        if (row) next[row[0]] = row[1];
      }
      setMarks(next);
    };
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [key]);

  return marks;
}

function AssetMark({ asset }: { asset: PortfolioAsset }) {
  return (
    <span className="portfolio__mark">
      <img
        src={asset.mark}
        alt=""
        className={asset.markInvert ? "invert" : undefined}
      />
    </span>
  );
}

export default function PortfolioPanel() {
  const { open } = useAppKit();
  const { address, isConnected } = useAppKitAccount();
  const chainId = useChainId();
  const toast = useTradeToast();
  const owner = address as Address | undefined;
  const [tab, setTab] = useState<Tab>("assets");

  const assets = useMemo((): PortfolioAsset[] => {
    const usdg: PortfolioAsset = {
      id: "USDG",
      kind: "usdg",
      symbol: "USDG",
      name: "USDG",
      decimals: USDG_DECIMALS,
      address: usdgAddress(chainId),
      mark: "/logos/usdg.png",
    };
    return [usdg, ...portfolioStockAssets(chainId)];
  }, [chainId]);

  const readable = useMemo(
    () => assets.filter((a): a is PortfolioAsset & { address: Address } => Boolean(a.address)),
    [assets],
  );

  const { data: balances } = useReadContracts({
    contracts:
      owner != null
        ? readable.map((a) => ({
            address: a.address,
            abi: erc20Abi,
            functionName: "balanceOf" as const,
            args: [owner] as const,
          }))
        : [],
    query: {
      enabled: Boolean(isConnected && owner && readable.length),
      refetchInterval: 15_000,
    },
  });

  const balanceById = useMemo(() => {
    const map = new Map<string, bigint | undefined>();
    readable.forEach((asset, i) => {
      const row = balances?.[i];
      map.set(asset.id, row?.status === "success" ? (row.result as bigint) : undefined);
    });
    return map;
  }, [balances, readable]);

  const stockSymbols = useMemo(
    () => assets.filter((a) => a.kind === "stock").map((a) => a.symbol),
    [assets],
  );
  const marks = useMarks(stockSymbols);

  return (
    <div className="portfolio">
      <div className="portfolio__head">
        <div>
          <h1 className="portfolio__title">Portfolio</h1>
          <p className="portfolio__sub">Balances and open Friday-close positions.</p>
        </div>
        {!isConnected ? (
          <button
            type="button"
            className="portfolio__connect"
            onClick={() => {
              if (!projectId) {
                toast.error(
                  "Wallet connect not set up",
                  "Add NEXT_PUBLIC_REOWN_PROJECT_ID from cloud.reown.com to .env.",
                );
                return;
              }
              open();
            }}
          >
            Connect wallet
          </button>
        ) : null}
      </div>

      <section className="portfolio__card">
        <div className="portfolio__toolbar">
          <div className="portfolio__tabs" role="tablist" aria-label="Portfolio view">
            {(
              [
                ["assets", "Assets"],
                ["positions", "Positions"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={`portfolio__tab${tab === id ? " portfolio__tab--active" : ""}`}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "positions" ? <PositionsRefreshButton /> : null}
        </div>

        {tab === "assets" ? (
          <div className="portfolio__body">
            <div className="portfolio__assets">
              {assets.map((asset) => {
                const bal = balanceById.get(asset.id);
                const qty = isConnected ? amountNumber(asset.address ? bal : BigInt(0), asset.decimals) : null;
                const amountLabel =
                  qty == null
                    ? "—"
                    : fmtAmount(
                        asset.address ? bal : BigInt(0),
                        asset.decimals,
                        asset.kind === "usdg" ? 2 : 4,
                      );
                const usdLabel = (() => {
                  if (qty == null) return "—";
                  if (asset.kind === "usdg") return fmtUsd(qty);
                  const mark = marks[asset.symbol]?.mark;
                  if (mark == null || !Number.isFinite(mark)) return qty === 0 ? "$0.00" : "—";
                  return fmtUsd(qty * mark);
                })();
                return (
                  <div key={asset.id} className="portfolio__asset">
                    <div className="portfolio__asset-left">
                      <AssetMark asset={asset} />
                      <div>
                        <p className="portfolio__asset-name">{asset.name}</p>
                        <p className="portfolio__asset-symbol">{asset.symbol}</p>
                      </div>
                    </div>
                    <div>
                      <p className="portfolio__asset-bal">{amountLabel}</p>
                      <p className="portfolio__asset-unit">{usdLabel}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="portfolio__body portfolio__body--positions">
            <div className="trade-scroll overflow-x-auto">
              <PositionsTable emptyLabel="No open positions yet." />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
