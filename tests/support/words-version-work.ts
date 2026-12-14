import type { PrismaClient } from "@/generated/prisma/client";
import { entity } from "./show-builder";

/**
 * An invented work whose standard version, its display version, sings verse 1, the chorus and
 * verse 2 (HSA-534, HSA-535): the words-sung switch and a song's performance list read it.
 */
export async function wordsVersionWork(db: PrismaClient, title: string) {
  const id = (await db.work.create({ data: { id: await entity("WORK"), title, workKindId: (await db.workKind.findFirstOrThrow()).id } })).id;
  const version = (await db.version.create({ data: { id: await entity("VERSION"), workId: id, name: "Standard version" } })).id;
  await db.work.update({ where: { id }, data: { displayVersionId: version } });
  const passage = async (label: string, role: "VERSE" | "CHORUS") => (await db.passage.create({ data: { id: await entity("PASSAGE"), workId: id, label, role } })).id;
  const passages = [await passage("Verse 1", "VERSE"), await passage("Chorus", "CHORUS"), await passage("Verse 2", "VERSE")];
  for (const [i, passageId] of passages.entries()) await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: version, position: i + 1, passageId, wording: `invented line ${i + 1}` } });
  return { id, version, passages };
}
