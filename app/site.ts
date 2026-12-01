export const SITE_NAME = "Encrypted Finance";

export const SITE_DESCRIPTION =
  "Trade crypto and stock perps with up to 1000x leverage, privately, on Elysium.";

/** $MON token (Robinhood Chain) + Pons launchpad buy link */
export const MON_TOKEN_ADDRESS = "0xb688c08483c7d5261f04adc4ea66da1903c82587" as const;
export const MON_BUY_URL = `https://ponsfamily.com/launchpad/${MON_TOKEN_ADDRESS}` as const;

export function getSiteUrl() {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (explicit) return explicit;
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL?.replace(/\/$/, "");
  if (production) return `https://${production}`;
  const preview = process.env.VERCEL_URL?.replace(/\/$/, "");
  if (preview) return `https://${preview}`;
  return "http://localhost:3000";
}
