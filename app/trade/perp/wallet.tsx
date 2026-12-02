"use client";

import QRCode from "qrcode";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../../../lib/auth";
import { sendOnElysium } from "../../../lib/exec/flow";
import { useAccount } from "./account";
import { themeVars } from "./theme";

const fmt$ = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function Modal({ title, onClose, onBack, children }: { title?: string; onClose: () => void; onBack?: () => void; children: ReactNode }) {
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
        aria-label={title ?? "Wallet"}
        onMouseDown={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-[420px] overflow-y-auto rounded-[28px] border border-white/10 bg-[#141414] p-6 text-[var(--paper)] shadow-2xl"
      >
        <div className="flex items-center justify-between">
          {onBack ? (
            <button type="button" onClick={onBack} aria-label="Back" className="-ml-1 grid h-9 w-9 place-items-center rounded-full text-[var(--mist)] hover:bg-white/5 hover:text-[var(--paper)]">
              <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden>
                <path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </button>
          ) : (
            <span />
          )}
          {title ? <p className="text-[17px] font-medium">{title}</p> : <span />}
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 grid h-9 w-9 place-items-center rounded-full text-[var(--mist)] hover:bg-white/5 hover:text-[var(--paper)]">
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

type Asset = "HYPE";

/** Elysium wallet: balance, Send, Receive. Everything the user holds lives on Elysium. */
export function WalletModal({ onClose, hypeUsd }: { onClose: () => void; hypeUsd: number | null }) {
  const { address, email, logout, walletFor } = useAuth();
  const { balances, refresh } = useAccount();
  const [view, setView] = useState<"home" | "receive" | "send">("home");
  if (!address) return null;

  const hype = balances?.elysium.gas ?? 0;
  const total = hypeUsd ? hype * hypeUsd : 0;

  if (view === "receive") return <ReceiveView address={address} onBack={() => setView("home")} onClose={onClose} />;
  if (view === "send")
    return (
      <SendView
        balances={{ HYPE: hype }}
        hypeUsd={hypeUsd}
        onBack={() => setView("home")}
        onClose={onClose}
        onSent={() => refresh()}
        send={async (asset, to, amount) => ({ hash: await sendOnElysium(walletFor, asset, to, amount) })}
      />
    );

  return (
    <Modal onClose={onClose}>
      <div className="mt-1 flex items-center gap-4">
        <span className="grid h-16 w-16 place-items-center rounded-full border border-white/10 bg-[#222]">
          <img src="/logo.png" alt="" aria-hidden className="h-9 w-9" />
        </span>
        <div className="min-w-0">
          <p className="text-[20px] font-medium tracking-[-0.01em]">{short(address)}</p>
          {email ? <p className="truncate text-[13px] text-[var(--mist)]">{email}</p> : null}
        </div>
      </div>

      <p className="mt-6 text-[52px] leading-none font-medium tracking-[-0.03em] tabular-nums">
        {balances ? (
          <>
            ${Math.floor(total).toLocaleString("en-US")}
            <span className="text-[var(--mist)]">.{(total % 1).toFixed(2).slice(2)}</span>
          </>
        ) : (
          <span className="text-[var(--mist)]">…</span>
        )}
      </p>
      <p className="mt-2 text-[13px] text-[var(--mist)]">Balance on Elysium</p>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <BigButton label="Send" onClick={() => setView("send")} icon={<path d="M3 13 13 3M6 3h7v7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />} />
        <BigButton label="Receive" onClick={() => setView("receive")} icon={<path d="M8 2v10M3.5 7.5 8 12l4.5-4.5M3 14h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />} />
      </div>

      <div className="mt-6 space-y-1">
        <AssetRow symbol="HYPE" name="Hyperliquid" amount={hype} usd={hypeUsd ? hype * hypeUsd : null} icon="https://app.hyperliquid.xyz/coins/HYPE.svg" />
      </div>

      <button type="button" onClick={() => (logout(), onClose())} className="mt-6 w-full text-center text-[13px] text-[var(--mist)] hover:text-[var(--paper)]">
        Log out
      </button>
    </Modal>
  );
}

function BigButton({ label, onClick, icon }: { label: string; onClick: () => void; icon: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex h-28 flex-col justify-between rounded-2xl bg-[#222] p-4 text-left transition-colors hover:bg-[#2a2a2a]">
      <svg viewBox="0 0 16 16" className="h-6 w-6 text-[var(--paper)]" aria-hidden>
        {icon}
      </svg>
      <span className="text-[17px] font-medium">{label}</span>
    </button>
  );
}

function AssetRow({ symbol, name, amount, usd, icon }: { symbol: string; name: string; amount: number; usd: number | null; icon: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl px-2 py-2.5">
      <img src={icon} alt="" aria-hidden className="h-9 w-9 rounded-full" />
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-medium">{symbol}</p>
        <p className="text-[12px] text-[var(--mist)]">{name}</p>
      </div>
      <div className="text-right tabular-nums">
        <p className="text-[14.5px]">{amount.toLocaleString("en-US", { maximumFractionDigits: 4 })}</p>
        <p className="text-[12px] text-[var(--mist)]">{usd == null ? "—" : fmt$(usd)}</p>
      </div>
    </div>
  );
}

const HYDE_URL = "https://hydelayer.xyz";

function ReceiveView({ address, onBack, onClose }: { address: string; onBack: () => void; onClose: () => void }) {
  const [mode, setMode] = useState<"direct" | "private">("direct");
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    void QRCode.toDataURL(address, { margin: 1, width: 560, color: { dark: "#f5f2ee", light: "#141414" }, errorCorrectionLevel: "M" }).then(setQr);
  }, [address]);
  const copy = () => {
    void navigator.clipboard.writeText(address);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  const addressButton = (
    <button
      type="button"
      onClick={copy}
      className="mt-5 w-full rounded-2xl border border-white/10 px-4 py-4 text-center font-mono text-[15px] leading-[1.5] break-all hover:border-white/25"
    >
      {address}
      <span className="mt-1 block font-sans text-[12px] text-[var(--mist)]">{copied ? "Copied" : "Tap to copy"}</span>
    </button>
  );
  return (
    <Modal title="Receive" onBack={onBack} onClose={onClose}>
      <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-[#1d1d1d] p-1 text-[13.5px]" role="tablist" aria-label="Deposit method">
        {(["direct", "private"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`h-9 rounded-lg transition-colors ${mode === m ? "bg-[#2c2c2c] text-[var(--paper)]" : "text-[var(--mist)] hover:text-[var(--paper)]"}`}
          >
            {m === "direct" ? "Direct" : "Private"}
          </button>
        ))}
      </div>

      {mode === "direct" ? (
        <>
          <p className="mt-5 text-[22px] font-medium">Elysium address</p>
          <p className="mt-1 text-[13px] text-[var(--mist)]">Send HYPE on the Elysium network only. Other tokens or networks are not supported.</p>
          <div className="relative mx-auto mt-5 w-full max-w-[280px]">
            {qr ? <img src={qr} alt="QR code of your Elysium address" className="w-full rounded-2xl" /> : <div className="aspect-square w-full rounded-2xl bg-[#1d1d1d]" />}
            <span className="absolute top-1/2 left-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-[#141414] bg-[#222]">
              <img src="/logo.png" alt="" aria-hidden className="h-7 w-7" />
            </span>
          </div>
          {addressButton}
        </>
      ) : (
        <>
          <p className="mt-5 text-[22px] font-medium">Fund privately</p>
          <p className="mt-1 text-[13px] leading-[1.5] text-[var(--mist)]">
            Powered by HYDE, the private layer of Elysium. Your HYPE passes through HYDE&apos;s private pool, so nothing on-chain links this
            balance to the wallet you funded it from.
          </p>
          <ol className="mt-5 space-y-4 text-[13.5px] leading-[1.5]">
            <li className="flex gap-3">
              <span className="font-mono text-[var(--mist)]">01</span>
              <span>
                Open HYDE and add HYPE from your main wallet. Deposits come in fixed sizes: 1, 10, 100 or 1,000 HYPE.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-mono text-[var(--mist)]">02</span>
              <span>Once it shows as ready in your private balance, withdraw HYPE to your Encrypted Finance address below.</span>
            </li>
            <li className="flex gap-3">
              <span className="font-mono text-[var(--mist)]">03</span>
              <span>It lands here as HYPE, ready to trade. HYDE charges 0.3% on withdrawals.</span>
            </li>
          </ol>
          {addressButton}
          <a
            href={HYDE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex h-12 w-full items-center justify-center rounded-2xl bg-[var(--paper)] text-[14.5px] font-semibold text-[#161616] transition-[filter] hover:brightness-95"
          >
            Open HYDE
          </a>
          <p className="mt-3 text-[11.5px] leading-[1.5] text-[var(--dim)]">
            HYDE is a separate service. Your HYDE balance is tied to the wallet you sign in with there, so keep access to it. For the best privacy,
            wait a while between depositing and withdrawing, and avoid unusual amounts.
          </p>
        </>
      )}
    </Modal>
  );
}

function SendView({
  balances,
  hypeUsd,
  onBack,
  onClose,
  onSent,
  send,
}: {
  balances: Record<Asset, number>;
  hypeUsd: number | null;
  onBack: () => void;
  onClose: () => void;
  onSent: () => void;
  send: (asset: Asset, to: string, amount: number) => Promise<{ hash: string }>;
}) {
  const asset: Asset = "HYPE";
  const [amount, setAmount] = useState("");
  const [to, setTo] = useState("");
  const [state, setState] = useState<{ busy: boolean; msg: string; error: boolean }>({ busy: false, msg: "", error: false });
  const n = Number(amount) || 0;
  const price = hypeUsd ?? 0;
  const validTo = /^0x[0-9a-fA-F]{40}$/.test(to.trim());
  const tooMuch = n > balances.HYPE - 0.003; // keep a little HYPE for gas
  const label = !n ? "Enter an amount" : tooMuch ? `Not enough ${asset}` : !validTo ? "Enter an address" : state.busy ? "Sending…" : `Send ${asset}`;

  const go = async () => {
    setState({ busy: true, msg: "", error: false });
    try {
      await send(asset, to.trim(), n);
      setState({ busy: false, msg: `Sent ${n} ${asset}.`, error: false });
      setAmount("");
      onSent();
    } catch (e) {
      const msg = (e as { shortMessage?: string }).shortMessage ?? (e as Error).message ?? "Send failed.";
      setState({ busy: false, msg: msg.split("\n")[0], error: true });
    }
  };

  return (
    <Modal title="Send crypto" onBack={onBack} onClose={onClose}>
      <div className="mt-5 rounded-3xl border border-white/10 p-5">
        <p className="text-[18px] font-medium">You’re sending</p>
        <div className="py-8 text-center">
          <p className="text-[56px] leading-none font-medium tracking-[-0.03em] text-[var(--paper)] tabular-nums">{fmt$(n * price)}</p>
          <input
            inputMode="decimal"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
            className="mt-4 w-full bg-transparent text-center text-[22px] text-[var(--mist)] outline-none placeholder:text-[var(--dim)]"
            aria-label={`Amount in ${asset}`}
          />
          <p className="text-[13px] text-[var(--dim)]">{asset}</p>
        </div>
        <div className="flex gap-2 border-t border-white/10 pt-4">
          <div className="flex flex-1 items-center gap-2 rounded-xl bg-[#262626] px-3 py-2.5">
            <img src="https://app.hyperliquid.xyz/coins/HYPE.svg" alt="" aria-hidden className="h-7 w-7 rounded-full" />
            <span>
              <span className="block text-[14px] font-medium">HYPE</span>
              <span className="block text-[11.5px] text-[var(--mist)]">Balance: {balances.HYPE.toLocaleString("en-US", { maximumFractionDigits: 4 })}</span>
            </span>
          </div>
        </div>
      </div>
      <input
        placeholder="To: wallet address (Elysium)"
        value={to}
        onChange={(e) => setTo(e.target.value)}
        className="mt-3 h-14 w-full rounded-2xl bg-[#1f1f1f] px-4 text-[15px] outline-none placeholder:text-[var(--dim)] focus:ring-1 focus:ring-white/20"
      />
      <button
        type="button"
        disabled={!n || tooMuch || !validTo || state.busy}
        onClick={() => void go()}
        className="mt-3 h-14 w-full rounded-2xl bg-[var(--paper)] text-[16px] font-semibold text-[#161616] disabled:bg-[#1f1f1f] disabled:text-[var(--mist)]"
      >
        {label}
      </button>
      {state.msg ? <p className={`mt-3 text-center text-[13px] ${state.error ? "text-[var(--short)]" : "text-[var(--long)]"}`}>{state.msg}</p> : null}
    </Modal>
  );
}

/** Order progress. Deliberately simple: the user only sees preparing → placing → done. */
export function FlowModal({ title, stage, error, onClose }: { title: string; stage: string; error: string | null; onClose: () => void }) {
  const steps = [
    { id: "preparing", label: "Preparing order" },
    { id: "placing", label: "Placing order" },
  ];
  const order = ["preparing", "placing", "done"];
  const at = order.indexOf(stage);
  const done = stage === "done";
  return (
    <Modal title={title} onClose={onClose}>
      <ol className="mt-5 space-y-3">
        {steps.map((s, i) => {
          const status = error && at === i ? "error" : at > i ? "done" : at === i ? "active" : "todo";
          return (
            <li key={s.id} className="flex items-center gap-3 text-[14px]">
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] ${
                  status === "done" ? "bg-[var(--long)] text-[#0f0f0f]" : status === "error" ? "bg-[var(--short)] text-[#0f0f0f]" : status === "active" ? "animate-pulse border-2 border-[var(--paper)]" : "border border-white/15"
                }`}
              >
                {status === "done" ? "✓" : status === "error" ? "!" : ""}
              </span>
              <span className={status === "todo" ? "text-[var(--dim)]" : ""}>{s.label}</span>
            </li>
          );
        })}
      </ol>
      {error ? <p className="mt-4 rounded-lg bg-[var(--short)]/10 p-3 text-[13px] text-[var(--short)]">{error}</p> : null}
      {done ? <p className="mt-4 rounded-lg bg-[var(--long)]/10 p-3 text-[13px] text-[var(--long)]">Order placed. It appears under Positions in a few seconds.</p> : null}
      {done || error ? (
        <button type="button" onClick={onClose} className="mt-4 h-11 w-full rounded-lg bg-[var(--paper)] text-[14px] font-semibold text-[#161616]">
          Close
        </button>
      ) : (
        <p className="mt-4 text-[12px] text-[var(--dim)]">This usually takes under a minute. Keep this page open.</p>
      )}
    </Modal>
  );
}
