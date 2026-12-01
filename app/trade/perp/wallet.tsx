"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../../../lib/auth";
import { CHAINS, type ChainKey } from "../../../lib/exec/chains";
import { executeBridge, quoteBridge, type BridgeQuote } from "../../../lib/exec/relay";
import type { FlowStep } from "../../../lib/exec/trade";
import { useAccount } from "./account";
import { themeVars } from "./theme";

const fmt$ = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return createPortal(
    <div style={themeVars} className="fixed inset-0 z-[100] grid place-items-center bg-black/60 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`max-h-[90dvh] w-full overflow-y-auto rounded-2xl border border-white/10 bg-[#1d1d1d] p-5 text-[var(--paper)] shadow-2xl ${wide ? "max-w-[480px]" : "max-w-[420px]"}`}
      >
        <div className="flex items-start justify-between">
          <p className="text-[18px] font-medium">{title}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 grid h-8 w-8 place-items-center rounded-lg text-[var(--mist)] hover:bg-white/5 hover:text-[var(--paper)]">
            <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden>
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Deposit address, balances on both chains, and moving USDC between them through Relay. */
export function WalletModal({ onClose }: { onClose: () => void }) {
  const { address, email, logout, walletClient } = useAuth();
  const { balances, refresh } = useAccount();
  const [copied, setCopied] = useState(false);
  const [from, setFrom] = useState<ChainKey>("arbitrum");
  const to: ChainKey = from === "arbitrum" ? "monad" : "arbitrum";
  const [amount, setAmount] = useState("");
  const [quote, setQuote] = useState<BridgeQuote | null>(null);
  const [state, setState] = useState<{ busy: boolean; msg: string; error: boolean }>({ busy: false, msg: "", error: false });

  useEffect(() => {
    const n = Number(amount);
    if (!address || !n || n <= 0) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      quoteBridge({ from, to, amountUsd: n, address, topupGas: true })
        .then((q) => !cancelled && setQuote(q))
        .catch((e: Error) => !cancelled && (setQuote(null), setState({ busy: false, msg: e.message, error: true })));
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [amount, from, to, address]);

  if (!address) return null;
  const n = Number(amount) || 0;
  const shownQuote = n > 0 ? quote : null;

  const move = async () => {
    if (!shownQuote) return;
    setState({ busy: true, msg: "Confirm in your wallet…", error: false });
    try {
      const wc = await walletClient(from);
      await executeBridge({ quote: shownQuote, from, wc, owner: address, onTx: () => setState({ busy: true, msg: "Bridging… usually under a minute.", error: false }) });
      setState({ busy: false, msg: `Done. ${fmt$(shownQuote.amountOut)} USDC arrived on ${CHAINS[to].name}.`, error: false });
      setAmount("");
      refresh();
    } catch (e) {
      setState({ busy: false, msg: (e as Error).message?.split("\n")[0] ?? "Transfer failed.", error: true });
    }
  };

  return (
    <Modal title="Wallet" onClose={onClose} wide>
      <p className="mt-1 text-[13px] text-[var(--mist)]">{email}</p>

      <div className="mt-4 rounded-xl border border-[var(--line)] p-4">
        <p className="text-[12px] text-[var(--mist)]">Deposit address (Arbitrum and Monad)</p>
        <div className="mt-1.5 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate font-mono text-[13.5px]">{address}</code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(address);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            }}
            className="shrink-0 rounded-md bg-[var(--raised)] px-2.5 py-1 text-[12px] font-medium"
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="mt-3 text-[12px] leading-[1.5] text-[var(--dim)]">
          Send USDC on Arbitrum (forex, gTrade) or Monad (BTC/ETH, LeverUp) to this address, plus a little ETH or MON for gas. Only send on these two networks.
        </p>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-[var(--line)] text-[13px]">
        <div className="grid grid-cols-3 bg-[var(--raised)]/50 px-4 py-2 text-[11.5px] text-[var(--mist)]">
          <span>Network</span>
          <span className="text-right">USDC</span>
          <span className="text-right">Gas</span>
        </div>
        {(["arbitrum", "monad"] as const).map((k) => (
          <div key={k} className="grid grid-cols-3 border-t border-[var(--line)] px-4 py-2.5 tabular-nums">
            <span>{CHAINS[k].name}</span>
            <span className="text-right">{balances ? fmt$(balances[k].usdc) : "…"}</span>
            <span className="text-right text-[var(--mist)]">{balances ? `${balances[k].gas.toFixed(k === "monad" ? 2 : 5)} ${CHAINS[k].gasSymbol}` : "…"}</span>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-[var(--line)] p-4">
        <div className="flex items-center justify-between">
          <p className="text-[14px] font-medium">Move USDC</p>
          <button
            type="button"
            onClick={() => {
              setFrom(to);
              setQuote(null);
            }}
            className="rounded-md bg-[var(--raised)] px-2.5 py-1 text-[12px]"
          >
            {CHAINS[from].name} → {CHAINS[to].name} ⇄
          </button>
        </div>
        <input
          inputMode="decimal"
          placeholder="Amount in USDC"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value.replace(/[^0-9.]/g, ""));
            setState({ busy: false, msg: "", error: false });
          }}
          className="mt-3 h-11 w-full rounded-lg border border-[var(--line)] bg-transparent px-3 text-[15px] outline-none focus:border-[var(--mist)]"
        />
        {shownQuote ? (
          <p className="mt-2 text-[12px] leading-[1.5] text-[var(--mist)]">
            You receive {fmt$(shownQuote.amountOut)} USDC plus {fmt$(shownQuote.gasTopupUsd)} of {CHAINS[to].gasSymbol} for gas. Fee {fmt$(shownQuote.feeUsd)} · about {Math.max(1, shownQuote.seconds)}s · via Relay
          </p>
        ) : null}
        <button
          type="button"
          disabled={!shownQuote || state.busy}
          onClick={move}
          className="mt-3 h-11 w-full rounded-lg bg-[var(--paper)] text-[14px] font-semibold text-[#161616] disabled:opacity-40"
        >
          {state.busy ? "Working…" : `Move to ${CHAINS[to].name}`}
        </button>
        {state.msg ? <p className={`mt-2 text-[12px] ${state.error ? "text-[var(--short)]" : "text-[var(--mist)]"}`}>{state.msg}</p> : null}
      </div>

      <button type="button" onClick={() => (logout(), onClose())} className="mt-4 w-full text-center text-[13px] text-[var(--mist)] hover:text-[var(--paper)]">
        Log out of {short(address)}
      </button>
    </Modal>
  );
}

