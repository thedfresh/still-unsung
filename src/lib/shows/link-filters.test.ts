import { describe, expect, it } from "vitest";
import { parseShowListQuery } from "@/lib/validation/show-list";
import { hasLinkFilters, linkFiltersOf, linkPills, listFilterHref, NO_LINK_FILTERS, pickHref, pickOptionsHref, songMarkStyle, songPageMarkStyle, unknownLines, type LinkFilters, type ListPick } from "./link-filters";
import { listCrumb, listHeadingName, listThemeGroup, listTitle } from "./list-title";
import { listFilterOf, NO_BROWSER_FILTER, type BrowserFilter } from "./show-filters";
import { yearPeriod } from "./period";

// The filters that combine (HSA-674): the address, the pills, the title and the breadcrumb of a band
// or player, a place, a song, the dates, the kinds, a setlist and a recording. Every name is invented.

const band: ListPick = { key: "who", value: "band:comfort", label: "Comfort", found: 1, group: "comfort" };
const player: ListPick = { key: "who", value: "person:jane-player", label: "Jane Player", found: 1 };
const town: ListPick = { key: "place", value: "testville-2", label: "Testville, OR", found: 1, venue: false };
const hall: ListPick = { key: "place", value: "test-hall", label: "Test Hall", found: 1, venue: true };
const song: ListPick = { key: "song", value: "tiger-song", label: "Tiger Song", found: 1, songs: ["/songs/tiger-song"] };
const unknown: ListPick = { key: "song", value: "zzz", label: "“zzz”", found: 0, songs: [] };
const links = (...picks: ListPick[]): LinkFilters => ({ ...NO_LINK_FILTERS, picks });
const filter = (change: Partial<BrowserFilter> = {}): BrowserFilter => ({ ...NO_BROWSER_FILTER, ...change });
const in1978 = { dates: yearPeriod(1978) };

describe("the pickers' addresses (HSA-679)", () => {
  it("puts a pick in the place of the old one of its key, and keeps every other filter", () => {
    expect(pickHref("song", "other-song", filter(in1978), links(band, song))).toBe("/shows/1978?who=band%3Acomfort&song=other-song");
    expect(pickHref("place", "test-hall", filter({ rec: true }))).toBe("/shows?place=test-hall&rec=1");
  });

  it("asks for a picker's names with the list's whole filter, its own pick and the dates too", () => {
    expect(pickOptionsHref("who", filter({ ...in1978, setlist: true }), links(band, hall))).toBe("/api/show-picks?date=1978&place=test-hall&who=band%3Acomfort&setlist=1&pick=who");
    expect(pickOptionsHref("song", filter())).toBe("/api/show-picks?pick=song");
  });
});

describe("the address of a combination", () => {
  it("holds every filter, and reads back the same", () => {
    const all = filter({ ...in1978, bands: ["comfort"], kinds: ["concerts"], rec: true, setlist: true });
    const href = listFilterHref(all, links(band, town, song));
    expect(href).toBe("/shows/1978?band=comfort&place=testville-2&who=band%3Acomfort&song=tiger-song&kind=concerts&rec=1&setlist=1");
    const [path, search] = href.split("?");
    const query = parseShowListQuery(Object.fromEntries(new URLSearchParams(search)));
    expect(listFilterOf(path, query)).toEqual(all);
    expect([query.who, query.place, query.song]).toEqual(["band:comfort", "testville-2", "tiger-song"]);
  });

  it("is a page from the server only for a name, the shows that weren't, or a date the list cannot read", () => {
    for (const params of [{ song: "tiger-song" }, { who: "jane" }, { place: "x" }, { all: "1" }, { date: "1978-13" }, { date: "soon" }, { on: "13-45" }, { on: "may" }]) expect(hasLinkFilters(parseShowListQuery(params)), JSON.stringify(params)).toBe(true);
    for (const params of [{}, { date: "1978-05" }, { on: "05-08" }, { band: "comfort", kind: "studio", rec: "1", setlist: "1" }]) expect(hasLinkFilters(parseShowListQuery(params)), JSON.stringify(params)).toBe(false);
  });

  it("keeps a band or a kind the list does not know, with a name and a line of its own", () => {
    const query = parseShowListQuery({ band: ["comfort", "nonsense"], kind: "x y", song: "tiger-song" });
    expect(hasLinkFilters(parseShowListQuery({ band: "nonsense" }))).toBe(true);
    const unread = linkFiltersOf(query, [song]);
    const own = listFilterOf("/shows", query);
    expect(listFilterHref(own, unread)).toBe("/shows?band=comfort&song=tiger-song&band=nonsense&kind=x+y");
    expect(unknownLines(unread)).toEqual(["The list has no band group “nonsense”.", "The list has no kind of show “x y”."]);
    expect(linkPills(unread, own).map((pill) => [pill.spoken, pill.href])).toEqual([
      ["Song: Tiger Song", "/shows?band=comfort&band=nonsense&kind=x+y"],
      ["Band: “nonsense”", "/shows?band=comfort&song=tiger-song&kind=x+y"],
      ["Kind of show: “x y”", "/shows?band=comfort&song=tiger-song&band=nonsense"],
    ]);
  });

  it("keeps a date the list cannot read, until a date takes its place", () => {
    const unread = linkFiltersOf(parseShowListQuery({ date: "soon", song: "tiger-song" }), [song]);
    expect(unread).toMatchObject({ date: "soon", on: "" });
    expect(listFilterHref(filter(), unread)).toBe("/shows?date=soon&song=tiger-song");
    expect(listFilterHref(filter(in1978), unread)).toBe("/shows/1978?song=tiger-song");
  });
});

