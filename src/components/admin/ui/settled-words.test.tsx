import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ExternalIdList } from "@/components/admin/record-editor/panel-links";
import type { ExternalIdRow } from "@/lib/records/edit-types";

// HSA-541: a row is named by its words as they were when it showed, so a field keeps its label
// while the curator types in it. Two outside IDs of one system are told apart by their values;
// a value being typed does not rename the row. Invented data only.

afterEach(cleanup);

const SYSTEMS = [{ id: 1, label: "Archive.org" }];
const row = (key: string, value: string): ExternalIdRow => ({ key, id: 1, rev: 1, removed: false, linkSystemId: 1, value });
const list = (rows: ExternalIdRow[]) => <ExternalIdList rows={rows} systems={SYSTEMS} onAdd={() => {}} onPatch={() => {}} onRemove={() => {}} onKeep={() => {}} />;

describe("a row's settled name", () => {
  it("keeps an outside ID's label while its value is typed, and names a row added later by its first words", () => {
    const { rerender } = render(list([row("a", "gd1977"), row("b", "gd1978")]));
    expect(screen.getByRole("textbox", { name: 'Value of the Archive.org ID "gd1977"' })).toBeTruthy();
    rerender(list([row("a", "gd19"), row("b", "gd1978")]));
    expect(screen.getByRole("textbox", { name: 'Value of the Archive.org ID "gd1977"' })).toBeTruthy();
    // A new row with no value yet: its system names it, and typing its value does not rename it.
    rerender(list([row("a", "gd19"), row("b", "gd1978"), row("c", "")]));
    expect(screen.getByRole("textbox", { name: "Value of the Archive.org ID" })).toBeTruthy();
    rerender(list([row("a", "gd19"), row("b", "gd1978"), row("c", "gd1979")]));
    expect(screen.getByRole("textbox", { name: "Value of the Archive.org ID" })).toBeTruthy();
  });
});
