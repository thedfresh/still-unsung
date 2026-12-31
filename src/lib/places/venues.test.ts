import { describe, expect, it } from "vitest";
import { treeOf } from "./tree";
import { showsByVenue, venueInside, type VenueNode } from "./venues";

// The venues of a town, region or country (HSA-676): each venue once, a room's shows in its
// building, and no town among them. Invented places.

const node = (id: number, parentId: number | null, kind: string | null, over: Partial<VenueNode> = {}): VenueNode => ({ id, parentId, kind, slug: `place-${id}`, shown: true, name: `Place ${id}`, ...over });

const COUNTRY = 1, REGION = 2, TOWN = 3, CLUB = 4, CAMPUS = 5, ARTS = 6, STAGE = 7, HIDDEN = 8, ROOM = 9;
const TREE = treeOf([
  node(COUNTRY, null, "country"),
  node(REGION, COUNTRY, "region"),
  node(TOWN, REGION, "city"),
  node(CLUB, TOWN, "venue"),
  node(CAMPUS, TOWN, "campus"),
  // A building with no kind, on the campus, and a stage in it.
  node(ARTS, CAMPUS, null),
  node(STAGE, ARTS, "venue"),
  // A private building with a public room.
  node(HIDDEN, TOWN, "campus", { shown: false }),
  node(ROOM, HIDDEN, "venue"),
]);

describe("the venue a show counts for", () => {
  it("is the outermost venue below the page's place, at any depth", () => {
    expect(venueInside(TREE, CLUB, TOWN)).toBe(CLUB);
    expect(venueInside(TREE, STAGE, TOWN)).toBe(CAMPUS);
    expect(venueInside(TREE, STAGE, COUNTRY)).toBe(CAMPUS);
  });

  it("is never a town or a region, and never a place outside", () => {
    expect(venueInside(TREE, TOWN, COUNTRY)).toBeNull();
    expect(venueInside(TREE, TOWN, TOWN)).toBeNull();
    expect(venueInside(TREE, CLUB, CAMPUS)).toBeNull();
  });

  it("passes over a private building: its public room is the venue", () => {
    expect(venueInside(TREE, ROOM, TOWN)).toBe(ROOM);
  });

  it("counts the shows of a building's rooms together, and leaves out a show at the town itself", () => {
    const shows = [{ showId: 1, placeId: STAGE }, { showId: 2, placeId: CAMPUS }, { showId: 3, placeId: CLUB }, { showId: 4, placeId: TOWN }, { showId: 5, placeId: null }];
    expect([...showsByVenue(TREE, shows, REGION)]).toEqual([[CAMPUS, [1, 2]], [CLUB, [3]]]);
  });
});
