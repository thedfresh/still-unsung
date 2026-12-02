import { existsSync } from "node:fs";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import { EXCEPTIONS } from "./lint-exceptions.mjs";
import { recordTypeOf, resolveImport } from "./lint-rules.mjs";

// Planted violations, linted with the project's real ESLint config, so the test covers the rules,
// their folders and the exception lists together. The files do not exist: lintText takes a path.
const eslint = new ESLint({ cwd: process.cwd() });

async function guardrailErrors(file: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: `${process.cwd()}/${file}` });
  return result.messages.filter((m) => m.ruleId?.startsWith("guardrails/")).map((m) => m.ruleId!);
}

describe("folder boundaries", () => {
  it("fails on a planted import from another type's folder", async () => {
    const code = `import { Pager } from "../song/performances";\nexport const P = Pager;\n`;
    expect(await guardrailErrors("src/components/ui/place/planted.tsx", code)).toEqual(["guardrails/folder-boundaries"]);
  });

  it("fails on the @/ form and on a public data file of another type", async () => {
    expect(
      await guardrailErrors(
        "src/components/ui/band/planted.tsx",
        `import { LINK } from "@/components/ui/song/song-sections";\nexport const L = LINK;\n`,
      ),
    ).toEqual(["guardrails/folder-boundaries"]);
    expect(
      await guardrailErrors(
        "src/lib/data/public/band-planted.ts",
        `export { labelOf } from "./place";\n`,
      ),
    ).toEqual(["guardrails/folder-boundaries"]);
  });

  it("allows a shared component, the type's own folder and a listed exception", async () => {
    const shared = `import { MarkdownBody } from "@/components/ui/markdown-body";\nimport { X } from "./song-sections";\nexport const M = [MarkdownBody, X];\n`;
    expect(await guardrailErrors("src/components/ui/song/planted.tsx", shared)).toEqual([]);
    const listed = `import { Pager } from "../song/performances";\nexport const P = Pager;\n`;
    expect(await guardrailErrors("src/components/ui/place/place-list-view.tsx", listed)).toEqual([]);
  });

  it("knows the record type of a path", () => {
    expect(recordTypeOf("src/components/ui/song/performances")).toBe("work");
    expect(recordTypeOf("src/lib/data/public/show-list-queries")).toBe("show");
    expect(recordTypeOf("src/lib/data/public/visibility")).toBeNull();
    expect(recordTypeOf("src/components/ui/site-nav")).toBeNull();
    expect(resolveImport("src/components/ui/place/a.tsx", "../song/b")).toBe("src/components/ui/song/b");
    expect(resolveImport("src/a.ts", "react")).toBeNull();
  });
});

