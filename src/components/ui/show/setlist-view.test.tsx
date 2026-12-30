import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { hunterOut, set, song, talk, vocal } from "@/lib/shows/test-objects";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { SetlistView, cardSetLine } from "./setlist-view";

// Unmount after each test, so no React work runs after jsdom is gone.
afterEach(cleanup);

// The Complete setlist has no song numbers (HSA-325); its own notes are numbered under the sets (HSA-491).
describe("SetlistView", () => {
  it("renders no song numbers, a comma between songs and a segue mark where a song runs into the next", () => {
    const setlist = buildShowSetlist([
      set([song(1, "Alpha", { joinsNext: true }), song(2, "Beta"), song(3, "Gamma"), song(1, "Alpha", { extent: "PARTIAL" })], { label: "Set 1" }),
    ]);
    const { container } = render(<SetlistView setlist={setlist} />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/\d+\.\s/);
    expect(text).not.toContain("continued");
    expect(text).toMatch(/Alpha\s*>\s*runs into\s*Beta, Gamma, Alpha/);
    // A split song reads as the whole song: no † and no key.
    expect(text).not.toContain("partial");
    expect(container.querySelector("[data-setlist-key]")).toBeNull();
    expect(container.querySelectorAll("h3")).toHaveLength(0);
    expect(container.querySelector("[id^=set-]")?.textContent).toBe("Set 1");
  });

  it("numbers the line's notes under the sets; talk and fragments leave the line; another singer is named for screen readers", () => {
    const setlist = buildShowSetlist([
      set([song(1, "Alpha", { extent: "PARTIAL", cutAtStart: true }), talk("Said hello"), song(2, "Beta", { counting: "fragment", workSlug: "beta" }), song(3, "Gamma", { workSlug: "gamma", vocals: [vocal("Jane Doe")] })]),
      set([song(4, "Delta", { extent: "PARTIAL" })]),
    ]);
    const { container } = render(<SetlistView setlist={setlist} />);
    const marks = [...container.querySelectorAll("sup")].map((sup) => sup.textContent);
    expect(marks).toEqual(["1 (note 1)"]);
    const notes = [...container.querySelectorAll("[data-setlist-notes] li")].map((item) => item.textContent);
    expect(notes).toEqual(["1Preceded by a fragment of Beta."]);
    expect(container.querySelector('[data-setlist-notes] a[href="/songs/beta"]')?.textContent).toBe("Beta");
    expect(container.querySelector('a[href^="#talk-"]')).toBeNull();
    expect(container.textContent).not.toContain("fragment of Beta,");
    const gamma = container.querySelector('a[href="/songs/gamma"]');
    expect(gamma?.textContent).toBe("Gamma (sung by Jane Doe)");
    expect(gamma?.className).toContain("text-band-sing");
    expect(gamma?.className).not.toMatch(/(^| )underline( |$)/);
  });

  it("draws a song known from memory in italics and a partial song with †, says both to a screen reader, and explains only the styles used (HSA-638)", () => {
    const setlist = buildShowSetlist([
      set([song(1, "Alpha", { workSlug: "alpha", playedCertainty: "PROBABLE" }), song(2, "Beta", { workSlug: "beta", extent: "PARTIAL", portionNote: "last verse only" }), song(3, "Gamma", { workSlug: "gamma" })]),
    ]);
    const { container } = render(<SetlistView setlist={setlist} />);
    const link = (slug: string) => container.querySelector(`a[href="/songs/${slug}"]`);
    expect(link("alpha")?.className).toContain("italic");
    expect(link("alpha")?.className).toContain("text-ink");
    expect(link("alpha")?.textContent).toBe("Alpha (reported from someone's memory)");
    expect(link("beta")?.className).not.toContain("italic");
    expect(link("beta")?.textContent).toBe("Beta† (partial)");
    expect(link("gamma")?.textContent).toBe("Gamma");
    expect(container.textContent).not.toContain("last verse only");
    expect(container.querySelector("[data-setlist-key]")?.textContent).toBe("Key: Italics: reported from someone's memory · †: partial");
    expect(container.querySelector("[data-setlist-notes]")).toBeNull();
  });

  // A set's own note sits under it too (`data-set-note`); its Markdown is an async server component, which this renderer cannot draw.
  it("shows an empty set's reason under it, once (HSA-582)", () => {
    const setlist = buildShowSetlist([set([song(1, "Alpha")], { label: "Set 1" }), set([], { label: "Set 2", incompleteReason: "Reported" })]);
    const { container } = render(<SetlistView setlist={setlist} />);
    const second = container.querySelectorAll("section")[1];
    expect(second.textContent).toContain("No songs are known for this set.");
    expect(second.querySelector("[data-set-facts]")?.textContent).toBe("Setlist incomplete: reported");
    expect(container.textContent?.match(/Setlist incomplete/g)).toHaveLength(1);
  });

  it("says once that Hunter did not perform in an empty set he sat out, not that its songs are unknown", () => {
    const setlist = buildShowSetlist([set([], { label: "Set 1", band: "Other Band", hunterSatOut: true, lineup: [hunterOut()] }), set([song(1, "Alpha")], { label: "Set 2" })]);
    const { container } = render(<SetlistView setlist={setlist} />);
    const first = container.querySelector("section")!;
    expect(first.textContent).toContain("Hunter did not perform in this set.");
    expect(first.textContent).not.toContain("No songs are known");
    expect(first.querySelector("[data-set-facts]")).toBeNull();
    const card = render(<>{cardSetLine(setlist.sets[0])}</>);
    expect(card.container.textContent).toBe("Set 1 (Other Band): Hunter did not perform in this set.");
  });

  it("shows a tape cut where songs may be missing, the set's band above it (HSA-575), and its facts on one quiet line under its titles (HSA-569)", () => {
    const setlist = buildShowSetlist([
      set([song(1, "Alpha", { cutAtEnd: true }), song(2, "Beta", { hasGaps: true, tuneFrom: { title: "Old Tune", certainty: "CONFIRMED" } })], {
        label: "Set 1",
        band: "Other Band",
        incompleteReason: "Tape cuts",
      }),
    ]);
    const { container } = render(<SetlistView setlist={setlist} />);
    const line = container.querySelector("ol")?.textContent ?? "";
    expect(line).toMatch(/^Alpha, \/\/\(The recording is cut here: songs may be missing\.\) Beta1 \(note 1\)$/);
    expect(container.querySelectorAll("[data-tape-cut]")).toHaveLength(1);
    expect(line).not.toContain("Old Tune");
    expect(container.querySelector("[data-set-facts]")?.textContent).toBe("Setlist incomplete: tape cuts");
    const band = container.querySelector("[data-set-band]");
    expect(band?.textContent).toBe("Other Band");
    expect(band?.compareDocumentPosition(container.querySelector("ol")!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(container.querySelector("[data-setlist-notes]")?.textContent).toBe("1To the tune of Old Tune.");
  });

  it("names the works a song quotes in its footnote, each linked, like a fragment (HSA-579)", () => {
    const alpha = song(1, "Alpha", { id: 901 });
    const quotes = new Map([[901, [{ title: "Old Suite", slug: "old-suite", certainty: "CONFIRMED" as const }, { title: "Other Tune", slug: null, certainty: "POSSIBLE" as const }]]]);
    const { container } = render(<SetlistView setlist={buildShowSetlist([set([alpha])], new Map(), quotes)} />);
    const note = container.querySelector("[data-setlist-notes] li");
    expect(note?.textContent).toMatch(/^1Quotes Old Suite and Other Tune \(possible\)\.$/);
    expect(note?.querySelector('a[href="/songs/old-suite"]')?.textContent).toBe("Old Suite");
  });

  it("notes a released song, and songs on the same release share one number (item 213)", () => {
    const box = { id: 1, title: "Invented Box", year: 2018, href: null, links: [] };
    const album = { id: 2, title: "Invented Album", year: 1985, href: "/sources/invented-album", links: [] };
    const releases = new Map([[901, [box]], [902, [box]], [903, [album, box]]]);
    const songs = [song(1, "Alpha", { id: 901 }), song(2, "Beta", { id: 902 }), song(3, "Gamma", { id: 903 }), song(4, "Delta", { id: 904 })];
    const { container } = render(<SetlistView setlist={buildShowSetlist([set(songs)], new Map(), new Map(), { releases })} />);
    expect(container.textContent).toContain("Alpha1 (note 1), Beta1 (note 1), Gamma2 (note 2), Delta");
    const notes = [...container.querySelectorAll("[data-setlist-notes] li")];
    expect(notes.map((note) => note.textContent)).toEqual(["1Released on Invented Box.", "2Released on Invented Album and Invented Box."]);
    // Only a release with a page of its own is a link.
    expect(notes[1].querySelector('a[href="/sources/invented-album"]')?.textContent).toBe("Invented Album");
    expect(notes[0].querySelector("a")).toBeNull();
  });

  it("gives a show whose every song is on a release one note with no number, and no mark for it on a song", () => {
    const box = { id: 1, title: "Invented Box", year: 2018, href: null, links: [] };
    const album = { id: 2, title: "Invented Album", year: 1985, href: "/sources/invented-album", links: [] };
    const songs = [song(1, "Alpha", { id: 901 }), song(2, "Beta", { id: 902 }), song(3, "Gamma", { id: 903 })];
    const all = new Map([[901, [box]], [902, [box]], [903, [album, box]]]);
    const { container } = render(<SetlistView setlist={buildShowSetlist([set(songs)], new Map(), new Map(), { releases: all })} />);
    expect(container.querySelector("[data-all-released]")?.textContent).toBe("All songs released on Invented Box.");
    // The song that is on a second release keeps a note for that release alone.
    expect(container.textContent).toContain("Alpha, Beta, Gamma1 (note 1)");
    expect([...container.querySelectorAll("[data-setlist-notes] li")].map((note) => note.textContent)).toEqual(["1Released on Invented Album."]);

    // With no other note, the one note stands alone under the heading.
    const only = render(<SetlistView setlist={buildShowSetlist([set(songs)], new Map(), new Map(), { releases: new Map([[901, [box]], [902, [box]], [903, [box]]]) })} />);
    expect(only.container.querySelector("[data-all-released]")?.textContent).toBe("All songs released on Invented Box.");
    expect(only.container.querySelector("[data-setlist-notes]")).toBeNull();

    // A show of one song keeps the song's own note.
    const one = render(<SetlistView setlist={buildShowSetlist([set([song(1, "Alpha", { id: 901 })])], new Map(), new Map(), { releases: new Map([[901, [box]]]) })} />);
    expect(one.container.querySelector("[data-all-released]")).toBeNull();
    expect(one.container.querySelector("[data-setlist-notes]")?.textContent).toBe("1Released on Invented Box.");
  });

  it("keeps an aborted song in its place, with a note that it stopped", () => {
    const setlist = buildShowSetlist([set([song(1, "Alpha"), song(2, "Beta", { extent: "ABORTED", counting: "aborted" })])]);
    const { container } = render(<SetlistView setlist={setlist} />);
    expect(container.textContent).toMatch(/Alpha, Beta1/);
    expect(container.querySelector("[data-setlist-notes]")?.textContent).toContain("Stopped before the end.");
  });

  it("draws a song Hunter sat out in the muted grey, in its place, with the footnote for screen readers (HSA-400)", () => {
    const setlist = buildShowSetlist([
      set([song(1, "Kept"), song(2, "Sat Out", { workSlug: "sat-out", vocals: [vocal("Jane Doe")], lineup: [hunterOut()], hunterSatOut: true }), song(3, "After")]),
      set([song(4, "Set Song")], { lineup: [hunterOut()], hunterSatOut: true }),
    ]);
    const { container } = render(<SetlistView setlist={setlist} />);
    const greyed = [...container.querySelectorAll("[data-sat-out]")];
    expect(greyed.map((item) => item.id)).toEqual([`segment-${setlist.sets[0].line[1].id}`, `segment-${setlist.sets[1].line[0].id}`]);
    const link = container.querySelector('a[href="/songs/sat-out"]');
    expect(link?.className).toContain("text-muted");
    expect(link?.className).not.toContain("text-band-sing");
    expect(greyed[0].textContent).toContain("(Hunter did not perform on this song.)");
    const doubted = buildShowSetlist([set([song(5, "Doubted", { lineup: [hunterOut("PROBABLE")], hunterSatOut: true })])]);
    for (const drawn of [<SetlistView key="page" setlist={doubted} />, <p key="card">{cardSetLine(doubted.sets[0])}</p>]) {
      expect(render(drawn).container.textContent).toContain("(Hunter probably did not perform on this song.)");
    }
    // The set says it once: no row of a set he sat out repeats the footnote.
    expect(greyed[1].textContent).not.toContain("Hunter did not perform");
    expect(container.textContent).toMatch(/Kept, Sat Out.*, After/);
  });
});
