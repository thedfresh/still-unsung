import { describe, expect, it } from "vitest";
import type { PersonDraft } from "./edit-types";
import { cleanNames } from "@/lib/records/edit-values";
import { buildPersonEdits } from "./person-edits";

function baseDraft(): PersonDraft {
  return {
    fields: { name: "Test Writer", firstName: "Test", lastName: "Writer", key: "test-writer", email: "", pageText: "", publicMark: true },
    otherNames: ["T. Writer"],
    instruments: [{ instrumentId: 1, id: 10 }],
    notes: [],
    citations: [],
    externalIds: [],
    references: [],
  };
}

const build = (change: (draft: PersonDraft) => void) => {
  const base = baseDraft();
  const draft = structuredClone(base);
  change(draft);
  return buildPersonEdits(7, 3, base, draft);
};

describe("buildPersonEdits", () => {
  it("sends only the fields that changed, with the person's rev; no change sends nothing", () => {
    expect(build(() => {}).edits).toEqual([]);
    const built = build((d) => {
      d.fields.lastName = "Author";
      d.fields.email = "writer@example.test";
    });
    expect(built.edits).toEqual([{ op: "update", type: "Person", id: 7, rev: 3, fields: { lastName: "Author", email: "writer@example.test" } }]);
  });

  it("keeps each other name once, drops blank ones, and asks for a name and a key", () => {
    expect(cleanNames([" A ", "", "A", "B"])).toEqual(["A", "B"]);
    const built = build((d) => {
      d.otherNames = ["Tex", " Tex ", ""];
      d.fields.name = " ";
      d.fields.key = "";
    });
    expect(built.problems).toEqual(["Enter the name.", "Enter the key."]);
    expect(build((d) => (d.otherNames = ["Tex", " Tex ", ""])).edits).toEqual([{ op: "update", type: "Person", id: 7, rev: 3, fields: { otherNames: ["Tex"] } }]);
  });

  it("creates and deletes only the default instruments that changed", () => {
    const built = build((d) => {
      d.instruments = [{ instrumentId: 2, id: null }];
    });
    expect(built.edits).toEqual([
      { op: "create", type: "PersonInstrument", fields: { personId: 7, instrumentId: 2 } },
      { op: "delete", type: "PersonInstrument", id: 10 },
    ]);
  });
});