describe("rule identifiers", () => {
  const file = "src/lib/planted.ts";

  it("fails on isPublic and includeInStats outside their folders", async () => {
    expect(await guardrailErrors(file, `export const f = (r: { isPublic: boolean }) => r.isPublic;\n`)).toContain(
      "guardrails/rule-identifiers",
    );
    expect(await guardrailErrors(file, `export const where = { setType: { includeInStats: true } };\n`)).toEqual([
      "guardrails/rule-identifiers",
    ]);
  });

  it("fails on a show-status or extent literal and on the enum member", async () => {
    expect(await guardrailErrors(file, `export const f = (s: string) => s !== "CANCELED";\n`)).toEqual([
      "guardrails/rule-identifiers",
    ]);
    expect(await guardrailErrors(file, `declare const Extent: { FRAGMENT: string };\nexport const e = Extent.FRAGMENT;\n`)).toEqual([
      "guardrails/rule-identifiers",
    ]);
  });

  it("fails on a date-part comparison, range or sort", async () => {
    const code = [
      `export const f = (a: { dateYear: number }, b: { dateYear: number }) => a.dateYear < b.dateYear;\n`,
      `export const f = (a: { dateMonth: number }, b: { dateMonth: number }) => a.dateMonth - b.dateMonth;\n`,
      `export const where = { dateYear: { gte: 1978 } };\n`,
      `export const orderBy = [{ dateDay: "asc" }];\n`,
      `export const f = (a: { dateYear: number | null }, b: { dateYear: number | null }) => (a.dateYear ?? 0) - (b.dateYear ?? 0);\n`,
    ];
    for (const c of code) expect(await guardrailErrors(file, c)).toEqual(["guardrails/rule-identifiers"]);
  });

  it("allows a check that a date part is known: wording asks it, not order (HSA-270)", async () => {
    expect(await guardrailErrors(file, `export const f = (s: { dateYear: number | null }) => s.dateYear === null;\n`)).toEqual([]);
    expect(await guardrailErrors(file, `export const f = (s: { dateDay?: number }) => s.dateDay !== undefined;\n`)).toEqual([]);
  });

  it("fails on a name sort outside the order folders (HSA-270)", async () => {
    const code = [
      `export const f = (a: string, b: string) => a.localeCompare(b);\n`,
      `export const orderBy = { name: "asc" };\n`,
      `export const orderBy = [{ title: { sort: "desc" } }];\n`,
    ];
    for (const c of code) expect(await guardrailErrors(file, c)).toEqual(["guardrails/rule-identifiers"]);
    expect(await guardrailErrors("src/lib/order/planted.ts", code[0])).toEqual([]);
    expect(await guardrailErrors(file, `export const where = { name: { contains: "x" } };\n`)).toEqual([]);
  });

  it("allows the owner folder, a comment, plain reads of a date part and a listed file", async () => {
    expect(await guardrailErrors("src/lib/visibility/planted.ts", `export const f = (r: { isPublic: boolean }) => r.isPublic;\n`)).toEqual([]);
    expect(await guardrailErrors(file, `// isPublic, "CANCELED", a.dateYear < b.dateYear\nexport const x = 1;\n`)).toEqual([]);
    expect(await guardrailErrors(file, `export const f = (s: { dateYear: number }) => String(s.dateYear);\n`)).toEqual([]);
    expect(await guardrailErrors("src/lib/data/shows/list.ts", `export const f = (r: { isPublic: boolean }) => r.isPublic;\n`)).toEqual(
      [],
    );
  });

  it("refuses the visibility flag in the public read layer (HSA-269)", async () => {
    expect(await guardrailErrors("src/lib/data/public/show.ts", `export const f = (r: { isPublic: boolean }) => r.isPublic;\n`)).toEqual([
      "guardrails/rule-identifiers",
      "guardrails/rule-identifiers",
    ]);
  });
});

describe("raw SQL", () => {
  it("fails on $queryRaw and Prisma.sql outside the foundation folders", async () => {
    const code = `declare const db: { $queryRaw: (s: TemplateStringsArray) => unknown };\nexport const q = () => db.$queryRaw\`SELECT 1\`;\n`;
    expect(await guardrailErrors("src/lib/data/planted.ts", code)).toEqual(["guardrails/raw-sql"]);
    const sql = `declare const Prisma: { sql: (s: TemplateStringsArray) => unknown };\nexport const q = Prisma.sql\`SELECT 1\`;\n`;
    expect(await guardrailErrors("src/lib/data/planted.ts", sql)).toEqual(["guardrails/raw-sql"]);
    expect(await guardrailErrors("src/lib/data/counting/planted.ts", sql)).toEqual([]);
  });
});

describe("exception lists", () => {
  it("name files that exist (delete the entry with the file)", () => {
    const files = Object.entries(EXCEPTIONS).flatMap(([group, list]) =>
      group === "folderBoundaries" ? list.flatMap((pair) => pair.split(" -> ")) : list,
    );
    const missing = files.filter(
      (f) => !existsSync(f) && !existsSync(`${f}.ts`) && !existsSync(`${f}.tsx`),
    );
    expect(missing).toEqual([]);
  });
});
