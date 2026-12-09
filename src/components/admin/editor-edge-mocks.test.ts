import { describe, expect, it } from "vitest";
import { edge } from "@/components/admin/editor-edge-mocks";

describe("the editor edge mocks", () => {
  it("send a Server Action call of the editor to the spy of the test", async () => {
    const { saveAdminChangesAction } = await import("@/app/admin/save-action");
    edge.save.mockResolvedValueOnce({ ok: true, data: { status: "saved" } });
    expect(await saveAdminChangesAction({ edits: [] } as never)).toEqual({ ok: true, data: { status: "saved" } });
    expect(edge.save).toHaveBeenCalledWith({ edits: [] });
  });

  it("answer a search with no matches and an undo check with no refusal", async () => {
    const { searchPickerAction } = await import("@/app/admin/picker-action");
    const { checkUndoAction } = await import("@/app/admin/(frame)/changes/undo-action");
    expect(await searchPickerAction({ kind: "person", q: "x" } as never)).toEqual({ ok: true, data: [] });
    expect(await checkUndoAction({ changesetId: 1 } as never)).toEqual({ ok: true, data: [] });
  });
});
