import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { sharedTitleSlugWords } from "@/lib/data/labels/work-title";
import { PUBLIC_MAIN_PLACE_NAME, mainNameOf } from "@/lib/data/places/main-name";
import { isAlbumKind } from "@/lib/data/sources/album";
import { visibleWhere } from "@/lib/data/visibility/where";
import { AppError } from "@/lib/errors";
import { isHunterKey } from "@/lib/people/hunter";
import { keepOldPath } from "./keep-old";
import { addressOf } from "./paths";
import { showPlaceFacts, type PlaceStep } from "./show-place";
import { baseSlug, slugFor, slugify, type ShowTie, type SlugFacts, type SlugKind } from "./slugs";

/**
 * The save's side of the slug rule (HSA-299): read what a record's slug
 * follows, set the slug again when that changed, and keep the old path in `Address` in the same
 * transaction.
 */

export interface Current {
  slug: string | null;
  facts: SlugFacts;
  /** A work only: true when another work shares its title. */
  sharesTitle?: boolean;
}

/** One step of a place chain, read from the database. */
const placeStep = (tx: Tx) => async (id: number): Promise<PlaceStep | undefined> => {
  const place = await tx.place.findUnique({ where: { id }, select: { slug: true, parentId: true, placeKind: { select: { name: true } }, ...PUBLIC_MAIN_PLACE_NAME } });
  return place ? { slug: place.slug, name: mainNameOf(place), parentId: place.parentId, kind: place.placeKind?.name ?? null } : undefined;
};

const name = (row: { slug: string | null; name: string } | null, kind: Exclude<SlugKind, "Show">): Current | null =>
  row ? { slug: row.slug, facts: { kind, name: row.name } } : null;

/** The other works whose title gives the same slug stem as this title, each with its slug. */
async function titleSharers(tx: Tx, id: number, title: string): Promise<Array<{ id: number; slug: string | null; title: string }>> {
  const stem = slugify(title);
  const rows = await tx.work.findMany({
    where: { NOT: { id }, OR: [{ slug: { startsWith: stem } }, { title: { equals: title, mode: "insensitive" } }] },
    select: { id: true, slug: true, title: true },
    orderBy: { id: "asc" },
  });
  return rows.filter((row) => slugify(row.title) === stem);
}

/**
 * The works that share the title of work `id` and still hold the bare slug of that title: each is
 * set again by item 188 (Hunter's song keeps it), and a changed one keeps its old address.
 */
async function unbareSharers(tx: Tx, id: number): Promise<void> {
  const work = await tx.work.findUnique({ where: { id }, select: { title: true } });
  if (!work) return;
  const stem = slugify(work.title);
  for (const other of await titleSharers(tx, id, work.title)) {
    if (other.slug === stem) await followSlug(tx, "Work", other.id, undefined);
  }
}

