"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPublicClient, erc20Abi, http, isAddress } from "viem";
import { AuthProvider, useAuth } from "../../lib/auth";
import { api, closePrivate, elysiumTestnet, NODE_URL, openPrivate, ready, shield, unshield, type NodeConfig, type NodePrices } from "../../lib/testnet/client";
import {
  AccountScanner, closeValue, keysFromSignature, liquidationPrice, MARKETS, maxLeverage, SIGN_MESSAGE,
  type Account, type Keys, type PositionNote, type Scan,
} from "../../lib/testnet/zk";
import { themeVars } from "../trade/perp/theme";

const pc = createPublicClient({ chain: elysiumTestnet, transport: http() });

const usd = (x: bigint, frac = 2) => (Number(x) / 1e6).toLocaleString("en-US", { minimumFractionDigits: frac, maximumFractionDigits: frac });
const px = (x: bigint, m: number) => (Number(x) / 1e8).toLocaleString("en-US", { minimumFractionDigits: m >= 2 ? 4 : 2, maximumFractionDigits: m >= 2 ? 5 : 2 });
const toUnits = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? BigInt(Math.round(n * 1e6)) : 0n;
};
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).split("\n")[0].slice(0, 220);

export default function TestnetApp() {
  return (
    <AuthProvider>
      <div style={themeVars} className="min-h-dvh bg-[var(--bg)] text-[var(--paper)]">
        <Inner />
      </div>
    </AuthProvider>
  );
}

function Panel({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-medium">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function Button({ children, onClick, disabled, tone = "paper", className = "" }: { children: ReactNode; onClick?: () => void; disabled?: boolean; tone?: "paper" | "long" | "short" | "ghost"; className?: string }) {
  const tones = {
    paper: "bg-[var(--paper)] text-[#161616] hover:bg-white",
    long: "bg-[var(--long)] text-[#0d0d0d] hover:brightness-110",
    short: "bg-[var(--short)] text-[#0d0d0d] hover:brightness-110",
    ghost: "border border-[var(--line)] text-[var(--paper)] hover:bg-white/5",
  };
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`h-11 rounded-full px-5 text-[14px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${tones[tone]} ${className}`}>
      {children}
    </button>
  );
}

function Field({ label, value, onChange, suffix, placeholder = "0" }: { label: string; value: string; onChange: (v: string) => void; suffix?: string; placeholder?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] text-[var(--mist)]">{label}</span>
      <span className="flex h-11 items-center rounded-[14px] border border-[var(--line)] bg-[var(--raised)] px-3.5">
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} inputMode="decimal" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[var(--dim)]" />
        {suffix ? <span className="ml-2 text-[13px] text-[var(--mist)]">{suffix}</span> : null}
      </span>
    </label>
  );
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1 text-[13px]">
      <span className="text-[var(--mist)]">{k}</span>
      <span className="tabular-nums">{v}</span>
    </div>
  );
}

