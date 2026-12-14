import { fireEvent } from "@testing-library/react";
import { vi } from "vitest";

/**
 * The edge of an admin editor in a component test (HSA-472): the Server Actions it calls and the
 * router. Import this file first in a test file; it registers the mocks before the editor loads.
 * The spies are exported, so a test can set an answer or check that nothing was sent. The editor's
 * own code is never mocked.
 */
export const edge = {
  save: vi.fn(),
  preview: vi.fn(),
  apply: vi.fn(),
  drop: vi.fn(async () => ({ ok: true, data: { status: "dropped" } })),
  keep: vi.fn(async () => ({ ok: true })),
  search: vi.fn(async () => ({ ok: true, data: [] })),
  checkUndo: vi.fn(async () => ({ ok: true, data: [] })),
};

vi.mock("@/app/admin/save-action", () => ({
  saveAdminChangesAction: (input: unknown) => edge.save(input),
  previewAdminChangesAction: (input: unknown) => edge.preview(input),
  applyAdminPreviewAction: (input: unknown) => edge.apply(input),
  dropAdminPreviewAction: () => edge.drop(),
}));
vi.mock("@/app/admin/draft-action", () => ({ saveDraftAction: () => edge.keep(), discardDraftAction: () => edge.keep() }));
vi.mock("@/app/admin/picker-action", () => ({ searchPickerAction: () => edge.search() }));
vi.mock("@/app/admin/(frame)/changes/undo-action", () => ({ checkUndoAction: () => edge.checkUndo() }));
/**
 * Open every closed group of a record page (HSA-517), as a click on each group's heading does. A
 * test of a group's fields calls it after the render: the groups start closed.
 */
export function openGroups() {
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-record-group] h2 > button[aria-expanded='false']")) fireEvent.click(button);
}

// The record header's "Back to <list>" reads the address: a record of the Songs index, with a search.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), usePathname: () => "/admin/works/12", useSearchParams: () => new URLSearchParams("q=invented") }));
