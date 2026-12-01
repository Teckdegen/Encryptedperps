"use client";

import {
  BarSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type CandlestickData,
  type HistogramData,
  type LineData,
  type SeriesType,
  type Time,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CandleInterval } from "../api/candles/route";

type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

type ChartType = "candle" | "bar" | "line";
type ViewMode = "chart" | "depth";
type ToolId =
  | "cursor"
  | "trend"
  | "hline"
  | "fib"
  | "brush"
  | "text"
  | "measure"
  | "zoomIn"
  | "zoomOut"
  | "magnet";

type Drawing =
  | { id: string; kind: "trend"; t1: number; p1: number; t2: number; p2: number }
  | { id: string; kind: "hline"; price: number }
  | { id: string; kind: "fib"; t1: number; p1: number; t2: number; p2: number }
  | { id: string; kind: "brush"; points: { t: number; p: number }[] }
  | { id: string; kind: "text"; t: number; p: number; text: string }
  | { id: string; kind: "measure"; t1: number; p1: number; t2: number; p2: number };

const INTERVALS: CandleInterval[] = ["1m", "5m", "15m", "1h", "1d"];

function fmt(value: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function sma(candles: Candle[], length: number): LineData<Time>[] {
  const out: LineData<Time>[] = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= length) sum -= candles[i - length].close;
    if (i >= length - 1) {
      out.push({ time: candles[i].time as Time, value: sum / length });
    }
  }
  return out;
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function ToolBtn({
  active,
  title,
  onClick,
  children,
}: {
  active?: boolean;
  title: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
        active ? "bg-white/15 text-white" : "text-[#8b8b8b] hover:bg-white/8 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

function Icons() {
  return null;
}
Icons.Crosshair = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <path d="M8 1v14M1 8h14" />
  </svg>
);
Icons.Trend = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <path d="M2 12 14 4" />
    <circle cx="2" cy="12" r="1.4" fill="currentColor" />
    <circle cx="14" cy="4" r="1.4" fill="currentColor" />
  </svg>
);
Icons.HLine = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <path d="M2 4h12M2 8h12M2 12h12" />
    <circle cx="5" cy="4" r="1.2" fill="currentColor" />
    <circle cx="9" cy="8" r="1.2" fill="currentColor" />
    <circle cx="6" cy="12" r="1.2" fill="currentColor" />
  </svg>
);
Icons.Poly = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <path d="M3 12 7 4l4 5 2-3" />
    <circle cx="3" cy="12" r="1.2" fill="currentColor" />
    <circle cx="7" cy="4" r="1.2" fill="currentColor" />
    <circle cx="11" cy="9" r="1.2" fill="currentColor" />
  </svg>
);
Icons.Brush = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
    <path d="M13.2 1.6a1.6 1.6 0 0 1 0 2.3L7 10.1 5 11l.9-2 6-6.2a1.6 1.6 0 0 1 2.3 0ZM3.5 12.2c.7 0 1.3.3 1.7.8H2a2 2 0 0 0 1.5.8c1.6 0 2.5-.9 2.5-2.2 0-.8-.5-1.4-1.3-1.4-.7 0-1.2.4-1.2 1Z" />
  </svg>
);
Icons.Text = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
    <path d="M3 3h10v2H9.5v8h-3V5H3V3Z" />
  </svg>
);
Icons.Ruler = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <path d="M2.5 11.5 11.5 2.5l2 2-9 9-2-2Z" />
    <path d="M5 9.5 6 8.5M7 7.5 8 6.5M9 5.5 10 4.5" />
  </svg>
);
Icons.ZoomIn = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5 14 14M5 7h4M7 5v4" />
  </svg>
);
Icons.ZoomOut = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5 14 14M5 7h4" />
  </svg>
);
Icons.Magnet = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <path d="M4 2v5a4 4 0 0 0 8 0V2M4 2h2.2v5a1.8 1.8 0 1 0 3.6 0V2H12" />
  </svg>
);
Icons.Candle = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
    <path d="M4 2h1.5v12H4V2Zm6.5 1H12v10h-1.5V3ZM3 5h3.5v6H3V5Zm6.5 2H13v4H9.5V7Z" />
  </svg>
);
Icons.Bars = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <path d="M3 3v10M8 5v8M13 2v11M3 6h2.5M8 9h2.5M13 5h2" />
  </svg>
);
Icons.Line = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <path d="M2 11 6 7l3 2 5-6" />
  </svg>
);
Icons.Fx = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
    <path d="M3 3h4.2v1.6H5.4v2.2H6.8v1.5H5.4V13H3.6V8.3H2.2V6.8h1.4V4.6H2.2V3H3Zm7.2 0 .9 2.6.9-2.6h1.8L11.6 13h-1.7l-.9-3.2L8 13H6.3l2.2-10h1.7Z" />
  </svg>
);

