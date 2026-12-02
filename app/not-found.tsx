import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page not found",
  description: "That page is not on Encrypted Finance. Head home or open the docs.",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[40rem] flex-col justify-center px-5 py-16 sm:px-8 sm:py-20">
      <p className="text-[13px] font-medium tracking-[0.16em] text-mist uppercase">404</p>
      <h1 className="mt-4 text-[clamp(2.2rem,6vw,3.6rem)] leading-[1.02] font-light tracking-[-0.035em]">
        This page is not here.
      </h1>
      <p className="mt-5 max-w-[28rem] text-[16px] leading-[1.55] text-mist sm:text-[17px]">
        The link may be old, or the path was typed wrong. Encrypted Finance’s markets and docs are still on the home page.
      </p>
      <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Link
          href="/"
          className="inline-flex h-11 items-center justify-center rounded-full border border-white/35 px-5 text-[15px] text-foreground transition-colors hover:border-leaf hover:text-leaf"
        >
          Back home
        </Link>
        <Link
          href="/whitepaper"
          className="inline-flex h-11 items-center justify-center rounded-full px-5 text-[15px] text-mist transition-colors hover:text-foreground"
        >
          Read the docs
        </Link>
      </div>
    </main>
  );
}
