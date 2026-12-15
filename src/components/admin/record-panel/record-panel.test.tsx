import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DraftPanel } from "@/lib/records/record-panel";
import { RecordPanel } from "./record-panel";

// HSA-348: the record panel's outside IDs wait while a save runs. Invented data only.

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock("@/app/admin/(frame)/changes/undo-action", () => ({ checkUndoAction: async () => ({ ok: true, data: [] }) }));

afterEach(cleanup);

const panel: DraftPanel = {
  entityId: 1,
  notes: [],
  mentions: [],
  citations: [],
  externalIds: [
    { key: "external-1", id: 1, rev: 1, linkSystemId: 7, value: "invented-tape-1", removed: true },
    { key: "external-2", id: 2, rev: 1, linkSystemId: 7, value: "invented-tape-2", removed: false },
  ],
};

const renderPanel = (pending: boolean) =>
  render(
    <RecordPanel
      name="the show"
      panel={panel}
      facts={{ links: [], changes: [] }}
      referenceKinds={[]}
      marks={new Map()}
      pending={pending}
      update={() => {}}
      linkSystems={[{ id: 7, label: "Test Archive" }]}
      onChanges={() => {}}
      changesLabel="Changes to this show"
    />,
  );

// Two IDs of one system: each is named by its system and its value (HSA-538).
const FIRST = 'the Test Archive ID "invented-tape-1" of the show';
const SECOND = 'the Test Archive ID "invented-tape-2" of the show';

describe("RecordPanel outside IDs", () => {
  it("disables Keep, the ⋯ menu, the fields and Add while a save runs", () => {
    const { getByRole } = renderPanel(true);
    for (const name of [`Keep ${FIRST}`, `More for ${SECOND}`, "Add an outside ID of the show"]) {
      expect((getByRole("button", { name }) as HTMLButtonElement).matches(":disabled")).toBe(true);
    }
    expect((getByRole("textbox", { name: `Value of ${SECOND}` }) as HTMLInputElement).matches(":disabled")).toBe(true);
  });

  it("gives a removed outside ID only Keep, and a kept one the ⋯ menu with Delete (HSA-511)", () => {
    const { getByRole, queryByRole, getAllByRole } = renderPanel(false);
    expect(queryByRole("button", { name: `More for ${FIRST}` })).toBeNull();
    fireEvent.click(getByRole("button", { name: `More for ${SECOND}` }));
    expect(getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Delete"]);
  });

  it("enables them when no save runs", () => {
    const { getByRole } = renderPanel(false);
    expect((getByRole("button", { name: `Keep ${FIRST}` }) as HTMLButtonElement).matches(":disabled")).toBe(false);
    expect(getByRole("group", { name: "Outside IDs" })).toBeTruthy();
  });
});
