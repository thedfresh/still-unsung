import { describe, expect, it } from "vitest";
import { PARTS } from "./parts";
import { alwaysGone, DELETE_WITH_PARTS_TYPES, placeOf } from "./record-uses";
import { referrersOf } from "./referrers";
import { EntityKind } from "@/generated/prisma/enums";
import { describeTarget } from "@/lib/data/shows/review-map";
import { NAMING_SELECT, TARGET_SELECT } from "@/lib/data/shows/review-queries";
import { hasBlockWords } from "@/lib/data/wording/record-delete";

// HSA-402: no blocker of a record's delete reads "Credit #123". Every link that can block the
// delete of a work, person, band, place or source, or of a part of one, has its own words and a
// way to name where the blocking row is. A new link in the schema fails here until it has both.

/** Every type the delete of a root can take, all the way down. */
function typesOf(root: string): Set<string> {
  const found = new Set([root]);
  const queue = [root];
  while (queue.length > 0) {
    for (const [model] of PARTS[queue.pop()!] ?? []) {
      if (!found.has(model)) {
        found.add(model);
        queue.push(model);
      }
    }
  }
  return found;
}

describe("what blocks a record's delete is named in plain words", () => {
  for (const root of DELETE_WITH_PARTS_TYPES) {
    it(`${root}: every link that can block has its words and a place`, () => {
      const links: string[] = [];
      const unplaced: string[] = [];
      for (const type of typesOf(root)) {
        for (const [model, fields] of referrersOf(type)) {
          for (const field of fields) {
            if (alwaysGone(type, model, field)) continue;
            if (!hasBlockWords(`${model}.${field}`)) links.push(`${model}.${field}`);
            if (placeOf(model) === null) unplaced.push(model);
          }
        }
      }
      expect(links).toEqual([]);
      expect(unplaced).toEqual([]);
    });
  }
});

// HSA-402: a blocker may be a record with no name of its own (a credit, a row of a segment). Each
// kind of record reads through its owner, never as "Credit #45", and links to it. A subject has no
// page in the admin or on the site, so it reads by its name with no link.

const DATE = { dateYear: 1979, dateMonth: 5, dateDay: 4, dateAsWritten: null };
const SEGMENT = { summary: null, work: { title: "Invented Song" }, set: { showId: 7, show: DATE } };
const SHOW = { ...DATE, placeNameId: null, placeName: null, place: null };
const VERSION = { name: "Invented words", workId: 3 };

/** A minimal row of each kind, as `TARGET_SELECT` reads it: only what names it. */
const BY_KIND: Record<string, object> = {
  SHOW: { show: SHOW },
  SET: { set: { position: 1, showId: 7, show: DATE } },
  SEGMENT: { segment: SEGMENT },
  PORTION_ENTRY: { portionEntry: { segmentId: 9, segment: SEGMENT } },
  SEGMENT_VARIANT: { segmentVariant: { segmentId: 9, segment: SEGMENT } },
  VOCAL_ENTRY: { vocalEntry: { person: { name: "Invented Player" }, segment: { ...SEGMENT, set: { ...SEGMENT.set, position: 1 } } } },
  LINEUP_ENTRY: { lineupEntry: { showId: 7, bandId: null, person: { name: "Invented Player" }, band: null, show: { ...DATE, band: null }, set: null, segment: null } },
  BILL_ENTRY: { billEntry: { showId: 7, show: SHOW } },
  PERIOD: { period: { name: "Invented tour", bandId: 4 } },
  RECORDING: { recording: { recordingType: { name: "audience" }, showId: 7, show: DATE } },
  PLACE: { place: { names: [{ name: "Invented Hall" }] } },
  PLACE_NAME: { placeName: { name: "Invented Hall", placeId: 5 } },
  BAND: { band: { name: "Invented Band" } },
  PERSON: { person: { name: "Invented Player" } },
  WORK: { work: { title: "Invented Song" } },
  WORK_SINGER: { workSinger: { workId: 3, work: { title: "Invented Song" } } },
  CREDIT: { credit: { workId: 3, work: { title: "Invented Song" }, version: null, passage: null } },
  SUITE_PART: { suitePart: { suiteWorkId: 3, suiteWork: { title: "Invented Song" } } },
  PASSAGE: { passage: { label: "verse 1", workId: 3 } },
  VERSION: { version: VERSION },
  VERSION_BASIS: { versionBasis: { version: VERSION } },
  VERSION_PASSAGE: { versionPassage: { version: VERSION } },
  VARIANT: { variant: { name: "Invented variant", version: { workId: 3 } } },
  VARIANT_PASSAGE: { variantPassage: { variant: { name: "Invented variant", version: { workId: 3 } } } },
  RENDITION: { rendition: { segmentId: 9, segment: SEGMENT } },
  APPEARANCE: { appearance: { segmentId: 9, segment: SEGMENT } },
  // A mention reads through the record it is on: "mention on work …", with that record's link.
  REFERENCE: { reference: { from: { ...Object.fromEntries(Object.keys(NAMING_SELECT).map((key) => [key, null])), id: 3, kind: "WORK", work: { title: "Invented Song" } } } },
  SUBJECT: { subject: { name: "Invented subject" } },
  SOURCE: { source: { title: "Invented Book" } },
  SOURCE_WORK: { sourceWork: { workId: 3, work: { title: "Invented Song" }, source: { title: "Invented Book" } } },
  GUIDE_PAGE: { guidePage: { title: "Invented guide", slug: "invented-guide" } },
};

