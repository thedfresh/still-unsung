import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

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
