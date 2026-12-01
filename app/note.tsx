import type { ReactNode } from "react";

export default function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-[40rem] px-5 py-14 sm:px-8 sm:py-20 md:px-10">
      <a href="/" aria-label="Encrypted Finance home" className="inline-block opacity-90 transition-opacity hover:opacity-100">
        <img src="/logo.png" alt="Encrypted Finance" className="h-9 w-9" />
      </a>
      <h1 className="mt-8 text-[clamp(2rem,5.5vw,3.4rem)] leading-[1.02] font-light tracking-[-0.035em] sm:mt-10">
        {title}
      </h1>
      <div className="mt-6 space-y-4 text-[15px] leading-[1.55] text-mist sm:mt-8 sm:text-[16px]">{children}</div>
    </main>
  );
}
