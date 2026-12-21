import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The server's answer is the edge: the searches of the pickers.
const searchPickerAction = vi.fn();
const searchRecordingsAction = vi.fn();
vi.mock("@/app/admin/picker-action", () => ({
  searchPickerAction: (input: unknown) => searchPickerAction(input),
  searchRecordingsAction: (input: unknown) => searchRecordingsAction(input),
}));

import { CiteTiesProvider, RecordCiteMark, useNewPerson } from "@/components/admin/record-editor/record-cite";
import { newPeopleOf } from "@/lib/people/new-person";
import type { PanelCitation } from "@/lib/citations/cite";
import { OWN_KNOWLEDGE } from "@/lib/evidence-choice";

// HSA-454: the one cite form of a record editor. It finds a source by name, makes a new source or
// person from the form, and finds a recording by the date of its show. No box takes an ID.
// Invented data only.

beforeEach(() => {
  searchPickerAction.mockReset().mockResolvedValue({ ok: true, data: [{ id: 4, label: "Invented Notebook", hint: null }] });
  searchRecordingsAction.mockReset().mockResolvedValue({ ok: true, data: [{ id: 80, label: "SBD recording #80 of 1980-02-04" }] });
});
afterEach(cleanup);

const stored: PanelCitation = { key: "cite-1", id: 1, rev: 2, aspect: null, sourceId: 9, recordingId: null, contributorId: null, label: 'source "Stored Flyer"', sourceTitle: "Stored Flyer", place: "p. 1", citedOn: "", excerpt: "", note: "", removed: false };

let latest: PanelCitation[] = [];
/** The record's whole is the fact the form opens on, worded as the show editor words it. */
const ADD = "Add the citation of the whole of this record";

function Harness({ initial = [] }: { initial?: PanelCitation[] }) {
  const [rows, setRows] = useState<PanelCitation[]>(initial);
  useEffect(() => {
    latest = rows;
  }, [rows]);
  return (
    <CiteTiesProvider recent={[]} evidence={OWN_KNOWLEDGE} citations={rows}>
      <RecordCiteMark name="this record" rows={rows} change={(edit) => setRows(edit)} />
    </CiteTiesProvider>
  );
}

/** The mark opens the one cite form; off a record screen it stays in the flow (HSA-539). */
function openMark() {
  fireEvent.click(screen.getByRole("button", { name: /^Cite(d \d+:)? the whole of this record$/ }));
}

async function pickFrom(button: string, search: string, text: string, option: RegExp | string) {
  // The cite form moves the focus to its heading a frame after it opens; wait for that, as a person does.
  await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  fireEvent.click(screen.getByRole("button", { name: button }));
  fireEvent.change(screen.getByRole("combobox", { name: search }), { target: { value: text } });
  const list = await screen.findByRole("listbox");
  fireEvent.click(await within(list).findByRole("option", { name: option }));
}

