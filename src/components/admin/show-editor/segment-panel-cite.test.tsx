import { edge, resetAddress } from "@/components/admin/editor-edge-mocks";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SourceInHandProvider } from "@/components/admin/citations/source-in-hand";
import type { EditPanel } from "@/lib/shows/edit-types";
import { editSegment, editShowOfRows } from "@/lib/shows/test-objects";
import { ShowEditor } from "./show-editor";
import { countLine, panelReads, rowOf } from "./show-editor-screen";

// HSA-539, after the review: an open cite form belongs to the row it opened on, and a one-tap cite
// with a source in hand turns its row green. Invented data only.

panelReads(edge);

afterEach(() => {
  cleanup();
  resetAddress();
  sessionStorage.clear();
});

const panel = (entityId: number): EditPanel => ({ entityId, notes: [], mentions: [], citations: [], externalIds: [], facts: { links: [], changes: [] } });
// The stored rows have their record panels: a one-tap cite needs a stored record.
const SHOW = {
  ...editShowOfRows("TOOK_PLACE", [
    editSegment({ id: 30, sortKey: "a", number: "1", workId: 4, workTitle: "Song" }),
    editSegment({ id: 31, sortKey: "b", number: "2", workId: 5, workTitle: "Other Song" }),
  ]),
  panels: { "seg-30": panel(30), "seg-31": panel(31) },
};
const ROW_1 = "Song, row 1, set 1";
const ROW_2 = "Other Song, row 2, set 1";

const open = () =>
  render(
    <SourceInHandProvider>
      <ShowEditor show={SHOW} recent={[]} kept={null} stored={<p>Stored facts</p>} />
    </SourceInHandProvider>,
  );
const citePanel = () => document.querySelector<HTMLElement>("[data-cite-panel]");
/** The whole row's cite mark, in the open row's Sources card. */
const sourcesCard = () => document.getElementById("segment-sources")!.closest<HTMLElement>("[data-card]")!;
const citeWholeRow = () => within(sourcesCard()).getByRole("button", { name: /^Cite / });

describe("the cite form follows its own row", () => {
  it("closes when another setlist row opens, and adds nothing", () => {
    open();
    fireEvent.click(rowOf(ROW_1));
    fireEvent.click(citeWholeRow());
    expect(citePanel()).not.toBeNull();
    fireEvent.click(rowOf(ROW_2));
    expect(citePanel()).toBeNull();
    // The panel's cards come back, on the new row, and the draft has no change.
    expect(sourcesCard().closest("[hidden]")).toBeNull();
    expect(screen.getByRole("heading", { name: "Other Song" })).toBeTruthy();
    expect(countLine()).toBe("No unsaved changes");
    expect(rowOf(ROW_1).dataset.change).toBeUndefined();
    expect(rowOf(ROW_2).dataset.change).toBeUndefined();
  });

  it("hides the panel's ‹ › while the form is open, so they cannot step away under it", () => {
    open();
    fireEvent.click(rowOf(ROW_1));
    expect(screen.getByRole("button", { name: `Next row: ${ROW_2}` })).toBeTruthy();
    fireEvent.click(citeWholeRow());
    expect(screen.queryByRole("button", { name: `Next row: ${ROW_2}` })).toBeNull();
  });
});

describe("a one-tap cite with a source in hand", () => {
  it("adds the citation and turns that row green, and no other", async () => {
    sessionStorage.setItem("su-source-in-hand", JSON.stringify({ sourceId: 4, title: "Invented Notebook", place: "", excerpt: "", note: "" }));
    open();
    fireEvent.click(rowOf(ROW_1));
    const mark = citeWholeRow();
    expect(mark.getAttribute("aria-label")).toMatch(/from Invented Notebook$/);
    fireEvent.click(mark);
    await waitFor(() => expect(countLine()).toBe("1 unsaved change"));
    expect(citePanel()).toBeNull();
    expect(rowOf(ROW_1).dataset.change).toBe("changed");
    expect(rowOf(ROW_2).dataset.change).toBeUndefined();
  });
});
