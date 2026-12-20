import { createReadStream } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { CONTENT_TYPES, type AssetManifest, type ImageCopy } from "@/public-server/static-files";

/** A file the server can send: its full path on disk, and whether its name holds a content hash. */
interface ServedFile {
  disk: string;
  hashed: boolean;
}

/** The static files of the plain server, by address, the stylesheet's address, the islands' files and the loading bar's script. */
export interface AssetTable {
  stylesheet: string;
  islands: Readonly<Record<string, readonly string[]>>;
  loadingBar?: string;
  /** The sized copies of each resized image, by the image's address. */
  images: Readonly<Record<string, readonly ImageCopy[]>>;
  byPath: ReadonlyMap<string, ServedFile>;
}

/** Every file under `dir`, as paths relative to it with "/" between parts. */
async function filesUnder(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"));
}

/**
 * The table of static files: the build's files (`assets.json` in `buildDir`, the files in its
 * `assets/` folder) and every file in `publicDir` at its own address, as Next.js serves `public/`.
 * It is read once, at start; a deploy restarts the server.
 */
export async function loadAssets(buildDir: string, publicDir: string): Promise<AssetTable> {
  const manifest = JSON.parse(await readFile(path.join(buildDir, "assets.json"), "utf8")) as AssetManifest;
  return assetTable(manifest, path.join(buildDir, "assets"), publicDir, await filesUnder(publicDir));
}

/** The table from the manifest and a list of the public files (`loadAssets`, and the tests). */
export function assetTable(manifest: AssetManifest, assetDir: string, publicDir: string, publicFiles: readonly string[]): AssetTable {
  const byPath = new Map<string, ServedFile>();
  for (const file of publicFiles) byPath.set(`/${file}`, { disk: path.join(publicDir, file), hashed: false });
  for (const file of manifest.files) byPath.set(file.path, { disk: path.join(assetDir, file.file), hashed: file.hashed });
  return { stylesheet: manifest.stylesheet, islands: manifest.islands, loadingBar: manifest.loadingBar, images: manifest.images, byPath };
}

/** A year: a file whose name holds its content hash never changes. */
const LONG_CACHE = "public, max-age=31536000, immutable";
/** Any other file may change in a deploy: the browser asks again each time (as Next.js serves `public/`). */
const SHORT_CACHE = "public, max-age=0";

/**
 * Send the static file at the request's address, with `headers` (the security headers). Returns
 * false when the table has no file there, so the request goes on to Next.js.
 */
export async function sendAsset(table: AssetTable, pathname: string, req: IncomingMessage, res: ServerResponse, headers: Record<string, string>): Promise<boolean> {
  const file = table.byPath.get(pathname);
  if (!file) return false;
  const info = await stat(file.disk);
  res.writeHead(200, {
    ...headers,
    "Content-Type": CONTENT_TYPES[path.extname(file.disk).toLowerCase()] ?? "application/octet-stream",
    "Content-Length": String(info.size),
    "Cache-Control": file.hashed ? LONG_CACHE : SHORT_CACHE,
    "Last-Modified": info.mtime.toUTCString(),
  });
  if (req.method === "HEAD") {
    res.end();
    return true;
  }
  await new Promise<void>((resolve, reject) => {
    createReadStream(file.disk).on("error", reject).pipe(res).on("finish", resolve).on("error", reject);
  });
  return true;
}
