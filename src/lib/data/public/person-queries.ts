import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, PUBLIC_ENTITY } from "@/lib/data/visibility";
import { INSTRUMENT_NAMES, JOIN } from "./selects";

/**
 * The queries behind the public people pages (HSA-254). Each function is one query. Every select
 * is explicit and lists only what the pages show. It never selects a private field (the schema's
 * `PRIVATE` marks, such as `email`), a private note or a citation's excerpt.
 *
 * The appearances, the lineup entries and "sang at" come from the counting module
 * (`src/lib/data/counting/`).
 */
export { appearancesByPerson, sangAt } from "@/lib/data/counting";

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

/** The person page's own row, by slug. Null when no public person has the slug. */
export function loadPublicPersonRow(db: PrismaClient, slug: string) {
  return db.person.findFirst({ ...JOIN, where: { slug, ...PUBLIC_ENTITY }, select: { ...PERSON_LINE, updatedAt: true } });
}

/** Every public person with a page, for the list. */
export function loadAllPeople(db: PrismaClient) {
  return db.person.findMany({ ...JOIN, where: { ...PUBLIC_ENTITY, slug: { not: null } }, orderBy: { id: "asc" }, select: PERSON_LINE });
}

/** The titles and addresses of the public works a person sang (the counting module's `sangAt`). */
export function loadSungWorks(db: PrismaClient, workIds: number[]) {
  return db.work.findMany({ where: { id: { in: workIds }, ...PUBLIC_ENTITY }, select: { id: true, title: true, slug: true } });
}

/** The public credits of a person on public works: the role, the kind and the certainty. */
export function loadPersonCredits(db: PrismaClient, personId: number) {
  return db.credit.findMany({
    ...JOIN,
    where: { personId, ...PUBLIC_ENTITY, work: PUBLIC_ENTITY },
    orderBy: [{ id: "asc" }],
    select: { id: true, kind: true, certainty: true, role: { select: { name: true } }, work: { select: { title: true, slug: true } } },
  });
}

/** True when a public person has this slug: one small query, for the proxy's 404. */
export async function publicPersonExists(slug: string, db: PrismaClient): Promise<boolean> {
  return (await db.person.count({ where: { slug, ...PUBLIC_ENTITY } })) > 0;
}

/** The address and last change of every public person with a slug, for the sitemap. */
export function loadPublicPersonAddresses(db: PrismaClient) {
  return db.person.findMany({ where: { ...PUBLIC_ENTITY, slug: { not: null } }, orderBy: { id: "asc" }, select: { slug: true, updatedAt: true } });
}

export type PersonLineRow = Awaited<ReturnType<typeof loadAllPeople>>[number];
export type PublicPersonRowData = NonNullable<Awaited<ReturnType<typeof loadPublicPersonRow>>>;
export type SungWorkRow = Awaited<ReturnType<typeof loadSungWorks>>[number];
export type PersonCreditRow = Awaited<ReturnType<typeof loadPersonCredits>>[number];
