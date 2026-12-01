import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mondaze settlement bot",
  description: "Keeper that settles Friday-close CLMSR markets via ChainlinkSettler.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
