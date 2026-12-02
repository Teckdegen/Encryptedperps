"use client";

import { Bodoni_Moda } from "next/font/google";
import { useEffect, useRef, useState } from "react";
import Providers from "./providers";
import RangeChart from "./range-chart";
import { ENCRYPT_TOKEN_URL } from "./site";
import Institution from "./stack";
import TradeApp, { TRADE_PREVIEW_HEIGHT, TRADE_PREVIEW_WIDTH } from "./trade/trade-app";

const statFace = Bodoni_Moda({
  subsets: ["latin"],
  weight: "700",
  display: "swap",
});

const STOCKS = [
  "Bitcoin",
  "Ethereum",
  "EUR/USD",
  "GBP/USD",
  "USD/JPY",
  "Avalanche",
  "AMD",
  "BNB",
  "Palantir",
  "Pepe",
  "Coinbase",
  "Litecoin",
  "Strategy",
  "Aave",
  "Robinhood",
  "Uniswap",
  "Circle",
  "XRP",
  "CoreWeave",
  "Cardano",
  "S&P 500",
  "Nasdaq",
  "Gold",
];

const CIPHER = "abcdefghijklmnopqrstuvwxyz0123456789#%&$@";

function scramble(length: number) {
  let out = "";
  for (let i = 0; i < length; i++) out += CIPHER[Math.floor(Math.random() * CIPHER.length)];
  return out;
}

const HOLD = 0.16;
const GLIDE = 1.15;

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[18px] w-[18px]">
      <path
        fill="currentColor"
        d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117z"
      />
    </svg>
  );
}

function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[19px] w-[19px]">
      <path
        fill="currentColor"
        d="M21.9 4.3 18.7 19.4c-.2 1.1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.3-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.2 13.1 1.4 11.6c-1-.3-1.1-1 .2-1.5l18.9-7.3c.9-.3 1.7.2 1.4 1.5z"
      />
    </svg>
  );
}

const TELEGRAM_URL = "https://t.me/encrypted_fi";

const STATS = [
  { value: 1000, suffix: "x", unit: "", label: "Max leverage" },
  { value: 5, suffix: "", unit: "", label: "Crypto and forex markets" },
  { value: 0, suffix: "", unit: "", label: "Positions exposed" },
  { value: 20, suffix: "", unit: "ms", label: "Execution" },
];

