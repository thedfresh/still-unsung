import { beforeEach, describe, expect, it } from "vitest";
import { formatPreview } from "@/lib/changes/preview-format";
import { resolve } from "@/lib/data/addresses";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { seedActors } from "../support/actors";
import { previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";

// HSA-299, rule 8: a slug follows its rule, the save sets it, and the old address forwards in one hop.

const db = getPrisma();
let admin: CurrentUser;
let agent: CurrentUser;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};

/** Save the edits as the admin and return the changeset ID. */
async function save(edits: unknown[]): Promise<number> {
  const result = await saveAdminChanges({ edits, evidence: { ownKnowledge: true } }, asAdmin);
  if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
  return result.changesetId;
}

const READ = {
  Show: (id: number) => db.show.findUniqueOrThrow({ where: { id } }),
  Work: (id: number) => db.work.findUniqueOrThrow({ where: { id } }),
  Band: (id: number) => db.band.findUniqueOrThrow({ where: { id } }),
};

/** Update one record at its stored version, as the admin. */
async function update(type: keyof typeof READ, id: number, fields: Record<string, unknown>): Promise<number> {
  const { rev } = await READ[type](id);
  return save([{ op: "update", type, id, rev, fields }]);
}

async function makeBand(name: string, slug: string): Promise<number> {
  const { id } = await db.entity.create({ data: { kind: "BAND" } });
  await db.band.create({ data: { id, name, slug } });
  return id;
}

async function makeShow(date: [number, number | null, number | null], extra: { slug?: string; timeLabel?: string; bandId?: number } = {}): Promise<number> {
  const { id } = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id, dateYear: date[0], dateMonth: date[1], dateDay: date[2], ...extra } });
  return id;
}

const slugOfShow = async (id: number) => (await db.show.findUniqueOrThrow({ where: { id } })).slug;

beforeEach(async () => {
  await resetDatabase(db);
  ({ admin, agent } = await seedActors());
});

describe("a slug follows its record", () => {
  it("renames a work and changes a show's date: both slugs follow, and every old address forwards in one hop", async () => {
    const kind = await db.workKind.create({ data: { name: "Song" } });
    await save([{ op: "create", type: "Work", fields: { title: "Sugaree", workKindId: kind.id } }]);
    const work = await db.work.findFirstOrThrow({ where: { title: "Sugaree" } });
    expect(work.slug).toBe("sugaree");
    await update("Work", work.id, { title: "Sugaree Blues" });
    await update("Work", work.id, { title: "Sugaree Jam" });
    expect((await db.work.findUniqueOrThrow({ where: { id: work.id } })).slug).toBe("sugaree-jam");
    for (const old of ["/songs/sugaree", "/songs/sugaree-blues"]) {
      expect(await resolve(old, db)).toEqual({ type: "redirect", status: 301, to: "/songs/sugaree-jam" });
    }

    const show = await makeShow([1980, 2, 4], { slug: "1980-02-04" });
    await update("Show", show, { dateDay: 5 });
    await update("Show", show, { dateDay: 6 });
    expect(await slugOfShow(show)).toBe("1980-02-06");
    for (const old of ["/shows/1980-02-04", "/shows/1980-02-05"]) {
      expect(await resolve(old, db)).toEqual({ type: "redirect", status: 301, to: "/shows/1980-02-06" });
    }
  });

  it("shows the new address and the old one in the review", async () => {
    const show = await makeShow([1980, 2, 4], { slug: "1980-02-04" });
    const preview = await previewChanges(agent.id, {
      edits: [{ op: "update", type: "Show", id: show, rev: 1, fields: { timeLabel: "Late" } }],
      evidence: { ownKnowledge: true },
    });
    const text = formatPreview(preview);
    expect(text).toContain("/shows/1980-02-04 (forwards to the new address)");
    expect(text).toContain("/shows/1980-02-04-late");
  });

  it("makes a band's slug follow its display name when it has one, else its name", async () => {
    const band = await makeBand("Invented Long Band Name", "invented-long-band-name");
    await update("Band", band, { displayName: "Invented, Short & Co" });
    expect((await db.band.findUniqueOrThrow({ where: { id: band } })).slug).toBe("invented-short-co");
    expect(await resolve("/bands/invented-long-band-name", db)).toEqual({ type: "redirect", status: 301, to: "/bands/invented-short-co" });
  });

  it("gives a new place its slug from its first name, and follows its latest name", async () => {
    await save([
      { op: "create", type: "Place", ref: "p", fields: {} },
      { op: "create", type: "PlaceName", fields: { placeId: { ref: "p" }, name: "Old Hall", position: 1 } },
    ]);
    const place = await db.place.findFirstOrThrow({ where: { slug: "old-hall" } });
    await save([{ op: "create", type: "PlaceName", fields: { placeId: place.id, name: "New Hall", position: 2 } }]);
    expect((await db.place.findUniqueOrThrow({ where: { id: place.id } })).slug).toBe("new-hall");
    expect(await resolve("/places/old-hall", db)).toEqual({ type: "redirect", status: 301, to: "/places/new-hall" });
  });

  it("brings the old slug back when the rename is undone", async () => {
    const band = await makeBand("First Name", "first-name");
    const changesetId = await update("Band", band, { name: "Second Name" });
    expect((await db.band.findUniqueOrThrow({ where: { id: band } })).slug).toBe("second-name");
    expect((await undoAsAdmin(admin, changesetId)).status).toBe("undone");
    expect((await db.band.findUniqueOrThrow({ where: { id: band } })).slug).toBe("first-name");
    expect(await resolve("/bands/second-name", db)).toEqual({ type: "redirect", status: 301, to: "/bands/first-name" });
  });
});

