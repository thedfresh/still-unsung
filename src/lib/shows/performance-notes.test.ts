import { describe, expect, it } from "vitest";
import type { PublicLineupLine } from "@/lib/data/public/show-types";
import { buildPerformanceNotes, hasPerformanceNotes } from "./performance-notes";
import { hunterOut, set, song, talk, vocal } from "./test-objects";

function line(name: string, over: Partial<PublicLineupLine> = {}): PublicLineupLine {
  return { id: 1, name, personSlug: null, instruments: [], role: "guest", certainty: "CONFIRMED", ...over };
}

const titles = (songs: { title: string }[]) => songs.map((one) => one.title);

describe("buildPerformanceNotes", () => {
  it("groups each person's songs in setlist order, across sets, and leaves Hunter out", () => {
    const jane = vocal("Jane Doe", { personSlug: "jane-doe" });
    const sets = [
      set([song(1, "Alpha", { vocals: [jane] }), song(2, "Beta"), talk("hi"), song(3, "Gamma", { vocals: [{ ...jane }, vocal("Robert Hunter", { isHunter: true })] })], { label: "Set 1" }),
      set([song(4, "Delta", { derivedSingers: [{ name: "Jane Doe", personSlug: "jane-doe" }] }), song(5, "Epsilon", { vocals: [vocal("John Roe")] })], { label: "Set 2" }),
    ];
    const notes = buildPerformanceNotes(sets, [line("Jane Doe", { personSlug: "jane-doe", role: "member", instruments: ["guitar"] })]);
    expect(notes.people.map((person) => [person.name, titles(person.sang)])).toEqual([
      ["Jane Doe", ["Alpha", "Gamma", "Delta"]],
      ["John Roe", ["Epsilon"]],
    ]);
    expect(notes.people[0]).toMatchObject({ personSlug: "jane-doe", role: "member", instruments: ["guitar"] });
    expect(notes.people[1]).toMatchObject({ role: null, instruments: [] });
    expect(notes.anyOtherSinger).toBe(true);
  });

  it("gives no card to a guest who only played, on a song, in a set or at the whole show (HSA-418)", () => {
    const sax = line("Sax Guest", { instruments: ["saxophone"] });
    const sets = [
      set([song(1, "Alpha", { lineup: [sax] }), song(2, "Beta")], { label: "Set 1" }),
      set([song(3, "Gamma")], { label: "Encore", lineup: [line("Set Guest")] }),
    ];
    const notes = buildPerformanceNotes(sets, [line("Show Guest", { certainty: "POSSIBLE" }), line("Band Member", { role: "member" }), line("Gone", { role: "absent" })]);
    expect(notes.people).toEqual([]);
    expect(hasPerformanceNotes(notes)).toBe(false);
  });

  it("keeps the card of a guest who sang, with their instruments and part, and lists no fragments: the setlist notes name them", () => {
    const guest = line("Harp Guest", { instruments: ["harmonica"] });
    const sets = [set([song(1, "Alpha", { vocals: [vocal("Harp Guest")], lineup: [guest] }), song(2, "Beta", { lineup: [guest] }), song(3, "Tease", { extent: "FRAGMENT", counting: "fragment" })])];
    const notes = buildPerformanceNotes(sets, []);
    expect(notes.people).toHaveLength(1);
    expect(notes.people[0]).toMatchObject({ role: "guest", instruments: ["harmonica"] });
    expect(titles(notes.people[0].sang)).toEqual(["Alpha"]);
    expect(Object.keys(notes)).not.toContain("fragments");
  });

  it("gives no entry to Hunter as a guest, or to a person with no public name", () => {
    const notes = buildPerformanceNotes([set([song(1, "Alpha", { vocals: [vocal(null)] })])], [line("Robert Hunter", { isHunter: true }), line("")]);
    expect(notes.people).toEqual([]);
    expect(notes.anyOtherSinger).toBe(true);
  });

  it("explains the colour when the only other singer is not named", () => {
    const notes = buildPerformanceNotes(
      [set([song(1, "Alpha", { vocals: [vocal(null)] }), song(2, "Tease", { counting: "fragment" }), song(3, "Stop", { extent: "ABORTED", counting: "aborted" })])],
      [],
    );
    expect(notes.people).toEqual([]);
    expect(titles(notes.unnamedSung)).toEqual(["Alpha"]);
    expect(hasPerformanceNotes(notes)).toBe(true);
    const only = buildPerformanceNotes([set([song(1, "Alpha", { vocals: [vocal(null)] })])], []);
    expect(hasPerformanceNotes(only)).toBe(true);
    expect(hasPerformanceNotes(buildPerformanceNotes([set([song(1, "Alpha")])], []))).toBe(false);
  });

  it("lists the songs Hunter sat out inside a set he played, not those of a set he sat out (HSA-400)", () => {
    const notes = buildPerformanceNotes(
      [
        set([song(1, "Kept"), song(2, "Sat Out", { lineup: [hunterOut()], hunterSatOut: true })]),
        set([song(3, "Set Song", { lineup: [hunterOut()], hunterSatOut: true })], { lineup: [hunterOut()], hunterSatOut: true }),
      ],
      [],
    );
    expect(titles(notes.satOut)).toEqual(["Sat Out"]);
    expect(notes.people).toEqual([]);
    expect(hasPerformanceNotes(notes)).toBe(true);
  });

  it("lists the songs he probably sat out apart from those he sat out", () => {
    const out = (id: number, title: string, certainty: "CONFIRMED" | "PROBABLE") => song(id, title, { lineup: [hunterOut(certainty)], hunterSatOut: true });
    const notes = buildPerformanceNotes([set([out(1, "Sure", "CONFIRMED"), out(2, "Doubted", "PROBABLE")])], []);
    expect([titles(notes.satOut), titles(notes.probablySatOut)]).toEqual([["Sure"], ["Doubted"]]);
    expect(hasPerformanceNotes(buildPerformanceNotes([set([out(2, "Doubted", "PROBABLE")])], []))).toBe(true);
  });

  it("lists a song Hunter sat out once when two rows hold it", () => {
    const row = song(2, "Split", { id: 77, hunterSatOut: true });
    const notes = buildPerformanceNotes([set([row, song(3, "Between"), { ...row }])], []);
    expect(titles(notes.satOut)).toEqual(["Split"]);
  });

  it("lists every song of a set only a private entry says he sat out (no lineup line explains the grey)", () => {
    const notes = buildPerformanceNotes([set([song(1, "One"), song(2, "Two")], { hunterSatOut: true })], []);
    expect(titles(notes.satOut)).toEqual(["One", "Two"]);
  });
});
