"use client";

import { useEffect, useRef, useState } from "react";

const SCENES = [
  { name: "Nvidia", move: 0.0142, logo: "/logos/nvidia-icon.svg" },
  { name: "Apple", move: -0.0068, logo: "/logos/apple.svg" },
  { name: "Tesla", move: 0.0194, logo: "/logos/tesla.svg" },
  { name: "Microsoft", move: 0.0041, logo: "/logos/microsoft.svg" },
  { name: "Amazon", move: -0.0112, logo: "/logos/amazon-icon.svg" },
];

const SPAN = 0.02;
const BUCKETS = 17;
const TRAVEL = 4600;
const HOLD = 1600;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function bucketOf(pct: number) {
  const t = ((pct + SPAN) / (SPAN * 2)) * BUCKETS - 0.5;
  return clamp(Math.round(t), 0, BUCKETS - 1);
}

function hash(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function formatMove(move: number) {
  const pct = Math.abs(move * 100);
  return `${move >= 0 ? "+" : "−"}${pct.toFixed(2)}%`;
}

function columnTarget(bucket: number, openBucket: number, closeBucket: number, column: number, scene: number) {
  const lo = Math.min(openBucket, closeBucket);
  const hi = Math.max(openBucket, closeBucket);
  const inside = bucket > lo && bucket < hi;
  const outer = closeBucket + Math.sign(closeBucket - openBucket);
  let height = 0;
  if (bucket === closeBucket) height = 0.98;
  else if (bucket === openBucket) height = 0.9;
  else if (outer !== closeBucket && bucket === outer) height = 0.52;
  else if (inside) height = 0.36;
  if (height > 0) height += (hash(column * 3 + scene * 19) - 0.5) * 0.1;
  return clamp(height, 0, 1);
}

function columnColor(bucket: number, openBucket: number, closeBucket: number) {
  if (openBucket === closeBucket && bucket === openBucket) return "shared";
  if (bucket === closeBucket) return "#222222";
  if (bucket === openBucket) return "#c9c3bd";
  if (Math.abs(bucket - closeBucket) === 1) return "#5f5a55";
  return "#8a837c";
}

function revealClass(shown: boolean, delay: string) {
  return `transition-[opacity,transform] duration-700 ease-out ${delay} ${
    shown ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
  }`;
}

export default function RangeChart() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const nameRef = useRef<HTMLParagraphElement>(null);
  const logoRef = useRef<HTMLImageElement>(null);
  const moveRef = useRef<HTMLParagraphElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setShown(true);
        observer.disconnect();
      },
      { threshold: 0.22 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let levels = new Float32Array(0);
    let frame = 0;
    let running = true;
    const start = performance.now();

    const paint = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width < 2 || height < 2) return;

      const nextWidth = Math.floor(width * dpr);
      const nextHeight = Math.floor(height * dpr);
      if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
        canvas.width = nextWidth;
        canvas.height = nextHeight;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const elapsed = Math.max(0, reduce ? TRAVEL : now - start);
      if (!Number.isFinite(elapsed)) return;
      const cycle = TRAVEL + HOLD;
      const sceneIndex = ((Math.floor(elapsed / cycle) % SCENES.length) + SCENES.length) % SCENES.length;
      const into = elapsed % cycle;
      const scene = SCENES[sceneIndex];
      const from = sceneIndex === 0 && elapsed < cycle ? 0 : SCENES[(sceneIndex + SCENES.length - 1) % SCENES.length].move;
      let move = scene.move;
      if (!reduce && into < TRAVEL) {
        const t = into / TRAVEL;
        const eased = t * t * (3 - 2 * t);
        move = from + (scene.move - from) * eased;
      }

      if (nameRef.current && nameRef.current.dataset.company !== scene.name) {
        nameRef.current.dataset.company = scene.name;
        nameRef.current.textContent = scene.name;
        nameRef.current.hidden = false;
        if (logoRef.current) {
          logoRef.current.src = scene.logo;
          logoRef.current.alt = scene.name;
          logoRef.current.className = "h-7 w-7 shrink-0 object-contain sm:h-8 sm:w-8";
        }
      }
      if (moveRef.current) moveRef.current.textContent = `Price move ${formatMove(move)}`;

      const plotBottom = height - 28;
      const plotX = 36;
      const plotW = width - 72;
      const pitch = width < 640 ? 8 : 6.5;
      const cols = Math.max(28, Math.floor(plotW / pitch));
      const rows = Math.max(14, Math.floor((plotBottom - 16) / pitch));
      const gridW = cols * pitch;
      const gridH = rows * pitch;
      const originX = plotX + (plotW - gridW) / 2;
      const originY = plotBottom - gridH;

      if (levels.length !== cols) {
        const next = new Float32Array(cols);
        for (let i = 0; i < cols; i++) next[i] = levels[Math.min(i, levels.length - 1)] || 0;
        levels = next;
      }

      const openBucket = bucketOf(0);
      const closeBucket = bucketOf(move);
      const step = reduce ? 1 : 0.055;
      for (let i = 0; i < cols; i++) {
        const pct = -SPAN + ((i + 0.5) / cols) * SPAN * 2;
        const bucket = bucketOf(pct);
        const target = columnTarget(bucket, openBucket, closeBucket, i, sceneIndex);
        levels[i] += (target - levels[i]) * step;
      }

      const radius = pitch * 0.3;
      const font = getComputedStyle(document.body).fontFamily;

      for (let i = 0; i < cols; i++) {
        const pct = -SPAN + ((i + 0.5) / cols) * SPAN * 2;
        const bucket = bucketOf(pct);
        const fillRows = levels[i] * rows;
        const full = Math.floor(fillRows);
        const frac = fillRows - full;
        const color = columnColor(bucket, openBucket, closeBucket);

        for (let row = 0; row < rows; row++) {
          const cx = originX + i * pitch + pitch / 2;
          let cy = originY + gridH - (row + 0.5) * pitch;
          ctx.beginPath();
          if (row < full) {
            ctx.fillStyle = color === "shared" ? (row < rows * 0.62 ? "#c9c3bd" : "#222222") : color;
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fill();
          } else if (row === full && frac > 0.02) {
            cy += (1 - frac) * pitch * 0.85;
            ctx.fillStyle = color === "shared" ? "#222222" : color;
            ctx.globalAlpha = 0.35 + frac * 0.65;
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          } else {
            ctx.fillStyle = "rgba(34, 34, 34, 0.07)";
            ctx.arc(cx, cy, radius * 0.72, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      const xOf = (pct: number) => originX + ((pct + SPAN) / (SPAN * 2)) * gridW;
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(34, 34, 34, 0.35)";
      ctx.beginPath();
      ctx.moveTo(xOf(0), originY);
      ctx.lineTo(xOf(0), plotBottom);
      ctx.stroke();
      const closeX = xOf(move);
      ctx.strokeStyle = "rgba(111, 92, 255, 0.85)";
      ctx.beginPath();
      ctx.moveTo(closeX, originY);
      ctx.lineTo(closeX, plotBottom);
      ctx.stroke();

      const closeLabel = formatMove(move);
      ctx.font = `500 14px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const labelWidth = ctx.measureText(closeLabel).width + 14;
      const labelX = clamp(closeX, originX + labelWidth / 2, originX + gridW - labelWidth / 2);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(labelX - labelWidth / 2, originY + 8, labelWidth, 20, 10);
      ctx.fill();
      ctx.fillStyle = "#222222";
      ctx.fillText(closeLabel, labelX, originY + 18);

      const ticks = width < 640 ? [-2, -1, 0, 1, 2] : [-2, -1, -0.5, 0, 0.5, 1, 2];
      ctx.font = `500 13px ${font}`;
      ctx.fillStyle = "#2a2a2a";
      ctx.textBaseline = "alphabetic";
      for (const tick of ticks) {
        const label = tick === 0 ? "0" : `${tick > 0 ? "+" : "−"}${Math.abs(tick).toFixed(1)}%`;
        ctx.fillText(label, xOf(tick / 100), height - 8);
      }
    };

    const loop = (now: number) => {
      if (!running) return;
      paint(now);
      if (!reduce) frame = requestAnimationFrame(loop);
    };

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (!frame) frame = requestAnimationFrame(loop);
      }
    });
    observer.observe(canvas);
    frame = requestAnimationFrame(loop);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return (
    <section ref={sectionRef} className="relative z-20 bg-white px-5 py-16 sm:px-8 sm:py-24 lg:px-16" aria-label="Entry and exit price across price levels">
      <div className={`${revealClass(shown, "")} mb-4 flex items-end justify-between gap-3`}>
        <p className="text-[12px] font-medium tracking-[0.14em] text-[#2a2a2a] uppercase sm:text-[13px]">Entry</p>
        <div className="text-center">
          <div className="flex items-center justify-center gap-2.5">
            <img ref={logoRef} src="/logos/nvidia-icon.svg" alt="Nvidia" className="h-7 w-7 shrink-0 object-contain sm:h-8 sm:w-8" />
            <p ref={nameRef} className="text-[1.45rem] leading-none font-medium tracking-[-0.03em] text-[#222222] sm:text-[1.85rem]">
              Nvidia
            </p>
          </div>
          <p ref={moveRef} className="mt-1.5 text-[15px] font-medium text-[#5f5a55] sm:text-[16px]">
            Price move +0.00%
          </p>
        </div>
        <p className="text-[12px] font-medium tracking-[0.14em] text-[#2a2a2a] uppercase sm:text-[13px]">Exit</p>
      </div>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Chart of entry and exit price across price columns"
        className={`${revealClass(shown, "delay-150")} block h-[240px] w-full sm:h-[360px] md:h-[400px] lg:h-[440px]`}
      />
      <p className={`${revealClass(shown, "delay-300")} mt-6 max-w-[40rem] text-[16px] font-medium text-[#222222] sm:text-[17px]`}>
        Each column is a price level. The light column is your entry. The black column is where the price moved to. Dots between them are the levels it passed through. At 1000x, a 0.1% move is 100% of your margin, in either direction.
      </p>
    </section>
  );
}
