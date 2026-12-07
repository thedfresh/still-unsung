import { foldName } from "@/lib/fold-name";

/**
 * The names a merge keeps (HSA-403): the record that goes leaves its name, and its own other
 * names, on the record that stays, so search still finds it by the old name. Pure, so the merge's
 * edits and its review read one rule.
 */

/** The field of a type's own name, and its lists of other names. A band and a place have none: a place's names move as rows. */
const NAME_FIELDS: Readonly<Record<string, { own: string; lists: readonly string[] }>> = {
  Work: { own: "title", lists: ["otherNames", "shownOtherNames", "matchSpellings"] },
  Person: { own: "name", lists: ["otherNames"] },
  Source: { own: "title", lists: ["otherNames"] },
};

const listOf = (row: Record<string, unknown>, field: string): string[] => (Array.isArray(row[field]) ? (row[field] as string[]) : []);
const textOf = (row: Record<string, unknown>, field: string): string => (typeof row[field] === "string" ? (row[field] as string).trim() : "");

/** `names` with each of `more` added once, folded as search folds it; a name in `skip` is not added. */
function joined(names: readonly string[], more: readonly string[], skip: ReadonlySet<string>): string[] {
  const seen = new Set([...skip, ...names.map(foldName)]);
  const out = [...names];
  for (const name of more.map((n) => n.trim())) {
    const key = foldName(name);
    if (name === "" || key === "" || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/**
 * The survivor's lists of other names after the merge: the loser's name, then its other names,
 * after the survivor's own. A shown other name stays shown, and a match spelling stays one. A name
 * the survivor already has, or its own name, is not added twice. Only the lists that change; null
 * when none does, or when the type has no other names.
 */
export function mergedNames(type: string, loser: Record<string, unknown>, survivor: Record<string, unknown>): Record<string, string[]> | null {
  const fields = NAME_FIELDS[type];
  if (!fields) return null;
  const own = new Set([foldName(textOf(survivor, fields.own))]);
  const out: Record<string, string[]> = {};
  const otherNames = joined(listOf(survivor, "otherNames"), [textOf(loser, fields.own), ...listOf(loser, "otherNames")], own);
  if (otherNames.length !== listOf(survivor, "otherNames").length) out.otherNames = otherNames;
  if (fields.lists.includes("shownOtherNames")) {
    // A shown name must be one of the other names (rule 18), with the same spelling.
    const kept = new Set(otherNames);
    const shown = joined(listOf(survivor, "shownOtherNames"), listOf(loser, "shownOtherNames"), own).filter((name) => kept.has(name));
    if (shown.length !== listOf(survivor, "shownOtherNames").length) out.shownOtherNames = shown;
  }
  if (fields.lists.includes("matchSpellings")) {
    const spellings = joined(listOf(survivor, "matchSpellings"), listOf(loser, "matchSpellings"), new Set());
    if (spellings.length !== listOf(survivor, "matchSpellings").length) out.matchSpellings = spellings;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** The names the merge adds to the survivor's other names, for the review: the new ones only. */
export function addedNames(type: string, loser: Record<string, unknown>, survivor: Record<string, unknown>): string[] {
  const after = mergedNames(type, loser, survivor)?.otherNames ?? [];
  return after.slice(listOf(survivor, "otherNames").length);
}
