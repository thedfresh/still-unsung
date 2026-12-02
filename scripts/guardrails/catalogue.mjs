// Reads the catalogue table in docs/CONVENTIONS.md ("Catalogue of shared modules"): one row per
// decision, with its module and its check. catalogue.test.ts fails when a path in the table
// does not exist, so the document lists only what exists (principle 5).

export const CATALOGUE_HEADING = "## Catalogue of shared modules";
const HEADER = /^\|\s*Decision\s*\|\s*Module\s*\|\s*Check\s*\|\s*$/i;

/**
 * Returns the rows of the catalogue table. Throws when the heading or the table header is
 * missing, so a renamed section cannot make the test pass by accident.
 */
export function catalogueRows(markdown) {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => line.trim() === CATALOGUE_HEADING);
  if (start < 0) throw new Error(`docs/CONVENTIONS.md has no "${CATALOGUE_HEADING}" section.`);
  const header = lines.findIndex((line, i) => i > start && HEADER.test(line.trim()));
  const nextHeading = lines.findIndex((line, i) => i > start && line.startsWith("## "));
  if (header < 0 || (nextHeading >= 0 && header > nextHeading)) {
    throw new Error("The catalogue section has no table with the columns Decision, Module, Check.");
  }
  const rows = [];
  for (const line of lines.slice(header + 2)) {
    if (!line.trim().startsWith("|")) break;
    const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
    rows.push({ decision: cells[0] ?? "", module: cells[1] ?? "", check: cells[2] ?? "" });
  }
  return rows;
}

/** The repository paths named in code spans of the Module and Check cells. */
export function cataloguePaths(markdown) {
  const paths = [];
  for (const row of catalogueRows(markdown)) {
    for (const cell of [row.module, row.check]) {
      for (const [, span] of cell.matchAll(/`([^`]+)`/g)) {
        const path = span.replace(/:\d+(-\d+)?$/, "");
        if (path.includes("/")) paths.push(path);
      }
    }
  }
  return paths;
}
