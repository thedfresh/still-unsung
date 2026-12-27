import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sourceFiles } from "@/lib/test-source-files";

/** The folders of the frame around the public pages: the shared UI with the footer, and the plain public server. */
const FOLDERS = ["src/components/ui", "src/public-server"];

/**
 * The route folders that are not public: the admin, and the API. In the API, only the public
 * routes below are checked; `/api/viewer` reads the session by design (the "Edit" link's role).
 */
const NOT_PUBLIC = /^src\/app\/(?:admin|api)\//;
const PUBLIC_API = ["src/app/api/search/suggest/route.ts", "src/app/api/health/route.ts"];

/**
 * Every public route file (HSA-319): each file under `src/app` outside the admin and the API (the
 * pages, the root layout, the 404 page, the sitemap, robots.txt and the feed), and the public API
 * routes. A new route file is checked with no change here.
 */
function publicRouteFiles(): string[] {
  return [...sourceFiles("src/app").filter((file) => !NOT_PUBLIC.test(file)), ...PUBLIC_API];
}

/** The modules that read the signed-in user or the session. */
const SESSION_MODULES = /^(?:@\/lib\/current-user|@\/auth|next-auth(?:\/.*)?)$/;

/**
 * The one exception (HSA-419): the show page asks `mayViewSources` for `?view=sources` only, so a
 * reader who may not see the Sources view gets the Complete view. Only that request reads the
 * session; the Complete and Verbose views stay the same for every reader. Any other import of a
 * module that reaches the session fails the test. Each entry is "importer -> imported".
 */
const ALLOWED = new Set(["src/app/(public)/shows/[slug]/page.tsx -> src/lib/shows/sources-access.ts"]);

/** The specifiers a file imports or re-exports (static, and `import()`). */
function specifiers(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return [...text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((match) => match[1]);
}

/** The source file a specifier points to, or null for a package or a file outside `src`. */
function resolve(from: string, specifier: string): string | null {
  const base = specifier.startsWith("@/") ? path.join("src", specifier.slice(2)) : specifier.startsWith(".") ? path.join(path.dirname(from), specifier) : null;
  if (!base) return null;
  const clean = base.split(path.sep).join("/");
  for (const candidate of [`${clean}.ts`, `${clean}.tsx`, `${clean}/index.ts`, `${clean}/index.tsx`]) if (existsSync(candidate)) return candidate;
  return null;
}

describe("public pages", () => {
  it("never reach the session: no public page, frame or footer imports a module that reads it, but the one allowed exception", () => {
    const all = sourceFiles("src");
    const imports = new Map<string, { specifier: string; target: string | null }[]>(
      all.map((file) => [file, specifiers(file).map((specifier) => ({ specifier, target: resolve(file, specifier) }))]),
    );
    // A module reaches the session when it imports a session module, or a module that does (the allowed edge not counted).
    const reaching = new Set<string>();
    for (let changed = true; changed; ) {
      changed = false;
      for (const [file, list] of imports) {
        if (reaching.has(file)) continue;
        const reads = list.some(
          ({ specifier, target }) => SESSION_MODULES.test(specifier) || (target !== null && reaching.has(target) && !ALLOWED.has(`${file} -> ${target}`)),
        );
        if (reads) {
          reaching.add(file);
          changed = true;
        }
      }
    }
    const checked = [...publicRouteFiles(), ...FOLDERS.flatMap(sourceFiles)];
    // The routes the ticket names are among them.
    for (const route of ["src/app/sitemap.ts", "src/app/robots.ts", "src/app/rss.xml/route.ts", "src/app/not-found.tsx", "src/app/(public)/layout.tsx"])
      expect(checked, route).toContain(route);
    const offenders = checked.filter((file) => reaching.has(file));
    expect(offenders).toEqual([]);
    // The exception is still in use: an allowlist entry for an import that is gone would hide a later one.
    for (const entry of ALLOWED) {
      const [importer, imported] = entry.split(" -> ");
      expect(imports.get(importer)?.some(({ target }) => target === imported), entry).toBe(true);
    }
  });
});
