import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ENCRYPT_TOKEN_ADDRESS, ENCRYPT_TOKEN_URL } from "../site";

export const metadata: Metadata = {
  title: "Whitepaper",
  description:
    "Encrypted Finance is building a private ZK order book on Elysium. Today: private deposits, up to 1000x leverage on BTC, ETH and forex, executed on gTrade and LeverUp.",
};

const LIVE: [string, string][] = [
  ["Sign in", "Email only. Privy creates a fresh wallet for you, with no link to the wallets you already use."],
  ["Private funding", "Deposit through HYDE, so the trading wallet is not linked to where the funds came from."],
  ["Deposits and withdrawals", "HYPE in, HYPE out, on Elysium."],
  ["Markets", "BTC/USD, ETH/USD, EUR/USD, GBP/USD, USD/JPY."],
  ["Leverage", "Up to 1000x. BTC and ETH from 500x, forex from 10x."],
  ["Signing", "In your browser only. We hold no key that can move your funds."],
  ["Terminal", "Live charts, order form, positions with liquidation price and TP/SL, trade history."],
];

const PRIVACY: [string, string, string][] = [
  ["Funding", "Private", "HYDE breaks the link between your source wallet and your trading wallet."],
  ["Identity", "Private", "Your trading wallet is new and holds no history. We never ask for KYC."],
  ["Positions", "Public", "Trades settle on gTrade and LeverUp, where positions are visible on-chain."],
  ["Order flow", "Public", "Orders go to the venue in the clear. Fixing this is what the ZK order book is for."],
];

const ROADMAP: { stage: string; tag: string; items: string[] }[] = [
  { stage: "Today", tag: "Live", items: ["Private funding through HYDE", "Five markets up to 1000x", "Email sign-in, one HYPE balance"] },
  { stage: "Next", tag: "Build", items: ["ZK order book on testnet", "ZK circuits published", "Security audit"] },
  { stage: "Then", tag: "Launch, once the audit passes", items: ["ZK order book on mainnet", "Execution moves to Elysium", "Same sign-in and balance", "More markets"] },
];

function H2({ children }: { children: ReactNode }) {
  return <h2 className="pt-6 text-[22px] font-normal tracking-[-0.02em] text-foreground sm:text-[26px]">{children}</h2>;
}

function Step({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-center">
      <p className="text-[14px] text-foreground">{children}</p>
      {sub ? <p className="mt-0.5 text-[12px] text-mist">{sub}</p> : null}
    </div>
  );
}

const Arrow = () => (
  <p aria-hidden className="text-center text-[14px] text-mist/60">
    ↓
  </p>
);