export default function LiveChart({
  candles,
  mark,
  symbol,
  interval,
  onIntervalChange,
}: {
  candles: Candle[];
  mark: number | null;
  symbol: string;
  interval: CandleInterval;
  onIntervalChange: (interval: CandleInterval) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const volumeRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const sma20Ref = useRef<ISeriesApi<"Line"> | null>(null);
  const sma50Ref = useRef<ISeriesApi<"Line"> | null>(null);
  const markLineRef = useRef<IPriceLine | null>(null);
  const draftRef = useRef<{ tool: ToolId; t?: number; p?: number; points?: { t: number; p: number }[] } | null>(
    null,
  );
  const brushActive = useRef(false);
  const chartTypeReady = useRef(false);
  const fittedKeyRef = useRef("");
  /** Bumps when the chart instance is (re)created so data effects re-run after Strict Mode remounts. */
  const [chartEpoch, setChartEpoch] = useState(0);

  const [ohlc, setOhlc] = useState<Candle | null>(null);
  const [chartType, setChartType] = useState<ChartType>("candle");
  const [view, setView] = useState<ViewMode>("chart");
  const [tool, setTool] = useState<ToolId>("cursor");
  const [magnet, setMagnet] = useState(false);
  const [showIndicators, setShowIndicators] = useState(false);
  const [sma20, setSma20] = useState(false);
  const [sma50, setSma50] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [layoutTick, setLayoutTick] = useState(0);
  const [hoverDraft, setHoverDraft] = useState<{ t: number; p: number } | null>(null);

  const last = ohlc ?? (candles.length ? candles[candles.length - 1] : null);
  const delta = last ? last.close - last.open : 0;
  const deltaPct = last && last.open ? (delta / last.open) * 100 : 0;
  const up = delta >= 0;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const chart = createChart(host, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "#141414" },
        textColor: "#8b8b8b",
        fontFamily: "var(--font-display), sans-serif",
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)" },
        horzLines: { color: "rgba(255,255,255,0.04)" },
      },
      rightPriceScale: {
        borderColor: "rgba(255,255,255,0.08)",
        scaleMargins: { top: 0.08, bottom: 0.18 },
      },
      timeScale: {
        borderColor: "rgba(255,255,255,0.08)",
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(255,255,255,0.28)", labelBackgroundColor: "#2a2a2a" },
        horzLine: { color: "rgba(255,255,255,0.28)", labelBackgroundColor: "#2a2a2a" },
      },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#30d158",
      downColor: "#ff6b6b",
      borderUpColor: "#30d158",
      borderDownColor: "#ff6b6b",
      wickUpColor: "#30d158",
      wickDownColor: "#ff6b6b",
    });

    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
      color: "rgba(255,255,255,0.22)",
    });
    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    const s20 = chart.addSeries(LineSeries, {
      color: "#7dd3fc",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      visible: false,
    });
    const s50 = chart.addSeries(LineSeries, {
      color: "#fbbf24",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      visible: false,
    });

    chart.subscribeCrosshairMove((param) => {
      const active = seriesRef.current;
      if (!active) {
        setOhlc(null);
        return;
      }
      const data = param.seriesData.get(active) as CandlestickData<Time> | LineData<Time> | undefined;
      if (!data) {
        setOhlc(null);
        return;
      }
      if ("open" in data && data.open != null) {
        setOhlc({
          time: Number(data.time),
          open: data.open,
          high: data.high,
          low: data.low,
          close: data.close,
        });
        return;
      }
      if ("value" in data && data.value != null) {
        const v = data.value;
        setOhlc({ time: Number(data.time), open: v, high: v, low: v, close: v });
      }
    });

    const onRange = () => setLayoutTick((n) => n + 1);
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange);

    // Flex layouts often report 0×0 on the first paint; autoSize alone can leave a blank pane.
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        chart.resize(width, height);
      }
    });
    ro.observe(host);

    chartRef.current = chart;
    seriesRef.current = series;
    volumeRef.current = volume;
    sma20Ref.current = s20;
    sma50Ref.current = s50;
    chartTypeReady.current = false;
    fittedKeyRef.current = "";
    setChartEpoch((n) => n + 1);

    return () => {
      ro.disconnect();
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRange);
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      volumeRef.current = null;
      sma20Ref.current = null;
      sma50Ref.current = null;
      markLineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !seriesRef.current || chartEpoch === 0) return;
    if (!chartTypeReady.current) {
      chartTypeReady.current = true;
      return;
    }
    chart.removeSeries(seriesRef.current);

    if (chartType === "candle") {
      seriesRef.current = chart.addSeries(CandlestickSeries, {
        upColor: "#30d158",
        downColor: "#ff6b6b",
        borderUpColor: "#30d158",
        borderDownColor: "#ff6b6b",
        wickUpColor: "#30d158",
        wickDownColor: "#ff6b6b",
      });
    } else if (chartType === "bar") {
      seriesRef.current = chart.addSeries(BarSeries, {
        upColor: "#30d158",
        downColor: "#ff6b6b",
      });
    } else {
      seriesRef.current = chart.addSeries(LineSeries, {
        color: "#ffffff",
        lineWidth: 2,
        crosshairMarkerVisible: true,
      });
    }
    fittedKeyRef.current = "";
  }, [chartType, chartEpoch]);

  const seriesCandles = useMemo(() => {
    // lightweight-charts requires ascending unique UTCTimestamps.
    const sorted = [...candles].sort((a, b) => a.time - b.time);
    const out: Candle[] = [];
    for (const c of sorted) {
      if (!Number.isFinite(c.time) || !Number.isFinite(c.close)) continue;
      const prev = out[out.length - 1];
      if (prev && prev.time === c.time) {
        out[out.length - 1] = c;
        continue;
      }
      out.push(c);
    }
    return out;
  }, [candles]);

  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    const volume = volumeRef.current;
    const s20 = sma20Ref.current;
    const s50 = sma50Ref.current;
    if (!series || !chart || chartEpoch === 0) return;

    try {
      if (chartType === "line") {
        const data: LineData<Time>[] = seriesCandles.map((c) => ({
          time: c.time as Time,
          value: c.close,
        }));
        (series as ISeriesApi<"Line">).setData(data);
      } else {
        const data: CandlestickData<Time>[] = seriesCandles.map((c) => ({
          time: c.time as Time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }));
        (series as ISeriesApi<"Candlestick"> | ISeriesApi<"Bar">).setData(data);
      }

      if (volume) {
        const volData: HistogramData<Time>[] = seriesCandles.map((c) => ({
          time: c.time as Time,
          value: c.volume ?? 0,
          color: c.close >= c.open ? "rgba(48,209,88,0.35)" : "rgba(255,107,107,0.35)",
        }));
        volume.setData(volData);
        volume.applyOptions({ visible: showVolume });
      }

      s20?.setData(sma(seriesCandles, 20));
      s20?.applyOptions({ visible: sma20 });
      s50?.setData(sma(seriesCandles, 50));
      s50?.applyOptions({ visible: sma50 });

      // Fit once per interval/chart type — not on every 20s candle poll.
      const fitKey = `${interval}:${chartType}:${chartEpoch}`;
      if (seriesCandles.length > 0 && fittedKeyRef.current !== fitKey) {
        chart.timeScale().fitContent();
        fittedKeyRef.current = fitKey;
      }
      setOhlc(seriesCandles.length ? seriesCandles[seriesCandles.length - 1] : null);
      setLayoutTick((n) => n + 1);
    } catch (err) {
      console.error("chart setData failed", err);
    }
  }, [seriesCandles, chartType, showVolume, sma20, sma50, interval, chartEpoch]);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series || mark == null || !Number.isFinite(mark)) return;
    if (markLineRef.current) {
      try {
        series.removePriceLine(markLineRef.current);
      } catch {
        /* series may have been replaced */
      }
      markLineRef.current = null;
    }
    markLineRef.current = series.createPriceLine({
      price: mark,
      color: "#ffffff",
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: "Mark",
    });
    return () => {
      if (markLineRef.current && seriesRef.current) {
        try {
          seriesRef.current.removePriceLine(markLineRef.current);
        } catch {
          /* noop */
        }
        markLineRef.current = null;
      }
    };
  }, [mark, candles, chartType]);

  useEffect(() => {
    chartRef.current?.applyOptions({
      crosshair: { mode: magnet ? CrosshairMode.Magnet : CrosshairMode.Normal },
    });
  }, [magnet]);

  const project = (t: number, p: number) => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return null;
    const x = chart.timeScale().timeToCoordinate(t as Time);
    const y = series.priceToCoordinate(p);
    if (x == null || y == null) return null;
    return { x, y };
  };

  const overlayShapes = useMemo(() => {
    void layoutTick;
    const nodes: ReactNode[] = [];

    for (const d of drawings) {
      if (d.kind === "hline") {
        const y = seriesRef.current?.priceToCoordinate(d.price);
        if (y == null) continue;
        nodes.push(
          <line key={d.id} x1="0" x2="100%" y1={y} y2={y} stroke="#a78bfa" strokeWidth="1" strokeDasharray="4 3" />,
        );
        continue;
      }
      if (d.kind === "text") {
        const pt = project(d.t, d.p);
        if (!pt) continue;
        nodes.push(
          <text key={d.id} x={pt.x} y={pt.y} fill="#fff" fontSize="12" style={{ fontFamily: "inherit" }}>
            {d.text}
          </text>,
        );
        continue;
      }
      if (d.kind === "brush") {
        const pts = d.points.map((p) => project(p.t, p.p)).filter(Boolean) as { x: number; y: number }[];
        if (pts.length < 2) continue;
        nodes.push(
          <polyline
            key={d.id}
            fill="none"
            stroke="#f5f5f5"
            strokeWidth="1.5"
            points={pts.map((p) => `${p.x},${p.y}`).join(" ")}
          />,
        );
        continue;
      }
      if (d.kind === "fib") {
        const a = project(d.t1, d.p1);
        const b = project(d.t2, d.p2);
        if (!a || !b) continue;
        const levels = [0, 0.382, 0.5, 0.618, 1];
        for (const level of levels) {
          const p = d.p1 + (d.p2 - d.p1) * level;
          const y = seriesRef.current?.priceToCoordinate(p);
          if (y == null) continue;
          nodes.push(
            <g key={`${d.id}-${level}`}>
              <line x1={Math.min(a.x, b.x)} x2={Math.max(a.x, b.x)} y1={y} y2={y} stroke="#c4b5fd" strokeWidth="1" />
              <text x={Math.min(a.x, b.x) + 4} y={y - 3} fill="#c4b5fd" fontSize="10">
                {level.toFixed(3)}
              </text>
            </g>,
          );
        }
        continue;
      }
      const a = project(d.t1, d.p1);
      const b = project(d.t2, d.p2);
      if (!a || !b) continue;
      nodes.push(
        <g key={d.id}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fff" strokeWidth="1.25" />
          {d.kind === "measure" ? (
            <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 6} fill="#30d158" fontSize="11" textAnchor="middle">
              {fmt(Math.abs(d.p2 - d.p1))} ({(((d.p2 - d.p1) / d.p1) * 100).toFixed(2)}%)
            </text>
          ) : null}
        </g>,
      );
    }

    const draft = draftRef.current;
    if (draft?.t != null && draft.p != null && hoverDraft) {
      const a = project(draft.t, draft.p);
      const b = project(hoverDraft.t, hoverDraft.p);
      if (a && b) {
        nodes.push(
          <line
            key="draft"
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke="rgba(255,255,255,0.7)"
            strokeWidth="1"
            strokeDasharray="4 3"
          />,
        );
      }
    }

    return nodes;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- layoutTick forces reproject on pan/zoom
  }, [drawings, hoverDraft, layoutTick]);

  const onTool = (next: ToolId) => {
    if (next === "magnet") {
      setMagnet((v) => !v);
      return;
    }
    if (next === "zoomIn") {
      chartRef.current?.timeScale().applyOptions({ barSpacing: Math.min(40, (chartRef.current.timeScale().options().barSpacing ?? 6) * 1.25) });
      return;
    }
    if (next === "zoomOut") {
      chartRef.current?.timeScale().applyOptions({ barSpacing: Math.max(2, (chartRef.current.timeScale().options().barSpacing ?? 6) / 1.25) });
      return;
    }
    draftRef.current = null;
    setHoverDraft(null);
    setTool(next);
  };

  const pointFromClient = (clientX: number, clientY: number) => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    const host = hostRef.current;
    if (!chart || !series || !host) return null;
    const rect = host.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const time = chart.timeScale().coordinateToTime(x);
    const price = series.coordinateToPrice(y);
    if (time == null || price == null) return null;
    return { t: Number(time), p: Number(price) };
  };

  const placeToolPoint = (point: { t: number; p: number }) => {
    if (tool === "hline") {
      setDrawings((prev) => [...prev, { id: uid(), kind: "hline", price: point.p }]);
      setTool("cursor");
      return;
    }
    if (tool === "text") {
      const text = window.prompt("Annotation");
      if (text?.trim()) {
        setDrawings((prev) => [
          ...prev,
          { id: uid(), kind: "text", t: point.t, p: point.p, text: text.trim() },
        ]);
      }
      setTool("cursor");
      return;
    }
    if (tool === "trend" || tool === "fib" || tool === "measure") {
      const draft = draftRef.current;
      if (!draft || draft.tool !== tool || draft.t == null || draft.p == null) {
        draftRef.current = { tool, t: point.t, p: point.p };
        setHoverDraft(point);
        return;
      }
      const kind = tool === "trend" ? "trend" : tool === "fib" ? "fib" : "measure";
      setDrawings((prev) => [
        ...prev,
        {
          id: uid(),
          kind,
          t1: draft.t,
          p1: draft.p,
          t2: point.t,
          p2: point.p,
        } as Drawing,
      ]);
      draftRef.current = null;
      setHoverDraft(null);
      setTool("cursor");
    }
  };

  const onOverlayPointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const drawing =
      tool === "brush" ||
      tool === "trend" ||
      tool === "fib" ||
      tool === "measure" ||
      tool === "hline" ||
      tool === "text";
    if (!drawing) return;

    const point = pointFromClient(event.clientX, event.clientY);
    if (!point) return;

    if (tool === "brush") {
      if (event.type === "pointerdown") {
        brushActive.current = true;
        draftRef.current = { tool: "brush", points: [point] };
        (event.target as Element).setPointerCapture(event.pointerId);
        return;
      }
      if (event.type === "pointermove" && brushActive.current && draftRef.current?.points) {
        draftRef.current.points.push(point);
        setLayoutTick((n) => n + 1);
        return;
      }
      if (event.type === "pointerup" && brushActive.current) {
        brushActive.current = false;
        const points = draftRef.current?.points ?? [];
        if (points.length > 1) {
          setDrawings((prev) => [...prev, { id: uid(), kind: "brush", points }]);
        }
        draftRef.current = null;
        setTool("cursor");
      }
      return;
    }

    if (event.type === "pointermove") {
      if (draftRef.current && (tool === "trend" || tool === "fib" || tool === "measure")) {
        setHoverDraft(point);
      }
      return;
    }

    if (event.type === "pointerdown") {
      placeToolPoint(point);
    }
  };

  const volumeLabel = useMemo(() => {
    if (!showVolume || !candles.length) return null;
    const lastVol = candles[candles.length - 1]?.volume ?? 0;
    return lastVol.toLocaleString("en-US", { maximumFractionDigits: 0 });
  }, [candles, showVolume]);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <div className="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto border-b border-white/[0.08] px-2 py-1.5">
        <div className="flex shrink-0 items-center gap-0.5 rounded-md bg-white/[0.04] p-0.5">
          {INTERVALS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onIntervalChange(item)}
              className={`h-7 min-w-7 rounded-md px-1.5 text-[11px] sm:min-w-8 sm:px-2 sm:text-[12px] ${
                interval === item ? "bg-white/12 text-white" : "text-[#8b8b8b] hover:text-white"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="mx-0.5 hidden h-5 w-px shrink-0 bg-white/10 sm:block" />

        <div className="hidden shrink-0 items-center gap-0.5 rounded-md bg-white/[0.04] p-0.5 sm:flex">
          {(
            [
              ["candle", Icons.Candle],
              ["bar", Icons.Bars],
              ["line", Icons.Line],
            ] as const
          ).map(([type, Icon]) => (
            <ToolBtn
              key={type}
              title={type}
              active={chartType === type}
              onClick={() => {
                setChartType(type);
                setView("chart");
              }}
            >
              <Icon />
            </ToolBtn>
          ))}
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setShowIndicators((v) => !v)}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] sm:gap-1.5 sm:px-2.5 sm:text-[12px] ${
              showIndicators || sma20 || sma50 ? "bg-white/12 text-white" : "text-[#8b8b8b] hover:text-white"
            }`}
          >
            <Icons.Fx />
            <span className="hidden sm:inline">Indicators</span>
            <span className="sm:hidden">Fx</span>
          </button>
          {showIndicators ? (
            <div className="absolute top-[calc(100%+6px)] left-0 z-30 w-44 rounded-md border border-white/10 bg-[#1a1a1a] p-2 shadow-xl">
              {(
                [
                  ["SMA 20", sma20, setSma20],
                  ["SMA 50", sma50, setSma50],
                  ["Volume", showVolume, setShowVolume],
                ] as const
              ).map(([label, on, set]) => (
                <label
                  key={label}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded px-2 py-1.5 text-[12px] text-[#cfcfcf] hover:bg-white/5"
                >
                  {label}
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) => set(e.target.checked)}
                    className="accent-white"
                  />
                </label>
              ))}
              <button
                type="button"
                className="mt-1 w-full rounded px-2 py-1.5 text-left text-[12px] text-[#8b8b8b] hover:bg-white/5 hover:text-white"
                onClick={() => {
                  setDrawings([]);
                  draftRef.current = null;
                  setHoverDraft(null);
                }}
              >
                Clear drawings
              </button>
            </div>
          ) : null}
        </div>

        <div className="ml-auto hidden shrink-0 items-center rounded-md bg-white/[0.04] p-0.5 sm:flex">
          <button
            type="button"
            onClick={() => setView("chart")}
            className={`h-7 rounded-md px-3 text-[12px] ${view === "chart" ? "bg-white/12 text-white" : "text-[#8b8b8b]"}`}
          >
            Chart
          </button>
          <button
            type="button"
            onClick={() => setView("depth")}
            className={`h-7 rounded-md px-3 text-[12px] ${view === "depth" ? "bg-white/12 text-white" : "text-[#8b8b8b]"}`}
          >
            Depth
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <aside className="hidden w-9 shrink-0 flex-col items-center gap-0.5 border-r border-white/[0.08] py-1.5 md:flex">
          {(
            [
              ["cursor", "Crosshair", Icons.Crosshair],
              ["trend", "Trend line", Icons.Trend],
              ["hline", "Horizontal lines", Icons.HLine],
              ["fib", "Fib retracement", Icons.Poly],
              ["brush", "Brush", Icons.Brush],
              ["text", "Text", Icons.Text],
              ["measure", "Measure", Icons.Ruler],
              ["zoomIn", "Zoom in", Icons.ZoomIn],
              ["zoomOut", "Zoom out", Icons.ZoomOut],
              ["magnet", "Magnet", Icons.Magnet],
            ] as const
          ).map(([id, title, Icon]) => (
            <ToolBtn
              key={id}
              title={title}
              active={id === "magnet" ? magnet : tool === id}
              onClick={() => onTool(id)}
            >
              <Icon />
            </ToolBtn>
          ))}
        </aside>

        <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          {view === "depth" ? (
            <div className="flex h-full items-center justify-center px-6 text-center text-[13px] text-[#8b8b8b]">
              Depth is for order books. Encrypted Finance Friday-close markets quote ranges, not a live book.
            </div>
          ) : (
            <>
              {last ? (
                <div className="pointer-events-none absolute top-2 left-2 z-10 max-w-[calc(100%-1rem)] text-[11px] leading-relaxed sm:top-3 sm:left-3 sm:text-[12px]">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[#8b8b8b]">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#30d158]" />
                    {symbol} · {interval}
                    {sma20 ? <span className="text-[#7dd3fc]">SMA20</span> : null}
                    {sma50 ? <span className="text-[#fbbf24]">SMA50</span> : null}
                  </p>
                  <p className={`mt-1 tabular-nums ${up ? "text-[#30d158]" : "text-[#ff6b6b]"}`}>
                    <span className="sm:hidden">
                      C {fmt(last.close)} {up ? "+" : "−"}
                      {Math.abs(deltaPct).toFixed(2)}%
                    </span>
                    <span className="hidden sm:inline">
                      O {fmt(last.open)} H {fmt(last.high)} L {fmt(last.low)} C {fmt(last.close)}{" "}
                      {up ? "+" : "−"}
                      {fmt(Math.abs(delta))} ({up ? "+" : "−"}
                      {Math.abs(deltaPct).toFixed(2)}%)
                    </span>
                  </p>
                  {volumeLabel != null ? (
                    <p className="mt-1 hidden text-[#8b8b8b] tabular-nums sm:block">Volume {volumeLabel}</p>
                  ) : null}
                </div>
              ) : seriesCandles.length === 0 ? (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center text-[13px] text-[#8b8b8b]">
                  Chart data unavailable. Try another interval.
                </div>
              ) : null}
              <div ref={hostRef} className="absolute inset-0 h-full w-full max-w-full" />
              <svg
                className={`absolute inset-0 z-10 h-full w-full ${
                  tool === "brush" ||
                  tool === "trend" ||
                  tool === "fib" ||
                  tool === "measure" ||
                  tool === "hline" ||
                  tool === "text"
                    ? "pointer-events-auto cursor-crosshair"
                    : "pointer-events-none"
                }`}
                onPointerDown={onOverlayPointer}
                onPointerMove={onOverlayPointer}
                onPointerUp={onOverlayPointer}
              >
                {overlayShapes}
                {tool === "brush" && draftRef.current?.points ? (
                  <polyline
                    fill="none"
                    stroke="rgba(255,255,255,0.8)"
                    strokeWidth="1.5"
                    points={draftRef.current.points
                      .map((p) => project(p.t, p.p))
                      .filter(Boolean)
                      .map((p) => `${(p as { x: number; y: number }).x},${(p as { x: number; y: number }).y}`)
                      .join(" ")}
                  />
                ) : null}
              </svg>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
