import { describe, expect, it } from "vitest";
import { newPersonEdit } from "@/lib/people/new-person";
import { NEW_RECORD_ID, newRecordEdits } from "./new-records";
import { NEW_NAME_MAX, NEW_RECORD_KINDS, newListRecordEdits, readNewName } from "./new-record";

// HSA-401: a record made from its admin list page. Invented names only.

describe("the name of a new record", () => {
  it("is trimmed with single spaces", () => {
    expect(readNewName("band", "  Invented   Trio ")).toEqual({ ok: true, name: "Invented Trio" });
  });

  it("asks for a title for a song and a source, and a name for the others", () => {
    expect(NEW_RECORD_KINDS.map((kind) => readNewName(kind, " "))).toEqual([
      { ok: false, error: "Give the title." },
      { ok: false, error: "Give the name." },
      { ok: false, error: "Give the name." },
      { ok: false, error: "Give the name." },
      { ok: false, error: "Give the title." },
    ]);
  });

  it("refuses a name that is too long", () => {
    expect(readNewName("place", "x".repeat(NEW_NAME_MAX + 1)).ok).toBe(false);
    expect(readNewName("place", "x".repeat(NEW_NAME_MAX)).ok).toBe(true);
  });
});

describe("the edits of a new record", () => {
  it("are the other editors' own edits for a person, a band and a place, with no key", () => {
    expect(newListRecordEdits("person", "Gus Inventor", null)).toEqual([newPersonEdit({ id: NEW_RECORD_ID, label: "Gus Inventor" })]);
    expect(newListRecordEdits("band", "Invented Trio", null)).toEqual(newRecordEdits("band", "Invented Trio"));
    expect(newListRecordEdits("place", "Invented Hall", null)).toEqual(newRecordEdits("place", "Invented Hall"));
    expect(newListRecordEdits("person", "Gus Inventor", null)[0].fields).not.toHaveProperty("key");
  });

  it("give a song its title and the work kind, and a source its title only (the save makes the key)", () => {
    expect(newListRecordEdits("work", "Invented Song", 3)).toEqual([{ op: "create", type: "Work", ref: "new-work", fields: { title: "Invented Song", workKindId: 3 } }]);
    expect(newListRecordEdits("source", "Invented Album", null)).toEqual([{ op: "create", type: "Source", ref: "new-source", fields: { title: "Invented Album" } }]);
    expect(() => newListRecordEdits("work", "Invented Song", null)).toThrow("work kind");
  });

  it("never send the public mark, so each record takes the default", () => {
    for (const kind of NEW_RECORD_KINDS) {
      for (const edit of newListRecordEdits(kind, "Invented", 1)) expect(edit.fields).not.toHaveProperty("isPublic");
    }
  });
});
