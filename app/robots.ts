import type { MetadataRoute } from "next";
import { getSiteUrl } from "./site";

export default function robots(): MetadataRoute.Robots {
  const site = getSiteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/thank-you"],
    },
    sitemap: `${site}/sitemap.xml`,
  };
}
