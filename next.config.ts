import type { NextConfig } from "next";
import { ADMIN_FORWARDS } from "./src/lib/admin-nav";

// Security headers for every response. No `script-src` yet: a strict one needs a nonce for
// each request, which a later change can add (docs/CONVENTIONS.md, section 10).
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    // The admin and the API are never indexed, whatever the page says.
    const noindex = [{ key: "X-Robots-Tag", value: "noindex" }];
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin", headers: noindex },
      { source: "/admin/:path*", headers: noindex },
      { source: "/api/:path*", headers: noindex },
    ];
  },
  async redirects() {
    // The editor of a record lives at its bare address; the old `/edit` address answers with one permanent redirect.
    return [
      { source: "/admin/:kind(works|people|bands|places|sources|shows)/:id/edit", destination: "/admin/:kind/:id", permanent: true },
      // Home and the Catalogue step are gone (HSA-502): their addresses forward. Not permanent, so a later change can move them.
      ...ADMIN_FORWARDS.map((forward) => ({ ...forward, permanent: false })),
    ];
  },
  /* config options here */
  cacheComponents: true,
  // `src/proxy.ts` sees the request at the server's own address. Without this, a server bound to
  // 127.0.0.1 behind an https proxy (staging) hands the proxy `https://localhost`, so its rewrites
  // (the year pages, real 404s) look external and fail with a 500.
  skipProxyUrlNormalize: true,
  // Off (HSA-332). With Partial Prefetching on, every HTML request to a page that reads request
  // data also runs a second, "runtime prefetch" render of the whole route for the client cache.
  // The data reads are not cached (CONVENTIONS section 5), so each request ran every query twice.
  // `false`, not unset: unset logs a warning when `cacheComponents` is on. Next.js marks `false`
  // as a migration path and plans to drop it in version 17: before that upgrade, check
  // `tests/db/render-once.test.ts` still passes.
  partialPrefetching: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
