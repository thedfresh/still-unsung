import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WorkSuggestion } from "@/lib/data/work-suggestions";
import { draftOfData, type DraftDoc } from "@/lib/shows/draft";
import { addBlankRow } from "@/lib/shows/draft-rows";
import { editSegment, editShowData } from "@/lib/shows/test-objects";
import { EditorProvider, type EditorApi } from "./editor-context";
import { TitleField } from "./title-field";

// HSA-421, moved from a browser test (HSA-470): keys typed straight after more text pick from the
// list of the new text, never from an older one. Invented data only.

const asked: Array<{ q: string; answer: (list: WorkSuggestion[]) => void }> = [];

vi.mock("@/app/admin/picker-action", () => ({
  searchWorkSuggestionsAction: ({ q }: { q: string }) => new Promise((resolve) => asked.push({ q, answer: (list) => resolve({ ok: true, data: list }) })),
}));

afterEach(() => {
  cleanup();
  asked.length = 0;
});

const work = (id: number, label: string): WorkSuggestion => ({ id, label, listLabel: label, hint: null, exact: false, defaultDelivery: null });

const start = (): DraftDoc =>
  addBlankRow(draftOfData(editShowData({ status: "TOOK_PLACE", sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: [editSegment({ id: 30, sortKey: "a", workTitle: "Song" })] }] })), "set-20", { kind: "end" });

function Harness() {
  const [doc, setDoc] = useState(start);
  const set = doc.sets[0];
  const row = set.segments[1];
  const api = {
    doc,
    update: (change: (d: DraftDoc) => DraftDoc) => setDoc(change),
    pending: false,
    focus: { request: () => {}, take: () => false },
  } as unknown as EditorApi;
  return (
    <EditorProvider value={api}>
      <TitleField setKey={set.key} segment={row} name="Row 2, set 1" />
      <output aria-label="typed">{row.typed ?? ""}</output>
      <output aria-label="picked work">{row.values.workId ?? ""}</output>
    </EditorProvider>
  );
}

const answerFor = async (q: string, list: WorkSuggestion[]) => {
  await waitFor(() => expect(asked.some((a) => a.q === q)).toBe(true));
  await act(async () => {
    for (const a of asked.filter((x) => x.q === q)) a.answer(list);
  });
};

describe("TitleField suggestions", () => {
  it("↓ and Enter typed straight after more text pick from the new text's list, not an older one", async () => {
    render(<Harness />);
    const box = screen.getByRole("combobox", { name: "Title of Row 2, set 1" });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "Be" } });
    await answerFor("Be", [work(1, "Alpha Be"), work(2, "Beta Two"), work(3, "Beta")]);
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(3));

    // More text, and ↓ Enter at once, while the answer for the longer text is still on its way.
    fireEvent.change(box, { target: { value: "Bet" } });
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "Enter" });
    await answerFor("Bet", [work(4, "Beta"), work(5, "Beta Two")]);

    await waitFor(() => expect(screen.getByLabelText("picked work").textContent).toBe("4"));
  });

  it("↓ moves the highlight in a list that matches the box, and Enter picks that option", async () => {
    render(<Harness />);
    const box = screen.getByRole("combobox", { name: "Title of Row 2, set 1" });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "Be" } });
    await answerFor("Be", [work(1, "Beta"), work(2, "Beta Two")]);
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(screen.getByLabelText("picked work").textContent).toBe("2"));
  });
});
