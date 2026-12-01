import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Thank you",
  description: "Your message reached Encrypted Finance. Follow up on X or Telegram if you need a reply.",
  robots: { index: false, follow: false },
};

export default function ThankYouPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[40rem] flex-col justify-center px-5 py-16 sm:px-8 sm:py-20">
      <p className="text-[13px] font-medium tracking-[0.16em] text-mist uppercase">Message sent</p>
      <h1 className="mt-4 text-[clamp(2.2rem,6vw,3.6rem)] leading-[1.02] font-light tracking-[-0.035em]">Thank you.</h1>
      <p className="mt-5 max-w-[30rem] text-[16px] leading-[1.55] text-mist sm:text-[17px]">
        Thanks for reaching out. Encrypted Finance does not run a support inbox — X and Telegram are where to follow up if you need a
        reply. Encrypted Finance does not hold your assets.
      </p>
      <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Link
          href="/"
          className="inline-flex h-11 items-center justify-center rounded-full border border-white/35 px-5 text-[15px] text-foreground transition-colors hover:border-leaf hover:text-leaf"
        >
          Back home
        </Link>
        <Link
          href="/contact"
          className="inline-flex h-11 items-center justify-center rounded-full px-5 text-[15px] text-mist transition-colors hover:text-foreground"
        >
          Send another message
        </Link>
      </div>
    </main>
  );
}
