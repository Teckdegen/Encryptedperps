import type { ReactNode } from "react";

/** Paint terminal background immediately — avoids a mismatched body flash. */
export default function TradeLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh bg-[#121212] text-[#f5f5f5]">{children}</div>;
}
