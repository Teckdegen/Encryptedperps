import { INTERVAL_MS, fetchCandlesRange, findPerp, fmtPx, type Candle, type Interval } from "../../../lib/hl";
import { T } from "./theme";

/** Everything a PnL card shows. `closedAt` unset means the position is still open (exit = current mark). */
export type ShareTrade = {
  marketId: string;
  isLong: boolean;
  leverage: number;
  entry: number;
  exit: number;
  pnl: number;
  margin: number;
  openedAt?: number;
  closedAt?: number;
  /** how the trade ended, for closed trades: "Close", "Take profit", "Stop loss", "Liquidated"… */
  outcome?: string;
};

const W = 1200;
const H = 750;
const SCALE = 2;

export const pnlPct = (t: ShareTrade) => (t.margin ? (t.pnl / t.margin) * 100 : 0);

export const fmtSigned$ = (v: number) =>
  `${v < 0 ? "-" : "+"}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const fmtSignedPct = (v: number) =>
  `${v < 0 ? "-" : "+"}${Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 1 })}%`;

export function fmtHeld(ms: number) {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

const INTERVALS: Interval[] = ["1m", "5m", "15m", "1h", "4h", "1d"];

/** Price path around the trade: a little before entry, through to exit (or now). Empty on failure. */
async function pricePath(t: ShareTrade): Promise<{ candles: Candle[]; start: number; end: number }> {
  const m = findPerp(t.marketId);
  const end = t.closedAt ?? Date.now();
  const opened = t.openedAt ?? end - 6 * 3_600_000;
  // the hold fills most of the chart, however short it was
  const held = Math.max(end - opened, 2 * 60_000);
  const start = opened - held * 0.18;
  const span = end - start;
  const interval = INTERVALS.find((i) => span / INTERVAL_MS[i] <= 360) ?? "1d";
  if (!m) return { candles: [], start, end };
  try {
    const candles = await fetchCandlesRange(m.coin, interval, start, end);
    return { candles, start, end };
  } catch {
    return { candles: [], start, end };
  }
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws the card and returns it as a PNG blob. `showAmounts` false hides dollar figures (ROI only). */
export async function renderPnlCard(t: ShareTrade, showAmounts: boolean): Promise<Blob> {
  const fam = getComputedStyle(document.body).fontFamily || "sans-serif";
  const serif = '"Didot", "Bodoni 72", "Playfair Display", Georgia, serif';
  await Promise.all([document.fonts.load(`500 40px ${fam}`), document.fonts.load(`400 40px ${fam}`)]).catch(() => {});

  const [bg, logo, path] = await Promise.all([loadImage("/share/halftone.jpg"), loadImage("/logo.png"), pricePath(t)]);

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(SCALE, SCALE);

  // background: halftone film texture on charcoal
  ctx.fillStyle = T.bg;
  ctx.fillRect(0, 0, W, H);
  if (bg) ctx.drawImage(bg, 0, 0, W, H);

  const up = t.pnl >= 0;
  const tone = up ? T.long : T.short;
  const m = findPerp(t.marketId);
  const pct = pnlPct(t);

  // header: market, leverage, side
  ctx.textBaseline = "alphabetic";
  ctx.font = `500 46px ${fam}`;
  ctx.fillStyle = T.paper;
  const label = m?.label ?? t.marketId;
  ctx.fillText(label, 64, 104);
  let x = 64 + ctx.measureText(label).width + 22;
  ctx.fillStyle = T.mist;
  const lev = `${Math.round(t.leverage)}×`;
  ctx.fillText(lev, x, 104);
  x += ctx.measureText(lev).width + 22;
  ctx.fillStyle = t.isLong ? T.long : T.short;
  ctx.fillText(t.isLong ? "LONG" : "SHORT", x, 104);

  // brand, top right
  ctx.font = `500 26px ${fam}`;
  ctx.fillStyle = T.paper;
  ctx.textAlign = "right";
  ctx.fillText("Encrypted Finance", W - 64, 96);
  const brandW = ctx.measureText("Encrypted Finance").width;
  ctx.textAlign = "left";
  if (logo) ctx.drawImage(logo, W - 64 - brandW - 52, 62, 40, 40);

  // the number
  const big = showAmounts ? fmtSigned$(t.pnl) : fmtSignedPct(pct);
  ctx.font = `500 118px ${fam}`;
  ctx.fillStyle = tone;
  ctx.fillText(big, 58, 236);
  const bigW = ctx.measureText(big).width;
  ctx.font = `400 34px ${fam}`;
  ctx.fillStyle = T.stone;
  const sub = showAmounts ? `${fmtSignedPct(pct)} ROI` : "ROI";
  ctx.fillText(sub, 58 + bigW + 26, 236);
  if (t.closedAt == null || (t.outcome && t.outcome !== "Close")) {
    ctx.font = `500 15px ${fam}`;
    const tag = t.closedAt == null ? "OPEN POSITION" : t.outcome!.toUpperCase();
    const tw = ctx.measureText(tag).width;
    roundRect(ctx, 58 + bigW + 26, 158, tw + 24, 30, 15);
    ctx.fillStyle = "rgba(245,242,238,0.1)";
    ctx.fill();
    ctx.fillStyle = T.stone;
    ctx.fillText(tag, 58 + bigW + 38, 179);
  }

  // chart
  const cx0 = 64, cx1 = W - 64, cy0 = 300, cy1 = 590;
  // candles, pinned to the exact entry and exit so even a short hold has a shaded area
  const end = t.closedAt ?? Date.now();
  const pts = path.candles.map((c) => ({ t: c.time, p: c.close })).filter((q) => q.t < end && (t.openedAt == null || q.t !== t.openedAt));
  if (t.openedAt != null) pts.push({ t: t.openedAt, p: t.entry });
  pts.push({ t: end, p: t.exit });
  pts.sort((a, b) => a.t - b.t);
  const prices = [...pts.map((q) => q.p), t.entry, t.exit];
  let lo = Math.min(...prices), hi = Math.max(...prices);
  const pad = (hi - lo || t.entry * 0.002) * 0.15;
  lo -= pad;
  hi += pad;
  const sx = (time: number) => cx0 + ((time - path.start) / (path.end - path.start)) * (cx1 - cx0);
  const sy = (p: number) => cy1 - ((p - lo) / (hi - lo)) * (cy1 - cy0);
  const yEntry = sy(t.entry);

  // entry baseline
  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = "rgba(245,242,238,0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx0, yEntry);
  ctx.lineTo(cx1, yEntry);
  ctx.stroke();
  ctx.setLineDash([]);

  const openX = t.openedAt != null ? sx(t.openedAt) : null;
  if (pts.length > 1) {
    const held = pts.filter((q) => openX == null || sx(q.t) >= openX);
    // shaded profit/loss area between price and entry, over the holding period
    if (held.length > 1) {
      ctx.beginPath();
      ctx.moveTo(sx(held[0].t), yEntry);
      held.forEach((q) => ctx.lineTo(sx(q.t), sy(q.p)));
      ctx.lineTo(sx(held[held.length - 1].t), yEntry);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, cy0, 0, cy1);
      g.addColorStop(0, up ? "rgba(62,207,142,0.32)" : "rgba(240,97,109,0.10)");
      g.addColorStop(1, up ? "rgba(62,207,142,0.10)" : "rgba(240,97,109,0.32)");
      ctx.fillStyle = g;
      ctx.fill();
    }
    // the price line: faint before entry, bright while held
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(sx(q.t), sy(q.p)) : ctx.moveTo(sx(q.t), sy(q.p))));
    ctx.strokeStyle = "rgba(245,242,238,0.3)";
    ctx.stroke();
    if (held.length > 1) {
      ctx.beginPath();
      held.forEach((q, i) => (i ? ctx.lineTo(sx(q.t), sy(q.p)) : ctx.moveTo(sx(q.t), sy(q.p))));
      ctx.strokeStyle = T.paper;
      ctx.stroke();
    }
  }

  // entry and exit markers (a long buys then sells; a short sells then buys)
  const marker = (mx: number, my: number, letter: string, fill: string) => {
    ctx.beginPath();
    ctx.arc(mx, my, 19, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = T.bg;
    ctx.stroke();
    ctx.font = `500 18px ${fam}`;
    ctx.fillStyle = T.bg;
    ctx.textAlign = "center";
    ctx.fillText(letter, mx, my + 6.5);
    ctx.textAlign = "left";
  };
  if (openX != null) marker(openX, yEntry, t.isLong ? "B" : "S", T.long);
  const exitX = pts.length ? sx(pts[pts.length - 1].t) : cx1;
  if (t.closedAt != null) marker(exitX, sy(t.exit), t.isLong ? "S" : "B", T.short);
  else {
    ctx.beginPath();
    ctx.arc(Math.min(cx1 - 8, exitX), sy(t.exit), 8, 0, Math.PI * 2);
    ctx.fillStyle = tone;
    ctx.fill();
  }

  // footer stats
  const stat = (sx0: number, k: string, v: string) => {
    ctx.font = `400 17px ${fam}`;
    ctx.fillStyle = T.mist;
    ctx.fillText(k, sx0, 650);
    ctx.font = `500 31px ${fam}`;
    ctx.fillStyle = T.paper;
    ctx.fillText(v, sx0, 690);
  };
  stat(64, "Entry", `$${fmtPx(t.entry, 0)}`);
  stat(330, t.closedAt == null ? "Mark" : "Exit", `$${fmtPx(t.exit, 0)}`);
  stat(596, "Held", t.openedAt != null ? fmtHeld(end - t.openedAt) : "—");

  ctx.textAlign = "right";
  ctx.font = `italic 30px ${serif}`;
  ctx.fillStyle = T.stone;
  ctx.fillText("trade without a trail", W - 64, 652);
  ctx.font = `500 22px ${fam}`;
  ctx.fillStyle = T.paper;
  ctx.fillText("encrypted.finance", W - 64, 690);
  ctx.textAlign = "left";

  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("render"))), "image/png"));
}
