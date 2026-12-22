import { describe, expect, it } from "vitest";
import { splitJournalNotes } from "./journal-notes";

describe("splitJournalNotes", () => {
  it("takes the notes that open with a bold journal credit of Hunter's, and leaves the others, each in order", () => {
    const bodies = [
      "**Robert Hunter, Journal 99, 1/2/03**, his diary for January 1, 1903:\n> Invented words.",
      "An invented note that says Hunter names the hall in his journal.",
      "**Robert Hunter, Road Journal #9 update, 1/1-8/03**, entry of January 1, 1903:\n> More invented words.",
      "**Robert Hunter, Invented Interview, 1903**:\n> Not a journal.",
      "**Invented Person, Road Journal, 1903**:\n> Not Hunter's.",
      "**Robert Hunter, Journal Update: 1/2 - 1/7/03**, entry of January 3, 1903:\n> Last.",
    ];
    const { journal, other } = splitJournalNotes(bodies.map((body) => ({ body })));
    expect(journal.map((note) => note.body)).toEqual([bodies[0], bodies[2], bodies[5]]);
    expect(other.map((note) => note.body)).toEqual([bodies[1], bodies[3], bodies[4]]);
  });
});
