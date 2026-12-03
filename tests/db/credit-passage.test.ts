import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { previewChanges } from "../support/agent-writes";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
let agentId: string;
let sourceId: number;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  agentId = (await addUser({ email: "agent@example.test", role: "AGENT" })).id;
  const source = await db.entity.create({ data: { kind: "SOURCE" } });
  await db.source.create({ data: { id: source.id, zoteroKey: "ZK1", key: "k1", title: "Synthetic book", zoteroData: {}, syncedAt: new Date() } });
  sourceId = source.id;
});
afterAll(async () => {
  await db.$disconnect();
});

const evidence = () => ({ sourceId, place: "page 211" });

async function makeWork(title: string) {
  const entity = await db.entity.create({ data: { kind: "WORK" } });
  const workKindId = (await db.workKind.findFirstOrThrow()).id;
  await db.work.create({ data: { id: entity.id, title, workKindId } });
  return entity.id;
}

async function makePassage(workId: number, label: string) {
  const entity = await db.entity.create({ data: { kind: "PASSAGE" } });
  await db.passage.create({ data: { id: entity.id, workId, label } });
  return entity.id;
}

async function setup() {
  const workId = await makeWork("Synthetic Song");
  const otherWorkId = await makeWork("Another Synthetic Song");
  const passageId = await makePassage(workId, "verse 2");
  const otherPassageId = await makePassage(otherWorkId, "verse 1");
  const person = await db.entity.create({ data: { kind: "PERSON" } });
  await db.person.create({ data: { id: person.id, name: "Synthetic Writer", key: "synthetic-writer" } });
  const roleId = (await db.creditRole.findFirstOrThrow()).id;
  return { workId, otherWorkId, passageId, otherPassageId, personId: person.id, roleId };
}

type Setup = Awaited<ReturnType<typeof setup>>;

function creditFields(s: Setup, extra: Record<string, unknown>) {
  return { personId: s.personId, roleId: s.roleId, kind: "AS_CREDITED", ...extra };
}

describe("credit for one passage (item 123)", () => {

  it("refuses a passage from a different work", async () => {
    const s = await setup();
    await expect(
      previewChanges(agentId, {
        evidence: evidence(),
        edits: [{ op: "create", type: "Credit", fields: creditFields(s, { workId: s.workId, passageId: s.otherPassageId }) }],
      }),
    ).rejects.toThrow(/belongs to another work/);
  });
});
