import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { formatPreview } from "@/lib/changes/preview-format";
import { reslugRecords, resolve } from "@/lib/data/addresses";
import { applyAdminPreview, saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { seedActors } from "../support/actors";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";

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
  let result = await saveAdminChanges({ edits, evidence: { ownKnowledge: true } }, asAdmin);
  // A save that changes an address returns its preview (HSA-323); the editor's Save applies it.
  if (result.status === "preview") result = await applyAdminPreview({ token: result.token }, asAdmin);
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
  // One of Hunter's bands, so it has a page (`bandPageWhere`).
  await db.band.create({ data: { id, name, slug, isHunterBand: true } });
  return id;
}

async function makeShow(date: [number, number | null, number | null], extra: { slug?: string; timeLabel?: string; bandId?: number } = {}): Promise<number> {
  const { id } = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id, dateYear: date[0], dateMonth: date[1], dateDay: date[2], showTypeId: await showTypeId(), ...extra } });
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
});

describe("show-slug ties", () => {

  it("never takes an old address of another record", async () => {
    const other = await makeShow([1977, 5, 9], { slug: "1977-05-09" });
    await db.address.create({ data: { path: "/shows/1977-05-08", entityId: other } });
    const show = await makeShow([1977, 5, 7], { slug: "1977-05-07" });
    await update("Show", show, { dateDay: 8 });
    expect(await slugOfShow(show)).toBe("1977-05-08-2");
  });
});

describe("a typed slug (item 175)", () => {
  const evidence = { ownKnowledge: true };

  it("is refused for a show and for a new record, by the admin and by an agent", async () => {
    const show = await makeShow([1978, 5, 4], { slug: "1978-05-04" });
    const refusal = { code: "invalid_input", fields: { "edits.0.fields.slug": [expect.stringContaining("A slug is never typed")] } };
    const edits = [{ op: "update", type: "Show", id: show, rev: 1, fields: { slug: "1978" } }];
    await expect(saveAdminChanges({ edits, evidence }, asAdmin)).rejects.toMatchObject(refusal);
    await expect(previewChanges(agent.id, { edits, evidence })).rejects.toMatchObject(refusal);
    await expect(previewChanges(agent.id, { edits: [{ op: "create", type: "Band", fields: { name: "Invented", slug: "invented" } }], evidence })).rejects.toMatchObject(refusal);
    expect(await slugOfShow(show)).toBe("1978-05-04");
  });

  it("changes the slug of a band for the admin and for an agent, and keeps each old address", async () => {
    const band = await makeBand("Invented Band", "invented-band");
    await update("Band", band, { slug: "the-invented-band" });
    expect((await db.band.findUniqueOrThrow({ where: { id: band } })).slug).toBe("the-invented-band");
    const preview = await previewChanges(agent.id, { edits: [{ op: "update", type: "Band", id: band, rev: 2, fields: { slug: "invented" } }], evidence });
    await applyChanges(agent.id, preview.token as string);
    expect((await db.band.findUniqueOrThrow({ where: { id: band } })).slug).toBe("invented");
    for (const old of ["/bands/invented-band", "/bands/the-invented-band"]) {
      expect(await resolve(old, db)).toEqual({ type: "redirect", status: 301, to: "/bands/invented" });
    }
  });

  it("is refused when its form is wrong", async () => {
    const band = await makeBand("Invented Band", "invented-band");
    for (const bad of ["Invented", "invented--band", "-invented", "invented band", ""]) {
      const edits = [{ op: "update", type: "Band", id: band, rev: 1, fields: { slug: bad } }];
      await expect(saveAdminChanges({ edits, evidence }, asAdmin)).rejects.toMatchObject({ code: "invalid_input" });
      await expect(previewChanges(agent.id, { edits, evidence })).rejects.toMatchObject({ code: "invalid_input" });
    }
    expect((await db.band.findUniqueOrThrow({ where: { id: band } })).slug).toBe("invented-band");
  });

  it("is refused when another record has it, or has it as an old address", async () => {
    const band = await makeBand("Invented Band", "invented-band");
    const other = await makeBand("Other Band", "other-band");
    await db.address.create({ data: { path: "/bands/old-other", entityId: other } });
    for (const taken of ["other-band", "old-other"]) {
      const edits = [{ op: "update", type: "Band", id: band, rev: 1, fields: { slug: taken } }];
      await expect(saveAdminChanges({ edits, evidence }, asAdmin)).rejects.toMatchObject({ code: "invalid_input" });
      await expect(previewChanges(agent.id, { edits, evidence })).rejects.toMatchObject({ code: "invalid_input" });
    }
    expect((await db.band.findUniqueOrThrow({ where: { id: band } })).slug).toBe("invented-band");
  });

  it("is the record's own old address to take back", async () => {
    const band = await makeBand("Invented Band", "invented-band");
    await update("Band", band, { slug: "invented" });
    await update("Band", band, { slug: "invented-band" });
    expect((await db.band.findUniqueOrThrow({ where: { id: band } })).slug).toBe("invented-band");
    expect(await resolve("/bands/invented", db)).toEqual({ type: "redirect", status: 301, to: "/bands/invented-band" });
  });
  it("of a place stays when the same save renames the place", async () => {
    const { id: place } = await db.entity.create({ data: { kind: "PLACE" } });
    await db.place.create({ data: { id: place, slug: "invented-hall-springfield" } });
    const { id: name } = await db.entity.create({ data: { kind: "PLACE_NAME" } });
    await db.placeName.create({ data: { id: name, placeId: place, name: "Invented Hall", position: 1 } });
    await save([
      { op: "update", type: "PlaceName", id: name, rev: 1, fields: { name: "Invented Ballroom" } },
      { op: "update", type: "Place", id: place, rev: 1, fields: { slug: "the-ballroom-springfield" } },
    ]);
    expect((await db.place.findUniqueOrThrow({ where: { id: place } })).slug).toBe("the-ballroom-springfield");
    expect(await resolve("/places/invented-hall-springfield", db)).toEqual({ type: "redirect", status: 301, to: "/places/the-ballroom-springfield" });
  });
});

