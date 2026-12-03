import { describe, expect, it } from "vitest";
import { formatReadout, type LinkInfo, type ParentInfo, type ReadoutItem } from "@/lib/changes/readout";
import { storedReadoutItem } from "@/lib/changes/readout-stored";

const show: ParentInfo = { key: "Show:1", type: "Show", label: "Show 1980-11-14, WHFS-FM Studio" };
const link = (type: string, name: string, isNew = false): LinkInfo => ({ type, label: type === "Set" ? name : `${type} "${name}"`, name, isNew });
const none = { before: {}, after: {} };

function create(type: string, label: string, after: Record<string, unknown>, parent: ParentInfo | null, links: Record<string, LinkInfo> = {}): ReadoutItem {
  return { op: "create", type, label, before: null, after, links: { before: {}, after: links }, parent };
}

/** A mixed changeset: new segments and references under one show, a new work, an overwrite. */
function mixed(): ReadoutItem[] {
  return [
    create("Segment", "Hunter talks about Terrapin Station, 1980-11-14", { id: 11, setId: 5, sortKey: "a1", delivery: "SPOKEN", summary: "Hunter talks about Terrapin Station.", isPublic: true, wordsPublic: false }, show, { setId: link("Set", "1980-11-14, set 1") }),
    create("Segment", "Ripple, 1980-11-14", { id: 12, setId: 5, sortKey: "a2", workId: 7, workCertainty: "POSSIBLE", isPublic: false }, show, { setId: link("Set", "1980-11-14, set 1"), workId: link("Work", "Ripple") }),
    create("Reference", "Reference", { id: 21, fromId: 11, toId: 8, referenceKindId: 4, certainty: "PROBABLE" }, show, {
      fromId: link("Segment", "Hunter talks about Terrapin Station, 1980-11-14"),
      toId: link("Work", "Terrapin Station"),
      referenceKindId: link("ReferenceKind", "mentions"),
    }),
    create("BillEntry", "BillEntry", { id: 22, showId: 1, actBandId: 3, role: "HEADLINER", position: 1 }, show, { actBandId: link("Band", "Roadhog"), showId: link("Show", "1980-11-14") }),
    create("Person", "Person \"Walter Scott\"", { id: 30, name: "Walter Scott" }, { key: "Person:30", type: "Person", label: "Person \"Walter Scott\"" }),
    create("Note", "Note \"Check the tape\"", { id: 40, body: "Check the tape", isPublic: false }, null),
    {
      op: "update", type: "Show", label: "Show 1980-11-14, WHFS-FM Studio",
      before: { id: 1, rev: 1, timeLabel: "Early", notes: null },
      after: { id: 1, rev: 2, timeLabel: "Late", notes: "Aired live." },
      links: none, parent: show,
    },
  ];
}


describe("formatReadout", () => {
  const text = formatReadout(mixed());
  it("words who can see each record and shows no raw flags or system fields", () => {
    expect(text).toContain("who can see it: public: summary and references · words: private");
    expect(text).toContain("who can see it: not public");
    expect(text).toContain("who can see it: private note");
    for (const raw of ["isPublic", "wordsPublic", "sortKey", "rev", "setId: 5"]) expect(text).not.toContain(raw);
    expect(text).not.toContain("true");
  });
});

describe("storedReadoutItem", () => {
  it("builds the same text from a stored item as from the preview item", () => {
    const [item] = mixed();
    const stored = storedReadoutItem({ type: item.type, label: item.label, action: "CREATE", before: null, after: item.after, detail: { links: item.links, parent: item.parent } });
    expect(formatReadout([stored])).toBe(formatReadout([item]));
  });
});
