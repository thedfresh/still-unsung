import type { Prisma } from "@/generated/prisma/client";
import { playWhere } from "@/lib/data/counting";
import { allOf } from "@/lib/data/visibility";

/**
 * The words-sung rules of `rules.ts` as Prisma `where`s, for lists: the admin's show list and song
 * list read "N of M" and their filters from these, in one query per page. Each one says what the
 * pure rule of the same name says; `tests/db/progress.test.ts` checks that they agree.
 */

/** The segment's words version has passages: its own version, else its work's display version. */
const VERSION_HAS_PASSAGES: Prisma.SegmentWhereInput = {
  OR: [
    { wordsVersion: { is: { passages: { some: {} } } } },
    { wordsVersionId: null, work: { is: { displayVersion: { is: { passages: { some: {} } } } } } },
  ],
};

/** `wordsDocumentable`: a play by the counting rule, whose words version has passages. */
export function wordsDocumentableWhere(): Prisma.SegmentWhereInput {
  return allOf(playWhere(), VERSION_HAS_PASSAGES);
}

/** `wordsDocumented`: documentable, with at least one passage covered (sung or not heard). */
export function wordsDocumentedWhere(): Prisma.SegmentWhereInput {
  return allOf(wordsDocumentableWhere(), { portion: { some: {} } });
}

/** Documentable, with no passage covered yet: the words are still to do. */
export function wordsNotDoneWhere(): Prisma.SegmentWhereInput {
  return allOf(wordsDocumentableWhere(), { portion: { none: {} } });
}

/** The show list's "Words not done" filter: a show with a segment whose words are still to do. */
export function showWordsNotDoneWhere(): Prisma.ShowWhereInput {
  return { sets: { some: { segments: { some: wordsNotDoneWhere() } } } };
}

/** The song list's "Words not done" filter: a work with a segment whose words are still to do. */
export function workWordsNotDoneWhere(): Prisma.WorkWhereInput {
  return { segments: { some: wordsNotDoneWhere() } };
}

/** The song list's "Lyrics not groomed" filter (item 192): only the curator's mark decides. */
export function lyricsNotGroomedWhere(): Prisma.WorkWhereInput {
  return { lyricsGroomed: false };
}
