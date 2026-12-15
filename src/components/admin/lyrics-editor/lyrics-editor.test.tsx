import { edge } from "@/components/admin/editor-edge-mocks";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { LyricsEditData, StoredPassage, StoredPlace } from "@/lib/lyrics/draft";
import { storedVariant, storedVersion } from "@/lib/lyrics/test-objects";
import { editShowData } from "@/lib/shows/test-objects";
import { PROMOTE_WORDS } from "@/lib/data/wording/promote";
import { LyricsEditor } from "./lyrics-editor";

// HSA-540: the lyric page in the record shell. The list card holds the versions, the selected words
// version's passages in order and the song's passages; the panel shows the selected version as
// cards. Every lyric action of the old page is still reachable. Invented work. The saves are in
// tests/db/lyrics-editor.test.ts.

vi.mock("@/app/admin/(frame)/lyrics/promote-action", () => ({ promoteVariantsAction: vi.fn(), promotionFormAction: vi.fn() }));
vi.mock("@/app/admin/(frame)/lyrics/rendition-variant-action", () => ({ renditionVariantFormAction: vi.fn(async () => ({ ok: false, error: { message: "Not read in a component test." } })), renditionToVariantAction: vi.fn() }));

afterEach(cleanup);
beforeAll(() => {
  // jsdom has no native dialog: History opens in the shared modal.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

const panel = (entityId: number) => ({ entityId, notes: [], mentions: [], citations: [], facts: { links: [], changes: [] } });
const passage = (id: number, label: string, role: StoredPassage["role"]): StoredPassage => ({ id, rev: 1, label, role, description: "", pageText: "", publicMark: true, uses: { rows: [], variants: [], credits: 0 } });
const place = (id: number, position: number, passageId: number, words: string): StoredPlace => ({ id, rev: 1, position, passageId, wording: words, startsStanza: true, pageText: "", publicMark: true });

const data: LyricsEditData = {
  workId: 12,
  workRev: 3,
  title: "Invented Song",
  publicHref: "/songs/invented-song",
  displayVersionId: 20,
  lyricsGroomed: false,
  versions: [
    storedVersion(20, "Book words", { places: [place(301, 1, 1, "first line of verse one"), place(302, 2, 2, "first line of the chorus"), place(303, 3, 3, "first line of verse two")] }),
    storedVersion(21, "Hummed tune", { versionOf: "TUNE" }),
  ],
  passages: [passage(1, "verse 1", "VERSE"), passage(2, "chorus", "CHORUS"), passage(3, "verse 2", "VERSE"), passage(4, "bridge", "BRIDGE")],
  variants: [storedVariant(40, 20, "Short ending")],
  renditions: [{ id: 50, line: "1981-03-14 · Test Hall", href: "/admin/works/12?play=7", description: "sung slow" }],
  panels: { "ver-20": panel(20), "ver-21": panel(21), "place-301": panel(301), "place-302": panel(302), "place-303": panel(303), "pas-1": panel(1), "pas-2": panel(2), "pas-3": panel(3), "var-40": panel(40) },
  referenceKinds: [],
  evidenceKinds: [],
  recordings: [],
  history: [],
};

const renderPage = () => render(<LyricsEditor data={data} recent={[]} kept={null} steps={{ previous: null, next: null }} />);
const listCard = () => screen.getByRole("region", { name: "Work · Lyrics: Invented Song" });
const panelSection = () => document.getElementById("record-panel")!;
const placesList = () => within(listCard()).getByRole("list", { name: "Passages of Book words" });
const openMenu = (name: string) => fireEvent.click(screen.getByRole("button", { name: `More for ${name}` }));

describe("the lyric page in the record shell", () => {
  it("draws the gold list card with the versions and passages, and the panel of the selected version's cards", () => {
    const { container } = renderPage();
    expect(container.querySelector("[data-record-shell]")).not.toBeNull();
    const list = within(listCard());
    expect(list.getByText("1 version of the words · 1 of the tune · 4 passages")).toBeTruthy();
    expect(list.getByRole("link", { name: /About this song/ }).getAttribute("href")).toBe("/admin/works/12");
    for (const group of ["Versions of the words", "Versions of the tune", "Passages of the song"]) expect(list.getByRole("heading", { name: group })).toBeTruthy();
    expect(list.getByRole("button", { name: "Book words" }).getAttribute("aria-current")).toBe("true");
    expect(within(placesList()).getAllByRole("listitem")).toHaveLength(3);

    const side = within(panelSection());
    expect(side.getByRole("heading", { level: 1 }).textContent).toContain("Book words");
    expect(side.getByText("Version of the words")).toBeTruthy();
    for (const card of ["About these lyrics", "Version", "Where it is from", "Wording", "Words", "Variants of this version", "Where it varied", "Notes, mentions and changes"]) expect(side.getByRole("heading", { name: card })).toBeTruthy();
    expect(side.getByRole("textbox", { name: "Words of verse 1, part 1 of Book words" })).toBeTruthy();
    // The save bar is the panel's foot; the rendition opens its segment panel on the song's page.
    expect(side.getByRole("region", { name: "Unsaved changes" })).toBeTruthy();
    expect(side.getByRole("link", { name: "1981-03-14 · Test Hall" }).getAttribute("href")).toBe("/admin/works/12?play=7");
    // No three-column layout of its own.
    expect(container.querySelector("[data-column]")).toBeNull();
  });

  it("selects the tune version: the panel shows it, with no words or variants", () => {
    renderPage();
    fireEvent.click(within(listCard()).getByRole("button", { name: "Hummed tune" }));
    const side = within(panelSection());
    expect(side.getByRole("heading", { level: 1 }).textContent).toContain("Hummed tune");
    expect(side.getByText("Version of the tune")).toBeTruthy();
    expect(side.queryByRole("heading", { name: "Words" })).toBeNull();
    expect(within(listCard()).queryByRole("list", { name: "Passages of Book words" })).toBeNull();
  });

  it("names two new versions and two new passages by what they are, with no. 1 and no. 2 only because they read alike", () => {
    renderPage();
    const list = within(listCard());
    fireEvent.click(list.getByRole("button", { name: "Add a version of the words" }));
    fireEvent.click(list.getByRole("button", { name: "Add a version of the words" }));
    expect(list.getByRole("button", { name: "the new version no. 1" })).toBeTruthy();
    expect(list.getByRole("button", { name: "the new version no. 2" }).getAttribute("aria-current")).toBe("true");
    fireEvent.click(list.getByRole("button", { name: "Add a passage" }));
    fireEvent.click(list.getByRole("button", { name: "Add a passage" }));
    expect(list.getByRole("button", { name: "Details of the new passage no. 1" })).toBeTruthy();
    expect(list.getByRole("button", { name: "Details of the new passage no. 2" })).toBeTruthy();
  });

  it("moves a passage with ↓: only the moved row turns green, and the save bar counts one change", () => {
    renderPage();
    fireEvent.click(within(placesList()).getByRole("button", { name: "Move down verse 1, part 1 of Book words" }));
    const rows = within(placesList()).getAllByRole("listitem");
    expect(rows.map((row) => row.getAttribute("data-change"))).toEqual([null, "moved", null]);
    expect(rows[1].textContent).toContain("verse 1 · first line of verse one");
    expect(within(panelSection()).getByRole("region", { name: "Unsaved changes" }).textContent).toContain("1 unsaved change");
    // The panel's words follow the new order.
    expect(within(panelSection()).getAllByRole("textbox", { name: /^Words of / }).map((box) => (box as HTMLTextAreaElement).value)).toEqual(["first line of the chorus", "first line of verse one", "first line of verse two"]);
  });

  it("makes \"About this song\" wait while the draft has unsaved changes, as Back does (HSA-541)", () => {
    renderPage();
    expect(within(listCard()).getByRole("link", { name: /About this song/ }).getAttribute("href")).toBe("/admin/works/12");
    fireEvent.click(within(placesList()).getByRole("button", { name: "Move down verse 1, part 1 of Book words" }));
    const about = within(listCard()).getByRole("link", { name: /About this song/ });
    expect(about.getAttribute("aria-disabled")).toBe("true");
    expect(about.getAttribute("href")).toBeNull();
    expect(about.getAttribute("title")).toBe("Save or discard your changes before you open the song.");
  });

  it("folds each passage's words to one line on a version of 40 passages or more, and opens one in place (HSA-541)", () => {
    const places = Array.from({ length: 40 }, (_, i) => place(400 + i, i + 1, 1, `line ${String.fromCharCode(97 + (i % 26))} of the long song`));
    const long = { ...data, versions: [storedVersion(20, "Book words", { places }), data.versions[1]] };
    render(<LyricsEditor data={long} recent={[]} kept={null} steps={{ previous: null, next: null }} />);
    const side = within(panelSection());
    expect(side.queryAllByRole("textbox", { name: /^Words of / })).toHaveLength(0);
    const folded = side.getAllByRole("button", { name: /: open the words of / });
    expect(folded).toHaveLength(40);
    fireEvent.click(folded[0]);
    expect(side.getAllByRole("textbox", { name: /^Words of / })).toHaveLength(1);
  });
});

describe("every lyric action of the old page is reachable", () => {
  it("lyrics groomed and shown by default go into the draft", () => {
    renderPage();
    fireEvent.click(screen.getByRole("switch", { name: "Lyrics groomed" }));
    expect((screen.getByRole("radio", { name: "Show Book words by default" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole("radio", { name: "Show Hummed tune by default" })).toBeNull();
    expect(within(panelSection()).getByRole("region", { name: "Unsaved changes" }).textContent).toContain("1 unsaved change");
  });

  it("a passage's ⋯ holds Insert, Split and Join; Split opens its form and Join makes one passage of two", () => {
    renderPage();
    openMenu("verse 1, part 1 of Book words");
    for (const item of ["Insert a part below", "Split into two passages…", "Join with the next part", "Delete"]) expect(screen.getByRole("menuitem", { name: item })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Split into two passages…" }));
    expect(screen.getByRole("region", { name: "Split verse 1, part 1" })).toBeTruthy();
    openMenu("chorus, part 2 of Book words");
    fireEvent.click(screen.getByRole("menuitem", { name: "Join with the next part" }));
    expect(within(placesList()).getAllByRole("listitem")).toHaveLength(2);
  });

  it("a passage's fields open in place in the list: the passage picker", () => {
    renderPage();
    fireEvent.click(within(placesList()).getByRole("button", { name: /^Details of verse 1, part 1 of Book words: / }));
    expect(within(placesList()).getAllByRole("button", { name: /passage of part 1/i }).length).toBeGreaterThan(0);
  });

  it("a variant can be ticked to make a version, and a rendition's ⋯ makes a variant", () => {
    renderPage();
    fireEvent.click(screen.getByRole("checkbox", { name: "Tick Short ending" }));
    expect(within(screen.getByRole("toolbar", { name: "Ticked variants" })).getByRole("button", { name: PROMOTE_WORDS.make })).toBeTruthy();
    openMenu("the rendition 1981-03-14 · Test Hall");
    expect(screen.getByRole("menuitem", { name: "Make a variant…" })).toBeTruthy();
  });

  it("the song's passages are in the list card: one a version sings keeps its Delete back with the reason, an unused one has Delete", () => {
    renderPage();
    const passages = within(listCard()).getByRole("list", { name: "Passages of the song" });
    expect(within(passages).getAllByRole("listitem")).toHaveLength(4);
    openMenu('passage "chorus"');
    expect(screen.queryByRole("menuitem", { name: "Delete" })).toBeNull();
    expect(within(passages).getAllByText("It cannot be deleted while it is used by 1 place.")).toHaveLength(3);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    openMenu('passage "bridge"');
    expect(screen.getByRole("menuitem", { name: "Delete" })).toBeTruthy();
    fireEvent.click(within(passages).getByRole("button", { name: 'Details of passage "bridge"' }));
    expect(within(passages).getByRole("group", { name: "Role" })).toBeTruthy();
  });

  it("opened from a show, the list card goes back to the show's row and the page edits the show's draft", () => {
    edge.keep.mockClear();
    render(<LyricsEditor data={data} recent={[]} kept={null} joined={{ show: editShowData({ status: "TOOK_PLACE" }), showLine: "1981-03-14 · Test Hall", row: null, kept: null, standalone: null }} />);
    expect(within(listCard()).getByRole("link", { name: /1981-03-14 · Test Hall/ })).toBeTruthy();
    expect(within(listCard()).queryByRole("link", { name: /Back to Songs/ })).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Lyrics groomed" }));
    expect(within(panelSection()).getByRole("region", { name: "Unsaved changes" }).textContent).toContain("1 unsaved change");
  });
});
