import { describe, expect, it } from "vitest";
import { bestMatch, matchRank, type MatchCandidate } from "./best-match";

// Invented records.
const town: MatchCandidate = { kind: "place", label: "Brookfield", rank: 0, shows: 12 };
const venue: MatchCandidate = { kind: "place", label: "Brookfield College", rank: 1, shows: 1 };
const person: MatchCandidate = { kind: "person", label: "Ann Quill", rank: 2, shows: 73 };
const band: MatchCandidate = { kind: "band", label: "Hunter/Quill Band", rank: 2, shows: 3 };

describe("the best match of a search (HSA-678)", () => {
  it("puts a whole-name match first, though another record has more shows", () => {
    expect(bestMatch([venue, { ...person, rank: 1 }, town])).toBe(town);
  });

  it("takes the record with the most shows when the names match alike", () => {
    expect(bestMatch([band, person])).toBe(person);
  });

  it("breaks a tie by kind: a place, a band, a person, then a song", () => {
    const song: MatchCandidate = { kind: "work", label: "Quill Song", rank: 0, shows: 5 };
    const player: MatchCandidate = { kind: "person", label: "Quill", rank: 0, shows: 5 };
    const group: MatchCandidate = { kind: "band", label: "Quill", rank: 0, shows: 5 };
    expect(bestMatch([song, player, group])).toBe(group);
    expect(bestMatch([song, player])).toBe(player);
  });

  it("breaks a tie of one kind by the name, A to Z", () => {
    const second: MatchCandidate = { kind: "place", label: "Zed Hall", rank: 2, shows: 4 };
    const first: MatchCandidate = { kind: "place", label: "Arch Hall", rank: 2, shows: 4 };
    expect(bestMatch([second, first])).toBe(first);
  });

  it("finds no match when nothing was found, or nothing found has a show", () => {
    expect(bestMatch([])).toBeNull();
    expect(bestMatch([{ ...town, shows: 0 }])).toBeNull();
  });
});

describe("how a text matches a name", () => {
  it("takes the name a word starts first: a person's last name, a town of two words", () => {
    expect(matchRank("quill", "Ann Quill", false)).toBe(1);
    expect(matchRank("san", "San Bruno", false)).toBe(1);
    expect(matchRank("san bru", "Old San Bruno", false)).toBe(1);
    expect(matchRank("san", "Thousand Pines", false)).toBe(2);
  });

  it("says that a whole public name matches whole, though the page shows another name", () => {
    expect(matchRank("old hall", "New Hall", true)).toBe(0);
  });

  it("puts a match on a name the page does not show last", () => {
    expect(matchRank("quill", "Trio of Three", false)).toBe(3);
  });

  it("reads folded names: no case, accents or signs, and an apostrophe starts no word", () => {
    expect(matchRank("MELANGE", "Café Mélange", false)).toBe(1);
    expect(matchRank("s", "Lupo’s Bar", false)).toBe(2);
  });

  it("picks the player with many shows for a last name, over a trio whose other name starts with it", () => {
    const player: MatchCandidate = { kind: "person", label: "Jory Quill", rank: matchRank("quill", "Jory Quill", false), shows: 73 };
    const trio: MatchCandidate = { kind: "band", label: "Trio of Three", rank: matchRank("quill", "Trio of Three", false), shows: 1 };
    const started: MatchCandidate = { kind: "band", label: "Quill Trio", rank: matchRank("quill", "Quill Trio", false), shows: 1 };
    expect(bestMatch([trio, started, player])).toBe(player);
  });

  it("picks the town with many shows for the start of its name, over a name that holds the text inside a word", () => {
    const town: MatchCandidate = { kind: "place", label: "San Bruno", rank: matchRank("san", "San Bruno", false), shows: 40 };
    const other: MatchCandidate = { kind: "place", label: "Thousand Pines", rank: matchRank("san", "Thousand Pines", false), shows: 90 };
    expect(bestMatch([other, town])).toBe(town);
  });
});
