import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClosedAdapter } from "@/lib/data/auth-adapter";
import { createAgentToken, listAgentTokens, revokeAgentToken } from "@/lib/data/agent-tokens";
import { addUser, removeUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { RateLimiter } from "@/lib/rate-limit";
import { resolveUser } from "@/lib/resolve-user";
import { hashToken } from "@/lib/tokens";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
const noSession = { sessionUserId: null, clientKey: "test-client" } as const;

async function makeAdmin(email = "admin@example.test") {
  return addUser({ email, role: "ADMIN" });
}
async function makeAgent(email = "agent@example.test") {
  return addUser({ email, role: "AGENT" });
}

beforeEach(async () => {
  await resetDatabase(db);
});
afterAll(async () => {
  await db.$disconnect();
});

describe("closed sign-up", () => {
  it("refuses to create a user and writes no row", async () => {
    const adapter = createClosedAdapter();
    await expect(
      adapter.createUser!({ id: "x", email: "stranger@example.test", emailVerified: null }),
    ).rejects.toThrow(/closed/);
    expect(await db.user.count()).toBe(0);
  });
});

describe("user list", () => {

  it("refuses to remove the last admin", async () => {
    const admin = await makeAdmin();
    await expect(removeUser(admin.id)).rejects.toMatchObject({ code: "conflict" });
    await makeAdmin("second@example.test");
    await removeUser(admin.id);
    expect(await db.user.count()).toBe(1);
  });
});

describe("agent access tokens", () => {
  it("acts as the agent user and never as an admin", async () => {
    const agent = await makeAgent();
    const { token } = await createAgentToken(agent.id, "MCP server");
    const user = await resolveUser({ ...noSession, authorization: `Bearer ${token}` });
    expect(user).toMatchObject({ id: agent.id, role: "AGENT", via: "token" });
  });

  it("stores only the hash", async () => {
    const agent = await makeAgent();
    const { token } = await createAgentToken(agent.id, "MCP server");
    const rows = await db.$queryRaw<Record<string, unknown>[]>`SELECT * FROM agent_tokens`;
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(JSON.stringify(await listAgentTokens())).not.toContain(token);
  });

  it("refuses a revoked token at once", async () => {
    const agent = await makeAgent();
    const { id, token } = await createAgentToken(agent.id, "x");
    expect(await resolveUser({ ...noSession, authorization: `Bearer ${token}` })).not.toBeNull();
    await revokeAgentToken(id);
    expect(await resolveUser({ ...noSession, authorization: `Bearer ${token}` })).toBeNull();
    await revokeAgentToken(id); // twice is harmless
  });

  it("limits wrong tokens for each client, then refuses even a valid one", async () => {
    const agent = await makeAgent();
    const { token } = await createAgentToken(agent.id, "x");
    const limiter = new RateLimiter(3, 60_000);
    for (let i = 0; i < 3; i++) {
      expect(await resolveUser({ ...noSession, authorization: "Bearer wrong" }, limiter)).toBeNull();
    }
    await expect(resolveUser({ ...noSession, authorization: `Bearer ${token}` }, limiter)).rejects.toMatchObject({
      code: "rate_limited",
    });
    // Another client is not affected.
    const other = { sessionUserId: null, clientKey: "other-client", authorization: `Bearer ${token}` };
    expect(await resolveUser(other, limiter)).toMatchObject({ role: "AGENT" });
  });
});
