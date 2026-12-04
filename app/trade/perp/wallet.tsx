"use client";

import QRCode from "qrcode";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { isAddress } from "viem";
import { useAuth } from "../../../lib/auth";
import { chainOf, claimFaucet, GAS_FAUCET_URL, shield, unshield } from "../../../lib/testnet/client";
import { useAccount, usd6 } from "./account";
import { themeVars } from "./theme";

const fmt$ = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const toUnits = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? BigInt(Math.round(n * 1e6)) : 0n;
};
export const errText = (e: unknown) => ((e as { shortMessage?: string }).shortMessage ?? (e instanceof Error ? e.message : String(e))).split("\n")[0].slice(0, 220);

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

export type View = "home" | "deposit" | "shield" | "unshield";

/**
 * Funds. The wallet holds USDC publicly; the private balance is notes only this browser can
 * open. Deposit (shield) is the one action the wallet signs; trading and withdrawing go through
 * the relayer, so the wallet never shows up again.
 */
export function WalletModal({ onClose, initial = "home" }: { onClose: () => void; initial?: View }) {
  const { address, email, logout } = useAuth();
  const { cfg, acct, wallet, keys, unlock, unlocking, unlockError, pc, signer, refresh, explorerTx } = useAccount();
  const [view, setView] = useState<View>(initial);
  const [flow, setFlow] = useState<{ title: string; stage: string; error: string | null; done?: string; tx?: string | null } | null>(null);
  if (!address) return null;

  const priv = acct ? usd6(acct.balance) : null;
  const pub = wallet ? usd6(wallet.usdc) : null;

  const run = async (title: string, fn: (step: (s: string) => void) => Promise<string | undefined>, done: string) => {
    setFlow({ title, stage: "Starting", error: null });
    try {
      const tx = await fn((stage) => setFlow({ title, stage, error: null }));
      setFlow({ title, stage: "done", error: null, done, tx: tx ? explorerTx(tx) : null });
      refresh();
    } catch (e) {
      setFlow((f) => ({ title, stage: f?.stage ?? "Starting", error: errText(e) }));
    }
  };

  const faucet = () =>
    run("USDC", async (step) => {
      if (!cfg || !pc) throw new Error("Still connecting to the network.");
      step("Claiming from the faucet");
      return claimFaucet(await signer(), pc, cfg, address);
    }, "1,000 USDC is in your wallet. Shield it to trade privately.");

  if (flow) return <FlowModal title={flow.title} stage={flow.stage} error={flow.error} done={flow.done} tx={flow.tx} onClose={() => (setFlow(null), flow.done ? setView("home") : null)} />;
  if (view === "deposit") return <DepositView onBack={() => setView("home")} onClose={onClose} onShield={() => setView("shield")} />;
  if (view === "shield") return <ShieldView onBack={() => setView("home")} onClose={onClose} run={run} />;
  if (view === "unshield") return <UnshieldView onBack={() => setView("home")} onClose={onClose} run={run} />;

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
        {priv != null ? (
          <>
            ${Math.floor(priv).toLocaleString("en-US")}
            <span className="text-[var(--mist)]">.{(priv % 1).toFixed(2).slice(2)}</span>
          </>
        ) : keys ? (
          <span className="text-[var(--mist)]">…</span>
        ) : (
          <span className="text-[var(--dim)]">$••••</span>
        )}
      </p>
      <p className="mt-2 text-[13px] text-[var(--mist)]">
        {keys || priv != null ? "Private balance. Only you can see it." : "Private balance, locked. Open your private account below to see it."}
      </p>
      {acct && acct.cash.length > 1 ? (
        <p className="mt-1 text-[12px] text-[var(--dim)]">Held in {acct.cash.length} notes. One order can use up to {fmt$(usd6(acct.cash[0].amount))}.</p>
      ) : null}

      {!keys ? (
        <div className="mt-5 rounded-2xl bg-[#1d1d1d] p-4 text-[13px] text-[var(--mist)]">
          <p>Sign the same message twice in your wallet to open your private account. It is free and sends nothing on chain. The key it makes stays in this browser.</p>
          {unlockError ? <p className="mt-2 text-[var(--short)]">{unlockError}</p> : null}
          <button type="button" disabled={unlocking} onClick={() => void unlock()} className="mt-3 h-10 w-full rounded-xl bg-[var(--paper)] text-[13.5px] font-semibold text-[#161616] disabled:opacity-50">
            {unlocking ? "Opening…" : "Open private account"}
          </button>
        </div>
      ) : null}
      <div className="mt-6 grid grid-cols-3 gap-2.5">
        <BigButton label="Deposit" onClick={() => setView("deposit")} icon={<path d="M8 2v10M3.5 7.5 8 12l4.5-4.5M3 14h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />} />
        <BigButton
          label="Shield"
          disabled={!keys}
          onClick={() => setView("shield")}
          icon={<path d="M8 1.8 2.8 3.9v3.9c0 3.2 2.2 5.6 5.2 6.4 3-.8 5.2-3.2 5.2-6.4V3.9L8 1.8Z M5.8 8l1.6 1.6 2.9-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />}
        />
        <BigButton label="Unshield" disabled={!keys} onClick={() => setView("unshield")} icon={<path d="M3 13 13 3M6 3h7v7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />} />
      </div>

      <div className="mt-6 space-y-1">
        <AssetRow symbol="USDC" name="Wallet, public" amount={pub} icon="https://app.hyperliquid.xyz/coins/USDC.svg" />
        <AssetRow symbol={cfg && cfg.chainId !== 99801 ? "ETH" : "HYPE"} name="Gas" amount={wallet ? Number(wallet.gas) / 1e18 : null} decimals={5} icon="https://app.hyperliquid.xyz/coins/HYPE.svg" />
      </div>

      <button
        type="button"
        disabled={!cfg?.faucet.enabled}
        onClick={() => void faucet()}
        className="mt-4 h-12 w-full rounded-2xl border border-white/10 text-[14px] font-medium hover:border-white/25 disabled:opacity-40"
      >
        Get 1,000 USDC
      </button>
      <p className="mt-2 text-center text-[11.5px] text-[var(--dim)]">One claim every 6 hours.</p>
      <GasHelp />

      <button type="button" onClick={() => (logout(), onClose())} className="mt-5 w-full text-center text-[13px] text-[var(--mist)] hover:text-[var(--paper)]">
        Disconnect
      </button>
    </Modal>
  );
}

type Run = (title: string, fn: (step: (s: string) => void) => Promise<string | undefined>, done: string) => Promise<void>;

/** Receive: the wallet address to send USDC (and gas) to. Shield moves it into the private balance. */
function DepositView({ onBack, onClose, onShield }: { onBack: () => void; onClose: () => void; onShield: () => void }) {
  const { address } = useAuth();
  const { cfg, wallet, keys } = useAccount();
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (address) void QRCode.toDataURL(address, { margin: 1, width: 560, color: { dark: "#f5f2ee", light: "#141414" }, errorCorrectionLevel: "M" }).then(setQr);
  }, [address]);
  if (!address) return null;
  const network = cfg ? chainOf(cfg).name : "Elysium Testnet";
  const has = wallet && wallet.usdc > 0n;
  return (
    <Modal title="Deposit" onBack={onBack} onClose={onClose}>
      <p className="mt-5 text-[13px] leading-[1.5] text-[var(--mist)]">
        Send USDC on {network} to your wallet address. It lands in your public wallet; then shield it to trade privately.
      </p>
      <div className="relative mx-auto mt-5 w-full max-w-[240px]">
        {qr ? <img src={qr} alt={`QR code of your ${network} address`} className="w-full rounded-2xl" /> : <div className="aspect-square w-full rounded-2xl bg-[#1d1d1d]" />}
        <span className="absolute top-1/2 left-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-[#141414] bg-[#222]">
          <img src="/logo.png" alt="" aria-hidden className="h-6 w-6" />
        </span>
      </div>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard.writeText(address);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        }}
        className="mt-5 w-full rounded-2xl border border-white/10 px-4 py-3.5 text-center font-mono text-[14px] leading-[1.5] break-all hover:border-white/25"
      >
        {address}
        <span className="mt-1 block font-sans text-[12px] text-[var(--mist)]">{copied ? "Copied" : "Tap to copy"}</span>
      </button>
      <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#1d1d1d] px-4 py-3 text-[13px]">
        <span className="text-[var(--mist)]">In your wallet</span>
        <span className="tabular-nums">{wallet ? `${fmt$(usd6(wallet.usdc))} USDC` : "…"}</span>
      </div>
      {has && keys ? (
        <button type="button" onClick={onShield} className="mt-3 h-12 w-full rounded-2xl bg-[var(--paper)] text-[15px] font-semibold text-[#161616] hover:brightness-95">
          Shield it now
        </button>
      ) : null}
      <GasHelp />
    </Modal>
  );
}

