// The static files of the plain public server, as plain settings: the build script
// (`scripts/public-server/build.ts`) and the server both read them. No imports, so Node can load
// this file directly.

/** Where the plain server's own files are served: the stylesheet, the font and the health answer. */
export const OWN_PREFIX = "/_public/";

/** The answer of the health check. */
export const HEALTH_PATH = `${OWN_PREFIX}health`;

/**
 * The icons of the root layout: Next.js serves the files in `src/app/` at these addresses and
 * links them in every page's head. The build copies them; the plain server serves and links them.
 */
export const APP_ICONS = [
  { file: "favicon.ico", rel: "icon", type: "image/x-icon", sizes: "48x48" },
  { file: "icon.svg", rel: "icon", type: "image/svg+xml", sizes: "any" },
  { file: "apple-icon.png", rel: "apple-touch-icon", type: "image/png", sizes: "180x180" },
] as const;

/**
 * The display font, as `src/app/display-font.ts` gives it to Next.js. `next/font` takes only
 * literal values, so these settings cannot be imported there; `static-files.test.ts` checks that
 * the two agree. `file` is from the repository's root.
 */
export const DISPLAY_FONT = {
  file: "node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2",
  family: "Source Serif 4",
  weight: "400 600",
  style: "normal",
  display: "swap",
  fallback: ["Georgia", "serif"],
  variable: "--font-source-serif",
} as const;

/** The `@font-face` of the display font at `href`, and its variable on `<html>`. */
export function displayFontCss(href: string): string {
  const font = DISPLAY_FONT;
  const fallback = font.fallback.join(",");
  return (
    `@font-face{font-family:"${font.family}";src:url(${href}) format("woff2");font-weight:${font.weight};font-style:${font.style};font-display:${font.display}}` +
    `:root{${font.variable}:"${font.family}",${fallback}}`
  );
}

/** The content type of a static file, by its ending. */
export const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
};

/** A file the plain server serves: its address, the file in its folder, and whether its name holds a content hash. */
export interface StaticFile {
  path: string;
  file: string;
  hashed: boolean;
}

/**
 * What the build writes beside the bundle (`assets.json`): the stylesheet's address, the files of
 * each island kind's browser bundle (HSA-606; its own file first, then the shared files it imports,
 * HSA-619), the loading bar's script, and the files in `assets/`.
 */
export interface AssetManifest {
  stylesheet: string;
  islands: Record<string, string[]>;
  /** The address of the loading bar's script, on every page (HSA-619). Absent in tests that need no script. */
  loadingBar?: string;
  files: StaticFile[];
}
