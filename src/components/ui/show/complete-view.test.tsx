import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicRelease } from "@/lib/data/public/show-releases";
import type { MorePublicShows, PublicLineupLine, PublicShow } from "@/lib/data/public/show-types";
import { NO_SETLIST_LINE } from "@/lib/data/wording";
import { buildShowSetlist } from "@/lib/shows/setlist";
import type { ShowStatLines } from "@/lib/shows/show-stats";
import { set, show, song, talk, vocal } from "@/lib/shows/test-objects";
import { CompleteView } from "./complete-view";

// The real one is async (it resolves wikilinks from the database), and this renderer cannot draw it.
vi.mock("@/components/ui/public-text", () => ({ PublicText: ({ source, leading }: { source: string; leading?: ReactNode }) => <p>{leading}{source}</p> }));

afterEach(cleanup);

const draw = (over: Partial<PublicShow> = {}, extra: { stats?: ShowStatLines; more?: MorePublicShows | null; releases?: PublicRelease[] } = {}) => {
  const data = show(over);
  return render(<CompleteView show={data} setlist={buildShowSetlist(data.sets)} stats={extra.stats ?? []} more={extra.more ?? null} releases={extra.releases} />)
    .container;
};

const member = (name: string, over: Partial<PublicLineupLine> = {}): PublicLineupLine => ({ id: name.length, name, personSlug: null, instruments: [], role: "member", certainty: "CONFIRMED", ...over });

// HSA-567 rework: a show with no segment in any set has no setlist, the same as a show with no set.
describe("CompleteView with no setlist", () => {
  it("says once that no setlist is known, with no nearby links (the header has them), when the show has no set", () => {
    const page = draw();
    expect(page.querySelector("[data-no-setlist]")?.textContent).toContain(NO_SETLIST_LINE);
    expect(page.querySelector("[data-no-setlist] a")).toBeNull();
  });

  it("treats sets with no segment as no setlist: no per-set 'no songs' line", () => {
    const page = draw({ sets: [set([]), set([], { id: 2, label: "Set 2" })] });
    expect(page.querySelector("[data-no-setlist]")?.textContent).toContain(NO_SETLIST_LINE);
    expect(page.textContent).not.toContain("No songs are known");
  });

  it("shows the setlist when any set holds a segment", () => {
    const page = draw({ sets: [set([]), set([song(1, "Invented Song")], { id: 2, label: "Set 2" })] });
    expect(page.querySelector("[data-no-setlist]")).toBeNull();
    expect(page.textContent).toContain("Invented Song");
  });

  it("puts About this show in the side column with no setlist too; on a phone it comes right after that line", () => {
    const page = draw({ billedAs: "Invented Billing" });
    const about = page.querySelectorAll('section[aria-labelledby="about-show"]');
    expect(about).toHaveLength(1);
    expect(about[0].textContent).toContain("Billed as: Invented Billing");
    expect(about[0].closest("[data-show-column]")?.getAttribute("data-show-column")).toBe("side");
    expect(about[0].parentElement?.className).toContain("order-2");
  });

  it("says nothing in the setlist's place for a show that did not take place: the header says its status", () => {
    const page = draw({ statusWords: "Canceled", tookPlace: false });
    expect(page.querySelector("[data-no-setlist]")).toBeNull();
    expect(page.textContent).not.toContain(NO_SETLIST_LINE);
  });

  it("says no setlist is known when it is only in doubt whether the show took place", () => {
    const page = draw({ statusDoubt: "not certain that this show took place", statusCertainty: "POSSIBLE" });
    expect(page.querySelector("[data-no-setlist]")?.textContent).toBe(NO_SETLIST_LINE);
  });
});

