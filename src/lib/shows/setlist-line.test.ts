import { describe, expect, it } from "vitest";
import type { PublicSegment } from "@/lib/data/public/show-types";
import { set, song, talk } from "@/lib/shows/test-objects";
import { buildShowSetlist } from "./setlist";

// Invented sets. `frag` is a fragment by the counting module's mark; `joined` runs into the next row.
const frag = (workId: number, title: string, over: Partial<PublicSegment> = {}) => song(workId, title, { extent: "FRAGMENT", counting: "fragment", ...over });
const joined = { joinsNext: true };

/** The line of each set as text: titles, "†" on a partial one, " > " or ", ", and the marks as "[1]". */
function lines(...sets: PublicSegment[][]) {
  const setlist = buildShowSetlist(sets.map((segments) => set(segments)));
  const text = setlist.sets.map((one) =>
    one.line.map((entry) => `${entry.titles.map((title) => `${title.title}${title.partial ? "†" : ""}`).join(" / ")}${entry.marks.map((mark) => `[${mark}]`).join("")}${entry.joinsNext ? " > " : ", "}`).join("").replace(/, $/, ""),
  );
  return { text, notes: setlist.notes.map((note) => note.text), setlist };
}

describe("setLine: what the Complete line holds (HSA-491)", () => {
  it("puts a fragment before a piece as 'Preceded by', after the last piece of a run as 'Followed by'", () => {
    const { text, notes } = lines([frag(9, "Tease", joined), song(1, "Alpha", joined), song(2, "Beta", joined), frag(8, "Coda")]);
    expect(text).toEqual(["Alpha[1] > Beta[2]"]);
    expect(notes).toEqual(["Preceded by a fragment of Tease", "Followed by a fragment of Coda"]);
  });

  it("reads two parts of one work around a fragment once, with 'Contains'", () => {
    const { text, notes } = lines([song(1, "Alpha", joined), frag(9, "Tease", joined), song(1, "Alpha")]);
    expect(text).toEqual(["Alpha[1]"]);
    expect(notes).toEqual(["Contains a fragment of Tease"]);
  });

  it("names the delivery: a tease when played, a cappella, spoken; several fragments share one note", () => {
    expect(lines([frag(9, "Riff", { delivery: "PLAYED", joinsNext: true }), song(1, "Alpha")]).notes).toEqual(["Preceded by a tease of Riff"]);
    expect(lines([frag(9, "Hymn", { delivery: "SUNG_A_CAPPELLA" }), song(1, "Alpha")]).notes).toEqual(["Preceded by an a cappella fragment of Hymn"]);
    expect(lines([song(1, "Alpha", joined), frag(8, "X", joined), frag(9, "Y")]).notes).toEqual(["Followed by fragments of X and Y"]);
  });

  it("puts a run of fragments only on the next run's first piece, else on the last piece before it", () => {
    expect(lines([song(1, "Alpha"), frag(9, "Loose"), song(2, "Beta")]).text).toEqual(["Alpha, Beta[1]"]);
    const last = lines([song(1, "Alpha"), frag(9, "Loose")]);
    expect(last.text).toEqual(["Alpha[1]"]);
    expect(last.notes).toEqual(["Followed by a fragment of Loose"]);
  });

  it("names a standard medley once, in its own order", () => {
    const peggy = (over = {}) => song(1, "Peggy-O", { workSlug: "peggy-o", ...over });
    const wolf = (over = {}) => song(2, "Dire Wolf", { workSlug: "dire-wolf", ...over });
    expect(lines([wolf(joined), peggy(joined), wolf(joined), peggy()]).text).toEqual(["Peggy-O / Dire Wolf"]);
    // One work of the pair alone is not the medley.
    expect(lines([peggy(joined), song(3, "Other")]).text).toEqual(["Peggy-O > Other"]);
  });

  it("marks a partial only when its work is in the set once; a split song reads as the whole song", () => {
    const { text, notes } = lines([song(1, "Deal", joined), song(2, "Sixteen", { extent: "PARTIAL", portionNote: "one verse.", joinsNext: true }), song(1, "Deal", { extent: "PARTIAL" })]);
    expect(text).toEqual(["Deal > Sixteen† > Deal"]);
    // Which part it was is in the Verbose view only (item 203).
    expect(notes).toEqual([]);
  });

  it("marks a partial work of a standard medley on its own title", () => {
    const { text } = lines([song(1, "Peggy-O", { workSlug: "peggy-o", extent: "PARTIAL", ...joined }), song(2, "Dire Wolf", { workSlug: "dire-wolf" })]);
    expect(text).toEqual(["Peggy-O† / Dire Wolf"]);
  });

  it("marks a song known from memory (a probable play), with no note; a possible play is not one (item 202)", () => {
    const { setlist, notes } = lines([song(1, "Alpha", { playedCertainty: "PROBABLE" }), song(2, "Beta"), song(3, "Gamma", { playedCertainty: "POSSIBLE" })]);
    expect(setlist.sets[0].line.map((entry) => entry.titles[0].fromMemory)).toEqual([true, false, false]);
    expect(notes).toEqual(["Possibly played: reported, but not on the known recording"]);
  });

  it("does not call a split song known from memory when one of its parts is on the tape", () => {
    const { setlist } = lines([song(1, "Alpha", { playedCertainty: "PROBABLE", ...joined }), frag(9, "Tease", joined), song(1, "Alpha")]);
    expect(setlist.sets[0].line[0].titles[0].fromMemory).toBe(false);
  });

  it("keeps an aborted song in its place, with why it stopped", () => {
    const { text, notes } = lines([song(1, "Alpha"), song(2, "Beta", { extent: "ABORTED", counting: "aborted", portionNote: "a fire in the hall" })]);
    expect(text).toEqual(["Alpha, Beta[1]"]);
    expect(notes).toEqual(["Stopped before the end: a fire in the hall"]);
  });

  it("leaves talk out of the line; a segue across it holds only when the talk runs on", () => {
    expect(lines([song(1, "Alpha", joined), talk("hello", joined), song(2, "Beta")]).text).toEqual(["Alpha > Beta"]);
    expect(lines([song(1, "Alpha", joined), talk("hello"), song(2, "Beta")]).text).toEqual(["Alpha, Beta"]);
  });

  it("gives one number to one text in the whole show, in reading order", () => {
    const stopped = { extent: "ABORTED" as const, counting: "aborted" as const };
    const { text, notes } = lines([song(1, "Alpha", stopped), song(2, "Beta")], [song(3, "Gamma", stopped)]);
    expect(text).toEqual(["Alpha[1], Beta", "Gamma[1]"]);
    expect(notes).toEqual(["Stopped before the end"]);
  });

  it("adds a song's lineup as one note, and its own notes, to the shared notes; the same lineup on two songs is one note", () => {
    const guest = { id: 1, name: "Jane Doe", instruments: ["harmonica"], role: "guest" as const, certainty: "CONFIRMED" as const };
    const drums = { id: 3, name: "Sam Poe", instruments: ["drums"], role: "guest" as const, certainty: "CONFIRMED" as const };
    const maybe = { id: 4, name: "Ann Moe", instruments: ["piano"], role: "guest" as const, certainty: "POSSIBLE" as const };
    const gone = { id: 2, name: "John Roe", instruments: ["bass"], role: "absent" as const, certainty: "CONFIRMED" as const };
    const { text, setlist } = lines([
      song(1, "Alpha", { lineup: [guest, drums], cutAtStart: true }),
      song(2, "Beta", { lineup: [drums, guest] }),
      song(3, "Gamma", { lineup: [guest, maybe, gone], notes: [{ id: 5, body: "Slow *and* sad." }] }),
    ]);
    expect(text).toEqual(["Alpha[1], Beta[1], Gamma[2][3]"]);
    expect(setlist.notes.map((note) => note.text)).toEqual([
      "With Jane Doe on harmonica and Sam Poe on drums",
      "With Jane Doe on harmonica; without John Roe (bass); possibly with Ann Moe on piano",
      "Slow *and* sad.",
    ]);
    expect(setlist.notes[2].markdown).toBe(true);
  });

  it("keeps a set of fragments only in the line, each with a note", () => {
    const { text, notes } = lines([frag(1, "One", joined), frag(2, "Two", { delivery: "PLAYED" })]);
    expect(text).toEqual(["One[1] > Two[2]"]);
    expect(notes).toEqual(["A fragment", "A tease"]);
  });
});

