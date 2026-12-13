import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { currentOf, takenFor } from "./follow";
import { keepOldPath } from "./keep-old";
import { baseSlug, SLUG_KINDS, type SlugKind } from "./slugs";

/**
 * One-time re-slug of the records whose stored slug no longer follows the slug rule (item 175,
 * HSA-479): punctuation removed, works that share a title with their kind. Each changed record
 * keeps its old address through `followSlug`. Call it in one transaction; the caller decides
 * whether to commit it (the script's dry run rolls it back).
 */

/** One slug the run changed. */
export interface SlugChange {
  kind: SlugKind;
  id: number;
  from: string | null;
  to: string | null;
}

/** Every stored slug of the kinds, by kind and id. */
async function slugsOf(tx: Tx, kinds: readonly SlugKind[]): Promise<Map<string, { kind: SlugKind; id: number; slug: string | null }>> {
  const out = new Map<string, { kind: SlugKind; id: number; slug: string | null }>();
  for (const kind of kinds) {
    for (const row of await delegateOf(tx, kind).findMany({ select: { id: true, slug: true }, orderBy: { id: "asc" } })) {
      out.set(`${kind}:${row.id}`, { kind, id: row.id as number, slug: row.slug as string | null });
    }
  }
  return out;
}

/** The slug rule before item 175: each run of punctuation, spaces or dashes became one dash. */
const oldSlugify = (text: string): string =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** True when a stored slug is the stem, or the stem with a tail after a dash. */
const startsWithStem = (slug: string, stem: string): boolean => slug === stem || slug.startsWith(`${stem}-`);

/**
 * The slug the one-time run gives a record, or null to leave it alone. It changes only the name
 * part of the stored slug, for the two reasons of item 175, and keeps the rest (a place keeps its
 * city and state). A slug that does not start with the old or the new name part came from another
 * name (a legacy slug): it stays.
 *
 * 1. The name part was made with the old rule (`toad-s-place-new-haven-ct`): it takes the new rule.
 * 2. A work that shares its title and holds the bare slug of that title (or that slug with a
 *    number) takes its kind. A shared title with a distinct slug keeps it.
 */
async function targetSlug(tx: Tx, kind: SlugKind, id: number): Promise<string | null> {
  const current = await currentOf(tx, kind, id);
  if (!current || current.slug === null) return null;
  const { facts } = current;
  const plain = facts.kind === "Show" ? facts : { ...facts, sharedKind: null };
  const newStem = baseSlug(plain);
  const oldStem = baseSlug(plain, oldSlugify);
  if (newStem === null || oldStem === null) return null;
  let target = current.slug;
  if (newStem !== oldStem && startsWithStem(target, oldStem) && !startsWithStem(target, newStem)) {
    target = newStem + target.slice(oldStem.length);
  }
  if (facts.kind !== "Show" && facts.sharedKind) {
    const bare = new RegExp(`^${newStem.replace(/[^a-z0-9-]/g, "")}(-\\d+)?$`);
    if (bare.test(target)) target = baseSlug(facts) ?? target;
  }
  return target === current.slug ? null : target;
}

/**
 * Set again every record whose stored slug has a name part that breaks the rule, and return each
 * slug that changed, in order, with the records that other changes moved.
 */
export async function reslugRecords(tx: Tx, kinds: readonly SlugKind[] = SLUG_KINDS): Promise<SlugChange[]> {
  const before = await slugsOf(tx, kinds);
  for (const { kind, id, slug } of before.values()) {
    let target = await targetSlug(tx, kind, id);
    if (target === null) continue;
    const taken = takenFor(tx, kind, id);
    const stem = target;
    for (let n = 2; await taken(target); n += 1) target = `${stem}-${n}`;
    await delegateOf(tx, kind).updateMany({ where: { id }, data: { slug: target } });
    await keepOldPath(tx, kind, id, slug, target);
  }
  const after = await slugsOf(tx, kinds);
  return [...after.values()].flatMap(({ kind, id, slug }) => {
    const was = before.get(`${kind}:${id}`)?.slug ?? null;
    return was === slug ? [] : [{ kind, id, from: was, to: slug }];
  });
}