function ShieldView({ onBack, onClose, run }: { onBack: () => void; onClose: () => void; run: Run }) {
  const { cfg, wallet, keys, pc, signer } = useAccount();
  const [amount, setAmount] = useState("");
  const a = toUnits(amount);
  const max = cfg ? BigInt(cfg.maxDeposit) : 0n;
  const noGas = !wallet || wallet.gas === 0n;
  const problem = !a ? "Enter an amount" : !wallet || wallet.usdc < a ? "Not enough USDC in your wallet" : a > max ? `Max ${fmt$(usd6(max))} per shield` : noGas ? "You need HYPE for gas first" : null;
  const go = () =>
    run("Shield", async (step) => {
      if (!cfg || !keys || !pc) throw new Error("Still connecting.");
      const waitTx = async (hash: `0x${string}`) => {
        const r = await pc.waitForTransactionReceipt({ hash });
        if (r.status !== "success") throw new Error("The transaction failed.");
      };
      return shield(await signer(), keys, cfg, a, step, waitTx);
    }, `Shielded ${fmt$(usd6(a))}. It shows in your private balance in a few seconds.`);
  return (
    <Modal title="Shield" onBack={onBack} onClose={onClose}>
      <AmountBox amount={amount} setAmount={setAmount} hint={`Wallet: ${wallet ? fmt$(usd6(wallet.usdc)) : "…"}`} onMax={() => wallet && setAmount(String(usd6(wallet.usdc < max ? wallet.usdc : max)))} />
      <p className="mt-4 text-[12.5px] leading-[1.5] text-[var(--mist)]">
        Moves USDC from your wallet into your private balance. This is the one time your wallet shows up on chain. After this every order and unshield is sent by a relayer.
      </p>
      <button type="button" disabled={Boolean(problem)} onClick={() => void go()} className="mt-4 h-14 w-full rounded-2xl bg-[var(--paper)] text-[16px] font-semibold text-[#161616] disabled:bg-[#1f1f1f] disabled:text-[var(--mist)]">
        {problem ?? "Shield"}
      </button>
      {noGas ? <GasHelp /> : null}
    </Modal>
  );
}

