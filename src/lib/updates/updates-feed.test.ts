import { describe, expect, it } from "vitest";
import type { UpdateGroup } from "@/lib/data/public/recent-updates";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { buildFeed } from "@/lib/rss";
import { feedDayOf, feedDayStart, feedItems, nextFeedDay, type FeedDay } from "./updates-feed";

const row = (over: Partial<ShowRow>): ShowRow => ({
  id: 1, href: "/shows/1979-05-06-early", date: "1979-05-06", time: "Early", place: "Invented Hall, Testville", placeHref: null,
  kind: null, status: null, dateDoubt: null, band: null, theme: "", ...over,
});

const group = (kind: UpdateGroup["kind"], rows: { row: ShowRow; lines: string[] }[]): UpdateGroup => ({ kind, listed: true, count: rows.length, shows: rows });

describe("the days of the feed (US Eastern time)", () => {
  it("puts a late evening and an early morning on the Eastern day, not the UTC day", () => {
    expect(feedDayOf(new Date("2026-12-28T03:30:00Z"))).toBe("2026-12-27");
    expect(feedDayOf(new Date("2026-12-28T05:00:00Z"))).toBe("2026-12-28");
    expect(feedDayOf(new Date("2026-07-01T03:59:59Z"))).toBe("2026-06-30");
    expect(feedDayOf(new Date("2026-07-01T04:00:00Z"))).toBe("2026-07-01");
  });

  it("starts a day at Eastern midnight, in winter and in summer, and over a clock change", () => {
    expect(feedDayStart("2026-12-27").toISOString()).toBe("2026-12-27T05:00:00.000Z");
    expect(feedDayStart("2026-07-01").toISOString()).toBe("2026-07-01T04:00:00.000Z");
    expect(feedDayStart("2026-03-08").toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(feedDayStart("2026-03-09").toISOString()).toBe("2026-03-09T04:00:00.000Z");
    expect(nextFeedDay("2026-12-31")).toBe("2027-01-01");
  });
});

describe("feedItems and buildFeed", () => {
  const days: FeedDay[] = [
    { day: "2026-12-27", groups: [group("NEW_DATE", [{ row: row({}), lines: [] }]), group("SETLIST_CORRECTION", [{ row: row({ href: null, date: null, time: null, place: "" }), lines: ["Fixed “A & B” <i>"] }])] },
    { day: "2026-12-26", groups: [] },
  ];

  it("makes one item for each day with a group, with a title, a permanent ID from the date and the page's address", () => {
    const items = feedItems("https://example.test", days);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("Updates for December 27, 2026");
    expect(items[0].guid).toBe("recent-updates-2026-12-27");
    expect(items[0].link).toBe("https://example.test/updates");
    expect(items[0].published.toISOString()).toBe("2026-12-28T05:00:00.000Z");
    expect(items[0].html.indexOf("New dates")).toBeLessThan(items[0].html.indexOf("Setlist corrections"));
    expect(items[0].html).toContain('<a href="https://example.test/shows/1979-05-06-early">1979-05-06 (Early), Invented Hall, Testville</a>');
  });

  it("keeps a show's doubts, kind and status, in words", () => {
    const doubtful = row({ time: null, dateDoubt: "possible date", placeDoubt: { venue: "Invented Hall", words: "possible" }, kind: "Radio interview", status: "Canceled" });
    const [item] = feedItems("https://example.test", [{ day: "2026-12-27", groups: [group("NEW_DATE", [{ row: doubtful, lines: [] }])] }]);
    expect(item.html).toContain(">1979-05-06 (possible date), Invented Hall, Testville (possible) · Radio interview · Canceled</a>");
  });

  it("escapes text, and writes a show with no page without a link", () => {
    const xml = buildFeed("https://example.test", feedItems("https://example.test", days));
    expect(xml).toContain("<pubDate>Mon, 28 Dec 2026 05:00:00 GMT</pubDate>");
    expect(xml).toContain('<guid isPermaLink="false">recent-updates-2026-12-27</guid>');
    expect(xml).toContain("Fixed “A &amp;amp; B” &amp;lt;i&amp;gt;");
    expect(xml).not.toContain("<i>");
    expect(xml).toContain("Date not known, Place not known");
  });
});
