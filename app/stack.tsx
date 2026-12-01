"use client";

import { Bodoni_Moda } from "next/font/google";
import { useEffect, useRef, useState } from "react";

const titleFace = Bodoni_Moda({
  subsets: ["latin"],
  weight: "700",
  display: "swap",
});

const LAYERS = [
  {
    edge: "Contracts",
    title: "Audited contracts",
    body: "Margin, matching and liquidation run on audited OpenZeppelin-based contracts. Ownership, upgrades, the pause, and reentrancy protection are that code, and anyone can read it before they trade.",
  },
  {
    edge: "Non-custodial",
    title: "Non-custodial",
    body: "You connect a wallet such as MetaMask or Rabby and sign each transaction with your own key. Your margin sits in the exchange contracts on Elysium. At no point does it sit in an account Encrypted Finance controls.",
  },
  {
    edge: "Public APIs",
    title: "Public APIs",
    body: "Encrypted Finance exposes API endpoints on the same infrastructure as the terminal. An application reads live prices, opens and closes positions up to 1000x, and manages margin. A firm’s system, a bot, or another front end plugs in there.",
  },
  {
    edge: "Claude MCP",
    title: "Claude MCP",
    body: "Claude connects through an MCP server. It can read the live market, size the position, and prepare the order in the conversation a desk already has open. The order is the same one the terminal sends.",
  },
  {
    edge: "Infrastructure",
    title: "Chainlink infrastructure",
    body: "Each market’s mark price comes from its own Chainlink feed, so liquidations follow the oracle, not a thin print on the book. Chainlink already secures billions across DeFi.",
    mark: "/logos/chainlink.svg",
  },
];

const PLATE_W = 440;
const PLATE_H = 250;
const STEP = 32;

function ease(value: number) {
  return value * value * (3 - 2 * value);
}

