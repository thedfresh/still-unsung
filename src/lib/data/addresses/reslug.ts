import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { currentOf, reclaimableFor, releasePath, takenFor } from "./follow";
import { keepOldPath } from "./keep-old";
import { addressOf } from "./paths";
import { baseSlug, SLUG_KINDS, type SlugKind } from "./slugs";

/**
 * One-time re-slug of the records whose stored slug no longer follows the slug rule (item 175,
 * HSA-479): punctuation removed, and works that share a title as item 188 says (HSA-499). Each changed record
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

/** True when a record other than `entityId` holds `path` as its current path. */
async function pathHeldByOther(tx: Tx, path: string, entityId: number | null): Promise<boolean> {
  for (const kind of SLUG_KINDS) {
    const prefix = addressOf(kind, "x")?.slice(0, -1);
    if (!prefix || !path.startsWith(prefix)) continue;
    const holder = await delegateOf(tx, kind).findFirst({ where: { slug: path.slice(prefix.length) }, select: { id: true } });
    if (holder && holder.id !== entityId) return true;
  }
  return false;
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
 * 2. A work that shares its title takes the slug of item 188 when its slug starts with the title:
 *    `stagger-lee-lloyd-price` becomes `stagger-lee-price`, and Hunter's `stagger-lee` stays.
 */
async function targetSlug(tx: Tx, kind: SlugKind, id: number): Promise<string | null> {
  const current = await currentOf(tx, kind, id);
  if (!current || current.slug === null) return null;
  const { facts } = current;
  const plain = facts.kind === "Show" ? facts : { ...facts, suffix: null };
  const newStem = baseSlug(plain);
  const oldStem = baseSlug(plain, oldSlugify);
  if (newStem === null || oldStem === null) return null;
  let target = current.slug;
  if (newStem !== oldStem && startsWithStem(target, oldStem) && !startsWithStem(target, newStem)) {
    target = newStem + target.slice(oldStem.length);
  }
  if (current.sharesTitle && startsWithStem(target, newStem)) target = baseSlug(facts) ?? target;
  return target === current.slug ? null : target;
}

/**
 * Set again every record whose stored slug has a name part that breaks the rule, and return each
 * slug that changed, in order, with the records that other changes moved. A shared-title work whose
 * new slug is taken keeps its slug and goes into `ties`, with the slug it wanted, for the curator.
 */
export async function reslugRecords(tx: Tx, kinds: readonly SlugKind[] = SLUG_KINDS, ties: SlugChange[] = []): Promise<SlugChange[]> {
  const before = await slugsOf(tx, kinds);
  // The paths this run kept. A record may take one when a later record of the run gave it up.
  const made = new Set<string>();
  const tied = new Map<string, SlugChange>();
  // A target may be held by a record that moves later in the run, so run until nothing moves.
  for (let pass = 0; pass < 5; pass += 1) {
    let moved = false;
    for (const { kind, id } of before.values()) {
      let target = await targetSlug(tx, kind, id);
      if (target === null) continue;
      const reclaim = await reclaimableFor(tx, kind, id);
      const taken = takenFor(tx, kind, id, reclaim, made);
      const stem = target;
      const slug = (await delegateOf(tx, kind).findUnique({ where: { id }, select: { slug: true } }))?.slug;
      // A shared title never takes a number (item 188): a tie is listed, and the record keeps its slug.
      if ((await currentOf(tx, kind, id))?.sharesTitle && (await taken(target))) {
        tied.set(`${kind}:${id}`, { kind, id, from: (slug as string | null) ?? null, to: target });
        continue;
      }
      tied.delete(`${kind}:${id}`);
      for (let n = 2; await taken(target); n += 1) target = `${stem}-${n}`;
      if (target === slug) continue;
      await delegateOf(tx, kind).updateMany({ where: { id }, data: { slug: target } });
      await keepOldPath(tx, kind, id, slug, target);
      if (reclaim.size > 0) await releasePath(tx, kind, id, target);
      const path = typeof slug === "string" ? addressOf(kind, slug) : null;
      if (path) made.add(path);
      moved = true;
    }
    if (!moved) break;
  }
  ties.push(...tied.values());
  // A kept path that another record of the run now holds as its slug forwards nowhere: drop it.
  for (const path of made) {
    const row = await tx.address.findUnique({ where: { path }, select: { entityId: true } });
    if (row && (await pathHeldByOther(tx, path, row.entityId))) await tx.address.delete({ where: { path } });
  }
  const after = await slugsOf(tx, kinds);
  return [...after.values()].flatMap(({ kind, id, slug }) => {
    const was = before.get(`${kind}:${id}`)?.slug ?? null;
    return was === slug ? [] : [{ kind, id, from: was, to: slug }];
  });
}
