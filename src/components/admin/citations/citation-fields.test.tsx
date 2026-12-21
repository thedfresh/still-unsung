import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// The server's answer is the edge: the search of the pickers (nothing is searched in these tests).
vi.mock("@/app/admin/picker-action", () => ({ searchPickerAction: vi.fn(async () => ({ ok: true, data: [] })) }));

import { CitationFields } from "@/components/admin/citations/citation-fields";
import type { CitationValues } from "@/lib/citations/cite";

// HSA-407, HSA-472: the fields of one citation. The second picker is for the person behind the
// support: "Relayed by" for a source, "Listened by" for a recording, "Contributor" alone. It replaces
// the browser test of the cite modal.

afterEach(cleanup);

const start: CitationValues = { by: { sourceId: null, recordingId: null, contributorId: null, label: "" }, place: "", citedOn: "", excerpt: "", note: "" };

function fields(over: Partial<CitationValues["by"]> = {}) {
  const onDone = vi.fn();
  render(<CitationFields what="the date of the show" start={{ ...start, by: { ...start.by, ...over } }} recent={[]} recordings={[{ id: 3, label: "Invented tape" }]} pending={false} done="Add the citation" onDone={onDone} />);
  return { onDone };
}

describe("the person beside the support", () => {
  it("is Relayed by for a source, and Listened by for a recording", () => {
    fields();
    expect(screen.getByText("Relayed by (optional):")).toBeTruthy();
    expect(screen.queryByText("Listened by (optional):")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "A recording" }));
    expect(screen.getByText("Listened by (optional):")).toBeTruthy();
    expect(screen.queryByText("Relayed by (optional):")).toBeNull();
    expect(screen.getByText("Nobody named")).toBeTruthy();
  });

  it("is Who told us, required, when someone told us", () => {
    const { onDone } = fields();
    fireEvent.click(screen.getByRole("radio", { name: "Someone told us" }));
    expect(screen.getByText("Who told us:")).toBeTruthy();
    expect(screen.getByText("Nobody picked yet")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Add the citation the date of the show" }) as HTMLButtonElement).disabled).toBe(true);
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.queryByText("Relayed by (optional):")).toBeNull();
  });

  it("offers Found via for a source only; it keeps a stored via, can clear it, and refuses the cited source itself (item 201)", () => {
    const { onDone } = fields({ sourceId: 9, sourceTitle: "Test Book", viaSourceId: 40, viaSourceTitle: "Test Base", label: 'source "Test Book", via source "Test Base"' });
    expect(screen.getByText("Found via (optional):")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Test Base" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear source that led to it" }));
    expect(screen.getByText("Found in the source itself")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add the citation the date of the show" }));
    expect(onDone.mock.calls[0][0].by).toMatchObject({ sourceId: 9, viaSourceId: null });
    fireEvent.click(screen.getByRole("radio", { name: "Someone told us" }));
    expect(screen.queryByText("Found via (optional):")).toBeNull();
    cleanup();

    const same = fields({ sourceId: 9, sourceTitle: "Test Book", viaSourceId: 9, viaSourceTitle: "Test Book", label: "" });
    expect(screen.getByRole("alert").textContent).toBe("Pick another source than the one cited.");
    expect((screen.getByRole("button", { name: "Add the citation the date of the show" }) as HTMLButtonElement).disabled).toBe(true);
    expect(same.onDone).not.toHaveBeenCalled();
  });

  it("offers the recordings of the show only for a recording", () => {
    fields();
    expect(screen.queryByRole("combobox", { name: "Recording of this show" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "A recording" }));
    expect(screen.getByRole("combobox", { name: "Recording of this show" })).toBeTruthy();
  });
});
