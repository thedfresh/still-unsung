import type { PrismaClient } from "@/generated/prisma/client";
import { placeNameUse } from "@/lib/data/places/name-use";
import { describeTarget } from "@/lib/data/shows/review-map";
import { MENTION_TARGET_SELECT } from "@/lib/data/shows/review-queries";
import { nameInUseWords } from "@/lib/data/wording/places";

/**
 * What a delete of a place name would take that the place editor never shows (HSA-245): the
 * name's outside IDs, and the mentions of the name on other records (a reference points at the
 * name). `withParts` takes them with the name, and the other record would lose its mention
 * without a word. Like rule 36 for a show, the delete is refused while any is left.
 */
type Db = Pick<PrismaClient, "externalId" | "reference" | "placeName" | "show">;

export interface PlaceNameLinks {
  outsideIds: number;
  /** Each record that mentions the name, named by where it is. */
  mentionedOn: string[];
}

/** The outside IDs and the incoming mentions of each name. A fixed number of queries. */
export async function placeNameLinks(db: Db, nameIds: readonly number[]): Promise<Map<number, PlaceNameLinks>> {
  const [ids, mentions] = await Promise.all([
    db.externalId.findMany({ where: { entityId: { in: [...nameIds] } }, orderBy: { id: "asc" }, select: { entityId: true } }),
    db.reference.findMany({ where: { toId: { in: [...nameIds] } }, orderBy: { id: "asc" }, select: { toId: true, from: { select: MENTION_TARGET_SELECT } } }),
  ]);
  return new Map(
    nameIds.map((nameId) => [
      nameId,
      {
        outsideIds: ids.filter((row) => row.entityId === nameId).length,
        mentionedOn: mentions.filter((row) => row.toId === nameId).map((row) => describeTarget(row.from).name),
      },
    ]),
  );
}

/**
 * The refusal of a name's delete, in words; null when it can go. Blocked by a show that uses the
 * name (a show with no name of its own counts under the latest name, `nameUse`), an outside ID or
 * a mention. The editor's name card says the same words (`nameInUseWords`).
 */
export async function placeNameInUseRefusal(db: Db, nameId: number): Promise<string | null> {
  const name = await db.placeName.findUnique({ where: { id: nameId }, select: { name: true, placeId: true } });
  if (!name) return null;
  const [uses, links] = await Promise.all([placeNameUse(db, name.placeId), placeNameLinks(db, [nameId])]);
  const use = uses.find((u) => u.nameId === nameId);
  return nameInUseWords(name.name, { shows: use?.shows ?? 0, unnamed: use?.unnamed ?? 0, outsideIds: links.get(nameId)?.outsideIds ?? 0, mentionedOn: links.get(nameId)?.mentionedOn ?? [] });
}
