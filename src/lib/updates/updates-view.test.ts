import { describe, expect, it } from "vitest";
import { COUNTED_KINDS, DEFAULT_VIEW, LISTED_KINDS, UPDATE_KINDS, isDefaultView, isListedKind, kindsOf, rangeStart, updatesHref, updatesViewOf } from "./updates-view";

// The view of the Recent updates page (HSA-655): its types, its two filters and its address.

describe("the types of change", () => {
  it("lists five types with their shows and counts five, in the page's order", () => {
    expect(LISTED_KINDS).toEqual(["NEW_DATE", "NEW_SETLIST", "SETLIST_CORRECTION", "DATE_VENUE_CORRECTION", "RECORDING_ADDED"]);
    expect(COUNTED_KINDS).toEqual(["START_TIME", "WHO_PLAYED", "SHOW_NOTES", "SONG_CREDITS", "SOURCES"]);
    expect(UPDATE_KINDS).toEqual([...LISTED_KINDS, ...COUNTED_KINDS]);
    expect(isListedKind("RECORDING_ADDED")).toBe(true);
    expect(isListedKind("SHOW_NOTES")).toBe(false);
  });
});

describe("the address of a view", () => {
  it("opens on every type over the last 7 days, at the plain path", () => {
    expect(updatesViewOf({})).toEqual({ kind: "all", days: 7 });
    expect(updatesHref(DEFAULT_VIEW)).toBe("/updates");
    expect(isDefaultView(updatesViewOf(new URLSearchParams("days=7")))).toBe(true);
  });

  it("reads both filters from the address and writes only the keys that differ from the default", () => {
    const view = updatesViewOf(new URLSearchParams("type=setlist-corrections&days=30"));
    expect(view).toEqual({ kind: "SETLIST_CORRECTION", days: 30 });
    expect(updatesHref(view)).toBe("/updates?type=setlist-corrections&days=30");
    expect(updatesHref({ kind: "all", days: 90 })).toBe("/updates?days=90");
    expect(updatesHref({ kind: "WHO_PLAYED", days: 7 })).toBe("/updates?type=who-played");
    expect(isDefaultView(view)).toBe(false);
  });

  it("gives the default for an unknown type or range, and reads the first of repeated keys", () => {
    expect(updatesViewOf({ type: "tapes", days: "365" })).toEqual(DEFAULT_VIEW);
    expect(updatesViewOf({ type: ["sources", "show-notes"], days: ["90", "7"] })).toEqual({ kind: "SOURCES", days: 90 });
  });

  it("round-trips every type and range", () => {
    for (const kind of UPDATE_KINDS) {
      for (const days of [7, 30, 90] as const) {
        const href = updatesHref({ kind, days });
        expect(updatesViewOf(new URL(href, "https://example.test").searchParams)).toEqual({ kind, days });
      }
    }
  });
});

describe("the range of a view", () => {
  it("is the types of the view over whole days back from now", () => {
    expect(kindsOf(DEFAULT_VIEW)).toEqual(UPDATE_KINDS);
    expect(kindsOf({ kind: "SOURCES", days: 7 })).toEqual(["SOURCES"]);
    expect(rangeStart({ kind: "all", days: 30 }, new Date("2026-12-31T12:00:00Z")).toISOString()).toBe("2026-12-01T12:00:00.000Z");
  });
});
