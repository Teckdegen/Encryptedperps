"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { STAKING_ENABLED } from "../../lib/contracts";

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`}
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden
    >
      <path d="M2.2 4.2 6 8l3.8-3.8-.9-.9L6 6.2 3.1 3.3l-.9.9Z" />
    </svg>
  );
}

function IconStake({ className }: { className?: string }) {
  // Stacked coins — staking / locked value
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden>
      <ellipse cx="10" cy="14.6" rx="5.4" ry="1.9" stroke="currentColor" strokeWidth="1.35" />
      <path
        d="M4.6 14.6V11c0-1 2.4-1.9 5.4-1.9s5.4.9 5.4 1.9v3.6"
        stroke="currentColor"
        strokeWidth="1.35"
      />
      <ellipse cx="10" cy="11" rx="5.4" ry="1.9" stroke="currentColor" strokeWidth="1.35" />
      <path
        d="M4.6 11V7.4c0-1 2.4-1.9 5.4-1.9s5.4.9 5.4 1.9V11"
        stroke="currentColor"
        strokeWidth="1.35"
      />
      <ellipse cx="10" cy="7.4" rx="5.4" ry="1.9" stroke="currentColor" strokeWidth="1.35" />
    </svg>
  );
}

function IconBounty({ className }: { className?: string }) {
  // Gift / reward — settlement bounty
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden>
      <path
        d="M3.5 8.2h13v8.2c0 .6-.5 1.1-1.1 1.1H4.6c-.6 0-1.1-.5-1.1-1.1V8.2Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path d="M2.8 5.4h14.4v2.8H2.8V5.4Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
      <path d="M10 5.4v12.1" stroke="currentColor" strokeWidth="1.35" />
      <path
        d="M10 5.4c0-1.5-1-2.6-2.3-2.6S5.5 3.9 5.5 5.2c0 .9.6 1.7 1.6 2.1L10 5.4Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d="M10 5.4c0-1.5 1-2.6 2.3-2.6s2.2 1.1 2.2 2.4c0 .9-.6 1.7-1.6 2.1L10 5.4Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const ALL_ITEMS = [
  {
    href: "/earn",
    label: "Stake",
    Icon: IconStake,
    requiresStaking: true,
    active: (path: string) => path === "/earn" || path.startsWith("/earn/"),
  },
  {
    href: "/docs#bounty",
    label: "Bounty",
    Icon: IconBounty,
    requiresStaking: false,
    active: () => false,
  },
] as const;

export default function EarnNav({
  preview = false,
  mobile = false,
  onNavigate,
  className = "",
}: {
  preview?: boolean;
  mobile?: boolean;
  onNavigate?: () => void;
  className?: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const items = useMemo(
    () => ALL_ITEMS.filter((item) => !item.requiresStaking || STAKING_ENABLED),
    [],
  );
  const active = pathname === "/earn" || pathname.startsWith("/earn/");

  const clearLeave = () => {
    if (leaveTimer.current) {
      clearTimeout(leaveTimer.current);
      leaveTimer.current = null;
    }
  };

  const show = () => {
    if (preview) return;
    clearLeave();
    setOpen(true);
  };

  const hideSoon = () => {
    clearLeave();
    leaveTimer.current = setTimeout(() => setOpen(false), 120);
  };

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => () => clearLeave(), []);

  useEffect(() => {
    if (!open || mobile) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, mobile]);

  if (mobile) {
    return (
      <div className={`px-1 ${className}`}>
        <p className="px-3 py-2 text-[12px] font-medium tracking-[0.04em] text-[#6e6e6e] uppercase">Earn</p>
        {items.map(({ href, label, Icon, active: isActive }) => (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[15px] ${
              isActive(pathname)
                ? "bg-white/[0.08] text-white"
                : "text-[#cfcfcf] hover:bg-white/[0.04] hover:text-white"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0 opacity-80" />
            <span>{label}</span>
          </Link>
        ))}
      </div>
    );
  }

  return (
    <div className={`relative ${className}`} onMouseEnter={show} onMouseLeave={hideSoon}>
      <button
        type="button"
        onClick={() => !preview && setOpen((v) => !v)}
        onFocus={show}
        className={`inline-flex items-center gap-1 text-[13px] transition-colors ${
          active || open ? "text-white" : "text-[#8b8b8b] hover:text-white"
        }`}
        aria-expanded={open}
        aria-haspopup="menu"
        tabIndex={preview ? -1 : undefined}
      >
        Earn
        <Chevron open={open} />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute top-[calc(100%+6px)] left-0 z-50 min-w-[10.5rem] overflow-hidden rounded-xl border border-white/10 bg-[#141414] py-1 shadow-[0_16px_40px_rgba(0,0,0,0.55)]"
          onMouseEnter={show}
          onMouseLeave={hideSoon}
        >
          {items.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-white transition-colors hover:bg-white/[0.05]"
              tabIndex={preview ? -1 : undefined}
            >
              <Icon className="h-4 w-4 shrink-0 text-[#9a9a9a]" />
              <span>{label}</span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
