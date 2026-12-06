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
    expect(notes.people[0]).toMatchObject({ personSlug: "jane-doe", role: "member", instruments: ["guitar"], playedOn: [] });
    expect(notes.people[1]).toMatchObject({ role: null, instruments: [] });
    expect(notes.anyOtherSinger).toBe(true);
  });

  it("lists a guest who only played, on a song, in a set or at the whole show, with instruments and 'possible'", () => {
    const sax = line("Sax Guest", { instruments: ["saxophone"] });
    const sets = [
      set([song(1, "Alpha", { lineup: [sax] }), song(2, "Beta", { lineup: [{ ...sax, instruments: ["flute"] }] })], { label: "Set 1" }),
      set([song(3, "Gamma")], { label: "Encore", lineup: [line("Set Guest")] }),
    ];
    const notes = buildPerformanceNotes(sets, [line("Show Guest", { certainty: "POSSIBLE" }), line("Band Member", { role: "member" }), line("Gone", { role: "absent" })]);
    expect(notes.people.map((person) => person.name)).toEqual(["Sax Guest", "Set Guest", "Show Guest"]);
    expect(notes.people[0]).toMatchObject({ role: "guest", instruments: ["saxophone", "flute"], sang: [] });
    expect(titles(notes.people[0].playedOn)).toEqual(["Alpha", "Beta"]);
    expect(notes.people[1]).toMatchObject({ playedIn: ["Encore"], playedOn: [] });
    expect(notes.people[2]).toMatchObject({ role: "guest", certainty: "POSSIBLE", sang: [], playedOn: [] });
    expect(notes.anyOtherSinger).toBe(false);
  });

  it("gives a guest who sang and played one entry, and lists the fragments apart", () => {
    const guest = line("Harp Guest", { instruments: ["harmonica"] });
    const sets = [set([song(1, "Alpha", { vocals: [vocal("Harp Guest")], lineup: [guest] }), song(2, "Beta", { lineup: [guest] }), song(3, "Tease", { extent: "FRAGMENT", counting: "fragment" })])];
    const notes = buildPerformanceNotes(sets, []);
    expect(notes.people).toHaveLength(1);
    expect(notes.people[0]).toMatchObject({ role: "guest", instruments: ["harmonica"] });
    expect([titles(notes.people[0].sang), titles(notes.people[0].playedOn)]).toEqual([["Alpha"], ["Alpha", "Beta"]]);
    expect(titles(notes.fragments)).toEqual(["Tease"]);
  });

  it("gives no entry to Hunter as a guest, or to a person with no public name", () => {
    const notes = buildPerformanceNotes([set([song(1, "Alpha", { vocals: [vocal(null)] })])], [line("Robert Hunter", { isHunter: true }), line("")]);
    expect(notes.people).toEqual([]);
    expect(notes.anyOtherSinger).toBe(true);
  });

  it("explains the colour when the only other singer is not named, and lists aborted songs with the fragments", () => {
    const notes = buildPerformanceNotes(
      [set([song(1, "Alpha", { vocals: [vocal(null)] }), song(2, "Tease", { counting: "fragment" }), song(3, "Stop", { extent: "ABORTED", counting: "aborted" })])],
      [],
    );
    expect(notes.people).toEqual([]);
    expect(titles(notes.unnamedSung)).toEqual(["Alpha"]);
    expect(notes.fragments.map((one) => [one.title, one.fragment, one.aborted])).toEqual([["Tease", true, false], ["Stop", false, true]]);
    expect(hasPerformanceNotes(notes)).toBe(true);
    const only = buildPerformanceNotes([set([song(1, "Alpha", { vocals: [vocal(null)] })])], []);
    expect(only.fragments).toEqual([]);
    expect(hasPerformanceNotes(only)).toBe(true);
    expect(hasPerformanceNotes(buildPerformanceNotes([set([song(1, "Alpha")])], []))).toBe(false);
  });

  it("names a guest of a whole set by the set's label, with the shared fallback", () => {
    const notes = buildPerformanceNotes([set([song(1, "Alpha")], { label: "", lineup: [line("Set Guest")] })], []);
    expect(notes.people[0].playedIn).toEqual(["Set"]);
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
