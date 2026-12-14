import type { Prisma } from "@/generated/prisma/client";

/**
 * Whether a record has page text (HSA-532): the "work left" column of the people, bands and places
 * lists ("Written" or "None") and their "No page text" chip. The save trims a stored text and keeps
 * an empty one as null, so a record has page text when its text is neither null nor empty. The two
 * forms below say the same rule: one for rows in hand, one for a query.
 */
export function hasPageText(text: string | null | undefined): boolean {
  return text != null && text !== "";
}

/** The records with no page text, as a `where` on the record's entity: one form for every kind. */
export function noPageTextWhere(): { entity: Prisma.EntityWhereInput } {
  return { entity: { OR: [{ pageText: null }, { pageText: "" }] } };
}
