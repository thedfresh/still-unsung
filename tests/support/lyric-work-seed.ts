import { query } from "./auth-fixtures";
import { seedShowForReview } from "./show-review-seed";

/**
 * A work for the lyric page's browser tests (HSA-369, HSA-370): the review seed's show and work
 * ("Test Song" with a random suffix), with helpers that add its lyric records. Invented data only.
 */

/** The WCAG tags every lyric page test checks with axe. */
export const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

export async function entity(kind: string): Promise<number> {
  return (await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ($1::"EntityKind") RETURNING id`, [kind]))[0].id;
}

/** The seeded work, its show, the show's first row, and a helper that adds a words version by name. */
export async function seedLyricWork() {
  const seeded = await seedShowForReview();
  const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [seeded.workTitle]);
  const [row] = await query<{ id: number }>(`SELECT s.id FROM segments s JOIN sets t ON t.id = s."setId" WHERE t."showId" = $1 ORDER BY s."sortKey" LIMIT 1`, [seeded.showId]);
  const addVersion = async (name: string) => {
    const id = await entity("VERSION");
    await query(`INSERT INTO versions (id, "workId", name, "updatedAt") VALUES ($1, $2, $3, now())`, [id, work.id, name]);
    return id;
  };
  const makeStandard = (versionId: number) => query(`UPDATE works SET "displayVersionId" = $1 WHERE id = $2`, [versionId, work.id]);
  return { workId: work.id, title: seeded.workTitle, showId: seeded.showId, segmentId: row.id, addVersion, makeStandard };
}

/** The seeded work with its standard version "Book text", which sings verse 1, verse 2 and verse 3 (HSA-371, HSA-374). */
export async function seedBookText() {
  const seeded = await seedLyricWork();
  const book = await seeded.addVersion("Book text");
  await seeded.makeStandard(book);
  const passages: number[] = [];
  for (const [i, label] of ["verse 1", "verse 2", "verse 3"].entries()) {
    const id = await entity("PASSAGE");
    await query(`INSERT INTO passages (id, "workId", label, role, "updatedAt") VALUES ($1, $2, $3, 'VERSE', now())`, [id, seeded.workId, label]);
    await query(`INSERT INTO version_passages (id, "versionId", position, "passageId", wording, "updatedAt") VALUES ($1, $2, $3, $4, $5, now())`, [await entity("VERSION_PASSAGE"), book, i + 1, id, `line one of ${label}`]);
    passages.push(id);
  }
  return { ...seeded, book, passages };
}
