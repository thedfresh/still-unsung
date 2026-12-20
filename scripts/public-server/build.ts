// Build the plain public server (HSA-602): `npm run build:public`.
//
// It writes `build/public-server/`:
// - `server.mjs`: one file that runs with `node`. It holds `src/public-server/` and every module of
//   `src/` it imports; packages stay outside and load from `node_modules/`. The Next-only imports
//   resolve to the stand-ins in `src/public-server/stubs/`; any other `next/*` import fails the build.
// - `assets/`: the stylesheet, compiled once from `src/app/globals.css` by Tailwind as the Next.js
//   build compiles it, with the display font's `@font-face`; the font; the root layout's icons.
//   The stylesheet and the font have a content hash in their names.
// - `assets.json`: the addresses of those files (`AssetManifest`).
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { compile, optimize } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import { build } from "rolldown";
import { APP_ICONS, DISPLAY_FONT, OWN_PREFIX, displayFontCss, type AssetManifest, type StaticFile } from "../../src/public-server/static-files.ts";

const root = path.resolve(import.meta.dirname, "../..");
const out = path.join(root, "build/public-server");
const assetDir = path.join(out, "assets");
const stubDir = path.join(root, "src/public-server/stubs");
const reactStub = path.join(stubDir, "react.ts");

/** The stand-ins for the Next-only imports. Each file says why it stands in. */
const STUBS: Record<string, string> = {
  "next/link": "next-link.tsx",
  "next/image": "next-image.tsx",
  "next/navigation": "next-navigation.ts",
  "next/server": "next-server.ts",
  "next/headers": "next-headers.ts",
};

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
    onLog(level, log, handler) {
      if (log.code === "MODULE_LEVEL_DIRECTIVE") return;
      if (log.code === "UNRESOLVED_IMPORT") throw new Error(log.message);
      handler(level, log);
    },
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
const manifest: AssetManifest = { stylesheet: stylesheet.path, files: [stylesheet, font, ...icons] };
await writeFile(path.join(out, "assets.json"), `${JSON.stringify(manifest, null, 2)}\n`);
await bundle();
console.log(`Built build/public-server/: server.mjs, ${manifest.files.length} static files.`);
