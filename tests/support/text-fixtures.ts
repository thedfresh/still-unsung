import type { PrismaClient } from "@/generated/prisma/client";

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
  const { id } = await db.entity.create({ data: { kind: "PERSON" } });
  await db.person.create({ data: { id, name, key: slug, slug } });
}
