import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sourceFiles } from "@/lib/test-source-files";

// HSA-538: a repeated item in the admin is named by what it is (a person, a name, a passage, a
// work), never by its row number: "When Robert Hunter joined", not "Date of member 1". The names
// come from one helper, `itemNames` in `src/lib/data/labels/item-label.ts`. This guard reads every
// .ts and .tsx file of the admin, one line at a time, and refuses a label built from an index:
// a word, a space, then the index ("credit ${index + 1}", "line {number}").

const FOLDERS = ["src/components/admin", "src/app/admin"];

/** The names an index goes by in the admin's code, alone or on a row ("row.index"). */
const INDEX_NAME = String.raw`(?:\w+\.)?(?:index|idx|i|at|n|number|position|nth)`;
const INDEX = String.raw`${INDEX_NAME}(?:\s*\+\s*1)?`;

/**
 * A label built from an index:
 * - a word, a space, then an index, in a template literal ("note ${i + 1}") or in JSX text ("rendition {number}");
 * - a row number with no word before it (HSA-541): "${row.index + 1}", "String(i + 1)".
 */
const NUMBERED_LABEL = new RegExp(
  [String.raw`[A-Za-z] (?:\$\{\s*${INDEX}\s*\}|\{\s*${INDEX}\s*\})`, String.raw`\$\{\s*${INDEX_NAME}\s*\+\s*1\s*\}`, String.raw`String\(\s*${INDEX_NAME}\s*\+\s*1\s*\)`].join("|"),
);

/**
 * The lines that may keep a number, each with its reason. A line is allowed by its own text, never
 * by its whole file. Add an entry only when the number is the fact itself, not a row's place in a list.
 */
const NUMBER_OK: Array<{ file: string; line: string; why: string }> = [
  ...(
    [
      ["lineup-section.tsx", 'name={`set ${n}`} aspect="SHOW_LINEUP"'],
      ["lineup-section.tsx", "where={`at set ${n}`}"],
      ["row-bars.tsx", "label: `Set ${index + 1}: ${typeName(set.setTypeId)}`"],
      ["row-controls.tsx", "label: `Move to set ${index + 1}: ${type}`"],
      ["row-tools.tsx", "text: `Deleted set ${number}${detail}.`"],
      ["set-parts.tsx", "return `Band and why set ${n} is incomplete`"],
      ["set-parts.tsx", "return `Someone for this whole set ${n}"],
      ["set-parts.tsx", "return `Notes, mentions and changes (set ${n})`"],
      ["set-parts.tsx", "label={`Band of set ${n}`}"],
      ["set-parts.tsx", 'name={`set ${n}`} aspect="SET_BAND"'],
      ["set-parts.tsx", "Why set {n} is incomplete"],
      ["set-parts.tsx", 'name={`set ${n}`} aspect="SET_INCOMPLETE_REASON"'],
      ["set-parts.tsx", "<RecordFooter name={`set ${n}`}"],
      ["set-parts.tsx", '<ShowPanel recordKey={set.key} name={`set ${n}`}'],
      ["sets-section.tsx", "label={`Add a row to set ${position}`}"],
      ["sets-section.tsx", "Set {n}: {typeName}"],
      ["sets-section.tsx", "label={`Set type of set ${n}`}"],
      ["sets-section.tsx", 'name={`set ${n}`} aspect="SET_TYPE"'],
      ["sets-section.tsx", "<RecordCite recordKey={set.key} name={`set ${n}`}"],
      ["sets-section.tsx", "name: `set ${n}` }"],
      ["sets-section.tsx", "name={`set ${n}`}"],
      ["bulk-panels.tsx", "is already in the lineup of set ${set.number}."],
      ["bulk-panels.tsx", "to set ${set.number}${took}${kept}."],
      ["bulk-panels.tsx", "These are all the rows of set {whole.number}."],
      ["bulk-panels.tsx", "{`The whole set ${whole.number} (one entry)`}"],
    ] as const
  ).map(([file, line]) => ({
    file: `src/components/admin/show-editor/${file}`,
    line,
    why: "a set's place in the show is its name in the setlist (Set 1, Set 2), as on the public page",
  })),
  { file: "src/components/admin/lyrics-editor/version-places.tsx", line: "label={`Passage of part ${number}`}", why: "a place of a version is its place in the sung order: \"Chorus, part 3\" (HSA-455)" },
  { file: "src/components/admin/lyrics-editor/version-places.tsx", line: "detail: at ? `at part ${at}` : undefined", why: "where the version sings a passage, as places in the sung order (HSA-455)" },
  { file: "src/components/admin/lyrics-editor/passage-list.tsx", line: "<span className={HINT_CLASS}>· at {at}</span>", why: "where the version sings the passage, as places in the sung order (HSA-455)" },
  { file: "src/components/admin/show-editor/proposal-drawer.tsx", line: "`An agent proposes ${n} ${n === 1", why: "a count of changes, not a row number" },
  { file: "src/components/admin/show-editor/proposal-drawer.tsx", line: "` (${index + 1} of ${proposals.length})`", why: "where the drawer is among the proposals (\"2 of 3\"), beside ‹ ›" },
  { file: "src/components/admin/show-review/show-review.tsx", line: "Set {set.position}: {set.setType}", why: "a set's place in the show is its name in the setlist (Set 1, Set 2)" },
  { file: "src/components/admin/changes/rule-check.tsx", line: "<strong>Rule {row.number}.</strong>", why: "a save rule's number is its name (save rule 9)" },
];

