import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { PAGE_COLUMN } from "./styles";

// HSA-670: the left edge is the same on every public page, and the site header lines up with it.
// Every centred column of a public page is the one page column (`PAGE_COLUMN`), never a width and
// a padding of its own. A narrow page (About, Contact) keeps the column and limits its text inside.

const ROOT = join(__dirname, "..", "..", "..");
const FOLDERS = ["src/components/ui", "src/app/(public)", "src/public-server"];

/** The 404 page is the one exception: its photo and its quote are sized for a centred box of 828 px. */
const CENTRED = ["src/components/ui/not-found-body.tsx"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const FILES = FOLDERS.flatMap((folder) => sourceFiles(join(ROOT, folder))).map((path) => ({ name: relative(ROOT, path), text: readFileSync(path, "utf8") }));

describe("the page column (HSA-670)", () => {
  it("is one width and one padding at every screen size", () => {
    expect(PAGE_COLUMN.split(" ")).toEqual(["mx-auto", "w-full", "max-w-page", "px-4", "sm:px-6", "lg:px-10"]);
  });

  it("is the only centred column of a public page", () => {
    const own = FILES.filter((file) => file.name !== "src/components/ui/styles.ts" && !CENTRED.includes(file.name) && /\bmx-auto\b/.test(file.text) && /\bmax-w-/.test(file.text));
    expect(own.map((file) => file.name)).toEqual([]);
  });

  it("has no copy in the style sheet: no rule there centres a column of its own (the textbook guides' parts, HSA-670)", () => {
    const css = readFileSync(join(ROOT, "src/app/globals.css"), "utf8");
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
    const centred = rules.filter(({ body }) => /@apply[^;]*\bmx-auto\b/.test(body) || /margin(?:-inline|-left)?\s*:[^;]*\bauto\b/.test(body));
    expect(centred.map((rule) => rule.selector)).toEqual([]);
  });

  it("holds the textbook guide's parts", () => {
    const text = FILES.find((file) => file.name === "src/components/ui/guide/textbook-guide.tsx")?.text ?? "";
    expect(text.match(/className=\{PAGE_COLUMN\}/g)).toHaveLength(3);
  });

  it("is the column of the site header, the tinted header, the cite line and the footer", () => {
    for (const name of ["src/components/ui/frame-layout.tsx", "src/components/ui/band-hero.tsx", "src/components/ui/cite-line.tsx", "src/components/ui/site-footer.tsx"]) {
      expect(FILES.find((file) => file.name === name)?.text, name).toContain("${PAGE_COLUMN}");
    }
  });

  it("leaves no wider site column in the styles", () => {
    expect(readFileSync(join(ROOT, "src/app/globals.css"), "utf8")).not.toContain("--container-site");
    expect(FILES.filter((file) => file.text.includes("max-w-site")).map((file) => file.name)).toEqual([]);
  });
});
