import { describe, expect, it } from "vitest";
import { NO_DATE } from "@/lib/records/edit-values";
import type { BandDraft, MemberRow } from "./edit-types";
import { buildBandEdits } from "./band-edits";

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

  it("deletes a removed member with its instruments first", () => {
    const built = build((d) => {
      d.members[0].removed = true;
    });
    expect(built.edits).toEqual([
      { op: "delete", type: "LineupInstrument", id: 50 },
      { op: "delete", type: "LineupEntry", id: 5, rev: 2 },
    ]);
  });

  it("refuses a member with no person and a date that is not a date", () => {
    const built = build((d) => {
      d.members.push(member({ key: "member-new-1", id: null, personId: null }));
      d.members[0].date = { ...NO_DATE, month: "5" };
    });
    expect(built.problems).toContain("Every member needs a person.");
    expect(built.problems.some((p) => p.startsWith("Dates of member 1:"))).toBe(true);
  });
});