interface Found {
  file: string;
  line: number;
  text: string;
}

/** A comment explains a rule and may quote a numbered label: only code and text a person reads are checked. */
const isComment = (line: string) => /^\s*(?:\/\/|\/\*|\*)/.test(line);

const files = FOLDERS.flatMap(sourceFiles).filter((file) => !/\.test\.tsx?$/.test(file));
const allowed = (file: string, line: string) => NUMBER_OK.some((entry) => entry.file === file && line.includes(entry.line));

function numberedLabels(): Found[] {
  return files.flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .flatMap((text, at) => (!isComment(text) && NUMBERED_LABEL.test(text) && !allowed(file, text) ? [{ file, line: at + 1, text: text.trim().slice(0, 120) }] : [])),
  );
}

describe("the admin's labels (HSA-538)", () => {
  it("find the files to check, and leave the tests out", () => {
    expect(files.length).toBeGreaterThan(80);
    expect(files.some((file) => file.endsWith(".test.tsx"))).toBe(false);
  });

  it("name no repeated item by its row number", () => {
    expect(numberedLabels()).toEqual([]);
  });

  it("allow each kept number by one line, and every allowed line still exists", () => {
    for (const entry of NUMBER_OK) {
      const text = readFileSync(entry.file, "utf8");
      expect(text.includes(entry.line), `${entry.file}: ${entry.line}`).toBe(true);
    }
  });

  it("catch what it is for", () => {
    const planted = [
      "label={`Date as written of member ${index + 1}`}",
      "name={`credit ${index + 1}`}",
      "<TextEditor label={`Text of note ${i + 1}`} />",
      "aria-label={`Keep outside ID ${at + 1}${of}`}",
      "Description of rendition {number} (needed)",
      "label={`Passage at line ${number} of ${variantName(variant)}`}",
      // HSA-541: a row number with no word before it, and from a row's own index.
      "label={`Line ${row.index + 1}`}",
      "aria-label={`${index + 1}. ${title}`}",
      "name={String(i + 1)}",
    ];
    for (const bad of planted) expect(NUMBERED_LABEL.test(bad), bad).toBe(true);
    const fine = ["rowKey={`name-${index}`}", "key={`place-${next + 1}`}", "label={`Who ${name} is`}", "`${count} ${count === 1 ? 'change' : 'changes'}`", "id={`${id}-${index}`}"];
    for (const ok of fine) expect(NUMBERED_LABEL.test(ok), ok).toBe(false);
  });
});
