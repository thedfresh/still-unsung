/**
 * A show note that quotes Hunter's journal. Such a note opens with its credit in bold:
 * "**Robert Hunter, Road Journal, 2/28 - 3/7**, entry of March 1, 1997:", then the quote. The
 * credit names Hunter and the word "Journal"; no other note opens so. Pure: no database, no React.
 */
const JOURNAL_CREDIT = /^\s*\*\*Robert Hunter, [^*\n]*\bJournal\b[^*\n]*\*\*/;

/** The show's notes in two lists, each in the order given: its journal entries, and its other notes. */
export function splitJournalNotes<N extends { body: string }>(notes: readonly N[]): { journal: N[]; other: N[] } {
  const isJournal = (note: N) => JOURNAL_CREDIT.test(note.body);
  return { journal: notes.filter(isJournal), other: notes.filter((note) => !isJournal(note)) };
}

/** True when no show note explains a doubt about Hunter's part. A journal entry is not such a note. */
export function hunterPartNeedsLine(show: { notes: readonly { body: string }[] }): boolean {
  return splitJournalNotes(show.notes).other.length === 0;
}
