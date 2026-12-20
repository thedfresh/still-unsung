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
