// The search module's one fold; a relative path, because the import runs this under Node.
// eslint-disable-next-line no-restricted-imports
import { foldName } from "../../fold-name.ts";
import { duplicates, idsIn, listWords, whereIn, type Check, type Violation } from "./types.ts";

/** The save rules on works (`SAVE_RULES`): 17 and 18; and rule 27, where a version's words are taken from. */

/** Rule 17 (item 123): a credit on a passage also names the work, and the passage is that work's. */
export const creditPassage: Check = async (db, scope) => {
  const credits = idsIn(scope, "Credit");
  const passages = idsIn(scope, "Passage");
  const where = credits === "all" ? {} : { OR: [whereIn("id", credits), whereIn("passageId", passages === "all" ? [] : passages)] };
  const rows = await db.credit.findMany({
    where: { ...where, passageId: { not: null } },
    select: { id: true, workId: true, passageId: true, passage: { select: { workId: true } } },
  });
  return rows.flatMap((credit): Violation[] => {
    const record = `Credit ${credit.id}`;
    if (credit.workId === null) {
      return [{ rule: 17, record, message: `Credit ${credit.id}: a credit for a passage must also name the work that the passage belongs to.` }];
    }
    if (credit.passage && credit.passage.workId !== credit.workId) {
      return [{ rule: 17, record, message: `Credit ${credit.id}: passage ${credit.passageId} belongs to another work, not work ${credit.workId}. Choose a passage of the credited work.` }];
    }
    return [];
  });
};

/** Item 142: the problem with a work's names, or null. Shown other names must be among its other names. */
export function shownNamesProblem(row: { otherNames?: unknown; shownOtherNames?: unknown }): string | null {
  const names = Array.isArray(row.otherNames) ? (row.otherNames as string[]) : [];
  const shown = Array.isArray(row.shownOtherNames) ? (row.shownOtherNames as string[]) : [];
  const missing = [...new Set(shown.filter((name) => !names.includes(name)))];
  return missing.length === 0 ? null : `Shown other names must also be other names: ${missing.join(", ")}.`;
}

/**
 * Rule 18 (items 76, 142): a work's shown other names are among its other names; a match spelling
 * belongs to one work only, folded as search folds it; a display version is a version of the work.
 */
export const workNames: Check = async (db, scope) => {
  const ids = idsIn(scope, "Work");
  const wanted = ids === "all" ? null : new Set(ids);
  const out: Violation[] = [];
  const works = await db.work.findMany({
    where: whereIn("id", ids),
    select: { id: true, otherNames: true, shownOtherNames: true, displayVersion: { select: { id: true, workId: true } } },
  });
  for (const work of works) {
    const problem = shownNamesProblem(work);
    if (problem) out.push({ rule: 18, record: `Work ${work.id}`, message: `Work ${work.id}: ${problem}` });
    if (work.displayVersion && work.displayVersion.workId !== work.id) {
      out.push({ rule: 18, record: `Work ${work.id}`, message: `Work ${work.id}: its display version ${work.displayVersion.id} is a version of another work.` });
    }
  }
  // Every work with a match spelling: a small list, read whole so a clash with any work is found.
  const spelled = await db.work.findMany({ where: { NOT: { matchSpellings: { isEmpty: true } } }, select: { id: true, matchSpellings: true } });
  const pairs = spelled.flatMap((work) => [...new Set(work.matchSpellings.map(foldName))].map((key) => ({ key, work })));
  for (const group of duplicates(pairs, (pair) => pair.key).values()) {
    if (wanted && !group.some((pair) => wanted.has(pair.work.id))) continue;
    const workIds = group.map((pair) => pair.work.id);
    // The spelling itself is private (item 142): the words name the works only.
    out.push({ rule: 18, record: `Work ${workIds[0]}`, message: `Works ${listWords(workIds)} share a match spelling: a match spelling belongs to one work only.` });
  }
  return out;
};

/** The fields of rule 27 on one version. */
interface WordsFromRow {
  versionOf: string;
  wordsFrom: string | null;
  wordsSourceId: number | null;
  wordsPlace: string | null;
}

/**
 * HSA-366: the problem with where a version's words are taken from, or null. Only a words version
 * says it. A book names its source (the page is optional). His performances name no source and
 * no page: recordings support them as VERSION_WORDING citations. A source or a page needs a book.
 */
export function wordsFromProblem(row: WordsFromRow): string | null {
  const hasSource = row.wordsSourceId !== null;
  const hasPlace = row.wordsPlace !== null;
  if (row.versionOf !== "WORDS") {
    return row.wordsFrom !== null || hasSource || hasPlace ? "only a words version says where its words are taken from; a tune version has no book or page." : null;
  }
  // The kind of the named source is deliberately left unchecked: any source can be the book.
  if (row.wordsFrom === "BOOK") return hasSource ? null : "its words are taken from a book, so it must name the book.";
  if (row.wordsFrom === "PERFORMANCES") {
    return hasSource || hasPlace ? "its words are taken from his performances, so it names no book and no page. Cite the recordings instead." : null;
  }
  return hasSource || hasPlace ? "a book or a page is given only when its words are taken from a book." : null;
}

/** Rule 27 (HSA-366): a version's words are taken from a book that it names, or from his performances with no book. */
export const versionWordsFrom: Check = async (db, scope) => {
  const ids = idsIn(scope, "Version");
  const versions = await db.version.findMany({
    where: { ...whereIn("id", ids), OR: [{ wordsFrom: { not: null } }, { wordsSourceId: { not: null } }, { wordsPlace: { not: null } }] },
    select: { id: true, versionOf: true, wordsFrom: true, wordsSourceId: true, wordsPlace: true },
  });
  return versions.flatMap((version): Violation[] => {
    const problem = wordsFromProblem(version);
    return problem ? [{ rule: 27, record: `Version ${version.id}`, message: `Version ${version.id}: ${problem}` }] : [];
  });
};

/** Rule 39 (HSA-455): a content row of a source names a version of its own work, or none. */
export const contentVersionWork: Check = async (db, scope) => {
  const rows = await db.sourceWork.findMany({
    where: { ...whereIn("id", idsIn(scope, "SourceWork")), versionId: { not: null } },
    select: { id: true, sourceId: true, workId: true, version: { select: { workId: true, name: true } } },
  });
  return rows.flatMap((row): Violation[] =>
    row.version && row.version.workId !== row.workId
      ? [{ rule: 39, record: `Source ${row.sourceId}`, message: `Source ${row.sourceId}: the version "${row.version.name}" is a version of another work, not of the content's work ${row.workId}. Choose a version of the content's own work.` }]
      : [],
  );
};