/** The stored slug of a record and the facts its slug follows. Null when the record is gone. */
export async function currentOf(tx: Tx, kind: SlugKind, id: number): Promise<Current | null> {
  const where = { id };
  switch (kind) {
    case "Show": {
      const show = await tx.show.findUnique({
        where,
        select: { slug: true, dateYear: true, dateMonth: true, dateDay: true, timeLabel: true, placeId: true, band: { select: { slug: true, name: true } } },
      });
      if (!show) return null;
      const { slug, band, placeId, ...date } = show;
      return { slug, facts: { kind, ...date, band: band?.slug ?? band?.name ?? null, ...(await showPlaceFacts(placeId, placeStep(tx))) } };
    }
    case "Work": {
      const work = await tx.work.findUnique({
        where,
        select: {
          slug: true,
          title: true,
          traditional: true,
          workKind: { select: { name: true } },
          // Public credits of the work itself: a private credit or person never reaches a public address.
          credits: { where: { ...visibleWhere("credit"), person: visibleWhere("person"), passageId: null, versionId: null }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { kind: true, role: { select: { name: true } }, person: { select: { key: true, name: true, lastName: true } } } },
        },
      });
      if (!work) return null;
      // Works that share a title add the words of item 188; a title that is alone adds none.
      const shared = (await titleSharers(tx, id, work.title)).length > 0;
      const credits = work.credits.map((c) => ({ role: c.role.name, kind: c.kind, name: c.person.name, lastName: c.person.lastName, isHunter: isHunterKey(c.person.key) }));
      const suffix = shared ? sharedTitleSlugWords({ kind: work.workKind.name, traditional: work.traditional, credits }) : null;
      return { slug: work.slug, facts: { kind, name: work.title, suffix }, sharesTitle: shared };
    }
    case "Source": {
      // Only an album has a page (item 208): any other source gives no name, so it gets no slug.
      const source = await tx.source.findUnique({ where, select: { slug: true, title: true, sourceKind: { select: { name: true } } } });
      return source ? { slug: source.slug, facts: { kind, name: isAlbumKind(source.sourceKind?.name) ? source.title : null } } : null;
    }
    case "Person":
      return name(await tx.person.findUnique({ where, select: { slug: true, name: true } }), kind);
    case "Band": {
      // A band's slug follows its display name when it has one, else its name.
      const band = await tx.band.findUnique({ where, select: { slug: true, name: true, displayName: true } });
      return name(band && { slug: band.slug, name: band.displayName?.trim() || band.name }, kind);
    }
    case "Place": {
      // The main public name (item 194): a private name never shows in an address.
      const place = await tx.place.findUnique({ where, select: { slug: true, ...PUBLIC_MAIN_PLACE_NAME } });
      return place ? { slug: place.slug, facts: { kind, name: mainNameOf(place) } } : null;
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
 * The exceptions: `reclaim`, the records whose old address this record may take back, and
 * `freePaths`, addresses the one-time rename made in the same run (their record moved off them).
 */
export function takenFor(tx: Tx, kind: SlugKind, id: number, reclaim: ReadonlySet<number> = new Set(), freePaths: ReadonlySet<string> = new Set()) {
  return async (slug: string): Promise<boolean> => {
    const other = await delegateOf(tx, kind).findFirst({ where: { slug, NOT: { id } }, select: { id: true } });
    if (other) return true;
    const path = addressOf(kind, slug) as string;
    if (freePaths.has(path)) return false;
    const address = await tx.address.findUnique({ where: { path }, select: { entityId: true } });
    return address !== null && address.entityId !== id && !(address.entityId !== null && reclaim.has(address.entityId));
  };
}

/**
 * Item 188: Hunter's work is always the primary one of a shared title. When its slug is the bare
 * title, it may take that path back from a work that shares the title and held it before. Returns
 * those works' IDs; none for any other record.
 */
export async function reclaimableFor(tx: Tx, kind: SlugKind, id: number, current?: Current | null): Promise<Set<number>> {
  if (kind !== "Work") return new Set();
  const facts = current === undefined ? await currentOf(tx, kind, id) : current;
  if (!facts?.sharesTitle || facts.facts.kind === "Show" || facts.facts.suffix) return new Set();
  const work = await tx.work.findUnique({ where: { id }, select: { title: true } });
  return new Set(work ? (await titleSharers(tx, id, work.title)).map((row) => row.id) : []);
}

/** After a record takes a slug back, its path answers for that record: drop another record's row for it. */
export async function releasePath(tx: Tx, kind: SlugKind, id: number, slug: string): Promise<void> {
  await tx.address.deleteMany({ where: { path: addressOf(kind, slug) as string, NOT: { entityId: id } } });
}

/** What the show that holds a slug has (band, city, venue), as a slug or as an old address. Undefined when unknown. */
function holderFor(tx: Tx, id: number) {
  return async (slug: string): Promise<ShowTie | undefined> => {
    const select = { placeId: true, band: { select: { slug: true, name: true } } } as const;
    let show = await tx.show.findFirst({ where: { slug, NOT: { id } }, select });
    if (!show) {
      const address = await tx.address.findUnique({ where: { path: addressOf("Show", slug) as string }, select: { entityId: true } });
      if (address?.entityId != null) show = await tx.show.findUnique({ where: { id: address.entityId }, select });
    }
    if (!show) return undefined;
    return { band: show.band?.slug ?? show.band?.name ?? null, ...(await showPlaceFacts(show.placeId, placeStep(tx))) };
  };
}

/** The refusal when a shared-title work's slug is taken: the curator types one instead (item 188). */
export function sharedTitleTie(title: string, slug: string): AppError {
  return new AppError("invalid_input", `Another work holds the address "${slug}", and "${title}" shares its title. Type a slug for this work.`);
}

/**
 * Set a record's slug by its rule when what it follows changed (`baseBefore`, from `baseSlugOf`
 * before the write; undefined for a new record) or when it has none. The old path goes into
 * `Address`, pointing at the record, unless `keepOld` is false (a record made in the same call,
 * whose first slug was never public). Returns true when the slug changed.
 */
export async function followSlug(tx: Tx, kind: SlugKind, id: number, baseBefore: string | null | undefined, { keepOld = true } = {}): Promise<boolean> {
  const current = await currentOf(tx, kind, id);
  if (!current) return false;
  if (current.slug !== null && baseBefore !== undefined && baseSlug(current.facts) === baseBefore) return false;
  const reclaim = await reclaimableFor(tx, kind, id, current);
  // Hunter's work comes first (item 188): a sharer that holds the bare title moves off it first.
  if (reclaim.size > 0) await unbareSharers(tx, id);
  const taken = takenFor(tx, kind, id, reclaim);
  // A shared title never takes a number (item 188): on a tie the curator types the slug.
  const base = baseSlug(current.facts);
  if (current.sharesTitle && base !== null && (await taken(base))) throw sharedTitleTie(current.facts.kind === "Show" ? "" : (current.facts.name ?? ""), base);
  const slug = await slugFor(current.facts, taken, kind === "Show" ? holderFor(tx, id) : undefined);
  if (slug === null) {
    // A source that stops being an album loses its slug (item 208). The change holds the old slug, so an undo puts it back.
    if (kind !== "Source" || current.slug === null) return false;
    await tx.source.updateMany({ where: { id }, data: { slug: null } });
    return true;
  }
  const changed = slug !== current.slug;
  if (changed) {
    await delegateOf(tx, kind).updateMany({ where: { id }, data: { slug } });
    if (keepOld) await keepOldPath(tx, kind, id, current.slug, slug);
    if (reclaim.size > 0) await releasePath(tx, kind, id, slug);
  }
  if (kind === "Work") await unbareSharers(tx, id);
  return changed;
}