/** Step-by-step progress for bridge → approve → open. */
export function FlowModal({ title, steps, error, done, onClose }: { title: string; steps: FlowStep[]; error: string | null; done: boolean; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <ol className="mt-4 space-y-3">
        {steps.map((s) => (
          <li key={s.id} className="flex items-center gap-3 text-[14px]">
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] ${
                s.status === "done" ? "bg-[var(--long)] text-[#0f0f0f]" : s.status === "error" ? "bg-[var(--short)] text-[#0f0f0f]" : s.status === "active" ? "border-2 border-[var(--paper)]" : "border border-[var(--line)] text-[var(--dim)]"
              }`}
            >
              {s.status === "done" ? "✓" : s.status === "error" ? "!" : ""}
            </span>
            <span className={s.status === "todo" ? "text-[var(--dim)]" : ""}>{s.label}</span>
            {s.hash && s.chain ? (
              <a href={`${CHAINS[s.chain].explorer}/tx/${s.hash}`} target="_blank" rel="noopener noreferrer" className="ml-auto text-[12px] text-[var(--mist)] underline-offset-2 hover:underline">
                View tx
              </a>
            ) : null}
          </li>
        ))}
      </ol>
      {error ? <p className="mt-4 rounded-lg bg-[var(--short)]/10 p-3 text-[13px] text-[var(--short)]">{error}</p> : null}
      {done ? <p className="mt-4 rounded-lg bg-[var(--long)]/10 p-3 text-[13px] text-[var(--long)]">Order sent. It shows under Positions once the venue fills it.</p> : null}
      {done || error ? (
        <button type="button" onClick={onClose} className="mt-4 h-11 w-full rounded-lg bg-[var(--paper)] text-[14px] font-semibold text-[#161616]">
          Close
        </button>
      ) : (
        <p className="mt-4 text-[12px] text-[var(--dim)]">Confirm each step in the wallet window. Keep this page open.</p>
      )}
    </Modal>
  );
}
