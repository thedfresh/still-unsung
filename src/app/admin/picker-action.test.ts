import { describe, expect, it, vi } from "vitest";
import type { CurrentUser, Role } from "@/lib/roles";
import { assertRole } from "@/lib/roles";

const agent: CurrentUser = { id: "a", email: "a@example.test", name: null, role: "AGENT", via: "token" };

// The role check of the real `requireUser`, with a fixed non-admin user; the search must not run.
vi.mock("@/lib/current-user", () => ({ requireUser: async (roles: readonly Role[]) => assertRole(agent, roles) }));
const findNotes = vi.fn();
vi.mock("@/lib/data/shows/note-search", () => ({ findNotes }));
vi.mock("@/lib/data/picker", () => ({ PICKER_KINDS: ["person"], searchPicker: vi.fn(), workPassages: vi.fn(), workVersions: vi.fn() }));
vi.mock("@/lib/data/work-suggestions", () => ({ searchWorkSuggestions: vi.fn() }));

describe("findNotesAction", () => {
  it("refuses a user who is not an admin and does not search", async () => {
    const { findNotesAction } = await import("./picker-action");
    const result = await findNotesAction({ q: "remark", showId: 1 });
    expect(result).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(findNotes).not.toHaveBeenCalled();
  });
});