describe("a citation on a record", () => {
  it("is added by finding a source by name", async () => {
    render(<Harness />);
    openMark();
    await pickFrom("Find source", "Search source by name", "Invented", /Invented Notebook/);
    fireEvent.click(screen.getByRole("button", { name: ADD }));
    await waitFor(() => expect(latest).toHaveLength(1));
    expect(latest[0]).toMatchObject({ id: null, aspect: null, sourceId: 4, sourceTitle: "Invented Notebook" });
    expect(searchPickerAction).toHaveBeenCalledWith({ kind: "source", q: "Invented" });
  });

  it("is added with a new source made from the form, and a new person who relayed it", async () => {
    render(<Harness />);
    openMark();
    await pickFrom("Find source", "Search source by name", "Test Flyer", "+ New source: Test Flyer");
    await pickFrom("Find person who relayed it", "Search person who relayed it by name", "Pat Taper", "+ New person: Pat Taper");
    fireEvent.click(screen.getByRole("button", { name: ADD }));
    await waitFor(() => expect(latest).toHaveLength(1));
    expect(latest[0]).toMatchObject({ sourceId: -1, sourceTitle: "Test Flyer", contributorId: -1, contributorName: "Pat Taper" });
  });

  it("gives a new source a number of its own, though a new via source has the first one (item 201)", async () => {
    // A kept draft that opens again: only the draft's rows say which new sources it has.
    render(<Harness initial={[{ ...stored, viaSourceId: -1, viaSourceTitle: "Brand New Site" }]} />);
    openMark();
    await pickFrom("Find source", "Search source by name", "Test Flyer", "+ New source: Test Flyer");
    fireEvent.click(screen.getByRole("button", { name: ADD }));
    await waitFor(() => expect(latest).toHaveLength(2));
    expect(latest[1]).toMatchObject({ sourceId: -2, sourceTitle: "Test Flyer" });
  });

  it("finds a recording by the date of its show, not by a typed number", async () => {
    render(<Harness />);
    openMark();
    fireEvent.click(screen.getByRole("radio", { name: "A recording" }));
    expect(screen.queryByRole("combobox", { name: "Recording of this show" })).toBeNull();
    // The cite form moves the focus to its heading a frame after it opens; wait for that, as a person does.
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    fireEvent.click(screen.getByRole("button", { name: "Find recording" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Search recording by show date" }), { target: { value: "1980-02-04" } });
    fireEvent.click(await screen.findByRole("option", { name: "SBD recording #80 of 1980-02-04" }));
    fireEvent.click(screen.getByRole("button", { name: ADD }));
    await waitFor(() => expect(latest).toHaveLength(1));
    expect(latest[0]).toMatchObject({ recordingId: 80, sourceId: null, label: "SBD recording #80 of 1980-02-04" });
    expect(searchRecordingsAction).toHaveBeenCalledWith({ q: "1980-02-04" });
  });

  it("does not search for a recording until the text is a date", async () => {
    render(<Harness />);
    openMark();
    fireEvent.click(screen.getByRole("radio", { name: "A recording" }));
    fireEvent.click(screen.getByRole("button", { name: "Find recording" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Search recording by show date" }), { target: { value: "Winterland" } });
    expect(searchRecordingsAction).not.toHaveBeenCalled();
  });

  it("lists a stored citation, and removes it with a Keep to take it back", () => {
    render(<Harness initial={[stored]} />);
    openMark();
    expect(screen.getByRole("list", { name: "Citations of the whole of this record" }).textContent).toContain('source "Stored Flyer", at p. 1');
    fireEvent.click(screen.getByRole("button", { name: /^Remove the citation / }));
    expect(latest[0].removed).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^Keep the citation / }));
    expect(latest[0].removed).toBe(false);
  });

  it("shares one counter of new people with a row of the draft, in both orders (HSA-454)", async () => {
    let makeRow: ((name: string) => { id: number; label: string }) | null = null;
    function Row() {
      const newPerson = useNewPerson();
      useEffect(() => {
        makeRow = (name) => newPerson(name, newPeopleOf(rowPeople));
      });
      return null;
    }
    let rowPeople: Array<{ id: number; label: string }> = [];
    function Both() {
      const [rows, setRows] = useState<PanelCitation[]>([]);
      useEffect(() => {
        latest = rows;
      }, [rows]);
      return (
        <CiteTiesProvider recent={[]} evidence={OWN_KNOWLEDGE} citations={rows} people={rowPeople}>
          <Row />
          <RecordCiteMark name="this record" rows={rows} change={(edit) => setRows(edit)} />
        </CiteTiesProvider>
      );
    }
    // The citation makes Bob first: the row's Alice is not -1 again.
    render(<Both />);
    openMark();
    await pickFrom("Find source", "Search source by name", "Invented", /Invented Notebook/);
    await pickFrom("Find person who relayed it", "Search person who relayed it by name", "Bob", "+ New person: Bob");
    fireEvent.click(screen.getByRole("button", { name: ADD }));
    await waitFor(() => expect(latest[0]).toMatchObject({ contributorId: -1, contributorName: "Bob" }));
    expect(makeRow!("Alice")).toEqual({ id: -2, label: "Alice" });
    expect(makeRow!("Bob")).toEqual({ id: -1, label: "Bob" });
    cleanup();
    // The row makes Alice first (-1): the citation's Bob is -2.
    rowPeople = [{ id: -1, label: "Alice" }];
    render(<Both />);
    openMark();
    expect(makeRow!("Alice")).toEqual({ id: -1, label: "Alice" });
    await pickFrom("Find source", "Search source by name", "Invented", /Invented Notebook/);
    await pickFrom("Find person who relayed it", "Search person who relayed it by name", "Bob", "+ New person: Bob");
    fireEvent.click(screen.getByRole("button", { name: ADD }));
    await waitFor(() => expect(latest[0]).toMatchObject({ contributorId: -2, contributorName: "Bob" }));
  });

});
