import { describe, expect, it } from "vitest";
import { draftOfData, staleSince, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { newPersonNamed } from "@/lib/people/new-person";
import { addBill } from "./draft-ops";
import { instrumentsAbove } from "./draft-inherited";
import { addGuest, entryOfPerson, fillLineup, newPeopleInDraft, patchEntry, removeEntry, setFacts, toggleAbsent } from "./draft-lineup";
import type { ShowEditData } from "./edit-types";
import { editSegment, editShowExtras } from "./test-objects";

const instruments = [{ id: 1, label: "Guitar" }, { id: 2, label: "Bass" }];
const stored = { id: 70, rev: 3, personId: 9, personName: "Test Player", absent: true, sings: false, certainty: "CONFIRMED", instruments: [] };
const show = (over: Partial<ShowEditData> = {}): ShowEditData => ({
  id: 1, rev: 1, title: "Show", year: 1980, month: 1, day: 2, dateAsWritten: null, place: null, placeNameId: null, billedAs: null, band: { id: 5, label: "Band" }, status: "TOOK_PLACE",
  bill: [], lineup: [stored], lineupBands: [], instruments,
  sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: [] }],
  setTypes: [{ id: 1, label: "Set" }], incompleteReasons: [], defaultWorkKindId: null, publicHref: null, legacy: null,
  ...editShowExtras(),
  ...over,
});
const base = (): DraftDoc => draftOfData(show());
const bands = [{ id: 5, label: "Band", members: [{ personId: 11, name: "Band Member", instruments: ["Guitar"], instrumentIds: [1] }] }];
const build = (work: DraftDoc) => buildChanges(base(), work, [{ id: 1, label: "Set" }], null, [], instruments, [], bands);

describe("a new person made in the show editor (item 152)", () => {
  it("is made with a new guest in the same save: the person comes first and the entry needs it", () => {
    const person = newPersonNamed("Gus Smith", newPeopleInDraft(base()));
    expect(person).toEqual({ id: -1, label: "Gus Smith" });
    const changes = build(addGuest(base(), "show", person, []));
    expect(changes.map((c) => c.key)).toEqual(["np-1", "lu-new1"]);
    expect(changes[0]).toMatchObject({ kind: "new", edits: [{ op: "create", type: "Person", ref: "new-person-1", fields: { name: "Gus Smith" } }] });
    expect(changes[1].needs).toEqual(["np-1"]);
    expect(changes[1].edits[0].fields).toMatchObject({ personId: { ref: "new-person-1" } });
  });

  it("gives one typed name one person at the show and a set, and drops the person with the last row", () => {
    let work = addGuest(base(), "show", newPersonNamed("Gus Smith", newPeopleInDraft(base())), []);
    const again = newPersonNamed("gus  smith", newPeopleInDraft(work));
    expect(again.id).toBe(-1);
    const setKey = work.sets[0].key;
    work = addGuest(work, setKey, again, []);
    expect(build(work).filter((c) => c.key.startsWith("np-"))).toHaveLength(1);
    work = removeEntry(removeEntry(work, "show", work.lineup[1].key), setKey, work.sets[0].lineup[0].key);
    expect(build(work)).toEqual([]);
  });

  it("is made with a new bill act in the same save", () => {
    const person = newPersonNamed("Gus Smith", []);
    const changes = build(addBill(base(), { kind: "person", id: person.id }, person.label, "OPENER", "CONFIRMED"));
    expect(changes.map((c) => c.key)).toEqual(["np-1", "bill-new1"]);
    expect(changes[1].needs).toEqual(["np-1"]);
    expect(changes[1].edits[0].fields).toMatchObject({ actPersonId: { ref: "new-person-1" } });
  });
});

