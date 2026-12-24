import { cleanup, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PublicShowCard } from "@/lib/data/public/card-types";
import type { PublicSet } from "@/lib/data/public/show-types";
import { compactSetlist } from "@/lib/data/setlist";
import { countSongs } from "@/lib/data/setlist/numbers";
import { buildShowSetlist, hasSetlist } from "@/lib/shows/setlist";
import { set, show, song } from "@/lib/shows/test-objects";
import { SetlistView } from "./setlist-view";
import { ShowTimeline } from "./show-timeline";
import { TimelineCard } from "./timeline-card";

afterEach(cleanup);

/** An invented card built as the card read builds it: the show page's own setlist and notes. */
function card(sets: PublicSet[], over: Partial<PublicShowCard> = {}): PublicShowCard {
  const base = show();
  return {
    id: 7,
    slug: "invented-show",
    date: base.date,
    timeText: null,
    placeName: "Invented Hall",
    placeLine: [
      { name: "Invented Hall", slug: null },
      { name: "Testville", slug: null },
    ],
    placeSlug: null,
    placeCertainty: "CONFIRMED",
    billedAs: "Invented Billing",
    band: { name: "Invented Band", slug: "invented-band", isHunterBand: true },
    statusWords: null,
    tookPlace: true,
    statusDoubt: null,
    kind: null,
    counted: true,
    setlist: compactSetlist(sets),
    lines: buildShowSetlist(sets),
    listed: hasSetlist(sets),
    hasRecording: false,
    count: countSongs(sets),
    noteLead: "Invented first note",
    incompleteReasons: [],
    bill: { openedFor: ["Invented Headliner"], with: [] },
    ...over,
  };
}

const draw = (one: PublicShowCard) => render(<ol>{<TimelineCard card={one} />}</ol>).container;

