import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { islandFiles } from "@/public-server/island-files";
import type { AssetManifest } from "@/public-server/static-files";

const chunk = (fileName: string, imports: string[], name = fileName.split(".")[0], isEntry = false) => ({ name, fileName, isEntry, imports });

describe("the files of each browser entry (HSA-619)", () => {
  it("lists the entry first, then every file it imports and their imports, once each", () => {
    const files = islandFiles(
      [
        chunk("edit-link.a1.js", ["hydrate.b2.js", "viewer.c3.js"], "edit-link", true),
        chunk("search-box.d4.js", ["hydrate.b2.js"], "search-box", true),
        chunk("hydrate.b2.js", ["react.e5.js"]),
        chunk("viewer.c3.js", ["react.e5.js"]),
        chunk("react.e5.js", []),
        chunk("bar.f6.js", [], "loading-bar", true),
      ],
      "/_public/islands/",
    );
    expect(files).toEqual({
      "edit-link": ["/_public/islands/edit-link.a1.js", "/_public/islands/hydrate.b2.js", "/_public/islands/react.e5.js", "/_public/islands/viewer.c3.js"],
      "search-box": ["/_public/islands/search-box.d4.js", "/_public/islands/hydrate.b2.js", "/_public/islands/react.e5.js"],
      "loading-bar": ["/_public/islands/bar.f6.js"],
    });
  });

  // The build's own list, when `npm run build:public` has run: every file it names was written,
  // each island's own file comes first, and the loading bar is one file.
  it.runIf(existsSync("build/public-server/assets.json"))("agrees with the build's file list", () => {
    const manifest = JSON.parse(readFileSync("build/public-server/assets.json", "utf8")) as AssetManifest;
    const written = new Set(manifest.files.map((file) => file.path));
    for (const [kind, files] of Object.entries(manifest.islands)) {
      expect(files[0], kind).toMatch(new RegExp(`/islands/${kind}\\.[^/]+\\.js$`));
      expect(new Set(files).size, kind).toBe(files.length);
      for (const file of files) expect(written, file).toContain(file);
    }
    expect(manifest.loadingBar).toMatch(/\/islands\/loading-bar\.[^/]+\.js$/);
    expect(Object.values(manifest.islands).flat()).not.toContain(manifest.loadingBar);
  });
});
