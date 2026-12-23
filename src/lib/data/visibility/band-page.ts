import { Prisma } from "@/generated/prisma/client";
import { columnRef, hasPageTextSql, HAS_PAGE_TEXT } from "./person-page";
import { visibleSql } from "./sql";
import { allOf, visibleWhere } from "./where";

/**
 * Which public bands have a page (the user's ruling of 2026-12-23, as for people in
 * `person-page.ts`): Hunter's bands and the bands he performed with. A public band with a slug has
 * a page with one of these:
 *
 * - it is one of Hunter's bands;
 * - a public show of its own;
 * - a public set at another band's show;
 * - or page text.
 *
 * A band that only shared a bill has no page: its name shows as plain text, and `resolve` forwards
 * its address to the band list. The page follows from the records, with no switch.
 *
 * Every reader asks this rule. `bandPageWhere` and `bandPageSql` say the same rule;
 * `tests/db/band-page-rule.test.ts` checks that they agree.
 */
export function bandPageWhere(): Prisma.BandWhereInput {
  return allOf(visibleWhere("band"), { slug: { not: null } }, {
    OR: [{ isHunterBand: true }, { shows: { some: visibleWhere("show") } }, { sets: { some: visibleWhere("set") } }, { entity: HAS_PAGE_TEXT }],
  }) as Prisma.BandWhereInput;
}

/** True when the band whose ID is in `idColumn` (such as `t.id`) has a page: the SQL form of `bandPageWhere`. */
export function bandPageSql(idColumn: string): Prisma.Sql {
  const links = [
    Prisma.sql`bp_b."isHunterBand"`,
    Prisma.sql`EXISTS (SELECT 1 FROM shows bp_s WHERE bp_s."bandId" = bp_b.id AND ${visibleSql("show", "bp_s.id")})`,
    Prisma.sql`EXISTS (SELECT 1 FROM sets bp_t WHERE bp_t."bandId" = bp_b.id AND ${visibleSql("set", "bp_t.id")})`,
    hasPageTextSql("bp_b"),
  ];
  return Prisma.sql`EXISTS (SELECT 1 FROM bands bp_b WHERE bp_b.id = ${columnRef(idColumn)} AND ${visibleSql("band", "bp_b.id")} AND bp_b.slug IS NOT NULL AND (${Prisma.join(links, " OR ")}))`;
}