describe("the slug of a source (item 208)", () => {
  const evidence = { ownKnowledge: true };
  const kindId = async (name: string) => (await db.sourceKind.upsert({ where: { name }, create: { name }, update: {} })).id;
  const makeSource = async (title: string, kind: string | null) => {
    await save([{ op: "create", type: "Source", fields: { title, ...(kind === null ? {} : { sourceKindId: await kindId(kind) }) } }]);
    return db.source.findFirstOrThrow({ where: { title } });
  };
  const read = (id: number) => db.source.findUniqueOrThrow({ where: { id } });

  it("is made for an album only", async () => {
    expect((await makeSource("Invented Album", "album")).slug).toBe("invented-album");
    expect((await makeSource("Invented Book", "book")).slug).toBeNull();
    expect((await makeSource("Invented Show Tape", "show recording")).slug).toBeNull();
    expect((await makeSource("Invented Page", null)).slug).toBeNull();
  });

  it("is not made by a new title, and is made when the source becomes an album", async () => {
    const { id } = await makeSource("Invented Book", "book");
    await save([{ op: "update", type: "Source", id, rev: 1, fields: { title: "Invented Record" } }]);
    expect((await read(id)).slug).toBeNull();
    await save([{ op: "update", type: "Source", id, rev: 2, fields: { sourceKindId: await kindId("album") } }]);
    expect((await read(id)).slug).toBe("invented-record");
  });

  it("is typed for an album, and refused for any other source, by the admin and by an agent", async () => {
    const album = await makeSource("Invented Album", "album");
    const book = await makeSource("Invented Book", "book");
    await save([{ op: "update", type: "Source", id: album.id, rev: 1, fields: { slug: "the-album" } }]);
    expect((await read(album.id)).slug).toBe("the-album");
    const edits = [{ op: "update", type: "Source", id: book.id, rev: 1, fields: { slug: "the-book" } }];
    const refusal = { code: "invalid_input", message: expect.stringContaining("Only an album has a slug") };
    await expect(saveAdminChanges({ edits, evidence }, asAdmin)).rejects.toMatchObject(refusal);
    await expect(previewChanges(agent.id, { edits, evidence })).rejects.toMatchObject(refusal);
    expect((await read(book.id)).slug).toBeNull();
  });

  it("goes when the source stops being an album, and an undo puts the typed one back", async () => {
    const { id } = await makeSource("Invented Album", "album");
    await save([{ op: "update", type: "Source", id, rev: 1, fields: { slug: "the-album" } }]);
    const change = await save([{ op: "update", type: "Source", id, rev: 2, fields: { sourceKindId: await kindId("compilation") } }]);
    expect((await read(id)).slug).toBeNull();
    expect((await undoAsAdmin(admin, change)).status).toBe("undone");
    expect((await read(id)).slug).toBe("the-album");
  });

  it("stays when a source stored before the rule is edited, and an undo still works", async () => {
    const { id } = await makeSource("Invented Book", "book");
    await db.source.update({ where: { id }, data: { slug: "invented-book" } });
    const change = await save([{ op: "update", type: "Source", id, rev: 1, fields: { title: "Invented Second Book" } }]);
    expect((await read(id)).slug).toBe("invented-book");
    expect((await undoAsAdmin(admin, change)).status).toBe("undone");
    expect(await read(id)).toMatchObject({ title: "Invented Book", slug: "invented-book" });
  });

  describe("after the migration that clears the old ones", () => {
    const clearOldSlugs = () => db.$executeRawUnsafe(readFileSync("prisma/migrations/20261222230000_clear_source_slugs/migration.sql", "utf8"));
    /** A source made before the rule: its slug is stored, and the change that made it holds the slug. */
    const makeOldSource = async (title: string, slug: string) => {
      const { id } = await makeSource(title, "book");
      await db.source.update({ where: { id }, data: { slug } });
      const item = await db.changesetItem.findFirstOrThrow({ where: { tableName: "sources", recordId: id } });
      await db.changesetItem.update({ where: { id: item.id }, data: { after: { ...(item.after as object), slug } } });
      return { id, change: item.changesetId };
    };

    it("only an album keeps its slug", async () => {
      const album = await makeSource("Invented Album", "album");
      const book = await makeOldSource("Invented Book", "invented-book");
      const page = await makeSource("Invented Page", null);
      await db.source.update({ where: { id: page.id }, data: { slug: "invented-page" } });
      expect(await clearOldSlugs()).toBe(2);
      expect((await read(album.id)).slug).toBe("invented-album");
      expect(await read(book.id)).toMatchObject({ title: "Invented Book", slug: null, rev: 1 });
      expect((await read(page.id)).slug).toBeNull();
      expect(await clearOldSlugs()).toBe(0);
    });

    it("the change that made a source can still be undone", async () => {
      const { id, change } = await makeOldSource("Invented Book", "invented-book");
      await clearOldSlugs();
      expect(await undoAsAdmin(admin, change)).toMatchObject({ status: "undone" });
      expect(await db.source.count({ where: { id } })).toBe(0);
    });

    it("a change that renamed a source can still be undone, and brings no slug back", async () => {
      const { id } = await makeOldSource("Invented Book", "invented-book");
      const change = await save([{ op: "update", type: "Source", id, rev: 1, fields: { title: "Invented Second Book" } }]);
      const item = await db.changesetItem.findFirstOrThrow({ where: { changesetId: change, tableName: "sources" } });
      await db.changesetItem.update({ where: { id: item.id }, data: { after: { ...(item.after as object), slug: "invented-second-book" } } });
      await clearOldSlugs();
      expect(await undoAsAdmin(admin, change)).toMatchObject({ status: "undone" });
      expect(await read(id)).toMatchObject({ title: "Invented Book", slug: null });
    });
  });
});

