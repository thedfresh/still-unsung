import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { showsThatWereNot } from "@/lib/data/counting";
import { showIndex } from "@/lib/data/order";
import { showNotice } from "@/lib/data/wording";
import { getShowCards } from "./show-list";
import type { PublicShowCard } from "./show-list-types";
import { loadPublicNotes } from "./show-queries";
import type { PublicNote } from "./show-types";

/** One show on the "Shows that weren't" page: its card, why it was not a show, and its public notes. */
export interface ShowThatWasNot {
  card: PublicShowCard;
  notice: string;
  notes: PublicNote[];
}

/**
 * The "Shows that weren't" page (item 149): every public show that was canceled, spurious, or
 * that Hunter did not perform at, in the show order, with its public notes. Which shows these are
 * is the counting module's rule (`showThatWasNotWhere`); this read only orders and words them.
 */
export async function listShowsThatWereNot(db: PrismaClient = getPrisma()): Promise<ShowThatWasNot[]> {
  const [facts, index] = await Promise.all([showsThatWereNot(db), showIndex(db)]);
  const ids = index.sort([...facts.keys()], (id) => id);
  const [cards, noteRows] = await Promise.all([getShowCards(ids, db), loadPublicNotes(db, ids)]);
  const notesOf = new Map<number, PublicNote[]>();
  for (const row of noteRows) notesOf.set(row.entityId, [...(notesOf.get(row.entityId) ?? []), row.note]);
  return cards.flatMap((card) => {
    const fact = facts.get(card.id);
    const notice = fact ? showNotice(fact) : null;
    return notice ? [{ card, notice, notes: notesOf.get(card.id) ?? [] }] : [];
  });
}
