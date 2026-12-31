import { Prisma } from "@/generated/prisma/client";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { visibleSql } from "./sql";
import { allOf, visibleWhere } from "./where";

/**
 * Which public people have a page (HSA-633; the user's ruling of 2026-12-23): the people who
 * performed with Robert Hunter. A public person with a slug has a page with one of these:
 *
 * - Robert Hunter always: every listed show is one he played (the counting rule, items 127 and 189);
 * - a lineup entry (played);
 * - a vocal entry (sang);
 * - a default singer row of a public work (sings it);
 * - or page text: someone chose to write a page about the person.
 *
 * A person who only wrote a song or only shared a bill has no page. `resolve` forwards the address
 * such a person would have (`src/lib/data/addresses/resolve.ts`).
 * A person who only taped a recording or only contributed a citation has no page: the name shows
 * as plain text. The page follows from the records, with no switch: a new link gives a page.
 *
 * Every reader asks this rule: the page, the address check, the sitemap, search,
 * wikilinks and the admin's link to the public page. `personPageWhere` and `personPageSql` say the
 * same rule; `tests/db/person-page.test.ts` checks that they agree.
 */

/** The one test of a text: the save keeps an empty text as null, but an empty string counts as none too (`hasPageText`). */
export const HAS_PAGE_TEXT = { AND: [{ pageText: { not: null } }, { pageText: { not: "" } }] };

/** The people with a page, as a Prisma `where` on `Person`. Join it with other filters through `allOf`. */
export function personPageWhere(): Prisma.PersonWhereInput {
  return allOf(visibleWhere("person"), { slug: { not: null } }, {
    OR: [
      { key: HUNTER_KEY },
      { lineup: { some: visibleWhere("lineupEntry") } },
      { vocals: { some: visibleWhere("vocalEntry") } },
      { defaultSinging: { some: allOf(visibleWhere("workSinger"), { work: visibleWhere("work") }) } },
      { entity: HAS_PAGE_TEXT },
    ],
  }) as Prisma.PersonWhereInput;
}

/**
 * `personPageWhere` for people the caller already found performing: in a public lineup or vocal entry,
 * or as a default singer of a public work. Each of those gives a page, so only the person's own flag and
 * slug are left to test. The full rule joins every such record of every person; a caller with the performers in hand skips that.
 */
export function performerPageWhere(): Prisma.PersonWhereInput {
  return allOf(visibleWhere("person"), { slug: { not: null } }) as Prisma.PersonWhereInput;
}

/** True when the person whose ID is in `idColumn` (such as `t.id`) has a page: the SQL form of `personPageWhere`. */
export function personPageSql(idColumn: string): Prisma.Sql {
  return Prisma.sql`EXISTS (SELECT 1 FROM people pp_p WHERE pp_p.id = ${columnRef(idColumn)} AND ${pageTestSql("pp_p")})`;
}

/** A column reference, checked as `visibleSql` checks it: an alias, a dot and a column. */
export function columnRef(text: string): Prisma.Sql {
  if (!/^[a-z_][a-z0-9_]*\.(?:[a-z_][a-z0-9_]*|"[A-Za-z_][A-Za-z0-9_]*")$/.test(text)) throw new Error(`Not a column reference: ${text}`);
  return Prisma.raw(text);
}

/** The SQL form of `HAS_PAGE_TEXT`, on the record row `alias`. */
export function hasPageTextSql(alias: string): Prisma.Sql {
  return Prisma.sql`EXISTS (SELECT 1 FROM entities pp_e WHERE pp_e.id = ${Prisma.raw(alias)}.id AND pp_e."pageText" IS NOT NULL AND pp_e."pageText" <> '')`;
}

/** The test on the `people` row `alias`. */
function pageTestSql(alias: string): Prisma.Sql {
  const p = Prisma.raw(alias);
  const id = `${alias}.id`;
  const links = [
    Prisma.sql`${p}.key = ${HUNTER_KEY}`,
    Prisma.sql`EXISTS (SELECT 1 FROM lineup_entries pp_le WHERE pp_le."personId" = ${p}.id AND ${visibleSql("lineupEntry", "pp_le.id")})`,
    Prisma.sql`EXISTS (SELECT 1 FROM vocal_entries pp_ve WHERE pp_ve."personId" = ${p}.id AND ${visibleSql("vocalEntry", "pp_ve.id")})`,
    Prisma.sql`EXISTS (SELECT 1 FROM work_singers pp_ws WHERE pp_ws."personId" = ${p}.id AND ${visibleSql("workSinger", "pp_ws.id")} AND ${visibleSql("work", 'pp_ws."workId"')})`,
    hasPageTextSql(alias),
  ];
  return Prisma.sql`(${visibleSql("person", id)} AND ${p}.slug IS NOT NULL AND (${Prisma.join(links, " OR ")}))`;
}
