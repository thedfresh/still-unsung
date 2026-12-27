import { describe, expect, it } from "vitest";
import type { PublicBandPage, PublicPersonPage } from "@/lib/data/public/band-types";
import type { PublicPlacePage } from "@/lib/data/public/place-types";
import type { PublicCitationKind } from "@/lib/data/public/show-types";
import type { PublicWorkPage } from "@/lib/data/public/work-types";
import {
  bandJsonLd,
  breadcrumbJsonLd,
  personJsonLd,
  placeJsonLd,
  recordListJsonLd,
  setlistJsonLd,
  showJsonLd,
  siteJsonLd,
  songListJsonLd,
  sourceJsonLd,
  workJsonLd,
} from "@/lib/json-ld";
import { sourceTitles } from "@/lib/shows/sources-line";
import { set, show, song, talk } from "@/lib/shows/test-objects";

// Each builder (SEO rules, "Uncertain and partial data without false claims"): an unknown value
// gives no property, never false or an empty list; a partial date stays partial. Invented data.
const URL_OF = "https://example.test/x";
const UPDATED = new Date("2026-11-27T10:00:00Z");
const DATE = { dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null };

/** A record's own fields that the builders read; the rest of the page is not read. */
function record<T>(fields: Record<string, unknown>): T {
  return { links: [], updatedAt: UPDATED, ...fields } as T;
}

const link = (url: string, identifies: boolean) => ({ url, label: url, identifies, forReading: false });