function Stats() {
  const section = useRef<HTMLElement>(null);
  const played = useRef(false);
  const [values, setValues] = useState(() => STATS.map(() => 0));

  useEffect(() => {
    const node = section.current;
    if (!node) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finish = () => setValues(STATS.map((stat) => stat.value));
    if (reduce) {
      finish();
      return;
    }

    let frame = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || played.current) return;
        played.current = true;
        const start = performance.now();
        const duration = 1100;
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - (1 - t) ** 3;
          setValues(STATS.map((stat) => Math.round(stat.value * eased)));
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.45 },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section ref={section} className="relative z-20 bg-white px-5 py-12 sm:px-8 sm:py-16 lg:px-16">
      <div className="grid grid-cols-2 lg:grid-cols-4">
        {STATS.map((stat, index) => (
          <div
            key={stat.label}
            className={`py-6 ${index % 2 === 1 ? "border-l border-[#222222]/15 pl-5 sm:pl-8" : "pr-5 sm:pr-8"} ${
              index >= 2 ? "max-lg:border-t max-lg:border-[#222222]/15" : ""
            } ${index > 0 ? "lg:border-l lg:border-[#222222]/15 lg:pl-10" : ""} ${
              index < STATS.length - 1 ? "lg:pr-10" : "lg:pr-0"
            }`}
          >
            <p className={`${statFace.className} text-[clamp(2.15rem,4vw,3.15rem)] leading-none font-bold tracking-[-0.03em] text-[#222222] tabular-nums`}>
              {values[index]}
              {stat.suffix}
              {stat.unit}
            </p>
            <p className="mt-2.5 text-[13px] font-medium text-[#2a2a2a] sm:text-[14px]">{stat.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const REASONS = [
  {
    title: "Directional traders",
    logo: "",
    body: "Go long or short on Bitcoin, Nvidia or Tesla with up to 1000x leverage. Your liquidation price is never published, so nobody can push the market into it.",
  },
  {
    title: "Trading firms",
    logo: "",
    body: "Build and unwind size without broadcasting it. The book sees fills, not your position, your entry, or how much more you plan to add. Mark prices come from Chainlink, not a thin print.",
  },
  {
    title: "Crypto and forex traders",
    logo: "",
    body: "One balance covers both. Move from a Bitcoin long to a euro short without bridging, without a broker, and without opening a second account.",
  },
  {
    title: "Web2 traders",
    logo: "",
    body: "Built for traders coming from Web2. You get blockchain speed and on-chain settlement, with the privacy you expect from a Web2 broker. Your trades are not broadcast to the market.",
  },
];

function ReasonBody({ body, logo }: { body: string; logo: string }) {
  const at = logo ? body.indexOf("USDG") : -1;
  if (at < 0) return body;
  return (
    <>
      {body.slice(0, at)}
      <img src={logo} alt="USDG" className="mx-1 inline-block h-[1.15em] w-[1.15em] -translate-y-px align-[-0.15em]" />
      {body.slice(at)}
    </>
  );
}

function Audience() {
  return (
    <section className="relative z-20 bg-[#222222]" aria-labelledby="audience-heading">
      <div className="lg:grid lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)]">
        <div className="bg-[#222222] px-5 pt-12 pb-4 sm:px-8 sm:pt-16 sm:pb-6 lg:sticky lg:top-20 lg:flex lg:h-[calc(100dvh-5rem)] lg:items-center lg:px-16 lg:py-0">
          <h2
            id="audience-heading"
            className="max-w-[8em] text-[clamp(2.2rem,4.6vw,3.8rem)] leading-[0.98] font-light tracking-[-0.035em] text-foreground"
          >
            Who Encrypted Finance is built for
          </h2>
        </div>
        <ol className="px-5 pb-10 sm:px-8 sm:pb-14 lg:pr-16 lg:pb-0 lg:pl-4">
          {/* Desktop only: hold the heading alone before the first audience arrives. */}
          <li aria-hidden="true" className="max-lg:hidden min-h-[calc(100dvh-5rem)]" />
          {REASONS.map((item, index) => (
            <li
              key={item.title}
              className={`flex flex-col justify-center py-6 sm:py-8 lg:min-h-[140vh] lg:py-0 ${
                index > 0 ? "border-t border-white/15" : ""
              }`}
            >
              <h3 className="text-[1.45rem] leading-none font-medium tracking-[-0.03em] text-foreground sm:text-[2.15rem]">
                {item.title}
              </h3>
              <p className="mt-3 max-w-[36rem] text-[16px] leading-[1.45] font-medium text-mist sm:mt-4 sm:text-[18px]">
                <ReasonBody body={item.body} logo={item.logo} />
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const FAQ = [
  {
    q: "What is Encrypted Finance?",
    a: "A perpetual futures exchange on Elysium. You go long or short on BTC/USD, ETH/USD, EUR/USD, GBP/USD and USD/JPY with up to 1000x leverage, and your positions stay private.",
  },
  {
    q: "What does “private” mean?",
    a: "Your position size, entry and liquidation price are not published. Other traders see that orders fill, not who holds what or where they get liquidated.",
  },
  {
    q: "How does 1000x leverage work?",
    a: "At 1000x, $10 of margin opens a $10,000 position. A move of about 0.1% against you can liquidate it. Leverage magnifies losses as much as gains.",
  },
  {
    q: "What is Elysium?",
    a: "A Hyperliquid-native Layer 2 with fast blocks and low fees. Encrypted Finance matches and settles on Elysium, so every trade stays on-chain and verifiable.",
  },
  {
    q: "Who holds my funds?",
    a: "You do. You sign in with email and get your own wallet, secured by Privy. Only you can sign from it. Encrypted Finance never holds your keys or your funds.",
  },
];

function About() {
  return (
    <section
      className="relative z-20 flex min-h-[100dvh] items-center bg-white px-5 py-20 text-[#222222] sm:px-8 sm:py-28 lg:px-16"
      aria-labelledby="about-heading"
    >
      <div className="grid w-full items-start gap-10 lg:grid-cols-2 lg:items-center lg:gap-20">
        <div>
          <p className="text-[12px] font-medium tracking-[0.16em] text-[#6f6a65] uppercase sm:text-[13px]">About us</p>
          <h2
            id="about-heading"
            className="mt-4 max-w-[12em] text-[clamp(2rem,3.4vw,3.1rem)] leading-[1.08] font-light tracking-[-0.035em] text-[#222222]"
          >
            Your size is your business.
          </h2>
        </div>
        <div className="max-w-[34rem] space-y-6 text-[16px] leading-[1.55] text-[#333130] sm:text-[17px]">
          <p>On most on-chain perp venues, every wallet’s size and liquidation price is public. That turns a leveraged position into a target.</p>
          <p>Encrypted Finance keeps that off the book. Matching and settlement still run on-chain on Elysium, without handing the rest of the market your playbook.</p>
          <p>A solo trader and a prop desk use the same private book. There is not a separate, quieter venue for the desk.</p>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="relative z-20 bg-white px-5 py-16 text-[#222222] sm:px-8 sm:py-20 lg:px-16" aria-labelledby="faq-heading">
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:gap-16">
        <h2
          id="faq-heading"
          className={`${statFace.className} text-[clamp(3rem,5vw,4.6rem)] leading-[0.95] font-bold tracking-[-0.03em]`}
        >
          Frequently
          <br />
          asked
        </h2>
        <div>
          {FAQ.map((item, index) => (
            <details key={item.q} className={`group ${index < FAQ.length - 1 ? "border-b border-[#222222]/10" : ""}`}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-8 py-6 text-[17px] font-medium tracking-[-0.02em] sm:text-[18px] [&::-webkit-details-marker]:hidden">
                {item.q}
                <span aria-hidden className="text-[1.6rem] leading-none font-light text-[#8a837c] transition-transform duration-200 group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="max-w-[40rem] pb-6 pr-10 text-[16px] leading-[1.55] text-[#4f4b47]">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="relative z-20 border-t border-[#222222]/10 bg-white px-5 py-6 text-[#222222] sm:px-8 lg:px-16">
      <div className="flex items-center justify-between gap-6">
        <p className="text-[14px]">© 2026 Encrypted Finance.</p>
        <div className="flex items-center gap-5">
          <a href="/whitepaper" className="text-[14px] font-medium transition-colors hover:text-[#8a837c]">
            Whitepaper
          </a>
          <a
            href={ENCRYPT_TOKEN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[14px] font-medium transition-colors hover:text-[#8a837c]"
          >
            $ENCRYPT
          </a>
          <a
            href="https://x.com/EncryptedFi"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="X"
            className="transition-colors hover:text-[#8a837c]"
          >
            <XIcon />
          </a>
          <a
            href={TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Telegram"
            className="transition-colors hover:text-[#8a837c]"
          >
            <TelegramIcon />
          </a>
        </div>
      </div>
    </footer>
  );
}

function TerminalPreview({ scale, pan }: { scale: number; pan: boolean }) {
  return (
    <div className="w-full">
      <div className="mx-auto w-full max-w-[36rem] px-5 pt-12 text-center sm:pt-16 lg:max-w-[40rem] lg:pt-20">
        <h2
          id="terminal-heading"
          className="mx-auto max-w-[12em] text-[clamp(2rem,8.5vw,3.8rem)] leading-[1.05] font-light tracking-[-0.035em] text-foreground"
        >
          Familiar Trading Experience
        </h2>
        <p className="mx-auto mt-4 max-w-[34rem] text-[15px] leading-[1.45] font-medium text-mist sm:text-[18px]">
          Encrypted Finance follows perpetual-exchange conventions, so the learning curve stays short. If you already trade on a major
          venue, opening a 1000x position should feel seamless.
        </p>
      </div>

      <div
        className={`mt-8 pb-12 ${pan ? "overflow-x-auto overscroll-x-contain px-3" : "overflow-x-hidden px-3"}`}
        style={
          pan
            ? { pointerEvents: "auto", touchAction: "pan-x pan-y" }
            : undefined
        }
      >
        <div
          style={{
            width: pan ? TRADE_PREVIEW_WIDTH * scale : "100%",
            height: TRADE_PREVIEW_HEIGHT * scale,
          }}
        >
          <div
            inert
            aria-hidden
            className="pointer-events-none"
            style={{
              width: TRADE_PREVIEW_WIDTH,
              height: TRADE_PREVIEW_HEIGHT,
              marginLeft: pan ? 0 : "50%",
              transform: pan ? `scale(${scale})` : `translateX(-50%) scale(${scale})`,
              transformOrigin: pan ? "top left" : "top center",
            }}
          >
            <Providers preview>
              <TradeApp symbol="BTCUSD" preview />
            </Providers>
          </div>
        </div>
      </div>
    </div>
  );
}

function RangeHandoff() {
  const trackRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<HTMLDivElement>(null);
  const [reveal, setReveal] = useState(0);
  const [chartShift, setChartShift] = useState(0);
  const [shift, setShift] = useState(0);
  const [trackHeight, setTrackHeight] = useState(0);
  const [scale, setScale] = useState(0.3);
  const [pan, setPan] = useState(false);
  const [desktopPin, setDesktopPin] = useState(false);
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduce(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const fit = () => {
      const width = frameRef.current?.getBoundingClientRect().width || window.innerWidth;
      const isNarrow = width < 1024;
      setDesktopPin(!isNarrow && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      // Fit the full desktop frame to the viewport so mobile isn’t a tall cropped slice.
      const next = isNarrow
        ? Math.max(0.28, (width - 24) / TRADE_PREVIEW_WIDTH)
        : Math.min(0.96, Math.max(0.72, (width - 48) / TRADE_PREVIEW_WIDTH));
      const scaledW = TRADE_PREVIEW_WIDTH * next;
      setPan(isNarrow && scaledW > width + 8);
      setScale((current) => (Math.abs(current - next) > 0.005 ? next : current));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [reduce]);

  useEffect(() => {
    if (!desktopPin) return;
    const track = trackRef.current;
    const frame = frameRef.current;
    const chart = chartRef.current;
    const terminal = terminalRef.current;
    if (!track || !frame || !chart || !terminal) return;
    let frameId = 0;
    const measure = () => {
      const frameHeight = frame.getBoundingClientRect().height;
      const chartHeight = chart.offsetHeight;
      const chartOverflow = Math.max(chartHeight - frameHeight, 0);
      const read = chartOverflow;
      const fade = window.innerHeight * 2.4;
      const terminalHeight = terminal.offsetHeight;
      const speed = 0.38;
      const travel = Math.max(terminalHeight - frameHeight, 0) / speed;
      // End the pin as soon as the terminal has been scrolled through — no trailing void.
      const nextTrack = frameHeight + read + fade + travel;
      const scrolled = Math.min(Math.max(-track.getBoundingClientRect().top, 0), Math.max(nextTrack - frameHeight, 1));

      const nextChartShift = Math.min(scrolled, chartOverflow);
      const afterRead = Math.max(0, scrolled - read);
      const t = Math.min(1, afterRead / fade);
      const eased = t * t * (3 - 2 * t);
      const nextShift = Math.max(0, Math.min((afterRead - fade) * speed, Math.max(terminalHeight - frameHeight, 0)));
      setChartShift((current) => (Math.abs(current - nextChartShift) > 0.5 ? nextChartShift : current));
      setReveal((current) => (Math.abs(current - eased) > 0.004 ? eased : current));
      setShift((current) => (Math.abs(current - nextShift) > 0.5 ? nextShift : current));
      setTrackHeight((current) => (Math.abs(current - nextTrack) > 2 ? nextTrack : current));
    };
    const onScroll = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [desktopPin, scale]);

  // Mobile / reduced motion / pre-measure: skip sticky pin scroll — it fights touch scrolling.
  if (reduce || !desktopPin) {
    return (
      <>
        <RangeChart />
        <div className="bg-[#222222] py-8">
          <TerminalPreview scale={scale} pan={pan} />
        </div>
      </>
    );
  }

  return (
    <div ref={trackRef} className="relative z-20" style={{ height: trackHeight || "320vh" }}>
      <div ref={frameRef} className="sticky top-20 h-[calc(100dvh-5rem)] overflow-hidden bg-white">
        <div
          className="absolute inset-x-0 top-0"
          style={{
            opacity: 1 - reveal,
            filter: `blur(${reveal * 18}px)`,
            transform: `translate3d(0, ${-chartShift}px, 0) scale(${1 + reveal * 0.04})`,
            pointerEvents: reveal > 0.65 ? "none" : "auto",
          }}
        >
          <div ref={chartRef}>
            <RangeChart />
          </div>
        </div>
        <div
          className="absolute inset-0"
          style={{
            opacity: reveal,
            filter: `blur(${(1 - reveal) * 16}px)`,
            pointerEvents: "none",
          }}
        >
          <div className="absolute inset-0 bg-[#222222]" />
          <div ref={terminalRef} style={{ transform: `translate3d(0, ${-shift}px, 0)` }}>
            <TerminalPreview scale={scale} pan={pan} />
          </div>
        </div>
      </div>
    </div>
  );
}

function StartTrading() {
  return (
    <a
      href="/trade/BTCUSD"
      className="inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-white/35 px-3.5 text-[13px] font-normal tracking-[0.01em] text-foreground transition-colors hover:border-leaf hover:text-leaf sm:h-10 sm:px-4 sm:text-[15px]"
    >
      Start Trading
    </a>
  );
}

export default function Landing() {
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const dash = useRef<HTMLSpanElement>(null);
  const activeRef = useRef(0);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const count = STOCKS.length;
    let frame = 0;
    const start = performance.now();

    const lengths = STOCKS.map((name) => name.length);
    let lastScramble = 0;

    const place = (shift: number, now = 0) => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const originX = width * (width < 1180 ? 0.7 : 0.64);
      const originY = height * 0.5;
      const gapY = height * (height < 760 ? 0.074 : 0.084);
      const nudge = 20;
      const reshuffle = now - lastScramble > 85;
      if (reshuffle) lastScramble = now;

      if (dash.current) {
        dash.current.style.transform = `translate3d(${originX + nudge - 12}px, ${originY}px, 0) translate(-100%, -50%)`;
      }

      let pointed = -1;
      let pointedPull = 0;
      for (let i = 0; i < count; i++) {
        const el = labels.current[i];
        if (!el) continue;
        let delta = shift - i;
        delta -= Math.round(delta / count) * count;
        const distance = Math.abs(delta);
        const influence = Math.exp(-(distance * distance) / 0.22);
        const x = originX + influence * nudge;
        const y = originY + delta * gapY;
        const fade = distance > 5.6 ? 0 : 1 - Math.max(0, distance - 3.6) / 2;
        // Decrypt left to right as the name reaches the dash; everything else stays ciphertext.
        const clear = Math.round(Math.max(0, Math.min(1, 2.3 - distance * 3.2)) * lengths[i]);
        if (clear >= lengths[i]) {
          if (el.textContent !== STOCKS[i]) el.textContent = STOCKS[i];
        } else if (reshuffle || el.textContent?.length !== lengths[i]) {
          el.textContent = STOCKS[i].slice(0, clear) + scramble(lengths[i] - clear);
        }
        const heightPx = el.offsetHeight;
        el.style.transform = `translate3d(${x}px, ${y - heightPx / 2}px, 0)`;
        el.style.opacity = String(Math.max(0, fade) * (clear >= lengths[i] ? 1 : 0.32 + 0.4 * influence));
        if (influence > pointedPull) {
          pointedPull = influence;
          pointed = i;
        }
      }

      if (pointed !== -1 && pointedPull > 0.62 && pointed !== activeRef.current) {
        activeRef.current = pointed;
        setActive(pointed);
      }
    };

    place(0);
    if (reduce) return;

    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const span = HOLD + GLIDE;
      const step = Math.floor(elapsed / span);
      const into = elapsed - step * span;
      let shift = step;
      if (into > HOLD) {
        const t = (into - HOLD) / GLIDE;
        shift += t * t * (3 - 2 * t);
      }
      place(shift, now);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const stock = STOCKS[active] ?? STOCKS[0];

  return (
    <main className="relative min-h-dvh bg-[#222222]">
      <header
        className={`fixed inset-x-0 top-0 z-50 flex items-center justify-between gap-3 border-b border-white/10 bg-[#222222]/95 px-4 py-3.5 backdrop-blur-md sm:px-8 sm:py-5`}
      >
        <a
          href="/"
          aria-label="Encrypted Finance home"
          className="block shrink-0"
        >
          <img src="/logo.png" alt="Encrypted Finance" className="h-9 w-9 sm:h-10 sm:w-10" />
        </a>
        <nav className="flex shrink-0 items-center gap-3.5 sm:gap-6" aria-label="Primary">
          <a
            href="/whitepaper"
            className="hidden text-[14px] font-medium text-foreground/90 transition-colors hover:text-leaf sm:inline sm:text-[15px]"
          >
            Whitepaper
          </a>
          <a
            href={ENCRYPT_TOKEN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[14px] font-medium text-foreground/90 transition-colors hover:text-leaf sm:text-[15px]"
          >
            $ENCRYPT
          </a>
          <a
            href="https://x.com/EncryptedFi"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="X"
            className="text-foreground/90 transition-colors hover:text-leaf"
          >
            <XIcon />
          </a>
          <a
            href={TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Telegram"
            className="text-foreground/90 transition-colors hover:text-leaf"
          >
            <TelegramIcon />
          </a>
          <StartTrading />
        </nav>
      </header>

      <section className="relative z-10 flex min-h-dvh flex-col justify-center px-5 pt-20 pb-28 sm:px-8 sm:pt-24 sm:pb-16 lg:px-16">
        <div className="max-w-[740px]">
          <p className="mb-4 text-[14px] font-normal tracking-[0.01em] text-mist sm:mb-5 sm:text-[16px]">
            Private perps on Elysium
          </p>
          <h1 className="max-w-[11em] text-[clamp(1.9rem,7.4vw,2.7rem)] font-light leading-[1.02] tracking-[-0.035em] sm:max-w-[12em] sm:text-[clamp(2.5rem,4.7vw,4.7rem)] sm:leading-[0.96]">
            Trade <span className="text-leaf">{stock}</span>
            <br />
            at 1000x, privately
          </h1>
          <div className="mt-8 sm:mt-10">
            <StartTrading />
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-8 z-10 overflow-hidden mask-[linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)] md:hidden" aria-hidden="true">
          <div className="stock-marquee flex w-max gap-7 pr-7">
            {[...STOCKS, ...STOCKS].map((name, index) => (
              <span key={`${name}-m-${index}`} className="text-[1.25rem] font-light tracking-[-0.03em] text-foreground/80">
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      <Stats />
      <RangeHandoff />
      <Audience />
      <Institution />
      <About />
      <Faq />
      <Footer />

      <div className="ticker-mask pointer-events-none fixed inset-0 z-0 hidden md:block" aria-hidden="true">
        <span ref={dash} className="absolute top-0 left-0 block h-[5px] w-[18px] bg-leaf" />
        {STOCKS.map((name, index) => (
          <span
            key={name}
            ref={(node) => {
              labels.current[index] = node;
            }}
            className="absolute top-0 left-0 text-[clamp(2rem,4.8vh,3.35rem)] leading-none font-light tracking-[-0.03em] whitespace-nowrap text-foreground"
          />
        ))}
      </div>

    </main>
  );
}