function UnshieldView({ onBack, onClose, run }: { onBack: () => void; onClose: () => void; run: Run }) {
  const { address } = useAuth();
  const { cfg, acct, keys, scan, terms } = useAccount();
  const [amount, setAmount] = useState("");
  const [to, setTo] = useState("");
  const a = toUnits(amount);
  const fee = cfg ? BigInt(cfg.relayFee.withdraw) : 0n;
  const note = acct?.cash[0];
  const dest = (to.trim() || address) as `0x${string}`;
  const problem = !a ? "Enter an amount" : !note || note.amount < a + fee ? "Not enough private balance" : to.trim() && !isAddress(to.trim()) ? "That address is not valid" : null;
  const go = () =>
    run("Unshield", async (step) => {
      if (!cfg || !keys || !scan || !note) throw new Error("Still connecting.");
      return (await unshield(keys, cfg, scan, note, a, dest, step)).txHash;
    }, `Sent ${fmt$(usd6(a))} to ${short(dest)}.`);
  return (
    <Modal title="Unshield" onBack={onBack} onClose={onClose}>
      <AmountBox amount={amount} setAmount={setAmount} hint={`Private: ${acct ? fmt$(usd6(acct.balance)) : "…"}`} onMax={() => note && note.amount > fee && setAmount(String(usd6(note.amount - fee)))} />
      <input
        placeholder={`To: ${address ? short(address) : "address"} (your wallet)`}
        value={to}
        onChange={(e) => setTo(e.target.value)}
        className="mt-3 h-14 w-full rounded-2xl bg-[#1f1f1f] px-4 text-[15px] outline-none placeholder:text-[var(--dim)] focus:ring-1 focus:ring-white/20"
      />
      <p className="mt-3 text-[12.5px] leading-[1.5] text-[var(--mist)]">
        Leave the address empty to send to your own wallet. Send to a fresh address and nobody can link it to you. Relayer fee {fmt$(terms?.relayWithdraw ?? 0)}.
      </p>
      <button type="button" disabled={Boolean(problem)} onClick={() => void go()} className="mt-4 h-14 w-full rounded-2xl bg-[var(--paper)] text-[16px] font-semibold text-[#161616] disabled:bg-[#1f1f1f] disabled:text-[var(--mist)]">
        {problem ?? "Unshield"}
      </button>
    </Modal>
  );
}

function AmountBox({ amount, setAmount, hint, onMax }: { amount: string; setAmount: (v: string) => void; hint: string; onMax: () => void }) {
  return (
    <div className="mt-5 rounded-3xl border border-white/10 p-5">
      <div className="py-6 text-center">
        <input
          inputMode="decimal"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
          className="w-full bg-transparent text-center text-[48px] leading-none font-medium tracking-[-0.03em] outline-none placeholder:text-[var(--dim)]"
          aria-label="Amount in USDC"
        />
        <p className="mt-2 text-[13px] text-[var(--dim)]">USDC</p>
      </div>
      <div className="flex items-center justify-between border-t border-white/10 pt-4 text-[13px] text-[var(--mist)]">
        <span>{hint}</span>
        <button type="button" onClick={onMax} className="rounded-md bg-[#262626] px-2.5 py-1 text-[12px] text-[var(--paper)]">Max</button>
      </div>
    </div>
  );
}

