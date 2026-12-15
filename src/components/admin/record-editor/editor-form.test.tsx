import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Edit } from "@/lib/shows/edit-edits";

// The server's answers are the edge: the save, the preview, the apply and the drop of a preview.
const saveAdminChangesAction = vi.fn();
const previewAdminChangesAction = vi.fn();
vi.mock("@/app/admin/save-action", () => ({
  saveAdminChangesAction: (input: unknown) => saveAdminChangesAction(input),
  previewAdminChangesAction: (input: unknown) => previewAdminChangesAction(input),
  applyAdminPreviewAction: vi.fn(),
  dropAdminPreviewAction: vi.fn(async () => ({ ok: true, data: { status: "dropped" } })),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }), usePathname: () => "/admin/works/12", useSearchParams: () => new URLSearchParams("q=invented") }));

import { DRAFT_NOT_KEPT } from "@/components/admin/drafts/use-kept-draft";
import { EditorForm } from "./editor-form";
import type { RecordHead } from "./record-frame";
import type { RecordDraft } from "./use-record-draft";

// HSA-437, HSA-310, HSA-472: the frame of a record editor and its form. These tests replace the
// browser tests of the header, the menu, the save bar, the review and the kept draft. The work and
// the person editors fill it with their own sections; here the sections are one text box.

beforeAll(() => {
  // jsdom has no layout: scrolling a notice into view does nothing here.
  Element.prototype.scrollIntoView = () => {};
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});
beforeEach(() => {
  saveAdminChangesAction.mockReset().mockResolvedValue({ ok: true, data: { status: "saved", changesetId: 9 } });
  previewAdminChangesAction.mockReset().mockResolvedValue({ ok: true, data: { status: "preview", token: "suprev_x", changesetId: 5, readout: { counts: "2 changes", unusual: [], unusualMore: 0, groups: [] } } });
});
afterEach(cleanup);

const edit = (id: number): Edit => ({ op: "update", type: "Work", id, rev: 1, fields: { pageText: `text ${id}` } }) as Edit;

const head: RecordHead = {
  kind: "Work · Song",
  name: "Invented Song",
  pills: ["Played at 1 show", "Not public"],
  tone: "gold",
  type: "Work",
  noun: "work",
  listPath: "/admin/works",
  id: 12,
  navNoun: "song",
  steps: { previous: { href: "/admin/works/11?q=invented", label: "Invented Earlier" }, next: { href: "/admin/works/13?q=invented", label: "Invented Later" } },
  publicHref: "/songs/invented-song",
  lyricsHref: "/admin/works/12/lyrics",
  changes: [],
  recent: [],
};

function draft(over: Partial<RecordDraft<string>> = {}): RecordDraft<string> {
  return {
    ref: { kind: "work", key: "12" },
    work: "",
    setWork: () => {},
    base: "",
    rev: 1,
    evidence: { kind: "own" },
    setEvidence: () => {},
    unsaved: false,
    restored: false,
    unreadable: false,
    stale: false,
    flush: async () => true,
    problem: null,
    discard: vi.fn(),
    ...over,
  };
}

function form(opts: { edits?: Edit[]; problems?: string[]; draft?: Partial<RecordDraft<string>>; head?: RecordHead } = {}) {
  const built = { edits: opts.edits ?? [], problems: opts.problems ?? [] };
  return render(
    <EditorForm draft={draft(opts.draft)} build={() => built} recent={[]} head={opts.head ?? head}>
      <label>
        Page text
        <input />
      </label>
    </EditorForm>,
  );
}

