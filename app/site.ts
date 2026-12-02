export const SITE_NAME = "Encrypted Finance";

export const SITE_DESCRIPTION =
  "Trade BTC, ETH, EUR/USD, GBP/USD and USD/JPY with up to 1000x leverage, on Elysium.";

/** $MON token (Robinhood Chain) + Pons launchpad buy link */
export const MON_TOKEN_ADDRESS = "0xb688c08483c7d5261f04adc4ea66da1903c82587" as const;
export const MON_BUY_URL = `https://ponsfamily.com/launchpad/${MON_TOKEN_ADDRESS}` as const;

export const SITE_URL = "https://encrypted.finance";

/** Absolute base for metadata (OG/Twitter image URLs). Production always resolves to encrypted.finance. */
export function getSiteUrl() {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (explicit) return explicit;
  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL.replace(/\/$/, "")}`;
  if (process.env.NODE_ENV === "development") return "http://localhost:3000";
  return SITE_URL;
}
