import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// The server's answer is the edge: the searches of the pickers and of the notes.
vi.mock("@/app/admin/picker-action", () => ({
  searchPickerAction: vi.fn(async () => ({ ok: true, data: [] })),
  findNotesForRecordAction: vi.fn(async () => ({ ok: true, data: [] })),
  searchRecordingsAction: vi.fn(async () => ({ ok: true, data: [] })),
}));

import { CiteTiesProvider } from "@/components/admin/record-editor/record-cite";
import { LinksSection } from "@/components/admin/record-editor/panel-links";
import { NotesSection } from "@/components/admin/record-editor/panel-text";
import type { PanelData, PanelDraft } from "@/lib/records/edit-types";
import { OWN_KNOWLEDGE } from "@/lib/evidence-choice";

// HSA-454: the record editors' notes and mentions are the show editor's record panel parts.
// Invented data only.

afterEach(cleanup);

const data = { linkSystems: [{ id: 1, label: "Invented Archive" }], referenceKinds: [{ id: 2, label: "quotes" }], aspects: [["", "The whole record"]], oldAddresses: [], backlinks: [], changes: [] } as unknown as PanelData;
const empty: PanelDraft = { fields: { pageText: "", publicMark: true }, notes: [], citations: [], externalIds: [], references: [] };

let latest: PanelDraft = empty;

function Harness({ initial = empty }: { initial?: PanelDraft }) {
  const [draft, setDraft] = useState(initial);
  useEffect(() => {
    latest = draft;
  }, [draft]);
  const update = (change: (d: PanelDraft) => PanelDraft) => setDraft(change);
  return (
    <CiteTiesProvider recent={[]} evidence={OWN_KNOWLEDGE} citations={draft.citations}>
      <NotesSection draft={draft} update={update} data={data} />
      <LinksSection draft={draft} update={update} data={data} />
    </CiteTiesProvider>
  );
}

describe("the notes of a record", () => {
  it("have a preview and 'Attach a note from elsewhere'", () => {
    render(<Harness />);
    expect(screen.getByRole("button", { name: "Attach a note from elsewhere to this record" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add a note to this record" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Text of note 1 on this record/ }), { target: { value: "A **bold** claim." } });
    expect(latest.notes[0].body).toBe("A **bold** claim.");
    fireEvent.click(screen.getByRole("button", { name: "Preview note 1 on this record" }));
    expect(screen.getByRole("region", { name: "Preview of note 1 on this record" }).querySelector("strong")?.textContent).toBe("bold");
  });

  it("delete a note from its ⋯ menu, which has no Move: notes have no order (HSA-511)", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Add a note to this record" }));
    fireEvent.click(screen.getByRole("button", { name: "More for note 1 on this record" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Delete"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(latest.notes).toEqual([]);
  });
});

describe("the mentions of a record", () => {
  it("name a record with a picker, and take 'said by' and a date", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Add a mention to this record" }));
    expect(screen.getByRole("button", { name: "Find record of mention 1 on this record" })).toBeTruthy();
    expect(screen.getByText("Said by, mention 1 on this record:")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Date of mention 1 on this record" }), { target: { value: "1980-02-04" } });
    expect(latest.references[0].date).toBe("1980-02-04");
    // No box takes the number of the record a mention names.
    expect(screen.queryByRole("textbox", { name: /number of the record/i })).toBeNull();
  });
});

describe("the outside IDs of a record", () => {
  it("are listed with their own section, and the section holds no references", () => {
    render(<Harness />);
    expect(screen.getByRole("heading", { name: "Outside IDs" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add a reference" })).toBeNull();
  });
});
