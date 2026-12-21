import { describe, expect, it } from "vitest";
import model from "@/lib/content-model.json";
import { aspectRefusal } from "./aspects";
import {
  addCitation,
  citationChanges,
  citationCount,
  citationDetails,
  citationLine,
  citedByLabel,
  citedByOfEvidence,
  citedOnProblem,
  CITED_FACTS,
  editCitation,
  factOf,
  factWords,
  lastUsedSources,
  removeCitation,
  supportIds,
  valuesOf,
  type CitationValues,
  type PanelCitation,
} from "./cite";

// Invented data only.

const KIND = { show: "SHOW", set: "SET", segment: "SEGMENT", version: "VERSION", variant: "VARIANT", rendition: "RENDITION" } as const;

const stored: PanelCitation = { key: "cite-1", id: 1, rev: 2, aspect: "SEGMENT_EXTENT", sourceId: 9, recordingId: null, contributorId: null, label: 'source "Test Flyer"', place: "p. 1", citedOn: "", excerpt: "", note: "", removed: false };

describe("citing one fact", () => {
  it("offers only stored aspects, each on a kind of record it may cite, each with words, and the whole record first", () => {
    for (const [record, aspects] of Object.entries(CITED_FACTS)) {
      expect(aspects[0]).toBeNull();
      for (const aspect of aspects) {
        if (aspect !== null) expect(model.enums.CitationAspect).toContain(aspect);
        expect(aspectRefusal(aspect, KIND[record as keyof typeof KIND])).toBeNull();
        expect(factWords(aspect)).not.toMatch(/_/);
      }
    }
    expect(factOf(null, "set 2")).toBe("the whole of set 2");
    expect(factOf("SHOW_DATE", "the show")).toBe("the date of the show");
  });

  // HSA-364: every fact of every record reads as a phrase, with no doubled "of" and no "it".
  it("names every fact of every record without a doubled of", () => {
    const names = { show: "the show", set: "set 1", segment: "2 · Test Song", version: "version Test Words", variant: "variant Test Change", rendition: "rendition 1" };
    const expected: Record<string, string> = {
      "show SHOW_DATE": "the date of the show",
      "show SHOW_TIME": "the time of the show",
      "show SHOW_PLACE": "the place of the show",
      "show SHOW_STATUS": "that the show took place",
      "show SHOW_HUNTER_PERFORMED": "whether Hunter performed at the show",
      "show SHOW_BILLING": "the billing of the show",
      "show SHOW_SETLIST": "the setlist of the show",
      "show SHOW_LINEUP": "the lineup of the show",
      "set SET_TYPE": "the set type of set 1",
      "set SET_BAND": "the band of set 1",
      "set SET_INCOMPLETE_REASON": "why the setlist of set 1 is incomplete",
      "set SHOW_LINEUP": "the lineup of set 1",
      "segment SEGMENT_IDENTIFICATION": "which song 2 · Test Song is",
      "segment SEGMENT_VERSION": "the version of 2 · Test Song",
      "segment SEGMENT_DELIVERED_BY": "who spoke or performed 2 · Test Song",
      "segment SEGMENT_EXTENT": "how much of 2 · Test Song was played",
      "segment SEGMENT_CUT_MARKS": "the cuts in the recording of 2 · Test Song",
      "segment SEGMENT_PLAYED": "that 2 · Test Song was played",
      "segment SEGMENT_JOIN": "how 2 · Test Song runs into the next",
      "segment SEGMENT_WORDS": "the words of 2 · Test Song",
      "segment SEGMENT_VOCALS": "the vocals of 2 · Test Song",
      "segment SHOW_LINEUP": "the lineup of 2 · Test Song",
      "version VERSION_WORDING": "the wording of version Test Words",
      "version VERSION_FIRST_KNOWN_FROM": "where version Test Words is first known from",
      "version VERSION_CHANGED_BY": "who changed version Test Words",
      "variant VARIANT_FIRST_KNOWN_FROM": "where variant Test Change is first known from",
      "variant VARIANT_ORIGIN": "the origin of variant Test Change",
      "rendition RENDITION_FIRST_KNOWN_FROM": "where rendition 1 is first known from",
      "rendition RENDITION_ORIGIN": "the origin of rendition 1",
    };
    const seen: string[] = [];
    for (const [record, aspects] of Object.entries(CITED_FACTS)) {
      const name = names[record as keyof typeof names];
      for (const aspect of aspects) {
        if (aspect === null) continue;
        const words = factOf(aspect, name);
        seen.push(`${record} ${aspect}`);
        expect(words, `${record} ${aspect}`).toBe(expected[`${record} ${aspect}`]);
        expect(words).not.toMatch(/ of [^.]* of | it /);
      }
    }
    expect(seen.sort()).toEqual(Object.keys(expected).sort());
  });

  it("takes the draft's evidence as the support, with its place, and refuses own knowledge", () => {
    expect(citedByOfEvidence({ kind: "own" }, null)).toHaveProperty("error");
    expect(citedByOfEvidence({ kind: "recent", evidence: { sourceId: 3, place: "p. 2" } }, 'source "Test Flyer", at p. 2')).toEqual({
      by: { sourceId: 3, recordingId: null, contributorId: null, label: 'source "Test Flyer", at p. 2' },
      place: "p. 2",
    });
    expect(citedByOfEvidence({ kind: "other", type: "recording", id: " 12 ", place: " 1:02 " }, null)).toEqual({
      by: { sourceId: null, recordingId: 12, contributorId: null, label: "recording #12" },
      place: "1:02",
    });
    expect(citedByOfEvidence({ kind: "other", type: "source", id: "x", place: "" }, null)).toHaveProperty("error");
  });

  it("words the support as a change's evidence reads, a line with its place and note, and the other details", () => {
    expect(citedByLabel({ source: "Test Flyer", sourceId: 3, recordingId: null, contributorId: 5, contributor: "Pat Taper" })).toBe('source "Test Flyer", contributor Pat Taper');
    expect(citedByLabel({ sourceId: 3, recordingId: null, contributorId: null })).toBe("source #3");
    expect(citationLine({ label: 'source "Test Flyer"', place: "p. 4", note: "faint" })).toBe('source "Test Flyer", at p. 4 (faint)');
    expect(citationDetails({ citedOn: "2026-12-04", note: "clear on the tape", excerpt: "tape cuts at 4:12" })).toEqual(["Cited on 2026-12-04", "How strong: clear on the tape", 'Excerpt (private): "tape cuts at 4:12"']);
    expect(citationDetails({ citedOn: "", note: "", excerpt: "" })).toEqual([]);
  });

  it("refuses a new citation with no support, or a cited-on date that cannot be, before the save", () => {
    const blank: PanelCitation = { ...stored, key: "cite-new1", id: null, rev: 0, sourceId: null, label: "" };
    expect(citationChanges(1, [], [blank], "the show")[0].error).toBe("Pick a source, a recording or a contributor.");
    expect(citedOnProblem("")).toBeNull();
    expect(citedOnProblem("2026-12-04")).toBeNull();
    expect(citedOnProblem("2026-02-30")).toMatch(/does not exist/);
    expect(citedOnProblem("4 Dec")).toMatch(/full date/);
    expect(citationChanges(1, [], [{ ...blank, sourceId: 9, citedOn: "2026-13-01" }], "the show")[0].error).toMatch(/^Cited on: /);
  });

  it("sends a source and a contributor the draft makes as refs, and needs their changes first (HSA-407)", () => {
    const secondhand: PanelCitation = { ...stored, key: "cite-new1", id: null, rev: 0, sourceId: -1, contributorId: -2, label: "x", note: "Relayed; not seen" };
    const [change] = citationChanges(1, [], [secondhand], "the show");
    expect(change.needs).toEqual(["ns-1", "np-2"]);
    expect(change.edits[0]).toMatchObject({ op: "create", type: "Citation", fields: { sourceId: { ref: "new-source-1" }, contributorId: { ref: "new-person-2" } } });
    // A stored citation changed to a new person is an update with the ref.
    const [update] = citationChanges(1, [stored], [{ ...stored, contributorId: -3 }], "the show");
    expect(update.needs).toEqual(["np-3"]);
    expect(update.edits[0]).toMatchObject({ op: "update", fields: { contributorId: { ref: "new-person-3" } } });
  });

  it("counts a record's citations on every fact, without the removed ones", () => {
    const citations = [stored, { ...stored, key: "cite-2", aspect: null }, { ...stored, key: "cite-3", removed: true }];
    expect(citationCount(citations)).toBe(2);
    expect(citationCount(undefined)).toBe(0);
  });

  it("adds a citation of each kind with every field, and of the whole record", () => {
    const values = (by: Partial<CitationValues["by"]>): CitationValues => ({
      by: { sourceId: null, recordingId: null, contributorId: null, label: "x", ...by },
      place: " 4:12 ",
      citedOn: "2026-12-04",
      excerpt: " tape cuts at 4:12 ",
      note: "clear",
    });
    let list = addCitation([], "cite-new1", null, values({ sourceId: 3, contributorId: 5 }));
    list = addCitation(list, "cite-new2", "SEGMENT_EXTENT", values({ recordingId: 12 }));
    list = addCitation(list, "cite-new3", "SEGMENT_EXTENT", values({ contributorId: 5 }));
    const changes = citationChanges(40, [], list, "set 1");
    expect(changes.map((c) => c.title)).toEqual(["Citation of the whole of set 1", "Citation of how much of set 1 was played", "Citation of how much of set 1 was played"]);
    expect(changes.map((c) => c.edits[0])).toEqual([
      { op: "create", type: "Citation", fields: { entityId: 40, aspect: null, sourceId: 3, contributorId: 5, place: "4:12", citedOn: "2026-12-04", excerpt: "tape cuts at 4:12", note: "clear" } },
      { op: "create", type: "Citation", fields: { entityId: 40, aspect: "SEGMENT_EXTENT", recordingId: 12, place: "4:12", citedOn: "2026-12-04", excerpt: "tape cuts at 4:12", note: "clear" } },
      { op: "create", type: "Citation", fields: { entityId: 40, aspect: "SEGMENT_EXTENT", contributorId: 5, place: "4:12", citedOn: "2026-12-04", excerpt: "tape cuts at 4:12", note: "clear" } },
    ]);
    expect(changes[0].lines.map((l) => l.field)).toEqual(["Supported by", "Where in it", "Cited on", "Excerpt (private)", "How strong"]);
  });

  it("edits a stored citation: an update of only the columns that differ; back as it was, no change", () => {
    const values: CitationValues = { by: { sourceId: null, recordingId: 12, contributorId: null, label: "recording #12" }, place: "p. 1", citedOn: "2026-12-04", excerpt: "", note: "" };
    const edited = editCitation([stored], "cite-1", values);
    expect(edited[0]).toMatchObject({ key: "cite-1", id: 1, aspect: "SEGMENT_EXTENT", recordingId: 12, sourceId: null, citedOn: "2026-12-04" });
    const [change] = citationChanges(30, [stored], edited, "segment 1");
    expect(change).toMatchObject({ kind: "changed", edits: [{ op: "update", type: "Citation", id: 1, rev: 2, fields: { sourceId: null, recordingId: 12, citedOn: "2026-12-04" } }] });
    expect(change.lines).toEqual([
      { field: "Supported by", before: 'source "Test Flyer"', after: "recording #12" },
      { field: "Cited on", before: null, after: "2026-12-04" },
    ]);
    const back = editCitation(edited, "cite-1", { by: { sourceId: 9, recordingId: null, contributorId: null, label: 'source "Test Flyer"' }, place: "p. 1", citedOn: "", excerpt: "", note: "" });
    expect(citationChanges(30, [stored], back, "segment 1")).toEqual([]);
    // A removed stored citation is a delete; a new one removed again is nothing.
    expect(citationChanges(30, [stored], removeCitation(edited, "cite-1"), "segment 1")[0].edits).toEqual([{ op: "delete", type: "Citation", id: 1, rev: 2 }]);
  });

  it("offers the sources last used, newest first, each once, by title", () => {
    const recent = [
      { evidence: { sourceId: 3, place: "p. 2" }, names: { source: "Test Flyer", contributor: null } },
      { evidence: { recordingId: 12 }, names: { source: null, contributor: null } },
      { evidence: { sourceId: 3 }, names: { source: "Test Flyer", contributor: null } },
      { evidence: { sourceId: 4 }, names: { source: "Test Diary", contributor: null } },
      { evidence: { sourceId: 5 } },
    ];
    expect(lastUsedSources(recent)).toEqual([
      { id: 3, label: "Test Flyer" },
      { id: 4, label: "Test Diary" },
    ]);
  });

  it("keeps the source title and the contributor name when only the contributor is edited", () => {
    const titled: PanelCitation = { ...stored, sourceTitle: "Test Flyer", contributorName: null };
    const values = valuesOf(titled);
    expect(values.by).toMatchObject({ sourceTitle: "Test Flyer", contributorName: null });
    // What the form does: the support changes (a contributor is added), so the label is built again from the titles.
    const label = citedByLabel({ sourceId: 9, recordingId: null, contributorId: 5, source: values.by.sourceTitle, contributor: "Test Person" });
    expect(label).toContain("Test Flyer");
    expect(label).toContain("Test Person");
    const edited = editCitation([titled], "cite-1", { ...values, by: { ...values.by, contributorId: 5, contributorName: "Test Person", label } });
    expect(edited[0]).toMatchObject({ sourceTitle: "Test Flyer", contributorName: "Test Person" });
  });

  it("keeps the recording of a citation that names a source and a recording, until the source or the kind changes", () => {
    const both: PanelCitation = { ...stored, recordingId: 12, label: "source and recording" };
    const start = valuesOf(both).by;
    const same = { sourceId: 9, recordingId: 12, contributorId: null };
    expect(supportIds("source", start, same)).toEqual({ sourceId: 9, recordingId: 12, contributorId: null, viaSourceId: null });
    // An edit of the place alone sends no support change.
    const edited = editCitation([both], "cite-1", { ...valuesOf(both), by: { ...start, ...supportIds("source", start, same) }, place: "p. 2" });
    expect(citationChanges(30, [both], edited, "segment 1")[0].edits).toEqual([{ op: "update", type: "Citation", id: 1, rev: 2, fields: { place: "p. 2" } }]);
    // Another source, or the Recording kind, is the curator's choice.
    expect(supportIds("source", start, { ...same, sourceId: 4 }).recordingId).toBeNull();
    expect(supportIds("recording", start, { ...same, recordingId: 13 })).toEqual({ sourceId: null, recordingId: 13, contributorId: null, viaSourceId: null });
  });

  it("sets, changes and clears the via source of a citation (item 201), and refuses one with no source or the same source", () => {
    const start = valuesOf(stored).by;
    const withVia = supportIds("source", start, { sourceId: 9, recordingId: null, contributorId: null, viaSourceId: 40 });
    expect(withVia.viaSourceId).toBe(40);
    // A via source goes only with a source.
    expect(supportIds("contributor", start, { sourceId: null, recordingId: null, contributorId: 5, viaSourceId: 40 }).viaSourceId).toBeNull();
    const label = citedByLabel({ ...withVia, source: "Test Flyer", via: "Test Base" });
    expect(label).toBe('source "Test Flyer", via source "Test Base"');

    const set = editCitation([stored], "cite-1", { ...valuesOf(stored), by: { ...start, ...withVia, label, viaSourceTitle: "Test Base" } });
    expect(set[0]).toMatchObject({ viaSourceId: 40, viaSourceTitle: "Test Base" });
    expect(citationChanges(30, [stored], set, "segment 1")[0].edits).toEqual([{ op: "update", type: "Citation", id: 1, rev: 2, fields: { viaSourceId: 40 } }]);
    const changed = editCitation(set, "cite-1", { ...valuesOf(set[0]), by: { ...valuesOf(set[0]).by, viaSourceId: 41 } });
    expect(citationChanges(30, set, changed, "segment 1")[0].edits[0]).toMatchObject({ fields: { viaSourceId: 41 } });
    const cleared = editCitation(set, "cite-1", { ...valuesOf(set[0]), by: { ...valuesOf(set[0]).by, viaSourceId: null } });
    expect(citationChanges(30, set, cleared, "segment 1")[0].edits[0]).toMatchObject({ fields: { viaSourceId: null } });

    // A new citation with a via names it in its create; the same source twice is refused.
    const added = addCitation([], "cite-new1", null, { ...valuesOf(set[0]) });
    expect(citationChanges(30, [], added, "segment 1")[0].edits[0]).toMatchObject({ fields: { sourceId: 9, viaSourceId: 40 } });
    const twice = addCitation([], "cite-new1", null, { ...valuesOf(set[0]), by: { ...valuesOf(set[0]).by, viaSourceId: 9 } });
    expect(citationChanges(30, [], twice, "segment 1")[0].error).toMatch(/another source/);
  });
});
