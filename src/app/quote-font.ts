import localFont from "next/font/local";

/**
 * The typewriter font of the 404 page's quote, and of nothing else: Special Elite (Apache License
 * 2.0), from the pinned `@fontsource/special-elite` package, Latin subset. It is not preloaded:
 * Next.js puts a not-found page's styles on other pages too, and the browser loads the file only
 * where the quote is drawn.
 */
export const quoteFont = localFont({
  src: "../../node_modules/@fontsource/special-elite/files/special-elite-latin-400-normal.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  preload: false,
  fallback: ["Courier New", "monospace"],
});
