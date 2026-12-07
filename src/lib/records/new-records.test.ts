import { describe, expect, it } from "vitest";
import { newPersonNamed } from "@/lib/people/new-person";
import { newSourceNamed } from "@/lib/sources/new-source";
import { newNamed } from "./new-records";

// Invented data only. HSA-407: a form keeps its pick outside the draft until it is added, so the
// editor session's list of made records keeps two forms from taking one placeholder ID.

describe("the placeholder ID of a new person or source", () => {
  it("counts down from -1 below the draft's new records", () => {
    expect(newNamed("Gus Smith", [])).toEqual({ id: -1, label: "Gus Smith" });
    expect(newNamed("Ann Jones", [{ id: -1, label: "Gus Smith" }, { id: -3, label: "Bo Lee" }])).toEqual({ id: -4, label: "Ann Jones" });
  });

  it("gives two titles made in two open forms two IDs, though the draft holds neither", () => {
    const made: Array<{ id: number; label: string }> = [];
    const first = newSourceNamed("Invented Flyer", [], made);
    const second = newSourceNamed("Invented Poster", [], made);
    expect([first.id, second.id]).toEqual([-1, -2]);
  });

  it("gives one typed name one record in the session, also in another form", () => {
    const made: Array<{ id: number; label: string }> = [];
    const first = newPersonNamed("Gus Smith", [], made);
    expect(newPersonNamed("gus  smith", [], made)).toEqual(first);
    expect(made).toEqual([first]);
  });

  it("goes below an ID the draft no longer holds, so a dropped record's ID is not used again", () => {
    const made = [{ id: -1, label: "Gus Smith" }];
    expect(newNamed("Ann Jones", [], made).id).toBe(-2);
  });

  it("goes below both the draft and the session", () => {
    const made = [{ id: -2, label: "Gus Smith" }];
    expect(newNamed("Ann Jones", [{ id: -5, label: "Bo Lee" }], made).id).toBe(-6);
  });
});