describe("works that share a title (item 188)", () => {
  async function kindId(kind: string): Promise<number> {
    return ((await db.workKind.findFirst({ where: { name: kind } })) ?? (await db.workKind.create({ data: { name: kind } }))).id;
  }
  async function personId(name: string, key: string, lastName: string | null = null): Promise<number> {
    const found = await db.person.findUnique({ where: { key } });
    if (found) return found.id;
    const { id } = await db.entity.create({ data: { kind: "PERSON" } });
    await db.person.create({ data: { id, name, key, lastName } });
    return id;
  }
  async function roleId(): Promise<number> {
    return ((await db.creditRole.findFirst({ where: { name: "words" } })) ?? (await db.creditRole.create({ data: { name: "words" } }))).id;
  }
  /** Make a work and, in the same save, its writing credit when a writer is given. */
  async function makeWork(title: string, kind: string, writer?: number): Promise<number> {
    const credit = writer === undefined ? [] : [{ op: "create", type: "Credit", fields: { workId: { ref: "w" }, personId: writer, roleId: await roleId(), kind: "ATTRIBUTED", position: 0 } }];
    await save([{ op: "create", type: "Work", ref: "w", fields: { title, workKindId: await kindId(kind) } }, ...credit]);
    return (await db.work.findFirstOrThrow({ where: { title, workKindId: await kindId(kind) }, orderBy: { id: "desc" } })).id;
  }
  const hunter = () => personId("Robert Hunter", "robert-hunter", "Hunter");
  const slugOfWork = async (id: number) => (await READ.Work(id)).slug;

  it("drops punctuation, and a title that is alone stays bare", async () => {
    const song = await makeWork("A Red Dog's Decoration Day", "Song");
    expect(await slugOfWork(song)).toBe("a-red-dogs-decoration-day");
  });

  it("keeps Hunter's song bare, and a work by others takes its writer's last name", async () => {
    const mine = await makeWork("Talkin' Blues", "Song", await hunter());
    const theirs = await makeWork("Talkin' Blues", "Song", await personId("Gus Melton", "gus-melton"));
    expect(await slugOfWork(mine)).toBe("talkin-blues");
    expect(await slugOfWork(theirs)).toBe("talkin-blues-melton");
    // The work was made with its credit, so no in-between slug was kept as an address.
    expect(await db.address.count({ where: { entityId: theirs } })).toBe(0);
  });

  it("gives Hunter's work of another kind its kind, and a work with no writer its kind", async () => {
    const song = await makeWork("Idiot's Delight", "Song", await hunter());
    const poem = await makeWork("Idiot's Delight", "Poem");
    expect(await slugOfWork(song)).toBe("idiots-delight");
    expect(await slugOfWork(poem)).toBe("idiots-delight-poem");
  });

  it("sets the slug again when a credit of a work that shares a title changes", async () => {
    const mine = await makeWork("Stagger Lee", "Song", await hunter());
    const theirs = await makeWork("Stagger Lee", "Song");
    expect(await slugOfWork(theirs)).toBe("stagger-lee-song");
    await save([{ op: "create", type: "Credit", fields: { workId: theirs, personId: await personId("Lou Price", "lou-price"), roleId: await roleId(), kind: "ATTRIBUTED", position: 0 } }]);
    expect(await slugOfWork(theirs)).toBe("stagger-lee-price");
    expect(await slugOfWork(mine)).toBe("stagger-lee");
    expect(await resolve("/songs/stagger-lee-song", db)).toEqual({ type: "redirect", status: 301, to: "/songs/stagger-lee-price" });
  });

  it("gives Hunter's song the bare slug back when a work by others held it first", async () => {
    const theirs = await makeWork("Talkin' Blues", "Song", await personId("Gus Melton", "gus-melton"));
    expect(await slugOfWork(theirs)).toBe("talkin-blues");
    const mine = await makeWork("Talkin' Blues", "Song", await hunter());
    expect(await slugOfWork(mine)).toBe("talkin-blues");
    expect(await slugOfWork(theirs)).toBe("talkin-blues-melton");
    // The bare path answers for Hunter's song, not as a redirect to the cover.
    expect(await db.address.findUnique({ where: { path: "/songs/talkin-blues" } })).toBeNull();
  });

  it("refuses the save when a shared title would tie, so the curator types a slug", async () => {
    await makeWork("Talkin' Blues", "Song", await hunter());
    await expect(makeWork("Talkin' Blues", "Song", await hunter())).rejects.toMatchObject({ message: expect.stringContaining("Type a slug for this work") });
    expect(await db.work.count({ where: { title: "Talkin' Blues" } })).toBe(1);
  });

  it("never puts a private writer's name in the slug", async () => {
    await makeWork("Talkin' Blues", "Song", await hunter());
    const hidden = await personId("Gus Melton", "gus-melton");
    await db.entity.update({ where: { id: hidden }, data: { isPublic: false } });
    const theirs = await makeWork("Talkin' Blues", "Song", hidden);
    expect(await slugOfWork(theirs)).toBe("talkin-blues-song");
  });

  it("gives a work by others its writer's name when a rename gives it the title of Hunter's song", async () => {
    const song = await makeWork("Idiot's Delight", "Song", await hunter());
    const other = await makeWork("Another Song", "Song", await personId("Ada Bloom", "ada-bloom"));
    await update("Work", other, { title: "Idiot's Delight" });
    expect(await slugOfWork(song)).toBe("idiots-delight");
    expect(await slugOfWork(other)).toBe("idiots-delight-bloom");
  });
});

