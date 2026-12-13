import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The server's answer is the edge: the searches of the pickers.
const server = vi.hoisted(() => ({ source: vi.fn(), recording: vi.fn() }));
vi.mock("@/app/admin/picker-action", () => ({ searchPickerAction: server.source, searchRecordingsAction: server.recording }));

import { EvidencePicker } from "@/components/admin/evidence-picker";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";

// HSA-454: the evidence of a save names a source, a recording or a contributor by a search, not
// by a typed ID. Invented data only.

beforeEach(() => {
  server.source.mockResolvedValue({ ok: true, data: [{ id: 4, label: "Invented Notebook", hint: null }] });
  server.recording.mockResolvedValue({ ok: true, data: [{ id: 80, label: "SBD recording #80 of 1980-02-04" }] });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

let latest: EvidenceChoice = OWN_KNOWLEDGE;

function Harness() {
  const [choice, setChoice] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  useEffect(() => {
    latest = choice;
  }, [choice]);
  return <EvidencePicker value={choice} onChange={setChoice} recent={[]} />;
}

describe("the evidence picker", () => {
  it("finds a source by name and keeps its ID for the save", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("radio", { name: "A source, a recording or a contributor" }));
    expect(screen.queryByRole("textbox", { name: /number/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Find source" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Search source by name" }), { target: { value: "Invented" } });
    fireEvent.click(await within(await screen.findByRole("listbox")).findByRole("option", { name: /Invented Notebook/ }));
    await waitFor(() => expect(latest).toMatchObject({ kind: "other", type: "source", id: "4", label: "Invented Notebook" }));
    expect(evidenceOf(latest)).toEqual({ evidence: { sourceId: 4 } });
  });

  it("finds a recording by the date of its show", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("radio", { name: "A source, a recording or a contributor" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Kind" }), { target: { value: "recording" } });
    fireEvent.click(screen.getByRole("button", { name: "Find recording" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Search recording by show date" }), { target: { value: "1980" } });
    fireEvent.click(await screen.findByRole("option", { name: "SBD recording #80 of 1980-02-04" }));
    await waitFor(() => expect(latest).toMatchObject({ kind: "other", type: "recording", id: "80" }));
    expect(evidenceOf(latest)).toEqual({ evidence: { recordingId: 80 } });
  });

  it("asks for a pick, not an ID, until one is made", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("radio", { name: "A source, a recording or a contributor" }));
    expect(evidenceOf(latest)).toEqual({ error: "Pick the source of the evidence." });
  });
});
