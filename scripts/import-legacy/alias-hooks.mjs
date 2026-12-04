import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

// HSA-329: Node resolves the "@/" alias for the app modules the import loads at run time (the
// shared save). Next.js and Vitest read the alias from tsconfig.json; plain Node does not.
const SRC = new URL("../../src/", import.meta.url);

export async function resolve(specifier, context, nextResolve) {
  // Inside the app, a relative path may also leave out the extension.
  const relative = specifier.startsWith(".") && context.parentURL?.startsWith(SRC.href);
  if (!specifier.startsWith("@/") && !relative) return nextResolve(specifier, context);
  const base = fileURLToPath(specifier.startsWith("@/") ? new URL(specifier.slice(2), SRC) : new URL(specifier, context.parentURL));
  for (const candidate of [`${base}.ts`, `${base}/index.ts`, base]) {
    if (/\.(ts|json)$/.test(candidate) && existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
  }
  return nextResolve(specifier, context);
}

// The app imports its JSON model as bundlers allow, with no import attribute. Node needs one: read the file here.
// The save has TypeScript that Node's type stripping refuses (parameter properties), so the
// app's own files go through the TypeScript compiler, which erases the types and keeps the rest.
export async function load(url, context, nextLoad) {
  if (!url.startsWith(SRC.href)) return nextLoad(url, context);
  if (url.endsWith(".json")) return { format: "json", source: await readFile(fileURLToPath(url), "utf8"), shortCircuit: true };
  if (url.endsWith(".ts")) {
    const text = await readFile(fileURLToPath(url), "utf8");
    const { outputText } = ts.transpileModule(text, { fileName: fileURLToPath(url), compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, verbatimModuleSyntax: true } });
    return { format: "module", source: outputText, shortCircuit: true };
  }
  return nextLoad(url, context);
}
