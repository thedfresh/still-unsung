import { describe, expect, it } from "vitest";
import { addedNames, mergedNames } from "./merge-names";

describe("the names a merge keeps (HSA-403)", () => {
  it("adds the loser's title and its other names to the survivor's, once each, folded as search folds them", () => {
    const loser = { title: "Invented Song", otherNames: ["Invented Tune", "Other Song"], shownOtherNames: ["Invented Tune"], matchSpellings: ["Invnted Song"] };
    const survivor = { title: "Other Song", otherNames: ["INVENTED tune"], shownOtherNames: [], matchSpellings: [] };
    // "Invented Tune" is already there in other letters; "Other Song" is the survivor's own title.
    expect(mergedNames("Work", loser, survivor)).toEqual({ otherNames: ["INVENTED tune", "Invented Song"], matchSpellings: ["Invnted Song"] });
    expect(addedNames("Work", loser, survivor)).toEqual(["Invented Song"]);
  });

  it("keeps a shown name shown, and a shown name is always one of the other names", () => {
    const loser = { title: "Invented Song", otherNames: ["Invented Tune"], shownOtherNames: ["Invented Tune"], matchSpellings: [] };
    const survivor = { title: "Other Song", otherNames: [], shownOtherNames: [], matchSpellings: [] };
    const names = mergedNames("Work", loser, survivor)!;
    expect(names).toEqual({ otherNames: ["Invented Song", "Invented Tune"], shownOtherNames: ["Invented Tune"] });
    expect(names.shownOtherNames.every((name) => names.otherNames.includes(name))).toBe(true);
  });

  it("gives a person and a source the loser's name; a band and a place have no other names", () => {
    expect(mergedNames("Person", { name: "Invented Player", otherNames: [] }, { name: "Invented Keeper", otherNames: [] })).toEqual({ otherNames: ["Invented Player"] });
    expect(mergedNames("Source", { title: "Invented List", otherNames: ["The list"] }, { title: "Invented Book", otherNames: [] })).toEqual({ otherNames: ["Invented List", "The list"] });
    expect(mergedNames("Band", { name: "Invented Band" }, { name: "Other Band" })).toBeNull();
    expect(mergedNames("Place", { id: 1 }, { id: 2 })).toBeNull();
  });

  it("changes nothing when the survivor has the same name", () => {
    expect(mergedNames("Person", { name: "Invented Player", otherNames: [] }, { name: "invented player", otherNames: [] })).toBeNull();
  });
});
