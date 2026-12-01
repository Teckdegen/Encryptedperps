"use client";

import { useEffect, useRef, useState } from "react";

const POSITIONS = [
  { market: "NVDA", range: "$210–$218", shares: "40", payout: "$40", status: "Open" },
  { market: "AAPL", range: "$248–$255", shares: "25", payout: "$25", status: "Open" },
  { market: "TSLA", range: "$410–$430", shares: "12", payout: "$12", status: "Open" },
];

const ORDERS = [{ market: "MSFT", range: "$415–$422", shares: "18", payout: "$18", status: "Working" }];

const HISTORY = [{ market: "AMZN", range: "$180–$190", shares: "30", payout: "$30", status: "Settled" }];

const BOOKS = {
  Positions: POSITIONS,
  "Open orders": ORDERS,
  History: HISTORY,
} as const;

const MARKETS = [
  { name: "Nvidia", yahoo: "NVDA", chart: "NASDAQ:NVDA" },
  { name: "Apple", yahoo: "AAPL", chart: "NASDAQ:AAPL" },
  { name: "Tesla", yahoo: "TSLA", chart: "NASDAQ:TSLA" },
  { name: "Microsoft", yahoo: "MSFT", chart: "NASDAQ:MSFT" },
  { name: "Amazon", yahoo: "AMZN", chart: "NASDAQ:AMZN" },
];

/** Fixed desktop frame used when the landing preview scales the whole UI. */
export const TERMINAL_PREVIEW_WIDTH = 1320;

type Quote = { symbol: string; price: number; previous: number };

function money(value: number, digits = 2) {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function LiveChart({ symbol }: { symbol: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.innerHTML = "";
    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    widget.style.height = "100%";
    widget.style.width = "100%";
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;
    script.type = "text/javascript";
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol,
      interval: "15",
      timezone: "America/New_York",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "#0c100e",
      gridColor: "rgba(243, 246, 241, 0.06)",
      hide_side_toolbar: true,
      allow_symbol_change: false,
      save_image: false,
      calendar: false,
      support_host: "https://www.tradingview.com",
    });
    node.appendChild(widget);
    node.appendChild(script);
    return () => {
      node.innerHTML = "";
    };
  }, [symbol]);

  return <div ref={ref} className="tradingview-widget-container h-full w-full" />;
}

