import type { PrismaClient } from "@/generated/prisma/client";
import { visibleWhere } from "@/lib/data/visibility";
import { getPrisma } from "@/lib/db";
import { isHunterKey } from "@/lib/people/hunter";

/**
 * Every public work, of any kind, with its kind's name and its writing credits as the title rule
 * reads them (`listTitles`): a title is shared with any other public work. The song list and the
 * show list's Song picker (HSA-679) read their titles from it. It reads the database, so it is
 * imported by its own path. One query.
 */
export async function publicWorksWithCredits(db: PrismaClient = getPrisma()) {
  const works = await db.work.findMany({
    where: visibleWhere("work"),
    select: {
      id: true,
      title: true,
      slug: true,
      shownOtherNames: true,
      traditional: true,
      workKind: { select: { tickedByDefault: true, name: true } },
      credits: {
        where: { ...visibleWhere("credit"), person: visibleWhere("person"), passageId: null, versionId: null },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { kind: true, certainty: true, role: { select: { name: true } }, person: { select: { name: true, lastName: true, key: true } } },
      },
    },
  });
  return works.map((work) => ({
    ...work,
    kind: work.workKind.name,
    credits: work.credits.map((credit) => ({ role: credit.role.name, kind: credit.kind, certainty: credit.certainty, name: credit.person.name, lastName: credit.person.lastName, key: credit.person.key, isHunter: isHunterKey(credit.person.key) })),
  }));
}
