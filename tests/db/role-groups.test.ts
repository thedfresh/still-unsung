import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getBandEditData } from "@/lib/data/bands/edit";
import { getPersonEditData } from "@/lib/data/people/edit";
import { bandRoleGroups, personRoleGroups } from "@/lib/data/people/role-groups";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { addShow, entity } from "../support/show-builder";

// HSA-536: where a person or a band appears, grouped by role, for the record's list card. Invented data.

const db = getPrisma();
let tapeId: number;
let bandId: number;
let shows: { late: number; early: number; middle: number; other: number };

async function makeRecording(showId: number, taperId: number) {
  const id = await entity("RECORDING");
  await db.recording.create({ data: { id, showId, taperId } });
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  tapeId = await entity("PERSON");
  await db.person.create({ data: { id: tapeId, name: "Invented Taper", key: "invented-taper" } });
  bandId = await entity("BAND");
  await db.band.create({ data: { id: bandId, name: "Invented Band", isHunterBand: true } });
  // Made out of order: the groups list them oldest first.
  shows = {
    late: await addShow({ slug: "rg-late", year: 1985, month: 6, bandId }),
    early: await addShow({ slug: "rg-early", year: 1978, month: 3, day: 17, bandId }),
    middle: await addShow({ slug: "rg-middle", year: 1979, month: 1, day: 2, bandId }),
    other: await addShow({ slug: "rg-other", year: 1980, month: 5, day: 5 }),
  };
  // Two recordings of one show are one show recorded.
  await makeRecording(shows.late, tapeId);
  await makeRecording(shows.early, tapeId);
  await makeRecording(shows.early, tapeId);
  await makeRecording(shows.other, tapeId);
});
afterAll(async () => {
  await db.$disconnect();
});

describe("a person's role groups", () => {
  it("lists the shows the person recorded once each, oldest first, and says none for the empty main groups", async () => {
    const groups = (await personRoleGroups(db, tapeId))!;
    expect(groups.map((group) => [group.title, group.count])).toEqual([
      ["Recorded", 3],
      ["Played in the lineup", 0],
      ["Named in notes or page text", 0],
      ["Credited on a song", 0],
    ]);
    expect(groups[0].rows.map((row) => row.label)).toEqual(["1978-03-17", "1980-05-05", "1985-06"]);
    expect(groups[0].rows[0].href).toBe(`/admin/shows/${shows.early}`);
  });

  it("gives the person editor the taper's kind line and role line", async () => {
    const data = (await getPersonEditData(tapeId))!;
    expect(data.roles.kind).toBe("Person · taper");
    expect(data.roles.line).toBe("Recorded 3 shows · 1978–1985 · no page text yet");
  });

  it("names the record whose page text links the person", async () => {
    await db.entity.update({ where: { id: bandId }, data: { pageText: "[[Invented Taper]]" } });
    await db.backlink.create({ data: { fromEntityId: bandId, toEntityId: tapeId } });
    const named = (await personRoleGroups(db, tapeId))!.find((group) => group.key === "named")!;
    expect(named.rows.map((row) => [row.label, row.detail, row.href])).toEqual([["Invented Band", "Band", `/admin/bands/${bandId}`]]);
  });
});

describe("shows the count leaves out (a private show, a show that did not take place)", () => {
  let hidden: number;
  let canceled: number;

  beforeEach(async () => {
    hidden = await addShow({ slug: "rg-hidden", year: 1981, month: 4, day: 4, bandId, isPublic: false });
    canceled = await addShow({ slug: "rg-canceled", year: 1982, month: 2, day: 2, bandId, status: "CANCELED" });
  });

  const labelsAndTags = (group: { rows: Array<{ label: string; tag?: string }> }) => group.rows.map((row) => [row.label, row.tag ?? null]);

  it("lists them among the band's shows with a tag, and the role line counts only the counted shows", async () => {
    const shows = (await bandRoleGroups(db, bandId))!.find((group) => group.key === "shows")!;
    expect(labelsAndTags(shows)).toEqual([
      ["1978-03-17", null],
      ["1979-01-02", null],
      ["1981-04-04", "private"],
      ["1982-02-02", "not counted"],
      ["1985-06", null],
    ]);
    expect([shows.count, shows.listed]).toEqual([3, 5]);
    expect((await getBandEditData(bandId))!.roles.line).toBe("3 shows · 1978–1985 · no page text yet");
  });

  it("lists a private band's shows, counts none, and tags a show that would not count anyway as not counted", async () => {
    await db.entity.update({ where: { id: bandId }, data: { isPublic: false } });
    const shows = (await bandRoleGroups(db, bandId))!.find((group) => group.key === "shows")!;
    expect([shows.count, shows.listed]).toEqual([0, 5]);
    expect(labelsAndTags(shows)).toEqual([
      ["1978-03-17", "private"],
      ["1979-01-02", "private"],
      ["1981-04-04", "private"],
      ["1982-02-02", "not counted"],
      ["1985-06", "private"],
    ]);
    expect((await getBandEditData(bandId))!.roles.line).toBe("0 shows · no page text yet");
  });

  it("lists them in a lineup member's group with a tag, and the role line counts only the counted shows", async () => {
    const memberId = await entity("PERSON");
    await db.person.create({ data: { id: memberId, name: "Invented Player", key: "invented-player" } });
    for (const showId of [shows.early, hidden, canceled]) await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), showId, personId: memberId } });
    const lineup = (await personRoleGroups(db, memberId))!.find((group) => group.key === "lineup")!;
    expect(labelsAndTags(lineup)).toEqual([
      ["1978-03-17", null],
      ["1981-04-04", "private"],
      ["1982-02-02", "not counted"],
    ]);
    expect([lineup.count, lineup.listed]).toEqual([1, 3]);
    expect((await getPersonEditData(memberId))!.roles.line).toBe("Played at 1 show · 1978 · no page text yet");
  });

  it("counts a taper's recorded shows on the same rule, and tags the ones left out", async () => {
    await makeRecording(hidden, tapeId);
    await makeRecording(canceled, tapeId);
    const recorded = (await personRoleGroups(db, tapeId))!.find((group) => group.key === "recorded")!;
    expect(labelsAndTags(recorded)).toEqual([
      ["1978-03-17", null],
      ["1980-05-05", null],
      ["1981-04-04", "private"],
      ["1982-02-02", "not counted"],
      ["1985-06", null],
    ]);
    expect((await getPersonEditData(tapeId))!.roles.line).toBe("Recorded 3 shows · 1978–1985 · no page text yet");
  });

  it("gives a person only named in notes the role line of that group", async () => {
    const namedId = await entity("PERSON");
    await db.person.create({ data: { id: namedId, name: "Invented Name", key: "invented-name" } });
    await db.backlink.create({ data: { fromEntityId: bandId, toEntityId: namedId } });
    const data = (await getPersonEditData(namedId))!;
    expect(data.roles.kind).toBe("Person");
    expect(data.roles.line).toBe("Named in 1 record · no page text yet");
  });
});

describe("a band's role groups", () => {
  it("lists the band's shows first, oldest first, on the bands list's rule", async () => {
    const groups = (await bandRoleGroups(db, bandId))!;
    expect(groups[0].key).toBe("shows");
    expect(groups[0].rows.map((row) => row.label)).toEqual(["1978-03-17", "1979-01-02", "1985-06"]);
    const data = (await getBandEditData(bandId))!;
    expect(data.roles.kind).toBe("Band · one of Hunter's bands");
    expect(data.roles.line).toBe("3 shows · 1978–1985 · no page text yet");
  });
});