describe("setLine: tape cuts (HSA-569)", () => {
  /** The line with its titles only and "|" where the tape is cut. */
  const cuts = (segments: PublicSegment[]) =>
    buildShowSetlist([set(segments)])
      .sets[0].line.map((entry) => `${entry.cutBefore ? "| " : ""}${entry.titles[0].title}${entry.cutAfter ? " |" : ""}`)
      .join(", ");

  it("marks a cut between two songs once, from the end of one or the start of the next", () => {
    expect(cuts([song(1, "Alpha", { cutAtEnd: true }), song(2, "Beta"), song(3, "Gamma")])).toBe("Alpha, | Beta, Gamma");
    expect(cuts([song(1, "Alpha"), song(2, "Beta", { cutAtStart: true }), song(3, "Gamma")])).toBe("Alpha, | Beta, Gamma");
    expect(cuts([song(1, "Alpha", { cutAtEnd: true }), song(2, "Beta", { cutAtStart: true })])).toBe("Alpha, | Beta");
  });

  it("marks the start and end of the taped part of a set", () => {
    expect(cuts([song(1, "Alpha", { cutAtStart: true }), song(2, "Beta", { cutAtEnd: true })])).toBe("| Alpha, Beta |");
  });

  it("gives no mark for a gap inside a song, or a cut between two parts of one split song", () => {
    expect(cuts([song(1, "Alpha", { hasGaps: true }), song(2, "Beta")])).toBe("Alpha, Beta");
    expect(cuts([song(1, "Alpha", { cutAtEnd: true, joinsNext: true }), frag(9, "Tease", joined), song(1, "Alpha", { cutAtStart: true })])).toBe("Alpha");
  });

  it("places a cut on a fragment or a talk at the gap between the songs beside it", () => {
    expect(cuts([song(1, "Alpha", joined), frag(9, "Tease", { cutAtEnd: true }), song(2, "Beta")])).toBe("Alpha, | Beta");
    expect(cuts([song(1, "Alpha"), talk("hello", { cutAtStart: true }), song(2, "Beta")])).toBe("Alpha, | Beta");
    expect(cuts([talk("hello", { cutAtStart: true }), song(1, "Alpha")])).toBe("| Alpha");
  });
});

