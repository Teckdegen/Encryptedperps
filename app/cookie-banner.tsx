"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const KEY = "mondaze-cookie-consent";

export default function CookieBanner() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(KEY)) setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  const accept = () => {
    try {
      window.localStorage.setItem(KEY, "accepted");
    } catch {
      /* ignore */
    }
    setVisible(false);
  };

  // Keep the trade terminal clear of fixed bottom chrome (Predict bar lives there).
  if (!visible || pathname.startsWith("/trade")) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] px-4 print:hidden pb-4 sm:px-6 sm:pb-6 lg:px-8">
      <div className="mx-auto flex max-w-[72rem] flex-col gap-4 rounded-2xl border border-[#222222]/12 bg-white p-4 text-[#222222] shadow-[0_-8px_40px_rgba(34,34,34,0.12)] sm:flex-row sm:items-end sm:gap-6 sm:p-5">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium tracking-[-0.02em] sm:text-[16px]">Cookies</p>
          <p className="mt-1.5 text-[13px] leading-[1.5] text-[#5f5a55] sm:text-[14px]">
            Encrypted Finance does not use advertising cookies. Your browser may store what it needs to load the site, including this
            choice. See the{" "}
            <Link href="/cookies" className="underline decoration-[#222222]/30 underline-offset-2 hover:text-[#222222]">
              cookie note
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline decoration-[#222222]/30 underline-offset-2 hover:text-[#222222]">
              privacy
            </Link>
            .
          </p>
        </div>
        <button
          type="button"
          onClick={accept}
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-[#222222] px-5 text-[14px] text-[#f5f2ee] transition-opacity hover:opacity-90 sm:h-10"
        >
          Accept
        </button>
      </div>
    </div>
  );
}
