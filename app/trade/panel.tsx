import type { ReactNode } from "react";

/** Raised terminal surface — sits above the page background */
export default function TradePanel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-md border border-white/[0.08] bg-[#141414] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_28px_rgba(0,0,0,0.55),0_1px_0_rgba(0,0,0,0.8)] ${className}`}
    >
      {children}
    </div>
  );
}
