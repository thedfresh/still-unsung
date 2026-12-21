import type { PrismaClient } from "@/generated/prisma/client";
import { showTypeId } from "./show-builder";

// Invented records for the tests of the text module (HSA-302, HSA-505).

/** A work with a title and a slug; a private one when `isPublic` is false. */
export async function makeWork(db: PrismaClient, title: string, slug: string, isPublic = true): Promise<void> {
  const { id } = await db.entity.create({ data: { kind: "WORK", isPublic } });
  const kind = await db.workKind.findFirst();
  const workKindId = kind?.id ?? (await db.workKind.create({ data: { name: "Song", position: 1 } })).id;
  await db.work.create({ data: { id, title, slug, workKindId } });
}

/** A public person with a name and a slug (the key is the slug). */
export async function makePerson(db: PrismaClient, name: string, slug: string): Promise<void> {
  // Page text gives the person a page (HSA-633), so a wikilink to them is a link.
  const { id } = await db.entity.create({ data: { kind: "PERSON", pageText: `About ${name}.` } });
  await db.person.create({ data: { id, name, key: slug, slug } });
}

/** A public show on a full or partial date, with an optional time label and order on its date. Returns its ID. */
export async function makeShow(
  db: PrismaClient,
  date: { year: number; month?: number; day?: number },
  extra: { timeLabel?: string; orderOnDate?: number } = {},
): Promise<number> {
  const { id } = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({
    data: {
      id,
      dateYear: date.year,
      dateMonth: date.month ?? null,
      dateDay: date.day ?? null,
      timeLabel: extra.timeLabel ?? null,
      orderOnDate: extra.orderOnDate ?? null,
      slug: `invented-show-${id}`,
      showTypeId: await showTypeId(),
    },
  });
  return id;
}

/** A public place with one name and a slug. */
export async function makePlace(db: PrismaClient, name: string, slug: string): Promise<void> {
  const { id } = await db.entity.create({ data: { kind: "PLACE" } });
  await db.place.create({ data: { id, slug } });
  const nameId = (await db.entity.create({ data: { kind: "PLACE_NAME" } })).id;
  await db.placeName.create({ data: { id: nameId, placeId: id, name, position: 1 } });
}
