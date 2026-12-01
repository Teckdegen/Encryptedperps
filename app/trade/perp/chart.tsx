"use client";

import {
  AreaSeries,
  CandlestickSeries,
  LineSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { fetchCandles, pxDecimals, subscribeCandle, type Candle, type Interval, type PerpMarket } from "../../../lib/hl";
import { T } from "./theme";

const INTERVALS: Interval[] = ["1m", "5m", "15m", "30m", "1h", "4h", "1d", "1w"];
type Style = "candle" | "line" | "area";

const toBar = (c: Candle) => ({
  time: Math.floor(c.time / 1000) as UTCTimestamp,
  open: c.open,
  high: c.high,
  low: c.low,
  close: c.close,
});
const toPoint = (c: Candle) => ({ time: Math.floor(c.time / 1000) as UTCTimestamp, value: c.close });
const toVol = (c: Candle) => ({
  time: Math.floor(c.time / 1000) as UTCTimestamp,
  value: c.volume,
  color: c.close >= c.open ? "rgba(62,207,142,0.35)" : "rgba(240,97,109,0.35)",
});

export default function PerpChart({ market, szDecimals }: { market: PerpMarket; szDecimals: number }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const candles = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volume = useRef<ISeriesApi<"Histogram"> | null>(null);
  const line = useRef<ISeriesApi<"Line"> | null>(null);
  const area = useRef<ISeriesApi<"Area"> | null>(null);
  const [style, setStyle] = useState<Style>("candle");
  const [interval, setInterval] = useState<Interval>("15m");
  const [ohlc, setOhlc] = useState<Candle | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  // chart instance
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const c = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: T.mist,
        fontFamily: "inherit",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: { vertLines: { color: "rgba(245,242,238,0.04)" }, horzLines: { color: "rgba(245,242,238,0.04)" } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(245,242,238,0.25)", labelBackgroundColor: T.raised },
        horzLine: { color: "rgba(245,242,238,0.25)", labelBackgroundColor: T.raised },
      },
      rightPriceScale: { borderColor: T.line, scaleMargins: { top: 0.08, bottom: 0.22 } },
      timeScale: { borderColor: T.line, timeVisible: true, secondsVisible: false, rightOffset: 6 },
    });
    candles.current = c.addSeries(CandlestickSeries, {
      upColor: T.long,
      downColor: T.short,
      wickUpColor: T.long,
      wickDownColor: T.short,
      borderVisible: false,
      priceLineColor: T.paper,
    });
    line.current = c.addSeries(LineSeries, { color: T.long, lineWidth: 2, visible: false, priceLineColor: T.paper });
    area.current = c.addSeries(AreaSeries, {
      lineColor: T.long,
      topColor: "rgba(62,207,142,0.28)",
      bottomColor: "rgba(62,207,142,0.02)",
      lineWidth: 2,
      visible: false,
      priceLineColor: T.paper,
    });
    volume.current = c.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    c.priceScale("vol").applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    chart.current = c;
    return () => {
      c.remove();
      chart.current = null;
      candles.current = null;
      volume.current = null;
      line.current = null;
      area.current = null;
    };
  }, []);

  useEffect(() => {
    candles.current?.applyOptions({ visible: style === "candle" });
    line.current?.applyOptions({ visible: style === "line" });
    area.current?.applyOptions({ visible: style === "area" });
  }, [style]);

  // data: snapshot + live candle
  useEffect(() => {
    const ctrl = new AbortController();
    let last: Candle | null = null;
    setStatus("loading");
    setOhlc(null);
    candles.current?.setData([]);
    volume.current?.setData([]);
    line.current?.setData([]);
    area.current?.setData([]);

    fetchCandles(market.coin, interval, ctrl.signal)
      .then((rows) => {
        if (ctrl.signal.aborted || !candles.current || !volume.current) return;
        if (rows.length === 0) {
          setStatus("error");
          return;
        }
        const d = pxDecimals(rows[rows.length - 1].close, szDecimals);
        const priceFormat = { type: "price" as const, precision: d, minMove: 1 / 10 ** d };
        candles.current.applyOptions({ priceFormat });
        line.current?.applyOptions({ priceFormat });
        area.current?.applyOptions({ priceFormat });
        candles.current.setData(rows.map(toBar));
        line.current?.setData(rows.map(toPoint));
        area.current?.setData(rows.map(toPoint));
        volume.current.setData(rows.map(toVol));
        chart.current?.timeScale().scrollToRealTime();
        last = rows[rows.length - 1];
        setOhlc(last);
        setStatus("ready");
      })
      .catch(() => !ctrl.signal.aborted && setStatus("error"));

    const off = subscribeCandle(market.coin, interval, (c) => {
      if (!candles.current || !volume.current) return;
      if (last && c.time < last.time) return;
      candles.current.update(toBar(c));
      volume.current.update(toVol(c));
      line.current?.update(toPoint(c));
      area.current?.update(toPoint(c));
      last = c;
      setOhlc(c);
    });
    return () => {
      ctrl.abort();
      off();
    };
  }, [market.coin, interval, szDecimals]);

  // crosshair legend
  useEffect(() => {
    const c = chart.current;
    if (!c) return;
    const onMove = (p: Parameters<Parameters<IChartApi["subscribeCrosshairMove"]>[0]>[0]) => {
      const bar = candles.current && p.seriesData.get(candles.current);
      if (!p.time) return;
      const vol = volume.current && p.seriesData.get(volume.current);
      if (bar && "open" in bar) {
        setOhlc({
          time: Number(bar.time) * 1000,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
          volume: vol && "value" in vol ? vol.value : 0,
        });
      }
    };
    c.subscribeCrosshairMove(onMove);
    return () => c.unsubscribeCrosshairMove(onMove);
  }, []);

  const change = ohlc ? ohlc.close - ohlc.open : 0;
  const pct = ohlc && ohlc.open ? (change / ohlc.open) * 100 : 0;
  const d = ohlc ? pxDecimals(ohlc.close, szDecimals) : 2;
  const f = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const tone = change >= 0 ? "text-[var(--long)]" : "text-[var(--short)]";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 px-3 pt-3 pb-2">
        <div className="flex items-center gap-0.5 overflow-x-auto rounded-xl border border-[var(--line)] p-1 [scrollbar-width:none]">
          {INTERVALS.map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => setInterval(i)}
              className={`h-8 shrink-0 rounded-lg px-3 text-[13px] transition-colors ${
                i === interval ? "bg-[var(--raised)] text-[var(--paper)]" : "text-[var(--mist)] hover:text-[var(--paper)]"
              }`}
            >
              {i === "1d" ? "1D" : i === "1w" ? "1W" : i}
            </button>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-[var(--line)] p-1">
          {(["candle", "line", "area"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setStyle(k)}
              aria-label={`${k} chart`}
              title={`${k[0].toUpperCase()}${k.slice(1)} chart`}
              className={`grid h-8 w-9 place-items-center rounded-lg transition-colors ${
                style === k ? "bg-[var(--raised)] text-[var(--paper)]" : "text-[var(--mist)] hover:text-[var(--paper)]"
              }`}
            >
              <StyleIcon kind={k} />
            </button>
          ))}
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        <div className="pointer-events-none absolute top-2 left-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] tabular-nums">
          <span className="text-[var(--paper)]">
            {market.id}-USD · {interval}
          </span>
          {ohlc ? (
            <>
              <span className="text-[var(--mist)]">
                O <span className={tone}>{f(ohlc.open)}</span>
              </span>
              <span className="text-[var(--mist)]">
                H <span className={tone}>{f(ohlc.high)}</span>
              </span>
              <span className="text-[var(--mist)]">
                L <span className={tone}>{f(ohlc.low)}</span>
              </span>
              <span className="text-[var(--mist)]">
                C <span className={tone}>{f(ohlc.close)}</span>
              </span>
              <span className={tone}>
                {change >= 0 ? "+" : ""}
                {f(change)} ({pct >= 0 ? "+" : ""}
                {pct.toFixed(2)}%)
              </span>
            </>
          ) : null}
        </div>
        <div ref={box} className="absolute inset-0" />
        {status !== "ready" ? (
          <div className="absolute inset-0 grid place-items-center text-[13px] text-[var(--mist)]">
            {status === "loading" ? "Loading chart…" : "Chart data did not load. Pick another interval."}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function StyleIcon({ kind }: { kind: Style }) {
  if (kind === "candle")
    return (
      <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M5 2v12M11 2v12" />
        <rect x="3.3" y="4.5" width="3.4" height="6" rx="0.6" fill="currentColor" />
        <rect x="9.3" y="6" width="3.4" height="5" rx="0.6" />
      </svg>
    );
  if (kind === "line")
    return (
      <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M1.5 11.5 5.5 7l3 2.5 6-6" />
      </svg>
    );
  return (
    <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden>
      <path d="M1.5 13.5V11L5.5 6.5l3 2.5 6-6v10.5z" fill="currentColor" />
    </svg>
  );
}
