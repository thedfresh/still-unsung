import ts from "typescript";

// HSA-205's gap: two entries with one key in a `new Map([...])` of the reviewed list. When the
// list loads, the later entry silently replaces the earlier one, so the import cannot see it; only
// the source text shows it. Errors name the export, the key and the lines, never a fix's text.

/** The export (top-level variable) a node sits in, or "?" outside one. */
function exportName(node: ts.Node): string {
  for (let at: ts.Node | undefined = node; at; at = at.parent) {
    if (ts.isVariableDeclaration(at) && ts.isIdentifier(at.name) && ts.isVariableStatement(at.parent.parent)) return at.name.text;
  }
  return "?";
}

/** A key as written: a number's value, or a string's text in quotes; anything else as its source. */
function keyText(node: ts.Expression): string {
  if (ts.isNumericLiteral(node)) return String(Number(node.text));
  if (ts.isStringLiteralLike(node)) return JSON.stringify(node.text);
  return node.getText();
}

/** One line for each key that repeats inside one Map literal, nested Maps included. */
export function duplicateFixKeys(source: string, fileName = "name-fixes.ts"): string[] {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const lineOf = (node: ts.Node) => file.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const problems: string[] = [];
  const visit = (node: ts.Node): void => {
    const entries = ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "Map" ? node.arguments?.[0] : undefined;
    if (entries && ts.isArrayLiteralExpression(entries)) {
      const seen = new Map<string, number>();
      for (const entry of entries.elements) {
        if (!ts.isArrayLiteralExpression(entry) || entry.elements.length === 0) continue;
        const key = keyText(entry.elements[0]);
        const line = lineOf(entry);
        const first = seen.get(key);
        if (first === undefined) seen.set(key, line);
        else problems.push(`${exportName(node)}: key ${key} on line ${line} repeats line ${first}; the earlier entry is lost`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return problems;
}
