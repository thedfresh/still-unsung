import type { NextConfig } from "next";
import { SECURITY_HEADERS } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The error reporter loads from node_modules at run time, not from the bundle (HSA-27).
  serverExternalPackages: ["@sentry/node"],
  async headers() {
    // The admin and the API are never indexed, whatever the page says.
    const noindex = [{ key: "X-Robots-Tag", value: "noindex" }];
    return [
      { source: "/:path*", headers: [...SECURITY_HEADERS] },
      { source: "/admin", headers: noindex },
      { source: "/admin/:path*", headers: noindex },
      { source: "/api/:path*", headers: noindex },
    ];
  },
  async redirects() {
    // The editor of a record lives at its bare address; the old `/edit` address answers with one permanent redirect.
    return [
      { source: "/admin/:kind(works|people|bands|places|sources|shows)/:id/edit", destination: "/admin/:kind/:id", permanent: true },
    ];
  },
  /* config options here */
  cacheComponents: true,
  // Metadata in the <head> for every browser, not streamed into the <body> (HSA-583): iOS WebKit
  // (Safari, Brave on the iPad) kept the old tab title after a link to the next show.
  htmlLimitedBots: /.*/,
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
