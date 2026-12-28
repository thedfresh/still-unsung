// Build the plain public server (HSA-602): `npm run build:public`.
//
// It writes `build/public-server/`:
// - `server.mjs`: one file that runs with `node`. It holds `src/public-server/` and every module of
//   `src/` it imports; packages stay outside and load from `node_modules/`. The Next-only imports
//   resolve to the stand-ins in `src/public-server/stubs/`; any other `next/*` import fails the build.
// - `assets/`: the stylesheet, compiled once from `src/app/globals.css` by Tailwind as the Next.js
//   build compiles it, with the display font's `@font-face`; the font; the root layout's icons.
//   The stylesheet and the font have a content hash in their names.
//   Sized WebP copies of each image in `RESIZED_IMAGES` (HSA-616), with hashed names; the
//   `next/image` stand-in lists them in `srcset`.
//   `assets/islands/`: one browser bundle per island kind (HSA-606), with React, and the chunks
//   they share; only a page with an island loads them. Every page also loads the loading bar's
//   small script (HSA-619), from the same folder.
// - `assets.json`: the addresses of those files (`AssetManifest`).
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { compile, optimize } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import sharp from "sharp";
import { build, type LogLevel, type RollupLog } from "rolldown";
import { ISLAND_KINDS } from "../../src/components/ui/island.ts";
import { islandFiles } from "../../src/public-server/island-files.ts";
import { APP_ICONS, DISPLAY_FONT, OWN_PREFIX, RESIZED_IMAGES, copyWidths, displayFontCss, type AssetManifest, type ImageCopy, type StaticFile } from "../../src/public-server/static-files.ts";

const root = path.resolve(import.meta.dirname, "../..");
const out = path.join(root, "build/public-server");
const assetDir = path.join(out, "assets");
const stubDir = path.join(root, "src/public-server/stubs");
const reactStub = path.join(stubDir, "react.ts");

/** The stand-ins for the Next-only imports, and for the island marker. Each file says why it stands in. */
const STUBS: Record<string, string> = {
  "next/link": "next-link.tsx",
  "next/image": "next-image.tsx",
  "next/navigation": "next-navigation.ts",
  "next/server": "next-server.ts",
  "next/headers": "next-headers.ts",
  "@/components/ui/island": "island.tsx",
};

const browserDir = path.join(root, "src/public-server/browser");
/** The islands' browser bundles: their own folder in `assets/`, at this address. */
const ISLAND_FOLDER = "islands";
/** The entry name of the loading bar's script (`src/public-server/browser/loading-bar-start.ts`). */
const LOADING_BAR = "loading-bar";
/**
 * The stand-ins of the browser bundles: the plain-browser router parts and link. Import the
 * router parts by this name (`@/components/ui/page-address`), so the build finds them.
 */
const BROWSER_STUBS: Record<string, string> = {
  "@/components/ui/page-address": "page-address.ts",
  "next/link": "next-link.tsx",
};

/** Drop React's "use client" notes; fail on a module that is not found. */
function quietLog(level: LogLevel, log: RollupLog, handler: (level: LogLevel, log: RollupLog) => void): void {
  if (log.code === "MODULE_LEVEL_DIRECTIVE") return;
  if (log.code === "UNRESOLVED_IMPORT") throw new Error(log.message);
  handler(level, log);
}

/**
 * The islands' browser bundles (HSA-606) and the loading bar's script (HSA-619): one entry per
 * island kind (`src/public-server/browser/islands/<kind>.tsx`), minified, with React. Code that two
 * kinds share goes in a chunk of its own. Every file has a content hash in its name, so it is sent
 * with a long cache. Returns each kind's files (`islandFiles`), the loading bar's address and the files.
 */
async function bundleBrowser(): Promise<{ islands: Record<string, string[]>; loadingBar: string; files: StaticFile[] }> {
  const input = Object.fromEntries(ISLAND_KINDS.map((kind) => [kind, path.join(browserDir, "islands", `${kind}.tsx`)]));
  const result = await build({
    input: { ...input, [LOADING_BAR]: path.join(browserDir, "loading-bar-start.ts") },
    platform: "browser",
    tsconfig: path.join(root, "tsconfig.json"),
    // The browser's error reporting reads its key and environment name here, at build time (HSA-27).
    transform: {
      define: {
        "process.env.NODE_ENV": JSON.stringify("production"),
        "process.env.NEXT_PUBLIC_SENTRY_DSN": JSON.stringify(process.env.NEXT_PUBLIC_SENTRY_DSN ?? ""),
        "process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT": JSON.stringify(process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? ""),
      },
    },
    plugins: [
      {
        name: "plain-public-islands",
        resolveId(id, importer) {
          if (id in BROWSER_STUBS) return path.join(browserDir, BROWSER_STUBS[id]);
          if (id === "next" || id.startsWith("next/") || id.startsWith("node:")) {
            throw new Error(`An island's browser bundle cannot load "${id}" (imported by ${importer}). Add a stand-in in src/public-server/browser/ and in BROWSER_STUBS here.`);
          }
          return null;
        },
      },
    ],
    onLog: quietLog,
    output: { dir: path.join(assetDir, ISLAND_FOLDER), format: "esm", minify: true, entryFileNames: "[name].[hash].js", chunkFileNames: "[name].[hash].js" },
  });
  const files: StaticFile[] = result.output.map((item) => ({ path: `${OWN_PREFIX}${ISLAND_FOLDER}/${item.fileName}`, file: `${ISLAND_FOLDER}/${item.fileName}`, hashed: true }));
  const chunks = result.output.filter((item) => item.type === "chunk");
  const { [LOADING_BAR]: bar, ...islands } = islandFiles(chunks, `${OWN_PREFIX}${ISLAND_FOLDER}/`);
  if (bar?.length !== 1) throw new Error(`The loading bar's script must be one file with no imports; it is ${bar?.length ?? 0} files.`);
  return { islands, loadingBar: bar[0], files };
}

