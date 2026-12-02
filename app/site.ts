export const SITE_NAME = "Encrypted Finance";

export const SITE_DESCRIPTION =
  "Trade BTC, ETH, EUR/USD, GBP/USD and USD/JPY with up to 1000x leverage, on Elysium.";

/** $MON token (Robinhood Chain) + Pons launchpad buy link */
export const MON_TOKEN_ADDRESS = "0xb688c08483c7d5261f04adc4ea66da1903c82587" as const;
export const MON_BUY_URL = `https://ponsfamily.com/launchpad/${MON_TOKEN_ADDRESS}` as const;

/** $ENCRYPT token on Montra */
export const ENCRYPT_TOKEN_ADDRESS = "0x2da18a55b76106e408301bdbf0ed17ff539dbeed" as const;
export const ENCRYPT_TOKEN_URL = `https://montramarkets.xyz/token/${ENCRYPT_TOKEN_ADDRESS}` as const;

export const SITE_URL = "https://encrypted.finance";

/** Absolute base for metadata (OG/Twitter image URLs). Hard-coded: the site lives at encrypted.finance. */
export function getSiteUrl() {
  return SITE_URL;
}
