"use client";

import { useState } from "react";
import { PositionsRefreshButton, PositionsTable } from "./positions-table";

const TABS = [
  { id: "positions", label: "Positions" },
  { id: "history", label: "Trade History" },
  { id: "settlements", label: "Settlements" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const EMPTY: Record<TabId, string> = {
  positions: "No open positions yet",
  history: "Your trades will appear here",
  settlements: "Settled claims will appear here",
};

export default function PositionsPanel({ preview = false }: { preview?: boolean }) {
  const [tab, setTab] = useState<TabId>("positions");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 border-b border-white/[0.08] px-2">
        <div className="trade-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative shrink-0 px-2.5 py-2.5 text-[12px] whitespace-nowrap transition-colors ${
                  active ? "text-white" : "text-[#8b8b8b] hover:text-white"
                }`}
              >
                {item.label}
                {active ? (
                  <span className="absolute right-2 bottom-0 left-2 h-px bg-white" aria-hidden />
                ) : null}
              </button>
            );
          })}
        </div>
        {tab === "positions" && !preview ? <PositionsRefreshButton /> : null}
      </div>

      <div className="trade-scroll relative min-h-0 flex-1 overflow-auto">
        {tab === "positions" ? (
          <PositionsTable
            compact
            emptyLabel={preview ? "Positions load from your wallet" : EMPTY.positions}
            preview={preview}
          />
        ) : (
          <p className="absolute inset-0 flex items-center justify-center px-3 text-center text-[12px] text-[#8b8b8b]">
            {EMPTY[tab]}
          </p>
        )}
      </div>
    </div>
  );
}