describe("showJsonLd", () => {
  it("gives a full date, the place, the performer, the url and the license", () => {
    const placed = show({ placeSlug: "test-hall" });
    expect(showJsonLd(placed, "https://example.test/shows/s")).toEqual({
      "@context": "https://schema.org",
      "@type": "MusicEvent",
      "@id": "https://example.test/shows/s#show",
      name: expect.stringContaining("Test Hall"),
      url: "https://example.test/shows/s",
      startDate: "1980-11-14",
      location: { "@type": "Place", "@id": "https://example.test/places/test-hall#place", name: "Test Hall" },
      performer: { "@type": "Person", "@id": "https://example.test/people/robert-hunter#person", name: "Robert Hunter" },
      license: expect.stringContaining("creativecommons.org"),
      dateModified: "2026-11-27",
    });
  });

  it("keeps a partial date partial: a month gives YYYY-MM, a year alone YYYY", () => {
    const month = show({ date: { ...DATE, dateYear: 1980, dateMonth: 11, dateDay: null, dateCertainty: "CONFIRMED" } });
    expect(showJsonLd(month, URL_OF).startDate).toBe("1980-11");
    const year = show({ date: { ...DATE, dateYear: 1980, dateMonth: null, dateDay: null, dateCertainty: "CONFIRMED" } });
    expect(showJsonLd(year, URL_OF).startDate).toBe("1980");
  });

  it("leaves out an unknown or uncertain date, an unknown or uncertain place, and an empty source list", () => {
    const unknown = showJsonLd(show({ date: { ...DATE, dateYear: null, dateMonth: null, dateDay: null, dateCertainty: "CONFIRMED" }, placeName: null }), URL_OF);
    expect(unknown).not.toHaveProperty("startDate");
    expect(unknown).not.toHaveProperty("location");
    expect(unknown).not.toHaveProperty("citation");
    const probable = showJsonLd(show({ date: { ...DATE, dateYear: 1980, dateMonth: 11, dateDay: 14, dateCertainty: "PROBABLE" }, placeCertainty: "POSSIBLE" }), URL_OF);
    expect(probable).not.toHaveProperty("startDate");
    expect(probable).not.toHaveProperty("location");
    // No value is ever written as false.
    expect(JSON.stringify(unknown)).not.toContain("false");
  });

  it("names a band as a MusicGroup, and lists the public sources once each", () => {
    const citations = [
      { sourceTitle: "Test Notebook", sourceKind: "", recordingType: null, hasContributor: false, contributor: null },
      { sourceTitle: null, sourceKind: null, recordingType: "SBD", hasContributor: true, contributor: "Jane Doe" },
      { sourceTitle: "Test Notebook", sourceKind: "", recordingType: null, hasContributor: false, contributor: null },
    ] satisfies PublicCitationKind[];
    const banded = show({ band: { name: "Test Band", slug: "test-band", isHunterBand: true } });
    const out = showJsonLd(banded, URL_OF, sourceTitles(citations));
    expect(out.performer).toEqual({ "@type": "MusicGroup", "@id": "https://example.test/bands/test-band#band", name: "Test Band" });
    // A band with no page is named as a MusicGroup.
    expect(showJsonLd(show({ band: { name: "No Page", slug: null, isHunterBand: false } }), URL_OF).performer).toEqual({ "@type": "MusicGroup", name: "No Page" });
    expect(out.citation).toEqual([{ "@type": "CreativeWork", name: "Test Notebook" }]);
  });

  it("points to the band and the place by their @id, which the pages' own builders write", () => {
    const origin = "https://example.test";
    const linked = show({ placeSlug: "test-hall", band: { name: "Test Band", slug: "test-band", isHunterBand: false } });
    const out = showJsonLd(linked, `${origin}/shows/s`);
    expect(out.performer).toEqual({ "@type": "MusicGroup", "@id": "https://example.test/bands/test-band#band", name: "Test Band" });
    const bandPage = bandJsonLd(record<PublicBandPage>({ name: "Test Band", members: [] }), `${origin}/bands/test-band`);
    expect((out.performer as { "@id": string })["@id"]).toBe(bandPage["@id"]);
    const placePage = placeJsonLd(record<PublicPlacePage>({ name: "Test Hall", isVenue: true, names: [], chain: [] }), `${origin}/places/test-hall`);
    expect((out.location as { "@id": string })["@id"]).toBe(placePage["@id"]);
    // Hunter's own shows point to his person page, by the @id that page writes.
    const solo = showJsonLd(show({ band: { name: "Robert Hunter", slug: "robert-hunter", isHunterBand: true } }), `${origin}/shows/s`).performer as { "@id": string };
    const personPage = personJsonLd(record<PublicPersonPage>({ name: "Robert Hunter" }), `${origin}/people/robert-hunter`);
    expect(solo).toEqual({ "@type": "Person", "@id": "https://example.test/people/robert-hunter#person", name: "Robert Hunter" });
    expect(solo["@id"]).toBe(personPage["@id"]);
    // A place with no page keeps its name only.
    expect(showJsonLd(show({ placeSlug: null }), URL_OF).location).toEqual({ "@type": "Place", name: "Test Hall" });
  });

  it("says eventStatus only for a sure, canceled show", () => {
    const canceled = show({ tookPlace: false, statusWords: "canceled" });
    expect(showJsonLd(canceled, URL_OF).eventStatus).toBe("https://schema.org/EventCancelled");
    expect(showJsonLd(show({ tookPlace: false, statusWords: "canceled", statusCertainty: "PROBABLE" }), URL_OF)).not.toHaveProperty("eventStatus");
    expect(showJsonLd(show({ tookPlace: false, statusWords: "spurious (the show never happened)" }), URL_OF)).not.toHaveProperty("eventStatus");
    expect(showJsonLd(show(), URL_OF)).not.toHaveProperty("eventStatus");
  });

  it("lists the recordings the page lists as recordedIn, with no database ID", () => {
    const recorded = show({
      recordings: [
        { id: 77, type: "SBD", taper: "Jane Doe", lengthMinutes: 62, inCirculation: true, links: [{ label: "Archive", url: "https://archive.example.test/x" }] },
        { id: 78, type: null, taper: null, lengthMinutes: null, inCirculation: true, links: [] },
      ],
    });
    const out = showJsonLd(recorded, "https://example.test/shows/s").recordedIn as Record<string, unknown>[];
    expect(out).toEqual([
      { "@type": "MusicRecording", "@id": "https://example.test/shows/s#recording-1", name: expect.any(String), url: "https://archive.example.test/x" },
      { "@type": "MusicRecording", "@id": "https://example.test/shows/s#recording-2", name: "Recording" },
    ]);
    expect(JSON.stringify(out)).not.toMatch(/77|78|Jane/);
    expect(showJsonLd(show(), URL_OF)).not.toHaveProperty("recordedIn");
  });
});

