import type { ReactNode } from "react";

export default function MarketsLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh bg-[#121212] text-[#f5f5f5]">{children}</div>;
}