/** `name.ext` as `name.<hash>.ext`, the hash of the content. */
function hashedName(name: string, content: string | Buffer): string {
  const hash = createHash("sha256").update(content).digest("hex").slice(0, 12);
  const ext = path.extname(name);
  return `${path.basename(name, ext)}.${hash}${ext}`;
}

/** Write a file to `assets/` under a hashed name; its address and entry. */
async function writeHashed(name: string, content: string | Buffer): Promise<StaticFile> {
  const file = hashedName(name, content);
  await writeFile(path.join(assetDir, file), content);
  return { path: `${OWN_PREFIX}${file}`, file, hashed: true };
}

/** Write the sized WebP copies of each resized image to `assets/`: their files, and their addresses by image. */
async function writeImageCopies(): Promise<{ images: Record<string, ImageCopy[]>; files: StaticFile[] }> {
  const images: Record<string, ImageCopy[]> = {};
  const files: StaticFile[] = [];
  for (const address of RESIZED_IMAGES) {
    const source = await readFile(path.join(root, "public", address));
    const { width } = await sharp(source).metadata();
    if (!width) throw new Error(`Cannot read the width of ${address}.`);
    images[address] = [];
    for (const target of copyWidths(width)) {
      const content = await sharp(source).resize({ width: target, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      const file = await writeHashed(`${path.basename(address, path.extname(address))}-${target}.webp`, content);
      files.push(file);
      images[address].push({ path: file.path, width: target });
    }
  }
  return { images, files };
}

/** Tailwind on `src/app/globals.css`, as `@tailwindcss/turbopack` runs it in the Next.js build: the same entry, the same scan of the repository, minified. */
async function compileStylesheet(fontHref: string): Promise<string> {
  const from = path.join(root, "src/app/globals.css");
  const compiler = await compile(await readFile(from, "utf8"), { base: path.dirname(from), from, shouldRewriteUrls: true, onDependency: () => {} });
  const scanRoot = compiler.root === "none" ? [] : compiler.root === null ? [{ base: root, pattern: "**/*", negated: false }] : [{ ...compiler.root, negated: false }];
  const scanner = new Scanner({ sources: [...scanRoot, ...compiler.sources] });
  const css = compiler.build(scanner.scan());
  return optimize(`${css}\n${displayFontCss(fontHref)}`, { minify: true }).code;
}

/** The bundle: `src/public-server/main.ts` and what it imports from `src/`, with the stand-ins. */
async function bundle(): Promise<void> {
  await build({
    input: path.join(root, "src/public-server/main.ts"),
    platform: "node",
    tsconfig: path.join(root, "tsconfig.json"),
    plugins: [
      {
        name: "plain-public-server",
        resolveId(id, importer) {
          // The stand-in for React re-exports React itself.
          if (id === "react") return importer === reactStub ? { id: "react", external: true } : reactStub;
          if (id in STUBS) return path.join(stubDir, STUBS[id]);
          if (id === "next" || id.startsWith("next/")) {
            throw new Error(`The plain public server has no stand-in for "${id}" (imported by ${importer}). Add one in src/public-server/stubs/ and in STUBS here.`);
          }
          // A package (not a path, not an `@/` module) loads from node_modules at run time.
          const bare = !id.startsWith(".") && !id.startsWith("@/") && !id.startsWith("\0") && !path.isAbsolute(id);
          return bare ? { id, external: true } : null;
        },
      },
    ],
    // "use client" marks a component for Next.js; the plain server renders every component to HTML.
    // A module that is not found fails the build (run `npm run generate` for the Prisma client).
    onLog: quietLog,
    output: { file: path.join(out, "server.mjs"), format: "esm" },
  });
}

await rm(out, { recursive: true, force: true });
await mkdir(assetDir, { recursive: true });

const font = await writeHashed("source-serif-4.woff2", await readFile(path.join(root, DISPLAY_FONT.file)));
const stylesheet = await writeHashed("styles.css", await compileStylesheet(font.path));
const icons: StaticFile[] = [];
for (const icon of APP_ICONS) {
  await copyFile(path.join(root, "src/app", icon.file), path.join(assetDir, icon.file));
  icons.push({ path: `/${icon.file}`, file: icon.file, hashed: false });
}
const scripts = await bundleBrowser();
const copies = await writeImageCopies();
const manifest: AssetManifest = { stylesheet: stylesheet.path, islands: scripts.islands, loadingBar: scripts.loadingBar, files: [stylesheet, font, ...icons, ...scripts.files, ...copies.files], images: copies.images };
await writeFile(path.join(out, "assets.json"), `${JSON.stringify(manifest, null, 2)}\n`);
await bundle();
console.log(`Built build/public-server/: server.mjs, ${manifest.files.length} static files, ${Object.keys(scripts.islands).length} island bundles and the loading bar.`);