describe("setlistJsonLd", () => {
  it("lists each set's counted plays of confirmed public works, in order, with the song page when there is one", () => {
    const first = set(
      [
        song(1, "Alpha", { workSlug: "alpha" }),
        talk("A talk"),
        song(2, "Fragment", { counting: "fragment" }),
        song(3, "Probable", { workCertainty: "PROBABLE" }),
        song(4, "Hidden", { workIsHidden: true }),
        song(5, "Beta"),
      ],
      { label: "Set 1" },
    );
    const empty = set([talk("Only talk")], { label: "Encore" });
    expect(setlistJsonLd([set([song(6, "Gamma")], { label: "" })], "https://example.test")[0]).not.toHaveProperty("name");
    expect(setlistJsonLd([first, empty], "https://example.test")).toEqual([
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: "Set 1",
        itemListElement: [
          { "@type": "ListItem", position: 1, item: { "@type": "MusicComposition", "@id": "https://example.test/songs/alpha#song", url: "https://example.test/songs/alpha", name: "Alpha" } },
          { "@type": "ListItem", position: 2, item: { "@type": "MusicComposition", name: "Beta" } },
        ],
      },
    ]);
  });
});

describe("songListJsonLd and breadcrumbJsonLd", () => {
  it("number their entries from 1, with absolute addresses", () => {
    expect(songListJsonLd([{ title: "Alpha", slug: "alpha" }, { title: "No Page", slug: null }], "https://example.test")).toEqual({
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Alpha", url: "https://example.test/songs/alpha" },
        { "@type": "ListItem", position: 2, name: "No Page" },
      ],
    });
    // A later page of the list starts at its own first row.
    const later = songListJsonLd([{ title: "Alpha", slug: "alpha" }, { title: "Beta", slug: "beta" }], "https://example.test", 101);
    expect((later.itemListElement as { position: number }[]).map((entry) => entry.position)).toEqual([101, 102]);
    expect(breadcrumbJsonLd([{ name: "Shows", url: "https://example.test/shows" }]).itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Shows", item: "https://example.test/shows" },
    ]);
  });
});

describe("siteJsonLd", () => {
  it("gives WebSite and Organization with the name, the address and the logo, and no SearchAction or sameAs", () => {
    const blocks = siteJsonLd("https://example.test");
    expect(blocks).toEqual([
      { "@context": "https://schema.org", "@type": "WebSite", name: "StillUnsung", url: "https://example.test/" },
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "StillUnsung",
        url: "https://example.test/",
        logo: "https://example.test/images/still-unsung-logo.png",
      },
    ]);
    expect(JSON.stringify(blocks)).not.toMatch(/SearchAction|sameAs/);
  });
});

