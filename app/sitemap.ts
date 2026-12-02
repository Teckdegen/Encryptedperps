import type { MetadataRoute } from "next";
import { APP_PAGES_ENABLED } from "../lib/app-access";
import { MARKETS } from "../lib/markets";
import { getSiteUrl } from "./site";

const ROUTES = [
  "/",
  "/whitepaper",
  "/docs",
  "/github",
  "/brand",
  "/contact",
  "/terms",
  "/privacy",
  "/cookies",
  ...(APP_PAGES_ENABLED ? (["/markets", "/portfolio", "/earn"] as const) : []),
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const site = getSiteUrl();
  const now = new Date();
  const pages = ROUTES.map((path) => ({
    url: path === "/" ? site : `${site}${path}`,
    lastModified: now,
    changeFrequency: path === "/" ? ("weekly" as const) : ("monthly" as const),
    priority: path === "/" ? 1 : 0.7,
  }));
  if (!APP_PAGES_ENABLED) return pages;
  const trades = MARKETS.map((market) => ({
    url: `${site}/trade/${market.id}`,
    lastModified: now,
    changeFrequency: "daily" as const,
    priority: 0.85,
  }));
  return [...pages, ...trades];
}
