"use client";

import { useEffect, useState } from "react";
import { findPerp } from "../../../lib/hl";
import { fmtSigned$, fmtSignedPct, pnlPct, renderPnlCard, type ShareTrade } from "./pnl-card";
import { themeVars } from "./theme";

const SITE = "https://encrypted.finance";

function postText(t: ShareTrade, showAmounts: boolean) {
  const label = findPerp(t.marketId)?.label ?? t.marketId;
  const result = showAmounts ? `${fmtSigned$(t.pnl)} (${fmtSignedPct(pnlPct(t))})` : fmtSignedPct(pnlPct(t));
  const side = t.isLong ? "long" : "short";
  const verb = t.closedAt == null ? "Riding" : "Closed";
  return `${verb} ${label} ${Math.round(t.leverage)}x ${side} for ${result} on @EncryptedFi\n\nPrivate trading with up to 1000x.\n${SITE}`;
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Preview and share a PnL card. `prepare` fills in anything that needs a lookup (open time, entry)
 * before the card is drawn. Everything is drawn in the browser; nothing is uploaded.
 */
export default function SharePnl({ trade, prepare, onClose }: { trade: ShareTrade; prepare?: () => Promise<Partial<ShareTrade>>; onClose: () => void }) {
  const [full, setFull] = useState<ShareTrade | null>(prepare ? null : trade);
  const [showAmounts, setShowAmounts] = useState(true);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!prepare) return;
    let live = true;
    prepare()
      .then((extra) => live && setFull({ ...trade, ...extra }))
      .catch(() => live && setFull(trade));
    return () => {
      live = false;
    };
  }, [trade, prepare]);

  useEffect(() => {
    if (!full) return;
    let live = true;
    renderPnlCard(full, showAmounts)
      .then((b) => {
        if (!live) return;
        setBlob(b);
        setUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(b);
        });
      })
      .catch(() => live && setNote("The card could not be drawn. Try again."));
    return () => {
      live = false;
    };
  }, [full, showAmounts]);

  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const name = `encrypted-${trade.marketId.toLowerCase()}-${trade.isLong ? "long" : "short"}.png`;

  const postOnX = async () => {
    if (!blob || !full) return;
    const text = postText(full, showAmounts);
    const file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text });
        return;
      } catch {
        // cancelled: fall through to the desktop path
      }
    }
    download(blob, name);
    window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    setNote("Card saved. Attach it to your post on X.");
  };

  const copy = async () => {
    if (!blob) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setNote("Copied. Paste it into your post.");
    } catch {
      setNote("Copy is not supported here. Use Download.");
    }
  };

  return (
    <div style={themeVars} className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-label="Share PnL"
        className="w-full max-w-[640px] rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 text-[var(--paper)] sm:p-5"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[15px] font-medium">Share PnL</p>
          <button type="button" onClick={onClose} aria-label="Close" className="text-[var(--mist)] hover:text-[var(--paper)]">
            ✕
          </button>
        </div>
        <div className="aspect-[1200/750] w-full overflow-hidden rounded-xl bg-[var(--bg)]">
          {url ? <img src={url} alt="PnL card" className="h-full w-full" /> : <div className="grid h-full place-items-center text-[13px] text-[var(--mist)]">Drawing your card…</div>}
        </div>
        <label className="mt-3 flex cursor-pointer items-center gap-2 text-[13px] text-[var(--mist)]">
          <input type="checkbox" checked={showAmounts} onChange={(e) => setShowAmounts(e.target.checked)} className="accent-[var(--long)]" />
          Show dollar amounts
        </label>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <button type="button" disabled={!blob} onClick={() => void postOnX()} className="rounded-lg bg-[var(--paper)] py-2.5 text-[13px] font-medium text-[var(--bg)] disabled:opacity-50">
            Post on X
          </button>
          <button type="button" disabled={!blob} onClick={() => void copy()} className="rounded-lg border border-[var(--line)] py-2.5 text-[13px] hover:border-[var(--mist)] disabled:opacity-50">
            Copy image
          </button>
          <button type="button" disabled={!blob} onClick={() => blob && download(blob, name)} className="rounded-lg border border-[var(--line)] py-2.5 text-[13px] hover:border-[var(--mist)] disabled:opacity-50">
            Download
          </button>
        </div>
        {note ? <p className="mt-3 text-[12px] text-[var(--mist)]">{note}</p> : null}
      </div>
    </div>
  );
}
