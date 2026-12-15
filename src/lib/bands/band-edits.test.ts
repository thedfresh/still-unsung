import { describe, expect, it } from "vitest";
import { NO_DATE } from "@/lib/records/edit-values";
import type { BandDraft, MemberRow } from "./edit-types";
import { buildBandEdits, memberNames, pickMember } from "./band-edits";
import type { CitationRow } from "@/lib/records/edit-types";

const citation = (patch: Partial<CitationRow> = {}): CitationRow => ({ key: "cite-new-1", id: null, rev: 0, removed: false, aspect: null, sourceId: null, recordingId: null, contributorId: null, label: "", place: "", citedOn: "", excerpt: "", note: "", ...patch });

const member = (patch: Partial<MemberRow> = {}): MemberRow => ({
  key: "member-5",
  id: 5,
  rev: 2,
  removed: false,
  personId: 9,
  personLabel: "Test Player",
  date: NO_DATE,
  certainty: "CONFIRMED",
  sings: false,
  instruments: [{ instrumentId: 1, id: 50 }],
  citations: [],
  ...patch,
});

function baseDraft(): BandDraft {
  return { fields: { name: "Test Band", displayName: "", isHunterBand: true, pageText: "", publicMark: true }, members: [member()], notes: [], citations: [], externalIds: [], references: [] };
}

const build = (change: (draft: BandDraft) => void) => {
  const base = baseDraft();
  const draft = structuredClone(base);
  change(draft);
  return buildBandEdits(3, 4, base, draft);
};