/**
 * How to get gas. We send USDC only; the gas token comes from the network's own faucet.
 * Only the shield needs it: orders and unshields are sent by the relayer.
 */
function GasHelp() {
  const { cfg, wallet } = useAccount();
  const { address } = useAuth();
  const [copied, setCopied] = useState(false);
  if (!cfg || !address) return null;
  const local = cfg.chainId !== 99801;
  const empty = !wallet || wallet.gas === 0n;
  return (
    <div className={`mt-4 rounded-2xl p-4 text-[12.5px] leading-[1.5] ${empty ? "bg-[#2a2216] text-[#f0d9b5]" : "bg-[#1d1d1d] text-[var(--mist)]"}`}>
      <p className="font-medium text-[var(--paper)]">{empty ? `You need ${local ? "ETH" : "HYPE"} for gas` : "Gas"}</p>
      {local ? (
        <p className="mt-1">On the local chain, send ETH to your address from a hardhat account.</p>
      ) : (
        <>
          <p className="mt-1">
            Gas on this network is paid in HYPE. Get it free from the Elysium testnet faucet: paste your address there and claim. You only need gas once, to shield. Orders and unshields are sent by the relayer.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(address);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
              className="h-9 flex-1 rounded-lg border border-white/10 text-[12.5px] text-[var(--paper)] hover:border-white/25"
            >
              {copied ? "Copied" : "Copy my address"}
            </button>
            <a href={GAS_FAUCET_URL} target="_blank" rel="noopener noreferrer" className="grid h-9 flex-1 place-items-center rounded-lg bg-[var(--paper)] text-[12.5px] font-semibold text-[#161616] hover:brightness-95">
              Open gas faucet
            </a>
          </div>
        </>
      )}
    </div>
  );
}

function BigButton({ label, onClick, icon, disabled = false }: { label: string; onClick: () => void; icon: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex h-24 flex-col justify-between rounded-2xl bg-[#222] p-3.5 text-left transition-colors enabled:hover:bg-[#2a2a2a] disabled:opacity-40">
      <svg viewBox="0 0 16 16" className="h-6 w-6 text-[var(--paper)]" aria-hidden>
        {icon}
      </svg>
      <span className="text-[15px] font-medium">{label}</span>
    </button>
  );
}

function AssetRow({ symbol, name, amount, icon, decimals = 2 }: { symbol: string; name: string; amount: number | null; icon: string; decimals?: number }) {
  return (
    <div className="flex items-center gap-3 rounded-xl px-2 py-2.5">
      <img src={icon} alt="" aria-hidden className="h-9 w-9 rounded-full" />
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-medium">{symbol}</p>
        <p className="text-[12px] text-[var(--mist)]">{name}</p>
      </div>
      <p className="text-right text-[14.5px] tabular-nums">{amount == null ? "…" : amount.toLocaleString("en-US", { maximumFractionDigits: decimals })}</p>
    </div>
  );
}

/** Progress of one private action: the step it is on, then done or the error. */
export function FlowModal({ title, stage, error, done, tx, onClose }: { title: string; stage: string; error: string | null; done?: string; tx?: string | null; onClose: () => void }) {
  const finished = stage === "done";
  return (
    <Modal title={title} onClose={onClose}>
      <div className="mt-6 flex items-center gap-3 text-[14px]">
        <span
          className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] ${
            finished ? "bg-[var(--long)] text-[#0f0f0f]" : error ? "bg-[var(--short)] text-[#0f0f0f]" : "animate-pulse border-2 border-[var(--paper)]"
          }`}
        >
          {finished ? "✓" : error ? "!" : ""}
        </span>
        <span>{finished ? "Done" : stage}</span>
      </div>
      {error ? <p className="mt-4 rounded-lg bg-[var(--short)]/10 p-3 text-[13px] text-[var(--short)]">{error}</p> : null}
      {finished && done ? (
        <p className="mt-4 rounded-lg bg-[var(--long)]/10 p-3 text-[13px] text-[var(--long)]">
          {done}
          {tx ? (
            <>
              {" "}
              <a href={tx} target="_blank" rel="noreferrer" className="underline">View transaction</a>
            </>
          ) : null}
        </p>
      ) : null}
      {finished || error ? (
        <button type="button" onClick={onClose} className="mt-4 h-11 w-full rounded-lg bg-[var(--paper)] text-[14px] font-semibold text-[#161616]">
          Close
        </button>
      ) : (
        <p className="mt-4 text-[12px] text-[var(--dim)]">The proof is made in this browser. Keep this page open.</p>
      )}
    </Modal>
  );
}
