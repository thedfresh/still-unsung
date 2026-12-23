import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, PAGE_TEXT, allOf, personPageWhere, visibleWhere } from "@/lib/data/visibility";
import { INSTRUMENT_NAMES, JOIN } from "./selects";

/**
 * The queries behind the public people pages (HSA-254). Each function is one query. Every select
 * is explicit and lists only what the pages show. It never selects a private field (the schema's
 * `PRIVATE` marks, such as `email`), a private note or a citation's excerpt.
 *
 * The counted shows and the lineup entries come from the counting module (`src/lib/data/counting/`).
 */
export { countedShowFacts as loadCountedShowFacts, listedShowFacts as loadListedShowFacts, loadLineupFacts } from "@/lib/data/counting";

/** A person's name parts, instruments and flag. Never the email. */
const PERSON_LINE = {
  id: true,
  slug: true,
  name: true,
  firstName: true,
  lastName: true,
  ...ENTITY_FLAG,
  defaultInstruments: INSTRUMENT_NAMES,
} as const;

/** The person page's own row, by slug. Null when no person with a page (`personPageWhere`) has the slug. */
export function loadPublicPersonRow(db: PrismaClient, slug: string) {
  return db.person.findFirst({ ...JOIN, where: allOf(personPageWhere(), { slug }), select: { ...PERSON_LINE, ...PAGE_TEXT, key: true, updatedAt: true } });
}

/** The public credits of a person on public works: the role, the kind and the certainty. */
export function loadPersonCredits(db: PrismaClient, personId: number) {
  return db.credit.findMany({
    ...JOIN,
    where: { personId, ...visibleWhere("credit"), work: visibleWhere("work") },
    orderBy: [{ id: "asc" }],
    select: { id: true, kind: true, certainty: true, role: { select: { name: true } }, work: { select: { title: true, slug: true } } },
  });
}

/** True when a person with a page (`personPageWhere`) has this slug: one small query. */
export async function publicPersonExists(slug: string, db: PrismaClient): Promise<boolean> {
  return (await db.person.count({ where: allOf(personPageWhere(), { slug }) })) > 0;
}

/** The address and last change of every person with a page (`personPageWhere`), for the sitemap. */
export function loadPublicPersonAddresses(db: PrismaClient) {
  return db.person.findMany({ where: personPageWhere(), orderBy: { id: "asc" }, select: { slug: true, updatedAt: true } });
}

export type PublicPersonRowData = NonNullable<Awaited<ReturnType<typeof loadPublicPersonRow>>>;
export type PersonCreditRow = Awaited<ReturnType<typeof loadPersonCredits>>[number];
