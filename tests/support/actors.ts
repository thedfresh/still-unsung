import { addUser } from "@/lib/data/users";
import type { Actor, CurrentUser } from "@/lib/roles";

/** The actor of a seeded agent user, for the write functions. */
export function agentActor(id: string): Actor {
  return { id, role: "AGENT" };
}

/** Seed one admin and one agent user, as the signed-in users the write functions see. */
export async function seedActors(): Promise<{ admin: CurrentUser; agent: CurrentUser }> {
  const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
  const agentRow = await addUser({ email: "agent@example.test", role: "AGENT" });
  return {
    admin: { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" },
    agent: { id: agentRow.id, email: "agent@example.test", name: null, role: "AGENT", via: "token" },
  };
}
