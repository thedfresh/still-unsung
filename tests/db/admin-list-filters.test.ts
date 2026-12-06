import { beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { listShows } from "@/lib/data/shows/list";
import { getWorkEditData } from "@/lib/data/works/edit";
import { query } from "../support/auth-fixtures";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { addShow, entity, songWorkKind } from "../support/show-builder";

// HSA-404 on invented records: the admin show list's filters for shows that are not public and
// for the show status, and the song editor's previous and next songs in the works list's order.

const db = getPrisma();
const songs = { alpha: 0, beta: 0, gamma: 0 };

beforeAll(async () => {
  await resetDatabase(db);
  await addShow({ slug: "1980-01-01", year: 1980, month: 1, day: 1 });
  await addShow({ slug: "1980-01-02", year: 1980, month: 1, day: 2, isPublic: false });
  await addShow({ slug: "1980-01-03", year: 1980, month: 1, day: 3, status: "CANCELED" });
  await addShow({ slug: "1980-01-04", year: 1980, month: 1, day: 4, status: "SPURIOUS", isPublic: false });
  const kind = await songWorkKind();
  const song = async (title: string) => {
    const id = await entity("WORK", false);
    await query(`INSERT INTO works (id, title, "workKindId", "updatedAt") VALUES ($1, $2, $3, now())`, [id, title, kind]);
    return id;
  };
  // Made out of order; a private song is in the admin's list too.
  songs.gamma = await song("Invented Gamma");
  songs.beta = await song("The Invented Beta");
  songs.alpha = await song("Invented Alpha");
});

const dates = async (filter: Parameters<typeof listShows>[4]) => (await listShows("", 1, db, "oldest", filter)).rows.map((row) => row.date);

describe("the admin show list's filters (HSA-404)", () => {
  it("keeps only the shows the public may not see", async () => {
    expect(await dates({ notPublic: true })).toEqual(["1980-01-02", "1980-01-04"]);
  });

  it("keeps only the shows with one status", async () => {
    expect(await dates({ status: "CANCELED" })).toEqual(["1980-01-03"]);
    expect(await dates({ status: "TOOK_PLACE" })).toEqual(["1980-01-01", "1980-01-02"]);
  });

  it("joins the two filters, and the total counts the filtered shows", async () => {
    const list = await listShows("", 1, db, "oldest", { notPublic: true, status: "SPURIOUS" });
    expect(list.rows.map((row) => row.date)).toEqual(["1980-01-04"]);
    expect(list.total).toBe(1);
  });

  it("reads the filters in the list's own queries: no query is added", async () => {
    const counter = queryCounter();
    try {
      await listShows("", 1, counter.client, "oldest", {});
      const plain = counter.count();
      counter.reset();
      await listShows("", 1, counter.client, "oldest", { notPublic: true, status: "TOOK_PLACE" });
      expect(counter.count()).toBe(plain);
    } finally {
      await counter.client.$disconnect();
    }
  });
});

describe("the song editor's previous and next songs (HSA-404)", () => {
  it("are the songs before and after in the works list's order, by sort title", async () => {
    const middle = await getWorkEditData(songs.beta, db);
    expect(middle?.neighbours).toEqual({ previous: { id: songs.alpha, label: "Invented Alpha" }, next: { id: songs.gamma, label: "Invented Gamma" } });
  });

  it("are null at an end of the list", async () => {
    expect((await getWorkEditData(songs.alpha, db))?.neighbours.previous).toBeNull();
    expect((await getWorkEditData(songs.gamma, db))?.neighbours.next).toBeNull();
  });
});
