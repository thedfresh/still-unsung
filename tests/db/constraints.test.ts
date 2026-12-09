import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { EntityKind } from "@/generated/prisma/enums";
import { createPrismaClient } from "@/lib/db";
import { writeEdits } from "@/lib/data/changes/write-edits";
import type { Tx } from "@/lib/data/changes/rows";
import { seedLists } from "../../prisma/seed/index";
import { resetDatabase } from "../support/reset-database";

// The rules the database enforces itself: check constraints, restricted deletes, cascades,
// byte-order sort keys and trigram search. The data comes from the seed lists only.
const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");

async function entity(kind: EntityKind): Promise<number> {
  return (await prisma.entity.create({ data: { kind } })).id;
}

async function makePerson(key = "p1") {
  return prisma.person.create({ data: { id: await entity("PERSON"), key, name: key } });
}

async function makeBand(name = "Band") {
  return prisma.band.create({ data: { id: await entity("BAND"), name } });
}

async function makeWork(title = "Title") {
  const kind = await prisma.workKind.findFirstOrThrow();
  return prisma.work.create({ data: { id: await entity("WORK"), title, workKindId: kind.id } });
}

async function makeShow(data: Record<string, unknown> = {}) {
  const showType = await prisma.showType.findFirstOrThrow();
  return prisma.show.create({ data: { id: await entity("SHOW"), showTypeId: showType.id, ...data } as never });
}

async function makeSet(showId: number) {
  const setType = await prisma.setType.findFirstOrThrow();
  return prisma.set.create({ data: { id: await entity("SET"), showId, position: 1, setTypeId: setType.id } });
}

/** The database itself must refuse the write. A Prisma input error would not prove a rule. */
async function expectDatabaseRefuses(write: Promise<unknown>, constraint?: string): Promise<void> {
  const error = await write.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).not.toBeNull();
  expect((error as Error).name).not.toBe("PrismaClientValidationError");
  if (constraint) expect(`${(error as Error).message} ${JSON.stringify((error as { meta?: unknown }).meta ?? "")}`).toContain(constraint);
}

