import { baseSlug } from "../addresses/slugs.ts";
import { findOrderTies } from "../shows/show-times.ts";
import { duplicates, idsIn, listWords, whereIn, type Check, type RuleDb, type Violation } from "./types.ts";

/** The show rules of architecture 3.2: 5, 6, 8 (shows), 10 and 16. */

/** Rule 5: shows that tie on date and time have distinct orders. The check is `findOrderTies`. */
export const orderOnDate: Check = async (db, scope) => {
  const ids = idsIn(scope, "Show", "edited");
  return (await findOrderTies(db, ids)).map((message) => ({ rule: 5, record: "Show", message }));
};

/** Rule 6: a show with a place uses one of the place's names (the database keeps it the place's own). */
export const showPlaceName: Check = async (db, scope) => {
  const ids = idsIn(scope, "Show", "edited");
  const shows = await db.show.findMany({ where: { ...whereIn("id", ids), placeId: { not: null }, placeNameId: null }, select: { id: true } });
  return shows.map((show) => ({
    rule: 6,
    record: `Show ${show.id}`,
    message: `Show ${show.id} has a place but no place name: choose one of the place's names.`,
  }));
};

/**
 * Rule 6, the default: a show that gets a place and no name takes the place's latest name. The
 * save calls it before it writes a show; a value the edit gives is kept.
 */
export async function fillPlaceName(db: RuleDb, type: string, values: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (type !== "Show" || !("placeId" in values) || "placeNameId" in values) return values;
  const placeId = values.placeId;
  if (typeof placeId !== "number") return { ...values, placeNameId: null };
  const latest = await db.placeName.findFirst({ where: { placeId }, orderBy: { position: "desc" }, select: { id: true } });
  return { ...values, placeNameId: latest?.id ?? null };
}

/** Rule 10: an event kind only on a show with an event name. */
export const eventKindNeedsName: Check = async (db, scope) => {
  const ids = idsIn(scope, "Show", "edited");
  const shows = await db.show.findMany({
    where: { ...whereIn("id", ids), eventKindId: { not: null }, OR: [{ eventName: null }, { eventName: "" }] },
    select: { id: true },
  });
  return shows.map((show) => ({ rule: 10, record: `Show ${show.id}`, message: `Show ${show.id} has an event kind but no event name: give the event name, or clear the kind.` }));
};

/** Rule 16: the acts on one show's bill have distinct positions. */
export const billPositions: Check = async (db, scope) => {
  const rows = await db.billEntry.findMany({ where: whereIn("showId", idsIn(scope, "Show")), select: { id: true, showId: true, position: true } });
  return [...duplicates(rows, (row) => `${row.showId}:${row.position}`).values()].map((group) => ({
    rule: 16,
    record: `Show ${group[0].showId}`,
    message: `Show ${group[0].showId} has ${group.length} acts at bill position ${group[0].position} (bill rows ${listWords(group.map((row) => row.id))}): give each a position of its own.`,
  }));
};

/** The record types whose slug follows their name. */
const NAMED = ["work", "band", "person", "source"] as const;

/**
 * Rule 8 in stored data: every record with a page has a slug, and a show's slug starts with its
 * date and label. The save sets slugs itself (`followSlug`), so this finds what it never saw.
 */
export const slugsFollowRule: Check = async (db, scope) => {
  const out: Violation[] = [];
  const shows = await db.show.findMany({
    where: whereIn("id", idsIn(scope, "Show", "edited")),
    select: { id: true, slug: true, dateYear: true, dateMonth: true, dateDay: true, timeLabel: true },
  });
  for (const { id, slug, ...facts } of shows) {
    const base = baseSlug({ kind: "Show", band: null, ...facts });
    if (slug === null || (base !== null && !slug.startsWith(base))) {
      out.push({ rule: 8, record: `Show ${id}`, message: `Show ${id} has the slug ${slug ?? "(none)"}; its date and label give ${base ?? "none"}.` });
    }
  }
  for (const kind of NAMED) {
    const type = kind[0].toUpperCase() + kind.slice(1);
    const delegate = db[kind] as unknown as { findMany(args: object): Promise<Array<{ id: number }>> };
    for (const row of await delegate.findMany({ where: { ...whereIn("id", idsIn(scope, type, "edited")), slug: null }, select: { id: true } })) {
      out.push({ rule: 8, record: `${type} ${row.id}`, message: `${type} ${row.id} has no slug.` });
    }
  }
  // A place is left out: its slug follows its latest public name, and a place may have none.
  return out;
};