describe("the record builders", () => {
  it("workJsonLd: the credited people and the identifying links, and nothing for what is unknown", () => {
    const work = record<PublicWorkPage>({
      title: "Alpha",
      alsoKnownAs: ["Alpha Song"],
      credits: [{ id: 1, kind: "ATTRIBUTED", role: "lyricist", name: "Robert Hunter", certainty: "CONFIRMED", partOnly: false }],
      links: [link("https://www.wikidata.org/wiki/Q1", true), link("https://lyrics.example.test/alpha", false)],
    });
    expect(workJsonLd(work, URL_OF)).toMatchObject({
      "@type": "MusicComposition",
      alternateName: ["Alpha Song"],
      creator: [{ "@type": "Person", name: "Robert Hunter" }],
      sameAs: ["https://www.wikidata.org/wiki/Q1"],
    });
    const bare = workJsonLd(record<PublicWorkPage>({ title: "Bare", alsoKnownAs: [], credits: [] }), URL_OF);
    for (const key of ["alternateName", "creator", "sameAs"]) expect(bare).not.toHaveProperty(key);
    // No lyric text: the builder reads no words.
    expect(Object.keys(bare)).toEqual(["@context", "@type", "@id", "name", "url", "license", "dateModified"]);
    expect(bare["@id"]).toBe("https://example.test/x#song");
  });

  it("every entity has a stable @id: its address and a fragment", () => {
    const at = (kind: string) => `https://example.test/${kind}/x`;
    expect(placeJsonLd(record<PublicPlacePage>({ name: "P", isVenue: true, names: [], chain: [] }), at("places"))["@id"]).toBe("https://example.test/places/x#place");
    expect(bandJsonLd(record<PublicBandPage>({ name: "B", members: [] }), at("bands"))["@id"]).toBe("https://example.test/bands/x#band");
    expect(personJsonLd(record<PublicPersonPage>({ name: "N" }), at("people"))["@id"]).toBe("https://example.test/people/x#person");
  });

  it("sameAs: a place, a band and a person write identifying links only; a link that does not identify, or none, writes nothing", () => {
    const links = [link("https://www.wikidata.org/wiki/Q9", true), link("https://shop.example.test/x", false)];
    const sameAs = ["https://www.wikidata.org/wiki/Q9"];
    expect(placeJsonLd(record<PublicPlacePage>({ name: "P", isVenue: true, names: [], chain: [], links }), URL_OF).sameAs).toEqual(sameAs);
    expect(bandJsonLd(record<PublicBandPage>({ name: "B", members: [], links }), URL_OF).sameAs).toEqual(sameAs);
    expect(personJsonLd(record<PublicPersonPage>({ name: "N", links }), URL_OF).sameAs).toEqual(sameAs);
    const unverified = [link("https://shop.example.test/x", false)];
    expect(placeJsonLd(record<PublicPlacePage>({ name: "P", isVenue: true, names: [], chain: [], links: unverified }), URL_OF)).not.toHaveProperty("sameAs");
    expect(bandJsonLd(record<PublicBandPage>({ name: "B", members: [], links: unverified }), URL_OF)).not.toHaveProperty("sameAs");
  });

  it("placeJsonLd: a venue, its other names and the place it is inside; an area with none has none", () => {
    const venue = record<PublicPlacePage>({
      name: "Test Hall",
      isVenue: true,
      names: [{ name: "Test Hall" }, { name: "Old Test Hall" }],
      chain: [{ name: "Testville" }],
    });
    expect(placeJsonLd(venue, URL_OF)).toMatchObject({ "@type": "MusicVenue", alternateName: ["Old Test Hall"], containedInPlace: { "@type": "Place", name: "Testville" } });
    const area = placeJsonLd(record<PublicPlacePage>({ name: "Testland", isVenue: false, names: [{ name: "Testland" }], chain: [] }), URL_OF);
    expect(area["@type"]).toBe("Place");
    for (const key of ["alternateName", "containedInPlace", "sameAs"]) expect(area).not.toHaveProperty(key);
  });

  it("bandJsonLd and personJsonLd: members and links only when there are some", () => {
    const band = record<PublicBandPage>({ name: "Test Band", members: [{ person: { name: "Jane Doe" } }] });
    expect(bandJsonLd(band, URL_OF)).toMatchObject({ "@type": "MusicGroup", member: [{ "@type": "Person", name: "Jane Doe" }] });
    expect(bandJsonLd(record<PublicBandPage>({ name: "Solo", members: [] }), URL_OF)).not.toHaveProperty("member");
    const person = personJsonLd(record<PublicPersonPage>({ name: "Jane Doe", links: [link("https://musicbrainz.org/artist/x", true)] }), URL_OF);
    expect(person).toMatchObject({ "@type": "Person", name: "Jane Doe", sameAs: ["https://musicbrainz.org/artist/x"] });
    expect(personJsonLd(record<PublicPersonPage>({ name: "No Links" }), URL_OF)).not.toHaveProperty("sameAs");
  });

  it("recordListJsonLd: places and bands list as an ItemList with their pages", () => {
    expect(recordListJsonLd("Place", [{ title: "Test Hall", slug: "test-hall" }], "https://example.test")).toEqual({
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: [{ "@type": "ListItem", position: 1, name: "Test Hall", url: "https://example.test/places/test-hall" }],
    });
    expect(recordListJsonLd("Band", [{ title: "Test Band", slug: "test-band" }], "https://example.test").itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Test Band", url: "https://example.test/bands/test-band" },
    ]);
  });

  it("sourceJsonLd: a CreativeWork with the title", () => {
    expect(sourceJsonLd({ title: "Test Notebook" })).toEqual({ "@type": "CreativeWork", name: "Test Notebook" });
  });
});
