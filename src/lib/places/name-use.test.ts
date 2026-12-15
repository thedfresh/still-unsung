import { describe, expect, it } from "vitest";
import { nameUse } from "./name-use";

describe("nameUse", () => {
  const rows = [
    { showId: 1, placeNameId: 10, dateYear: 1971 },
    { showId: 2, placeNameId: null, dateYear: 1975 },
    { showId: 3, placeNameId: 20, dateYear: 1985 },
    { showId: 4, placeNameId: null, dateYear: null },
  ];

  it("counts a show with no name of its own under the main name, the latest when none is chosen", () => {
    expect(nameUse([10, 20], rows)).toEqual([
      { nameId: 10, main: false, shows: 1, unnamed: 0, firstShowId: 1, lastShowId: 1, firstYear: 1971, lastYear: 1971 },
      { nameId: 20, main: true, shows: 3, unnamed: 2, firstShowId: 2, lastShowId: 4, firstYear: 1975, lastYear: 1985 },
    ]);
  });

  it("counts them under the chosen main name, even an earlier one (item 194)", () => {
    const [first, second] = nameUse([10, 20], rows, 10);
    expect([first.main, first.shows, first.unnamed, second.main, second.shows]).toEqual([true, 3, 2, false, 1]);
  });

  it("moves the unnamed shows when the order changes", () => {
    const [first, second] = nameUse([20, 10], rows);
    expect([first.shows, first.main, second.shows, second.main, second.unnamed]).toEqual([1, false, 3, true, 2]);
  });

  it("gives a name with no show no years, and works for a place with no name", () => {
    expect(nameUse([10, 20], [])).toEqual([
      { nameId: 10, main: false, shows: 0, unnamed: 0, firstShowId: null, lastShowId: null, firstYear: null, lastYear: null },
      { nameId: 20, main: true, shows: 0, unnamed: 0, firstShowId: null, lastShowId: null, firstYear: null, lastYear: null },
    ]);
    expect(nameUse([], rows)).toEqual([]);
  });

  it("works without years", () => {
    expect(nameUse([10], [{ showId: 1, placeNameId: null }])[0]).toMatchObject({ shows: 1, firstYear: null, lastYear: null });
  });
});