// HSA-585: a card in a list of shows is a slim show page header and the Complete view's setlist.
describe("TimelineCard header", () => {
  it("draws the band's tint and bar, the date as the serif link, the place, and the band at the right", () => {
    const page = draw(card([set([song(1, "Alpha")])]));
    const header = page.querySelector("[data-card-header]")!;
    // The strip's class draws the tint, the bar and the serif date (HSA-600): no part inside carries a class.
    expect(header.className).toBe("card-head");
    expect(page.querySelector("li")!.className).toMatch(/\bband-/);
    const heading = within(header as HTMLElement).getByRole("heading", { level: 3 });
    expect(heading.className).toBe("");
    expect(header.querySelectorAll("a[class], p[class], b[class]")).toHaveLength(0);
    expect(within(heading).getByRole("link").getAttribute("href")).toBe("/shows/invented-show");
    expect(within(heading).getByRole("link").textContent).toBe("1980-11-14, Invented Hall, Testville");
    expect(header.textContent).toContain("Invented Hall, Testville");
    const band = page.querySelector("[data-card-band]")!;
    expect(band.textContent).toBe("Invented Band");
    expect(band.querySelector("b")?.textContent).toBe("Invented Band");
  });

  // User, 2026-12-23: the whole place line is one link to the show's most specific place.
  it("draws the place line as one link to the venue, with a doubtful venue's mark inside it", () => {
    const placeLine = [
      { name: "Invented Hall", slug: "invented-hall" },
      { name: "Testville", slug: "testville" },
    ];
    const line = draw(card([], { placeLine, placeCertainty: "POSSIBLE" })).querySelector("[data-card-header] > div > p")!;
    const links = [...line.querySelectorAll("a")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/places/invented-hall"]);
    expect(links[0].querySelector("[data-uncertain]")?.getAttribute("title")).toBe("Possible");
    expect(line.textContent).toBe("Invented Hall?Possible, Testville");
    cleanup();
    // No venue page: the line links to the first part that has a page, the town.
    const town = draw(card([], { placeLine: [{ name: "Invented Hall", slug: null }, placeLine[1]] })).querySelector("[data-card-header] > div > p")!;
    expect([...town.querySelectorAll("a")].map((link) => [link.getAttribute("href"), link.textContent])).toEqual([["/places/testville", "Invented Hall, Testville"]]);
  });

  it("marks a doubtful date, and leaves a date with no day unmarked", () => {
    const noDay = { ...show().date, dateDay: null };
    expect(draw(card([], { date: noDay })).querySelector("h3 [data-uncertain]")).toBeNull();
    cleanup();
    expect(draw(card([], { date: { ...noDay, dateCertainty: "POSSIBLE" } })).querySelector("h3 [data-uncertain]")?.getAttribute("title")).toBe("Possible date");
  });

  it("names a studio session or an interview after the band, and a second show's time after the date", () => {
    expect(draw(card([], { kind: "Studio Session" })).querySelector("[data-card-band]")?.textContent).toBe("Invented Band · Studio session");
    cleanup();
    expect(draw(card([], { kind: "Interview" })).querySelector("[data-card-band]")?.textContent).toBe("Invented Band · Interview");
    cleanup();
    expect(draw(card([], { timeText: "Late" })).querySelector("h3 a")?.textContent).toContain("1980-11-14 (Late)");
  });

  it('puts the "?" mark after a doubtful date', () => {
    const doubtful = card([], { date: { ...show().date, dateCertainty: "POSSIBLE" } });
    expect(draw(doubtful).querySelector("h3 [data-uncertain]")).not.toBeNull();
    cleanup();
    expect(draw(card([])).querySelector("h3 [data-uncertain]")).toBeNull();
    cleanup();
    // The mark is about the date, so it comes before the headphones.
    const marks = draw(card([], { date: doubtful.date, hasRecording: true })).querySelectorAll("h3 [data-uncertain], h3 [data-has-recording]");
    expect([...marks].map((mark) => mark.hasAttribute("data-uncertain"))).toEqual([true, false]);
  });

  it('puts the "?" mark after a doubtful song, and no words', () => {
    const line = draw(card([set([song(1, "Unsure", { workCertainty: "POSSIBLE" }), song(2, "Sure")])])).querySelector("[data-set-line]")!;
    expect(line.querySelectorAll("[data-uncertain]")).toHaveLength(1);
    expect(line.textContent).toContain("Unsure?Possible, Sure");
    expect(line.textContent).not.toContain("(possible)");
  });

  it("has the headphones mark, named for a screen reader, only when the show has a public recording", () => {
    const page = draw(card([set([song(1, "Alpha")])], { hasRecording: true }));
    const mark = within(page).getByRole("img", { name: "Has a recording" });
    expect(mark.getAttribute("class")).toBe("rec-mark");
    cleanup();
    expect(within(draw(card([set([song(1, "Alpha")])]))).queryByRole("img", { name: "Has a recording" })).toBeNull();
  });
});

describe("TimelineCard setlist", () => {
  it("stays light for a long list: a set is one paragraph of plain title links, and no layout while off screen (HSA-590, HSA-600)", () => {
    const page = draw(card([set([song(1, "Alpha", { joinsNext: true, workSlug: "alpha" }), song(2, "Beta", { workSlug: "beta" })], { label: "Set 1" })]));
    const line = page.querySelector("[data-set-line]");
    expect(line?.tagName).toBe("P");
    expect(line?.className).toBe("card-set");
    expect(line?.querySelector("ol, li")).toBeNull();
    const links = [...page.querySelectorAll("[data-set-line] a")];
    expect(links.map((link) => link.getAttribute("class"))).toEqual([null, null]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/songs/alpha", "/songs/beta"]);
    expect(page.querySelector("li")?.className).toContain("card-lazy");
  });

  it("puts each set on its own line, with the bold set name, a gold segue and a gold tape cut", () => {
    const page = draw(
      card([
        set([song(1, "Alpha", { joinsNext: true, workSlug: "alpha" }), song(2, "Beta", { cutAtEnd: true })], { label: "Set 1" }),
        set([song(3, "Gamma")], { label: "Encore" }),
      ]),
    );
    const lines = [...page.querySelectorAll("[data-set-line]")];
    expect(lines).toHaveLength(2);
    expect(lines[0].querySelector("b")?.textContent).toBe("Set 1:");
    expect(lines[1].querySelector("b")?.textContent).toBe("Encore:");
    expect(lines[0].querySelector('a[href="/songs/alpha"]')?.className).not.toContain("font-medium");
    const segue = [...lines[0].querySelectorAll(".card-segue")].find((mark) => mark.textContent === ">");
    expect(segue).toBeTruthy();
    // The card's line draws the tape cut gold (`.card-set [data-tape-cut]` in globals.css).
    expect(lines[0].querySelector("[data-tape-cut]")?.textContent).toContain("//");
  });

  it("marks a song known from memory and a partial song on its title, with no key of its own; the list has one key above (HSA-638)", () => {
    const one = card([set([song(1, "Alpha", { workSlug: "alpha", playedCertainty: "PROBABLE" }), song(2, "Beta", { extent: "PARTIAL" }), song(3, "Gamma")])]);
    const page = draw(one);
    const alpha = page.querySelector('a[href="/songs/alpha"]');
    // The set line draws it in italics (`.card-set [data-from-memory]` in globals.css).
    expect(alpha?.hasAttribute("data-from-memory")).toBe(true);
    expect(alpha?.getAttribute("class")).toBeNull();
    expect(page.querySelector("[data-set-line]")?.textContent).toBe("Set: Alpha (reported from someone's memory), Beta† (partial), Gamma");
    expect(page.querySelector("[data-setlist-key]")).toBeNull();
    // The list's key covers every style, whatever its cards use (item 204).
    const keys = (cards: PublicShowCard[]) => [...render(<ShowTimeline cards={cards} by="year" />).container.querySelectorAll("[data-setlist-key]")].map((key) => key.textContent);
    expect(keys([one, card([set([song(4, "Delta")])], { id: 8 })])).toEqual([
      "Key: Colored title: sung by someone else · Italics: reported from someone's memory · //: tape cut, songs may be missing · †: partial",
    ]);
    expect(keys([card([])])).toEqual([]);
  });

  it("numbers the notes as the show page's Complete view does, then the incomplete reason with no number", () => {
    const sets = [
      set([song(1, "Alpha", { extent: "ABORTED", counting: "aborted" }), song(2, "Beta", { counting: "fragment" }), song(3, "Gamma")], { label: "Set 1", incompleteReason: "Inferred from the tape" }),
      set([song(4, "Delta", { extent: "ABORTED", counting: "aborted" })], { label: "Set 2" }),
    ];
    const page = draw(card(sets));
    const notes = page.querySelector("[data-card-notes]")!;
    expect(notes.className).toBe("card-notes");
    expect(notes.querySelectorAll("ol[class], li[class], a[class]")).toHaveLength(0);
    const cardNotes = [...notes.querySelectorAll("li")].map((item) => item.textContent);
    // The show page's own notes, drawn by the Complete view from the same sets.
    const complete = render(<SetlistView setlist={buildShowSetlist(sets)} />).container;
    const pageNotes = [...complete.querySelectorAll("[data-setlist-notes] li")].map((item) => item.textContent);
    expect(cardNotes).toEqual(pageNotes);
    expect(cardNotes.length).toBeGreaterThan(1);
    const marks = (root: Element) => [...root.querySelectorAll("sup")].map((sup) => sup.textContent);
    expect(marks(page)).toEqual(marks(complete));
    expect(notes.lastElementChild?.tagName).toBe("P");
    expect(notes.lastElementChild?.textContent).toBe("Setlist incomplete: inferred from the tape");
    expect(page.querySelectorAll("[id^=setlist-note-], [id^=segment-], #song-notes")).toHaveLength(0);
  });

  it("says one grey line for a show with no setlist", () => {
    const page = draw(card([]));
    expect(page.textContent).toContain("No setlist is known for this show.");
    expect(page.querySelector("[data-set-line]")).toBeNull();
  });

  it("keeps the grey line when it is in doubt whether the show took place, and drops it for a canceled show", () => {
    const line = "No setlist is known for this show.";
    const doubtful = draw({ ...card([]), statusDoubt: "not certain that this show took place" });
    expect(doubtful.textContent).toContain(line);
    expect(doubtful.querySelector("h3 [data-uncertain]")?.getAttribute("title")).toBe("Not certain that this show took place");
    expect(doubtful.querySelectorAll("[data-uncertain]")).toHaveLength(1);
    expect(draw({ ...card([]), statusWords: "Canceled", tookPlace: false }).textContent).not.toContain(line);
  });

  it("has no first note, no bill line, no billing name and no chips", () => {
    const page = draw(card([set([song(1, "Alpha")], { incompleteReason: "Reported" })]));
    for (const gone of ["Invented first note", "Invented Headliner", "Invented Billing", "Incomplete"]) expect(page.textContent).not.toContain(gone);
    expect(page.querySelector(".rounded-pill")).toBeNull();
  });
});
