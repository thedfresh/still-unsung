import { describe, expect, it } from "vitest";
import { bestMatch, type MatchCandidate } from "./best-match";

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
