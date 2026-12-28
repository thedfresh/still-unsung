/**
 * Security headers for every response: Next.js sends them through `next.config.ts`, and the plain
 * public server (`src/public-server/`) on every answer it makes. No `script-src` yet: a strict one
 * needs a nonce for each request, which a later change can add (docs/CONVENTIONS.md, section 10).
 * This file imports nothing, so `next.config.ts` can load it.
 */
export const SECURITY_HEADERS: readonly { key: string; value: string }[] = [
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

/**
 * The admin's own referrer rule: a page opened from the admin learns only the site's address, never
 * the admin path. Otherwise the traffic script on that page would send the path to Umami (HSA-54).
 * Not `no-referrer`: it can empty the `Origin` header that the admin's saves are checked by.
 */
const ADMIN_REFERRER_POLICY = { key: "Referrer-Policy", value: "strict-origin" } as const;

/** The admin and the API are never indexed, whatever the page says. */
const NOINDEX = { key: "X-Robots-Tag", value: "noindex" } as const;

/** The header rules of Next.js (`next.config.ts`), in order: for one key, the last rule that matches a path wins. */
export const HEADER_RULES = [
  { source: "/:path*", headers: [...SECURITY_HEADERS] },
  { source: "/admin", headers: [NOINDEX, ADMIN_REFERRER_POLICY] },
  { source: "/admin/:path*", headers: [NOINDEX, ADMIN_REFERRER_POLICY] },
  { source: "/api/:path*", headers: [NOINDEX] },
];
