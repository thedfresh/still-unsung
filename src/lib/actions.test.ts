import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { defineAction } from "./actions";
import { assertRole, type CurrentUser } from "./roles";

const agent: CurrentUser = { id: "a", email: "a@example.test", name: null, role: "AGENT", via: "token" };

/** The role check of the real `requireUser`, with a fixed signed-in user. */
const as = (user: CurrentUser | null) => async (roles: readonly ("ADMIN" | "AGENT")[]) => assertRole(user, roles);

describe("defineAction", () => {
  const input = z.object({ name: z.string().min(1, "Enter a name.") });

  it("refuses the wrong role and does not run the call", async () => {
    const run = vi.fn();
    const result = await defineAction({ input, roles: ["ADMIN"], run }, as(agent))({ name: "x" });
    expect(result).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(run).not.toHaveBeenCalled();
  });
});