describe("the pills of the names", () => {
  it("drop only their own filter", () => {
    const pills = linkPills({ ...links(band, town, song), all: true }, filter({ ...in1978, rec: true }));
    expect(pills.map((pill) => [pill.spoken, pill.href])).toEqual([
      ["Band or player: Comfort", "/shows/1978?place=testville-2&song=tiger-song&all=1&rec=1"],
      ["Place: Testville, OR", "/shows/1978?who=band%3Acomfort&song=tiger-song&all=1&rec=1"],
      ["Song: Tiger Song", "/shows/1978?place=testville-2&who=band%3Acomfort&all=1&rec=1"],
      ["With the shows that weren't", "/shows/1978?place=testville-2&who=band%3Acomfort&song=tiger-song&rec=1"],
    ]);
  });

  it("say when a filter can match no show", () => {
    expect(unknownLines(links(band, song))).toEqual([]);
    expect(unknownLines({ ...links(unknown), on: "13-45" })).toEqual(["The list cannot read the day “13-45”.", "No song in the archive has the title “zzz”."]);
  });
});

describe("the title and the breadcrumb of a combination", () => {
  it.each<[string, BrowserFilter, LinkFilters, string]>([
    ["Comfort playing Tiger Song", filter(), links(band, song), "Comfort, Tiger Song"],
    ["Comfort playing Tiger Song", filter({ bands: ["comfort"] }), links(song), "Comfort, Tiger Song"],
    ["Comfort with Jane Player playing Tiger Song at Test Hall in 1978", filter({ ...in1978, bands: ["comfort"] }), links(player, hall, song), "1978, Comfort, Jane Player, Test Hall, Tiger Song"],
    // The Band button and the picked band can name one band: the title says it once.
    ["Comfort playing Tiger Song", filter({ bands: ["comfort"] }), links(band, song), "Comfort, Tiger Song"],
    ["Tiger Song in Testville, OR", filter(), links(town, song), "Testville, OR, Tiger Song"],
    ["Testville, OR", filter(), links(town), "Testville, OR"],
    ["Shows in Testville, OR in 1978", filter(in1978), links(town), "1978, Testville, OR"],
    ["1978", filter(in1978), links(), "1978"],
    ["Comfort or Dinosaurs in 1978", filter({ ...in1978, bands: ["comfort", "dinosaurs"] }), links(), "1978, Comfort, Dinosaurs"],
    ["Studio sessions and Interviews in 1978", filter({ ...in1978, kinds: ["studio", "interviews"] }), links(), "1978, Studio sessions, Interviews"],
    ["Comfort playing Tiger Song, concerts with a setlist and a recording", filter({ kinds: ["concerts"], rec: true, setlist: true }), links(band, song), "Comfort, Tiger Song, Concerts, Has a setlist, Has a recording"],
    ["Shows and the shows that weren't", filter(), { ...links(), all: true }, "With the shows that weren't"],
    // A name the archive does not have is not in the title: the filter row and the line under it say it.
    ["Comfort", filter(), links(band, unknown), "Comfort, “zzz”"],
  ])("%s", (name, pills, names, crumb) => {
    expect(listHeadingName(pills, names)).toBe(name);
    expect(listCrumb(pills, names)).toBe(crumb);
  });

  it("is Shows, with no breadcrumb, with no filter", () => {
    expect([listHeadingName(filter()), listCrumb(filter()), listTitle(filter())]).toEqual(["Shows", null, "Shows – StillUnsung"]);
  });

  it("takes the colour of the one band picked", () => {
    expect(listThemeGroup(filter(), links(band))).toBe("comfort");
    expect(listThemeGroup(filter({ bands: ["roadhog"] }))).toBe("roadhog");
    expect(listThemeGroup(filter({ bands: ["roadhog"] }), links(band))).toBe("robert-hunter");
    expect(listThemeGroup(filter(), links(player, song))).toBe("robert-hunter");
  });
});

describe("the mark on the picked song", () => {
  it("marks the links to its page in a set's line, and nothing with no song", () => {
    expect(songMarkStyle(links(song))).toMatch(/^\.card-set a\[href="\/songs\/tiger-song"\]\{background:var\(--color-hit\)/);
    expect(songMarkStyle(links(band, unknown))).toBeNull();
    // A song page's own mark is in the notes too.
    expect(songPageMarkStyle("/songs/tiger-song")).toMatch(/^\.card-set a\[href="\/songs\/tiger-song"\],\.card-notes a\[href="\/songs\/tiger-song"\]\{/);
    expect(songPageMarkStyle("")).toBeNull();
    // Only a plain address goes in the style.
    expect(songMarkStyle(links({ ...song, songs: ['/songs/x"]{}'] }))).toBeNull();
  });
});