describe("buildBandEdits", () => {
  it("sends only the fields that changed, with the band's rev; no change sends nothing", () => {
    expect(build(() => {}).edits).toEqual([]);
    const built = build((d) => {
      d.fields.isHunterBand = false;
      d.fields.displayName = "The Band";
    });
    expect(built.edits).toEqual([{ op: "update", type: "Band", id: 3, rev: 4, fields: { displayName: "The Band", isHunterBand: false } }]);
  });

  it("saves a new member and its instruments together, by a ref", () => {
    const built = build((d) => {
      d.members.push(member({ key: "member-new-1", id: null, rev: 1, personId: 11, date: { ...NO_DATE, year: "1980" }, instruments: [{ instrumentId: 2, id: null }] }));
    });
    expect(built.problems).toEqual([]);
    expect(built.edits[0]).toMatchObject({ op: "create", type: "LineupEntry", ref: "member-new-1", fields: { bandId: 3, personId: 11, dateYear: 1980, certainty: "CONFIRMED" } });
    expect(built.edits[1]).toEqual({ op: "create", type: "LineupInstrument", fields: { lineupEntryId: { ref: "member-new-1" }, instrumentId: 2 } });
  });

  it("makes the membership certainty editable: it is the only field of the update", () => {
    const built = build((d) => {
      d.members[0].certainty = "PROBABLE";
    });
    expect(built.edits).toEqual([{ op: "update", type: "LineupEntry", id: 5, rev: 2, fields: { certainty: "PROBABLE" } }]);
  });

  it("deletes a removed member with all its parts in one edit", () => {
    const cite = citation({ key: "cite-8", id: 8, rev: 3, sourceId: 4, sourceTitle: "A source", label: 'source "A source"' });
    const base = baseDraft();
    base.members[0].citations = [cite];
    const draft = structuredClone(base);
    draft.members[0].removed = true;
    expect(buildBandEdits(3, 4, base, draft).edits).toEqual([{ op: "delete", type: "LineupEntry", id: 5, rev: 2, withParts: true }]);
    expect(build((d) => (d.members[0].removed = true)).edits).toEqual([{ op: "delete", type: "LineupEntry", id: 5, rev: 2, withParts: true }]);
  });

  it("cites a stored member: a new citation is a create on the member's own ID", () => {
    const built = build((d) => {
      d.members[0].citations = [citation({ sourceId: 4, place: "p. 3" })];
    });
    expect(built.edits).toEqual([{ op: "create", type: "Citation", fields: expect.objectContaining({ entityId: 5, sourceId: 4, place: "p. 3" }) }]);
  });

  it("makes a source made in a member's citation in the same save, before the band's edits", () => {
    const built = build((d) => {
      d.members[0].citations = [citation({ sourceId: -1, sourceTitle: "Test Flyer" })];
    });
    expect(built.problems).toEqual([]);
    expect(built.edits[0]).toEqual({ op: "create", type: "Source", ref: "new-source-1", fields: { title: "Test Flyer" } });
    expect(built.edits).toContainEqual({ op: "create", type: "Citation", fields: expect.objectContaining({ entityId: 5, sourceId: { ref: "new-source-1" } }) });
  });

  it("makes one person when a member and a citation name the same new person", () => {
    const built = build((d) => {
      d.members.push(member({ key: "member-new-1", id: null, rev: 1, instruments: [], personId: -1, personLabel: "New Player" }));
      d.members[0].citations = [citation({ sourceId: 4, contributorId: -1, contributorName: "New Player" })];
    });
    expect(built.edits.filter((e) => e.type === "Person")).toHaveLength(1);
  });

  it("makes a new person in the same save, once for a name used by two members, before the members", () => {
    const made = { personId: -1, personLabel: "New Player" };
    const built = build((d) => {
      d.members.push(member({ key: "member-new-1", id: null, rev: 1, instruments: [], ...made }), member({ key: "member-new-2", id: null, rev: 1, instruments: [], ...made }));
    });
    expect(built.edits.filter((e) => e.type === "Person")).toEqual([{ op: "create", type: "Person", ref: "new-person-1", fields: { name: "New Player" } }]);
    expect(built.edits[0].type).toBe("Person");
    expect(built.edits.filter((e) => e.type === "LineupEntry").map((e) => e.fields?.personId)).toEqual([{ ref: "new-person-1" }, { ref: "new-person-1" }]);
  });

  describe("the review of a change to the members", () => {
    const shows = [
      { id: 1, dateYear: 1976, dateMonth: null, dateDay: null },
      { id: 2, dateYear: 1978, dateMonth: null, dateDay: null },
    ];
    const check = { shows, hunterId: null };
    const run = (change: (draft: BandDraft) => void, input = check) => {
      const base = baseDraft();
      base.members[0].date = { ...NO_DATE, year: "1976", endYear: "1978" };
      const draft = structuredClone(base);
      change(draft);
      return buildBandEdits(3, 4, base, draft, input);
    };

    it("says how many shows a date change gives another lineup", () => {
      const built = run((d) => (d.members[0].date.year = "1977"));
      expect(built.notes).toEqual(["This change gives 1 show of the band another lineup: the lineup of a show starts from the band's members."]);
    });
    it("says nothing for a change that touches no show, or when the review has no shows to count on", () => {
      expect(run((d) => (d.members[0].certainty = "PROBABLE")).notes).toBeUndefined();
      expect(run((d) => (d.members[0].date.year = "1977"), { shows: [], hunterId: null }).notes).toBeUndefined();
    });
    it("counts a removed member's shows", () => {
      expect(run((d) => (d.members[0].removed = true)).notes?.[0]).toContain("2 shows");
    });
  });

  it("tells one person who is a member twice apart by the years, not by a number (HSA-541)", () => {
    const twice = [
      member({ key: "member-1", date: { ...NO_DATE, year: "1977", endYear: "1978" } }),
      member({ key: "member-2", date: { ...NO_DATE, year: "1980" } }),
    ];
    expect([...memberNames(twice).values()]).toEqual(["Test Player (1977–1978)", "Test Player (1980)"]);
    // The card names by the saved years: a year being typed does not move the label.
    const saved = new Map([["member-2", { ...NO_DATE, year: "1980" }]]);
    const typing = [twice[0], { ...twice[1], date: { ...NO_DATE, year: "19" } }];
    expect(memberNames(typing, (row) => saved.get(row.key) ?? row.date).get("member-2")).toBe("Test Player (1980)");
  });

  it("refuses a member with no person and a date that is not a date", () => {
    const built = build((d) => {
      d.members.push(member({ key: "member-new-1", id: null, personId: null }));
      d.members[0].date = { ...NO_DATE, month: "5" };
    });
    expect(built.problems).toContain("Every member needs a person.");
    // A member is named by the person, never by its row (HSA-538). Both rows read "Test Player" here, so each gets "no. N".
    expect(built.problems.some((p) => p.startsWith("The membership of Test Player no. 1:"))).toBe(true);
  });
});

describe("pickMember (HSA-553)", () => {
  const defaults = { 9: [1, 2], 10: [3] };
  const fresh = member({ key: "member-new-1", id: null, rev: 0, personId: null, personLabel: "", instruments: [] });

  it("gives a new member the person's default instruments", () => {
    expect(pickMember(fresh, { personId: 9, personLabel: "Test Player" }, defaults)).toMatchObject({
      personId: 9,
      personLabel: "Test Player",
      instruments: [
        { instrumentId: 1, id: null },
        { instrumentId: 2, id: null },
      ],
    });
  });

  it("swaps the defaults when another person is picked, but keeps instruments ticked by hand", () => {
    const first = pickMember(fresh, { personId: 9, personLabel: "Test Player" }, defaults);
    expect(pickMember(first, { personId: 10, personLabel: "Other Player" }, defaults).instruments).toEqual([{ instrumentId: 3, id: null }]);
    const ticked = { ...first, instruments: [{ instrumentId: 4, id: null }] };
    expect(pickMember(ticked, { personId: 10, personLabel: "Other Player" }, defaults).instruments).toEqual([{ instrumentId: 4, id: null }]);
  });

  it("leaves a stored member's instruments as they are", () => {
    expect(pickMember(member(), { personId: 10, personLabel: "Other Player" }, defaults)).toMatchObject({ personId: 10, instruments: [{ instrumentId: 1, id: 50 }] });
  });
});