describe("the one-time re-slug (item 175)", () => {
  it("sets the records that differ from the rule again, keeps each old address, and lists every change", async () => {
    const band = await makeBand("Idiot's Band", "idiot-s-band");
    const fine = await makeBand("Fine Band", "fine-band");
    const song = await db.workKind.create({ data: { name: "Song" } });
    const poem = await db.workKind.create({ data: { name: "Poem" } });
    const makeWork = async (title: string, slug: string, workKindId: number) => {
      const { id } = await db.entity.create({ data: { kind: "WORK" } });
      await db.work.create({ data: { id, title, slug, workKindId } });
      return id;
    };
    const first = await makeWork("Idiot's Delight", "idiots-delight", song.id);
    const second = await makeWork("Idiot's Delight", "idiots-delight-2", poem.id);

    const changes = await db.$transaction((tx) => reslugRecords(tx));
    expect(changes).toEqual(
      expect.arrayContaining([
        { kind: "Band", id: band, from: "idiot-s-band", to: "idiots-band" },
        { kind: "Work", id: first, from: "idiots-delight", to: "idiots-delight-song" },
        { kind: "Work", id: second, from: "idiots-delight-2", to: "idiots-delight-poem" },
      ]),
    );
    expect(changes).toHaveLength(3);
    expect((await db.band.findUniqueOrThrow({ where: { id: fine } })).slug).toBe("fine-band");
    expect(await resolve("/bands/idiot-s-band", db)).toEqual({ type: "redirect", status: 301, to: "/bands/idiots-band" });
    expect(await resolve("/songs/idiots-delight", db)).toEqual({ type: "redirect", status: 301, to: "/songs/idiots-delight-song" });
    expect(await resolve("/songs/idiots-delight-2", db)).toEqual({ type: "redirect", status: 301, to: "/songs/idiots-delight-poem" });
    // A second run changes nothing.
    expect(await db.$transaction((tx) => reslugRecords(tx))).toEqual([]);
  });

  it("keeps the city and state tail of a place, and leaves a slug that came from another name", async () => {
    const makePlace = async (name: string, slug: string) => {
      const { id } = await db.entity.create({ data: { kind: "PLACE" } });
      await db.place.create({ data: { id, slug } });
      const nameId = (await db.entity.create({ data: { kind: "PLACE_NAME" } })).id;
      await db.placeName.create({ data: { id: nameId, placeId: id, name, position: 1 } });
      return id;
    };
    const toads = await makePlace("Toad's Place", "toad-s-place-new-haven-ct");
    // A legacy slug made from an older name of the place stays as it is.
    const hall = await makePlace("Marriott Marquis", "songwriters-hall-of-fame-new-york-ny");
    const person = await db.entity.create({ data: { kind: "PERSON" } });
    await db.person.create({ data: { id: person.id, name: "John Sebastian", key: "john-sebastian", slug: "sebastian" } });

    const changes = await db.$transaction((tx) => reslugRecords(tx));
    expect(changes).toEqual([{ kind: "Place", id: toads, from: "toad-s-place-new-haven-ct", to: "toads-place-new-haven-ct" }]);
    expect((await db.place.findUniqueOrThrow({ where: { id: hall } })).slug).toBe("songwriters-hall-of-fame-new-york-ny");
    expect((await db.person.findUniqueOrThrow({ where: { id: person.id } })).slug).toBe("sebastian");
    expect(await resolve("/places/toad-s-place-new-haven-ct", db)).toEqual({ type: "redirect", status: 301, to: "/places/toads-place-new-haven-ct" });
  });

  it("gives a work that shares a title the slug of item 188, and leaves Hunter's bare slug and a slug that already fits", async () => {
    const song = await db.workKind.create({ data: { name: "Song" } });
    const role = await db.creditRole.create({ data: { name: "words" } });
    const person = async (name: string, key: string) => {
      const { id } = await db.entity.create({ data: { kind: "PERSON" } });
      await db.person.create({ data: { id, name, key } });
      return id;
    };
    const makeWork = async (slug: string, writer: number | null, traditional = false) => {
      const { id } = await db.entity.create({ data: { kind: "WORK" } });
      await db.work.create({ data: { id, title: "Stagger Lee", slug, workKindId: song.id, traditional } });
      if (writer !== null) {
        const credit = await db.entity.create({ data: { kind: "CREDIT" } });
        await db.credit.create({ data: { id: credit.id, workId: id, personId: writer, roleId: role.id, kind: "ATTRIBUTED" } });
      }
      return id;
    };
    const mine = await makeWork("stagger-lee", await person("Robert Hunter", "robert-hunter"));
    const priced = await makeWork("stagger-lee-lou-price", await person("Lou Price", "lou-price"));
    const trad = await makeWork("stagger-lee-traditional", null, true);

    const changes = await db.$transaction((tx) => reslugRecords(tx));
    expect(changes).toEqual([{ kind: "Work", id: priced, from: "stagger-lee-lou-price", to: "stagger-lee-price" }]);
    expect((await db.work.findUniqueOrThrow({ where: { id: mine } })).slug).toBe("stagger-lee");
    expect((await db.work.findUniqueOrThrow({ where: { id: trad } })).slug).toBe("stagger-lee-traditional");
    expect(await db.$transaction((tx) => reslugRecords(tx))).toEqual([]);
  });

  it("lets a work take a slug that a record later in the run gives up, and keeps no address for it", async () => {
    const song = await db.workKind.create({ data: { name: "Song" } });
    const role = await db.creditRole.create({ data: { name: "words" } });
    const makeWork = async (slug: string) => {
      const { id } = await db.entity.create({ data: { kind: "WORK" } });
      await db.work.create({ data: { id, title: "Invented Tune", slug, workKindId: song.id } });
      return id;
    };
    // The lower ID has no writer and wants `invented-tune-song`, which Hunter's song holds until it moves.
    const other = await makeWork("invented-tune-song-2");
    const mine = await makeWork("invented-tune-song");
    const { id: hunterId } = await db.entity.create({ data: { kind: "PERSON" } });
    await db.person.create({ data: { id: hunterId, name: "Robert Hunter", key: "robert-hunter" } });
    const credit = await db.entity.create({ data: { kind: "CREDIT" } });
    await db.credit.create({ data: { id: credit.id, workId: mine, personId: hunterId, roleId: role.id, kind: "ATTRIBUTED" } });

    await db.$transaction((tx) => reslugRecords(tx));
    expect((await db.work.findUniqueOrThrow({ where: { id: mine } })).slug).toBe("invented-tune");
    expect((await db.work.findUniqueOrThrow({ where: { id: other } })).slug).toBe("invented-tune-song");
    expect(await resolve("/songs/invented-tune-song-2", db)).toEqual({ type: "redirect", status: 301, to: "/songs/invented-tune-song" });
    expect(await db.address.findUnique({ where: { path: "/songs/invented-tune-song" } })).toBeNull();
  });

  it("moves a work by others off the bare title, and gives it and its old address to Hunter's song", async () => {
    const song = await db.workKind.create({ data: { name: "Song" } });
    const role = await db.creditRole.create({ data: { name: "words" } });
    const makeWork = async (slug: string, name: string, key: string) => {
      const { id } = await db.entity.create({ data: { kind: "WORK" } });
      await db.work.create({ data: { id, title: "Invented Blues", slug, workKindId: song.id } });
      const person = await db.entity.create({ data: { kind: "PERSON" } });
      await db.person.create({ data: { id: person.id, name, key } });
      const credit = await db.entity.create({ data: { kind: "CREDIT" } });
      await db.credit.create({ data: { id: credit.id, workId: id, personId: person.id, roleId: role.id, kind: "ATTRIBUTED" } });
      return id;
    };
    const theirs = await makeWork("invented-blues", "Gus Melton", "gus-melton");
    const mine = await makeWork("invented-blues-2", "Robert Hunter", "robert-hunter");

    await db.$transaction((tx) => reslugRecords(tx));
    expect((await db.work.findUniqueOrThrow({ where: { id: mine } })).slug).toBe("invented-blues");
    expect((await db.work.findUniqueOrThrow({ where: { id: theirs } })).slug).toBe("invented-blues-melton");
    expect(await resolve("/songs/invented-blues-2", db)).toEqual({ type: "redirect", status: 301, to: "/songs/invented-blues" });
    expect(await db.address.findUnique({ where: { path: "/songs/invented-blues" } })).toBeNull();
    expect(await db.$transaction((tx) => reslugRecords(tx))).toEqual([]);
  });

  it("lists a shared-title work whose new slug is taken, and leaves its slug alone", async () => {
    const suite = await db.workKind.create({ data: { name: "Suite" } });
    const song = await db.workKind.create({ data: { name: "Song" } });
    const makeWork = async (title: string, slug: string, workKindId: number) => {
      const { id } = await db.entity.create({ data: { kind: "WORK" } });
      await db.work.create({ data: { id, title, slug, workKindId } });
      return id;
    };
    // An unrelated work already holds the slug the suite wants.
    await makeWork("Invented Mall Suite", "invented-mall-suite", song.id);
    await makeWork("Invented Mall", "invented-mall", song.id);
    const held = await makeWork("Invented Mall", "invented-mall-2", suite.id);

    const ties: Awaited<ReturnType<typeof reslugRecords>> = [];
    const changes = await db.$transaction((tx) => reslugRecords(tx, undefined, ties));
    expect(changes.filter((change) => change.id === held)).toEqual([]);
    expect(ties).toEqual([{ kind: "Work", id: held, from: "invented-mall-2", to: "invented-mall-suite" }]);
  });
});