export default function WhitepaperPage() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-[46rem] px-5 py-14 sm:px-8 sm:py-20 md:px-10">
      <Link href="/" aria-label="Encrypted Finance home" className="inline-block opacity-90 transition-opacity hover:opacity-100">
        <img src="/logo.png" alt="Encrypted Finance" className="h-9 w-9" />
      </Link>
      <p className="mt-8 text-[12px] tracking-[0.18em] text-mist uppercase sm:mt-10">Whitepaper · December 2026</p>
      <h1 className="mt-3 text-[clamp(2rem,5.5vw,3.4rem)] leading-[1.02] font-light tracking-[-0.035em]">
        A private ZK order book on Elysium
      </h1>

      <div className="mt-6 space-y-4 text-[15px] leading-[1.6] text-mist sm:mt-8 sm:text-[16px]">
        <H2>Abstract</H2>
        <p>
          Encrypted Finance is building a private ZK order book on Elysium. The order book is not live yet. What is live today is the
          first half of that product: private deposits and up to 1000x leverage on crypto and forex, from one HYPE balance, with an
          email sign-in. Trades are executed on gTrade and LeverUp while the order book is built.
        </p>

        <H2>The problem</H2>
        <p>
          On-chain trading is fast and settles in seconds, but everything is public. Anyone can see your wallet, your size, your
          entries and where your liquidation sits. Web2 venues keep that private, but they are slow to settle, custodial and
          closed. Traders should not have to pick one.
        </p>

        <H2>What is live today</H2>
        <dl className="divide-y divide-white/10 rounded-xl border border-white/10">
          {LIVE.map(([k, v]) => (
            <div key={k} className="grid gap-1 px-4 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4">
              <dt className="text-[14px] text-foreground">{k}</dt>
              <dd className="text-[14px]">{v}</dd>
            </div>
          ))}
        </dl>

        <H2>How execution works today</H2>
        <p>Your balance is HYPE on Elysium. When you open a trade, the app routes it to the venue that lists that market.</p>
        <div className="space-y-2 py-2">
          <Step sub="optional, private">Deposit through HYDE</Step>
          <Arrow />
          <Step sub="on Elysium">Your HYPE balance</Step>
          <Arrow />
          <Step sub="via Relay">Convert to USDC</Step>
          <Arrow />
          <div className="grid grid-cols-2 gap-2">
            <Step sub="Monad · BTC, ETH">LeverUp</Step>
            <Step sub="Arbitrum · EUR, GBP, JPY">gTrade</Step>
          </div>
          <Arrow />
          <Step sub="on close">Back to HYPE</Step>
        </div>
        <p>Prices and charts come from Hyperliquid market data. Every step is signed in your browser.</p>

        <H2>What is private today, and what is not</H2>
        <div className="divide-y divide-white/10 rounded-xl border border-white/10">
          {PRIVACY.map(([k, state, v]) => (
            <div key={k} className="grid gap-1 px-4 py-3 sm:grid-cols-[8rem_5rem_1fr] sm:gap-4">
              <p className="text-[14px] text-foreground">{k}</p>
              <p className={`text-[14px] ${state === "Private" ? "text-[#7fd1a5]" : "text-[#e59a8c]"}`}>{state}</p>
              <p className="text-[14px]">{v}</p>
            </div>
          ))}
        </div>

        <H2>The vision: a private ZK order book on Elysium</H2>
        <p>
          Our goal is a zero-knowledge (ZK) order book on Elysium where orders match and settle on-chain, but positions are never
          published. The trading experience of Web2, with the speed and settlement of a blockchain.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <span className="text-foreground">Orders sealed.</span> Nobody sees your order before it fills.
          </li>
          <li>
            <span className="text-foreground">Positions private.</span> Size, entry and liquidation price stay hidden.
          </li>
          <li>
            <span className="text-foreground">On-chain settlement.</span> Every trade settles on Elysium, with no custodian.
          </li>
          <li>
            <span className="text-foreground">Oracle liquidations.</span> Liquidations follow a public price feed, not an operator.
          </li>
          <li>
            <span className="text-foreground">One HYPE balance.</span> The same sign-in and balance you use today.
          </li>
        </ul>
        <p>
          Privacy comes from zero-knowledge proofs. Each order and position is committed on-chain in hidden form, and a proof shows
          the contract that the trade is valid (enough margin, correct price, correct liquidation) without revealing its size,
          entry or owner. The full circuit design will be published before launch.
        </p>

        <H2>Roadmap</H2>
        <div className="grid gap-3 sm:grid-cols-3">
          {ROADMAP.map((r) => (
            <div key={r.stage} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-[16px] text-foreground">{r.stage}</p>
              <p className="text-[12px] tracking-[0.12em] uppercase">{r.tag}</p>
              <ul className="mt-3 space-y-1.5 text-[14px]">
                {r.items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <H2>$ENCRYPT</H2>
        <p>
          CA:{" "}
          <a href={ENCRYPT_TOKEN_URL} target="_blank" rel="noopener noreferrer" className="break-all text-foreground underline underline-offset-4">
            {ENCRYPT_TOKEN_ADDRESS}
          </a>
        </p>

        <H2>Risks</H2>
        <ul className="list-disc space-y-2 pl-5">
          <li>Leverage. At 1000x, a 0.1% move against you can liquidate your position.</li>
          <li>Third-party venues. Trades today execute on gTrade and LeverUp and depend on their contracts and uptime.</li>
          <li>HYDE. Private funding depends on HYDE working as described.</li>
          <li>Cross-chain steps. Converting and routing between chains adds delay and smart contract risk.</li>
          <li>Roadmap. The ZK order book is in development. Dates and design can change, and it may not ship as described.</li>
        </ul>
        <p className="pt-4 text-[13px]">This document is not financial advice.</p>
      </div>
    </main>
  );
}