describe("show-slug ties", () => {
  it("adds the label, then the band, then -2", async () => {
    const jgb = await makeBand("Jerry Garcia Band", "jgb");
    await makeShow([1980, 2, 28], { slug: "1980-02-28-late", timeLabel: "Late" });
    const second = await makeShow([1980, 2, 28], { bandId: jgb });
    const third = await makeShow([1980, 2, 28], { bandId: jgb });
    await update("Show", second, { timeLabel: "Late" });
    await update("Show", third, { timeLabel: "Late" });
    expect(await slugOfShow(second)).toBe("1980-02-28-late-jgb");
    expect(await slugOfShow(third)).toBe("1980-02-28-late-jgb-2");
  });

  it("writes an unknown day as xx", async () => {
    const show = await makeShow([1961, 7, 15], { slug: "1961-07-15" });
    await update("Show", show, { dateDay: null });
    expect(await slugOfShow(show)).toBe("1961-07-xx");
  });

  it("never takes an old address of another record", async () => {
    const other = await makeShow([1977, 5, 9], { slug: "1977-05-09" });
    await db.address.create({ data: { path: "/shows/1977-05-08", entityId: other } });
    const show = await makeShow([1977, 5, 7], { slug: "1977-05-07" });
    await update("Show", show, { dateDay: 8 });
    expect(await slugOfShow(show)).toBe("1977-05-08-2");
  });
});

describe("a hand-typed slug", () => {
  it("is refused for the admin and for an agent", async () => {
    const band = await makeBand("Invented Band", "invented-band");
    const edits = [{ op: "update", type: "Band", id: band, rev: 1, fields: { slug: "1978" } }];
    const refusal = { code: "invalid_input", fields: { "edits.0.fields.slug": [expect.stringContaining("A slug is never typed")] } };
    await expect(saveAdminChanges({ edits, evidence: { ownKnowledge: true } }, asAdmin)).rejects.toMatchObject(refusal);
    await expect(previewChanges(agent.id, { edits, evidence: { ownKnowledge: true } })).rejects.toMatchObject(refusal);
    await expect(
      previewChanges(agent.id, { edits: [{ op: "create", type: "Show", fields: { dateYear: 1978, slug: "1978" } }], evidence: { ownKnowledge: true } }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect((await db.band.findUniqueOrThrow({ where: { id: band } })).slug).toBe("invented-band");
  });
});