function Inner() {
  const { ready: authReady, authenticated, address, login, logout, walletOn, configured } = useAuth();
  const [cfg, setCfg] = useState<NodeConfig | null>(null);
  const [prices, setPrices] = useState<NodePrices | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [opened, setOpened] = useState<{ address: string; keys: Keys } | null>(null);
  const keys = authenticated && opened && opened.address === address ? opened.keys : null;
  const [acctOf, setAcct] = useState<{ scanner: AccountScanner; a: Account } | null>(null);
  const [wallet, setWallet] = useState<{ usdc: bigint; gas: bigint } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string; tx?: string } | null>(null);
  const [nodeDown, setNodeDown] = useState(false);

  // public data: config, prices, chain scan
  useEffect(() => {
    let alive = true;
    let cfgLoaded = false;
    let misses = 0;
    const tick = async () => {
      const [p, s] = await Promise.allSettled([api.prices(), api.scan()]);
      if (!alive) return;
      if (p.status === "fulfilled") setPrices(p.value);
      if (s.status === "fulfilled") setScan(s.value);
      // one failed poll is normal on a busy testnet; only say it is down after several in a row
      misses = p.status === "rejected" && s.status === "rejected" ? misses + 1 : 0;
      setNodeDown(misses >= 3);
      if (!cfgLoaded) api.config().then((c) => alive && ((cfgLoaded = true), setCfg(c))).catch(() => {});
    };
    void tick();
    const t = window.setInterval(tick, 4000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, []);

  // wallet balances on the testnet
  const [walletTick, setWalletTick] = useState(0);
  const loadWallet = useCallback(() => setWalletTick((t) => t + 1), []);
  useEffect(() => {
    if (!address || !cfg) return;
    let alive = true;
    const load = () =>
      Promise.all([pc.readContract({ address: cfg.usdc, abi: erc20Abi, functionName: "balanceOf", args: [address] }), pc.getBalance({ address })])
        .then(([usdc, gas]) => alive && setWallet({ usdc, gas }))
        .catch(() => {});
    void load();
    const t = window.setInterval(load, 10_000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [address, cfg, walletTick]);

  // private account, rebuilt from the chain with this browser's key
  const feeBps = cfg?.risk.feeBps;
  const scanner = useMemo(() => (keys && feeBps ? new AccountScanner(keys, BigInt(feeBps)) : null), [keys, feeBps]);
  useEffect(() => {
    if (!scanner || !scan) return;
    let alive = true;
    scanner.account(scan).then((a) => alive && setAcct({ scanner, a })).catch((e) => console.error("private account:", e));
    return () => {
      alive = false;
    };
  }, [scanner, scan]);

  const run = async (label: string, fn: (step: (s: string) => void) => Promise<string | undefined | void>, done: string) => {
    setMsg(null);
    setBusy(label);
    try {
      const tx = await fn((s) => setBusy(s));
      setMsg({ tone: "ok", text: done, tx: tx || undefined });
      void loadWallet();
    } catch (e) {
      setMsg({ tone: "err", text: errText(e) });
    } finally {
      setBusy(null);
    }
  };

  const unlock = () =>
    run("Opening your private account", async (step) => {
      step("Loading the prover");
      await ready();
      step("Sign to open your private account");
      const wc = await walletOn(elysiumTestnet);
      const a = await wc.signMessage({ account: wc.account!, message: SIGN_MESSAGE });
      const b = await wc.signMessage({ account: wc.account!, message: SIGN_MESSAGE });
      if (a !== b) throw new Error("Your wallet gives a different signature each time, so it cannot hold a private account.");
      setOpened({ address: address!, keys: keysFromSignature(a) });
    }, "Private account open.");

  const acct = acctOf && acctOf.scanner === scanner ? acctOf.a : null;

  if (!configured) return <Shell><p className="text-[var(--mist)]">Login is not configured on this build.</p></Shell>;

  return (
    <Shell
      right={
        authenticated && address ? (
          <button type="button" onClick={logout} className="rounded-full border border-[var(--line)] px-4 py-2 text-[13px] text-[var(--mist)] hover:text-[var(--paper)]">
            {short(address)} · Log out
          </button>
        ) : (
          <Button onClick={login} disabled={!authReady}>Log in</Button>
        )
      }
    >
      {nodeDown ? <Notice tone="err">The testnet node is not reachable right now ({NODE_URL}). Try again in a minute.</Notice> : null}
      {msg ? (
        <Notice tone={msg.tone}>
          {msg.text}
          {msg.tx && cfg ? (
            <>
              {" "}
              <a className="underline" href={`${cfg.explorer}${msg.tx}`} target="_blank" rel="noreferrer">View on explorer</a>
            </>
          ) : null}
        </Notice>
      ) : null}
      {busy ? <Notice tone="busy">{busy}…</Notice> : null}

      {!authenticated ? (
        <Intro onLogin={login} />
      ) : !keys ? (
        <Panel title="Open your private account">
          <p className="mb-4 text-[14px] leading-relaxed text-[var(--mist)]">
            You sign one message. It creates a private key that lives only in this browser and lets you see and spend your private balance. Nothing is sent on chain.
          </p>
          <Button onClick={unlock} disabled={Boolean(busy) || !cfg}>Open private account</Button>
        </Panel>
      ) : cfg && prices && scan && acct ? (
        <Dashboard cfg={cfg} prices={prices} scan={scan} acct={acct} keys={keys} wallet={wallet} address={address!} busy={Boolean(busy)} run={run} walletOn={walletOn} />
      ) : (
        <p className="text-[var(--mist)]">Loading your private account…</p>
      )}
    </Shell>
  );
}

function Shell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6 sm:px-6">
      <header className="mb-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-[17px] font-semibold tracking-tight">Encrypted Finance</Link>
          <span className="rounded-full bg-[var(--paper)] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#161616]">Testnet</span>
        </div>
        {right}
      </header>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function Notice({ tone, children }: { tone: "ok" | "err" | "busy"; children: ReactNode }) {
  const c = tone === "err" ? "border-[var(--short)]/40 text-[var(--short)]" : tone === "ok" ? "border-[var(--long)]/40 text-[var(--long)]" : "border-[var(--line)] text-[var(--paper)]";
  return <div className={`rounded-[16px] border bg-[var(--panel)] px-4 py-3 text-[14px] ${c}`}>{children}</div>;
}

function Intro({ onLogin }: { onLogin: () => void }) {
  return (
    <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
      <Panel title="Private perps, on testnet">
        <p className="text-[15px] leading-relaxed text-[var(--mist)]">
          Trade crypto and currencies with up to 1000x, where nobody can see your size, side, leverage, PnL or liquidation. You shield test USDC once, then trade from a private balance. Every order is a sealed commitment sent by a relayer, and each batch settles with one zero knowledge proof.
        </p>
        <div className="mt-5">
          <Button onClick={onLogin}>Log in to start</Button>
        </div>
      </Panel>
      <Panel title="What the chain sees">
        <ul className="space-y-2 text-[14px] text-[var(--mist)]">
          <li>Your wallet once, when you shield.</li>
          <li>Sealed orders sent by the relayer, not by you.</li>
          <li>One price per market per batch.</li>
          <li>Total open interest, rounded.</li>
          <li>Never your size, side, leverage, PnL or liquidation.</li>
        </ul>
      </Panel>
    </div>
  );
}

type Run = (label: string, fn: (step: (s: string) => void) => Promise<string | undefined | void>, done: string) => Promise<void>;

function Dashboard({
  cfg, prices, scan, acct, keys, wallet, address, busy, run, walletOn,
}: {
  cfg: NodeConfig; prices: NodePrices; scan: Scan; acct: Account; keys: Keys; wallet: { usdc: bigint; gas: bigint } | null; address: `0x${string}`; busy: boolean; run: Run;
  walletOn: ReturnType<typeof useAuth>["walletOn"];
}) {
  const px8 = prices.prices.map(BigInt);
  const funding = prices.funding.map(BigInt);
  const biggest = acct.cash[0]?.amount ?? 0n;
  const fee = BigInt(cfg.relayFee.open);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <Panel title="Private balance" right={<span className="text-[12px] text-[var(--mist)]">only you can see this</span>}>
          <p className="text-[34px] font-semibold tabular-nums">${usd(acct.balance)}</p>
          {acct.cash.length > 1 ? <p className="mt-1 text-[12px] text-[var(--mist)]">Held in {acct.cash.length} notes. One order or withdrawal can use up to ${usd(biggest)} at a time.</p> : null}
        </Panel>
        <Positions cfg={cfg} acct={acct} prices={px8} funding={funding} scan={scan} keys={keys} busy={busy} run={run} />
        <History cfg={cfg} acct={acct} />
      </div>
      <div className="space-y-4">
        <Trade cfg={cfg} prices={px8} scan={scan} acct={acct} keys={keys} busy={busy} run={run} fee={fee} />
        <Funds cfg={cfg} wallet={wallet} acct={acct} scan={scan} keys={keys} address={address} busy={busy} run={run} walletOn={walletOn} />
      </div>
    </div>
  );
}

function Trade({ cfg, prices, scan, acct, keys, busy, run, fee }: { cfg: NodeConfig; prices: bigint[]; scan: Scan; acct: Account; keys: Keys; busy: boolean; run: Run; fee: bigint }) {
  const [market, setMarket] = useState(0);
  const [margin, setMargin] = useState("");
  const [lev, setLev] = useState(100);
  const tiers = useMemo(() => ({ tierSize1: BigInt(cfg.risk.tierSize1), tierSize2: BigInt(cfg.risk.tierSize2), lev0: BigInt(cfg.risk.lev0), lev1: BigInt(cfg.risk.lev1), lev2: BigInt(cfg.risk.lev2) }), [cfg]);
  const m = toUnits(margin);
  const size = m * BigInt(lev);
  const cap = Number(maxLeverage(size, tiers));
  const note = acct.cash[0];
  const price = prices[market];
  const problem = !m ? "Enter a margin" : !note || note.amount < m + fee ? "Not enough private balance" : lev > cap ? `Max ${cap}x at this size` : null;

  const place = (isLong: boolean) =>
    run("Placing order", async (step) => {
      const limit = isLong ? (price * 101n) / 100n : (price * 99n) / 100n; // 1% slippage
      const r = await openPrivate(keys, cfg, scan, note!, { market: BigInt(market), isLong: isLong ? 1n : 0n, size, collateral: m, limit }, step);
      setMargin("");
      return r.txHash;
    }, "Sealed order sent. It fills in the next batch, usually within a minute.");

  return (
    <Panel title="Trade privately">
      <div className="mb-4 flex flex-wrap gap-1.5">
        {MARKETS.map((name, i) => (
          <button key={name} type="button" onClick={() => setMarket(i)} className={`rounded-full px-3 py-1.5 text-[13px] ${market === i ? "bg-[var(--paper)] text-[#161616]" : "border border-[var(--line)] text-[var(--mist)] hover:text-[var(--paper)]"}`}>
            {name}
          </button>
        ))}
      </div>
      <Row k="Price" v={price ? px(price, market) : "…"} />
      <div className="mt-3 space-y-3">
        <Field label="Margin" value={margin} onChange={setMargin} suffix="USDC" />
        <label className="block">
          <span className="mb-1.5 flex justify-between text-[12px] text-[var(--mist)]">
            <span>Leverage</span>
            <span className="text-[var(--paper)]">{lev}x</span>
          </span>
          <input type="range" min={1} max={1000} value={lev} onChange={(e) => setLev(Number(e.target.value))} className="w-full accent-[var(--paper)]" />
        </label>
      </div>
      <div className="mt-3 border-t border-[var(--line)] pt-3">
        <Row k="Position size" v={`$${usd(size)}`} />
        <Row k="Relayer fee" v={`$${usd(fee)}`} />
        <Row k="Trading fee" v={`$${usd((size * BigInt(cfg.risk.feeBps)) / 10000n)}`} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button tone="long" disabled={busy || Boolean(problem)} onClick={() => place(true)}>Long</Button>
        <Button tone="short" disabled={busy || Boolean(problem)} onClick={() => place(false)}>Short</Button>
      </div>
      {problem && m ? <p className="mt-2 text-center text-[12px] text-[var(--mist)]">{problem}</p> : null}
    </Panel>
  );
}

function Positions({ cfg, acct, prices, funding, scan, keys, busy, run }: { cfg: NodeConfig; acct: Account; prices: bigint[]; funding: bigint[]; scan: Scan; keys: Keys; busy: boolean; run: Run }) {
  const close = (p: PositionNote) => run("Closing", async (step) => (await closePrivate(keys, cfg, scan, p, step)).txHash, "Sealed close sent. It settles in the next batch.");
  const mm = BigInt(cfg.risk.mmBps);
  return (
    <Panel title="Positions" right={<span className="text-[12px] text-[var(--mist)]">next batch #{scan.nextSettle}</span>}>
      {acct.positions.length === 0 && acct.pending.length === 0 ? <p className="text-[14px] text-[var(--mist)]">No positions yet.</p> : null}
      <div className="space-y-2">
        {acct.positions.map((p) => {
          const m = Number(p.market);
          const value = closeValue(p, prices[m], funding[m]);
          const pnl = value - p.collateral;
          return (
            <div key={p.commitment.toString()} className="rounded-[16px] bg-[var(--raised)] p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-medium">
                  {MARKETS[m]} <span className={p.isLong === 1n ? "text-[var(--long)]" : "text-[var(--short)]"}>{p.isLong === 1n ? "Long" : "Short"}</span>{" "}
                  <span className="text-[var(--mist)]">{(Number(p.size) / Number(p.collateral)).toFixed(0)}x</span>
                </p>
                <Button tone="ghost" className="h-8 px-3.5 text-[13px]" disabled={busy} onClick={() => close(p)}>Close</Button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-6 sm:grid-cols-4">
                <Row k="Size" v={`$${usd(p.size, 0)}`} />
                <Row k="Entry" v={px(p.entry, m)} />
                <Row k="Liq." v={px(liquidationPrice(p, mm), m)} />
                <Row k="PnL" v={<span className={pnl >= 0n ? "text-[var(--long)]" : "text-[var(--short)]"}>{pnl >= 0n ? "+" : "-"}${usd(pnl >= 0n ? pnl : -pnl)}</span>} />
              </div>
            </div>
          );
        })}
        {acct.pending.map(({ order, batch }) => (
          <div key={order.commitment.toString()} className="flex items-center justify-between rounded-[16px] border border-dashed border-[var(--line)] p-3.5 text-[14px]">
            <span>
              {order.kind === 1n ? "Open" : "Close"} {MARKETS[Number(order.market)]} {order.isLong === 1n ? "long" : "short"} ${usd(order.size, 0)}
            </span>
            <span className="text-[12px] text-[var(--mist)]">sealed, batch #{batch}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function History({ cfg, acct }: { cfg: NodeConfig; acct: Account }) {
  if (!acct.history.length) return null;
  return (
    <Panel title="History">
      <div className="divide-y divide-[var(--line)]">
        {acct.history.slice(0, 25).map((h, i) => {
          if (h.kind === "liquidated") {
            const m = Number(h.position.market);
            return <div key={i} className="py-2.5 text-[14px]">{MARKETS[m]} {h.position.isLong === 1n ? "long" : "short"} ${usd(h.position.size, 0)} <span className="text-[var(--short)]">liquidated</span></div>;
          }
          const m = Number(h.order.market);
          const side = h.order.isLong === 1n ? "long" : "short";
          const text =
            h.kind === "open"
              ? h.filled ? `Opened ${MARKETS[m]} ${side} $${usd(h.order.size, 0)} at ${px(h.price, m)}` : `Open ${MARKETS[m]} ${side} not filled, margin returned`
              : h.filled ? `Closed ${MARKETS[m]} ${side} at ${px(h.price, m)}, received $${usd(h.payout)}` : `Close ${MARKETS[m]} ${side} not filled`;
          return (
            <div key={i} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
              <span>{text}</span>
              <a className="shrink-0 text-[12px] text-[var(--mist)] underline" href={`${cfg.explorer}${h.tx}`} target="_blank" rel="noreferrer">batch #{h.batch}</a>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function Funds({
  cfg, wallet, acct, scan, keys, address, busy, run, walletOn,
}: { cfg: NodeConfig; wallet: { usdc: bigint; gas: bigint } | null; acct: Account; scan: Scan; keys: Keys; address: `0x${string}`; busy: boolean; run: Run; walletOn: ReturnType<typeof useAuth>["walletOn"] }) {
  const [tab, setTab] = useState<"shield" | "unshield">("shield");
  const [amount, setAmount] = useState("");
  const [to, setTo] = useState("");
  const a = toUnits(amount);
  const fee = BigInt(cfg.relayFee.withdraw);
  const note = acct.cash[0];
  const noGas = !wallet || wallet.gas < 20_000_000_000_000n; // 0.00002 HYPE

  const waitTx = async (hash: `0x${string}`) => {
    const r = await pc.waitForTransactionReceipt({ hash });
    if (r.status !== "success") throw new Error("The transaction failed.");
  };

  const doShield = () =>
    run("Shielding", async (step) => {
      const wc = await walletOn(elysiumTestnet);
      const h = await shield(wc, keys, cfg, a, step, waitTx);
      setAmount("");
      return h;
    }, "Shielded. It shows in your private balance in a few seconds.");

  const dest = (to.trim() || address) as `0x${string}`;
  const doUnshield = () =>
    run("Unshielding", async (step) => {
      const r = await unshield(keys, cfg, scan, note!, a, dest, step);
      setAmount("");
      return r.txHash;
    }, `Sent $${usd(a)} to ${short(dest)}.`);

  const faucet = () => run("Getting test USDC", async () => (await api.faucet(address)).usdcTx, "1,000 test USDC and a little gas are on the way.");

  const shieldProblem = !a ? null : !wallet || wallet.usdc < a ? "Not enough test USDC in your wallet" : a > BigInt(cfg.maxDeposit) ? `Max ${usd(BigInt(cfg.maxDeposit), 0)} per shield` : noGas ? "You need a little gas: use the faucet" : null;
  const unshieldProblem = !a ? null : !note || note.amount < a + fee ? "Not enough private balance" : to.trim() && !isAddress(to.trim()) ? "That address is not valid" : null;

  return (
    <Panel title="Funds">
      <Row k="Wallet (public)" v={wallet ? `${usd(wallet.usdc)} USDC` : "…"} />
      <Row k="Gas" v={wallet ? `${(Number(wallet.gas) / 1e18).toFixed(5)} HYPE` : "…"} />
      <Button tone="ghost" className="mt-3 w-full" disabled={busy || !cfg.faucet.enabled} onClick={faucet}>Get 1,000 test USDC</Button>

      <div className="mt-5 grid grid-cols-2 rounded-full bg-[var(--raised)] p-1 text-[13px]">
        {(["shield", "unshield"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`rounded-full py-2 capitalize ${tab === t ? "bg-[var(--paper)] text-[#161616]" : "text-[var(--mist)]"}`}>{t}</button>
        ))}
      </div>
      <div className="mt-3 space-y-3">
        <Field label={tab === "shield" ? "Move from your wallet into your private balance" : "Move out of your private balance"} value={amount} onChange={setAmount} suffix="USDC" />
        {tab === "unshield" ? (
          <>
            <Field label="To address" value={to} onChange={setTo} placeholder={short(address)} />
            <p className="text-[12px] leading-relaxed text-[var(--mist)]">Leave it empty to send to your own wallet. Send to a fresh address and nobody can link it to you. Relayer fee ${usd(fee)}.</p>
            <Button className="w-full" disabled={busy || !a || Boolean(unshieldProblem)} onClick={doUnshield}>Unshield</Button>
            {unshieldProblem ? <p className="text-center text-[12px] text-[var(--mist)]">{unshieldProblem}</p> : null}
          </>
        ) : (
          <>
            <p className="text-[12px] leading-relaxed text-[var(--mist)]">This is the one time your wallet shows up. After this you trade from the private balance.</p>
            <Button className="w-full" disabled={busy || !a || Boolean(shieldProblem)} onClick={doShield}>Shield</Button>
            {shieldProblem ? <p className="text-center text-[12px] text-[var(--mist)]">{shieldProblem}</p> : null}
          </>
        )}
      </div>
    </Panel>
  );
}

