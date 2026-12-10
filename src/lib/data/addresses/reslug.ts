import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { baseSlugOf, followSlug } from "./follow";
import { SLUG_KINDS, type SlugKind } from "./slugs";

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

/** True when a stored slug is the base slug, or the base with a tie-breaker after it. */
const followsBase = (slug: string | null, base: string): boolean => slug !== null && (slug === base || slug.startsWith(`${base}-`));

/**
 * Set again every record whose stored slug does not start with the slug its facts give now, and
 * return each slug that changed, in order, with the records that other changes moved (a work that
 * shared a title with a changed one).
 */
export async function reslugRecords(tx: Tx, kinds: readonly SlugKind[] = SLUG_KINDS): Promise<SlugChange[]> {
  const before = await slugsOf(tx, kinds);
  for (const { kind, id, slug } of before.values()) {
    const base = await baseSlugOf(tx, kind, id);
    if (base === null || base === undefined || followsBase(slug, base)) continue;
    await followSlug(tx, kind, id, undefined);
  }
  const after = await slugsOf(tx, kinds);
  return [...after.values()].flatMap(({ kind, id, slug }) => {
    const was = before.get(`${kind}:${id}`)?.slug ?? null;
    return was === slug ? [] : [{ kind, id, from: was, to: slug }];
  });
}
