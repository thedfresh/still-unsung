import { describe, expect, it } from "vitest";
import type { DraftPanel } from "@/lib/records/record-panel";
import type { ExternalIdRow } from "@/lib/records/edit-types";
import { idFromAddress, recordingIdFields, recordingIdValue, setRecordingId } from "./recording-ids";

// HSA-553: a recording's outside IDs in its Details. Invented values only.

const ARCHIVE = 7;
const ETREE = 8;
const row = (over: Partial<ExternalIdRow>): ExternalIdRow => ({ key: "x", id: null, rev: 0, linkSystemId: ARCHIVE, value: "", removed: false, ...over });
const panel = (externalIds: ExternalIdRow[]): DraftPanel => ({ entityId: 1, notes: [], mentions: [], citations: [], externalIds }) as DraftPanel;
let made = 0;
const newKey = () => `new-${++made}`;

describe("a recording's outside IDs in its Details", () => {
  it("are the systems that the list holds, in the order of the fields", () => {
    expect(recordingIdFields([{ id: ETREE, label: "EtreeDB" }, { id: ARCHIVE, label: "Live Music Archive" }, { id: 9, label: "YouTube" }, { id: 10, label: "Vimeo" }, { id: 11, label: "DOI" }])).toEqual([
      { label: "Live Music Archive ID", system: "Live Music Archive", linkSystemId: ARCHIVE },
      { label: "etree ID", system: "EtreeDB", linkSystemId: ETREE },
      { label: "Vimeo ID", system: "Vimeo", linkSystemId: 10 },
      { label: "YouTube ID", system: "YouTube", linkSystemId: 9 },
    ]);
    expect(recordingIdFields([{ id: 11, label: "DOI" }])).toEqual([]);
  });

  it("take the ID out of a whole address of the field's own system", () => {
    for (const address of ["https://vimeo.com/123456789", " vimeo.com/123456789/ ", "https://www.vimeo.com/123456789?share=copy#t=10s", "https://vimeo.com/channels/staff-picks/123456789", "https://player.vimeo.com/video/123456789?title=0"]) {
      expect(idFromAddress("Vimeo", address), address).toBe("123456789");
    }
    for (const address of ["https://www.youtube.com/watch?v=abc-DEF_123", "https://m.youtube.com/watch?list=x&v=abc-DEF_123&t=5", "https://www.youtube.com/live/abc-DEF_123", "https://youtube.com/shorts/abc-DEF_123?x=1", "https://youtu.be/abc-DEF_123?si=y"]) {
      expect(idFromAddress("YouTube", address), address).toBe("abc-DEF_123");
    }
  });

  it("leave other text, another system's address and an unlisted video's address as typed", () => {
    for (const text of ["123456789", " 12 ", "", "https://youtu.be/abc-DEF_123", "https://vimeo.com/123456789/a1b2c3", "https://player.vimeo.com/video/123456789?h=a1b2c3", "https://example.test/123456789"]) {
      expect(idFromAddress("Vimeo", text), text).toBe(text);
    }
    expect(idFromAddress("YouTube", "https://vimeo.com/123456789")).toBe("https://vimeo.com/123456789");
    expect(idFromAddress("EtreeDB", "https://vimeo.com/123456789")).toBe("https://vimeo.com/123456789");
  });

  it("show the first row of the system, or nothing when that row is removed or missing", () => {
    const p = panel([row({ key: "b", id: 2, value: "item-16" }), row({ key: "c", id: 3, value: "item-24" })]);
    expect(recordingIdValue(p, ARCHIVE)).toBe("item-16");
    expect(recordingIdValue(panel([row({ key: "a", id: 1, value: "gone", removed: true }), row({ key: "b", id: 2, value: "item-24" })]), ARCHIVE)).toBe("");
    expect(recordingIdValue(p, ETREE)).toBe("");
    expect(recordingIdValue(undefined, ARCHIVE)).toBe("");
  });

  it("stay on the same row when a field with two rows of one system is emptied and typed again", () => {
    const two = panel([row({ key: "b", id: 2, rev: 1, value: "item-16" }), row({ key: "c", id: 3, rev: 1, value: "item-24" })]);
    const emptied = setRecordingId(two, ARCHIVE, "", newKey);
    expect(recordingIdValue(emptied, ARCHIVE)).toBe("");
    expect(emptied.externalIds?.map((r) => [r.key, r.value, r.removed])).toEqual([
      ["b", "item-16", true],
      ["c", "item-24", false],
    ]);
    const retyped = setRecordingId(emptied, ARCHIVE, "item-16b", newKey);
    expect(recordingIdValue(retyped, ARCHIVE)).toBe("item-16b");
    expect(retyped.externalIds?.map((r) => [r.key, r.value, r.removed])).toEqual([
      ["b", "item-16b", false],
      ["c", "item-24", false],
    ]);
  });

  it("edit the pinned row and leave a second row of the system as it is", () => {
    const p = setRecordingId(panel([row({ key: "b", id: 2, value: "item-16" }), row({ key: "c", id: 3, value: "item-24" })]), ARCHIVE, "item-16b", newKey);
    expect(p.externalIds?.map((r) => [r.key, r.value, r.removed])).toEqual([
      ["b", "item-16b", false],
      ["c", "item-24", false],
    ]);
  });

  it("add a row for a first value, and drop that new row when the field is emptied", () => {
    const added = setRecordingId(panel([]), ETREE, "12345", newKey);
    expect(added.externalIds).toEqual([{ key: expect.stringMatching(/^new-/), id: null, rev: 0, linkSystemId: ETREE, value: "12345", removed: false }]);
    expect(setRecordingId(added, ETREE, "", newKey).externalIds).toEqual([]);
  });

  it("mark a stored row for deletion when the field is emptied, and take it back when a value is typed again", () => {
    const stored = panel([row({ key: "s", id: 4, rev: 2, linkSystemId: ETREE, value: "111" })]);
    const emptied = setRecordingId(stored, ETREE, " ", newKey);
    expect(emptied.externalIds).toEqual([row({ key: "s", id: 4, rev: 2, linkSystemId: ETREE, value: "111", removed: true })]);
    expect(recordingIdValue(emptied, ETREE)).toBe("");
    expect(setRecordingId(emptied, ETREE, "222", newKey).externalIds).toEqual([row({ key: "s", id: 4, rev: 2, linkSystemId: ETREE, value: "222" })]);
  });
});