function Plate({
  edge,
  featured,
  mark,
}: {
  edge: string;
  featured: boolean;
  mark?: string;
}) {
  const top: [number, number] = [220, 18];
  const right: [number, number] = [414, 118];
  const bottom: [number, number] = [220, 214];
  const left: [number, number] = [26, 118];
  const shift = (point: [number, number], x: number, y: number): [number, number] => [point[0] + x, point[1] + y];
  const face = [top, right, bottom, left].map((point) => point.join(",")).join(" ");
  const front = [left, bottom, shift(bottom, 0, 10), shift(left, -6, 10)].map((point) => point.join(",")).join(" ");
  const side = [bottom, right, shift(right, 6, 9), shift(bottom, 0, 10)].map((point) => point.join(",")).join(" ");
  const slug = edge.replace(/\s+/g, "-").toLowerCase();
  const along = 0.36;
  const edgeX = right[0] + (bottom[0] - right[0]) * along;
  const edgeY = right[1] + (bottom[1] - right[1]) * along;
  const labelAt: [number, number] = [edgeX - 22, edgeY];
  const faceId = featured ? `plate-featured-${slug}` : `plate-metal-${slug}`;

  return (
    <svg viewBox={`0 0 ${PLATE_W} ${PLATE_H}`} className="w-[min(100%,440px)] overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={`plate-metal-${slug}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4a4a4a" />
          <stop offset="42%" stopColor="#1c1c1c" />
          <stop offset="100%" stopColor="#0a0a0a" />
        </linearGradient>
        <linearGradient id={`plate-featured-${slug}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d4ccff" />
          <stop offset="38%" stopColor="#7d6cff" />
          <stop offset="100%" stopColor="#4a3cff" />
        </linearGradient>
      </defs>
      <polygon points={front} fill={featured ? "#2a238f" : "#070707"} />
      <polygon points={side} fill={featured ? "#3a31b8" : "#161616"} />
      <polygon points={face} fill={`url(#${faceId})`} stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
      {mark ? (
        <image href={mark} x="78" y="92" width="34" height="40">
          <title>Chainlink</title>
        </image>
      ) : null}
      <text
        x={labelAt[0]}
        y={labelAt[1]}
        fill="#ffffff"
        fontSize="17"
        fontWeight="500"
        textAnchor="middle"
        transform={`rotate(-26 ${labelAt[0]} ${labelAt[1]})`}
        style={{ fontFamily: "var(--font-display), sans-serif" }}
      >
        {edge}
      </text>
    </svg>
  );
}

function CardStack({ progress }: { progress: number }) {
  const height = PLATE_H + (LAYERS.length - 1) * STEP;
  const base = height - PLATE_H;
  return (
    <div className="relative mx-auto h-[calc(378px*0.56)] w-full max-w-[230px] sm:h-[calc(378px*0.76)] sm:max-w-[300px] lg:h-[378px] lg:max-w-[420px]">
      <div className="absolute inset-x-0 top-0 origin-top scale-[0.56] sm:scale-[0.76] lg:scale-100" style={{ height }}>
        <div className="pointer-events-none absolute bottom-0 left-1/2 h-8 w-56 -translate-x-1/2 rounded-full bg-black/40 blur-2xl" />
        {LAYERS.map((layer, index) => {
          const arrive = index === 0 ? 1 : ease(Math.min(1, Math.max(0, progress - index)));
          if (arrive <= 0.001) return null;
          const top = base - index * STEP - (1 - arrive) * 36;
          return (
            <div
              key={layer.edge}
              className="absolute left-1/2 w-full"
              style={{ top, zIndex: index, opacity: index === 0 ? 1 : arrive, transform: "translateX(-50%)" }}
            >
              <Plate edge={layer.edge} featured={Boolean(layer.mark)} mark={layer.mark} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Principle({ index }: { index: number }) {
  const layer = LAYERS[index] ?? LAYERS[0];
  if (!layer) return null;
  return (
    <div key={layer.edge} className="principle-in mx-auto max-w-[34rem] font-sans lg:mx-0">
      <h3
        className={`${titleFace.className} text-[clamp(1.45rem,5.2vw,2.75rem)] leading-[1.02] font-bold tracking-[-0.03em] text-foreground lg:text-[clamp(2rem,3.2vw,2.75rem)]`}
      >
        {layer.title}
      </h3>
      <p className="mt-4 max-w-[32rem] font-sans text-[14px] leading-[1.45] font-normal text-mist sm:mt-8 sm:text-[16px] lg:mt-14 lg:text-[18px] lg:leading-[1.55]">
        {layer.body}
      </p>
    </div>
  );
}

export default function Institution() {
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const [reduce, setReduce] = useState(false);
  const [index, setIndex] = useState(0);
  const [exit, setExit] = useState(0);
  const [intro, setIntro] = useState(0);
  const [stackProgress, setStackProgress] = useState(0);
  const [shift, setShift] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const shiftRef = useRef(0);
  const exitRef = useRef(0);
  const indexRef = useRef(0);
  const introRef = useRef(0);
  const progressRef = useRef(0);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduce(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px)");
    const apply = () => setNarrow(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (reduce) return;
    const track = trackRef.current;
    if (!track) return;
    let frame = 0;

    const measure = () => {
      const rect = track.getBoundingClientRect();
      const view = window.innerHeight;
      const total = Math.max(rect.height - view, 1);
      const scrolled = Math.min(Math.max(-rect.top, 0), total);
      // Intro → one unit per principle → slow stack merge → hold centered before release.
      const introUnits = 1;
      const exitUnits = 1.6;
      const holdUnits = 1.8;
      const segments = introUnits + LAYERS.length + exitUnits + holdUnits;
      const units = Number.isFinite(scrolled) ? (scrolled / total) * segments : 0;
      const last = LAYERS.length - 1;
      const principlesEnd = introUnits + LAYERS.length;
      let nextIndex = 0;
      let nextExit = 0;
      let nextIntro = 1;
      let nextProgress = 0;
      if (units < introUnits) {
        nextIntro = units / introUnits;
      } else if (units < principlesEnd) {
        const into = units - introUnits;
        nextIndex = Math.min(last, Math.max(0, Math.floor(into)));
        nextProgress = into;
      } else {
        nextIndex = last;
        nextProgress = LAYERS.length;
        nextExit = Math.min(1, (units - principlesEnd) / exitUnits);
      }
      const desktop = window.innerWidth >= 1024;
      const stage = stageRef.current;
      const stack = stackRef.current;
      if (desktop && stage && stack) {
        const stageBox = stage.getBoundingClientRect();
        const stackBox = stack.getBoundingClientRect();
        const applied = shiftRef.current * ease(exitRef.current);
        const natural = stageBox.left + stageBox.width / 2 - (stackBox.left + stackBox.width / 2) + applied;
        if (Math.abs(natural - shiftRef.current) > 0.5) {
          shiftRef.current = natural;
          setShift(natural);
        }
      } else if (shiftRef.current !== 0) {
        shiftRef.current = 0;
        setShift(0);
      }
      exitRef.current = nextExit;
      if (indexRef.current !== nextIndex) {
        indexRef.current = nextIndex;
        setIndex(nextIndex);
      }
      setExit((current) => (Math.abs(current - nextExit) > 0.008 ? nextExit : current));
      const clampedIntro = Math.min(1, Math.max(0, nextIntro));
      if (Math.abs(introRef.current - clampedIntro) > 0.008) {
        introRef.current = clampedIntro;
        setIntro(clampedIntro);
      }
      if (Math.abs(progressRef.current - nextProgress) > 0.01) {
        progressRef.current = nextProgress;
        setStackProgress(nextProgress);
      }
    };

    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [reduce]);

  const eased = narrow ? 0 : ease(exit);
  const reveal = ease(intro);

  return (
    <section className="relative z-20 bg-[#222222] font-sans text-foreground" aria-labelledby="institution-heading">
      {reduce ? (
        <div className="px-5 py-16 text-center sm:px-8 sm:py-24 lg:px-16">
          <h2
            id="institution-heading"
            className={`${titleFace.className} mx-auto text-[clamp(1.7rem,4.6vw,4.15rem)] leading-[1.12] font-bold tracking-[-0.03em]`}
          >
            <span className="block">Institutional-grade by Design</span>
            <span className="block">Private by Default</span>
          </h2>
        </div>
      ) : null}

      {reduce ? (
        <div className="px-5 pb-16 sm:px-8 sm:pb-20 lg:px-16">
          <CardStack progress={LAYERS.length} />
          <div className="mx-auto mt-10 flex max-w-[40rem] flex-col gap-10 sm:mt-14 sm:gap-14">
            {LAYERS.map((layer, layerIndex) => (
              <Principle key={layer.edge} index={layerIndex} />
            ))}
          </div>
        </div>
      ) : (
        <div ref={trackRef} style={{ height: `${(LAYERS.length + (narrow ? 6 : 8)) * 100}vh` }}>
          <div className="sticky top-20 h-[calc(100dvh-5rem)] overflow-hidden">
            <div
              className="pointer-events-none absolute inset-0 z-20 flex items-start justify-center px-5 pt-10 text-center sm:pt-16"
              style={{
                opacity: 1 - reveal,
                filter: narrow ? undefined : `blur(${reveal * 18}px)`,
                transform: narrow ? undefined : `scale(${1 + reveal * 0.04})`,
              }}
              aria-hidden={reveal > 0.85}
            >
              <div>
                <h2
                  id="institution-heading"
                  className={`${titleFace.className} mx-auto text-[clamp(1.7rem,4.6vw,4.15rem)] leading-[1.12] font-bold tracking-[-0.03em]`}
                >
                  <span className="block">Institutional-grade by Design</span>
                  <span className="block">Private by Default</span>
                </h2>
              </div>
            </div>
            <div
              ref={stageRef}
              className="flex h-full items-center px-5 sm:px-8 lg:px-16"
              style={{
                opacity: reveal,
                filter: narrow ? undefined : `blur(${(1 - reveal) * 16}px)`,
              }}
            >
              <div className="flex w-full flex-col justify-center gap-4 sm:gap-6 lg:grid lg:grid-cols-2 lg:items-center lg:gap-6">
                <div
                  ref={stackRef}
                  className="relative z-10 shrink-0"
                  style={narrow ? undefined : { transform: `translate3d(${shift * eased}px, 0, 0)` }}
                >
                  <CardStack progress={stackProgress} />
                </div>
                <div
                  className="relative z-0 min-h-0"
                  style={
                    narrow
                      ? undefined
                      : { transform: `translate3d(${-eased * 46}%, 0, 0)`, opacity: Math.max(0, 1 - eased * 1.2) }
                  }
                  aria-live="polite"
                >
                  <Principle index={index} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <style>{`
        @keyframes principle-in {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: none; }
        }
        @media (min-width: 1024px) {
          .principle-in { animation: principle-in 0.7s ease; }
        }
        @media (prefers-reduced-motion: reduce) {
          .principle-in { animation: none; }
        }
      `}</style>
    </section>
  );
}