beforeEach(async () => {
  await resetDatabase(prisma);
  await seedLists(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("exactly-one and at-least-one rules", () => {
  it("lineup entry: exactly one of band, show, set, segment", async () => {
    const person = await makePerson();
    const band = await makeBand();
    const show = await makeShow();
    const data = async () => ({ id: await entity("LINEUP_ENTRY"), personId: person.id });
    await expectDatabaseRefuses(prisma.lineupEntry.create({ data: await data() }));
    await expectDatabaseRefuses(prisma.lineupEntry.create({ data: { ...(await data()), bandId: band.id, showId: show.id } }),);
    await prisma.lineupEntry.create({ data: { ...(await data()), showId: show.id } });
  });

  it("lineup entry: member dates only at band level", async () => {
    const person = await makePerson();
    const band = await makeBand();
    const show = await makeShow();
    await prisma.lineupEntry.create({
      data: { id: await entity("LINEUP_ENTRY"), personId: person.id, bandId: band.id, dateYear: 1970 },
    });
    await expectDatabaseRefuses(prisma.lineupEntry.create({
        data: { id: await entity("LINEUP_ENTRY"), personId: person.id, showId: show.id, dateYear: 1970 },
      }),);
  });

  it("bill entry: one of band or person (its show is required, item 145a)", async () => {
    const show = await makeShow();
    const band = await makeBand();
    const person = await makePerson();
    const make = async (extra: Record<string, number>) =>
      prisma.billEntry.create({ data: { id: await entity("BILL_ENTRY"), position: 1, role: "HEADLINER", ...extra } as never });
    await expectDatabaseRefuses(make({ showId: show.id }));
    await expectDatabaseRefuses(make({ showId: show.id, actBandId: band.id, actPersonId: person.id }));
    await make({ showId: show.id, actBandId: band.id });
  });

  it("citation: needs a source, a recording or a contributor", async () => {
    const show = await makeShow();
    const person = await makePerson();
    await expectDatabaseRefuses(prisma.citation.create({ data: { entityId: show.id } }));
    await prisma.citation.create({ data: { entityId: show.id, contributorId: person.id } });
  });
});

describe("self references", () => {
  it("a place cannot be its own parent", async () => {
    const place = await prisma.place.create({ data: { id: await entity("PLACE") } });
    await expectDatabaseRefuses(prisma.place.update({ where: { id: place.id }, data: { parentId: place.id } }));
  });
});

describe("every show has a type", () => {
  it("refuses a show with no show type", async () => {
    const id = await entity("SHOW");
    await expectDatabaseRefuses(prisma.$executeRawUnsafe(`INSERT INTO shows (id, "updatedAt") VALUES ($1, now())`, id), "showTypeId");
    const show = await makeShow();
    await expectDatabaseRefuses(prisma.$executeRawUnsafe(`UPDATE shows SET "showTypeId" = NULL WHERE id = $1`, show.id), "showTypeId");
  });
});

describe("ordering, deletes and search", () => {

  it("refuses to delete a record that other records point at", async () => {
    const work = await makeWork();
    const set = await makeSet((await makeShow()).id);
    await prisma.segment.create({
      data: { id: await entity("SEGMENT"), setId: set.id, sortKey: "a0", workId: work.id },
    });
    await expectDatabaseRefuses(prisma.entity.delete({ where: { id: work.id } }));
    await expectDatabaseRefuses(prisma.show.delete({ where: { id: set.showId } }));
  });
});

describe("order keys are unique, checked at the end of a save (HSA-460)", () => {
  async function setAt(showId: number, position: number) {
    const setType = await prisma.setType.findFirstOrThrow();
    return prisma.set.create({ data: { id: await entity("SET"), showId, position, setTypeId: setType.id } });
  }
  async function segmentAt(setId: number, sortKey: string) {
    const work = await makeWork(`T ${sortKey}`);
    return prisma.segment.create({ data: { id: await entity("SEGMENT"), setId, sortKey, workId: work.id } });
  }
  async function billAt(showId: number, position: number) {
    const band = await makeBand(`Band ${position}`);
    return prisma.billEntry.create({ data: { id: await entity("BILL_ENTRY"), showId, position, role: "HEADLINER", actBandId: band.id } });
  }

  it("refuses two sets, two segments and two bill rows at one position, with no save rule", async () => {
    const show = await makeShow();
    const set = await setAt(show.id, 1);
    await expectDatabaseRefuses(setAt(show.id, 1), "sets_showId_position_key");
    await segmentAt(set.id, "a");
    await expectDatabaseRefuses(segmentAt(set.id, "a"), "segments_setId_sortKey_key");
    await billAt(show.id, 1);
    await expectDatabaseRefuses(billAt(show.id, 1), "bill_entries_showId_position_key");
  });

  it("lets one save swap two positions", async () => {
    const show = await makeShow();
    const first = await setAt(show.id, 1);
    const second = await setAt(show.id, 2);
    const a = await segmentAt(first.id, "a");
    const b = await segmentAt(first.id, "b");
    const x = await billAt(show.id, 1);
    const y = await billAt(show.id, 2);
    await prisma.$transaction(async (tx) => {
      await tx.set.update({ where: { id: first.id }, data: { position: 2 } });
      await tx.set.update({ where: { id: second.id }, data: { position: 1 } });
      await tx.segment.update({ where: { id: a.id }, data: { sortKey: "b" } });
      await tx.segment.update({ where: { id: b.id }, data: { sortKey: "a" } });
      await tx.billEntry.update({ where: { id: x.id }, data: { position: 2 } });
      await tx.billEntry.update({ where: { id: y.id }, data: { position: 1 } });
    });
    expect((await prisma.set.findUniqueOrThrow({ where: { id: first.id } })).position).toBe(2);
  });

  it("refuses a save that ends with a duplicate", async () => {
    const show = await makeShow();
    await setAt(show.id, 1);
    const second = await setAt(show.id, 2);
    await expectDatabaseRefuses(prisma.set.update({ where: { id: second.id }, data: { position: 1 } }), "sets_showId_position_key");
  });

  it("a real save that ends with a duplicate fails in plain words (rule 9)", async () => {
    const show = await makeShow();
    await setAt(show.id, 1);
    const person = await makePerson("unrelated");
    const setType = await prisma.setType.findFirstOrThrow();
    const result = prisma.$transaction(async (tx) => {
      // Deferred, so this passes; the save then checks the keys.
      await tx.set.create({ data: { id: await entity("SET"), showId: show.id, position: 1, setTypeId: setType.id } });
      await writeEdits(tx as Tx, [{ op: "update", type: "Person", id: person.id, rev: 1, fields: { name: "Renamed" } }]);
    });
    await expect(result).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining("save rule 9") });
  });

  it("a real save can swap the positions of two sets", async () => {
    const show = await makeShow();
    const first = await setAt(show.id, 1);
    const second = await setAt(show.id, 2);
    await prisma.$transaction(async (tx) => {
      await writeEdits(tx as Tx, [
        { op: "update", type: "Set", id: first.id, rev: 1, fields: { position: 2 } },
        { op: "update", type: "Set", id: second.id, rev: 1, fields: { position: 1 } },
      ]);
    });
    expect((await prisma.set.findUniqueOrThrow({ where: { id: first.id } })).position).toBe(2);
    expect((await prisma.set.findUniqueOrThrow({ where: { id: second.id } })).position).toBe(1);
  });

  it("a second save in one transaction can still swap positions", async () => {
    const show = await makeShow();
    const first = await setAt(show.id, 1);
    const second = await setAt(show.id, 2);
    const swap = (rev: number) => [
      { op: "update" as const, type: "Set", id: first.id, rev, fields: { position: rev === 1 ? 2 : 1 } },
      { op: "update" as const, type: "Set", id: second.id, rev, fields: { position: rev === 1 ? 1 : 2 } },
    ];
    await prisma.$transaction(async (tx) => {
      await writeEdits(tx as Tx, swap(1));
      await writeEdits(tx as Tx, swap(2));
    });
    expect((await prisma.set.findUniqueOrThrow({ where: { id: first.id } })).position).toBe(1);
  });
});