describe("the lineup of the draft", () => {
  it("takes a stored absent entry back on a click, and puts it again on the next", () => {
    const person = { id: 9, label: "Test Player" };
    const taken = toggleAbsent(base(), "show", person);
    expect(taken.lineup[0].removed).toBe(true);
    expect(build(taken)[0]).toMatchObject({ kind: "removed", edits: [{ op: "delete", type: "LineupEntry", id: 70, rev: 3 }] });
    expect(toggleAbsent(taken, "show", person).lineup[0].removed).toBe(false);
    expect(build(toggleAbsent(taken, "show", person))).toEqual([]);
  });

  it("switches a stored present entry to absent and back, with no change and no delete", () => {
    const present = { ...stored, absent: false, sings: true, instruments: [{ instrumentId: 1, id: 500 }, { instrumentId: 2, id: 501 }] };
    const doc = draftOfData(show({ lineup: [present] }));
    const person = { id: 9, label: "Test Player" };
    const out = toggleAbsent(doc, "show", person);
    expect(out.lineup[0]).toMatchObject({ absent: true, removed: false });
    const back = toggleAbsent(out, "show", person);
    expect(back.lineup[0]).toMatchObject({ absent: false, removed: false });
    expect(buildChanges(doc, back, [{ id: 1, label: "Set" }], null, [], instruments)).toEqual([]);
    // Instruments compared as a set: the same picks in another order are no change.
    const turned = patchEntry(doc, "show", doc.lineup[0].key, { instruments: [...doc.lineup[0].instruments].reverse() });
    expect(buildChanges(doc, turned, [{ id: 1, label: "Set" }], null, [], instruments)).toEqual([]);
  });

  it("marks a member absent with a new show-level entry, and drops it on a second click", () => {
    const person = { id: 11, label: "Other Player" };
    const absent = toggleAbsent(base(), "show", person);
    const [change] = build(absent);
    expect(change.kind).toBe("new");
    expect(change.edits).toEqual([{ op: "create", type: "LineupEntry", ref: "lu-new1", fields: { showId: 1, personId: 11, absent: true, sings: false, certainty: "CONFIRMED" } }]);
    expect(build(toggleAbsent(absent, "show", person))).toEqual([]);
  });

  it("copies the default instruments into a guest, and lets the user change them", () => {
    const guest = addGuest(base(), "show", { id: 12, label: "Guest Player" }, [1]);
    expect(guest.lineup[1].instruments).toEqual([{ instrumentId: 1, id: null }]);
    const changed = patchEntry(guest, "show", "lu-new1", { instruments: [{ instrumentId: 2, id: null }], sings: true, certainty: "PROBABLE" });
    const [change] = build(changed);
    expect(change.edits).toEqual([
      { op: "create", type: "LineupEntry", ref: "lu-new1", fields: { showId: 1, personId: 12, absent: false, sings: true, certainty: "PROBABLE" } },
      { op: "create", type: "LineupInstrument", fields: { lineupEntryId: { ref: "lu-new1" }, instrumentId: 2 } },
    ]);
    expect(change.lines.map((line) => line.field)).toEqual(["Person", "At", "Instruments", "Sings", "How sure"]);
    expect(entryOfPerson(removeEntry(changed, "show", "lu-new1"), "show", 12)).toBeUndefined();
  });

  it("puts a set-level entry on a new set behind the set's own change", () => {
    const work = base();
    const withSet = { ...work, sets: [...work.sets, { key: "set-new1", id: null, rev: 0, position: 0, setTypeId: 1, band: null, incompleteReasonId: null, pageText: "", publicMark: true, segments: [], lineup: [] }] };
    const changes = build(addGuest(withSet, "set-new1", { id: 12, label: "Guest Player" }, []));
    const entry = changes.find((c) => c.key.startsWith("lu-"))!;
    expect(entry.needs).toEqual(["set-new1"]);
    expect(entry.edits[0]).toMatchObject({ fields: { setId: { ref: "set-new1" }, personId: 12 } });
  });

  it("writes a set-level entry on a stored set with the set's ID", () => {
    const [change] = build(addGuest(base(), "set-20", { id: 12, label: "Guest Player" }, []));
    expect(change.title).toBe("Also at set 1: Guest Player");
    expect(change.edits[0]).toMatchObject({ fields: { setId: 20, personId: 12 } });
  });

  it("opens a draft kept before the lineup existed, with the lineup filled from the stored show", () => {
    const old = base() as Partial<DraftDoc> & Omit<DraftDoc, "lineup">;
    delete old.lineup;
    const oldSets = old.sets!.map((set) => ({ ...set, lineup: undefined }));
    const filled = fillLineup({ ...old, sets: oldSets as never }, draftOfData(show({ lineup: [stored] })));
    expect(filled.lineup).toHaveLength(1);
    expect(filled.sets[0].lineup).toEqual([]);
  });

  it("sets a member's own facts with a new entry from the member's instruments, and drops it when they are cleared (HSA-354)", () => {
    const member = { id: 11, label: "Band Member" };
    for (const level of ["show", "set-20"]) {
      // Sings: a present entry with the member's instruments.
      const sings = setFacts(base(), level, member, [1], { sings: true });
      const [change] = build(sings);
      expect(change.edits).toEqual([
        { op: "create", type: "LineupEntry", ref: "lu-new1", fields: { ...(level === "show" ? { showId: 1 } : { setId: 20 }), personId: 11, absent: false, sings: true, certainty: "CONFIRMED" } },
        { op: "create", type: "LineupInstrument", fields: { lineupEntryId: { ref: "lu-new1" }, instrumentId: 1 } },
      ]);
      expect(build(setFacts(sings, level, member, [1], { sings: false }))).toEqual([]);
      // Instruments for this show only, then back to the band's.
      const bass = setFacts(base(), level, member, [1], { instruments: [{ instrumentId: 2, id: null }] });
      expect(build(bass)[0].lines).toContainEqual({ field: "Instruments", before: null, after: "Bass" });
      expect(build(setFacts(bass, level, member, [1], { instruments: [{ instrumentId: 1, id: null }] }))).toEqual([]);
      // Counts as and how sure.
      const counted = setFacts(setFacts(base(), level, member, [], { memberOverride: "GUEST" }), level, member, [], { certainty: "PROBABLE" });
      const [made] = build(counted);
      expect(made.edits[0].fields).toMatchObject({ memberOverride: "GUEST", certainty: "PROBABLE" });
      expect(made.lines).toContainEqual({ field: "Counts as", before: null, after: "Guest" });
      expect(build(setFacts(setFacts(counted, level, member, [], { memberOverride: null }), level, member, [], { certainty: "CONFIRMED" }))).toEqual([]);
    }
  });

  it("starts a member's line from the nearest entry above, else the band's instruments (HSA-354)", () => {
    const doc = { ...base(), show: { ...base().show, fields: { ...base().show.fields, bandId: 5 } } };
    expect(instrumentsAbove(doc, bands, "show", 11)).toEqual([1]);
    const bassAtShow = setFacts(doc, "show", { id: 11, label: "Band Member" }, [1], { instruments: [{ instrumentId: 2, id: null }] });
    expect(instrumentsAbove(bassAtShow, bands, "set-20", 11)).toEqual([2]);
    expect(instrumentsAbove(bassAtShow, bands, "show", 11)).toEqual([1]);
  });

  it("changes and clears counts as, sings and how sure on a stored entry, absent or present (HSA-354)", () => {
    // The stored entry is absent: how sure and sings change on it.
    const unsure = patchEntry(base(), "show", "lu-70", { certainty: "POSSIBLE", sings: true });
    expect(build(unsure)[0].edits).toEqual([{ op: "update", type: "LineupEntry", id: 70, rev: 3, fields: { sings: true, certainty: "POSSIBLE" } }]);
    // Counts as: set, then cleared back to "by band dates".
    const present = draftOfData(show({ lineup: [{ ...stored, absent: false, memberOverride: "MEMBER" }] }));
    const cleared = setFacts(present, "show", { id: 9, label: "Test Player" }, [], { memberOverride: null });
    const [change] = buildChanges(present, cleared, [{ id: 1, label: "Set" }], null, [], instruments);
    expect(change.edits).toEqual([{ op: "update", type: "LineupEntry", id: 70, rev: 3, fields: { memberOverride: null } }]);
    expect(change.lines).toEqual([{ field: "Counts as", before: "Member", after: "By band dates" }]);
    // A stored entry the user took away comes back, present, on the next fact.
    const back = setFacts(removeEntry(present, "show", "lu-70"), "show", { id: 9, label: "Test Player" }, [], { sings: true });
    expect(back.lineup).toHaveLength(1);
    expect(back.lineup[0]).toMatchObject({ removed: false, absent: false, sings: true });
  });

  it("clears a stored member entry and keeps it again: no change (HSA-354)", () => {
    const present = draftOfData(show({ lineup: [{ ...stored, absent: false, sings: true }] }));
    const cleared = removeEntry(present, "show", "lu-70");
    expect(buildChanges(present, cleared, [{ id: 1, label: "Set" }], null, [], instruments)[0]).toMatchObject({ kind: "removed" });
    const kept = removeEntry(cleared, "show", "lu-70", false);
    expect(buildChanges(present, kept, [{ id: 1, label: "Set" }], null, [], instruments)).toEqual([]);
  });

  it("follows the current defaults until the curator picks instruments, on a set and on a song under it (HSA-354)", () => {
    const member = { id: 11, label: "Band Member" };
    const withSong = draftOfData(show({ sets: [{ ...show().sets[0], segments: [editSegment()] }], lineupBands: bands }));
    const doc = { ...withSong, show: { ...withSong.show, fields: { ...withSong.show.fields, bandId: 5 } } };
    const song = doc.sets[0].segments[0].key;
    const instrumentsOf = (d: DraftDoc, level: string) => instrumentsAbove(d, bands, level, 11);
    // Sings on the set and on the song under it: the entries hold no instruments of their own.
    const sings = setFacts(setFacts(doc, "set-20", member, [1], { sings: true }), song, member, [1], { sings: true });
    expect(entryOfPerson(sings, "set-20", 11)).toMatchObject({ instruments: [], follows: true });
    expect(entryOfPerson(sings, song, 11)).toMatchObject({ instruments: [], follows: true });
    const built = (d: DraftDoc) => buildChanges(doc, d, [{ id: 1, label: "Set" }], null, [], instruments, [], bands);
    const instrumentIds = (d: DraftDoc) => built(d).flatMap((c) => c.edits).filter((e) => e.type === "LineupInstrument").map((e) => e.fields?.instrumentId);
    expect(instrumentIds(sings)).toEqual([1, 1]);
    // The show's instruments change to bass: the set and the song follow, on screen and in the save.
    const bass = setFacts(sings, "show", member, [1], { instruments: [{ instrumentId: 2, id: null }] });
    expect(instrumentsOf(bass, "set-20")).toEqual([2]);
    expect(instrumentsOf(bass, song)).toEqual([2]);
    expect(instrumentIds(bass)).toEqual([2, 2, 2]);
    const lines = built(bass).filter((c) => c.title.includes("set 1") || c.title.includes("segment"));
    expect(lines.every((c) => c.lines.some((l) => l.field === "Instruments" && l.after === "Bass"))).toBe(true);
    // Clearing the set fact leaves nothing when the instruments are still the defaults.
    expect(entryOfPerson(setFacts(sings, "set-20", member, [1], { sings: false }), "set-20", 11)).toBeUndefined();
    // Picked instruments stay as picked.
    const picked = setFacts(sings, "set-20", member, [1], { instruments: [{ instrumentId: 2, id: null }] });
    expect(entryOfPerson(picked, "set-20", 11)).toMatchObject({ follows: false });
    expect(setFacts(picked, "set-20", member, [1], { sings: false }).sets[0].lineup).toHaveLength(1);
  });

  it("returns a stored absent entry to removed when its facts are set back (HSA-354)", () => {
    const person = { id: 9, label: "Test Player" };
    const taken = toggleAbsent(base(), "show", person);
    expect(taken.lineup[0]).toMatchObject({ removed: true, absent: true });
    const sings = setFacts(taken, "show", person, [1], { sings: true });
    expect(sings.lineup[0]).toMatchObject({ removed: false, absent: false, sings: true });
    expect(build(sings)[0].edits[0]).toMatchObject({ op: "update", id: 70 });
    const undone = setFacts(sings, "show", person, [1], { sings: false });
    expect(undone.lineup[0]).toMatchObject({ removed: true, absent: true, instruments: [] });
    expect(build(undone)).toEqual(build(taken));
  });

  it("sets a fact on a song and clears it again: no entry (HSA-354)", () => {
    const work = base();
    const withSong = { ...work, sets: [{ ...work.sets[0], segments: [{ key: "seg-30", id: 30, rev: 1, lineup: [], vocals: [] } as never] }] };
    const member = { id: 11, label: "Band Member" };
    const sings = setFacts(withSong, "seg-30", member, [1], { sings: true });
    expect(entryOfPerson(sings, "seg-30", 11)).toMatchObject({ sings: true, follows: true, instruments: [] });
    expect(entryOfPerson(setFacts(sings, "seg-30", member, [1], { sings: false }), "seg-30", 11)).toBeUndefined();
  });

  it("counts a changed lineup entry as a change since the draft began", () => {
    const later = draftOfData(show({ lineup: [{ ...stored, rev: 4 }] }));
    expect(staleSince(base(), later)).toMatchObject({ lineup: 1 });
    expect(staleSince(base(), base())).toBeNull();
  });
});
