// The search module's one fold; a relative path, because the import runs this under Node.
// eslint-disable-next-line no-restricted-imports
import { foldName } from "../../fold-name.ts";
import { duplicates, idsIn, listWords, whereIn, type Check, type Violation } from "./types.ts";

/** The work rules of architecture 3.2: 17 and 18. */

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
