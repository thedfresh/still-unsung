import { Prisma } from "@/generated/prisma/client";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { PUBLIC_ENTITY_ROW } from "./filters";
import { visibleSql } from "./sql";
import { allOf, visibleWhere } from "./where";

/**
 * Which public people have a page (HSA-633). A public person with a slug has a page only when the
 * person has something of their own to show. That is one of these public links:
 *
 * - Robert Hunter always: every listed show is one he played (the counting rule, items 127 and 189);
 * - a lineup entry (played);
 * - a vocal entry (sang);
 * - a credit on a public work;
 * - a default singer row of a public work;
 * - an act on a bill;
 * - a reference to the person from a public source (the page's "Written about");
 * - or page text.
 *
 * A person who only taped a recording or only contributed a citation has no page: the name shows
 * as plain text. The page follows from the records, with no switch: a new link gives a page.
 *
 * Every reader asks this rule: the page, the address check, the sitemap, the people list, search,
 * wikilinks and the admin's link to the public page. `personPageWhere` and `personPageSql` say the
 * same rule; `tests/db/person-page.test.ts` checks that they agree.
 */

/** The one test of a text: the save keeps an empty text as null, but an empty string counts as none too (`hasPageText`). */
const HAS_PAGE_TEXT = { AND: [{ pageText: { not: null } }, { pageText: { not: "" } }] };

/** The people with a page, as a Prisma `where` on `Person`. Join it with other filters through `allOf`. */
export function personPageWhere(): Prisma.PersonWhereInput {
  return allOf(visibleWhere("person"), { slug: { not: null } }, {
    OR: [
      { key: HUNTER_KEY },
      { lineup: { some: visibleWhere("lineupEntry") } },
      { vocals: { some: visibleWhere("vocalEntry") } },
      { credits: { some: allOf(visibleWhere("credit"), { work: visibleWhere("work") }) } },
      { defaultSinging: { some: allOf(visibleWhere("workSinger"), { work: visibleWhere("work") }) } },
      { billEntries: { some: visibleWhere("billEntry") } },
      { entity: { referencesTo: { some: allOf(visibleWhere("reference"), { from: { ...PUBLIC_ENTITY_ROW, source: { isNot: null } } }) } } },
      { entity: HAS_PAGE_TEXT },
    ],
  }) as Prisma.PersonWhereInput;
}

/** True when the person whose ID is in `idColumn` (such as `t.id`) has a page: the SQL form of `personPageWhere`. */
export function personPageSql(idColumn: string): Prisma.Sql {
  return Prisma.sql`EXISTS (SELECT 1 FROM people pp_p WHERE pp_p.id = ${columnRef(idColumn)} AND ${pageTestSql("pp_p")})`;
}

/** A column reference, checked as `visibleSql` checks it: an alias, a dot and a column. */
function columnRef(text: string): Prisma.Sql {
  if (!/^[a-z_][a-z0-9_]*\.(?:[a-z_][a-z0-9_]*|"[A-Za-z_][A-Za-z0-9_]*")$/.test(text)) throw new Error(`Not a column reference: ${text}`);
  return Prisma.raw(text);
}

/** The test on the `people` row `alias`. */
function pageTestSql(alias: string): Prisma.Sql {
  const p = Prisma.raw(alias);
  const id = `${alias}.id`;
  const links = [
    Prisma.sql`${p}.key = ${HUNTER_KEY}`,
    Prisma.sql`EXISTS (SELECT 1 FROM lineup_entries pp_le WHERE pp_le."personId" = ${p}.id AND ${visibleSql("lineupEntry", "pp_le.id")})`,
    Prisma.sql`EXISTS (SELECT 1 FROM vocal_entries pp_ve WHERE pp_ve."personId" = ${p}.id AND ${visibleSql("vocalEntry", "pp_ve.id")})`,
    Prisma.sql`EXISTS (SELECT 1 FROM credits pp_c WHERE pp_c."personId" = ${p}.id AND pp_c."workId" IS NOT NULL AND ${visibleSql("credit", "pp_c.id")} AND ${visibleSql("work", 'pp_c."workId"')})`,
    Prisma.sql`EXISTS (SELECT 1 FROM work_singers pp_ws WHERE pp_ws."personId" = ${p}.id AND ${visibleSql("workSinger", "pp_ws.id")} AND ${visibleSql("work", 'pp_ws."workId"')})`,
    Prisma.sql`EXISTS (SELECT 1 FROM bill_entries pp_be WHERE pp_be."actPersonId" = ${p}.id AND ${visibleSql("billEntry", "pp_be.id")})`,
    Prisma.sql`EXISTS (SELECT 1 FROM "references" pp_r JOIN entities pp_f ON pp_f.id = pp_r."fromId" JOIN sources pp_s ON pp_s.id = pp_f.id
      WHERE pp_r."toId" = ${p}.id AND pp_f."isPublic" AND ${visibleSql("reference", "pp_r.id")})`,
    Prisma.sql`EXISTS (SELECT 1 FROM entities pp_e WHERE pp_e.id = ${p}.id AND pp_e."pageText" IS NOT NULL AND pp_e."pageText" <> '')`,
  ];
  return Prisma.sql`(${visibleSql("person", id)} AND ${p}.slug IS NOT NULL AND (${Prisma.join(links, " OR ")}))`;
}