describe("the header of a record", () => {
  it("shows the kind, the name and a one-line summary in the list card, the name in the panel, and no History button: History is in the ⋯ menu (HSA-516, HSA-527)", () => {
    form();
    const list = screen.getByRole("region", { name: "Work · Song: Invented Song" });
    expect(within(list).getByText("Work · Song")).toBeTruthy();
    expect(within(list).getByText("Played at 1 show · Not public")).toBeTruthy();
    const panel = document.getElementById("record-panel") as HTMLElement;
    expect(within(panel).getByText("About this work")).toBeTruthy();
    expect(within(panel).getByRole("heading", { level: 1 }).textContent).toContain("Invented Song");
    expect(screen.queryByRole("button", { name: "History" })).toBeNull();
  });

  it("marks the About row as the selected row while the panel shows the record's facts (HSA-527)", () => {
    form();
    const about = screen.getByRole("link", { name: "About this work" });
    expect(about.getAttribute("aria-current")).toBe("page");
    expect(about.getAttribute("href")).toBe("/admin/works/12");
  });

  it("takes Hunter's gold for a song's header, and a band's theme for a band's (HSA-527)", () => {
    form();
    const header = () => document.querySelector("[data-list-header]") as HTMLElement;
    expect(header().className).toContain("bg-band-bg");
    expect(header().closest("section")?.className).not.toMatch(/band-/);
    cleanup();
    form({ head: { ...head, tone: { band: "band-comfort" } } });
    expect(header().closest("section")?.className).toContain("band-comfort");
    cleanup();
    form({ head: { ...head, tone: "facts" } });
    expect(header().className).toContain("bg-kind-facts-tint");
  });

  it("has Back to the list, with the filters of the address and the record to scroll to", () => {
    form();
    expect(screen.getByRole("link", { name: "Back to Songs" }).getAttribute("href")).toBe("/admin/works?q=invented&at=12");
  });

  it("has the Work and Lyrics switch, with Lyrics a link to the lyric page", () => {
    form();
    expect(within(screen.getByRole("navigation", { name: "Work or lyrics" })).getByRole("link", { name: "Lyrics" }).getAttribute("href")).toBe("/admin/works/12/lyrics");
  });

  it("makes Back to the list wait while the draft has unsaved changes, as previous and next do (HSA-517)", () => {
    form({ draft: { unsaved: true } });
    const back = screen.getByRole("link", { name: "Back to Songs" });
    expect(back.getAttribute("aria-disabled")).toBe("true");
    expect(back.getAttribute("href")).toBeNull();
    expect(back.getAttribute("title")).toBe("Save or discard your changes before you go back.");
  });

  it("has no jump bar (HSA-517): the groups are the way through the record", () => {
    form();
    expect(screen.queryByRole("navigation", { name: "Sections of this record" })).toBeNull();
  });

  it("links the neighbours the page gives, with the index's params, and makes them wait while the draft has unsaved changes", () => {
    form();
    const nav = screen.getByRole("navigation", { name: "Songs in this list" });
    expect(within(nav).getByRole("link", { name: "Next → song: Invented Later" }).getAttribute("href")).toBe("/admin/works/13?q=invented");
    cleanup();
    form({ draft: { unsaved: true } });
    expect(screen.getByRole("link", { name: "Next → song: Invented Later" }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("Save or discard your changes first.")).toBeTruthy();
  });
});

describe("the ⋯ menu", () => {
  const open = () => fireEvent.click(screen.getByRole("button", { name: "More for this work" }));
  const items = () => screen.getAllByRole("menuitem").map((item) => item.textContent);

  it("holds Cite the whole record, Public page, History, Copy reference, Merge and Delete, in the one order (HSA-516)", () => {
    form();
    open();
    expect(items()).toEqual(["Cite the whole work…", "Public page", "History", "Copy reference", "Merge into another work…", "Delete this work…"]);
  });

  it("has no Public page item for a record that readers do not see", () => {
    form({ head: { ...head, publicHref: null } });
    open();
    expect(items()).not.toContain("Public page");
  });

  it("opens the merge review and the delete review in the shared modal, and each closes", async () => {
    form();
    open();
    fireEvent.click(screen.getByRole("menuitem", { name: "Merge into another work…" }));
    await waitFor(() => expect(document.querySelector("dialog[open]")).not.toBeNull());
    fireEvent.click(within(document.querySelector("dialog[open]") as HTMLElement).getByRole("button", { name: /^Close: / }));
    await waitFor(() => expect(document.querySelector("dialog[open]")).toBeNull());
    open();
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete this work…" }));
    await waitFor(() => expect(document.querySelector("dialog[open]")).not.toBeNull());
  });
});

describe("the save bar of a record", () => {
  it("sits at the foot of the panel, says No unsaved changes and keeps Review and save off when nothing changed (HSA-527)", () => {
    form();
    const bar = screen.getByRole("region", { name: "Unsaved changes" });
    expect(document.getElementById("record-panel")?.contains(bar)).toBe(true);
    expect(bar.textContent).toContain("No unsaved changes");
    expect((within(bar).getByRole("button", { name: "Review and save" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("turns its words green with the count once an edit waits (HSA-527)", () => {
    form({ edits: [edit(12)] });
    const words = within(screen.getByRole("region", { name: "Unsaved changes" })).getByText(/unsaved/).closest("p") as HTMLElement;
    expect(words.textContent).toMatch(/1\s+unsaved\s+change/);
    expect(words.className).toContain("text-unsaved");
  });

  it("saves one edit at once from the bar, with the draft's evidence, and opens no review", async () => {
    form({ edits: [edit(12)] });
    fireEvent.click(screen.getByRole("button", { name: "Save 1 change" }));
    await waitFor(() => expect(saveAdminChangesAction).toHaveBeenCalledTimes(1));
    expect(saveAdminChangesAction.mock.calls[0][0]).toMatchObject({ edits: [edit(12)], evidence: { ownKnowledge: true }, draft: { kind: "work", key: "12" } });
    expect(previewAdminChangesAction).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens the review for two edits, and Save is the review's", async () => {
    form({ edits: [edit(12), edit(13)] });
    expect(screen.queryByRole("button", { name: "Save 1 change" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Review and save" }));
    await screen.findByRole("dialog", { name: "Review the changes" });
    expect(saveAdminChangesAction).not.toHaveBeenCalled();
    expect(previewAdminChangesAction.mock.calls[0][0].edits).toHaveLength(2);
    await screen.findByRole("button", { name: "Save 2 changes" });
  });

  it("says Some unsaved changes and 1 problem for an incomplete credit, and saves nothing", () => {
    form({ problems: ["Credit 1 needs a person."], draft: { unsaved: true } });
    const bar = screen.getByRole("region", { name: "Unsaved changes" });
    expect(bar.textContent).toMatch(/Some\s+unsaved\s+changes/);
    expect((within(bar).getByRole("button", { name: "Discard" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(within(bar).getByRole("button", { name: "Review and save" }));
    expect(screen.getByText(/1 problem with the last save\./)).toBeTruthy();
    expect(screen.getByText("Credit 1 needs a person.")).toBeTruthy();
    expect(previewAdminChangesAction).not.toHaveBeenCalled();
    expect(saveAdminChangesAction).not.toHaveBeenCalled();
  });

  it("asks before it discards the draft", () => {
    const discard = vi.fn();
    form({ edits: [edit(12)], draft: { discard } });
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(discard).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, discard 1 change" }));
    expect(discard).toHaveBeenCalledTimes(1);
  });
});

describe("the review locks the form", () => {
  it("locks the cards while the review is open, and Back to editing unlocks them", async () => {
    form({ edits: [edit(12), edit(13)] });
    const text = () => screen.getByRole("textbox", { name: "Page text" }) as HTMLInputElement;
    // A box in a disabled fieldset matches :disabled, though its own property stays false.
    expect(text().matches(":disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Review and save" }));
    await screen.findByRole("dialog", { name: "Review the changes" });
    await waitFor(() => expect(text().matches(":disabled")).toBe(true));
    // Back is disabled while the preview is made, and a click on it does nothing: wait until it is enabled.
    const back = await screen.findByRole("button", { name: "Back to editing" });
    await waitFor(() => expect((back as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(back);
    await waitFor(() => expect(text().matches(":disabled")).toBe(false));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("the kept draft", () => {
  it("says a draft from an earlier visit is open, and Discard the draft clears it", () => {
    const discard = vi.fn();
    form({ draft: { restored: true, discard } });
    expect(screen.getByText("A draft from an earlier visit is open. Nothing is saved until you save it.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Discard the draft" }));
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it("keeps an unreadable draft and offers Discard", () => {
    const discard = vi.fn();
    form({ draft: { unreadable: true, discard } });
    expect(screen.getByText(/cannot open it/)).toBeTruthy();
    expect(discard).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Discard the draft" }));
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it("says the stored record is newer when the draft is stale", () => {
    form({ draft: { restored: true, stale: true } });
    expect(screen.getByText("The stored record is newer than the draft. A save will show both versions.")).toBeTruthy();
  });

  it("shows the message in the editor when the server could not keep the draft", () => {
    form({ draft: { problem: DRAFT_NOT_KEPT } });
    expect(screen.getByText(DRAFT_NOT_KEPT)).toBeTruthy();
    expect(screen.getByText(/1 problem with the last save\./)).toBeTruthy();
  });
});