function RangeRail({
  min,
  max,
  last,
  low,
  high,
  onChange,
}: {
  min: number;
  max: number;
  last: number;
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<"low" | "high" | null>(null);
  const span = Math.max(1, max - min);
  const pct = (value: number) => ((value - min) / span) * 100;

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const which = drag.current;
      const node = rail.current;
      if (!which || !node) return;
      const rect = node.getBoundingClientRect();
      const t = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      const dollar = Math.round(min + t * span);
      if (which === "low") onChange(Math.min(dollar, high - 1), high);
      else onChange(low, Math.max(dollar, low + 1));
    };
    const up = () => {
      drag.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [high, low, max, min, onChange, span]);

  return (
    <div>
      <div className="mb-3 flex items-end justify-between">
        <p className="text-[1.35rem] leading-none font-medium tracking-[-0.03em] text-[#f5f2ee] tabular-nums">{money(low, 0)}</p>
        <p className="text-[12px] text-[#9a948e]">to</p>
        <p className="text-[1.35rem] leading-none font-medium tracking-[-0.03em] text-[#f5f2ee] tabular-nums">{money(high, 0)}</p>
      </div>
      <div ref={rail} className="relative h-10 touch-none">
        <div className="absolute top-1/2 right-0 left-0 h-1.5 -translate-y-1/2 rounded-full bg-white/10" />
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[#e3deda]"
          style={{ left: `${pct(low)}%`, width: `${Math.max(pct(high) - pct(low), 1.5)}%` }}
        />
        <span
          className="absolute top-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 bg-[#f5f2ee]/70"
          style={{ left: `${pct(last)}%` }}
        />
        {(["low", "high"] as const).map((which) => (
          <button
            key={which}
            type="button"
            aria-label={which === "low" ? "Range start" : "Range end"}
            onPointerDown={() => {
              drag.current = which;
            }}
            className="absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-full border-2 border-[#e3deda] bg-white"
            style={{ left: `${pct(which === "low" ? low : high)}%` }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-[#9a948e] tabular-nums">
        <span>{money(min, 0)}</span>
        <span>Last {money(last, 0)}</span>
        <span>{money(max, 0)}</span>
      </div>
    </div>
  );
}

export default function SampleTerminal({
  preview = false,
  hideIntro = false,
}: {
  preview?: boolean;
  hideIntro?: boolean;
}) {
  const [market, setMarket] = useState(MARKETS[0]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [failed, setFailed] = useState(false);
  const [low, setLow] = useState(0);
  const [high, setHigh] = useState(1);
  const [shares, setShares] = useState(10);
  const [menu, setMenu] = useState(false);
  const [tab, setTab] = useState<keyof typeof BOOKS>("Positions");

  useEffect(() => {
    const controller = new AbortController();
    setQuote(null);
    setFailed(false);
    fetch(`/api/quote?symbol=${market.yahoo}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("quote");
        return response.json();
      })
      .then((next: Quote) => {
        const dollar = Math.floor(next.price);
        setQuote(next);
        setLow(dollar);
        setHigh(dollar + 1);
      })
      .catch((error) => {
        if (error.name !== "AbortError") setFailed(true);
      });
    return () => controller.abort();
  }, [market]);

  const dollar = quote ? Math.floor(quote.price) : 0;
  const min = dollar - 8;
  const max = dollar + 8;
  const change = quote ? quote.price - quote.previous : 0;
  const changePct = quote && quote.previous ? (change / quote.previous) * 100 : 0;
  const up = change >= 0;

  return (
    <section
      className={`relative text-center ${
        preview
          ? `pointer-events-none bg-transparent ${hideIntro ? "px-0 pt-0 pb-10" : "px-16 pt-20 pb-24"}`
          : "bg-[#222222] px-5 pt-16 pb-16 sm:px-8 sm:pt-20 sm:pb-24 lg:px-16"
      }`}
      style={preview ? { width: TERMINAL_PREVIEW_WIDTH } : undefined}
      aria-labelledby={hideIntro ? undefined : "terminal-heading"}
      inert={preview}
    >
      {hideIntro ? null : (
        <>
          <h2
            id="terminal-heading"
            className="mx-auto max-w-[14em] text-[clamp(2.2rem,4.8vw,3.8rem)] leading-[1.05] font-light tracking-[-0.035em] text-foreground"
          >
            Familiar Trading Experience
          </h2>
          <p className="mx-auto mt-4 max-w-[34rem] text-[16px] leading-[1.45] font-medium text-mist sm:text-[18px]">
            Encrypted Finance follows perpetual-exchange conventions, so the learning curve stays short. If you already trade on a major
            venue, opening a prediction should feel seamless.
          </p>
        </>
      )}

      <div className={`${hideIntro ? "mt-0" : "mt-10"} overflow-hidden rounded-2xl border border-white/10 bg-[#0c100e] text-[#f5f2ee]`}>
        <header className={`flex items-center gap-4 border-b border-white/10 py-3 ${preview ? "px-5" : "px-4 sm:px-5"}`}>
          <img src="/logo.png" alt="Encrypted Finance" className="h-6 w-6" />
          <nav className={`items-center gap-5 text-[13px] text-[#9a948e] ${preview ? "flex" : "hidden sm:flex"}`} aria-label="Terminal">
            <span className="text-[#f5f2ee]">Trade</span>
            <span>Markets</span>
            <span>Portfolio</span>
          </nav>
          <button type="button" className="ml-auto inline-flex h-9 items-center gap-2 rounded-full border border-white/15 px-3 text-[13px]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#f2efeb]" />
            0x8c4a…a21f
          </button>
        </header>

        <div className={`items-center gap-x-6 gap-y-3 border-b border-white/10 px-5 py-3 ${preview ? "flex flex-nowrap" : "flex flex-wrap"}`}>
          <div className="relative">
            <button
              type="button"
              aria-expanded={menu}
              aria-haspopup="listbox"
              onClick={() => setMenu((open) => !open)}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-white/10 px-3 text-[14px]"
            >
              <span className="font-medium">{market.name}</span>
              <span className="text-[#9a948e]">{market.yahoo}</span>
              <svg viewBox="0 0 12 12" aria-hidden="true" className="h-3 w-3 text-[#9a948e]">
                <path d="M2.2 4.2 6 8l3.8-3.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
              </svg>
            </button>
            {menu ? (
              <ul role="listbox" className="absolute top-12 left-0 z-10 w-52 overflow-hidden rounded-2xl border border-white/10 bg-[#141c18] py-1 shadow-lg">
                {MARKETS.map((item) => (
                  <li key={item.yahoo}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={item.yahoo === market.yahoo}
                      onClick={() => {
                        setMarket(item);
                        setMenu(false);
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-[14px] hover:bg-white/5"
                    >
                      {item.name}
                      <span className="text-[#9a948e]">{item.yahoo}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <p className="text-[20px] leading-none font-medium tabular-nums">
            {quote ? money(quote.price) : failed ? "Price unavailable" : "Loading"}
          </p>
          {quote ? (
            <p className={`text-[13px] tabular-nums ${up ? "text-[#f2efeb]" : "text-[#ff8b8b]"}`}>
              {up ? "+" : "−"}
              {Math.abs(changePct).toFixed(2)}%
            </p>
          ) : null}
          <p className={`text-[13px] text-[#9a948e] ${preview ? "ml-auto" : "sm:ml-auto"}`}>
            Range {quote ? `${money(low, 0)} – ${money(high, 0)}` : "—"}
          </p>
        </div>

        <div className={preview ? "grid grid-cols-[minmax(0,1fr)_320px]" : "grid lg:grid-cols-[minmax(0,1fr)_320px]"}>
          <div className={preview ? "h-[520px] border-r border-white/10" : "h-[420px] border-b border-white/10 lg:h-[520px] lg:border-r lg:border-b-0"}>
            <LiveChart symbol={market.chart} />
          </div>

          <form className="flex flex-col gap-6 px-4 py-5" onSubmit={(event) => event.preventDefault()}>
            <div>
              <p className="text-[12px] tracking-[0.14em] text-[#9a948e] uppercase">Range</p>
              <p className="mt-2 text-[15px]">Whole dollars for Friday’s close.</p>
            </div>
            {quote ? (
              <RangeRail
                min={min}
                max={max}
                last={dollar}
                low={low}
                high={high}
                onChange={(nextLow, nextHigh) => {
                  setLow(Math.max(min, nextLow));
                  setHigh(Math.min(max, nextHigh));
                }}
              />
            ) : (
              <p className="text-[14px] text-[#9a948e]">{failed ? "The price feed did not load." : "Waiting for the last price."}</p>
            )}
            <div>
              <p className="text-[12px] text-[#9a948e]">Shares</p>
              <div className="mt-2 flex items-center rounded-full border border-white/15">
                <button type="button" className="h-11 w-11 rounded-full text-[18px]" onClick={() => setShares((value) => Math.max(1, value - 1))} aria-label="Fewer shares">
                  −
                </button>
                <input
                  value={shares}
                  onChange={(event) => {
                    const next = Number(event.target.value.replace(/[^\d]/g, ""));
                    if (Number.isFinite(next)) setShares(Math.min(1000, Math.max(1, next || 1)));
                  }}
                  inputMode="numeric"
                  className="h-11 w-full bg-transparent text-center text-[16px] tabular-nums outline-none"
                  aria-label="Shares"
                />
                <button type="button" className="h-11 w-11 rounded-full text-[18px]" onClick={() => setShares((value) => Math.min(1000, value + 1))} aria-label="More shares">
                  +
                </button>
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <p className="text-[13px] text-[#9a948e]">Pays if the close lands inside</p>
              <p className="text-[20px] font-medium tabular-nums">{money(shares, 0)}</p>
            </div>
            <button type="submit" disabled={!quote} className="h-12 rounded-full bg-[#e3deda] text-[#222222] disabled:opacity-40">
              Open Prediction
            </button>
          </form>
        </div>

        <div className="border-t border-white/10">
          <div className="flex gap-1 px-3 pt-2">
            {(Object.keys(BOOKS) as (keyof typeof BOOKS)[]).map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setTab(name)}
                className={`rounded-full px-3 py-1.5 text-[13px] ${tab === name ? "bg-white/10 text-[#f5f2ee]" : "text-[#9a948e]"}`}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="text-[#9a948e]">
                <tr>
                  <th className="px-4 py-2 font-normal">Market</th>
                  <th className="px-4 py-2 font-normal">Range</th>
                  <th className="px-4 py-2 font-normal">Shares</th>
                  <th className="px-4 py-2 font-normal">Payout if it hits</th>
                  <th className="px-4 py-2 font-normal">Status</th>
                </tr>
              </thead>
              <tbody>
                {BOOKS[tab].map((row) => (
                  <tr key={`${row.market}-${row.range}`} className="border-t border-white/10">
                    <td className="px-4 py-3">{row.market}</td>
                    <td className="px-4 py-3 tabular-nums">{row.range}</td>
                    <td className="px-4 py-3 tabular-nums">{row.shares}</td>
                    <td className="px-4 py-3 tabular-nums">{row.payout}</td>
                    <td className="px-4 py-3 text-[#c4b8ff]">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
