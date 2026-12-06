import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { nameUse, type NameUse } from "@/lib/places/name-use";

/**
 * How each name of a place is in use, for the place editor and the save's refusal to remove a name
 * (HSA-245). Every show at the place counts, private ones too; a show with no name of its own counts
 * under the latest name, as on the public page (`nameUse`). One query for the names, one for the shows.
 */
export async function placeNameUse(db: Pick<PrismaClient, "placeName" | "show">, placeId: number): Promise<NameUse[]> {
  const [names, shows] = await Promise.all([
    db.placeName.findMany({ where: { placeId }, orderBy: { position: "asc" }, select: { id: true } }),
    db.show.findMany({ where: { placeId }, orderBy: { id: "asc" }, select: { id: true, placeNameId: true, dateYear: true } }),
  ]);
  return nameUse(names.map((n) => n.id), shows.map((s) => ({ showId: s.id, placeNameId: s.placeNameId, dateYear: s.dateYear })));
}

/**
 * The shows that use one name, as a `where`: those that carry it, and for the latest name those
 * with no name of their own too (`nameUse`), so a list of "the shows of this name" has as many
 * rows as the editor counts.
 */
export async function showsOfNameWhere(db: Pick<PrismaClient, "placeName">, nameId: number): Promise<Prisma.ShowWhereInput> {
  const name = await db.placeName.findUnique({ where: { id: nameId }, select: { placeId: true } });
  if (!name) return { placeNameId: nameId };
  const latest = await db.placeName.findFirst({ where: { placeId: name.placeId }, orderBy: { position: "desc" }, select: { id: true } });
  return latest?.id === nameId ? { OR: [{ placeNameId: nameId }, { placeNameId: null, placeId: name.placeId }] } : { placeNameId: nameId };
}
