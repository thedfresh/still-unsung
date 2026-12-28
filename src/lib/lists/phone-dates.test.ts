import { describe, expect, it } from "vitest";
import { phoneDates } from "./instant";

const leads = { first: "First", last: "Last", only: "Only" };
const a = { text: "1976" };
const b = { text: "2015-06-18" };

describe("phoneDates (the second line of a phone row)", () => {
  it("joins the first and last date, each with the words a screen reader hears", () => {
    expect(phoneDates(a, b, false, leads)).toEqual([{ text: "1976", lead: "First" }, { text: " – ", sep: true }, { text: "2015-06-18", lead: "Last" }]);
  });

  it("gives one date once when both are the same show", () => {
    expect(phoneDates(a, a, true, leads)).toEqual([{ text: "1976", lead: "Only" }]);
  });

  it("gives the date that exists when only one does, and nothing when none does", () => {
    expect(phoneDates(undefined, b, false, leads)).toEqual([{ text: "2015-06-18", lead: "Only" }]);
    expect(phoneDates(undefined, undefined, true, leads)).toEqual([]);
  });
});
