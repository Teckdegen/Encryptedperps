/**
 * Flip to `true` when the trade terminal and app pages should be public again.
 * Code under /trade, /markets, /portfolio, /earn stays in the repo; proxy blocks access.
 */
export const APP_PAGES_ENABLED = true;

/** Path prefixes that belong to the trading app (not marketing). */
export const APP_PAGE_PREFIXES = ["/trade", "/markets", "/portfolio", "/earn"] as const;

export function isAppPagePath(pathname: string): boolean {
  return APP_PAGE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
