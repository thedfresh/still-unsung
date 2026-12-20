import type { ReactNode } from "react";

/**
 * The page document: `<html>`, `<head>` and `<body>`. Next.js's root layout and the plain public
 * server both draw it. `fontClass` sets the display font's variable on `<html>` (Next.js gives a
 * class; the plain server sets the variable in its stylesheet). `head` adds tags to the `<head>`:
 * Next.js adds its own metadata there; the plain server passes them.
 */
export function RootDocument({ fontClass = "", head, children }: { fontClass?: string; head?: ReactNode; children: ReactNode }) {
  return (
    <html lang="en" className={`h-full antialiased${fontClass ? ` ${fontClass}` : ""}`}>
      {/* The root layout's `<head>` (the rule is for the old pages router, where `next/head` adds to it). */}
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <head>
        {/* The manifest is linked here, not through `metadata`, so it is fetched with credentials:
            without them a site behind a password (staging) answers 401 and the browser asks again. */}
        <link rel="manifest" href="/site.webmanifest" crossOrigin="use-credentials" />
        {head}
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
