"use client";

import { useAppKit, useAppKitAccount } from "@reown/appkit/react";
import { Instrument_Sans } from "next/font/google";
import localFont from "next/font/local";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { erc20Abi, formatUnits } from "viem";
import { useReadContract } from "wagmi";
import { useTradeSettings } from "../../lib/trade-settings";
import { USDG_ADDRESS, USDG_DECIMALS } from "../../lib/tokens";
import { projectId } from "../../lib/wagmi";
import EarnNav from "./earn-nav";

const wordmark = Instrument_Sans({
  subsets: ["latin"],
  weight: "600",
  display: "swap",
});

const navFace = localFont({
  src: [
    { path: "../fonts/Sora-Regular.woff2", weight: "400", style: "normal" },
    { path: "../fonts/Sora-Medium.woff2", weight: "500", style: "normal" },
  ],
  display: "swap",
});

const NAV = [
  { href: "/trade/NVDA", label: "Trade", match: (path: string) => path.startsWith("/trade") },
  { href: "/markets", label: "Markets", match: (path: string) => path.startsWith("/markets") },
  { href: "/portfolio", label: "Portfolio", match: (path: string) => path.startsWith("/portfolio") },
] as const;

function formatUsdg(value: bigint) {
  const n = Number(formatUnits(value, USDG_DECIMALS));
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function IconMenu({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
    </svg>
  );
}

function IconClose({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
    </svg>
  );
}

function IconBell({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 22a2.2 2.2 0 0 0 2.2-2.2h-4.4A2.2 2.2 0 0 0 12 22Zm7.2-6.2V11a7.2 7.2 0 0 0-5.4-7V3.2a1.8 1.8 0 1 0-3.6 0V4a7.2 7.2 0 0 0-5.4 7v4.8L3 17.6v1.1h18v-1.1l-1.8-1.8Z" />
    </svg>
  );
}

function IconGlobe({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </svg>
  );
}

function IconSettings({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M19.14 12.94a7.2 7.2 0 0 0 .05-.94 7.2 7.2 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.58.23-1.12.54-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.66 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.03.31-.05.62-.05.94s.02.63.05.94L2.78 14.5a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .6.22l2.39-.96c.5.4 1.05.71 1.63.94l.36 2.54a.5.5 0 0 0 .5.42h3.84a.5.5 0 0 0 .5-.42l.36-2.54c.58-.23 1.12-.54 1.63-.94l2.39.96a.5.5 0 0 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z" />
    </svg>
  );
}

export default function TradeHeader({ preview = false }: { preview?: boolean }) {
  const pathname = usePathname();
  const { open } = useAppKit();
  const { isConnected, address } = useAppKitAccount();
  const { setSettingsOpen } = useTradeSettings();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { data: balance } = useReadContract({
    address: USDG_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address as `0x${string}`] : undefined,
    query: { enabled: Boolean(isConnected && address), refetchInterval: 15_000 },
  });

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const openWallet = () => {
    if (!projectId) {
      window.alert("Set NEXT_PUBLIC_REOWN_PROJECT_ID in .env from https://cloud.reown.com");
      return;
    }
    open(isConnected ? { view: "Account" } : undefined);
  };

  const menu = !preview && mounted && menuOpen
    ? createPortal(
        <>
          <div
            className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-[1px] md:hidden"
            aria-hidden
            onClick={() => setMenuOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="fixed top-0 right-0 z-[91] flex h-dvh w-[min(18rem,88vw)] animate-[sheet-right_0.22s_ease-out] flex-col border-l border-white/10 bg-[#141414] shadow-[-12px_0_40px_rgba(0,0,0,0.5)] md:hidden"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
              <p className="text-[15px] font-medium text-white">Menu</p>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="text-[#8b8b8b] hover:text-white"
                aria-label="Close menu"
              >
                <IconClose className="h-5 w-5" />
              </button>
            </div>

            <nav className={`${navFace.className} flex flex-col gap-0.5 px-2 py-3`} aria-label="App">
              {NAV.map((item) => {
                const active = item.match(pathname);
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={`rounded-lg px-3 py-2.5 text-[15px] font-medium tracking-[-0.01em] ${
                      active ? "bg-white/[0.08] text-white" : "text-[#cfcfcf] hover:bg-white/[0.04] hover:text-white"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <div className="mt-1 border-t border-white/[0.06] pt-1">
                <EarnNav mobile onNavigate={() => setMenuOpen(false)} />
              </div>
            </nav>

            <div className="mt-auto space-y-1 border-t border-white/[0.08] px-2 py-3">
              {isConnected && address ? (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    openWallet();
                  }}
                  className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-[15px] text-[#cfcfcf] hover:bg-white/[0.04] hover:text-white"
                >
                  {address.slice(0, 6)}…{address.slice(-4)}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSettingsOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[15px] text-[#cfcfcf] hover:bg-white/[0.04] hover:text-white"
              >
                <IconSettings className="h-4 w-4" />
                Settings
              </button>
            </div>
          </div>
        </>,
        document.body,
      )
    : null;

  return (
    <header className="flex h-11 shrink-0 items-center gap-3 border-b border-white/[0.06] bg-[#121212] px-3 sm:h-12 sm:gap-5 sm:px-4">
      <Link href="/" className="inline-flex min-w-0 shrink-0 items-center gap-2">
        <img src="/logo.png" alt="" className="h-6 w-6 object-contain sm:h-7 sm:w-7" />
        <span
          className={`${wordmark.className} text-[1.05rem] leading-none font-semibold tracking-[-0.04em] text-white sm:text-[1.15rem]`}
        >
          Encrypted Finance
        </span>
      </Link>

      <nav
        className={`${navFace.className} items-center gap-5 text-[13px] font-medium tracking-[-0.01em] ${preview ? "flex" : "hidden md:flex"}`}
        aria-label="App"
      >
        {NAV.map((item) => {
          const active = preview ? item.label === "Trade" : item.match(pathname);
          return (
            <Link
              key={item.label}
              href={item.href}
              className={active ? "text-white" : "text-[#8b8b8b] transition-colors hover:text-white"}
              tabIndex={preview ? -1 : undefined}
            >
              {item.label}
            </Link>
          );
        })}
        <EarnNav preview={preview} />
      </nav>

      <div className="ml-auto flex items-center gap-3 sm:gap-4">
        {/* Desktop actions (also forced in landing preview) */}
        <div className={`items-center gap-3 sm:gap-4 ${preview ? "flex" : "hidden md:flex"}`}>
          {isConnected && address ? (
            <>
              <div className="inline-flex items-center gap-2 text-[13px] text-white">
                <img src="/logos/usdg.png" alt="" className="h-4 w-4 rounded-full object-cover" />
                <span className="tabular-nums">{balance != null ? formatUsdg(balance) : "—"}</span>
                <span>USDG</span>
              </div>
              <button
                type="button"
                onClick={openWallet}
                className="inline-flex items-center gap-2 text-[13px] text-[#c8c8c8]"
                tabIndex={preview ? -1 : undefined}
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-white" aria-hidden />
                <span className="font-mono tracking-tight">
                  {address.slice(0, 4)}…{address.slice(-4)}
                </span>
                <svg className="h-3 w-3 text-[#8b8b8b]" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
                  <path d="M2.2 4.2 6 8l3.8-3.8-.9-.9L6 6.2 3.1 3.3l-.9.9Z" />
                </svg>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={openWallet}
              className="inline-flex h-8 items-center rounded-lg bg-white px-3 text-[12px] font-medium text-[#0b0b0b]"
              tabIndex={preview ? -1 : undefined}
            >
              Connect
            </button>
          )}

          <div className="flex items-center gap-3 text-[#8b8b8b]">
            <button type="button" className="inline-flex hover:text-white" aria-label="Notifications" tabIndex={preview ? -1 : undefined}>
              <IconBell className="h-[18px] w-[18px]" />
            </button>
            <button type="button" className="inline-flex hover:text-white" aria-label="Language" tabIndex={preview ? -1 : undefined}>
              <IconGlobe className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex hover:text-white"
              aria-label="Settings"
              tabIndex={preview ? -1 : undefined}
            >
              <IconSettings className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>

        {/* Mobile: Connect or USDG balance + menu icon */}
        {preview ? null : (
          <div className="flex items-center gap-3 md:hidden">
            {isConnected && address ? (
              <button
                type="button"
                onClick={openWallet}
                className="inline-flex max-w-[9.5rem] items-center gap-1.5 text-[13px] text-white"
                aria-label="Wallet balance"
              >
                <img src="/logos/usdg.png" alt="" className="h-4 w-4 shrink-0 rounded-full object-cover" />
                <span className="truncate tabular-nums">
                  {balance != null ? formatUsdg(balance) : "—"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openWallet}
                className="inline-flex h-8 items-center rounded-lg bg-white px-3 text-[12px] font-medium text-[#0b0b0b]"
              >
                Connect
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="inline-flex text-[#cfcfcf] hover:text-white"
              aria-label="Open menu"
              aria-expanded={menuOpen}
            >
              <IconMenu className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>

      {menu}
    </header>
  );
}