// HSA-568: talk, about, recordings, on stage, firsts and lasts, more shows.
describe("CompleteView sections", () => {
  it("shows stage talk in its own section, labelled before or after its song, with no 'read all' control", () => {
    // Interviews with no text: the text renderer is async, which a component test cannot draw.
    // A talk with nothing to show at all is left out (`buildShowSetlist`).
    const interview = () => talk(null, { workTitle: "Invented Interview", workCounts: false });
    const page = draw({ sets: [set([interview(), song(1, "Alpha"), interview()])] });
    const section = page.querySelector('section[aria-labelledby="stage-talk"]');
    expect([...(section?.querySelectorAll("li > p") ?? [])].map((p) => p.firstChild?.textContent)).toEqual(["Before Alpha", "After Alpha"]);
    expect(section?.querySelector("button")).toBeNull();
  });

  it("shows an exchange under one label, with each speaker's name before the words", () => {
    const page = draw({ sets: [set([talk("Call", { deliveredBy: "Audience" }), talk("Reply", { deliveredBy: "Robert Hunter", deliveredByHunter: true }), song(1, "Alpha")])] });
    const items = page.querySelectorAll('section[aria-labelledby="stage-talk"] li');
    expect(items).toHaveLength(1);
    expect(items[0].firstElementChild?.textContent).toBe("Before Alpha");
    expect([...items[0].querySelectorAll("blockquote")].map((quote) => quote.textContent)).toEqual(["Audience: Call", "Hunter: Reply"]);
  });

  it("shows a fragment inside an exchange as a direction in its place, with a link to its song", () => {
    const fragment = song(2, "Tease", { extent: "FRAGMENT", counting: "fragment", workSlug: "tease" });
    const page = draw({ sets: [set([talk("Call", { deliveredBy: "Audience" }), fragment, talk("More", { deliveredBy: "Audience" }), song(1, "Alpha")])] });
    const items = page.querySelectorAll('section[aria-labelledby="stage-talk"] li');
    expect(items).toHaveLength(1);
    expect([...items[0].children].map((child) => child.textContent?.trim())).toEqual(["Before Alpha", "Audience: Call", "[Hunter sings a fragment of Tease]", "Audience: More"]);
    expect(items[0].querySelector("[data-talk-fragment] a")?.getAttribute("href")).toBe("/songs/tease");
  });

  it("says why a setlist is incomplete once, under the set, not again in About this show (HSA-577)", () => {
    const page = draw({ billedAs: "Invented Billing", sets: [set([song(1, "Alpha")], { incompleteReason: "Inferred from tape" })] });
    expect(page.textContent?.match(/Setlist incomplete/g)).toHaveLength(1);
    expect(page.querySelector('[data-show-column="side"] section[aria-labelledby="about-show"]')?.textContent).not.toContain("incomplete");
  });

  it("says the doubt about Hunter's part only when no note explains it; a journal entry does not", () => {
    const about = (over: Parameters<typeof draw>[0]) => {
      cleanup();
      return draw({ hunterCertainty: "UNKNOWN", ...over }).querySelector('section[aria-labelledby="about-show"]')?.textContent;
    };
    expect(about({})).toContain("It is not known whether Hunter performed");
    expect(about({ notes: [{ id: 1, body: "**Robert Hunter, Road Journal, 1/1/03**, entry of January 1, 1903:" }] })).toContain("It is not known whether Hunter performed");
    const noted = about({ notes: [{ id: 2, body: "An invented note." }] });
    expect(noted).toContain("An invented note.");
    expect(noted).not.toContain("whether Hunter performed");
  });

  it("names the bill in On stage, not in About this show", () => {
    const page = draw({ bill: [{ id: 1, role: "opener", name: "Invented Act", certainty: "CONFIRMED" }], billedAs: "Invented Billing" });
    expect(page.querySelector('section[aria-labelledby="on-stage"]')?.textContent).toContain("Bill: Invented Act (opener)");
    const about = page.querySelector('section[aria-labelledby="about-show"]');
    expect(about?.textContent).toContain("Billed as: Invented Billing");
    expect(about?.textContent).not.toContain("Invented Act");
  });

  it("lists a singer once in On stage, with the songs sung on the person's line", () => {
    const jane = member("Jane Doe", { personSlug: "jane-doe", instruments: ["guitar"] });
    const page = draw({ lineup: [jane], sets: [set([song(1, "Alpha", { vocals: [vocal("Jane Doe", { personSlug: "jane-doe" })] }), song(2, "Beta")])] });
    const section = page.querySelector('section[aria-labelledby="on-stage"]');
    expect(section?.querySelectorAll("li")).toHaveLength(1);
    expect(section?.querySelector("li")?.textContent).toContain("sang Alpha");
    expect(page.querySelector('section[aria-labelledby="performance-notes"]')).toBeNull();
  });

  it("ends the main column with On stage on a desktop, and keeps its place in a phone's order (user, 2026-12-23)", () => {
    const jane = member("Jane Doe", { personSlug: "jane-doe", instruments: ["guitar"] });
    const page = draw({ lineup: [jane], sets: [set([song(1, "Alpha", { vocals: [vocal("Jane Doe", { personSlug: "jane-doe" })] }), song(2, "Beta")])] });
    const slots = [...page.querySelectorAll('[data-show-column="main"] > div')].filter((slot) => slot.querySelector("section"));
    expect(slots.at(-1)?.querySelector("section")?.getAttribute("aria-labelledby")).toBe("on-stage");
    expect(page.querySelector('[data-show-column="side"] section[aria-labelledby="on-stage"]')).toBeNull();
    expect(slots.at(-1)?.className).toMatch(/(?:^| )order-7(?: |$)/);
    // The key under the setlist explains the title colour; On stage does not say it again.
    expect(page.querySelector("[data-setlist-key]")?.textContent).toContain("sung by someone else");
    expect(page.querySelector('section[aria-labelledby="on-stage"]')?.textContent).not.toContain("Titles in color");
  });

  it("shows a recording's type pill, taper and links only, with no length or circulation", () => {
    const page = draw({
      recordings: [{ id: 9, type: "SBD", taper: "Invented Taper", lengthMinutes: 88, inCirculation: false, links: [{ label: "Invented item", url: "https://example.org/x" }] }],
    });
    const section = page.querySelector('section[aria-labelledby="recordings"]');
    expect(section?.textContent).toContain("taped by Invented Taper");
    expect(section?.textContent).toContain("Invented item");
    expect(section?.textContent).not.toContain("88 minutes");
    expect(section?.textContent).not.toContain("not in circulation");
  });

  // HSA-643 (item 213): a release is one line of the card, after the recordings.
  const box: PublicRelease = {
    id: 5,
    title: "Invented Box",
    year: 2018,
    href: null,
    links: [
      { service: "Apple Music", url: "https://music.apple.com/album/9" },
      { service: "Spotify", url: "https://open.spotify.com/album/abc" },
    ],
  };

  it("has the Recordings card for a release alone: its label, name and year, and no song titles", () => {
    const page = draw({ sets: [set([song(1, "Alpha")])] }, { releases: [box] });
    const line = page.querySelector('section[aria-labelledby="recordings"] [data-release]');
    expect(line?.textContent).toContain("Release");
    expect(line?.textContent).toContain("Invented Box (2018)");
    expect(line?.textContent).not.toContain("Alpha");
    // The name is plain text: only Hunter's own albums have a page.
    expect(line?.querySelector("a:not([data-listen])")).toBeNull();
  });

  it("links each listening service by its official icon, with the full name for a screen reader", () => {
    const page = draw({}, { releases: [box] });
    const links = [...page.querySelectorAll("[data-listen]")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["https://music.apple.com/album/9", "https://open.spotify.com/album/abc"]);
    expect(links.map((link) => link.textContent)).toEqual(["Invented Box on Apple Music (opens another site in a new window)", "Invented Box on Spotify (opens another site in a new window)"]);
    expect(links.map((link) => link.querySelector("img")?.getAttribute("src"))).toEqual(["/images/services/apple-music.png", "/images/services/spotify.svg"]);
    expect(links.every((link) => link.querySelector("img")?.getAttribute("alt") === "")).toBe(true);
  });

  it("shows a YouTube link of a recording as the site's icon, and any other link by its name", () => {
    const links = [
      { label: "YouTube", url: "https://www.youtube.com/watch?v=abc" },
      { label: "Vimeo", url: "https://vimeo.com/1" },
    ];
    const page = draw({ recordings: [{ id: 9, type: "Video", taper: null, lengthMinutes: null, inCirculation: true, links }] });
    const [youtube, vimeo] = page.querySelectorAll("[data-recording-link]");
    expect(youtube.querySelector("img")?.getAttribute("src")).toBe("/images/services/youtube.svg");
    expect(youtube.textContent).toBe("YouTube (opens another site in a new window)");
    expect(vimeo.querySelector("img")).toBeNull();
    expect(vimeo.textContent).toContain("Vimeo");
  });

  it("gives a recording's whole name, which breaks only after a dot, with the taper beside it and the type apart", () => {
    const label = "xx1978-03-12.fob.invented.taper.148332.flac1648";
    const page = draw({ recordings: [{ id: 9, type: "AUD", taper: "Invented Taper", lengthMinutes: null, inCirculation: true, links: [{ label, url: "https://example.org/x" }] }] });
    const link = page.querySelector("[data-recording-link]")!;
    expect(link.textContent).toBe(`${label}\u00a0↗ (opens another site in a new window)`);
    expect(link.querySelectorAll("wbr")).toHaveLength(5);
    expect(link.parentElement?.textContent).toContain("taped by Invented Taper");
    expect(link.parentElement?.textContent).not.toContain("AUD");
  });

  it("puts a release after the show's recordings, and links an album to its page", () => {
    const page = draw(
      { recordings: [{ id: 9, type: "SBD", taper: null, lengthMinutes: null, inCirculation: true, links: [{ label: "Invented item", url: "https://example.org/x" }] }] },
      { releases: [{ id: 6, title: "Invented Album", year: null, href: "/sources/invented-album", links: [] }] },
    );
    const lines = [...page.querySelectorAll('section[aria-labelledby="recordings"] li')];
    expect(lines).toHaveLength(2);
    expect(lines[0].textContent).toContain("Invented item");
    expect(lines[1].querySelector('a[href="/sources/invented-album"]')?.textContent).toBe("Invented Album");
    expect(lines[1].textContent).not.toContain("(");
  });

  it("has no Recordings card with no recording and no release", () => {
    expect(draw({ sets: [set([song(1, "Alpha")])] }).querySelector('section[aria-labelledby="recordings"]')).toBeNull();
  });

  it("shows Firsts and lasts only when a song has a count, one line per kind, worded as known", () => {
    expect(draw({ sets: [set([song(1, "Alpha")])] }).querySelector('section[aria-labelledby="firsts-and-lasts"]')).toBeNull();
    cleanup();
    const page = draw({ sets: [set([song(1, "Alpha")])] }, { stats: [{ id: 1, title: "Alpha", href: null, counts: [{ kind: "last" }, { kind: "return", gap: 112 }] }] });
    const section = page.querySelector('section[aria-labelledby="firsts-and-lasts"]');
    expect([...(section?.querySelectorAll("li") ?? [])].map((li) => li.textContent)).toEqual(["Last known performance: Alpha", "Back after a long gap: Alpha (first in 112 known setlists)"]);
  });

  it("lists More shows: the same date, then the place's and the band's show counts; no song counts; no journal section with no entries", () => {
    const other = { slug: "o", label: "1980-11-14 (Late), Test Hall", date: "1980-11-14 (Late)", place: "Test Hall", dateDoubt: null, placeDoubt: null };
    const more: MorePublicShows = { sameDate: [other], placeShows: 1, bandShows: 557 };
    const page = draw(
      { band: { name: "Invented Band", slug: "invented-band", isHunterBand: true }, placeLine: [{ name: "Test Barn", slug: "test-barn" }] },
      { more },
    );
    const section = page.querySelector('section[aria-labelledby="more-shows"]');
    expect(section?.textContent).toContain("Same date1980-11-14 (Late)Test Hall");
    expect([...(section?.querySelectorAll("li a") ?? [])].map((a) => a.textContent)).toEqual(["1 show at Test Barn", "All 557 Invented Band shows"]);
    expect(section?.textContent).not.toMatch(/\bsongs?\b/);
    expect(page.querySelector('section[aria-labelledby="journal"]')).toBeNull();
  });

  it("puts Hunter's journal entries under the setlist in the main column, and leaves them out of About this show", () => {
    const entry = { id: 1, body: "**Robert Hunter, Road Journal, 1/1/03**, entry of January 1, 1903:" };
    const page = draw({ notes: [entry], sets: [set([song(1, "Alpha")])] });
    const slots = [...page.querySelectorAll('[data-show-column="main"] > div')].map((slot) => slot.querySelector("section")?.getAttribute("aria-labelledby"));
    expect(slots.slice(0, 2)).toEqual(["setlist", "journal"]);
    expect(page.querySelector('section[aria-labelledby="about-show"]')).toBeNull();
    cleanup();
    const both = draw({ notes: [entry, { id: 2, body: "An invented note." }], sets: [set([song(1, "Alpha")])] });
    expect(both.querySelector('[data-show-column="side"] section[aria-labelledby="about-show"]')?.textContent).toMatch(/An invented note\.$/);
  });

  it("puts the Sources box right above More shows, on a desktop and in a phone's order (HSA-634)", () => {
    const sourcesBox = [{ label: null, credits: [{ key: "a", parts: [{ text: "Test Base", href: null }] }] }];
    const page = draw({ sourcesBox, sets: [set([song(1, "Alpha")])] }, { more: { sameDate: [{ slug: "o", label: "o", date: "1980-11-14", place: "Test Hall", dateDoubt: null, placeDoubt: null }], placeShows: null, bandShows: null } });
    // Desktop: the side column's source order.
    const slots = [...page.querySelectorAll('[data-show-column="side"] > div')].filter((slot) => slot.querySelector("section"));
    expect(slots.slice(-2).map((slot) => slot.querySelector("section")?.getAttribute("aria-labelledby"))).toEqual(["sources-box", "more-shows"]);
    // A phone: the order classes over both columns.
    const order = (id: string) => Number(page.querySelector(`section[aria-labelledby="${id}"]`)?.parentElement?.className.match(/(?:^| )order-(\d+)/)?.[1]);
    const all = [...page.querySelectorAll("[data-show-column] > div")].map((slot) => Number(slot.className.match(/(?:^| )order-(\d+)/)?.[1]));
    expect(order("more-shows")).toBe(Math.max(...all));
    expect(order("sources-box")).toBe(order("more-shows") - 1);
  });

  it("marks an outside page in the Sources box with the ↗ icon, as the Recordings links do; a site page gets none", () => {
    const parts = [
      { text: "Test Book", href: null },
      { text: ", via ", href: null },
      { text: "Test Base", href: "https://testbase.example/events/1" },
      { text: " and ", href: null },
      { text: "Jane Teller", href: "/people/jane-teller" },
    ];
    const page = draw({ sourcesBox: [{ label: null, credits: [{ key: "a", parts }] }], sets: [set([song(1, "Alpha")])] });
    const box = page.querySelector('section[aria-labelledby="sources-box"]')!;
    const outside = box.querySelector('a[href="https://testbase.example/events/1"]')!;
    expect(outside.querySelector('[aria-hidden="true"]')?.textContent).toBe(" ↗");
    expect(box.querySelector('a[href="/people/jane-teller"]')?.textContent).not.toContain("↗");
  });

  it("shows no More shows section when there is no link", () => {
    const page = draw({}, { more: { sameDate: [], placeShows: null, bandShows: null } });
    expect(page.querySelector('section[aria-labelledby="more-shows"]')).toBeNull();
  });
});