describe("a song's note names everyone who sat out once (HSA-650)", () => {
  const out = (id: number, name: string, instruments: string[] = [], certainty: "CONFIRMED" | "POSSIBLE" = "CONFIRMED") => ({ id, name, instruments, role: "absent" as const, certainty });
  const guest = { id: 9, name: "Jane Doe", instruments: ["bass"], role: "guest" as const, certainty: "CONFIRMED" as const };
  const noteOf = (lineup: PublicSegment["lineup"]) => lines([song(1, "Alpha", { lineup })]).setlist.notes.map((note) => note.text);

  it("says one, two and four people in one clause", () => {
    expect(noteOf([out(1, "Ann Moe")])).toEqual(["Without Ann Moe"]);
    expect(noteOf([out(1, "Ann Moe"), out(2, "Bob Roe")])).toEqual(["Without Ann Moe or Bob Roe"]);
    expect(noteOf([out(1, "Barry Melton"), out(2, "John Cipollina"), out(3, "Peter Albin"), out(4, "Spencer Dryden")])).toEqual(["Without Barry Melton, John Cipollina, Peter Albin or Spencer Dryden"]);
  });

  it("keeps an instrument with its person, and the guests before the clause", () => {
    expect(noteOf([guest, out(1, "Ann Moe", ["bass"]), out(2, "Bob Roe", ["drums"])])).toEqual(["With Jane Doe on bass; without Ann Moe (bass) or Bob Roe (drums)"]);
  });

  it("keeps a doubtful absence in its own words", () => {
    expect(noteOf([out(1, "Ann Moe"), out(2, "Bob Roe", [], "POSSIBLE"), out(3, "Cy Poe")])).toEqual(["Without Ann Moe or Cy Poe; without Bob Roe, possible"]);
  });
});
