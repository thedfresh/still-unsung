import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { EntityKind } from "@/generated/prisma/enums";
import { createPrismaClient } from "@/lib/db";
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

describe("every show has a type (Q5)", () => {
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
