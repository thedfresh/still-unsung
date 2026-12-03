import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { visibleWhere } from "@/lib/data/visibility/where";
import { keepOldPath } from "./keep-old";
import { pathFor } from "./paths";
import { baseSlug, slugFor, type SlugFacts, type SlugKind } from "./slugs";

/**
 * The save's side of the slug rule (HSA-299, architecture 3.1 step 4): read what a record's slug
 * follows, set the slug again when that changed, and keep the old path in `Address` in the same
 * transaction.
 */

interface Current {
  slug: string | null;
  facts: SlugFacts;
}

const name = (row: { slug: string | null; name: string } | null, kind: Exclude<SlugKind, "Show">): Current | null =>
  row ? { slug: row.slug, facts: { kind, name: row.name } } : null;

/** The stored slug of a record and the facts its slug follows. Null when the record is gone. */
async function currentOf(tx: Tx, kind: SlugKind, id: number): Promise<Current | null> {
  const where = { id };
  switch (kind) {
    case "Show": {
      const show = await tx.show.findUnique({
        where,
        select: { slug: true, dateYear: true, dateMonth: true, dateDay: true, timeLabel: true, band: { select: { slug: true, name: true } } },
      });
      if (!show) return null;
      const { slug, band, ...date } = show;
      return { slug, facts: { kind, ...date, band: band?.slug ?? band?.name ?? null } };
    }
    case "Work": {
      const work = await tx.work.findUnique({ where, select: { slug: true, title: true } });
      return name(work && { slug: work.slug, name: work.title }, kind);
    }
    case "Source": {
      const source = await tx.source.findUnique({ where, select: { slug: true, title: true } });
      return name(source && { slug: source.slug, name: source.title }, kind);
    }
    case "Person":
      return name(await tx.person.findUnique({ where, select: { slug: true, name: true } }), kind);
    case "Band":
      return name(await tx.band.findUnique({ where, select: { slug: true, name: true } }), kind);
    case "Place": {
      // The latest public name: a private name never shows in an address.
      const place = await tx.place.findUnique({
        where,
        select: { slug: true, names: { where: visibleWhere("placeName"), orderBy: { position: "desc" }, take: 1, select: { name: true } } },
      });
      return place ? { slug: place.slug, facts: { kind, name: place.names[0]?.name ?? null } } : null;
    }
  }
}

/** The base slug a record's facts give now (no tie-breaker). Undefined when the record is gone. */
export async function baseSlugOf(tx: Tx, kind: SlugKind, id: number): Promise<string | null | undefined> {
  const current = await currentOf(tx, kind, id);
  return current ? baseSlug(current.facts) : undefined;
}

/**
 * True when a slug is not free for this record: another record of the family has it, or it is an
 * old address of another record or of a deleted one (rule 8: such a path is never given away).
 */
function takenFor(tx: Tx, kind: SlugKind, id: number) {
  return async (slug: string): Promise<boolean> => {
    const other = await delegateOf(tx, kind).findFirst({ where: { slug, NOT: { id } }, select: { id: true } });
    if (other) return true;
    const address = await tx.address.findUnique({ where: { path: pathFor(kind, slug) as string }, select: { entityId: true } });
    return address !== null && address.entityId !== id;
  };
}

/** The band (slug or name) of the show that holds a slug, as a slug or as an old address. Undefined when unknown. */
function holderBandFor(tx: Tx, id: number) {
  return async (slug: string): Promise<string | null | undefined> => {
    const select = { band: { select: { slug: true, name: true } } } as const;
    let show: { band: { slug: string | null; name: string } | null } | null = await tx.show.findFirst({ where: { slug, NOT: { id } }, select });
    if (!show) {
      const address = await tx.address.findUnique({ where: { path: pathFor("Show", slug) as string }, select: { entityId: true } });
      if (address?.entityId != null) show = await tx.show.findUnique({ where: { id: address.entityId }, select });
    }
    return show ? (show.band?.slug ?? show.band?.name ?? null) : undefined;
  };
}

/**
 * Set a record's slug by its rule when what it follows changed (`baseBefore`, from `baseSlugOf`
 * before the write; undefined for a new record) or when it has none. The old path goes into
 * `Address`, pointing at the record. Returns true when the slug changed.
 */
export async function followSlug(tx: Tx, kind: SlugKind, id: number, baseBefore: string | null | undefined): Promise<boolean> {
  const current = await currentOf(tx, kind, id);
  if (!current) return false;
  if (current.slug !== null && baseBefore !== undefined && baseSlug(current.facts) === baseBefore) return false;
  const slug = await slugFor(current.facts, takenFor(tx, kind, id), kind === "Show" ? holderBandFor(tx, id) : undefined);
  if (slug === null || slug === current.slug) return false;
  await delegateOf(tx, kind).updateMany({ where: { id }, data: { slug } });
  await keepOldPath(tx, kind, id, current.slug, slug);
  return true;
}