describe("every kind of record is named through its owner, with a link", () => {
  for (const kind of Object.values(EntityKind)) {
    it(`${kind}`, () => {
      expect(BY_KIND[kind], `a row of ${kind} in this test`).toBeDefined();
      const empty = Object.fromEntries(Object.keys(TARGET_SELECT).map((key) => [key, null]));
      const to = { ...empty, id: 11, kind, ...BY_KIND[kind] } as unknown as Parameters<typeof describeTarget>[0];
      const named = describeTarget(to);
      expect(named.name).not.toContain("#");
      // A subject has no page, so it has no link.
      if (kind !== "SUBJECT") expect(named.href, named.name).not.toBeNull();
    });
  }
});

describe("a segment, and a row of a segment, open that row in the show's segment panel", () => {
  const empty = Object.fromEntries(Object.keys(TARGET_SELECT).map((key) => [key, null]));
  const named = (kind: string, id: number) => describeTarget({ ...empty, id, kind, ...BY_KIND[kind as EntityKind] } as unknown as Parameters<typeof describeTarget>[0]);
  it("a segment links to its own row", () => {
    expect(named("SEGMENT", 11).href).toBe("/admin/shows/7?row=seg-11");
  });
  for (const kind of ["PORTION_ENTRY", "SEGMENT_VARIANT", "RENDITION", "APPEARANCE"]) {
    it(`${kind} links to the row it is on`, () => {
      expect(named(kind, 11).href).toBe("/admin/shows/7?row=seg-9");
    });
  }
});

describe("a mention and a period with no band", () => {
  const empty = Object.fromEntries(Object.keys(TARGET_SELECT).map((key) => [key, null]));
  it("a mention reads through the record it is on, in lower case, and links to it", () => {
    const to = { ...empty, id: 11, kind: "REFERENCE", ...BY_KIND.REFERENCE } as unknown as Parameters<typeof describeTarget>[0];
    expect(describeTarget(to)).toEqual({ name: 'mention on work "Invented Song"', href: "/admin/works/3" });
  });
  it("a mention on a mention reads through both, and links to the record at the end", () => {
    const inner = BY_KIND.REFERENCE as { reference: { from: object } };
    const middle = { ...empty, id: 13, kind: "REFERENCE", reference: { from: { ...empty, id: 14, kind: "REFERENCE", ...inner } } };
    // A mention can be on a mention: the schema says any record to any record (Reference model).
    expect(describeTarget(middle as unknown as Parameters<typeof describeTarget>[0])).toEqual({ name: 'mention on mention on work "Invented Song"', href: "/admin/works/3" });
  });
  it("a period with no band reads by its name, with no link", () => {
    const to = { ...empty, id: 12, kind: "PERIOD", period: { name: "Invented tour", bandId: null } } as unknown as Parameters<typeof describeTarget>[0];
    expect(describeTarget(to)).toEqual({ name: 'period "Invented tour"', href: null });
  });
});
