import localFont from "next/font/local";

/**
 * The heading serif: Source Serif 4 (SIL Open Font License), a variable font from the pinned
 * `@fontsource-variable/source-serif-4` package, Latin subset. Next.js copies the file into the
 * build, so the browser loads it from the app's own origin. Use it only through the `font-display`
 * utility, and only for headings: dates, venue lines, page and section headings. Content (stage
 * talk, notes, words as heard, setlists, tables and cards) stays in the sans.
 */
export const displayFont = localFont({
  src: "../../node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2",
  weight: "400 600",
  style: "normal",
  display: "swap",
  fallback: ["Georgia", "serif"],
  variable: "--font-source-serif",
});
