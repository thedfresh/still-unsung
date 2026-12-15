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
  // The show editor's segment panel reads the versions and passages of a row's work (HSA-533), and
  // the variants and places of its words version (HSA-534). Not read unless a test answers.
  workVersions: vi.fn<(input: { workIds: number[] }) => Promise<unknown>>(async () => ({ ok: true, data: [] })),
  workPassages: vi.fn<(input: { workId: number }) => Promise<unknown>>(async () => ({ ok: false, error: { message: "Not read in a component test." } })),
  versionLyrics: vi.fn<(input: { versionId: number }) => Promise<unknown>>(async () => ({ ok: false, error: { message: "Not read in a component test." } })),
};

vi.mock("@/app/admin/save-action", () => ({
  saveAdminChangesAction: (input: unknown) => edge.save(input),
  previewAdminChangesAction: (input: unknown) => edge.preview(input),
  applyAdminPreviewAction: (input: unknown) => edge.apply(input),
  dropAdminPreviewAction: () => edge.drop(),
}));
vi.mock("@/app/admin/draft-action", () => ({ saveDraftAction: () => edge.keep(), discardDraftAction: () => edge.keep() }));
vi.mock("@/app/admin/picker-action", () => ({
  searchPickerAction: () => edge.search(),
  workVersionsAction: (input: { workIds: number[] }) => edge.workVersions(input),
  workPassagesAction: (input: { workId: number }) => edge.workPassages(input),
  versionVariantsAction: (input: { versionId: number }) => edge.versionLyrics(input),
  // A one-tap cite checks that the source in hand is still stored: in a test, it always is.
  sourceExistsAction: async () => ({ ok: true, data: true }),
}));
vi.mock("@/app/admin/(frame)/changes/undo-action", () => ({ checkUndoAction: () => edge.checkUndo() }));

// The record header's "Back to <list>" reads the address: a record of the Songs index, with a search.
// A test may set `address.query` (a show opened from a song's performances: "work=4"); `resetAddress` puts it back.
export const address = { query: "q=invented" };
export const resetAddress = () => void (address.query = "q=invented");
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), usePathname: () => "/admin/works/12", useSearchParams: () => new URLSearchParams(address.query) }));
