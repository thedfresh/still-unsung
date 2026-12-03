import { addUser } from "@/lib/data/users";
import type { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { showTypeId } from "./show-builder";

type Db = ReturnType<typeof getPrisma>;

/** One admin, one source, and a show with one set and one spoken segment. */
export async function seedAdminSegment(db: Db) {
  const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
  const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  const source = await db.entity.create({ data: { kind: "SOURCE" } });
  await db.source.create({ data: { id: source.id, key: "k1", title: "Synthetic notebook" } });
  const show = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id: show.id, dateYear: 1978, dateMonth: 5, dateDay: 23, showTypeId: await showTypeId() } });
  const set = await db.entity.create({ data: { kind: "SET" } });
  await db.set.create({ data: { id: set.id, showId: show.id, position: 1, setTypeId: (await db.setType.findFirstOrThrow()).id } });
  const segment = await db.entity.create({ data: { kind: "SEGMENT" } });
  await db.segment.create({ data: { id: segment.id, setId: set.id, sortKey: "a", delivery: "SPOKEN", summary: "Old text." } });
  return { admin, sourceId: source.id, setId: set.id, segmentId: segment.id };
}

/** One agent user and one Zotero-linked source. */
export async function seedAgentSource(db: Db) {
  const agentId = (await addUser({ email: "agent@example.test", role: "AGENT" })).id;
  const source = await db.entity.create({ data: { kind: "SOURCE" } });
  await db.source.create({ data: { id: source.id, zoteroKey: "ZK1", key: "k1", title: "Synthetic notebook", zoteroData: {}, syncedAt: new Date() } });
  return { agentId, sourceId: source.id };
}
