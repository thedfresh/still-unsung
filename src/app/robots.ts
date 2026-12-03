import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { siteOriginFromHeaders } from "@/lib/site-url";

/**
 * robots.txt (architecture P20, 6.3): allow everything but the admin and the API, and name the
 * sitemap. It reads the origin at request time, like the sitemap.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = siteOriginFromHeaders(await headers());
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] },
    sitemap: `${origin}/sitemap.xml`,
  };
}
