import type { Prisma } from "@/generated/prisma/client";
// A relative path with the extension: the import script runs under Node, which has no "@/" alias.
import { parseShowDate, readLinks, type Wikilink } from "../wikilinks.ts";
import { orderedShowIds } from "./order/show-order.ts";

/** A Prisma client or a transaction: both give the same reads and writes. */
export type BacklinkDb = Pick<Prisma.TransactionClient, "show" | "work" | "band" | "person" | "placeName" | "source" | "guidePage" | "backlink">;

/** Where a text lives: a note, a guide page or the page text of a record. */
export type BacklinkSource = { fromNoteId: number } | { fromGuidePageId: number } | { fromEntityId: number };

export type BacklinkTarget = { toEntityId: number } | { url: string };

/** The ID of the record a wikilink names, or null when no record matches (it then has no row). */
async function resolveWikilink(db: BacklinkDb, link: Wikilink): Promise<number | null> {
  const same = { equals: link.target, mode: "insensitive" as const };
  switch (link.kind) {
    case "show": {
      const date = parseShowDate(link.target);
      if (!date) return null;
      const [first] = await orderedShowIds(db, {
        dateYear: date.year,
        dateMonth: date.month,
        dateDay: date.day,
        ...(date.label ? { timeLabel: { equals: date.label, mode: "insensitive" as const } } : {}),
      });
      return first ?? null;
    }
    case "work":
      return (await db.work.findFirst({ where: { title: same }, orderBy: { id: "asc" }, select: { id: true } }))?.id ?? null;
    case "band":
      return (await db.band.findFirst({ where: { name: same }, orderBy: { id: "asc" }, select: { id: true } }))?.id ?? null;
    case "person":
      return (await db.person.findFirst({ where: { name: same }, orderBy: { id: "asc" }, select: { id: true } }))?.id ?? null;
    case "place":
      return (await db.placeName.findFirst({ where: { name: same }, orderBy: { position: "desc" }, select: { placeId: true } }))?.placeId ?? null;
    case "source":
      return (await db.source.findFirst({ where: { title: same }, orderBy: { id: "asc" }, select: { id: true } }))?.id ?? null;
    case "guide":
      return (await db.guidePage.findFirst({ where: { slug: link.target.toLowerCase() }, select: { id: true } }))?.id ?? null;
  }
}

/**
 * The backlink rows a text gives: one for each record its wikilinks name and one for each
 * external URL, with no repeats (item 52). A link that names no record gives no row.
 */
export async function backlinkTargets(db: BacklinkDb, body: string): Promise<BacklinkTarget[]> {
  const { wikilinks, urls } = readLinks(body);
  const ids = new Set<number>();
  for (const link of wikilinks) {
    const id = await resolveWikilink(db, link);
    if (id !== null) ids.add(id);
  }
  const targets: BacklinkTarget[] = [...ids].map((toEntityId) => ({ toEntityId }));
  for (const url of new Set(urls)) targets.push({ url });
  return targets;
}

/**
 * Rewrite the backlink rows of one text: remove the old rows, then write the rows of its
 * current body. Call it in the transaction that writes the text. A delete needs no call: the
 * rows go with the text (`onDelete: Cascade`).
 */
export async function rewriteBacklinks(db: BacklinkDb, from: BacklinkSource, body: string): Promise<void> {
  await db.backlink.deleteMany({ where: from });
  const targets = await backlinkTargets(db, body);
  if (targets.length === 0) return;
  await db.backlink.createMany({ data: targets.map((target) => ({ ...from, ...target })) });
}
